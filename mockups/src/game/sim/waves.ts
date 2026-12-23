// WAVES (Ethan, 22 Dec: "a defending game... the enemies appear around you, and if you're not set up
// enough..."): little moths drawn to the Hearth's light. Each stretch brings a few waves, bigger every
// time, from one side and later from several. They fly straight at the hull; any that get there bite
// it and are gone. Nothing else decides it: what the guns can put out (firepower) against how much
// moth there is to shoot and how long it takes to arrive.
//
// Three sorts: mite (1 hit, quick, in flocks), flit (3 hits), hulk (slow, 9 hits, and it bursts into
// three mites). They grow up into the last thing in the way: Mother Moth.

import { machineOver, mothPace } from "./machines.ts";
import { shipOf } from "./ships.ts";
import { T } from "./tuning.ts";
import { hullHit, hurt } from "./damage.ts";
import { hullDistance, toShip } from "./grid.ts";
import { gunReaches } from "./reach.ts";
import { spawnPiece } from "./ferry.ts";
import { chance, pick, range } from "./rng.ts";
import type { Enemy, EnemyKind, GameState, SwarmKind, Thing, Wave } from "./types.ts";

export const SWARM: Record<SwarmKind, { hp: number; speed: number; r: number; bite: number }> = {
  mite: { hp: 1, speed: 112, r: 38, bite: 0.7 },
  flit: { hp: 3, speed: 90, r: 50, bite: 1.8 },
  hulk: { hp: 9, speed: 58, r: 74, bite: 5 },
};
export const isSwarm = (k: EnemyKind): k is SwarmKind => k === "mite" || k === "flit" || k === "hulk";

// ------------------------------------------------------------------ firepower

/** What one gun does with each shell: bolts x damage, how fast, how far, and how wide it bursts. */
export function gunSpec(g: Pick<Thing, "trait" | "level" | "powered">) {
  const level = Math.max(1, Math.min(T.gunLevels, g.level ?? 1));
  let interval = T.fireInterval, bolts = level, damage = 1, life = T.shotLife, splash = 0, spread = 0;
  switch (g.trait) {
    case "quick": interval *= 0.8; break;
    case "long": life *= 1.25; break;
    case "scatter": bolts = 2 + level; spread = 0.16; life *= 0.72; interval *= 1.5; break;
    case "boom": bolts = 1; damage = [0, 3, 5, 8][level]; splash = 90 + level * 25; interval *= 2.4; break;
    default: break;
  }
  if (g.powered) interval /= T.socketFireRate;
  return { interval, bolts, damage, life, splash, spread, level };
}

/** A gun's damage a second, firing flat out. */
export function gunPower(g: Thing) {
  const p = gunSpec(g);
  return (p.bolts * p.damage * (p.splash ? 1.3 : 1)) / p.interval;
}

const armed = (s: GameState, g: Thing) => s.things.some((a) => a.kind === "arm" && Math.max(Math.abs(a.tx - g.tx), Math.abs(a.ty - g.ty)) <= 1) || !!machineOver(s, g, "gunBay");
const HOW_FAR = 640;
/** Does this gun cover that side of the ship (a screen angle)? */
export const coversSide = (s: GameState, g: Thing, a: number) => gunReaches(s, g, s.ship.pos.x + Math.cos(a) * HOW_FAR, s.ship.pos.y + Math.sin(a) * HOW_FAR);

/** The ship's firepower: damage a second from the guns there are hands (or helper arms) for. */
export function firepower(s: GameState) {
  let hands = Math.max(1, s.crew.length - 1);
  return s.things.filter((t) => t.kind === "gun").sort((a, b) => gunPower(b) - gunPower(a))
    .reduce((sum, g) => sum + (armed(s, g) ? gunPower(g) * T.armSpeed : hands-- > 0 ? gunPower(g) : 0), 0);
}

// ------------------------------------------------------------------ what's coming

const crewSize = (n: number) => T.waveCrew[Math.max(1, Math.min(8, n))] ?? 1;

/** How much moth (hits to clear it) wave `i` of a stretch holds. */
export function waveHits(s: GameState, stretch: number, i = 1) {
  return Math.max(3, Math.round((T.waveHits[stretch] ?? 0) * crewSize(s.crew.length) * (0.85 + 0.15 * i) * (s.twists.includes("swarm") ? 1.35 : 1) * shipOf(s).moths * (1 + T.tripMoths * (s.opts.trip - 1))));
}
/** The stretch we're about to fly, in a break (or the one we're in). */
export function nextStretch(s: GameState) {
  const at = s.map.nodes[s.map.current]?.stretch ?? 0;
  return s.phase !== "build" || s.build?.kind === "kit" ? Math.max(1, at) : Math.min(s.map.stretches, s.build?.kind === "port" ? Math.max(1, at) : at + 1);
}
const mix = (n: number) => { let x = n | 0; x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d); x = Math.imul(x ^ (x >>> 12), 0x297a2d39); return ((x ^ (x >>> 15)) >>> 0) / 4294967296; };
/**
 * The sides a stretch's moths come from (screen angles round the ship), known before you fly in: the
 * break shows them, so there's something to set up for. One side early on (always one the guns
 * already cover), two from stretch 3, three from 6; in Mother Moth's system, two.
 */
