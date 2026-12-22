// Finding the way around the ship's floor grid: distance fields over open tiles (8-connected, no
// cutting corners past blocked tiles), used by passengers and by bots to turn "go there" into a
// stick direction. The layout changes only when things are placed, so fields are cached by the
// floor plan (grid.HULL_KEY), the layout (`state.blocked`) and goal tile, outside the state (pure geometry: safe for determinism).

import { GRID_H, GRID_W, HULL_KEY, TILE, idx, inGrid, isFloor, stepWall, tileAt, tileCenter, tileKind, walkable } from "./grid.ts";
import type { GameState } from "./types.ts";

const fields = new Map<string, Int32Array>();
const NB = [[1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10], [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14]] as const;
const FAR = 1 << 30;

function open(blocked: readonly number[], tx: number, ty: number) {
  return inGrid(tx, ty) && isFloor(tileKind(tx, ty)) && !blocked[idx(tx, ty)];
}

/** Distance field (tenths of a tile) to a goal tile. The goal may be blocked (a thing): then the
 *  field leads to the open tiles around it. */
function field(s: GameState, gx: number, gy: number): Int32Array {
  const key = `${HULL_KEY}|${s.blocked.join("")}|${gx},${gy}`;
  let f = fields.get(key);
  if (f) return f;
  f = new Int32Array(GRID_W * GRID_H).fill(FAR);
  const buckets: number[][] = [];
  const seed = (tx: number, ty: number, d: number) => {
    if (!open(s.blocked, tx, ty) || f![idx(tx, ty)] <= d) return;
    f![idx(tx, ty)] = d; (buckets[d] ??= []).push(idx(tx, ty));
  };
  if (open(s.blocked, gx, gy)) seed(gx, gy, 0);
  else for (const [dx, dy, c] of NB) if (!stepWall(gx, gy, dx, dy)) seed(gx + dx, gy + dy, c - 10);
  for (let d = 0; d < buckets.length; d++) {
    const b = buckets[d];
    if (!b) continue;
    for (const c of b) {
      if (f[c] !== d) continue;
      const i = c % GRID_W, j = Math.floor(c / GRID_W);
      for (const [di, dj, cost] of NB) {
        const ni = i + di, nj = j + dj;
        if (!open(s.blocked, ni, nj)) continue;
        if (di && dj && (!open(s.blocked, ni, j) || !open(s.blocked, i, nj))) continue;
        if (stepWall(i, j, di, dj)) continue;
        const nd = d + cost, n = idx(ni, nj);
        if (nd < f[n]) { f[n] = nd; (buckets[nd] ??= []).push(n); }
      }
    }
  }
  if (fields.size > 3000) fields.clear();
  fields.set(key, f);
  return f;
}

/** Is the straight line between two ship-frame points walkable all the way? */
export function clearLine(s: GameState, x0: number, y0: number, x1: number, y1: number) {
  const d = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.ceil(d / 8);
  for (let k = 1; k < n; k++) if (!walkable(s, x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n)) return false;
  return true;
}

/** Walking distance (px) between two ship-frame points, or Infinity if there's no way. */
export function pathLength(s: GameState, x0: number, y0: number, x1: number, y1: number) {
  const a = tileAt(x0, y0), b = tileAt(x1, y1);
  if (a.tx === b.tx && a.ty === b.ty) return Math.hypot(x1 - x0, y1 - y0);
  const f = field(s, b.tx, b.ty);
  const d = inGrid(a.tx, a.ty) ? f[idx(a.tx, a.ty)] : FAR;
  if (d >= FAR) return Infinity;
  return (d / 10) * TILE + TILE / 2;
}

/**
 * Which way to head from (x, y) to reach (gx, gy): a unit direction (0,0 when there) and the
 * remaining walking distance. Heads straight when the line is clear, else follows the field.
 */
export function navStep(s: GameState, x: number, y: number, gx: number, gy: number): { dx: number; dy: number; dist: number } {
  const direct = Math.hypot(gx - x, gy - y);
  if (direct < 3) return { dx: 0, dy: 0, dist: direct };
  if (direct < 260 && clearLine(s, x, y, gx, gy)) return { dx: (gx - x) / direct, dy: (gy - y) / direct, dist: direct };
  const g = tileAt(gx, gy), a = tileAt(x, y);
  const f = field(s, g.tx, g.ty);
  const here = inGrid(a.tx, a.ty) ? f[idx(a.tx, a.ty)] : FAR;
  if (here >= FAR) return { dx: (gx - x) / direct, dy: (gy - y) / direct, dist: Infinity };
  // Walk the field downhill a few tiles, aiming at the farthest tile center in a clear line.
  let ci = a.tx, cj = a.ty, aim = tileCenter(a.tx, a.ty), aimed = false;
  for (let k = 0; k < 6; k++) {
    let best = -1, bv = f[idx(ci, cj)];
    for (const [di, dj] of NB) {
      const ni = ci + di, nj = cj + dj;
      if (!inGrid(ni, nj)) continue;
      if (di && dj && (!open(s.blocked, ni, cj) || !open(s.blocked, ci, nj))) continue;
      if (stepWall(ci, cj, di, dj)) continue;
      const v = f[idx(ni, nj)];
      if (v < bv) { bv = v; best = idx(ni, nj); }
    }
    if (best < 0) break;
    ci = best % GRID_W; cj = Math.floor(best / GRID_W);
    const c = tileCenter(ci, cj);
    if (k === 0 || clearLine(s, x, y, c.x, c.y)) { aim = c; aimed = true; } else break;
  }
  // Last tile before the goal: go straight for the goal if it's in view.
  if (clearLine(s, x, y, gx, gy)) aim = { x: gx, y: gy };
  else if (!aimed) aim = { x: gx, y: gy };
  const ax = aim.x - x, ay = aim.y - y, al = Math.hypot(ax, ay) || 1;
  return { dx: ax / al, dy: ay / al, dist: (here / 10) * TILE + direct * 0 };
}
