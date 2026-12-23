// Outside the ship, WORLD FRAME: guns (placed on wall tiles, aimed from inside at world targets),
// their shots, pirates (raiders that guard a spot, chase, shoot, and give up if you outrun them),
// the Moth's larvae that latch onto the hull, and enemy shots hitting the ship (one small problem
// at most per hit) or just missing (Dodge power for the helm).
//
// Shots from the ship inherit its velocity, so aiming works in the ship's frame (the camera
// follows the ship, so that's what players see).

import { isWallKind } from "./build.ts";
import { danger, hullHit, hurt, spawnDamage, troubleRoom } from "./damage.ts";
import { SHIP_CENTER, WALL_SPOTS, TILE, clearOfHull, hullDistance, inHull, tileCenter, toShip, toWorld } from "./grid.ts";
import { anyGunReaches, gunCanAim, gunMuzzle, gunSwing } from "./reach.ts";
import { missionStep } from "./missions.ts";
import { spawnPiece } from "./ferry.ts";
import { finishPlace, hitRock, markActive } from "./places.ts";
import { shootHazard } from "./hazards.ts";
import { flySwarm, gunSpec, isSwarm, swarmDown } from "./waves.ts";
import { ARM, addBead } from "./power.ts";
import { chance, pick, range } from "./rng.ts";
import { T } from "./tuning.ts";
import type { Enemy, EnemyKind, GameState, Place, StarSystem, Vec } from "./types.ts";

const SWARM_R = { mite: 42, flit: 54, hulk: 76 }; // (kind to aim: a near miss is a hit)
const ENEMY_R: Record<EnemyKind, number> = { raider: 28, leech: 20, larva: 16, mite: SWARM_R.mite, flit: SWARM_R.flit, hulk: SWARM_R.hulk };
/** Shots hit her body: this far from her middle (px). */
export const MOTH_R = T.mothBody;
const angDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// ------------------------------------------------------------------ guns

// (What a gun can reach is in reach.ts, so build.ts can use it for placing one.)
export { anyGunReaches, gunArc, gunCanAim, gunMuzzle, gunReaches } from "./reach.ts";

export interface Target { x: number; y: number; vx: number; vy: number; r: number; kind: "raider" | "larva" | "rock" | "moth" | "hazard"; id: number }

/** Things guns can shoot at (WORLD FRAME, velocity relative to the world). */
export function gunTargets(s: GameState): Target[] {
  const out: Target[] = [];
  for (const e of s.enemies) if (e.seen && e.hp > 0) {
    const latched = e.mode === "latched";
    out.push({ x: e.x, y: e.y, vx: latched ? s.ship.vel.x : e.vx, vy: latched ? s.ship.vel.y : e.vy, r: ENEMY_R[e.kind], kind: e.kind === "raider" ? "raider" : "larva", id: e.id });
  }
  for (const p of s.system?.places ?? []) {
    if (p.kind !== "rock" || p.state === "done" || p.state === "eaten") continue;
    if (Math.hypot(p.x - s.ship.pos.x, p.y - s.ship.pos.y) > s.ship.sight) continue;
    out.push({ x: p.x, y: p.y, vx: 0, vy: 0, r: p.r, kind: "rock", id: p.id });
  }
  for (const h of s.system?.hazards ?? []) {
    if (h.gone || Math.hypot(h.x - s.ship.pos.x, h.y - s.ship.pos.y) > s.ship.sight) continue;
    out.push({ x: h.x, y: h.y, vx: h.vx, vy: h.vy, r: h.r, kind: "hazard", id: h.id });
  }
  const m = s.moth;
  if (m?.here) out.push({ x: m.x, y: m.y, vx: 0, vy: 0, r: MOTH_R, kind: "moth", id: -1 });
  return out;
}