export function waveSides(s: GameState, stretch: number): number[] {
  const n = (stretch >= s.map.stretches ? 2 : stretch >= 6 ? 3 : stretch >= 3 ? 2 : 1) + (s.twists.includes("sides") ? 1 : 0);
  // (Eight ways round, evenly spread, never straight up the bow where the rocks are.)
  const first = Math.floor(mix(s.seed * 31 + stretch * 977) * 8), step = 8 / n;
  let out = Array.from({ length: n }, (_, i) => (((first + Math.round(i * step)) % 8) / 8) * Math.PI * 2);
  if (stretch <= 2) { const guns = s.things.filter((t) => t.kind === "gun"); for (let k = 0; k < 8 && !guns.some((g) => coversSide(s, g, out[0])); k++) out = out.map((a) => a + Math.PI / 4); }
  return out.map((a) => Math.atan2(Math.sin(a), Math.cos(a)));
}

/** How ready each of those sides is, 0..1+: the damage a second we can put there (the best guns that
 *  reach it, a fair share of the hands each, helper arms besides) against that side's share of the
 *  stretch's worst wave. At 1 only the odd one gets through. */
export function sideReady(s: GameState, stretch: number): { a: number; ready: number }[] {
  const sides = waveSides(s, stretch), guns = s.things.filter((t) => t.kind === "gun");
  const share = Math.max(1, (s.crew.length - 1) / sides.length);
  const worst = waveHits(s, stretch, Math.max(0, (T.waveCount[stretch] ?? 2) - 1)) / sides.length;
  const need = (worst / T.waveReach) * (s.twists.includes("swift") ? 1.25 : 1);
  return sides.map((a) => {
    let hands = share, have = 0;
    for (const g of guns.filter((g) => coversSide(s, g, a)).sort((p, q) => gunPower(q) - gunPower(p))) {
      if (armed(s, g)) { have += gunPower(g) * T.armSpeed; continue; }
      const k = Math.min(1, hands); if (k <= 0) continue;
      have += gunPower(g) * k; hands -= k;
    }
    return { a, ready: have / need };
  });
}

/** The waves of a stretch, dealt as the ship flies in. */
export function planWaves(s: GameState, stretch: number, quiet: boolean): Wave[] {
  const n = Math.max(1, (T.waveCount[stretch] ?? 0) - (quiet ? 1 : 0)), out: Wave[] = [];
  if (!T.waveHits[stretch]) return out;
  for (let i = 0; i < n; i++) {
    let left = waveHits(s, stretch, i);
    const units: SwarmKind[] = [];
    if (stretch >= 5 && stretch < s.map.stretches && i === n - 1) for (let k = 0; k < (stretch >= 7 ? 2 : 1) && left >= 12; k++) { units.push("hulk"); left -= 12; }
    if (stretch >= 3) while (left >= 6 && units.filter((u) => u === "flit").length * 3 < left) { units.push("flit"); left -= 3; }
    while (left-- > 0) units.push("mite");
    out.push({ id: i, at: (stretch === 1 ? T.waveFirst1 : T.waveFirst) + i * T.waveEvery + range(s, -3, 3), dirs: [], units, total: units.length, bitten: 0, state: "waiting", next: 0 });
  }
  return out;
}

/** Mother Moth calls her young, twice (boss.ts): a wave like the ones all along the way. */
export function callSwarm(s: GameState, n: number) {
  const sys = s.system, stop = s.stop;
  if (!sys || !stop) return;
  const w = planWaves(s, s.map.stretches, false)[0] ?? null;
  if (w) sys.waves.push({ ...w, id: 100 + n, at: stop.t + 5 });
}

function spawn(s: GameState, w: Wave, kind: SwarmKind, x: number, y: number): Enemy {
  const k = SWARM[kind];
  const e: Enemy = {
    id: s.nextId++, kind, x, y, vx: 0, vy: 0, facing: 0, hp: k.hp, maxHp: k.hp, mode: "approach", latchX: 0, latchY: 0,
    fireIn: 99, aiming: false, gnawIn: 99, seen: false, hurt: 9, insideX: 0, insideY: 0, prise: 0, place: -1, wave: w.id,
  };
  s.enemies.push(e);
  return e;
}

/** A wave's on its way or here: guns, please. */
export const waveOn = (s: GameState) => !!s.system?.waves.some((w) => w.state === "warn" || w.state === "on");

