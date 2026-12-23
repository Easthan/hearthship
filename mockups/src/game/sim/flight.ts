// The ship flying along a system's route (redesign §2, "a journey"), WORLD FRAME. The ship cruises
// forward along the route on its own (slowly, even with nobody at the helm). Whoever has the helm
// steers: the stick adds to the cruise (sideways to steer, up to speed up, down to ease off and
// linger at a place, or back up), with weight; holding the button burns (faster, heats the
// reactor more). The ship stays upright and within the route's lane; at the route's end it waits
// at the jump beacon. It bumps off planets and ore rocks without damage. Flying heats the reactor (the
// crank cools it); in the red the engines sputter, and too long out of the green darkens the
// sockets' cells. The Hearth flies the ship: fed, she runs at full speed; cold, she's slow
// (power.ts hearthSpeed). The Devourer's front advances across the system at a steady pace.

import { windSpeed } from "./happenings.ts";
import { refreshPowered } from "./build.ts";
import { HULL_REACH, clearOfHull, hullGap, toShip } from "./grid.ts";
import { engineBoost } from "./hull.ts";
import { hearthSpeed } from "./power.ts";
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
  const eng = engineBoost(s) * hearthSpeed(s) * windSpeed(s);
  // The burn runs on fuel (cargo fed to the Core); dry, it's weaker.
  const fuelled = ship.fuel > 0;
  if (ship.burning && manned) ship.fuel = Math.max(0, ship.fuel - dt);
  const top = T.shipSpeed * eng * (ship.burning ? (fuelled ? T.burnMult : T.burnDry) : 1) * (helm?.powered ? T.engineBoost : 1) * (hot ? T.sputter : 1);
  // Where along the route: the cruise follows it (and circles the beacon at its end).
  const cv = cruiseVel(s), cruise = Math.hypot(cv.x, cv.y);
  let wx = cv.x, wy = cv.y, acc = T.cruiseAccel;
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
    // (Pressed against a solid body that sits across the lane's edge, the lane gives a little,
    // so the ship isn't wedged between the two: it slides on round the body instead.)
    const give = (ship.contact ?? 0) > 0 ? T.laneGive : 0;
    if (Math.abs(r.lat) > half + give) {
      // (Straight back toward the route's nearest point: at a bend that isn't square to either leg,
      // and pushing square to one of them could hold the ship in the corner.)
      const dx = ship.pos.x - r.x, dy = ship.pos.y - r.y, l = Math.hypot(dx, dy) || 1;
      const ux = dx / l, uy = dy / l, over = Math.max(0, l - half - give);
      ship.pos.x -= ux * over; ship.pos.y -= uy * over;
      const vin = ship.vel.x * ux + ship.vel.y * uy;
      if (vin > 0) { ship.vel.x -= ux * vin; ship.vel.y -= uy * vin; }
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
  const touched: { x: number; y: number; r: number }[] = [];
  for (const b of solidBodies(sys, true)) {
    if (Math.hypot(ship.pos.x - b.x, ship.pos.y - b.y) > b.r + HULL_REACH + T.hullClear) continue;
    const q = toShip(s, b.x, b.y);
    const c = clearOfHull(q.x, q.y, b.r + (b.hard ? T.bodyClear : T.hullClear));
    const px = c.x - q.x, py = c.y - q.y, pl = Math.hypot(px, py);
    // (Resting right against a hard body counts as touching it too; once touching, until it's a
    // little further off, so the slide round it isn't cut short and started over.)
    const g = b.hard && pl < 0.01 ? hullGap(q.x, q.y) : null;
    if (pl < 0.01 && !(g && g.d - b.r < T.bodyClear + ((ship.contact ?? 0) > 0 ? 40 : 8))) continue;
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
    touched.push(b);
    // Slide round it: on up the route, and a little back toward the lane's middle. (Round its
    // middle, not along the hull's own edge, whose corners and notches would turn it back.)
    const r = onRoute(sys, ship.pos.x, ship.pos.y);
    const inK = 0.5 * Math.max(-1, Math.min(1, r.lat / Math.max(1, laneHalf(sys, r.d))));
    const wantX = r.tx + r.ty * inK, wantY = r.ty - r.tx * inK; // forward, plus toward the middle
    const cx = ship.pos.x - b.x, cy = ship.pos.y - b.y, cl = Math.hypot(cx, cy) || 1;
    const ox = cx / cl, oy = cy / cl;
    let tx = -oy, ty = ox;
    if (tx * wantX + ty * wantY < 0) { tx = -tx; ty = -ty; }
    // (Getting out of a pocket between two bodies: everything turns it round the one picked.)
    const dg = ship.dodge;
    if (dg) {
      const ax = ship.pos.x - dg.x, ay = ship.pos.y - dg.y, al = Math.hypot(ax, ay) || 1;
      tx = (-ay / al) * dg.dir; ty = (ax / al) * dg.dir;
    }
    const vt = ship.vel.x * tx + ship.vel.y * ty, slide = (dg ? T.pocketSpeed : T.slideSpeed) * eng;
    if (vt < slide) { const k = Math.min(slide - vt, (dg ? 2 : 1) * T.slideAccel * dt); ship.vel.x += tx * k; ship.vel.y += ty * k; }
    // (And a push off it, growing the longer it's pressed there, so nothing holds it pinned.)
    const off = T.slideOff * (1 + Math.min(4, ship.contact ?? 0));
    ship.vel.x += ox * off * dt; ship.vel.y += oy * off * dt;
    // (A round body can sit in a notch of the hull, between a wing and a side room, where no slide
    // gets it out: after a moment the ship backs straight off it first, whatever the stick says.)
    const held = (ship.contact ?? 0) - T.notchAfter;
    if (held > 0) {
      const back = T.slideSpeed * Math.min(1, held), vo = ship.vel.x * ox + ship.vel.y * oy;
      if (vo < back) { ship.vel.x += ox * (back - vo); ship.vel.y += oy * (back - vo); }
    }
  }
  ship.contact = touching ? (ship.contact ?? 0) + dt : 0;
  // A POCKET: two bodies close together ahead, too narrow for the ship (each would slide it into
  // the other). Pick one to go round, on its side away from the other (the way that leads on up
  // the route best, round the smaller one), and keep to that until it's well clear of it.
  if (ship.dodge) {
    const d = ship.dodge;
    if (touched.some((b) => Math.hypot(b.x - d.x, b.y - d.y) < 60)) d.left = T.pocketHold;
    d.left -= dt; d.t += dt;
    if (d.left <= 0 || d.t > T.pocketMax) ship.dodge = null;
  } else if (touched.length >= 2) {
    const r = onRoute(sys, ship.pos.x, ship.pos.y);
    let best: { x: number; y: number; dir: number } | null = null, bv = -Infinity;
    for (const a of touched) for (const o of touched) {
      if (a === o) continue;
      const ax = ship.pos.x - a.x, ay = ship.pos.y - a.y, al = Math.hypot(ax, ay) || 1;
      const ux = -ay / al, uy = ax / al; // round it, dir 1
      const dir = ux * (o.x - ship.pos.x) + uy * (o.y - ship.pos.y) > 0 ? -1 : 1;
      const v = (ux * r.tx + uy * r.ty) * dir - a.r / 800;
      if (v > bv) { bv = v; best = { x: a.x, y: a.y, dir }; }
    }
    if (best) ship.dodge = { ...best, left: T.pocketHold, t: 0 };
  }

  // The reactor heats with effort (and faster in a nebula); the crank brings it back.
  if ((s.stop?.t ?? 0) >= T.arrival) {
    const heat = (T.needleDrift + T.needleThrust * ship.thrust) * (ship.inNebula ? T.nebulaNeedle : 1) * (ship.inStorm ? T.stormNeedle : 1) * (s.twists.includes("hot") ? T.hotEngines : 1);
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
  const k = Math.max(0, Math.min(1, (sys.route.length - at.d) / 400)), eng = engineBoost(s) * hearthSpeed(s) * windSpeed(s) * (hot ? T.sputter : 1);
  const v = T.cruiseSpeed * eng * k;
  let x = at.tx * v, y = at.ty * v;
  // At the beacon with the gauge still short, it flies a slow holding circle (never just sits);
  // with the gauge full it settles there for the lever.
  if (k < 1 && !s.jump.full) {
    const bx = s.ship.pos.x - sys.beacon.x, by = s.ship.pos.y - sys.beacon.y, l = Math.hypot(bx, by) || 1;
    const out = Math.max(-1, Math.min(1, (T.holdR - l) / 120)) * 0.6, h = T.holdSpeed * (1 - k);
    x += (-by / l + (bx / l) * out) * h; y += (bx / l + (by / l) * out) * h;
  }
  return { x, y };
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