/** The angle a gun at `from` must fire to hit a target (shots carry the ship's velocity). */
export function leadAngle(s: GameState, from: Vec, t: { x: number; y: number; vx: number; vy: number }) {
  const rvx = t.vx - s.ship.vel.x, rvy = t.vy - s.ship.vel.y;
  let k = Math.hypot(t.x - from.x, t.y - from.y) / T.shotSpeed;
  k = Math.hypot(t.x + rvx * k - from.x, t.y + rvy * k - from.y) / T.shotSpeed;
  return Math.atan2(t.y + rvy * k - from.y, t.x + rvx * k - from.x);
}

export function updateGuns(s: GameState, dt: number) {
  for (const g of s.things) {
    const gun = g.gun;
    if (!gun) continue;
    gun.fired = false;
    gun.cooldown = Math.max(0, gun.cooldown - dt);
    if ((g.user === null && g.arm === null) || g.shorted) { gun.trigger = false; continue; }
    const from = gunMuzzle(s, g);
    // Aim assist: snap to the target nearest where the stick points (inside the arc).
    let want = gun.want, bestD = T.aimAssist;
    for (const t of gunTargets(s)) {
      if (Math.hypot(t.x - from.x, t.y - from.y) > T.shotSpeed * T.shotLife + t.r) continue;
      const a = leadAngle(s, from, t), d = Math.abs(angDiff(a, gun.want));
      if (d < bestD && gunCanAim(g, a)) { bestD = d; want = a; }
    }
    const w = gunSwing(g.tx, g.ty, g.facing);
    const u = Math.max(-w.lo, Math.min(w.hi, angDiff(gun.yaw, g.facing)));
    const wu = Math.max(-w.lo, Math.min(w.hi, angDiff(want, g.facing)));
    const turn = T.gunTurn * dt;
    gun.yaw = g.facing + u + Math.max(-turn, Math.min(turn, wu - u));
    if (gun.trigger && gun.ammo > 0 && gun.cooldown <= 0) {
      const p = gunSpec(g);
      gun.cooldown = p.interval / (g.user === null ? T.armSpeed : 1);
      gun.ammo--;
      gun.fired = true;
      const x = from.x + Math.cos(gun.yaw) * 20, y = from.y + Math.sin(gun.yaw) * 20;
      // One shell: a bolt for each barrel, side by side (or fanned out, or one big one that bursts).
      for (let i = 0; i < p.bolts; i++) {
        const k = i - (p.bolts - 1) / 2, a = gun.yaw + k * p.spread, off = p.spread ? 0 : k * 22;
        s.shots.push({ id: s.nextId++, from: "ship", x: x - Math.sin(gun.yaw) * off, y: y + Math.cos(gun.yaw) * off,
          vx: Math.cos(a) * T.shotSpeed + s.ship.vel.x, vy: Math.sin(a) * T.shotSpeed + s.ship.vel.y,
          life: p.life, damage: p.damage, closest: 999, by: g.user ?? ARM, gun: g.id, ...(p.splash ? { splash: p.splash } : {}) });
      }
      s.events.push({ type: "shot", x, y, angle: gun.yaw });
    }
  }
}

// ------------------------------------------------------------------ shots

