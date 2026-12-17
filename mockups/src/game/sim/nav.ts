// Finding the way around the wreck: a walk grid over the floor and cached distance fields, used
// by passengers in the sim and by bots to turn "go there" into a stick direction.
// Pure geometry, the same for every run, so caching it outside the game state is safe.

import { walkable } from "./layout.ts";

const CELL = 8;
const X0 = 660, Y0 = 160, W = 56, H = 94; // covers x 660..1108, y 160..912
const FREE = new Uint8Array(W * H);
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) FREE[j * W + i] = walkable(X0 + (i + 0.5) * CELL, Y0 + (j + 0.5) * CELL) ? 1 : 0;

const cellOf = (x: number, y: number) => {
  const i = Math.max(0, Math.min(W - 1, Math.floor((x - X0) / CELL)));
  const j = Math.max(0, Math.min(H - 1, Math.floor((y - Y0) / CELL)));
  return j * W + i;
};
const cx = (c: number) => X0 + ((c % W) + 0.5) * CELL;
const cy = (c: number) => Y0 + (Math.floor(c / W) + 0.5) * CELL;

/** The nearest free cell to a cell (by a small ring search). */
function freeNear(c: number) {
  if (FREE[c]) return c;
  const i0 = c % W, j0 = Math.floor(c / W);
  for (let r = 1; r < 12; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
    const i = i0 + di, j = j0 + dj;
    if (i >= 0 && j >= 0 && i < W && j < H && FREE[j * W + i]) return j * W + i;
  }
  return c;
}

const fields = new Map<number, Int32Array>();
const NB = [[1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10], [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14]];

/** Distance field (in tenths of a cell) to a goal cell; cached. */
function field(goal: number): Int32Array {
  let f = fields.get(goal);
  if (f) return f;
  f = new Int32Array(W * H).fill(1 << 30);
  // Dijkstra with a bucket queue (costs are small integers).
  const buckets: number[][] = [];
  f[goal] = 0;
  buckets[0] = [goal];
  for (let d = 0; d < buckets.length; d++) {
    const b = buckets[d];
    if (!b) continue;
    for (const c of b) {
      if (f[c] !== d) continue;
      const i = c % W, j = Math.floor(c / W);
      for (const [di, dj, cost] of NB) {
        const ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
        const n = nj * W + ni;
        if (!FREE[n]) continue;
        // No cutting corners past furniture.
        if (di && dj && (!FREE[j * W + ni] || !FREE[nj * W + i])) continue;
        const nd = d + cost;
        if (nd < f[n]) { f[n] = nd; (buckets[nd] ??= []).push(n); }
      }
    }
  }
  if (fields.size > 4000) fields.clear();
  fields.set(goal, f);
  return f;
}

/** Is the straight line between two points walkable all the way? */
export function clearLine(x0: number, y0: number, x1: number, y1: number) {
  const d = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.ceil(d / 6);
  for (let k = 1; k < n; k++) if (!walkable(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n)) return false;
  return true;
}

/** Walking distance between two points (px), or Infinity if there's no way. */
export function pathLength(x0: number, y0: number, x1: number, y1: number) {
  const f = field(freeNear(cellOf(x1, y1)));
  const d = f[freeNear(cellOf(x0, y0))];
  return d >= 1 << 30 ? Infinity : (d / 10) * CELL;
}

/**
 * Which way to head from (x, y) to reach (gx, gy): a unit direction (0,0 when there) and the
 * remaining walking distance. Heads straight when the line is clear, else follows the field,
 * looking a few cells ahead so paths are smooth.
 */
export function navStep(x: number, y: number, gx: number, gy: number): { dx: number; dy: number; dist: number } {
  const direct = Math.hypot(gx - x, gy - y);
  if (direct < 3) return { dx: 0, dy: 0, dist: direct };
  if (direct < 220 && clearLine(x, y, gx, gy)) return { dx: (gx - x) / direct, dy: (gy - y) / direct, dist: direct };
  const goal = freeNear(cellOf(gx, gy));
  const f = field(goal);
  let c = freeNear(cellOf(x, y));
  if (f[c] >= 1 << 30) return { dx: (gx - x) / direct, dy: (gy - y) / direct, dist: Infinity };
  const dist = (f[c] / 10) * CELL;
  // Walk the gradient up to 8 cells ahead, keeping the farthest cell we can see in a straight line.
  let aim = c;
  for (let k = 0; k < 8 && c !== goal; k++) {
    const i = c % W, j = Math.floor(c / W);
    let best = c;
    for (const [di, dj] of NB) {
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
      const n = nj * W + ni;
      if (FREE[n] && f[n] < f[best]) best = n;
    }
    if (best === c) break;
    c = best;
    if (k === 0 || clearLine(x, y, cx(c), cy(c))) aim = c;
  }
  const ax = cx(aim) - x, ay = cy(aim) - y, al = Math.hypot(ax, ay) || 1;
  return { dx: ax / al, dy: ay / al, dist };
}
