// The Lantern Moth (design §8.3), adapted to the flying ship. She arrives T.bossArrive seconds
// into the sector's last system and stays around the ship wherever it flies. Every surge fires
// the jump drive's Lance into her (power.ts); with her eyes open it does double. Her HP is the
// jump gauge, reversed (surges made before she arrives hit her as she shows up, up to
// T.mothPreMax of it). A lance does at most `lanceRoom` (it builds up steadily while she's
// here), so the fight lasts about a minute or more at any crew size.
// The Devourer's front still comes (slowly): she must be beaten before it reaches the ship.
//
// Phase 1, Circling: Wing Gust (wings fold for 2 s, then she shoves the ship: steer against it)
//   and Lunge (she dives at the ship and her eyes open: fly aside to slip it).
// Phase 2, Dust: lunges, Dust (the ship goes dark: work is slow away from a lamp) and Larvae
//   (they latch onto the hull and gnaw: shoot them or prise them off from inside).
// Phase 3, Embrace: lunges and the Grab (the helm burns while someone holds the hatch's cutter).
//
// Her x, y are WORLD FRAME; she moves on a sweep around the front half of the ship.

import { hurt, spawnDamage } from "./damage.ts";
import { hullGap, HULL_REACH, SHIP_CENTER, clearOfHull, nearestHullPoint, shipTop, toShip, toWorld } from "./grid.ts";
import { addBead, clutch } from "./power.ts";
import { chance, pick, range } from "./rng.ts";
import { anyGunReaches, spawnLarva } from "./threats.ts";
import { troubleRoom } from "./damage.ts";
import { T } from "./tuning.ts";
import type { GameState, Moth, MothAttack } from "./types.ts";

// She's bigger than the ship (T.mothR: her wings reach that far from her middle). Resting on her
// sweep her whole wingspan clears the hull; lunging and holding on (wings folded back) her middle
// still stays T.mothFold x her size plus a margin outside it. Nothing of her is drawn through the hull.
const SWEEP_HALF = 1.5;
/** How close her middle may come to the hull: circling (wings open) and lunging/grabbing (folded). */
// (The view draws her 3x her rules size, anchored at her face, wings trailing away and passing
// under the hull: so outside a grab her middle stays at least 1.5 x her size plus a margin off
// the hull's edge, lunging included; only the grab brings her right in.)
const restGap = () => T.mothR * T.mothRestGap + T.hullClear;
const lungeGap = () => T.mothR * T.mothLungeGap + T.hullClear;
const foldGap = () => T.mothR * T.mothFold + T.hullClear;
/** Her head's front is this far ahead of her middle (px). */
const head = () => T.mothR * T.mothFold;

/** Where she holds on during the grab (SHIP FRAME): just in front of the nose. */
export function grabSpot() { return clearOfHull(SHIP_CENTER.x, shipTop() - foldGap(), foldGap()); }
/** @deprecated use grabSpot() (the hull changes during the run). */
export const GRAB_SPOT = { x: SHIP_CENTER.x, y: SHIP_CENTER.y - 1000 };

/** Her place on the sweep, SHIP FRAME: round the front half of the ship, wings clear of the hull, and
 *  never where no gun aboard can hit her (she turns back sooner; with guns only aft, she comes round). */
function sweepSpot(s: GameState, orbit: number) {
  const th0 = -Math.PI / 2 + SWEEP_HALF * Math.sin(orbit * 0.9), R = HULL_REACH + restGap();
  const at = (th: number) => clearOfHull(SHIP_CENTER.x + Math.cos(th) * R, SHIP_CENTER.y + Math.sin(th) * R, restGap());
  const hit = (p: { x: number; y: number }) => {
    // (Her near side counts: shots hit her within T.mothBody of her middle.)
    const l = Math.hypot(p.x - SHIP_CENTER.x, p.y - SHIP_CENTER.y) || 1, k = 1 - (T.mothBody * 0.8) / l;
    const w = toWorld(s, SHIP_CENTER.x + (p.x - SHIP_CENTER.x) * k, SHIP_CENTER.y + (p.y - SHIP_CENTER.y) * k);
    return anyGunReaches(s, w.x, w.y);
  };
  const p0 = at(th0);
  if (hit(p0) || !s.things.some((t) => t.kind === "gun")) return p0;
  const sg = Math.sin(orbit * 0.9) > 0 ? -1 : 1; // (back toward the nose first)
  for (let k = 1; k <= 31; k++) for (const d of [sg, -sg]) { const p = at(th0 + d * k * 0.1); if (hit(p)) return p; }
  return p0;
}