export function updateShots(s: GameState, dt: number) {
  const sys = s.system;
  for (const sh of s.shots) {
    sh.x += sh.vx * dt; sh.y += sh.vy * dt;
    sh.life -= dt;
    if (sh.from === "ship") {
      const by = () => sh.by ?? -1;
      for (const e of s.enemies) {
        if (e.hp <= 0 || Math.hypot(e.x - sh.x, e.y - sh.y) > ENEMY_R[e.kind] + T.shotRadius) continue;
        sh.life = 0;
        const who = by();
        const did = Math.min(e.hp, sh.damage);
        e.hp -= sh.damage; e.hurt = 0;
        const g = s.things.find((t) => t.id === sh.gun);
        addBead(s, "hit", who, g?.ax ?? 880, g?.ay ?? 300, T.value.hit * (isSwarm(e.kind) ? 0.6 : 1) * Math.min(2, did));
        s.events.push({ type: "enemyHit", id: e.id, x: e.x, y: e.y });
        if (e.hp <= 0) killEnemy(s, e, who);
        if (sh.splash) {
          s.events.push({ type: "boom", x: e.x, y: e.y, r: sh.splash });
          for (const o of [...s.enemies]) if (o !== e && o.hp > 0 && Math.hypot(o.x - e.x, o.y - e.y) < sh.splash + ENEMY_R[o.kind]) {
            o.hp -= Math.max(1, Math.floor(sh.damage / 2)); o.hurt = 0;
            if (o.hp <= 0) killEnemy(s, o, who);
          }
        }
        break;
      }
      if (sh.life > 0 && sys) for (const p of sys.places) {
        if (p.kind !== "rock" || p.state === "done" || p.state === "eaten") continue;
        if (Math.hypot(p.x - sh.x, p.y - sh.y) > p.r + T.shotRadius) continue;
        sh.life = 0;
        hitRock(s, p, by(), sh.x, sh.y);
        break;
      }
      if (sh.life > 0 && sys) for (const h of sys.hazards) {
        if (h.gone || Math.hypot(h.x - sh.x, h.y - sh.y) > h.r + T.shotRadius) continue;
        sh.life = 0;
        shootHazard(s, h, by(), sh.x, sh.y);
        break;
      }
      const m = s.moth;
      if (sh.life > 0 && m?.here && Math.hypot(m.x - sh.x, m.y - sh.y) < MOTH_R) {
        sh.life = 0;
        const who = by();
        const g = s.things.find((t) => t.id === sh.gun);
        addBead(s, "hit", who, g?.ax ?? 880, g?.ay ?? 300, T.value.hit * (m.eyesOpen > 0 ? 2 : 1) * Math.min(2, sh.damage));
        s.events.push({ type: "enemyHit", id: -1, x: sh.x, y: sh.y });
      }
    } else {
      const p = toShip(s, sh.x, sh.y);
      const d = hullDistance(p.x, p.y);
      sh.closest = Math.min(sh.closest, d);
      if (inHull(p.x, p.y)) {
        hullHit(s, p.x, p.y, sh.damage, "shot", { fire: 1, short: 0.8, breach: 0.4 });
        sh.life = 0;
        sh.closest = -1;
      } else if (sh.life <= 0) {
        if (sh.closest < 400) nearMiss(s, sh.closest, p.x, p.y);
      }
    }
  }
  s.shots = s.shots.filter((sh) => sh.life > 0);
}

/** A shot passed close without hitting: Dodge power for whoever is at the helm. */
function nearMiss(s: GameState, closest: number, x: number, y: number) {
  const helm = s.things.find((t) => t.kind === "helm");
  if (!helm || helm.user === null || closest > T.nearMiss || closest < 0) return;
  const close = closest <= T.closeShave && s.parts.includes("closeShave");
  addBead(s, "dodge", helm.user, x, y, T.value.dodge * (close ? 2 : 1));
  s.events.push({ type: "dodge", x, y, close });
}

function killEnemy(s: GameState, e: Enemy, by: number) {
  const g = s.things.find((t) => t.user === by && t.kind === "gun");
  addBead(s, "hit", by, g?.ax ?? 880, g?.ay ?? 300, T.killBonus * (e.kind === "mite" ? 0.25 : e.kind === "flit" ? 0.5 : 1));
  if (isSwarm(e.kind)) swarmDown(s, e);
  s.log.kills++;
  const c = s.crew[by];
  if (c) c.stats.kills++;
  s.events.push({ type: "kill", id: e.id, kind: e.kind, x: e.x, y: e.y, by });
  if (e.kind === "raider") {
    for (let i = 0; i < 2; i++) spawnPiece(s, "loot", e.x + range(s, -20, 20), e.y + range(s, -20, 20), e.vx * 0.3 + range(s, -30, 30), e.vy * 0.3 + range(s, -30, 30), e.place, 30);
    missionStep(s, "hunt", e.x, e.y);
    s.events.push({ type: "pirateDown", id: e.id, place: e.place, x: e.x, y: e.y, by });
    const p = s.system?.places.find((x) => x.id === e.place);
    if (p) {
      p.hp = Math.max(0, p.hp - 1);
      p.progress = 1 - p.hp / Math.max(1, p.maxHp);
      if (p.hp <= 0) finishPlace(s, p);
    }
  }
}

