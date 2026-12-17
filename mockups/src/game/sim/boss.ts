// The Lantern Moth (design §8.3), simplified. Every surge fires the jump drive's Lance into her
// (power.ts); with her eyes open it does double. Her HP is the jump gauge, reversed.
//
// Phase 1, Circling: Wing Gust (wings fold for 2 s, then she shoves the ship: the helm pushes
//   against it) and Lunge (she dives at the engine glow and her eyes open: the helm slips aside).
// Phase 2, Dust: lunges, Dust (a room goes dark: work there is slow unless Lamps has a cell) and
//   Larvae (pods latch onto the hull and gnaw: shoot them off).
// Phase 3, Embrace: lunges and the Grab (a two-person job: the helm burns while someone holds
//   the cutter at the hatch; her eyes stay open while she holds on).

import { GUN, SHIP_CENTER, hullDistance, nearestHullPoint } from "./layout.ts";
import { hullHit, hurt } from "./damage.ts";
import { addBead, clutch } from "./power.ts";
import { chance, pick, range } from "./rng.ts";
import { spawnEnemy } from "./threats.ts";
import { T } from "./tuning.ts";
import type { GameState, Moth, MothAttack } from "./types.ts";

// Where she flies (17 Dec, for the TV): always out in the ring of space in front of and beside the
// ship, never behind the stern or over the hull, so her face (and her eyes, the weak point) is in
// plain view whenever it matters. She sweeps to and fro around the front half (a slow pendulum
// from one side, over the nose, to the other), lunges straight in at the hull from wherever she
// is, and grabs the nose from the front. Her head always leans toward the camera (down-screen).

/** Her head's front is this far ahead of her center (layout px). */
const HEAD = 112;
/** The sweep: radii around the ship's center, and how far either side of straight ahead (rad). */
const SWEEP_RX = 560, SWEEP_RY = 600, SWEEP_HALF = 1.5;
/** Where she holds on during the grab: just in front of the nose, face to the gun. */
export const GRAB_SPOT = { x: SHIP_CENTER.x, y: -110 };

/** Her place on the sweep (orbit is a phase that grows with time). */
function sweepSpot(orbit: number) {
  const th = -Math.PI / 2 + SWEEP_HALF * Math.sin(orbit * 0.9);
  return { x: SHIP_CENTER.x + Math.cos(th) * SWEEP_RX, y: SHIP_CENTER.y + Math.sin(th) * SWEEP_RY };
}

/** The closest she can come to the hull along the line from the ship's center through (x, y):
 *  her head stays clear of the hull and of the nose gun's barrel. */
export function lungeSpot(x: number, y: number) {
  let dx = x - SHIP_CENTER.x, dy = y - SHIP_CENTER.y;
  const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
  dy = Math.min(dy, 0.25); // never round behind the ship
  const l2 = Math.hypot(dx, dy); dx /= l2; dy /= l2;
  for (let d = 200; d < 900; d += 8) {
    const hx = SHIP_CENTER.x + dx * (d - HEAD), hy = SHIP_CENTER.y + dy * (d - HEAD);
    if (hullDistance(hx, hy) >= 46 && Math.hypot(hx - GUN.x, hy - GUN.y) >= 112) return { x: SHIP_CENTER.x + dx * d, y: SHIP_CENTER.y + dy * d };
  }
  return { x, y };
}

/** Which way she faces: at the ship, leaning toward the camera (down-screen) so her face shows. */
function faceFrom(x: number, y: number) {
  const at = Math.atan2(SHIP_CENTER.y - y, SHIP_CENTER.x - x);
  const down = Math.PI / 2;
  const d = Math.atan2(Math.sin(down - at), Math.cos(down - at));
  return at + d * 0.35;
}

export function startBoss(s: GameState, hp: number) {
  const m: Moth = {
    x: SHIP_CENTER.x - 700, y: SHIP_CENTER.y - 300, facing: 0, orbit: Math.PI * 1.1, hp, maxHp: hp, phase: 1,
    attack: null, nextAttackIn: 5, eyesOpen: 0, grab: null, dark: { cockpit: 0, hold: 0 },
  };
  s.moth = m;
}

const attackEvery = (s: GameState) => T.mothAttackEvery * (s.crew.length >= 6 ? 0.7 : s.crew.length >= 4 ? 0.85 : 1);

function chooseAttack(s: GameState, m: Moth): MothAttack {
  if (m.phase === 1) return chance(s, 0.5) ? "gust" : "lunge";
  if (m.phase === 2) return pick(s, ["lunge", "lunge", "dust", "larvae"] as MothAttack[]);
  return chance(s, 0.5) ? "grab" : "lunge";
}