/** The closest she can come to the hull along the line from the ship's center through (x, y), SHIP FRAME. */
export function lungeSpot(x: number, y: number) {
  let dx = x - SHIP_CENTER.x, dy = y - SHIP_CENTER.y;
  const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
  dy = Math.min(dy, 0.25);
  const l2 = Math.hypot(dx, dy); dx /= l2; dy /= l2;
  return clearOfHull(SHIP_CENTER.x + dx * 80, SHIP_CENTER.y + dy * 80, lungeGap());
}

/** Her current gap to the hull, so she eases out to her resting gap instead of jumping. */
function hullGapOf(x: number, y: number) { return hullGap(x, y).d; }

function faceFrom(x: number, y: number) {
  const at = Math.atan2(SHIP_CENTER.y - y, SHIP_CENTER.x - x);
  const down = Math.PI / 2;
  const d = Math.atan2(Math.sin(down - at), Math.cos(down - at));
  return at + d * 0.35;
}

/** Set her up for the boss system (she's not here yet). */
export function startBoss(s: GameState, hp: number) {
  const m: Moth = {
    x: s.ship.pos.x - 1600, y: s.ship.pos.y - 900, facing: 0, orbit: Math.PI * 1.1, hp, maxHp: hp, phase: 1,
    attack: null, nextAttackIn: 5, eyesOpen: 0, grab: null, dust: 0, dark: { cockpit: 0, hold: 0 }, here: false, r: T.mothR,
    lanceRoom: hp * T.mothLanceStart, foughtFor: 0,
  };
  s.moth = m;
}

/** She arrives: the Lance fires what's been stored (up to a third of her HP). */
export function mothArrives(s: GameState) {
  const m = s.moth;
  if (!m || m.here) return;
  m.here = true;
  const off = sweepSpot(s, m.orbit);
  const w = toWorld(s, off.x - 900, off.y - 600);
  m.x = w.x; m.y = w.y;
  const pre = Math.min(s.jump.gauge, m.maxHp * T.mothPreMax);
  m.hp = m.maxHp - pre;
  s.jump.gauge = pre;
  s.jump.full = false;
  s.events.push({ type: "mothArrives" });
  if (pre > 0) s.events.push({ type: "lance", damage: pre, eyes: false });
}

/** Her blows land softer while the crew are past their share of hits lately (the trouble budget). */
const mothDamage = (s: GameState, dmg: number) => (s.director.trouble < s.director.troubleCap ? dmg : Math.round(dmg * T.mothSoft));

const attackEvery = (s: GameState) => T.mothAttackEvery * (s.crew.length >= 6 ? T.mothBigCrew : s.crew.length >= 4 ? (T.mothBigCrew + T.mothSmallCrew) / 2 : T.mothSmallCrew);

function chooseAttack(s: GameState, m: Moth): MothAttack {
  if (m.phase === 1) return chance(s, 0.5) ? "gust" : "lunge";
  // (Larvae only while the crew have room for trouble: the trouble budget.)
  if (m.phase === 2) return pick(s, (troubleRoom(s) ? ["lunge", "lunge", "dust", "larvae"] : ["lunge", "lunge", "dust"]) as MothAttack[]);
  return chance(s, 0.5) ? "grab" : "lunge";
}

/** A point on the hull (SHIP FRAME) nearest (x, y), a little inside the wall (where a blow's mark goes). */
function blowPoint(x: number, y: number) {
  const hit = nearestHullPoint(x, y);
  return { x: hit.x + (SHIP_CENTER.x - hit.x) * 0.12, y: hit.y + (SHIP_CENTER.y - hit.y) * 0.12 };
}
/** Where a lunge from her position (SHIP FRAME) would land: the hull under her head. */
function lungePoint(x: number, y: number) {
  const f = Math.atan2(SHIP_CENTER.y - y, SHIP_CENTER.x - x);
  return blowPoint(x + Math.cos(f) * head(), y + Math.sin(f) * head());
}

/** A blow lands at `at` (or is slipped: dmg 0): the hull loss, a mark there, and a small job
 *  there (a fire or a breach) when there's room for one. Small, frequent, always visible. */
