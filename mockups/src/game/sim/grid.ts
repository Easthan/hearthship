// The ship's floor grid (redesign §1): walls, floor, the delivery pad and the power line, in the
// SHIP FRAME (layout px, ship's middle at SHIP_CENTER, nose up). The ship's floor plan is made per
// run from its seed (hull.ts: a few hull styles x widths x lengths, bigger for big crews) and grows
// during the run as modules are bolted on. The grid is a fixed canvas (GRID_W x GRID_H tiles);
// tiles outside the ship are "space".
//
//   tile (tx, ty): column tx 0..GRID_W-1 left to right, row ty 0..GRID_H-1 nose to stern.
//   Its center: (GRID_X0 + (tx + 0.5) * TILE, GRID_Y0 + (ty + 0.5) * TILE).
//
// The current floor plan lives in the state (`state.hull.rows`); `useHull(state)` loads it into
// this module (step() does it every tick; a view that only receives states should call it too).
// The arrays and objects exported here (GRID, FIXED, LINE_TILES, PAD_TILES, WALL_SPOTS,
// HULL_OUTLINE, HELM_SEAT, CORE_TILE) are updated IN PLACE when the plan changes; HULL_REACH
// and HULL_KEY are live bindings.

import type { GameState, ThingKind, TileKind, Vec } from "./types.ts";

export const TILE = 56;
/** The ship's middle in the ship frame (as v1: the TV frame's ship). */
export const SHIP_CENTER = { x: 880, y: 540 };
/** Crew radius on the floor (px). */
export const CREW_R = 16;
/** How near (px) a crew member's middle may come to a wall or a blocking thing: they're drawn
 *  bigger than CREW_R, and never stand in a wall's band. */
export const WALL_CLEAR = 23;

/** The canvas: room for the biggest ship plus modules on both sides and the stern. */
export const GRID_W = 21;
export const GRID_H = 24;
export const GRID_X0 = SHIP_CENTER.x - (GRID_W * TILE) / 2;
export const GRID_Y0 = SHIP_CENTER.y - (GRID_H * TILE) / 2;

/**
 * Floor-plan characters (state.hull.rows): W wall, . floor, P delivery pad, | power line,
 * H helm, C Core, L lever (fixed things stand on floor tiles), space outside. Nose up.
 */
export const tileOfChar = (ch: string): TileKind =>
  ch === "W" ? "wall" : ch === " " ? "space" : ch === "P" ? "pad" : ch === "|" ? "line" : "floor";

/** Every tile's kind, row by row (index ty * GRID_W + tx). */
export const GRID: TileKind[] = new Array(GRID_W * GRID_H).fill("space");

/** The fixed things' tiles. */
export const FIXED: { kind: ThingKind; tx: number; ty: number }[] = [];

export const idx = (tx: number, ty: number) => ty * GRID_W + tx;
export const inGrid = (tx: number, ty: number) => tx >= 0 && ty >= 0 && tx < GRID_W && ty < GRID_H;
export const tileKind = (tx: number, ty: number): TileKind => (inGrid(tx, ty) ? GRID[idx(tx, ty)] : "space");
export const tileCenter = (tx: number, ty: number): Vec => ({ x: GRID_X0 + (tx + 0.5) * TILE, y: GRID_Y0 + (ty + 0.5) * TILE });
export const tileAt = (x: number, y: number) => ({ tx: Math.floor((x - GRID_X0) / TILE), ty: Math.floor((y - GRID_Y0) / TILE) });
/** A floor-type tile (floor, pad or line): somewhere crew can stand when nothing blocks it. */
export const isFloor = (k: TileKind) => k === "floor" || k === "pad" || k === "line";
/** Part of the ship (not space): what outside things hit. */
export const isSolid = (k: TileKind) => k !== "space";

/** The power line's tiles: the main line from the Core upward (slot 0 is nearest the Core), then
 *  one slot per module in the order they were bolted on. */
export const LINE_TILES: { tx: number; ty: number }[] = [];
export const PAD_TILES: { tx: number; ty: number }[] = [];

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
export const WALL_SPOTS: { tx: number; ty: number; facing: number; ix: number; iy: number }[] = [];

/** The helm's seat: the floor tile below the helm (the pilot sits there, facing up). */
export const HELM_SEAT = { tx: 0, ty: 0 };
export const CORE_TILE: { kind: ThingKind; tx: number; ty: number } = { kind: "core", tx: 0, ty: 0 };

/** The hull's outline (SHIP FRAME): the edge of the solid tiles as one closed polygon, flat
 *  x0, y0, x1, y1, ... going clockwise on screen. For drawing the ship's shape. */
export const HULL_OUTLINE: number[] = [];
/** The hull's furthest reach from the ship's middle (px): bodies further than this plus their
 *  radius can't touch it (a cheap first test before hullGap). */
