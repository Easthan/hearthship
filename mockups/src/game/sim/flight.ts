// The ship flying along a system's route (redesign §2, "a journey"), WORLD FRAME. The ship cruises
// forward along the route on its own (slowly, even with nobody at the helm). Whoever has the helm
// steers: the stick adds to the cruise (sideways to steer, up to speed up, down to ease off and
// linger at a place, or back up), with weight; holding the button burns (faster, heats the
// reactor more). The ship stays upright and within the route's lane; at the route's end it waits
// at the jump beacon. It bumps off planets and ore rocks without damage. Flying heats the reactor (the
// crank cools it); in the red the engines sputter, and too long out of the green darkens the
// sockets' cells. The Devourer's front advances across the system at a steady pace.

import { refreshPowered } from "./build.ts";
import { HULL_REACH, clearOfHull, hullGap, toShip } from "./grid.ts";
import { engineBoost } from "./hull.ts";
import { laneHalf, onRoute, onRouteNear } from "./route.ts";
import { T } from "./tuning.ts";
import type { GameState, StarSystem } from "./types.ts";

export function updateFlight(s: GameState, dt: number) {
  const ship = s.ship, sys = s.system;
  if (!sys) return;
  const helm = s.things.find((t) => t.kind === "helm");
  const manned = !!helm && helm.user !== null && !helm.shorted;
  const stick = Math.min(1, Math.hypot(ship.stick.x, ship.stick.y));
  const hot = ship.needle >= T.needleRed;
  const eng = engineBoost(s);
  // The burn runs on fuel (cargo fed to the Core); dry, it's weaker.
  const fuelled = ship.fuel > 0;
  if (ship.burning && manned) ship.fuel = Math.max(0, ship.fuel - dt);
  const top = T.shipSpeed * eng * (ship.burning ? (fuelled ? T.burnMult : T.burnDry) : 1) * (helm?.powered ? T.engineBoost : 1) * (hot ? T.sputter : 1);
  // Where along the route: the cruise follows it (and stops at the beacon at its end).
  const at = onRoute(sys, ship.pos.x, ship.pos.y);
  const endLeft = sys.route.length - at.d;
  const cruise = T.cruiseSpeed * eng * Math.max(0, Math.min(1, endLeft / 400)) * (hot ? T.sputter : 1);
  let wx = at.tx * cruise, wy = at.ty * cruise, acc = T.cruiseAccel;
  if (manned && stick > 0.05) {
    wx += ship.stick.x * top; wy += ship.stick.y * top;
    const l = Math.hypot(wx, wy);
    if (l > top) { wx *= top / l; wy *= top / l; }
    acc = ship.burning ? T.burnAccel : T.shipAccel;
    ship.thrust = stick * (ship.burning ? 1 : 0.6);
  } else {
    ship.burning = false;
    ship.thrust = 0.15;
    // Autopilot: with nobody steering, it speeds up along the route when the Devourer gets close.
    if (s.parts.includes("autopilot") && s.devourer.timeLeft < 25) {
      const k = (T.shipSpeed * 0.6) / Math.max(1, cruise);
      wx *= k; wy *= k;
      ship.thrust = 0.3;
    }
  }
  {
    const dx = wx - ship.vel.x, dy = wy - ship.vel.y, d = Math.hypot(dx, dy), a = acc * dt;
    const k = d > a ? a / d : 1;
    ship.vel.x += dx * k; ship.vel.y += dy * k;
  }
  ship.pos.x += ship.vel.x * dt;
  ship.pos.y += ship.vel.y * dt;

  // The route's lane: a soft wall either side, and no further back than the entry or on past the beacon.
  {
    const r = onRoute(sys, ship.pos.x, ship.pos.y);
    const half = laneHalf(sys, r.d);
    const nx = -r.ty, ny = r.tx; // right of travel
    // (Pressed against a solid body that sits across the lane's edge, the lane gives a little,
    // so the ship isn't wedged between the two: it slides on round the body instead.)
    const give = (ship.contact ?? 0) > 0 ? T.laneGive : 0;
    if (Math.abs(r.lat) > half + give) {
      const sgn = Math.sign(r.lat), over = Math.abs(r.lat) - half - give;
      ship.pos.x -= nx * sgn * over; ship.pos.y -= ny * sgn * over;
      const vin = (ship.vel.x * nx + ship.vel.y * ny) * sgn;
      if (vin > 0) { ship.vel.x -= nx * sgn * vin; ship.vel.y -= ny * sgn * vin; }
    }
    const back = r.d <= 0.01 ? (ship.pos.x - r.x) * r.tx + (ship.pos.y - r.y) * r.ty : 0;
    if (back < -T.routeBehind) { ship.pos.x -= r.tx * (back + T.routeBehind); ship.pos.y -= r.ty * (back + T.routeBehind); }
    const past = r.d >= sys.route.length - 0.01 ? (ship.pos.x - r.x) * r.tx + (ship.pos.y - r.y) * r.ty : 0;
    if (past > T.routePast) {
      ship.pos.x -= r.tx * (past - T.routePast); ship.pos.y -= r.ty * (past - T.routePast);
      const vin = ship.vel.x * r.tx + ship.vel.y * r.ty;
      if (vin > 0) { ship.vel.x -= r.tx * vin; ship.vel.y -= r.ty * vin; }
    }
    // Progress along the route only ever creeps forward (critic v4 §7): measured near where it
    // was (a winding route's nearest stretch can be a far one), and never back down.
    const near = onRouteNear(sys, ship.pos.x, ship.pos.y, sys.progress * sys.route.length, T.progressWindow);
    sys.progress = Math.max(sys.progress, Math.min(1, near.d / Math.max(1, sys.route.length)));
    sys.ahead = { x: r.tx, y: r.ty };
  }
  const nearBeacon = Math.hypot(ship.pos.x - sys.beacon.x, ship.pos.y - sys.beacon.y) <= sys.beacon.r;
  if (nearBeacon && !sys.atBeacon) s.events.push({ type: "beacon" });
  sys.atBeacon = nearBeacon;
  sys.leverOpen = s.jump.full && s.stop?.system !== "boss" && (sys.atBeacon || s.devourer.warning);

  // Bumping into bodies, by the hull's real shape (nothing is ever drawn through the hull):
  // planets, giant rocks (the canyon, the island), the derelict and ore rocks (mined out or not)
  // push the ship out with a bounce (no damage) and DEFLECT it: pressed against one, the ship
  // slides along its edge the way that leads on up the route and back toward the lane's middle,
  // so it never pins there (critic v4 §1). Pods and traders just nudge it aside.
  let touching = false;
  for (const b of solidBodies(sys, true)) {
    if (Math.hypot(ship.pos.x - b.x, ship.pos.y - b.y) > b.r + HULL_REACH + T.hullClear) continue;
    const q = toShip(s, b.x, b.y);
    const c = clearOfHull(q.x, q.y, b.r + (b.hard ? T.bodyClear : T.hullClear));
    const px = c.x - q.x, py = c.y - q.y, pl = Math.hypot(px, py);
    // (Resting right against a hard body counts as touching it too.)
    const g = b.hard && pl < 0.01 ? hullGap(q.x, q.y) : null;
    if (pl < 0.01 && !(g && g.d - b.r < T.bodyClear + 8)) continue;
    // The body would sit `p` further out: move the ship the other way.
    const nx = g ? -g.nx : -px / pl, ny = g ? -g.ny : -py / pl;
    if (!g) { ship.pos.x += nx * pl; ship.pos.y += ny * pl; }
    const vin = ship.vel.x * nx + ship.vel.y * ny;
    if (vin < 0) {
      const k = b.hard ? 1 + T.bounce : 1;
      ship.vel.x -= k * vin * nx; ship.vel.y -= k * vin * ny;
      if (b.hard && vin < -40) s.events.push({ type: "bump", x: b.x + nx * b.r, y: b.y + ny * b.r });
    }
    if (!b.hard) continue;
    touching = true;
    // Slide round it: on up the route, and a little back toward the lane's middle. (Round its
    // middle, not along the hull's own edge, whose corners and notches would turn it back.)
    const r = onRoute(sys, ship.pos.x, ship.pos.y);
    const inK = 0.5 * Math.max(-1, Math.min(1, r.lat / Math.max(1, laneHalf(sys, r.d))));
    const wantX = r.tx + r.ty * inK, wantY = r.ty - r.tx * inK; // forward, plus toward the middle
    const cx = ship.pos.x - b.x, cy = ship.pos.y - b.y, cl = Math.hypot(cx, cy) || 1;
    const ox = cx / cl, oy = cy / cl;
    let tx = -oy, ty = ox;
    if (tx * wantX + ty * wantY < 0) { tx = -tx; ty = -ty; }
    const vt = ship.vel.x * tx + ship.vel.y * ty, slide = T.slideSpeed * eng;
    if (vt < slide) { const k = Math.min(slide - vt, T.slideAccel * dt); ship.vel.x += tx * k; ship.vel.y += ty * k; }
    // (And a push off it, growing the longer it's pressed there, so nothing holds it pinned.)
    const off = T.slideOff * (1 + Math.min(4, ship.contact ?? 0));
    ship.vel.x += ox * off * dt; ship.vel.y += oy * off * dt;
  }
  ship.contact = touching ? (ship.contact ?? 0) + dt : 0;

  // The reactor heats with effort (and faster in a nebula); the crank brings it back.
  if ((s.stop?.t ?? 0) >= T.arrival) {
    const heat = (T.needleDrift + T.needleThrust * ship.thrust) * (ship.inNebula ? T.nebulaNeedle : 1) * (ship.inStorm ? T.stormNeedle : 1);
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

/** The ship's cruise velocity right now (what it does with the stick centred). */
export function cruiseVel(s: GameState): { x: number; y: number } {
  const sys = s.system;
  if (!sys) return { x: 0, y: 0 };
  const at = onRoute(sys, s.ship.pos.x, s.ship.pos.y);
  const hot = s.ship.needle >= T.needleRed;
  const v = T.cruiseSpeed * engineBoost(s) * Math.max(0, Math.min(1, (sys.route.length - at.d) / 400)) * (hot ? T.sputter : 1);
  return { x: at.tx * v, y: at.ty * v };
}

/** The Devourer's front moves on; how far it is from the ship. */
export function updateFront(s: GameState, dt: number) {
  const sys = s.system;
  if (!sys) return;
  if ((s.stop?.t ?? 0) >= T.arrival) sys.front.edge += sys.front.speed * dt;
  s.devourer.clock = Math.max(0, sweepLeft(sys) + Math.max(0, T.arrival - (s.stop?.t ?? 0)));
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

/** Seconds until the front reaches the jump beacon at the route's end, at its steady speed. */
export function sweepLeft(sys: StarSystem) {
  const far = sys.beacon.x * sys.front.nx + sys.beacon.y * sys.front.ny;
  return Math.max(0, (far - sys.front.edge) / Math.max(1, sys.front.speed));
}

/** The front has reached the ship and its wind-up is over: the bite lands. */
export const biteLands = (s: GameState) => s.devourer.warning && s.devourer.warn <= 0 && s.devourer.dist <= 0;

/** The solid things in a system the ship can't pass through (WORLD FRAME): planets, ore rocks
 *  (mined out ones too: their husks stay), giant rocks and the derelict; with `soft`, pods and
 *  traders too (they only nudge). */
export function solidBodies(sys: StarSystem, soft = false): { x: number; y: number; r: number; hard: boolean }[] {
  const out: { x: number; y: number; r: number; hard: boolean }[] = [];
  for (const p of sys.places) {
    if (p.state === "eaten") continue;
    if (p.kind === "planet" || p.kind === "rock") out.push({ x: p.x, y: p.y, r: p.r, hard: true });
    else if (soft && p.state !== "done" && (p.kind === "pod" || p.kind === "trader")) out.push({ x: p.x, y: p.y, r: p.r, hard: false });
  }
  for (const g of sys.giants) out.push({ x: g.x, y: g.y, r: g.r, hard: true });
  if (sys.setpiece.kind === "derelict" && sys.setpiece.state !== "eaten") out.push({ x: sys.setpiece.x, y: sys.setpiece.y, r: sys.setpiece.r, hard: true });
  return out;
}