// ------------------------------------------------------------------ enemies

/** A raider guarding a pirates place. */
export function spawnRaider(s: GameState, p: Place, i: number) {
  const a = (i / Math.max(1, p.count)) * Math.PI * 2;
  const e = baseEnemy(s, "raider", p.x + Math.cos(a) * 160, p.y + Math.sin(a) * 160);
  e.mode = "guard"; e.place = p.id; e.hp = e.maxHp = T.raiderHp;
  e.fireIn = range(s, 2, T.raiderFire);
  s.enemies.push(e);
}

/** A raider on patrol (condition "pirates", or a hunt): comes in from off to a side, one a gun can
 *  reach, and chases the ship until it's shot down or the dark gets it (no patch to go home to). */
export function spawnPatrol(s: GameState, sys: StarSystem): Enemy {
  let side = chance(s, 0.5) ? 1 : -1;
  const back = range(s, -700, 500), off = range(s, 1250, 1450);
  const at = (sd: number, k = 1) => ({ x: s.ship.pos.x + (-sys.ahead.x * back - sys.ahead.y * off * sd) * k, y: s.ship.pos.y + (-sys.ahead.y * back + sys.ahead.x * off * sd) * k });
  // (Somewhere near the guns' reach: the other side if only that one's covered.)
  if (!anyGunReaches(s, at(side, 0.55).x, at(side, 0.55).y) && anyGunReaches(s, at(-side, 0.55).x, at(-side, 0.55).y)) side = -side;
  const { x, y } = at(side);
  const e = baseEnemy(s, "raider", x, y);
  e.mode = "chase"; e.place = -1; e.hp = e.maxHp = s.crew.length <= 2 ? 3 : T.raiderHp - 1;
  e.fireIn = range(s, 3, T.raiderFire + 1);
  s.enemies.push(e);
  return e;
}

function baseEnemy(s: GameState, kind: EnemyKind, x: number, y: number): Enemy {
  return {
    id: s.nextId++, kind, x, y, vx: 0, vy: 0, facing: 0, hp: 1, maxHp: 1, mode: "approach", latchX: 0, latchY: 0,
    fireIn: 3, aiming: false, gnawIn: 9, seen: false, hurt: 9, insideX: 0, insideY: 0, prise: 0, place: -1,
  };
}

/** A larva from the Moth (WORLD FRAME start): it swims to a spot on the hull and latches on. */
export function spawnLarva(s: GameState, x: number, y: number) {
  const free = WALL_SPOTS.filter((w) => !s.things.some((t) => isWallKind(t.kind) && t.tx === w.tx && t.ty === w.ty)
    && !s.enemies.some((e) => e.mode === "latched" && Math.hypot(e.latchX - tileCenter(w.tx, w.ty).x, e.latchY - tileCenter(w.tx, w.ty).y) < 60));
  const w = free.length ? pick(s, free) : pick(s, WALL_SPOTS);
  const c = tileCenter(w.tx, w.ty), inside = tileCenter(w.ix, w.iy);
  const e = baseEnemy(s, "larva", x, y);
  e.hp = e.maxHp = 3;
  e.latchX = c.x + Math.cos(w.facing) * TILE * 0.45; e.latchY = c.y + Math.sin(w.facing) * TILE * 0.45;
  e.insideX = inside.x; e.insideY = inside.y;
  s.enemies.push(e);
  return e;
}

/** At most one raider chasing per two crew (rounded up). */
export const maxChasers = (s: GameState) => Math.max(1, Math.ceil(s.crew.length / T.raiderPerCrew));

/** Gap (px) from a world point to the hull's edge. */
function hullGapWorld(s: GameState, x: number, y: number) {
  const q = toShip(s, x, y);
  return hullDistance(q.x, q.y);
}

