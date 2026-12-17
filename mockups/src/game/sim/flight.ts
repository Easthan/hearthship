// The ship flying in a star system (redesign §2), WORLD FRAME. Whoever has the helm flies it: the
// ship stays upright and drifts where the stick points, with weight; holding the button burns
// (faster, quicker to turn, heats the reactor more). Nobody at the helm: it coasts to a stop.
// It bumps off planets, the star and ore rocks without damage. Flying heats the reactor (the
// crank cools it); in the red the engines sputter, and too long out of the green darkens the
// sockets' cells. The Devourer's front advances across the system at a steady pace.

import { refreshPowered } from "./build.ts";
import { HULL_REACH, clearOfHull, toShip } from "./grid.ts";
import { T } from "./tuning.ts";
import type { GameState } from "./types.ts";

export function updateFlight(s: GameState, dt: number) {
  const ship = s.ship, sys = s.system;
  if (!sys) return;
  const helm = s.things.find((t) => t.kind === "helm");
  const manned = !!helm && helm.user !== null && !helm.shorted;
  const stick = Math.min(1, Math.hypot(ship.stick.x, ship.stick.y));
  const hot = ship.needle >= T.needleRed;
  const top = T.shipSpeed * (ship.burning ? T.burnMult : 1) * (helm?.powered ? T.engineBoost : 1) * (hot ? T.sputter : 1);
  if (manned && stick > 0.05) {
    const wx = ship.stick.x * top, wy = ship.stick.y * top;
    const ax = (ship.burning ? T.burnAccel : T.shipAccel) * dt;
    const dx = wx - ship.vel.x, dy = wy - ship.vel.y, d = Math.hypot(dx, dy);
    const k = d > ax ? ax / d : 1;
    ship.vel.x += dx * k; ship.vel.y += dy * k;
    ship.thrust = stick * (ship.burning ? 1 : 0.6);
  } else {
    ship.burning = false;
    ship.thrust = 0;
    // Autopilot: with nobody steering, it eases away from the Devourer when it gets close.
    if (s.parts.includes("autopilot") && s.devourer.timeLeft < 25) {
      const wx = sys.front.nx * T.shipSpeed * 0.5, wy = sys.front.ny * T.shipSpeed * 0.5;
      ship.vel.x += (wx - ship.vel.x) * Math.min(1, dt); ship.vel.y += (wy - ship.vel.y) * Math.min(1, dt);
      ship.thrust = 0.3;
    } else {
      const k = Math.max(0, 1 - T.coastDrag * dt);
      ship.vel.x *= k; ship.vel.y *= k;
    }
  }
  ship.pos.x += ship.vel.x * dt;
  ship.pos.y += ship.vel.y * dt;

  // The system's edges: a soft wall.
  const m = 150;
  if (ship.pos.x < m) { ship.pos.x = m; ship.vel.x = Math.max(0, ship.vel.x); }
  if (ship.pos.x > sys.w - m) { ship.pos.x = sys.w - m; ship.vel.x = Math.min(0, ship.vel.x); }
  if (ship.pos.y < m) { ship.pos.y = m; ship.vel.y = Math.max(0, ship.vel.y); }
  if (ship.pos.y > sys.h - m) { ship.pos.y = sys.h - m; ship.vel.y = Math.min(0, ship.vel.y); }

  // Bumping into bodies, by the hull's real shape (nothing is ever drawn through the hull):
  // planets, the star and ore rocks push the ship out with a bounce (no damage); pods and
  // traders just nudge it aside.
  const bodies: { x: number; y: number; r: number; hard: boolean }[] = [{ ...sys.star, hard: true }];
  for (const p of sys.places) {
    if (p.state === "eaten" || (p.state === "done" && p.kind !== "planet")) continue;
    if (p.kind === "planet" || p.kind === "rock") bodies.push({ x: p.x, y: p.y, r: p.r, hard: true });
    else if (p.kind === "pod" || p.kind === "trader") bodies.push({ x: p.x, y: p.y, r: p.r, hard: false });
  }
  for (const b of bodies) {
    if (Math.hypot(ship.pos.x - b.x, ship.pos.y - b.y) > b.r + HULL_REACH + T.hullClear) continue;
    const q = toShip(s, b.x, b.y);
    const c = clearOfHull(q.x, q.y, b.r + (b.hard ? 0 : T.hullClear));
    const px = c.x - q.x, py = c.y - q.y, pl = Math.hypot(px, py);
    if (pl < 0.01) continue;
    // The body would sit `p` further out: move the ship the other way.
    const nx = -px / pl, ny = -py / pl;
    ship.pos.x += nx * pl; ship.pos.y += ny * pl;
    const vin = ship.vel.x * nx + ship.vel.y * ny;
    if (vin < 0) {
      const k = b.hard ? 1 + T.bounce : 1;
      ship.vel.x -= k * vin * nx; ship.vel.y -= k * vin * ny;
      if (b.hard && vin < -40) s.events.push({ type: "bump", x: b.x + nx * b.r, y: b.y + ny * b.r });
    }
  }

  // The reactor heats with effort (and faster in a nebula); the crank brings it back.
  if ((s.stop?.t ?? 0) >= T.arrival) {
    const heat = (T.needleDrift + T.needleThrust * ship.thrust) * (ship.inNebula ? T.nebulaNeedle : 1);
    ship.needle = Math.min(1, ship.needle + heat * dt);
  }
  if (ship.needle >= T.needleGreen) {
    ship.needleHot += dt;
    if (ship.needleHot >= T.needleDarkAfter) {
      ship.needleHot = 0;
      let changed = false;
      for (const t of s.things) if (t.kind === "socket" && !t.dark) { t.dark = true; changed = true; s.events.push({ type: "cellDark", cell: t.id }); }
      if (changed) refreshPowered(s);
    }
  } else {
    ship.needleHot = 0;
    if (s.things.some((t) => t.kind === "socket" && t.dark)) { for (const t of s.things) if (t.kind === "socket") t.dark = false; refreshPowered(s); }
  }
}

/** The Devourer's front moves on; how far it is from the ship. */
export function updateFront(s: GameState, dt: number) {
  const sys = s.system;
  if (!sys) return;
  if ((s.stop?.t ?? 0) >= T.arrival) sys.front.edge += sys.front.speed * dt;
  const dist = s.ship.pos.x * sys.front.nx + s.ship.pos.y * sys.front.ny - sys.front.edge;
  s.devourer.dist = dist;
  s.devourer.timeLeft = Math.max(0, dist / sys.front.speed);
  if (!sys.nearSaid && s.devourer.timeLeft < T.frontNear) {
    sys.nearSaid = true;
    s.events.push({ type: "frontNear", seconds: s.devourer.timeLeft });
  }
  // The bite's wind-up: a warning first (at least 2 s); flying clear calls it off.
  const d = s.devourer;
  if (!d.warning && d.timeLeft <= T.frontWarn && (s.stop?.t ?? 0) >= T.arrival) {
    d.warning = true;
    d.warn = T.frontWarn;
    s.events.push({ type: "frontWarn", seconds: d.warn });
  } else if (d.warning) {
    d.warn = Math.max(0, d.warn - dt);
    if (d.timeLeft > T.frontWarnClear) { d.warning = false; d.warn = 0; }
  }
}

/** The front has reached the ship and its wind-up is over: the bite lands. */
export const biteLands = (s: GameState) => s.devourer.warning && s.devourer.warn <= 0 && s.devourer.dist <= 0;
