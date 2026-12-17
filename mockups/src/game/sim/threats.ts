// Outside the ship: the helm sliding the ship sideways, the nose gun and its shots, raiders and
// leeches (Combat), larvae (the moth), rocks (Hazard), near misses (Dodge power) and hits.
//
// The ship never moves on screen. When the helm slides it right, everything outside that isn't
// stuck to the hull slides left by the same amount.

import { GUN, HULL, SHIP_CENTER, hullDistance, nearestHullPoint, nearestWalkable, reachable } from "./layout.ts";
import { hullHit, hurt, powered, spawnDamage } from "./damage.ts";
import { addBead } from "./power.ts";
import { chance, int, range } from "./rng.ts";
import { T } from "./tuning.ts";
import type { Enemy, EnemyKind, GameState, Rock } from "./types.ts";

const ENEMY_R: Record<EnemyKind, number> = { raider: 26, leech: 20, larva: 15 };
export const MOTH_R = 80;
const FAR = 1100; // things this far from the ship center are gone

// ------------------------------------------------------------------ helm

export function updateHelm(s: GameState, dt: number) {
  const ship = s.ship;
  const helm = s.stations.helm;
  const manned = helm.user !== null && !helm.shorted;
  let want = 0;
  if (manned) {
    want = ship.steer * T.helmSpeed * (ship.burning ? T.burnMult : 1) * (powered(s, "engines") ? T.enginesMult : 1);
  } else if (s.parts.includes("autopilot")) {
    // Autopilot: slides away from obvious incoming rocks, about half of them (odd ids it misses).
    const r = incomingRock(s);
    if (r && r.id % 2 === 0) want = (r.x < SHIP_CENTER.x ? 1 : -1) * T.helmSpeed * 0.8;
  }
  const dv = want - ship.vx, maxDv = T.helmAccel * dt;
  ship.vx += Math.max(-maxDv, Math.min(maxDv, dv));
  if (!manned) ship.burning = false;
  ship.drift += ship.vx * dt;
  const shift = ship.vx * dt;
  if (shift) {
    for (const e of s.enemies) if (e.mode !== "latched") e.x -= shift;
    for (const sh of s.shots) sh.x -= shift;
    for (const r of s.rocks) r.x -= shift;
    for (const f of s.flotsam) f.x -= shift;
    if (s.moth && !s.moth.grab) s.moth.x -= shift * 0.5; // she follows, a little
  }
}

/** The nearest seen rock that will hit the hull if nothing changes. */
export function incomingRock(s: GameState): Rock | null {
  let best: Rock | null = null, bestT = 3;
  for (const r of s.rocks) {
    if (!r.seen || r.vy <= 0) continue;
    const t = (SHIP_CENTER.y - 300 - r.y) / r.vy; // time to reach the nose's height, roughly
    const tt = Math.max(0, t);
    const x = r.x + r.vx * tt;
    if (Math.abs(x - SHIP_CENTER.x) < 210 + r.r && tt < bestT) { bestT = tt; best = r; }
  }
  return best;
}

// ------------------------------------------------------------------ gun

/** Things the gun can aim at, for aim assist and bots: [x, y, vx, vy, radius]. */
export function gunTargets(s: GameState): [number, number, number, number, number][] {
  const out: [number, number, number, number, number][] = [];
  for (const e of s.enemies) if (e.seen) out.push([e.x, e.y, e.mode === "latched" ? 0 : e.vx, e.mode === "latched" ? 0 : e.vy, ENEMY_R[e.kind]]);
  for (const r of s.rocks) if (r.seen) out.push([r.x, r.y, r.vx - s.ship.vx, r.vy, r.r]);
  if (s.moth) out.push([s.moth.x, s.moth.y, 0, 0, MOTH_R]);
  return out;
}

/** The angle to shoot at to hit a target moving at (vx, vy). */
export function leadAngle(tx: number, ty: number, vx: number, vy: number) {
  const ox = GUN.x, oy = GUN.y;
  let t = Math.hypot(tx - ox, ty - oy) / T.shotSpeed;
  t = Math.hypot(tx + vx * t - ox, ty + vy * t - oy) / T.shotSpeed;
  return Math.atan2(ty + vy * t - oy, tx + vx * t - ox);
}

const angDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/**
 * The nose gun covers the forward half only (it can't shoot back through its own ship): from
 * just below dead left, over the nose, to just below dead right. Angles are mapped to "unwrapped"
 * form u in [-PI - arcSlack, arcSlack] (left side through up to right side), so turning never
 * swings the barrel through the back.
 */
