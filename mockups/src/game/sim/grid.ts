// The ship's floor grid (redesign §1): walls, floor, the delivery pad and the power line, in the
// SHIP FRAME (layout px, ship's middle at SHIP_CENTER, nose up). The bare ship starts with only
// these tiles plus the helm, the Core and its lever; everything else is placed on tiles.
//
//   tile (tx, ty): column tx 0..GRID_W-1 left to right, row ty 0..GRID_H-1 nose to stern.
//   Its center: (GRID_X0 + (tx + 0.5) * TILE, GRID_Y0 + (ty + 0.5) * TILE).

import type { GameState, ThingKind, TileKind, Vec } from "./types.ts";

export const TILE = 56;
/** The ship's middle in the ship frame (as v1: the TV frame's ship). */
export const SHIP_CENTER = { x: 880, y: 540 };
/** Crew radius on the floor (px). */
export const CREW_R = 16;

/**
 * W wall, . floor, P delivery pad, | power line, H helm, C Core, L lever (fixed things stand on
 * floor tiles), space outside. Nose up.
 */
const MAP = [
  "  WWWWW  ",
  " WW...WW ",
  " W..H..W ",
  " W.....W ",
  "WW..|..WW",
  "W...|...W",
  "W...|...W",
  "W...|...W",
  "W..LC...W",
  "W.......W",
  "W.......W",
  "W..PPP..W",
  "WW.....WW",
  " WWWWWWW ",
];
export const GRID_W = MAP[0].length;
export const GRID_H = MAP.length;
export const GRID_X0 = SHIP_CENTER.x - (GRID_W * TILE) / 2;
export const GRID_Y0 = SHIP_CENTER.y - (GRID_H * TILE) / 2;

/** Every tile's kind, row by row (index ty * GRID_W + tx). */
export const GRID: TileKind[] = MAP.flatMap((row) => [...row].map((ch): TileKind =>
  ch === "W" ? "wall" : ch === " " ? "space" : ch === "P" ? "pad" : ch === "|" ? "line" : "floor"));

/** The fixed things' tiles. */
export const FIXED: { kind: ThingKind; tx: number; ty: number }[] = [];
MAP.forEach((row, ty) => [...row].forEach((ch, tx) => {
  if (ch === "H") FIXED.push({ kind: "helm", tx, ty });
  if (ch === "C") FIXED.push({ kind: "core", tx, ty });
  if (ch === "L") FIXED.push({ kind: "lever", tx, ty });
}));

export const idx = (tx: number, ty: number) => ty * GRID_W + tx;
export const inGrid = (tx: number, ty: number) => tx >= 0 && ty >= 0 && tx < GRID_W && ty < GRID_H;
export const tileKind = (tx: number, ty: number): TileKind => (inGrid(tx, ty) ? GRID[idx(tx, ty)] : "space");
export const tileCenter = (tx: number, ty: number): Vec => ({ x: GRID_X0 + (tx + 0.5) * TILE, y: GRID_Y0 + (ty + 0.5) * TILE });
export const tileAt = (x: number, y: number) => ({ tx: Math.floor((x - GRID_X0) / TILE), ty: Math.floor((y - GRID_Y0) / TILE) });
/** A floor-type tile (floor, pad or line): somewhere crew can stand when nothing blocks it. */
export const isFloor = (k: TileKind) => k === "floor" || k === "pad" || k === "line";
/** Part of the ship (not space): what outside things hit. */
export const isSolid = (k: TileKind) => k !== "space";

/** The power line's tiles from the Core upward (slot 0 is nearest the Core). */
export const LINE_TILES: { tx: number; ty: number }[] = (() => {
  const out: { tx: number; ty: number }[] = [];
  for (let ty = GRID_H - 1; ty >= 0; ty--) for (let tx = 0; tx < GRID_W; tx++) if (tileKind(tx, ty) === "line") out.push({ tx, ty });
  return out;
})();
export const PAD_TILES: { tx: number; ty: number }[] = (() => {
  const out: { tx: number; ty: number }[] = [];
  for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++) if (tileKind(tx, ty) === "pad") out.push({ tx, ty });
  return out;
})();

const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/**
 * Which way a wall tile faces out, if a gun or hatch can go on it: it needs exactly one floor
 * neighbor (the tile you use it from) and open space straight across from that. Corners can't
 * take one. Returns the facing angle and the inside tile, or null.
 */
export function wallSpot(tx: number, ty: number): { facing: number; ix: number; iy: number } | null {
  if (tileKind(tx, ty) !== "wall") return null;
  const floors = D4.filter(([dx, dy]) => isFloor(tileKind(tx + dx, ty + dy)));
  if (floors.length !== 1) return null;
  const [dx, dy] = floors[0];
  if (tileKind(tx - dx, ty - dy) !== "space") return null;
  return { facing: Math.atan2(-dy, -dx), ix: tx + dx, iy: ty + dy };
}

