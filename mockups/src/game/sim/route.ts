// The route through a star system (Ethan 17 Dec: "like a journey, not stuck in the same place in
// space"), WORLD FRAME. A system is a long, gently winding stretch "up" the screen: you enter at
// the bottom, the jump beacon is at the far end, and the Devourer comes from behind. These are the
// route's geometry helpers: a point and direction at a distance along it, and where a point is
// relative to it (how far along, how far to the side).

import { range } from "./rng.ts";
import { T } from "./tuning.ts";
import type { GameState, RouteShape, StarSystem, Vec } from "./types.ts";

/**
 * Make a route: from `start` going up (y decreasing) for about `length` px, in a shape:
 *   winding   a gentle wander (pulled back toward the middle)
 *   straight  nearly straight, a slight lean
 *   sbend     two big sweeping curves, one each way
 *   zigzag    sharp doglegs left and right every couple of bends
 * Straighter near both ends (the entry and the beacon).
 */
export function makeRoute(s: GameState, start: Vec, length: number, cx: number, shape: RouteShape = "winding"): StarSystem["route"] {
  const n = Math.max(4, Math.ceil(length / T.routeStep));
  const pts: Vec[] = [{ ...start }];
  let x = start.x, drift = 0;
  const flip = range(s, 0, 1) < 0.5 ? 1 : -1;
  const lean = range(s, -1, 1) * T.routeWind * 0.25;
  for (let i = 1; i <= n; i++) {
    const ends = i <= 1 || i >= n - 1 ? 0.3 : 1;
    const f = i / n;
    switch (shape) {
      case "straight": x = start.x + lean * i * ends + range(s, -1, 1) * 60; break;
      case "sbend": x = cx + flip * Math.sin(f * Math.PI * 2) * T.routeSway * 0.95 * (i >= n - 1 ? 0.4 : 1) + range(s, -1, 1) * 80; break;
      case "zigzag": x = cx + flip * (Math.floor((i + 1) / 2) % 2 ? 1 : -1) * T.routeSway * 0.75 * ends + range(s, -1, 1) * 100; break;
      default:
        // A gentle wander, pulled back toward the middle.
        drift = drift * 0.6 + range(s, -1, 1) * T.routeWind;
        x = x + drift * ends;
    }
    x = cx + Math.max(-T.routeSway, Math.min(T.routeSway, x - cx));
    pts.push({ x, y: start.y - (length * i) / n });
  }
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return { pts, width: T.routeWidth, length: len, shape, narrow: [] };
}

/** Half the lane's width at route distance `d` (narrower in a canyon). */
export function laneHalf(sys: Pick<StarSystem, "route">, d: number): number {
  let w = sys.route.width;
  for (const n of sys.route.narrow ?? []) {
    // Easing in and out over 400 px either end.
    const k = Math.max(0, Math.min(1, Math.min(d - (n.from - 400), (n.to + 400) - d) / 400));
    if (k > 0) w = Math.min(w, sys.route.width + (n.width - sys.route.width) * k);
  }
  return w / 2;
}

/** The point and forward direction at distance `d` along the route (clamped to its ends). */
export function routeAt(sys: Pick<StarSystem, "route">, d: number): { x: number; y: number; tx: number; ty: number } {
  const p = sys.route.pts;
  let left = Math.max(0, d);
  for (let i = 1; i < p.length; i++) {
    const sx = p[i].x - p[i - 1].x, sy = p[i].y - p[i - 1].y, l = Math.hypot(sx, sy) || 1;
    if (left <= l || i === p.length - 1) {
      const k = Math.min(1, left / l);
      return { x: p[i - 1].x + sx * k, y: p[i - 1].y + sy * k, tx: sx / l, ty: sy / l };
    }
    left -= l;
  }
  return { x: p[0].x, y: p[0].y, tx: 0, ty: -1 };
}

/**
 * Where a point is relative to the route: `d` how far along (px, clamped 0..length), `lat` how
 * far to the side (px; + = right of the direction of travel), the nearest route point and the
 * forward direction there.
 */
export function onRoute(sys: Pick<StarSystem, "route">, x: number, y: number): { d: number; lat: number; x: number; y: number; tx: number; ty: number } {
  const p = sys.route.pts;
  let best = { d: 0, lat: 0, x: p[0].x, y: p[0].y, tx: 0, ty: -1 }, bd = Infinity, run = 0;
  for (let i = 1; i < p.length; i++) {
    const sx = p[i].x - p[i - 1].x, sy = p[i].y - p[i - 1].y, l = Math.hypot(sx, sy) || 1;
    const tx = sx / l, ty = sy / l;
    const k = Math.max(0, Math.min(l, (x - p[i - 1].x) * tx + (y - p[i - 1].y) * ty));
    const qx = p[i - 1].x + tx * k, qy = p[i - 1].y + ty * k;
    const dd = Math.hypot(x - qx, y - qy);
    if (dd < bd) {
      bd = dd;
      // Right of travel: the direction (-ty, tx) rotated... on screen (y down), right is (-ty, tx).
      const lat = (x - qx) * -ty + (y - qy) * tx;
      best = { d: run + k, lat, x: qx, y: qy, tx, ty };
    }
    run += l;
  }
  return best;
}

/** A point beside the route: `d` along it, `lat` to the side (+ right). */
export function besideRoute(sys: Pick<StarSystem, "route">, d: number, lat: number): Vec {
  const r = routeAt(sys, d);
  return { x: r.x - r.ty * lat, y: r.y + r.tx * lat };
}

/**
 * Like onRoute, but only looking along the route within `win` px of distance `d0` (where the
 * point was last): a winding route's nearest stretch overall can be a far one, so this keeps a
 * moving point's distance along it continuous.
 */
export function onRouteNear(sys: Pick<StarSystem, "route">, x: number, y: number, d0: number, win: number): { d: number; lat: number } {
  const p = sys.route.pts;
  let bd = Infinity, best = { d: Math.max(0, d0), lat: 0 }, run = 0;
  for (let i = 1; i < p.length; i++) {
    const sx = p[i].x - p[i - 1].x, sy = p[i].y - p[i - 1].y, l = Math.hypot(sx, sy) || 1;
    if (run + l >= d0 - win && run <= d0 + win) {
      const tx = sx / l, ty = sy / l;
      const lo = Math.max(0, d0 - win - run), hi = Math.min(l, d0 + win - run);
      const k = Math.max(lo, Math.min(hi, (x - p[i - 1].x) * tx + (y - p[i - 1].y) * ty));
      const qx = p[i - 1].x + tx * k, qy = p[i - 1].y + ty * k;
      const dd = Math.hypot(x - qx, y - qy);
      if (dd < bd) { bd = dd; best = { d: run + k, lat: (x - qx) * -ty + (y - qy) * tx }; }
    }
    run += l;
  }
  return best;
}
