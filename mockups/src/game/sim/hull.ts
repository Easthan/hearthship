// The ship's floor plan (redesign §1, Ethan 17 Dec: "the ship and add-ons are procedural and part
// of your run"). Each run starts with a SMALL ship generated from its seed (a hull style x width x
// length, bigger for big crews; each style with its own silhouette: tapered noses, angled
// shoulders, sponsons, wings, stepped sterns), always with a nose (the cockpit: the Helm), the
// power line down the middle to the Core and its lever, a hold at the stern with the delivery pad,
// and runs of side wall where guns and hatches go.
//
// During the run the crew find MODULES (bolt-on rooms: salvaged from pirates, offered in build
// breaks) and carry them to an ATTACH POINT on the hull, like a box: a ghost shows where it bolts
// on. Placing one merges it into the hull (the wall between opens up), adds floor, wall spots on
// its outer wall, one more part slot on the power line, and whatever it brings (a gun bay comes
// with a gun box, a lounge with a bunk, ...). Modules are placed in build breaks.
//
// Everything here is SHIP FRAME tiles on grid.ts's fixed canvas. The plan is `state.hull.rows`.

import { isWallKind, newBox, putOnPad, refreshLayout } from "./build.ts";
import {
  GRID_H, GRID_W, HELM_SEAT, PAD_TILES, SHIP_CENTER, TILE, idx, isFloor, loadPlan, reachableTiles, tileCenter, tileOfChar, useHull, wallSpot,
} from "./grid.ts";
import { T } from "./tuning.ts";
import type { AttachPoint, Box, GameState, Hull, HullStyle, ModuleKind, ShipModule, ThingKind } from "./types.ts";

export const HULL_STYLES: readonly HullStyle[] = ["dart", "barge", "round", "hauler", "winged"];
export const MODULE_KINDS: readonly ModuleKind[] = ["deck", "gunBay", "hatchBay", "hold", "lounge", "engine", "mast"];
/** What each module brings aboard (as a box to place inside), if anything. */
export const MODULE_BRINGS: Record<ModuleKind, ThingKind | null> = {
  deck: null, gunBay: "gun", hatchBay: "hatch", hold: "ammo", lounge: "bunk", engine: null, mast: "lamp",
};