export let HULL_REACH = 0;
/** The loaded floor plan's key (state.hull.key): changes whenever the plan does. */
export let HULL_KEY = "";

/** The top (nose) and bottom (stern) of the hull, ship frame y. */
let TOP_Y = 0, BOTTOM_Y = 0;
export const shipTop = () => TOP_Y;
export const shipBottom = () => BOTTOM_Y;

/** The walls between rooms run along tile edges, so they take no floor: an edge's code is the tile
 *  left of it x 2, or the tile above it x 2 + 1. */
export const edgeCode = (tx: number, ty: number, below: boolean) => idx(tx, ty) * 2 + (below ? 1 : 0);
const WALLS = new Uint8Array(GRID_W * GRID_H * 2);
/** Is there a wall between a tile and its neighbor (dx, dy one step across or down)? */
export function wallAt(tx: number, ty: number, dx: number, dy: number): boolean {
  const ax = dx < 0 ? tx - 1 : tx, ay = dy < 0 ? ty - 1 : ty;
  return inGrid(ax, ay) && WALLS[edgeCode(ax, ay, dy !== 0)] === 1;
}
/** How near a wall between rooms a crew member's middle may come: slim walls, slim people, and a
 *  doorway you can walk through without lining up. */
export const INNER_CLEAR = 13;

/** Load a floor plan (rows of plan characters, GRID_H rows of GRID_W) into this module. */
export function loadPlan(rows: readonly string[], key: string, walls: readonly number[] = []) {
  if (key === HULL_KEY) return;
  HULL_KEY = key;
  WALLS.fill(0);
  for (const w of walls) WALLS[w] = 1;
  FIXED.length = 0; LINE_TILES.length = 0; PAD_TILES.length = 0; WALL_SPOTS.length = 0;
  const lineMain: { tx: number; ty: number }[] = [], lineMod: { tx: number; ty: number; n: number }[] = [];
  for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++) {
    const ch = rows[ty]?.[tx] ?? " ";
    GRID[idx(tx, ty)] = tileOfChar(ch === "|" || (ch >= "1" && ch <= "9") ? "|" : ch);
    if (ch === "H") FIXED.push({ kind: "helm", tx, ty });
    if (ch === "C") FIXED.push({ kind: "core", tx, ty });
    if (ch === "L") FIXED.push({ kind: "lever", tx, ty });
    if (ch === "|") lineMain.push({ tx, ty });
    if (ch >= "1" && ch <= "9") lineMod.push({ tx, ty, n: ch.charCodeAt(0) });
    if (ch === "P") PAD_TILES.push({ tx, ty });
  }
  lineMain.sort((a, b) => b.ty - a.ty || a.tx - b.tx);
  lineMod.sort((a, b) => a.n - b.n);
  LINE_TILES.push(...lineMain, ...lineMod.map(({ tx, ty }) => ({ tx, ty })));
  for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++) {
    const w = wallSpot(tx, ty);
    if (w) WALL_SPOTS.push({ tx, ty, ...w });
  }
  const h = FIXED.find((f) => f.kind === "helm")!, c = FIXED.find((f) => f.kind === "core")!;
  HELM_SEAT.tx = h.tx; HELM_SEAT.ty = h.ty + 1;
  CORE_TILE.tx = c.tx; CORE_TILE.ty = c.ty;
  HULL_OUTLINE.length = 0;
  HULL_OUTLINE.push(...traceOutline());
  let reach = 0, top = Infinity, bottom = -Infinity;
  for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++) {
    if (!isSolid(tileKind(tx, ty))) continue;
    const x0 = GRID_X0 + tx * TILE, y0 = GRID_Y0 + ty * TILE;
    for (const [x, y] of [[x0, y0], [x0 + TILE, y0], [x0, y0 + TILE], [x0 + TILE, y0 + TILE]]) reach = Math.max(reach, Math.hypot(x - SHIP_CENTER.x, y - SHIP_CENTER.y));
    top = Math.min(top, y0); bottom = Math.max(bottom, y0 + TILE);
  }
  HULL_REACH = reach; TOP_Y = top; BOTTOM_Y = bottom;
}

/** Load the state's floor plan (cheap when it hasn't changed). */
export function useHull(s: Pick<GameState, "hull">) { loadPlan(s.hull.rows, s.hull.key, s.hull.walls); }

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
  const R = 12;
  for (let j = ty - R; j <= ty + R; j++) for (let i = tx - R; i <= tx + R; i++) {
    if (!isSolid(tileKind(i, j))) continue;
    const x0 = GRID_X0 + i * TILE, y0 = GRID_Y0 + j * TILE;
    const d = Math.hypot(Math.max(x0 - x, 0, x - x0 - TILE), Math.max(y0 - y, 0, y - y0 - TILE));
    if (d < best) best = d;
  }
  if (best === Infinity) best = Math.hypot(x - SHIP_CENTER.x, y - SHIP_CENTER.y) - HULL_REACH;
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