export function updateWaves(s: GameState, dt: number) {
  const sys = s.system, stop = s.stop;
  if (!sys || !stop) return;
  for (const w of sys.waves) {
    if (w.state === "waiting" && stop.t >= w.at - T.waveWarn) {
      // (One at a time: the next holds off until the last is dealt with.)
      if (sys.waves.some((o) => o.state === "warn" || o.state === "on")) { w.at = stop.t + T.waveWarn + 6; continue; }
      w.state = "warn"; const sides = waveSides(s, stop.index);
      // (A stretch's first wave comes from one side less, so they build up.)
      w.dirs = w.id === 0 && sides.length > 1 ? sides.slice(0, -1) : sides;
      s.events.push({ type: "waveWarn", wave: w.id, dirs: w.dirs, count: w.total });
    } else if (w.state === "warn" && stop.t >= w.at) {
      w.state = "on"; w.next = 0;
    } else if (w.state === "on") {
      w.next -= dt;
      if (w.next <= 0 && w.units.length) {
        const kind = w.units.pop()!, a = pick(s, w.dirs) + range(s, -0.32, 0.32), d = T.waveFrom + range(s, 0, 160);
        spawn(s, w, kind, s.ship.pos.x + Math.cos(a) * d, s.ship.pos.y + Math.sin(a) * d);
        w.next = T.waveSpread / Math.max(6, w.total);
      }
      if (!w.units.length && !s.enemies.some((e) => e.wave === w.id && isSwarm(e.kind) && e.hp > 0)) {
        // Seen off: scrap for it, and one more if not a single one got through (like popping them all).
        w.state = "done";
        const scrap = 1 + (w.bitten === 0 ? 1 : 0);
        s.ship.scrap += scrap; s.log.scrapEarned += scrap;
        s.log.waves = (s.log.waves ?? 0) + 1;
        if (!w.bitten) s.log.wavesClean = (s.log.wavesClean ?? 0) + 1;
        s.events.push({ type: "waveDone", wave: w.id, bitten: w.bitten, scrap });
      }
    }
  }
}

/** One little moth, one tick: a fluttering line at the hull, a bite, and gone. */
export function flySwarm(s: GameState, e: Enemy, dt: number) {
  const k = SWARM[e.kind as SwarmKind], ship = s.ship.pos;
  const dx = ship.x - e.x, dy = ship.y - e.y, d = Math.hypot(dx, dy) || 1;
  const sp = k.speed * (s.twists.includes("swift") ? 1.3 : 1) * mothPace(s);
  const w = Math.sin(s.time * (e.kind === "hulk" ? 1.4 : 3.1) + e.id * 1.7) * (e.kind === "hulk" ? 0.2 : 0.3);
  e.vx = (dx / d) * sp - (dy / d) * sp * w + s.ship.vel.x;
  e.vy = (dy / d) * sp + (dx / d) * sp * w + s.ship.vel.y;
  e.x += e.vx * dt; e.y += e.vy * dt;
  e.facing = Math.atan2(dy + dx * w * 0.6, dx - dy * w * 0.6);
  e.seen = d < T.waveFrom + 60;
  const q = toShip(s, e.x, e.y);
  if (hullDistance(q.x, q.y) > k.r * 0.45) return;
  const dmg = k.bite * (T.waveBite[s.stop?.index ?? 1] ?? 1) * (s.ship.hull < s.ship.maxHull * T.mercyAt ? T.mercy : 1);
  if (e.kind === "mite") hurt(s, dmg, q.x, q.y, "gnaw");
  else hullHit(s, q.x, q.y, dmg, "gnaw", { fire: 0.4, breach: 1, short: 0.3 });
  e.hp = 0;
  const wave = s.system?.waves.find((x) => x.id === e.wave);
  if (wave) wave.bitten++;
  s.events.push({ type: "swarmBite", id: e.id, kind: e.kind as SwarmKind, x: q.x, y: q.y });
}

/** A hulk bursts into mites (Bloons-style: the big ones are full of little ones); flits may drop a scrap. */
export function swarmDown(s: GameState, e: Enemy) {
  const w = s.system?.waves.find((x) => x.id === e.wave);
  if (e.kind !== "hulk") { if (e.kind === "flit" && chance(s, 0.25)) spawnPiece(s, "spark", e.x, e.y, e.vx * 0.4, e.vy * 0.4, -1, 14); return; }
  if (w) for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + e.id; spawn(s, w, "mite", e.x + Math.cos(a) * 60, e.y + Math.sin(a) * 60); }
  for (let i = 0; i < 2; i++) spawnPiece(s, "loot", e.x + range(s, -20, 20), e.y + range(s, -20, 20), e.vx * 0.4, e.vy * 0.4, -1, 25);
}

