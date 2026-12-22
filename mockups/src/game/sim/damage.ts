// Hull damage and the small problems inside (redesign §3: gentle and clear). A hull hit makes at
// most one small thing to fix, and never more problems than there are players:
// - fire: hold the button and sweep the stick (one person). Spreads only rarely.
// - breach: hold to weld (a patch plate in hand makes it 3x faster and worth double).
// - short: knocks a station out until someone holds the button on it.
// Every repair makes Repair power. Positions are SHIP FRAME.

import { CORE_TILE, GRID_H, GRID_W, NEIGHBORS4, TILE, tileAt, tileCenter, tileOpen, walkable, wallBetween } from "./grid.ts";
import { refreshPowered } from "./build.ts";
import { addBead } from "./power.ts";
import { chance, pick, range } from "./rng.ts";
import { T } from "./tuning.ts";
import type { Damage, DamageKind, DamageSource, GameState, StationId, Thing, ThingKind, Vec } from "./types.ts";

/** Plain hull loss. Steady losses (fires, breaches) are `silent` (no hit event). */
export function hurt(s: GameState, dmg: number, x: number, y: number, source: DamageSource,
  silent = source === "breach" || source === "fire") {
  s.ship.hull = Math.max(0, s.ship.hull - dmg);
  s.log.damageTaken += dmg;
  s.log.damageBy[source] += dmg;
  const sl = s.phase === "system" ? s.log.systems[s.log.systems.length - 1] : undefined;
  if (sl) sl.hullLost += dmg;
  if (!silent) {
    s.ship.streak = 0;
    s.log.hitsTaken++;
    // The trouble budget: a running average of hits per minute (director.ts decays it).
    s.director.trouble += 60 / T.troubleWindow;
    if (sl) { sl.hits = (sl.hits ?? 0) + 1; if (s.stop && s.stop.t < 60) sl.early = (sl.early ?? 0) + 1; }
    s.events.push({ type: "hit", x, y, damage: dmg, source });
  }
}

/** Room for more trouble from outside (raiders' shots, meteors, patrols, strays)? The trouble
 *  budget: hull hits per minute lately under the crew's cap. */
export const troubleRoom = (s: GameState) => s.director.trouble < s.director.troubleCap * 0.8
  // (System 1's first minute is calm: no trouble at all.)
  && !(s.stop?.index === 1 && s.stop.t < T.calmFirst);

/** How hard hazards and raiders' shots hit in this stretch (T.danger; gentler in a quiet one), x. */
export function danger(s: GameState): number {
  if (!s.stop) return 1;
  return (s.map.nodes[s.stop.node]?.quiet ? T.dangerQuiet : T.danger[s.stop.index] ?? 1) * (T.dangerCrew[s.crew.length] ?? 1)
    * (s.ship.hull < s.ship.maxHull * T.mercyAt ? T.mercy : 1);
}

/**
 * Something hits the hull at ship-frame (x, y): lose `dmg` hull, and maybe one small problem
 * nearby (`fx` weights which kind). Returns true.
 */
export function hullHit(s: GameState, x: number, y: number, dmg: number, source: DamageSource,
  fx: { fire?: number; breach?: number; short?: number } = { fire: 1, short: 1, breach: 0.5 }): boolean {
  hurt(s, dmg, x, y, source);
  if (!chance(s, T.hitProblem)) return true;
  const w = { fire: fx.fire ?? 0, breach: fx.breach ?? 0, short: fx.short ?? 0 };
  const tot = w.fire + w.breach + w.short;
  if (tot <= 0) return true;
  let r = range(s, 0, tot);
  const kind: DamageKind = (r -= w.fire) < 0 ? "fire" : (r -= w.breach) < 0 ? "breach" : "short";
  spawnDamage(s, kind, x, y);
  return true;
}

/** Room for another problem? (About one per player, never a pile-up.) */
export const roomForProblem = (s: GameState) => s.damage.length < T.maxProblems(s.crew.length);

const SHORTABLE: ThingKind[] = ["helm", "gun", "crank", "core", "hatch", "ammo", "snacks", "socket", "lamp"];
/** v1 station ids for shorts (for the old view). */
const STATION_OF: Partial<Record<ThingKind, StationId>> = { helm: "helm", gun: "gun", crank: "crank", core: "core", hatch: "hatch" };

/** Open floor spots (tile centers, slightly jittered) where a fire or breach can be. */
function floorSpots(s: GameState): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++) {
    if (!tileOpen(s, tx, ty)) continue;
    const c = tileCenter(tx, ty);
    if (s.damage.some((d) => Math.hypot(d.x - c.x, d.y - c.y) < TILE * 0.8)) continue;
    out.push(c);
  }
  return out;
}

/**
 * Start a fire, breach or short near ship-frame (x, y). `spare`: a chore for idle hands (only at
 * a station nobody is using). Returns the new damage, or null if there's no room for one.
 */