function blowLands(s: GameState, m: Moth, kind: "scorch" | "claw" | "bite", at: { x: number; y: number }, dmg: number, job: "fire" | "breach") {
  const marks = (m.marks ??= []);
  marks.push({ id: s.nextId++, kind, x: at.x, y: at.y, dmg, dodged: dmg <= 0, age: 0 });
  while (marks.length > T.mothMarks) marks.shift();
  if (dmg <= 0) return;
  hurt(s, dmg, at.x, at.y, "moth");
  spawnDamage(s, job, at.x, at.y);
}

export function updateBoss(s: GameState, dt: number) {
  const m = s.moth;
  if (!m || !m.here) return;
  if (m.marks) { for (const k of m.marks) k.age += dt; m.marks = m.marks.filter((k) => k.age < T.markFade); }
  m.foughtFor = (m.foughtFor ?? 0) + dt;
  m.lanceRoom = Math.min(m.maxHp * 0.3, (m.lanceRoom ?? 0) + m.maxHp * T.mothLanceRate * dt);
  m.eyesOpen = Math.max(0, m.eyesOpen - dt);
  m.dust = Math.max(0, m.dust - dt);
  m.dark.cockpit = m.dark.hold = m.dust;

  const frac = m.hp / m.maxHp;
  if (m.phase === 1 && frac <= 0.66) { m.phase = 2; s.events.push({ type: "mothPhase", phase: 2 }); }
  if (m.phase === 2 && frac <= 0.33) { m.phase = 3; s.events.push({ type: "mothPhase", phase: 3 }); }

  // Where she is (worked out in the ship's frame, so she keeps up with it).
  const a = m.attack;
  m.orbit += dt * 0.2;
  let { x: tx, y: ty } = sweepSpot(s, m.orbit);
  const here = toShip(s, m.x, m.y);
  if (a?.kind === "lunge") {
    const spot = lungeSpot(here.x, here.y);
    const out = Math.hypot(spot.x - SHIP_CENTER.x, spot.y - SHIP_CENTER.y) || 1;
    const back = a.stage === "tell" ? 1 + 160 / out : 1;
    tx = SHIP_CENTER.x + (spot.x - SHIP_CENTER.x) * back; ty = SHIP_CENTER.y + (spot.y - SHIP_CENTER.y) * back;
  }
  if (m.grab) { const g = grabSpot(); tx = g.x; ty = g.y; }
  const k = Math.min(1, dt * (a?.kind === "lunge" && a.stage === "active" ? 6 : m.grab ? 3 : 1.5));
  // While lunging she commits to a spot in the world (so the ship can slip aside).
  const lunging = a?.kind === "lunge" && a.stage === "active";
  const nx = here.x + (tx - here.x) * k, ny = here.y + (ty - here.y) * k;
  const w = toWorld(s, nx, ny);
  if (lunging) { m.x += (w.x - m.x) * 0.5 * k; m.y += (w.y - m.y) * 0.5 * k; }
  else { m.x = w.x; m.y = w.y; }
  // Never through the hull (the ship may have flown into her).
  {
    const q = toShip(s, m.x, m.y), c = clearOfHull(q.x, q.y, m.grab ? foldGap() : a?.kind === "lunge" ? lungeGap() : Math.min(restGap(), Math.max(lungeGap(), hullGapOf(q.x, q.y))));
    const cw = toWorld(s, c.x, c.y); m.x = cw.x; m.y = cw.y;
  }
  const nowShip = toShip(s, m.x, m.y);
  m.facing = m.grab ? Math.PI / 2 : faceFrom(nowShip.x, nowShip.y);

  if (m.grab) { updateGrab(s, m, dt); return; }

  if (!a) {
    m.nextAttackIn -= dt;
    if (m.nextAttackIn <= 0) {
      const kind = chooseAttack(s, m);
      const tell = kind === "dust" ? 1.5 : T.mothTell;
      const coin = chance(s, 0.5);
      const dir = Math.abs(nowShip.x - SHIP_CENTER.x) > 60 ? (nowShip.x < SHIP_CENTER.x ? 1 : -1) : coin ? 1 : -1;
      // Where it will land, shown on the hull from the start of the tell (critic v4 §2).
      const at = kind === "gust" ? blowPoint(SHIP_CENTER.x - dir * 900, SHIP_CENTER.y + range(s, -160, 160))
        : kind === "lunge" ? lungePoint(nowShip.x, nowShip.y) : undefined;
      m.attack = { kind, stage: "tell", t: 0, dur: tell, dir, slip: 0, at };
      s.events.push({ type: "tell", attack: kind, x: at?.x, y: at?.y });
    }
    return;
  }

  a.t += dt;
  const helm = s.things.find((t) => t.kind === "helm");
  const manned = !!helm && helm.user !== null && !helm.shorted;
  if (a.kind === "gust" && a.stage === "active") {
    s.ship.vel.x += a.dir * 300 * dt;
    if (manned && s.ship.stick.x * a.dir < -0.3) a.slip += dt;
  }
  if (a.kind === "lunge" && a.stage === "active") a.slip += Math.hypot(s.ship.vel.x, s.ship.vel.y) * dt;
  if (a.t < a.dur) return;

  if (a.stage === "tell") {
    a.stage = "active"; a.t = 0;
    a.dur = a.kind === "gust" ? 2.5 : a.kind === "lunge" ? 1.0 : 0.3;
    if (a.kind === "lunge") { m.eyesOpen = T.eyesWindow; s.events.push({ type: "eyesOpen" }); }
    if (a.kind === "grab") {
      m.grab = { progress: 0, t: 0 };
      m.attack = null;
      s.events.push({ type: "mothAttack", attack: "grab", countered: false });
    }
    return;
  }

  const helmer = helm?.user ?? -1;
  switch (a.kind) {
    case "gust": {
      const countered = a.slip >= 1.0;
      const at = a.at ?? blowPoint(SHIP_CENTER.x - a.dir * 900, SHIP_CENTER.y);
      if (countered) addBead(s, "dodge", helmer, at.x, at.y);
      blowLands(s, m, "scorch", at, countered ? 0 : mothDamage(s, T.gustDamage), "fire");
      s.events.push({ type: "mothAttack", attack: "gust", countered, x: at.x, y: at.y, damage: countered ? 0 : mothDamage(s, T.gustDamage) });
      break;
    }
    case "lunge": {
      const slipped = manned && a.slip >= 70;
      const at = a.at ?? lungePoint(nowShip.x, nowShip.y);
      if (slipped) addBead(s, "dodge", helmer, at.x, at.y);
      blowLands(s, m, "claw", at, slipped ? 0 : mothDamage(s, T.lungeDamage), "breach");
      s.events.push({ type: "mothAttack", attack: "lunge", countered: slipped, x: at.x, y: at.y, damage: slipped ? 0 : mothDamage(s, T.lungeDamage) });
      break;
    }
    case "dust": {
      m.dust = T.darkTime;
      m.dark.cockpit = m.dark.hold = m.dust;
      s.events.push({ type: "mothAttack", attack: "dust", countered: false });
      break;
    }
    case "larvae": {
      const n = s.crew.length >= 5 ? 3 : 2;
      for (let i = 0; i < n; i++) spawnLarva(s, m.x + range(s, -40, 40), m.y + range(s, -40, 40));
      s.events.push({ type: "mothAttack", attack: "larvae", countered: false });
      break;
    }
    case "grab": break;
  }
  m.attack = null;
  m.nextAttackIn = attackEvery(s);
}