function gunU(a: number) {
  const n = Math.atan2(Math.sin(a), Math.cos(a)); // -PI..PI
  const u = n > Math.PI / 2 ? n - Math.PI * 2 : n; // the lower-left quarter joins the left end
  return Math.max(-Math.PI - T.gunArcSlack, Math.min(T.gunArcSlack, u));
}
/** Can the nose gun point at this angle? */
export const gunCanAim = (a: number) => Math.abs(angDiff(gunU(a), a)) < 1e-6;

export function updateGun(s: GameState, dt: number) {
  const gun = s.ship.gun;
  const st = s.stations.gun;
  gun.fired = false;
  gun.cooldown = Math.max(0, gun.cooldown - dt);
  if (st.user === null || st.shorted) { gun.trigger = false; return; }
  // Aim assist: snap to the seen target closest to where the stick points (within the arc).
  let want = gun.want, bestD = T.aimAssist;
  for (const [x, y, vx, vy] of gunTargets(s)) {
    const a = leadAngle(x, y, vx, vy), d = Math.abs(angDiff(a, gun.want));
    if (d < bestD && gunCanAim(a)) { bestD = d; want = a; }
  }
  const u = gunU(gun.yaw), du = gunU(want) - u, turn = T.gunTurn * dt;
  gun.yaw = u + Math.max(-turn, Math.min(turn, du));
  if (gun.trigger && gun.ammo > 0 && gun.cooldown <= 0) {
    gun.cooldown = T.fireInterval / (powered(s, "guns") ? T.gunsCellRate : 1);
    gun.ammo--;
    gun.fired = true;
    const x = GUN.x + Math.cos(gun.yaw) * 40, y = GUN.y + Math.sin(gun.yaw) * 40;
    s.shots.push({ id: s.nextId++, from: "ship", x, y, vx: Math.cos(gun.yaw) * T.shotSpeed, vy: Math.sin(gun.yaw) * T.shotSpeed,
      life: T.shotLife, damage: 1, closest: 999 });
    s.events.push({ type: "shot", x, y, angle: gun.yaw });
  }
}

// ------------------------------------------------------------------ enemies

/** A spawn point on the ring of space (off screen), on the left or right side mostly. */
function ringPoint(s: GameState) {
  const side = chance(s, 0.5) ? 0 : Math.PI;
  const a = side + range(s, -1.0, 1.0);
  return { x: SHIP_CENTER.x + Math.cos(a) * 1000, y: SHIP_CENTER.y + Math.sin(a) * 620 };
}

/** A point on the hull for leeches to latch onto (not on the gun at the nose). */
function latchPoint(s: GameState) {
  for (let i = 0; i < 20; i++) {
    const k = int(s, 0, HULL.length / 2 - 1), j = (k + 1) % (HULL.length / 2);
    const t = range(s, 0.1, 0.9);
    const x = HULL[k * 2] + (HULL[j * 2] - HULL[k * 2]) * t, y = HULL[k * 2 + 1] + (HULL[j * 2 + 1] - HULL[k * 2 + 1]) * t;
    if (y > 240 && !s.enemies.some((e) => e.mode === "latched" && Math.hypot(e.latchX - x, e.latchY - y) < 60)) return { x, y };
  }
  return { x: 674, y: 700 };
}

/** The floor spot inside the hull nearest a latch point, where crew stand to prise it off. */
function insideOf(x: number, y: number) {
  const dx = SHIP_CENTER.x - x, dy = SHIP_CENTER.y - y, l = Math.hypot(dx, dy) || 1;
  for (let d = 20; d <= 200; d += 4) {
    const px = x + (dx / l) * d, py = y + (dy / l) * d;
    if (reachable(px, py)) return { insideX: px, insideY: py };
  }
  const p = nearestWalkable(x, y);
  return { insideX: p.x, insideY: p.y };
}

export function spawnEnemy(s: GameState, kind: EnemyKind, at?: { x: number; y: number }) {
  const p = at ?? ringPoint(s);
  const latch = latchPoint(s);
  const hp = kind === "raider" ? T.raiderHp : kind === "leech" ? T.leechHp : T.larvaHp;
  const e: Enemy = {
    id: s.nextId++, kind, x: p.x, y: p.y, vx: 0, vy: 0, facing: 0, hp, maxHp: hp, mode: "approach",
    latchX: latch.x, latchY: latch.y, fireIn: range(s, 1.5, T.raiderFire), aiming: false,
    gnawIn: kind === "larva" ? 9 : T.leechGnaw, seen: false, hurt: 9, ...insideOf(latch.x, latch.y), prise: 0,
  };
  s.enemies.push(e);
  return e;
}