/** Every wall tile a gun or hatch can go on. */
export const WALL_SPOTS: { tx: number; ty: number; facing: number; ix: number; iy: number }[] = (() => {
  const out: { tx: number; ty: number; facing: number; ix: number; iy: number }[] = [];
  for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++) {
    const w = wallSpot(tx, ty);
    if (w) out.push({ tx, ty, ...w });
  }
  return out;
})();

/** The helm's seat: the floor tile below the helm (the pilot sits there, facing up). */
export const HELM_SEAT = (() => { const h = FIXED.find((f) => f.kind === "helm")!; return { tx: h.tx, ty: h.ty + 1 }; })();
export const CORE_TILE = FIXED.find((f) => f.kind === "core")!;

// ------------------------------------------------------------------ frames

/** Ship frame -> world frame (the ship never turns). */
export const toWorld = (s: GameState, x: number, y: number): Vec => ({ x: s.ship.pos.x + x - SHIP_CENTER.x, y: s.ship.pos.y + y - SHIP_CENTER.y });
/** World frame -> ship frame. */
export const toShip = (s: GameState, x: number, y: number): Vec => ({ x: x - s.ship.pos.x + SHIP_CENTER.x, y: y - s.ship.pos.y + SHIP_CENTER.y });

/** Is a ship-frame point inside the ship's hull (any wall or floor tile)? */
export function inHull(x: number, y: number) {
  const { tx, ty } = tileAt(x, y);
  return isSolid(tileKind(tx, ty));
}

/** Distance (px) from a ship-frame point to the nearest part of the hull (0 inside). */
export function hullDistance(x: number, y: number) {
  if (inHull(x, y)) return 0;
  const { tx, ty } = tileAt(x, y);
  let best = Infinity;
  const R = 9;
  for (let j = ty - R; j <= ty + R; j++) for (let i = tx - R; i <= tx + R; i++) {
    if (!isSolid(tileKind(i, j))) continue;
    const x0 = GRID_X0 + i * TILE, y0 = GRID_Y0 + j * TILE;
    const d = Math.hypot(Math.max(x0 - x, 0, x - x0 - TILE), Math.max(y0 - y, 0, y - y0 - TILE));
    if (d < best) best = d;
  }
  if (best === Infinity) best = Math.hypot(x - SHIP_CENTER.x, y - SHIP_CENTER.y) - (GRID_H * TILE) / 2;
  return best;
}

/** The closest point on the hull's outside to a ship-frame point outside it. */
export function nearestHullPoint(x: number, y: number): Vec {
  let best = Infinity, bx = SHIP_CENTER.x, by = SHIP_CENTER.y;
  for (let j = 0; j < GRID_H; j++) for (let i = 0; i < GRID_W; i++) {
    if (!isSolid(tileKind(i, j))) continue;
    const x0 = GRID_X0 + i * TILE, y0 = GRID_Y0 + j * TILE;
    const px = Math.max(x0, Math.min(x0 + TILE, x)), py = Math.max(y0, Math.min(y0 + TILE, y));
    const d = Math.hypot(px - x, py - y);
    if (d < best) { best = d; bx = px; by = py; }
  }
  return { x: bx, y: by };
}

/** Distance (px) from a ship-frame point to the hull (exact at any range; 0 inside it) and the
 *  outward direction there (away from the nearest hull point; from the ship's middle if inside). */
export function hullGap(x: number, y: number): { d: number; nx: number; ny: number } {
  if (inHull(x, y)) {
    const dx = x - SHIP_CENTER.x, dy = y - SHIP_CENTER.y, l = Math.hypot(dx, dy) || 1;
    return { d: 0, nx: dx / l, ny: dy / l };
  }
  const p = nearestHullPoint(x, y);
  const dx = x - p.x, dy = y - p.y, l = Math.hypot(dx, dy) || 1;
  return { d: Math.hypot(dx, dy), nx: dx / l, ny: dy / l };
}

/** The hull's furthest reach from the ship's middle (px): bodies further than this plus their
 *  radius can't touch it (a cheap first test before hullGap). */
export const HULL_REACH = Math.hypot((GRID_W * TILE) / 2, (GRID_H * TILE) / 2);

/** A ship-frame point moved out (if needed) so a body of radius `need` there clears the hull. */
export function clearOfHull(x: number, y: number, need: number): Vec {
  if (Math.hypot(x - SHIP_CENTER.x, y - SHIP_CENTER.y) > HULL_REACH + need) return { x, y };
  let g = hullGap(x, y);
  if (g.d >= need) return { x, y };
  if (g.d === 0) {
    // Inside: walk out along the ray from the ship's middle.
    const nx = g.nx, ny = g.ny;
    for (let k = 0; k < 40 && inHull(x, y); k++) { x += nx * TILE * 0.5; y += ny * TILE * 0.5; }
    g = hullGap(x, y);
    if (g.d >= need) return { x, y };
  }
  return { x: x + g.nx * (need - g.d), y: y + g.ny * (need - g.d) };
}