function updateGrab(s: GameState, m: Moth, dt: number) {
  const g = m.grab!;
  g.t += dt;
  m.eyesOpen = Math.max(m.eyesOpen, 0.5);
  hurt(s, dt / T.grabBite, SHIP_CENTER.x, SHIP_CENTER.y, "moth", true);
  const helm = s.things.find((t) => t.kind === "helm");
  const burning = !!helm && helm.user !== null && !helm.shorted && s.ship.burning;
  const cutters = s.crew.filter((c) => c.job?.kind === "hatch" && c.working);
  const at = toShip(s, m.x, m.y);
  const gs = grabSpot();
  const holding = Math.hypot(at.x - gs.x, at.y - gs.y) < T.grabSettle;
  if (holding && burning && cutters.length >= T.grabCutters(s.crew.length)) g.progress += dt / T.grabCut;
  if (g.progress >= 1 || g.t >= T.grabTime) {
    const free = g.progress >= 1;
    if (free) {
      const by = [helm!.user!, ...cutters.slice(0, T.grabCutters(s.crew.length)).map((c) => c.id)];
      clutch(s, "grab", by, SHIP_CENTER.x, SHIP_CENTER.y);
      s.events.push({ type: "grabFree", by });
    } else blowLands(s, m, "bite", blowPoint(SHIP_CENTER.x, shipTop() - 200), mothDamage(s, T.grabDamage), "breach");
    m.grab = null;
    m.eyesOpen = free ? T.eyesWindow : 0;
    m.nextAttackIn = attackEvery(s);
  }
}
