// The Lantern Moth (design §8.3), simplified. Every surge fires the jump drive's Lance into her
// (power.ts); with her eyes open it does double. Her HP is the jump gauge, reversed.
//
// Phase 1, Circling: Wing Gust (wings fold for 2 s, then she shoves the ship: the helm pushes
//   against it) and Lunge (she dives at the engine glow and her eyes open: the helm slips aside).
// Phase 2, Dust: lunges, Dust (a room goes dark: work there is slow unless Lamps has a cell) and
//   Larvae (pods latch onto the hull and gnaw: shoot them off).
// Phase 3, Embrace: lunges and the Grab (a two-person job: the helm burns while someone holds
//   the cutter at the hatch; her eyes stay open while she holds on).

import { SHIP_CENTER } from "./layout.ts";
import { hullHit, hurt } from "./damage.ts";
import { addBead } from "./power.ts";
import { chance, pick, range } from "./rng.ts";
import { spawnEnemy } from "./threats.ts";
import { T } from "./tuning.ts";
import type { GameState, Moth, MothAttack } from "./types.ts";

const STERN = { x: 880, y: 950 };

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

  // Where she is: circling, unless she's lunging or holding on.
  const a = m.attack;
  m.orbit += dt * 0.2;
  let tx = SHIP_CENTER.x + Math.cos(m.orbit) * T.mothOrbit, ty = SHIP_CENTER.y + Math.sin(m.orbit) * T.mothOrbit * 0.7;
  if (a?.kind === "lunge" && a.stage === "active") { tx = STERN.x; ty = STERN.y; }
  if (a?.kind === "lunge" && a.stage === "tell") { tx = m.x + (m.x - STERN.x) * 0.05; ty = m.y + (m.y - STERN.y) * 0.05; }
  if (m.grab) { tx = SHIP_CENTER.x; ty = 92; } // she hugs the nose, face to the gun
  const k = Math.min(1, dt * (a?.kind === "lunge" && a.stage === "active" ? 5 : 1.5));
  m.x += (tx - m.x) * k; m.y += (ty - m.y) * k;
  m.facing = Math.atan2(SHIP_CENTER.y - m.y, SHIP_CENTER.x - m.x);

  if (m.grab) { updateGrab(s, m, dt); return; }

  if (!a) {
    if (s.stop && s.stop.t < T.arrival) return;
    m.nextAttackIn -= dt;
    if (m.nextAttackIn <= 0) {
      const kind = chooseAttack(s, m);
      const tell = kind === "dust" ? 1.5 : T.mothTell;
      m.attack = { kind, stage: "tell", t: 0, dur: tell, dir: chance(s, 0.5) ? 1 : -1, slip: 0 };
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
      if (slipped) addBead(s, "dodge", helmer, STERN.x, STERN.y - 60);
      else hullHit(s, STERN.x, STERN.y - 70, T.lungeDamage, "moth", { breach: 0.7, fire: 0.3 });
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
  if (burning && cutters.length) g.progress += dt / T.grabCut;
  if (g.progress >= 1 || g.t >= T.grabTime) {
    const free = g.progress >= 1;
    if (free) {
      const by = [helm.user!, cutters[0].id];
      for (const id of by) addBead(s, "clutch", id, SHIP_CENTER.x, SHIP_CENTER.y);
      s.events.push({ type: "grabFree", by });
    } else hullHit(s, SHIP_CENTER.x, SHIP_CENTER.y, T.lungeDamage, "moth", { breach: 0.5 });
    m.grab = null;
    m.eyesOpen = free ? T.eyesWindow : 0;
    m.nextAttackIn = attackEvery(s);
  }
}