// ------------------------------------------------------------------ walking

/** Is a tile open to walk on (a floor-type tile with nothing blocking it)? */
export const tileOpen = (s: GameState, tx: number, ty: number) => inGrid(tx, ty) && isFloor(tileKind(tx, ty)) && !s.blocked[idx(tx, ty)];

/** Is the floor free for a crew member's center here (walls and things, not other crew)? */
export function walkable(s: GameState, x: number, y: number) {
  const { tx, ty } = tileAt(x, y);
  if (!tileOpen(s, tx, ty)) return false;
  // Keep the body's radius off any closed tile around.
  const lx = x - (GRID_X0 + tx * TILE), ly = y - (GRID_Y0 + ty * TILE);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    if (tileOpen(s, tx + dx, ty + dy)) continue;
    const nx = dx < 0 ? lx : dx > 0 ? TILE - lx : 0, ny = dy < 0 ? ly : dy > 0 ? TILE - ly : 0;
    // Distance from the point to that neighbor tile's rect.
    const ex = dx === 0 ? 0 : nx, ey = dy === 0 ? 0 : ny;
    if (Math.hypot(ex, ey) < CREW_R) return false;
  }
  return true;
}

/** The nearest walkable point to (x, y). */
export function nearestWalkable(s: GameState, x: number, y: number): Vec {
  if (walkable(s, x, y)) return { x, y };
  let best: Vec | null = null, bd = Infinity;
  for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++) {
    if (!tileOpen(s, tx, ty)) continue;
    const c = tileCenter(tx, ty), d = Math.hypot(c.x - x, c.y - y);
    if (d < bd) { bd = d; best = c; }
  }
  return best ?? { x: SHIP_CENTER.x, y: SHIP_CENTER.y };
}

/** Distance from a point to a tile's square (0 inside). */
export function distToTile(x: number, y: number, tx: number, ty: number) {
  const x0 = GRID_X0 + tx * TILE, y0 = GRID_Y0 + ty * TILE;
  return Math.hypot(Math.max(x0 - x, 0, x - x0 - TILE), Math.max(y0 - y, 0, y - y0 - TILE));
}

/** Open floor tiles reachable on foot from a start tile (4-connected). */
export function reachableTiles(blocked: readonly number[], fromX: number, fromY: number): Uint8Array {
  const seen = new Uint8Array(GRID_W * GRID_H);
  const open = (tx: number, ty: number) => inGrid(tx, ty) && isFloor(tileKind(tx, ty)) && !blocked[idx(tx, ty)];
  if (!open(fromX, fromY)) return seen;
  const q = [idx(fromX, fromY)];
  seen[q[0]] = 1;
  while (q.length) {
    const c = q.pop()!, tx = c % GRID_W, ty = Math.floor(c / GRID_W);
    for (const [dx, dy] of D4) {
      const nx = tx + dx, ny = ty + dy;
      if (!open(nx, ny) || seen[idx(nx, ny)]) continue;
      seen[idx(nx, ny)] = 1;
      q.push(idx(nx, ny));
    }
  }
  return seen;
}

export const NEIGHBORS4 = D4;

/**
 * The hull's outline (SHIP FRAME): the edge of the solid tiles as one closed polygon, flat
 * x0, y0, x1, y1, ... going clockwise on screen. For drawing the ship's shape.
 */
export const HULL_OUTLINE: number[] = (() => {
  // Boundary edges between a solid tile and space, each as a directed edge with the solid on its right.
  const key = (x: number, y: number) => `${x},${y}`;
  const next = new Map<string, [number, number]>();
  for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++) {
    if (!isSolid(tileKind(tx, ty))) continue;
    // Corners in tile units; walk clockwise around each solid tile, keeping edges that face space.
    if (!isSolid(tileKind(tx, ty - 1))) next.set(key(tx, ty), [tx + 1, ty]); // top edge, left to right
    if (!isSolid(tileKind(tx + 1, ty))) next.set(key(tx + 1, ty), [tx + 1, ty + 1]); // right edge, down
    if (!isSolid(tileKind(tx, ty + 1))) next.set(key(tx + 1, ty + 1), [tx, ty + 1]); // bottom edge, right to left
    if (!isSolid(tileKind(tx - 1, ty))) next.set(key(tx, ty + 1), [tx, ty]); // left edge, up
  }
  const start = [...next.keys()][0];
  const pts: number[] = [];
  let cur = start, guard = 0;
  let prevDir = "";
  do {
    const [nx, ny] = next.get(cur)!;
    const [cx, cy] = cur.split(",").map(Number);
    const dir = `${Math.sign(nx - cx)},${Math.sign(ny - cy)}`;
    if (dir !== prevDir) pts.push(GRID_X0 + cx * TILE, GRID_Y0 + cy * TILE); // keep corners only
    prevDir = dir;
    cur = key(nx, ny);
  } while (cur !== start && ++guard < 1000);
  return pts;
})();