export function updateEnemies(s: GameState, dt: number) {
  for (const e of s.enemies) {
    e.hurt += dt;
    e.aiming = false;
    if (e.kind === "raider") {
      const dx = e.x - SHIP_CENTER.x, dy = e.y - SHIP_CENTER.y, d = Math.hypot(dx, dy) || 1;
      if (e.mode === "approach") {
        if (d < T.raiderOrbit + 20) e.mode = "orbit";
        e.vx = (-dx / d) * 170; e.vy = (-dy / d) * 170;
      } else {
        // Patrol the ring's front arc, turning back at its ends, so raiders stay where the nose
        // gun can reach them (it covers the forward half only).
        const th = Math.atan2(dy, dx), lim = T.raiderArc;
        const cur = e.vx * -dy + e.vy * dx; // + = angle increasing
        let dir = cur === 0 ? (e.id % 2 ? 1 : -1) : Math.sign(cur);
        if (th > -lim && th <= Math.PI / 2) dir = -1;
        else if (th > Math.PI / 2 || th < -Math.PI + lim) dir = 1;
        const tx = -dy / d * dir, ty = dx / d * dir;
        const pull = (T.raiderOrbit - d) * 1.5;
        e.vx = tx * 70 + (dx / d) * pull; e.vy = ty * 70 + (dy / d) * pull;
        if (e.y < 60) e.vy += 60; if (e.y > 1020) e.vy -= 60;
        e.fireIn -= dt;
        e.aiming = e.fireIn < T.raiderAim;
        if (e.fireIn <= 0) {
          e.fireIn = T.raiderFire + range(s, -1, 1);
          const k = int(s, 0, HULL.length / 2 - 1);
          const tx2 = HULL[k * 2] + range(s, -20, 20), ty2 = HULL[k * 2 + 1] + range(s, -20, 20);
          const a = Math.atan2(ty2 - e.y, tx2 - e.x);
          s.shots.push({ id: s.nextId++, from: "enemy", x: e.x, y: e.y, vx: Math.cos(a) * T.raiderShotSpeed,
            vy: Math.sin(a) * T.raiderShotSpeed, life: 3.5, damage: T.raiderShotDamage, closest: 999 });
          s.events.push({ type: "enemyShot", x: e.x, y: e.y, angle: a });
        }
      }
      e.x += e.vx * dt; e.y += e.vy * dt;
      e.facing = Math.atan2(SHIP_CENTER.y - e.y, SHIP_CENTER.x - e.x);
    } else if (e.mode === "approach") {
      // Leeches and larvae swim to their latch point.
      const dx = e.latchX - e.x, dy = e.latchY - e.y, d = Math.hypot(dx, dy);
      const sp = e.kind === "leech" ? 120 : 150;
      if (d < sp * dt + 1) {
        e.x = e.latchX; e.y = e.latchY; e.mode = "latched"; e.vx = 0; e.vy = 0;
        s.events.push({ type: "latch", id: e.id, x: e.x, y: e.y });
      } else {
        e.vx = (dx / d) * sp; e.vy = (dy / d) * sp;
        e.x += e.vx * dt; e.y += e.vy * dt;
      }
      e.facing = Math.atan2(dy, dx);
    } else {
      // Latched: gnaw a breach every few seconds (shields don't stop teeth).
      e.gnawIn -= dt;
      if (e.gnawIn <= 0) {
        e.gnawIn = e.kind === "larva" ? 9 : T.leechGnaw;
        hurt(s, 2 * T.threatDamage(s.crew.length), e.x, e.y, "gnaw");
        const inward = Math.atan2(SHIP_CENTER.y - e.y, SHIP_CENTER.x - e.x);
        spawnDamage(s, "breach", e.x + Math.cos(inward) * 50, e.y + Math.sin(inward) * 50);
      }
    }
    e.seen = Math.hypot(e.x - SHIP_CENTER.x, e.y - SHIP_CENTER.y) <= s.ship.sight;
  }
  s.enemies = s.enemies.filter((e) => e.hp > 0 && Math.abs(e.x - SHIP_CENTER.x) < FAR + 400);
}

// ------------------------------------------------------------------ rocks

export function spawnRock(s: GameState, aimAtShip: boolean) {
  const r = range(s, 16, 42);
  const x = aimAtShip ? SHIP_CENTER.x + range(s, -200, 200) : SHIP_CENTER.x + range(s, -700, 700);
  s.rocks.push({
    id: s.nextId++, x, y: -320, vx: range(s, -25, 25), vy: T.rockSpeed * range(s, 0.8, 1.3), r, hp: r > 30 ? 3 : 2,
    spin: range(s, -2, 2), seen: false, closest: 999,
  });
}