/** A small seeded generator of its own, so the ship depends only on its seed. */
function rngOf(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A short stable key for a plan (FNV-1a). */
function keyOf(rows: readonly string[]) {
  let h = 0x811c9dc5;
  for (const r of rows) for (let i = 0; i < r.length; i++) { h ^= r.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

/**
 * The starting ship for a seed and crew size. Interior width 5 / 7 / 9 tiles and 10-14 rows by
 * crew size (1-3, 4-5, 6-8), shaped by the style (and the seed within the style), so each ship has
 * its own silhouette from the floor plan itself:
 *   dart    a long tapered nose, swept shoulders, a stepped stern with an engine stub
 *   barge   boxy with cut corners, one or two side sponsons (bulges), a stepped stern
 *   round   an egg: rounded nose and stern, widest a little behind the middle (7+ wide)
 *   hauler  a narrow cockpit, angled shoulders, a wide hold, cargo pods at the stern
 *   winged  a slim body with swept wings amidships (and tail fins on some)
 * Always symmetric about the power line, so the floor stays one piece; every row at least 3
 * tiles wide, so the helm, the Core and its lever, and the pad always fit.
 */
export function makeHull(seed: number, crew: number): Hull {
  const r = rngOf(seed);
  const style = HULL_STYLES[Math.floor(r() * HULL_STYLES.length)];
  const big = crew >= 6, mid = crew >= 4;
  let iw = big ? 9 : mid ? 7 : r() < 0.35 ? 5 : 7;
  if (style === "round") iw = Math.max(7, iw); // (an egg needs the width to round off)
  const R = (big ? 13 : mid ? 12 : 10) + (r() < 0.5 ? 1 : 0);
  const L = mid ? 4 : 3; // part slots on the main line
  const max = (iw - 1) / 2;
  const hw = profile(style, R, max, r);
  const cx = Math.floor(GRID_W / 2);
  const ty0 = Math.floor((GRID_H - (R + 2)) / 2) - 1; // the nose's wall row (stern room below for modules)
  const g: string[][] = Array.from({ length: GRID_H }, () => new Array(GRID_W).fill(" "));
  for (let i = 0; i < R; i++) for (let dx = -hw[i]; dx <= hw[i]; dx++) g[ty0 + 1 + i][cx + dx] = ".";
  // Walls round the floor.
  for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++) {
    if (g[ty][tx] !== " ") continue;
    let near = false;
    for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if (g[ty + dy]?.[tx + dx] === ".") { near = true; break; }
    if (near) g[ty][tx] = "W";
  }
  // The fixed things and special tiles down the middle.
  const row = (i: number) => ty0 + 1 + i;
  g[row(1)][cx] = "H";
  for (let k = 0; k < L; k++) g[row(3 + k)][cx] = "|";
  g[row(3 + L)][cx] = "C";
  g[row(3 + L)][cx - 1] = "L";
  for (let dx = -1; dx <= 1; dx++) g[row(R - 2)][cx + dx] = "P";
  const rows = g.map((x) => x.join(""));
  const hull: Hull = { seed, style, width: iw, length: R, rows, key: keyOf(rows), modules: [], attach: [] };
  return hull;
}

/** Half-widths (floor tiles either side of the middle) row by row, nose first. */
function profile(style: HullStyle, R: number, max: number, r: () => number): number[] {
  const last = R - 1;
  const w = new Array<number>(R).fill(max);
  const span = (from: number, n: number, v: number) => { for (let i = from; i < from + n && i < R; i++) if (i >= 0) w[i] = v; };
  // A nose tapering from `tip` at row 0 to full width at row `rows`.
  const taper = (rows: number, tip: number) => { for (let i = 0; i < rows; i++) w[i] = Math.min(w[i], Math.round(tip + ((max - tip) * i) / rows)); };
  switch (style) {
    case "dart": {
      taper(3 + (r() < 0.5 ? 1 : 0) + (max >= 4 ? 1 : 0), 1);
      if (r() < 0.6) { w[last] = max - 2; w[last - 1] = max - 1; } else w[last] = max - 1;
      break;
    }
    case "barge": {
      w[0] = max - 1;
      w[last] = max - 1;
      if (r() < 0.5) w[last - 1] = max - 1;
      // Sponsons: one long bulge or two short ones, a tile out either side.
      if (r() < 0.5) span(3 + Math.floor(r() * 2), 3 + Math.floor(r() * 2), max + 1);
      else { span(3, 2, max + 1); span(R - 5, 2, max + 1); }
      break;
    }
    case "round": {
      // An egg: a rounded nose, widest a little behind the middle, a rounder, shorter stern.
      const at = 0.56 + r() * 0.06;
      for (let i = 0; i < R; i++) {
        const t = i / (R - 1), k = (t - at) / (t < at ? at + 0.06 : 1 - at + 0.06);
        w[i] = Math.min(max, Math.round(max * Math.sqrt(Math.max(0, 1 - k * k)) + 0.2));
      }
      break;
    }
    case "hauler": {
      const c = 2 + (r() < 0.5 ? 1 : 0);
      span(0, c, max - 2);
      w[c] = max - 1; // the angled shoulder
      if (r() < 0.6) span(last - 3, 3, max + 1); // cargo pods
      w[last] = max - 1;
      break;
    }
    case "winged": {
      const body = max >= 3 ? max - 1 : max;
      w.fill(body);
      w[0] = body - 1;
      const a = Math.floor(R * (0.3 + r() * 0.1)), n = 3 + (r() < 0.5 ? 1 : 0);
      w[a] = body + 1; span(a + 1, n - 1, body + 2); w[a + n] = body + 1; // swept wings
      if (r() < 0.5) w[last] = body + 1; // tail fins
      break;
    }
  }
  // (Row 0 at least 3 wide too: a one-tile tip would only be reached through the helm.)
  return w.map((x) => Math.max(1, x));
}

// ------------------------------------------------------------------ attach points

/** Module kinds that bolt on at the stern (on the spine), and as mirrored side rooms. */
export const STERN_KINDS: readonly ModuleKind[] = ["engine"];
export const SIDE_KINDS: readonly ModuleKind[] = ["deck", "gunBay", "hatchBay", "hold", "lounge", "mast"];

/**
 * Where a module can bolt on, so the ship stays a real ship (critic v3 §5):
 * - the STERN, on the spine: a 5 x 4 room below the stern wall, centered on the power line
 *   (engines only; another engine can go on below an engine);
 * - the SIDES, amidships, in MIRRORED PAIRS: a 4 x 5 room outside a straight 3-row run of the
 *   hull's own body wall (not a wing, fin, sponson or pod, which stay as they are; not the nose
 *   or the stern rows), at the same rows on both sides. Bolting a room onto either bolts its
 *   twin onto the other.
 * Recomputed whenever the ship changes; `ok` is false while something on the hull is in the way
 * (a gun or hatch on a wall that would open up or be covered, or a thing that would cut the
 * floor off), on either side of a pair.
 */
export function findAttach(s: GameState): AttachPoint[] {
  const rows = s.hull.rows;
  const ch = (tx: number, ty: number) => (tx >= 0 && ty >= 0 && tx < GRID_W && ty < GRID_H ? rows[ty][tx] : "#");
  const kind = (tx: number, ty: number) => (ch(tx, ty) === "#" ? "out" : tileOfChar(ch(tx, ty)));
  const floorish = (tx: number, ty: number) => isFloor(kind(tx, ty) as never);
  const cx = Math.floor(GRID_W / 2);
  // The original hull (modules' rooms left out): its rows and body half-width.
  const inModule = (tx: number, ty: number) => s.hull.modules.some((m) => tx >= m.tx && tx < m.tx + m.w && ty >= m.ty && ty < m.ty + m.h
    && !m.door.some((d) => d.tx === tx && d.ty === ty));
  const half: number[] = new Array(GRID_H).fill(-1);
  for (let ty = 0; ty < GRID_H; ty++) {
    if (!floorish(cx, ty) || inModule(cx, ty)) continue;
    let k = 0;
    while (floorish(cx + k + 1, ty) && !inModule(cx + k + 1, ty) && !s.hull.modules.some((m) => m.door.some((d) => d.tx === cx + k + 1 && d.ty === ty))) k++;
    half[ty] = k;
  }
  const bodyRows = half.map((h, ty) => (h >= 0 ? ty : -1)).filter((ty) => ty >= 0);
  const nose = bodyRows.length ? bodyRows[0] : 0, stern = bodyRows.length ? bodyRows[bodyRows.length - 1] : GRID_H - 1;
  const counts = new Map<number, number>();
  for (const ty of bodyRows) counts.set(half[ty], (counts.get(half[ty]) ?? 0) + 1);
  let body = 0, bc = -1;
  for (const [h, c] of counts) if (c > bc || (c === bc && h > body)) { body = h; bc = c; }

  const out: AttachPoint[] = [];
  const add = (side: AttachPoint["side"], tx: number, ty: number, w: number, h: number, door: { tx: number; ty: number }[]) => {
    const rot = side === "right" ? 0 : side === "stern" ? Math.PI / 2 : Math.PI;
    const mx = door.reduce((a, d) => a + tileCenter(d.tx, d.ty).x, 0) / door.length, my = door.reduce((a, d) => a + tileCenter(d.tx, d.ty).y, 0) / door.length;
    const a: AttachPoint = { id: out.length, side, tx, ty, w, h, rot, door, x: mx, y: my, ok: true, why: "",
      kinds: [...(side === "stern" ? STERN_KINDS : SIDE_KINDS)], mirror: -1 };
    out.push(a);
    return a;
  };
  // A side room's spot (rect 4 wide x 5 tall sharing the body wall column), or null.
  const sideAt = (side: "left" | "right", t0: number) => {
    const inner = [t0 + 1, t0 + 2, t0 + 3];
    // Amidships: clear of the nose's first two rows and the stern's last row.
    if (inner[0] < nose + 2 || inner[2] > stern - 1) return null;
    const dir = side === "right" ? 1 : -1;
    // (The body's width or a tile in from it: never a wider wing, fin, sponson or pod row.)
    const h0 = half[inner[1]];
    if (h0 > body || h0 < body - 1) return null;
    const wx = cx + dir * (h0 + 1);
    // The hull's own body wall (not a wing, fin, sponson or pod), straight for three rows.
    if (inner.some((ty) => half[ty] !== h0 || kind(wx, ty) !== "wall" || !floorish(wx - dir, ty))) return null;
    for (let ty = t0; ty <= t0 + 4; ty++) for (let k = 1; k <= 3; k++) {
      const c = kind(wx + dir * k, ty);
      const ring = ty === t0 || ty === t0 + 4 || k === 3;
      if (c === "out" || (ring ? c !== "space" && c !== "wall" : c !== "space")) return null;
    }
    if (kind(wx, t0) === "out" || kind(wx, t0 + 4) === "out") return null;
    return { tx: side === "right" ? wx : wx - 3, door: inner.map((ty) => ({ tx: wx, ty })) };
  };
  // Sides: mirrored pairs.
  let last = -99;
  for (let t0 = 0; t0 + 4 < GRID_H; t0++) {
    if (t0 < last + 4) continue;
    const L = sideAt("left", t0), R = sideAt("right", t0);
    if (!L || !R) continue;
    const a = add("left", L.tx, t0, 4, 5, L.door), b = add("right", R.tx, t0, 4, 5, R.door);
    a.mirror = b.id; b.mirror = a.id;
    last = t0;
  }
  // Stern: on the spine (rect 5 wide x 4 tall sharing the bottom wall row under the power line).
  {
    const t0 = cx - 2, inner = [cx - 1, cx, cx + 1];
    const edge = inner.map((tx) => { for (let ty = GRID_H - 1; ty >= 0; ty--) if (kind(tx, ty) !== "space") return ty; return -1; });
    const wy = edge[0];
    let fits = wy >= 0 && edge.every((e) => e === wy) && inner.every((tx) => kind(tx, wy) === "wall" && floorish(tx, wy - 1));
    for (let tx = t0; tx <= t0 + 4 && fits; tx++) for (let k = 1; k <= 3; k++) {
      const c = kind(tx, wy + k);
      const ring = tx === t0 || tx === t0 + 4 || k === 3;
      if (c === "out" || (ring ? c !== "space" && c !== "wall" : c !== "space")) { fits = false; break; }
    }
    if (fits) add("stern", t0, wy, 5, 4, inner.map((tx) => ({ tx, ty: wy })));
  }
  for (const a of out) {
    const why = blockedWhy(s, a.mirror !== undefined && a.mirror >= 0 ? [a, out[a.mirror]] : [a]);
    a.ok = why === ""; a.why = why;
  }
  return out;
}

/** The plan with a module merged in at an attach point (`slotCh`: the module's part-slot char,
 *  or null for a twin, which shares its pair's slot). */
function merged(rows: readonly string[], a: AttachPoint, slotCh: string | null, variant: number): { rows: string[]; tiles: { tx: number; ty: number }[]; slot: { tx: number; ty: number } } {
  const g = rows.map((r) => [...r]);
  const tiles: { tx: number; ty: number }[] = [];
  for (let ty = a.ty; ty < a.ty + a.h; ty++) for (let tx = a.tx; tx < a.tx + a.w; tx++) {
    const ring = tx === a.tx || ty === a.ty || tx === a.tx + a.w - 1 || ty === a.ty + a.h - 1;
    if (ring) { if (g[ty][tx] === " ") g[ty][tx] = "W"; }
    else { g[ty][tx] = "."; tiles.push({ tx, ty }); }
  }
  for (const d of a.door) g[d.ty][d.tx] = ".";
  // Its part slot: on the outer edge (variant 0: first row, 1: last row) or by the door (2).
  const outer = tiles.filter((t) => (a.side === "right" ? t.tx === a.tx + a.w - 2 : a.side === "left" ? t.tx === a.tx + 1 : t.ty === a.ty + a.h - 2));
  const innerT = tiles.filter((t) => !outer.includes(t));
  const slot = variant === 2 && innerT.length ? innerT[Math.floor(innerT.length / 2)] : variant === 1 ? outer[outer.length - 1] : outer[0];
  if (slotCh !== null) g[slot.ty][slot.tx] = slotCh;
  return { rows: g.map((r) => r.join("")), tiles, slot };
}

/** Why a module (or a mirrored pair) can't bolt on here right now ("" if it can). */
function blockedWhy(s: GameState, pts: AttachPoint[]): AttachPoint["why"] {
  // A gun or hatch on a wall tile that opens up, or whose outside gets covered.
  let rows: readonly string[] = s.hull.rows;
  const tiles: { tx: number; ty: number }[] = [];
  for (const a of pts) { const m = merged(rows, a, a === pts[0] ? "9" : null, 0); rows = m.rows; tiles.push(...m.tiles); }
  loadPlan(rows, "trial");
  let why: AttachPoint["why"] = "";
  for (const t of s.things) {
    if (!isWallKind(t.kind)) continue;
    const w = wallSpot(t.tx, t.ty);
    if (!w || Math.abs(w.facing - t.facing) > 0.01) { why = "wallThing"; break; }
  }
  if (!why) {
    // Everything still reachable on foot (a crate in the doorway would cut the room off).
    const seen = reachableTiles(s.blocked, HELM_SEAT.tx, HELM_SEAT.ty);
    for (const t of tiles) if (!seen[idx(t.tx, t.ty)]) { why = "doorway"; break; }
  }
  useHull(s);
  return why;
}

/** Does a module of this kind belong at this attach point? */
export const fitsKind = (a: AttachPoint, kind: ModuleKind) => !a.kinds || a.kinds.includes(kind);

/** Recompute the attach points (call when the plan or the things change). */
export function refreshAttach(s: GameState) {
  s.hull.attach = findAttach(s);
}

/** How many modules a ship can still take (attach points that exist). */
export const freeAttach = (s: GameState) => s.hull.attach.filter((a) => a.ok).length;

/**
 * Bolt a module on at an attach point: the plan merges, the power line gets a slot, and what it
 * brings arrives as an owned box inside it. Returns the module, or null if it can't go there.
 */
export function attachModule(s: GameState, attachId: number, kind: ModuleKind, look: number, variant: number): ShipModule | null {
  const a = s.hull.attach.find((x) => x.id === attachId);
  if (!a || !a.ok || !fitsKind(a, kind)) return null;
  const twinAt = a.mirror !== undefined && a.mirror >= 0 ? s.hull.attach.find((x) => x.id === a.mirror) ?? null : null;
  // (Part slots: one per module, or per mirrored pair.)
  const n = new Set(s.hull.modules.map((m) => `${m.slot.tx},${m.slot.ty}`)).size;
  // The pair's first room is the left one (its slot is the pair's).
  const first = twinAt && twinAt.side === "left" ? twinAt : a, second = first === a ? twinAt : a;
  const m = merged(s.hull.rows, first, String.fromCharCode(49 + Math.min(8, n)), variant);
  const mod: ShipModule = {
    id: s.nextId++, kind, look, variant, side: first.side, tx: first.tx, ty: first.ty, w: first.w, h: first.h, rot: first.rot,
    door: first.door.map((d) => ({ ...d })), tiles: m.tiles, slot: m.slot, twin: -1,
  };
  let rows = m.rows;
  let twin: ShipModule | null = null;
  if (second) {
    const m2 = merged(rows, second, null, variant);
    rows = m2.rows;
    twin = {
      id: s.nextId++, kind, look, variant, side: second.side, tx: second.tx, ty: second.ty, w: second.w, h: second.h, rot: second.rot,
      door: second.door.map((d) => ({ ...d })), tiles: m2.tiles, slot: { ...m.slot }, twin: mod.id,
    };
    mod.twin = twin.id;
  }
  s.hull.rows = rows;
  s.hull.key = keyOf(rows);
  s.hull.modules.push(mod);
  if (twin) s.hull.modules.push(twin);
  useHull(s);
  refreshLayout(s);
  refreshAttach(s);
  // What it brings (one for a pair), in the room you bolted on.
  const brings = MODULE_BRINGS[kind];
  if (brings) {
    const box: Box = newBox(s, brings, "kit");
    const room = a === first ? mod : twin ?? mod;
    const c = tileCenter(room.tiles[Math.floor(room.tiles.length / 2)].tx, room.tiles[Math.floor(room.tiles.length / 2)].ty);
    box.x = c.x; box.y = c.y;
    s.boxes.push(box);
  }
  s.events.push({ type: "moduleOn", module: mod.id, kind, side: first.side });
  if (twin) s.events.push({ type: "moduleOn", module: twin.id, kind, side: twin.side });
  return mod;
}

/** A module box (found, bought or offered): placed like any box, at an attach point. */
export function moduleBox(s: GameState, kind: ModuleKind, look: number, from: Box["from"], price = 0): Box {
  const b = newBox(s, "module", from, null, price);
  b.module = kind;
  b.look = look;
  return b;
}

/** Salvage: a module box lands on the delivery pad (kept for the next build break). */
export function salvageModule(s: GameState, kind: ModuleKind, look: number) {
  const b = moduleBox(s, kind, look, "kit");
  const onPad = s.boxes.filter((x) => x.carriedBy === null && x.state === "owned");
  s.boxes.push(b);
  putOnPad([...onPad, b]);
  s.events.push({ type: "salvage", kind });
}

/** Extra engine pods: the ship's top and cruise speed x this. */
export const engineBoost = (s: GameState) => 1 + T.engineModule * s.hull.modules.filter((m) => m.kind === "engine").length;

/**
 * The attach point a crew member carrying a module would use: the nearest one whose doorway is
 * within reach (standing inside by the wall), ok or not; null if none is near.
 */
export function attachFor(s: GameState, x: number, y: number, kind?: ModuleKind): AttachPoint | null {
  let best: AttachPoint | null = null, bd = Infinity;
  for (const a of s.hull.attach) {
    const d = Math.hypot(a.x - x, a.y - y) - (a.ok && (!kind || fitsKind(a, kind)) ? T.attachReach : 0);
    if (Math.hypot(a.x - x, a.y - y) < T.attachReach && d < bd) { bd = d; best = a; }
  }
  return best;
}

/** The best attach point for a module kind (bots, and boxes left at the end of a break). */
export function suggestAttach(s: GameState, kind: ModuleKind): AttachPoint | null {
  const ok = s.hull.attach.filter((a) => a.ok && fitsKind(a, kind));
  if (!ok.length) return null;
  const score = (a: AttachPoint) => {
    const fwd = -(a.y - SHIP_CENTER.y) / TILE; // nearer the nose = bigger
    switch (kind) {
      case "gunBay": return fwd + (a.side === "left" ? 0.1 : 0);
      case "hatchBay": case "lounge": case "hold": return -Math.abs(fwd) + (a.side === "left" ? 0.1 : 0);
      default: return a.side === "left" ? 0.1 : 0;
    }
  };
  return ok.reduce((b, a) => (score(a) > score(b) ? a : b));
}

/** The hold's middle row (for "near the hold" placing), from the pad. */
export const holdRow = () => (PAD_TILES.length ? PAD_TILES[0].ty - 1 : HELM_SEAT.ty + 6);