/** How far the hull reaches from the ship's middle in a direction (px, ship frame). */
function hullExtent(a: number) {
  const cx = SHIP_CENTER.x, cy = SHIP_CENTER.y, ux = Math.cos(a), uy = Math.sin(a);
  let r = 0;
  for (let k = 0; k < 40; k++) { const rr = k * TILE * 0.5; if (inHull(cx + ux * rr, cy + uy * rr)) r = rr; else if (rr > r + TILE * 2) break; }
  return r + TILE * 0.5;
}

/** A point on the standoff ring round the ship, at a screen angle (WORLD FRAME). */
function ringSpot(s: GameState, a: number): Vec {
  const R = hullExtent(a) + T.raiderStandoff;
  return { x: s.ship.pos.x + Math.cos(a) * R, y: s.ship.pos.y + Math.sin(a) * R };
}

/**
 * Where a chasing raider holds off (WORLD FRAME): round the ship at T.raiderStandoff from the
 * hull's edge, the chasers spread evenly round it (in the order they sit), drifting slowly round,
 * and only ever where a gun aboard can reach: a spot none covers moves round to the nearest one
 * that is, clear of the other chasers. (No gun at all: anywhere.)
 */
function holdSpot(s: GameState, e: Enemy, all: Enemy[], armed: boolean): Vec {
  const ship = s.ship.pos;
  const chasers = all.includes(e) ? all : [...all, e];
  const ang = (x: Enemy) => Math.atan2(x.y - ship.y, x.x - ship.x);
  const n = chasers.length;
  const order = chasers.slice().sort((a, b) => ang(a) - ang(b) || a.id - b.id);
  const i = Math.max(0, order.indexOf(e));
  const lead = order[0];
  const base = ang(lead) + (lead.id % 2 ? 0.35 : -0.35);
  const a = n > 1 ? base + (2 * Math.PI * i) / n : ang(e) + (e.id % 2 ? 0.35 : -0.35);
  let to = a;
  if (armed) {
    // (Well inside the arc, so the drifting round doesn't slip it back out of reach.)
    const ok = (b: number) => [-0.16, 0, 0.16].every((k) => { const p = ringSpot(s, b + k); return anyGunReaches(s, p.x, p.y); });
    const clear = (b: number) => chasers.every((o) => o === e || o.id > e.id || Math.abs(angDiff(b, ang(o))) > 0.45);
    const find = (good: (b: number) => boolean) => {
      for (let k = 0; k <= 21; k++) for (const sg of [1, -1]) if (good(a + sg * k * 0.15)) return a + sg * k * 0.15;
      return null;
    };
    to = find((b) => ok(b) && clear(b)) ?? find(ok) ?? a;
  }
  // Round the ship, never across it: a step along the ring toward the spot.
  const now = ang(e), turn = Math.max(-0.7, Math.min(0.7, angDiff(to, now)));
  return ringSpot(s, now + turn);
}