export function updateBoss(s: GameState, dt: number) {
  const m = s.moth;
  if (!m) return;
  m.eyesOpen = Math.max(0, m.eyesOpen - dt);
  m.dark.cockpit = Math.max(0, m.dark.cockpit - dt);
  m.dark.hold = Math.max(0, m.dark.hold - dt);

  // Phase changes at 66% and 33%.
  const frac = m.hp / m.maxHp;
  if (m.phase === 1 && frac <= 0.66) { m.phase = 2; s.events.push({ type: "mothPhase", phase: 2 }); }
  if (m.phase === 2 && frac <= 0.33) { m.phase = 3; s.events.push({ type: "mothPhase", phase: 3 }); }

  // Where she is: sweeping round the front half, unless she's lunging or holding on.
  const a = m.attack;
  m.orbit += dt * 0.2;
  let { x: tx, y: ty } = sweepSpot(m.orbit);
  if (a?.kind === "lunge") {
    // The tell: she hangs back on her line (rearing up); then she dives in to just off the hull.
    const spot = lungeSpot(m.x, m.y);
    const out = Math.hypot(spot.x - SHIP_CENTER.x, spot.y - SHIP_CENTER.y) || 1;
    const back = a.stage === "tell" ? 1 + 160 / out : 1;
    tx = SHIP_CENTER.x + (spot.x - SHIP_CENTER.x) * back; ty = SHIP_CENTER.y + (spot.y - SHIP_CENTER.y) * back;
  }
  if (m.grab) { tx = GRAB_SPOT.x; ty = GRAB_SPOT.y; } // she hugs the nose from the front, face to the gun
  const k = Math.min(1, dt * (a?.kind === "lunge" && a.stage === "active" ? 6 : m.grab ? 3 : 1.5));
  m.x += (tx - m.x) * k; m.y += (ty - m.y) * k;
  m.facing = m.grab ? Math.PI / 2 : faceFrom(m.x, m.y);

  if (m.grab) { updateGrab(s, m, dt); return; }

  if (!a) {
    if (s.stop && s.stop.t < T.arrival) return;
    m.nextAttackIn -= dt;
    if (m.nextAttackIn <= 0) {
      const kind = chooseAttack(s, m);
      const tell = kind === "dust" ? 1.5 : T.mothTell;
      const coin = chance(s, 0.5); // (kept so the random stream doesn't shift)
      const dir = Math.abs(m.x - SHIP_CENTER.x) > 60 ? (m.x < SHIP_CENTER.x ? 1 : -1) : coin ? 1 : -1; // she shoves from her side
      m.attack = { kind, stage: "tell", t: 0, dur: tell, dir, slip: 0 };
      s.events.push({ type: "tell", attack: kind });
    }
    return;
  }

  a.t += dt;
  const helm = s.stations.helm, manned = helm.user !== null && !helm.shorted;
  if (a.kind === "gust" && a.stage === "active") {
    s.ship.vx += a.dir * 300 * dt; // the shove
    if (manned && s.ship.steer * a.dir < -0.3) a.slip += dt;
  }
  if (a.kind === "lunge") a.slip += Math.abs(s.ship.vx) * dt;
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

  // The attack lands (or doesn't).
  const helmer = helm.user ?? -1;
  switch (a.kind) {
    case "gust": {
      const countered = a.slip >= 1.0;
      if (countered) addBead(s, "dodge", helmer, SHIP_CENTER.x, SHIP_CENTER.y);
      else hullHit(s, SHIP_CENTER.x + a.dir * 200, SHIP_CENTER.y, T.gustDamage, "moth", { fire: 0.6 });
      s.events.push({ type: "mothAttack", attack: "gust", countered });
      break;
    }
    case "lunge": {
      const slipped = manned && a.slip >= 70;
      // Where her head meets the hull.
      const f = Math.atan2(SHIP_CENTER.y - m.y, SHIP_CENTER.x - m.x);
      const hit = nearestHullPoint(m.x + Math.cos(f) * HEAD, m.y + Math.sin(f) * HEAD);
      const inX = hit.x + (SHIP_CENTER.x - hit.x) * 0.12, inY = hit.y + (SHIP_CENTER.y - hit.y) * 0.12;
      if (slipped) addBead(s, "dodge", helmer, inX, inY);
      else hullHit(s, inX, inY, T.lungeDamage, "moth", { breach: 0.7, fire: 0.3 });
      s.events.push({ type: "mothAttack", attack: "lunge", countered: slipped });
      break;
    }
    case "dust": {
      const room = m.dark.cockpit > 0 ? "hold" : m.dark.hold > 0 ? "cockpit" : pick(s, ["cockpit", "hold"] as const);
      m.dark[room] = T.darkTime;
      s.events.push({ type: "mothAttack", attack: "dust", countered: false });
      break;
    }
    case "larvae": {
      const n = s.crew.length >= 5 ? 3 : 2;
      for (let i = 0; i < n; i++) spawnEnemy(s, "larva", { x: m.x + range(s, -40, 40), y: m.y + range(s, -40, 40) });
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
  const helm = s.stations.helm;
  const burning = helm.user !== null && !helm.shorted && s.ship.burning;
  const cutters = s.crew.filter((c) => c.job?.kind === "hatch" && c.working);
  // A two-person job (three with a big crew): the pilot burns away while the cutters hold on at
  // the airlock, and nothing gives until she has really got hold of the nose.
  const holding = Math.hypot(m.x - GRAB_SPOT.x, m.y - GRAB_SPOT.y) < T.grabSettle;
  if (holding && burning && cutters.length >= T.grabCutters(s.crew.length)) g.progress += dt / T.grabCut;
  if (g.progress >= 1 || g.t >= T.grabTime) {
    const free = g.progress >= 1;
    if (free) {
      const by = [helm.user!, ...cutters.slice(0, T.grabCutters(s.crew.length)).map((c) => c.id)];
      clutch(s, "grab", by, SHIP_CENTER.x, SHIP_CENTER.y);
      s.events.push({ type: "grabFree", by });
    } else hullHit(s, SHIP_CENTER.x, SHIP_CENTER.y, T.lungeDamage, "moth", { breach: 0.5 });
    m.grab = null;
    m.eyesOpen = free ? T.eyesWindow : 0;
    m.nextAttackIn = attackEvery(s);
  }
}
