// v1 compatibility: the old wreck's named spots, kept so the v1 renderer and sound still compile.
// @deprecated: rules v2 use the floor grid (grid.ts) and placed things (`state.things`).
// New code should import from grid.ts.

import { CORE_TILE, HELM_SEAT, HULL_OUTLINE, LINE_TILES, TILE, tileCenter } from "./grid.ts";

export { SHIP_CENTER, CREW_R, hullDistance, nearestHullPoint } from "./grid.ts";

export interface Pt { x: number; y: number }
export type Rect = readonly [x0: number, y0: number, x1: number, y1: number];

/** @deprecated The hull outline (now traced from the grid). */
export const HULL = HULL_OUTLINE;
/** @deprecated The Core's tile center. */
export const CORE = { ...tileCenter(CORE_TILE.tx, CORE_TILE.ty), r: TILE / 2 };
/** @deprecated The jump drive: the helm (where the power line ends). */
export const JUMP_DRIVE = tileCenter(HELM_SEAT.tx, HELM_SEAT.ty - 1);
/** @deprecated Guns are placed things now. The nose. */
export const GUN = tileCenter(HELM_SEAT.tx, 0);
/** @deprecated Hatches are placed things now. */
export const HATCH = { x: tileCenter(0, 9).x, y: tileCenter(0, 9).y, outside: { x: tileCenter(0, 9).x - TILE, y: tileCenter(0, 9).y } };
/** @deprecated Part slots: the power line's tiles, from the Core up. */
export const PART_SLOTS: Pt[] = LINE_TILES.map((t) => tileCenter(t.tx, t.ty));
/** @deprecated v1 power-cell sockets (off the ship now). */
export const SOCKETS = {
  guns: { rect: [-200, -200, -160, -160] as Rect, spot: { x: -180, y: -140 } },
  shields: { rect: [-200, -200, -160, -160] as Rect, spot: { x: -180, y: -140 } },
  engines: { rect: [-200, -200, -160, -160] as Rect, spot: { x: -180, y: -140 } },
  lamps: { rect: [-200, -200, -160, -160] as Rect, spot: { x: -180, y: -140 } },
} as const;

export function inPoly(p: readonly number[], x: number, y: number) {
  let inside = false;
  for (let i = 0, j = p.length / 2 - 1; i < p.length / 2; j = i++) {
    const xi = p[i * 2], yi = p[i * 2 + 1], xj = p[j * 2], yj = p[j * 2 + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Push a polygon's edges out (d > 0) or in (d < 0), in layout pixels (same as three/wreck.ts). */
export function offsetPoly(p: readonly number[], d: number) {
  const n = p.length / 2;
  let area = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; }
  const sgn = Math.sign(area);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n, b = (i + 1) % n;
    const e1 = [p[i * 2] - p[a * 2], p[i * 2 + 1] - p[a * 2 + 1]], e2 = [p[b * 2] - p[i * 2], p[b * 2 + 1] - p[i * 2 + 1]];
    const l1 = Math.hypot(e1[0], e1[1]), l2 = Math.hypot(e2[0], e2[1]);
    const n1 = [sgn * e1[1] / l1, -sgn * e1[0] / l1], n2 = [sgn * e2[1] / l2, -sgn * e2[0] / l2];
    let bx = n1[0] + n2[0], by = n1[1] + n2[1];
    const bl = Math.hypot(bx, by) || 1; bx /= bl; by /= bl;
    const k = Math.min(2.5, 1 / Math.max(0.3, bx * n1[0] + by * n1[1]));
    out.push(p[i * 2] + bx * d * k, p[i * 2 + 1] + by * d * k);
  }
  return out;
}