export function spawnDamage(s: GameState, kind: DamageKind, x: number, y: number, spare = false, from: Vec | null = null): Damage | null {
  if (!roomForProblem(s)) return null;
  let px: number, py: number, thing: Thing | null = null;
  if (kind === "short") {
    const free = s.things.filter((t) => SHORTABLE.includes(t.kind) && !t.shorted && !(spare && t.user !== null)
      && !s.crew.some((c) => c.stationThing === t.id && spare));
    if (!free.length) return spawnDamage(s, "fire", x, y);
    free.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
    thing = chance(s, 0.7) ? free[0] : pick(s, free);
    px = thing.ax + range(s, -6, 6); py = thing.ay + range(s, -6, 6);
    // Wall things are worked on from inside; others from beside them (their tile is blocked).
    if (thing.kind !== "gun" && thing.kind !== "hatch" && thing.kind !== "helm") {
      // On the edge of its tile, facing the open tile it's used from.
      let bx = thing.x, by = thing.y, bd = Infinity;
      for (const [dx, dy] of NEIGHBORS4) {
        if (!tileOpen(s, thing.tx + dx, thing.ty + dy) || wallBetween(thing.x, thing.y, tileCenter(thing.tx + dx, 0).x, tileCenter(0, thing.ty + dy).y)) continue;
        const c = tileCenter(thing.tx + dx, thing.ty + dy), d = Math.hypot(c.x - x, c.y - y);
        if (d < bd) { bd = d; bx = (thing.x + c.x) / 2; by = (thing.y + c.y) / 2; }
      }
      px = bx; py = by;
    }
    thing.shorted = true;
    if (thing.kind === "socket") refreshPowered(s);
  } else {
    // (A fire that spreads stays in its room: walls stop it, an open doorway doesn't.)
    const spots = floorSpots(s).filter((p) => !from || !wallBetween(from.x, from.y, p.x, p.y));
    if (!spots.length) return null;
    spots.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
    const p = spots[Math.min(spots.length - 1, Math.floor(range(s, 0, Math.min(3, spots.length))))];
    px = p.x + range(s, -8, 8); py = p.y + range(s, -8, 8);
    if (!walkable(s, px, py)) { px = p.x; py = p.y; } // (somewhere a body can stand to fix it)
  }
  const d: Damage = {
    id: s.nextId++, kind, x: px, y: py, room: py < tileCenter(0, CORE_TILE.ty - 2).y ? "cockpit" : "hold", progress: 0, plated: false,
    thing: thing?.id ?? -1, station: thing ? STATION_OF[thing.kind] ?? null : null,
    spreadIn: T.fireSpread, age: 0, hands: 1, holders: 0, needsYou: true, chore: spare,
  };
  s.damage.push(d);
  const type = kind === "fire" ? "fireStarted" : kind === "breach" ? "breachOpened" : "shortStarted";
  s.events.push({ type, id: d.id, x: px, y: py });
  return d;
}

/** Leaks, burning, and the rare spread. */
export function updateDamage(s: GameState, dt: number) {
  for (const d of [...s.damage]) {
    d.age += dt;
    if (d.kind === "breach") hurt(s, T.breachLeak * dt, d.x, d.y, "breach");
    if (d.kind === "fire") {
      hurt(s, T.fireBurn * dt, d.x, d.y, "fire");
      d.spreadIn -= dt;
      if (d.spreadIn <= 0) {
        d.spreadIn = T.fireSpread;
        const drill = s.parts.includes("fireDrill") ? 1.5 : 1;
        if (roomForProblem(s) && chance(s, T.fireSpreadChance * drill)) {
          const n = spawnDamage(s, "fire", d.x + range(s, -60, 60), d.y + range(s, -60, 60), false, d);
          if (n) s.events.push({ type: "fireSpread", id: n.id, x: n.x, y: n.y });
        }
      }
    }
  }
  // Patch Drone: works the oldest problem nobody is working, at half speed, for half power.
  if (s.parts.includes("patchDrone")) {
    const worked = new Set(s.crew.filter((c) => c.job && c.working).map((c) => c.job!.id));
    const d = s.damage.filter((x) => !worked.has(x.id)).sort((a, b) => b.age - a.age)[0];
    if (d) {
      d.progress += dt / (2 * holdFor(d.kind));
      if (d.progress >= 1) finishRepair(s, d, -1);
    }
  }
  for (const d of s.damage) d.needsYou = d.holders === 0;
}

export const holdFor = (k: DamageKind) => (k === "fire" ? T.fireHold : k === "breach" ? T.weldHold : T.shortHold);

/** A repair is done: remove it, make Repair power (double with a patch plate), free the station. */
export function finishRepair(s: GameState, d: Damage, by: number, plated = false) {
  s.damage = s.damage.filter((x) => x !== d);
  if (d.thing >= 0) {
    const t = s.things.find((x) => x.id === d.thing);
    if (t) { t.shorted = s.damage.some((x) => x.thing === d.thing); if (t.kind === "socket") refreshPowered(s); }
  }
  const v = (d.chore ? T.choreRepair : by < 0 ? T.value.repair / 2 : T.value.repair) * (plated ? 2 : 1);
  addBead(s, "repair", by, d.x, d.y, v);
  if (d.kind === "fire") s.log.firesOut++;
  else if (d.kind === "breach") s.log.breachesWelded++;
  else s.log.shortsFixed++;
  const c = s.crew[by];
  if (c) c.stats.repairs++;
  s.events.push({ type: "repaired", kind: d.kind, id: d.id, by });
  if (plated) s.events.push({ type: "plated", id: d.id, by });
}

/** Where on the hull a hit from world direction `angle` (pointing from the ship out) lands, ship frame. */
export function hitPoint(angle: number) {
  const c = tileCenter(CORE_TILE.tx, CORE_TILE.ty - 2);
  for (let r = 0; r < 600; r += 8) {
    const x = c.x + Math.cos(angle) * r, y = c.y + Math.sin(angle) * r;
    const t = tileAt(x, y);
    if (t.tx < 0 || t.ty < 0 || t.tx >= GRID_W || t.ty >= GRID_H) return { x, y };
  }
  return c;
}