/** A ship-frame point moved out (if needed) so a body of radius `need` there clears the hull. */
export function clearOfHull(x: number, y: number, need: number): Vec {
  if (Math.hypot(x - SHIP_CENTER.x, y - SHIP_CENTER.y) > HULL_REACH + need) return { x, y };
  const x0 = x, y0 = y;
  // (A few pushes out along the nearest hull point's normal: a long hull's corners can need more
  // than one; inside, first walk out along the ray from the ship's middle.)
  for (let k = 0; k < 6; k++) {
    let g = hullGap(x, y);
    if (g.d >= need - 0.5) return { x, y };
    if (g.d === 0) {
      const nx = g.nx, ny = g.ny;
      for (let j = 0; j < 40 && inHull(x, y); j++) { x += nx * TILE * 0.5; y += ny * TILE * 0.5; }
      g = hullGap(x, y);
      if (g.d >= need - 0.5) return { x, y };
    }
    x += g.nx * (need - g.d); y += g.ny * (need - g.d);
  }
  if (hullGap(x, y).d >= need - 0.5) return { x, y };
  // Last resort: straight out from the ship's middle until clear.
  const dx = x0 - SHIP_CENTER.x, dy = y0 - SHIP_CENTER.y, l = Math.hypot(dx, dy) || 1;
  let r = l;
  while (r < HULL_REACH + need + TILE && hullGap(SHIP_CENTER.x + (dx / l) * r, SHIP_CENTER.y + (dy / l) * r).d < need) r += TILE * 0.5;
  return { x: SHIP_CENTER.x + (dx / l) * r, y: SHIP_CENTER.y + (dy / l) * r };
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
    if (Math.hypot(ex, ey) < WALL_CLEAR) return false;
  }
  // ...and off the walls between rooms: this tile's own four edges, and the ends of the ones that
  // meet its corners (a doorway's posts).
  const R = INNER_CLEAR;
  if ((lx > TILE - R && wallAt(tx, ty, 1, 0)) || (lx < R && wallAt(tx, ty, -1, 0)) || (ly > TILE - R && wallAt(tx, ty, 0, 1)) || (ly < R && wallAt(tx, ty, 0, -1))) return false;
  for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
    if (Math.hypot(dx < 0 ? lx : TILE - lx, dy < 0 ? ly : TILE - ly) >= R) continue;
    if (wallAt(tx + dx, ty, 0, dy) || wallAt(tx, ty + dy, dx, 0)) return false;
  }
  return true;
}

/** Does going straight from one ship-frame point to another cross a wall between rooms? */
export function wallBetween(x0: number, y0: number, x1: number, y1: number): boolean {
  let a = tileAt(x0, y0);
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 6);
  for (let k = 1; k <= n; k++) {
    const b = tileAt(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n);
    if (b.tx === a.tx && b.ty === a.ty) continue;
    const dx = Math.sign(b.tx - a.tx), dy = Math.sign(b.ty - a.ty);
    if (dx && dy ? stepWall(a.tx, a.ty, dx, dy) : wallAt(a.tx, a.ty, dx, dy)) return true;
    a = b;
  }
  return false;
}
/** Is a step to a neighboring tile (diagonals too) shut off by a wall between rooms? A diagonal
 *  needs both ways round clear. */
export function stepWall(tx: number, ty: number, dx: number, dy: number): boolean {
  if (!dx || !dy) return wallAt(tx, ty, dx, dy);
  return wallAt(tx, ty, dx, 0) || wallAt(tx, ty, 0, dy) || wallAt(tx + dx, ty, 0, dy) || wallAt(tx, ty + dy, dx, 0);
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
      if (!open(nx, ny) || seen[idx(nx, ny)] || wallAt(tx, ty, dx, dy)) continue;
      seen[idx(nx, ny)] = 1;
      q.push(idx(nx, ny));
    }
  }
  return seen;
}

export const NEIGHBORS4 = D4;

function traceOutline(): number[] {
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
  } while (cur !== start && ++guard < 4000);
  return pts;
}

/** Until a game's plan is loaded: the classic 9 x 14 ship in the middle of the canvas (so
 *  anything that reads the grid at load time has a ship to look at). */
const CLASSIC = [
  "  WWWWW  ", " WW...WW ", " W..H..W ", " W.....W ", "WW..|..WW", "W...|...W", "W...|...W",
  "W...|...W", "W..LC...W", "W.......W", "W.......W", "W..PPP..W", "WW.....WW", " WWWWWWW ",
];
loadPlan(Array.from({ length: GRID_H }, (_, ty) => {
  const r = CLASSIC[ty - 5] ?? "";
  return (" ".repeat(6) + r).padEnd(GRID_W, " ").slice(0, GRID_W);
}), "classic");