export function updateEnemies(s: GameState, dt: number) {
  const ship = s.ship.pos;
  const sys = s.system;
  const chasers = s.enemies.filter((e) => e.kind === "raider" && e.mode === "chase" && e.hp > 0);
  const armed = s.things.some((t) => t.kind === "gun");
  // (Too many chasing, say after a patrol joined in: the newest goes back to wait.)
  for (let i = chasers.length - 1; i >= 0 && chasers.length > maxChasers(s); i--) {
    if (chasers[i].place < 0) continue;
    chasers[i].mode = "home";
    chasers.splice(i, 1);
  }
  for (const e of s.enemies) {
    e.hurt += dt;
    e.aiming = false;
    if (isSwarm(e.kind)) { flySwarm(s, e, dt); continue; }
    if (e.kind === "raider") {
      const p = sys?.places.find((x) => x.id === e.place);
      const home = p?.home ?? { x: e.x, y: e.y };
      const toShip_ = Math.hypot(ship.x - e.x, ship.y - e.y);
      // They come out to meet you when you cross their patch (at most one chasing per two crew:
      // the rest wait at home until one is shot down).
      if (e.mode === "guard" && (toShip_ < T.raiderAggro || Math.hypot(ship.x - home.x, ship.y - home.y) < T.raiderSally)
        && chasers.length < maxChasers(s) && (armed || (e.chased ?? 0) >= 0)) {
        e.mode = "chase";
        chasers.push(e);
        if (p && p.state === "waiting") markActive(s, p);
      }
      if (e.mode === "chase" && e.place >= 0 && Math.hypot(ship.x - home.x, ship.y - home.y) > T.raiderLeash) e.mode = "home";
      // A patrol gives up after a while and flies off (no patch to go home to).
      if (e.mode === "chase") e.chased = (e.chased ?? 0) + dt;
      // (So does any raider with nothing aboard to fight it.)
      if (e.mode === "chase" && e.place >= 0 && !armed && (e.chased ?? 0) > T.raiderBored) { e.mode = "home"; e.chased = -T.raiderBored; }
      if (e.mode === "chase" && e.place < 0 && (e.chased ?? 0) > (armed ? T.patrolStay : T.raiderBored)) {
        e.mode = "home";
        const ox = e.x - ship.x, oy = e.y - ship.y, ol = Math.hypot(ox, oy) || 1;
        e.leaveTo = { x: e.x + (ox / ol) * 3000 - (sys?.ahead.x ?? 0) * 1500, y: e.y + (oy / ol) * 3000 - (sys?.ahead.y ?? -1) * 1500 };
      }
      if (e.mode !== "chase" && (e.chased ?? 0) < 0) e.chased = Math.min(0, e.chased! + dt);
      let tx: number, ty: number, sp = T.raiderSpeed;
      let fx = 0, fy = 0; // (carried along with the ship while chasing it)
      if (e.mode === "chase") {
        // Hold off round the ship at a standoff from the hull's edge, spread evenly (never stacked).
        const at = holdSpot(s, e, chasers, armed);
        tx = at.x; ty = at.y;
        const reached = e.seen && anyGunReaches(s, e.x, e.y);
        s.log.raiderChase = (s.log.raiderChase ?? 0) + dt;
        if (!reached) s.log.raiderOut = (s.log.raiderOut ?? 0) + dt;
        // Racing in from far off, and round to where a gun reaches; holding station, easy.
        const far = hullGapWorld(s, e.x, e.y) > T.raiderNear;
        fx = s.ship.vel.x; fy = s.ship.vel.y;
        sp = far ? (e.seen ? T.raiderRush : T.raiderClose) : armed && !reached ? T.raiderSwing : T.raiderSpeed * 0.6;
        e.fireIn -= dt;
        const room = troubleRoom(s);
        const gap = hullGapWorld(s, e.x, e.y);
        // (Past the trouble budget they keep their distance and hold their fire.)
        if (!room) e.fireIn = Math.max(e.fireIn, T.raiderAim + 0.5);
        e.aiming = e.fireIn < T.raiderAim;
        if (e.fireIn <= 0 && gap < T.raiderStandoff + 260) {
          e.fireIn = T.raiderFire + range(s, -1, 1);
          const ax = ship.x + range(s, -110, 110), ay = ship.y + range(s, -160, 160);
          const a2 = Math.atan2(ay - e.y, ax - e.x);
          s.shots.push({ id: s.nextId++, from: "enemy", x: e.x, y: e.y, vx: Math.cos(a2) * T.raiderShotSpeed, vy: Math.sin(a2) * T.raiderShotSpeed,
            life: 3, damage: T.raiderShotDamage * danger(s), closest: 999 });
          s.events.push({ type: "enemyShot", x: e.x, y: e.y, angle: a2 });
        } else if (e.fireIn <= 0) e.fireIn = 0.5;
      } else if (e.leaveTo) {
        tx = e.leaveTo.x; ty = e.leaveTo.y;
        e.fireIn = Math.max(e.fireIn, 2);
        if (toShip_ > s.ship.sight + 1400) e.hp = 0;
      } else {
        // Guarding (a slow circle round home) or flying home.
        if (e.mode === "home" && Math.hypot(home.x - e.x, home.y - e.y) < 220) e.mode = "guard";
        // (Spread evenly round home, never on top of each other.)
        const mates = s.enemies.filter((o) => o.kind === "raider" && o.place === e.place && o.hp > 0 && o.mode !== "chase");
        const i = Math.max(0, mates.indexOf(e)), n = Math.max(1, mates.length);
        const a = s.time * 0.25 + (2 * Math.PI * i) / n;
        const R = n > 1 ? Math.max(170, T.raiderBody * 1.7 / (2 * Math.sin(Math.PI / n))) : 170;
        tx = home.x + Math.cos(a) * R; ty = home.y + Math.sin(a) * R;
        sp = e.mode === "home" ? T.raiderSpeed : 80;
        e.fireIn = Math.max(e.fireIn, 2);
      }
      const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, dt * (sp >= T.raiderClose ? 8 : sp > T.raiderSpeed ? 4 : 2.5));
      e.vx += ((dx / d) * Math.min(sp, d * 2) + fx - e.vx) * k;
      e.vy += ((dy / d) * Math.min(sp, d * 2) + fy - e.vy) * k;
      e.x += e.vx * dt; e.y += e.vy * dt;
      // Never on top of another raider...
      for (const o of s.enemies) {
        if (o === e || o.kind !== "raider" || o.hp <= 0) continue;
        let ox = e.x - o.x, oy = e.y - o.y, od = Math.hypot(ox, oy);
        if (od < 0.01) { ox = Math.cos(e.id); oy = Math.sin(e.id); od = 1; }
        const need = T.raiderBody * 1.6;
        if (od < need) { e.x = o.x + (ox / od) * need; e.y = o.y + (oy / od) * need; }
      }
      // ...and never over the hull: the skiff's whole body stays outside, with a margin.
      { const q = toShip(s, e.x, e.y), c = clearOfHull(q.x, q.y, T.raiderBody + T.hullClear); if (c.x !== q.x || c.y !== q.y) { const w = toWorld(s, c.x, c.y); e.x = w.x; e.y = w.y; } }
      e.facing = e.mode === "chase" ? Math.atan2(ship.y - e.y, ship.x - e.x) : Math.atan2(e.vy, e.vx);
    } else if (e.mode === "approach") {
      const at = toWorld(s, e.latchX, e.latchY);
      const dx = at.x - e.x, dy = at.y - e.y, d = Math.hypot(dx, dy);
      const sp = 160 + Math.hypot(s.ship.vel.x, s.ship.vel.y);
      if (d < sp * dt + 2) {
        e.mode = "latched"; e.x = at.x; e.y = at.y; e.vx = s.ship.vel.x; e.vy = s.ship.vel.y;
        s.events.push({ type: "latch", id: e.id, x: e.latchX, y: e.latchY });
      } else {
        e.vx = (dx / d) * sp; e.vy = (dy / d) * sp;
        e.x += e.vx * dt; e.y += e.vy * dt;
      }
      e.facing = Math.atan2(dy, dx);
    } else if (e.mode === "latched") {
      const at = toWorld(s, e.latchX, e.latchY);
      e.x = at.x; e.y = at.y; e.vx = s.ship.vel.x; e.vy = s.ship.vel.y;
      e.gnawIn -= dt;
      if (e.gnawIn <= 0) {
        e.gnawIn = 9;
        hurt(s, 1, e.latchX, e.latchY, "gnaw");
        spawnDamage(s, "breach", e.insideX, e.insideY);
      }
    }
    // (A raider at its standoff shows, even in a nebula or a storm: it's right there, shooting.)
    e.seen = Math.hypot(e.x - ship.x, e.y - ship.y) <= s.ship.sight || (e.mode === "chase" && hullGapWorld(s, e.x, e.y) < T.raiderStandoff + 120);
    if (sys && e.x * sys.front.nx + e.y * sys.front.ny < sys.front.edge && e.mode !== "latched") e.hp = 0;
  }
  s.enemies = s.enemies.filter((e) => e.hp > 0);
}

/** Clear everything outside (a system ends). */
export function clearOutside(s: GameState) {
  s.enemies = []; s.shots = [];
}