export function updateRocks(s: GameState, dt: number) {
  for (const r of s.rocks) {
    r.x += r.vx * dt; r.y += r.vy * dt;
    r.seen = Math.hypot(r.x - SHIP_CENTER.x, r.y - SHIP_CENTER.y) <= s.ship.sight;
    if (r.y > 140 && r.y < 960) {
      const d = hullDistance(r.x, r.y) - r.r;
      r.closest = Math.min(r.closest, d);
      if (d <= 0) {
        const p = nearestHullPoint(r.x, r.y);
        const dmg = r.r > 30 ? T.rockDamage[1] : T.rockDamage[0];
        hullHit(s, p.x, p.y, dmg, "rock", { breach: r.r > 30 ? 0.35 : 0.1, fire: 0.3, short: 0.1 });
        r.hp = 0;
      }
    }
    if (r.y > 1160 && r.hp > 0) { nearMiss(s, r.closest, r.x, SHIP_CENTER.y + 300); r.hp = 0; }
  }
  s.rocks = s.rocks.filter((r) => r.hp > 0);
}

/** Something passed close without hitting: Dodge power for whoever is at the helm. */
function nearMiss(s: GameState, closest: number, x: number, y: number) {
  const helm = s.stations.helm.user;
  if (helm === null || closest > T.nearMiss || closest < 0) return;
  const close = closest <= T.closeShave && s.parts.includes("closeShave");
  addBead(s, "dodge", helm, x, y, T.value.dodge * (close ? 2 : 1));
  s.events.push({ type: "dodge", x, y, close });
}

// ------------------------------------------------------------------ shots

export function updateShots(s: GameState, dt: number) {
  const gunner = s.stations.gun.user ?? -1;
  for (const sh of s.shots) {
    sh.x += sh.vx * dt; sh.y += sh.vy * dt;
    sh.life -= dt;
    if (sh.from === "ship") {
      for (const e of s.enemies) {
        if (e.hp <= 0 || Math.hypot(e.x - sh.x, e.y - sh.y) > ENEMY_R[e.kind] + T.shotRadius) continue;
        sh.life = 0;
        e.hp--; e.hurt = 0;
        addBead(s, "hit", gunner, e.x, e.y);
        s.events.push({ type: "enemyHit", id: e.id, x: e.x, y: e.y });
        if (e.hp <= 0) kill(s, e.kind, e.id, e.x, e.y, gunner);
        break;
      }
      if (sh.life > 0) for (const r of s.rocks) {
        if (r.hp <= 0 || Math.hypot(r.x - sh.x, r.y - sh.y) > r.r + T.shotRadius) continue;
        sh.life = 0;
        r.hp--;
        addBead(s, "hit", gunner, r.x, r.y);
        if (r.hp <= 0) s.events.push({ type: "kill", id: r.id, kind: "rock", x: r.x, y: r.y, by: gunner });
        break;
      }
      const m = s.moth;
      if (sh.life > 0 && m && Math.hypot(m.x - sh.x, m.y - sh.y) < MOTH_R) {
        sh.life = 0;
        // Hits in her open eyes are worth double.
        addBead(s, "hit", gunner, sh.x, sh.y, T.value.hit * (m.eyesOpen > 0 ? 2 : 1));
        s.events.push({ type: "enemyHit", id: -1, x: sh.x, y: sh.y });
      }
    } else {
      const d = hullDistance(sh.x, sh.y);
      sh.closest = Math.min(sh.closest, d);
      if (d <= 0) {
        hullHit(s, sh.x, sh.y, sh.damage, "shot", { fire: 0.3, breach: 0.12, short: 0.2 });
        sh.life = 0;
        sh.closest = -1;
      } else if (sh.life <= 0 || Math.hypot(sh.x - SHIP_CENTER.x, sh.y - SHIP_CENTER.y) > 900) {
        if (sh.closest < 400) nearMiss(s, sh.closest, sh.x, sh.y);
        sh.life = 0;
      }
    }
  }
  s.shots = s.shots.filter((sh) => sh.life > 0);
}

function kill(s: GameState, kind: EnemyKind, id: number, x: number, y: number, by: number) {
  addBead(s, "hit", by, x, y, T.killBonus);
  s.log.kills++;
  const c = s.crew[by];
  if (c) c.stats.kills++;
  s.events.push({ type: "kill", id, kind, x, y, by });
}

/** Lamps, shields, and anything else the ship's systems do each tick. */
export function updateSystems(s: GameState, dt: number) {
  s.ship.sight = powered(s, "lamps") ? T.sightLamps : T.sight;
  if (powered(s, "shields")) s.ship.shield = Math.min(1, s.ship.shield + dt / T.shieldRecharge);
}

/** Clear everything outside (a stop ends). */
export function clearOutside(s: GameState) {
  s.enemies = []; s.shots = []; s.rocks = [];
}
