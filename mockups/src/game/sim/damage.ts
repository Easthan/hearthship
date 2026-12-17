// Hull damage and the three kinds of trouble inside (design §3.5): fires (spread every 8 s; hold
// and sweep the stick), breaches (leak hull; carry a patch plate, then hold to weld) and shorts
// (knock a station out; hold to fix). Every repair makes Repair power.

import { DAMAGE_SPOTS, USE, roomAt } from "./layout.ts";
import { addBead, clutch } from "./power.ts";
import { chance, int, pick, range } from "./rng.ts";
import { T } from "./tuning.ts";
import type { Damage, DamageKind, GameEvent, GameState, StationId } from "./types.ts";

type HitSource = Extract<GameEvent, { type: "hit" }>["source"];

/** Is a socket's cell there and lit? */
export const powered = (s: GameState, socket: "guns" | "shields" | "engines" | "lamps") => {
  const id = s.sockets[socket].cell;
  return id !== null && !s.cells[id].dark;
};

/**
 * Something hits the hull at (x, y). Shields may block it. Returns true if it got through.
 * `fx` gives the chances of what it starts inside.
 */
export function hullHit(s: GameState, x: number, y: number, dmg: number, source: HitSource,
  fx: { fire?: number; breach?: number; short?: number } = {}): boolean {
  if (powered(s, "shields") && s.ship.shield >= 1 && source !== "breach" && source !== "fire") {
    s.ship.shield = 0;
    s.events.push({ type: "shieldBlock", x, y });
    return false;
  }
  hurt(s, dmg * T.threatDamage(s.crew.length), x, y, source);
  const drill = s.parts.includes("fireDrill") ? 1.5 : 1;
  if (fx.breach && chance(s, fx.breach)) spawnDamage(s, "breach", x, y);
  else if (fx.fire && chance(s, Math.min(1, fx.fire * drill))) spawnDamage(s, "fire", x, y);
  else if (fx.short && chance(s, fx.short)) spawnDamage(s, "short", x, y);
  return true;
}

/** Plain hull loss (no shields): leaks, burns, gnaws. Steady losses are `silent` (no hit event). */
export function hurt(s: GameState, dmg: number, x: number, y: number, source: HitSource,
  silent = source === "breach" || source === "fire") {
  s.ship.hull = Math.max(0, s.ship.hull - dmg);
  s.log.damageTaken += dmg;
  s.log.damageBy[source] += dmg;
  if (!silent) {
    s.ship.streak = 0;
    s.log.hitsTaken++;
    s.events.push({ type: "hit", x, y, damage: dmg, source });
  }
}

const SHORTABLE: StationId[] = ["helm", "gun", "crank", "core", "hatch"];

/** Start a fire, breach or short near (x, y). Returns the new damage or null if there's no room. */
export function spawnDamage(s: GameState, kind: DamageKind, x: number, y: number, spareUsed = false): Damage | null {
  if (kind === "fire" && s.damage.filter((d) => d.kind === "fire").length >= T.maxFires) return null;
  let px: number, py: number, station: StationId | null = null;
  if (kind === "short") {
    // The nearest working station to the hit shorts out.
    // (The director's own shorts, `spareUsed`, leave stations someone is using alone: a job for
    // spare hands, not a way to knock the pilot off the helm.)
    const free = SHORTABLE.filter((id) => !s.stations[id].shorted && !(spareUsed && s.stations[id].user !== null));
    if (!free.length) return spareUsed ? null : spawnDamage(s, "fire", x, y);
    free.sort((a, b) => Math.hypot(s.stations[a].x - x, s.stations[a].y - y) - Math.hypot(s.stations[b].x - x, s.stations[b].y - y));
    station = chance(s, 0.6) ? free[0] : pick(s, free);
    const spot = USE[station as keyof typeof USE].spot;
    px = spot.x + range(s, -6, 6); py = spot.y + range(s, -6, 6);
    s.stations[station].shorted = true;
  } else {
    // A free floor spot near the hit (one of the three nearest).
    const free = DAMAGE_SPOTS.filter((p) => !s.damage.some((d) => Math.hypot(d.x - p.x, d.y - p.y) < 30));
    if (!free.length) return null;
    free.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
    const p = free[int(s, 0, Math.min(2, free.length - 1))];
    px = p.x; py = p.y;
  }
  // Bigger crews get big breaches: two welders at once (a two-person job, §3.7).
  const hands = kind === "breach" && chance(s, T.bigBreach(s.crew.length)) ? 2 : 1;
  const d: Damage = {
    id: s.nextId++, kind, x: px, y: py, room: roomAt(px, py), progress: 0, plated: false, station,
    spreadIn: T.fireSpread, age: 0, hands, holders: 0,
  };
  s.damage.push(d);
  const type = kind === "fire" ? "fireStarted" : kind === "breach" ? "breachOpened" : "shortStarted";
  s.events.push({ type, id: d.id, x: px, y: py });
  return d;
}

/** Leaks, burning, spreading, and the Patch Drone. */
export function updateDamage(s: GameState, dt: number) {
  const fires = s.damage.filter((d) => d.kind === "fire").length;
  for (const d of [...s.damage]) {
    d.age += dt;
    if (d.kind === "breach") hurt(s, T.breachLeak * dt, d.x, d.y, "breach");
    if (d.kind === "fire") {
      hurt(s, T.fireBurn * dt, d.x, d.y, "fire");
      d.spreadIn -= dt;
      if (d.spreadIn <= 0) {
        d.spreadIn = T.fireSpread;
        if (fires < T.maxFires && chance(s, T.fireSpreadChance)) {
          const n = spawnDamage(s, "fire", d.x + range(s, -60, 60), d.y + range(s, -60, 60));
          if (n) s.events.push({ type: "fireSpread", id: n.id, x: n.x, y: n.y });
        }
      }
    }
  }
  // Patch Drone: works the oldest damage nobody is working, at half speed, for half power
  // (it can't do a big breach's second pair of hands, nor plate one).
  if (s.parts.includes("patchDrone")) {
    const worked = new Set(s.crew.filter((c) => c.job && c.working).map((c) => c.job!.id));
    const d = s.damage.filter((x) => !worked.has(x.id) && x.hands === 1 && (x.kind !== "breach" || x.plated)).sort((a, b) => b.age - a.age)[0];
    if (d) {
      d.progress += dt / (2 * holdFor(d.kind));
      if (d.progress >= 1) finishRepair(s, d, -1);
    }
  }
}

export const holdFor = (k: DamageKind) => (k === "fire" ? T.fireHold : k === "breach" ? T.weldHold : T.shortHold);

/** A repair is done: remove it, make Repair power, free the station. A big breach welded by two
 *  (`partner`) gives both a Clutch heart as well. */
export function finishRepair(s: GameState, d: Damage, by: number, partner = -1) {
  s.damage = s.damage.filter((x) => x !== d);
  if (d.station) s.stations[d.station].shorted = s.damage.some((x) => x.station === d.station);
  addBead(s, "repair", by, d.x, d.y, by < 0 ? T.value.repair / 2 : T.value.repair);
  if (partner >= 0) {
    addBead(s, "repair", partner, d.x, d.y);
    clutch(s, "breach", [by, partner], d.x, d.y);
  }
  if (d.kind === "fire") s.log.firesOut++;
  else if (d.kind === "breach") s.log.breachesWelded++;
  else s.log.shortsFixed++;
  const c = s.crew[by];
  if (c) c.stats.repairs++;
  s.events.push({ type: "repaired", kind: d.kind, id: d.id, by });
}
