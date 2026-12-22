// The ship's floor plan. EVERY RUN STARTS IN ONE SMALL, SHABBY ROOM and grows (Ethan, 22 Dec: "start
// in a single room, kind of crappy spaceship, and then each run can work from there"): the helm at the
// front, the power line down the middle to the Hearth and its lever, the delivery pad at the back.
//
// At every stop after that the crew are offered a few drifting ROOMS and bolt on ONE of them
// (build.ts: startBuild, takePick), at an ATTACH POINT on the hull: a ghost shows where it goes. A
// room is always the same clean 3 x 3 square with one door, lined up with the ship, so no odd corners
// ever form; rooms go on the sides, on the outer walls of other rooms, and engines at the stern. Each
// brings what it needs (a gun room a gun, a bunk room a bunk, ...), one more part slot on the power
// line, and a standing benefit (ROOM_POWERS below), so which ones you pick is how you play the run.
//
// Thin walls run along tile edges (grid.ts), so they cost no floor.
//
// Everything here is SHIP FRAME tiles on grid.ts's fixed canvas. The plan is `state.hull.rows`.

import { blocks, isWallKind, makeThing, newBox, refreshLayout } from "./build.ts";
import {
  GRID_H, GRID_W, HELM_SEAT, PAD_TILES, SHIP_CENTER, TILE, WALL_SPOTS, edgeCode, idx, loadPlan, reachableTiles, tileCenter, useHull, wallSpot,
} from "./grid.ts";
import { T } from "./tuning.ts";
import type { AttachPoint, Box, GameState, Hull, HullStyle, ModuleKind, Room, RoomKind, ShipModule, ThingKind } from "./types.ts";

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

/** The one room every ship starts as: tiles wide and long, by crew size. */
export const startSize = (crew: number) => ({ w: crew >= 3 ? 7 : 5, l: crew >= 6 ? 11 : 9 });
/** Rows between the starts of two rooms on the same side (they share the wall between them). */
const PITCH = 4;

/** The starting ship: one plain rectangular room. The seed picks its style (paint, wings, fins). */
export function makeHull(seed: number, crew: number): Hull {
  const r = rngOf(seed);
  const style = HULL_STYLES[Math.floor(r() * HULL_STYLES.length)];
  const { w: iw, l: R } = startSize(crew);
  const L = R - 7; // part slots on the main line (each room adds one)
  const max = (iw - 1) / 2;
  const cx = Math.floor(GRID_W / 2);
  const ty0 = Math.floor((GRID_H - (R + 2)) / 2) - 1; // the nose's wall row (stern room below for engines)
  const g: string[][] = Array.from({ length: GRID_H }, () => new Array(GRID_W).fill(" "));
  const tiles: { tx: number; ty: number }[] = [];
  for (let i = -1; i <= R; i++) for (let dx = -max - 1; dx <= max + 1; dx++) {
    const wall = i < 0 || i === R || Math.abs(dx) > max;
    g[ty0 + 1 + i][cx + dx] = wall ? "W" : ".";
    if (!wall) tiles.push({ tx: cx + dx, ty: ty0 + 1 + i });
  }
  // The fixed things and special tiles down the middle.
  const row = (i: number) => ty0 + 1 + i;
  g[row(1)][cx] = "H";
  for (let k = 0; k < L; k++) g[row(3 + k)][cx] = "|";
  g[row(3 + L)][cx] = "C";
  g[row(3 + L)][cx - 1] = "L";
  for (let dx = -1; dx <= 1; dx++) g[row(R - 2)][cx + dx] = "P";
  const hull: Hull = { seed, style, width: iw, length: R, rows: g.map((x) => x.join("")), key: "", modules: [], attach: [], rooms: [], walls: [] };
  addRoom(hull, "hearth", -1, tiles, []);
  hull.key = planKey(hull);
  return hull;
}

const planKey = (h: Pick<Hull, "rows" | "walls">) => keyOf([...h.rows, h.walls.join(",")]);

/** Add a room: a wall along every edge it shares with another room, except its doorway. */
function addRoom(h: Hull, kind: RoomKind, module: number, tiles: Room["tiles"], doors: Room["doors"]) {
  const mine = new Set(tiles.map((t) => idx(t.tx, t.ty)));
  const other = new Set(h.rooms.flatMap((r) => r.tiles.map((t) => idx(t.tx, t.ty))));
  const open = new Set(doors.map((d) => `${d.tx},${d.ty},${d.dx},${d.dy}`));
  for (const { tx, ty } of tiles) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const n = idx(tx + dx, ty + dy);
    if (mine.has(n) || !other.has(n) || open.has(`${tx},${ty},${dx},${dy}`)) continue;
    h.walls.push(edgeCode(dx < 0 ? tx - 1 : tx, dy < 0 ? ty - 1 : ty, dy !== 0));
  }
  h.rooms.push({ id: h.rooms.length, kind, module, tiles, doors });
}

/** The room a tile is in, if any. */
export const roomAt = (s: Pick<GameState, "hull">, tx: number, ty: number): Room | null =>
  s.hull.rooms.find((r) => r.tiles.some((t) => t.tx === tx && t.ty === ty)) ?? null;

/** How many rooms of a kind are aboard. */
export const roomsOf = (s: Pick<GameState, "hull">, kind: ModuleKind) => s.hull.modules.filter((m) => m.kind === kind).length;
/** What each room is good for, whatever stands in it:
 *  gun room: guns in it fire faster; airlock: hatches in it reach further; lookout: lamps in it show
 *  more of what's ahead (these three count as powered: build.ts refreshPowered); magazine: every gun
 *  holds more shells; bunk room: everyone you bring home pays more; workshop: the hull is mended more
 *  in every break; engine room: the ship flies faster (engineBoost). */
export const ROOM_POWERS: Partial<Record<ModuleKind, ThingKind>> = { gunBay: "gun", hatchBay: "hatch", mast: "lamp" };
export const maxShells = (s: GameState) => T.ammoPerBox + T.magazineShells * roomsOf(s, "hold");

// ------------------------------------------------------------------ attach points

/** Module kinds that bolt on at the stern (on the spine), and at the sides. */
export const STERN_KINDS: readonly ModuleKind[] = ["engine"];
export const SIDE_KINDS: readonly ModuleKind[] = ["deck", "gunBay", "hatchBay", "hold", "lounge", "mast"];

/**
 * Where a room can bolt on right now. Always on the same grid, so the ship stays tidy:
 * - the SIDES: two places down each side of the first room, and then on the outer wall of a room
 *   already there (so the ship spreads into wings);
 * - the STERN, on the spine: engines only, up to T.maxEngines, one behind the other.
 * Recomputed whenever the ship changes; `ok` is false while something on the hull is in the way.
 */
export function findAttach(s: GameState): AttachPoint[] {
  const home = s.hull.rooms[0].tiles;
  const x0 = Math.min(...home.map((t) => t.tx)), x1 = Math.max(...home.map((t) => t.tx));
  const y0 = Math.min(...home.map((t) => t.ty)), y1 = Math.max(...home.map((t) => t.ty));
  const cx = Math.floor(GRID_W / 2);
  const out: AttachPoint[] = [];
  const add = (side: AttachPoint["side"], tx: number, ty: number, w: number, h: number, door: { tx: number; ty: number }[]) => {
    if (tx < 0 || ty < 0 || tx + w > GRID_W || ty + h > GRID_H) return;
    const mid = tileCenter(door[1].tx, door[1].ty);
    out.push({ id: out.length, side, tx, ty, w, h, rot: side === "right" ? 0 : side === "stern" ? Math.PI / 2 : Math.PI, door, x: mid.x, y: mid.y,
      ok: true, why: "", kinds: [...(side === "stern" ? STERN_KINDS : SIDE_KINDS)] });
  };
  const off = Math.floor((y1 - y0 + 1 - 9) / 2);
  for (const t0 of [y0 + off, y0 + off + PITCH]) for (const side of ["left", "right"] as const) {
    // The outermost wall on this side at these rows: the first room's, or that of the last room out.
    let wall = side === "right" ? x1 + 1 : x0 - 1;
    for (const m of s.hull.modules) if (m.side === side && m.ty === t0) wall = side === "right" ? Math.max(wall, m.tx + m.w - 1) : Math.min(wall, m.tx);
    add(side, side === "right" ? wall : wall - 3, t0, 4, 5, [1, 2, 3].map((k) => ({ tx: wall, ty: t0 + k })));
  }
  const engines = s.hull.modules.filter((m) => m.side === "stern").length;
  if (engines < T.maxEngines) {
    const wy = y1 + 1 + engines * 3;
    add("stern", cx - 2, wy, 5, 4, [-1, 0, 1].map((k) => ({ tx: cx + k, ty: wy })));
  }
  for (const a of out) { a.why = blockedWhy(s, a); a.ok = a.why === ""; }
  return out;
}

/** The plan with a module merged in at an attach point (`slotCh`: the module's part-slot char, or
 *  null to leave it out). */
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

/**
 * Guns and hatches a plan change leaves off a good wall spot, each with where it moves to: the
 * nearest free wall spot on the new plan (out onto the new room's own outer wall, usually),
 * facing as near the same way as it can. Null if one has nowhere to go. Call with the new plan
 * loaded (WALL_SPOTS describes it).
 */
function wallMoves(s: GameState): { id: number; tx: number; ty: number }[] | null {
  const moves: { id: number; tx: number; ty: number }[] = [];
  const key = (tx: number, ty: number) => tx * 1000 + ty;
  const used = new Set(s.things.map((t) => key(t.tx, t.ty)));
  for (const t of [...s.things].sort((a, b) => a.id - b.id)) {
    if (!isWallKind(t.kind)) continue;
    const w = wallSpot(t.tx, t.ty);
    if (w && Math.abs(w.facing - t.facing) < 0.01) continue;
    let best: { tx: number; ty: number } | null = null, bd = Infinity;
    for (const sp of WALL_SPOTS) {
      if (used.has(key(sp.tx, sp.ty))) continue;
      if (s.things.some((o) => blocks(o) && o.tx === sp.ix && o.ty === sp.iy)) continue;
      const turn = Math.abs(Math.atan2(Math.sin(sp.facing - t.facing), Math.cos(sp.facing - t.facing)));
      const d = Math.hypot(sp.tx - t.tx, sp.ty - t.ty) + turn * 4;
      if (d < bd) { bd = d; best = { tx: sp.tx, ty: sp.ty }; }
    }
    if (!best) return null;
    used.delete(key(t.tx, t.ty)); used.add(key(best.tx, best.ty));
    moves.push({ id: t.id, ...best });
  }
  return moves;
}

/** Give a module its room: its own floor and the hull wall that opened up, with one door in the
 *  middle of that wall. */
function roomFor(h: Hull, a: AttachPoint, kind: ModuleKind, module: number, tiles: { tx: number; ty: number }[]) {
  const dx = a.side === "right" ? -1 : a.side === "left" ? 1 : 0, dy = a.side === "stern" ? -1 : 0;
  // The door: the middle of the opened wall, on the tile nearest the ship.
  const midY = a.ty + 2, midX = a.tx + 2;
  const row = a.door.filter((d) => (a.side === "stern" ? d.tx === midX : d.ty === midY));
  const d = row.reduce((b, q) => ((q.tx - b.tx) * dx + (q.ty - b.ty) * dy > 0 ? q : b));
  addRoom(h, kind, module, [...tiles, ...a.door.map((q) => ({ tx: q.tx, ty: q.ty }))], [{ tx: d.tx, ty: d.ty, dx, dy }]);
}

/** Why a module can't bolt on here right now ("" if it can). */
function blockedWhy(s: GameState, a: AttachPoint): AttachPoint["why"] {
  // A gun or hatch on a wall tile that opens up, or whose outside gets covered, moves out onto
  // the new room's wall (critic v4 §4); only if one has nowhere to go is the spot blocked.
  const { rows, tiles } = merged(s.hull.rows, a, "9", 0);
  const trial: Hull = { ...s.hull, rows, rooms: [...s.hull.rooms], walls: [...s.hull.walls] };
  roomFor(trial, a, "deck", -1, tiles);
  loadPlan(rows, "trial", trial.walls);
  let why: AttachPoint["why"] = "";
  if (!wallMoves(s)) why = "wallThing";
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
  const m = merged(s.hull.rows, a, String.fromCharCode(49 + Math.min(8, s.hull.modules.length)), variant);
  const mod: ShipModule = {
    id: s.nextId++, kind, look, variant, side: a.side, tx: a.tx, ty: a.ty, w: a.w, h: a.h, rot: a.rot,
    door: a.door.map((d) => ({ ...d })), tiles: m.tiles, slot: m.slot,
  };
  s.hull.rows = m.rows;
  roomFor(s.hull, a, kind, mod.id, mod.tiles);
  s.hull.key = planKey(s.hull);
  s.hull.modules.push(mod);
  useHull(s);
  // Guns and hatches on the wall that opened up move out onto the new room's wall.
  for (const mv of wallMoves(s) ?? []) {
    const t = s.things.find((x) => x.id === mv.id);
    if (!t) continue;
    const n = makeThing(s, t.kind, mv.tx, mv.ty, t.part, t.id, t.look, t.trait);
    t.tx = n.tx; t.ty = n.ty; t.x = n.x; t.y = n.y; t.facing = n.facing; t.ax = n.ax; t.ay = n.ay;
    if (t.gun) { t.gun.yaw = n.facing; t.gun.want = n.facing; }
    s.events.push({ type: "thingMoved", thing: t.id, kind: t.kind, tx: t.tx, ty: t.ty });
  }
  refreshLayout(s);
  refreshAttach(s);
  // What it brings, inside it.
  const brings = MODULE_BRINGS[kind];
  if (brings) {
    const box: Box = newBox(s, brings, "kit");
    const mid = mod.tiles[Math.floor(mod.tiles.length / 2)], c = tileCenter(mid.tx, mid.ty);
    box.x = c.x; box.y = c.y;
    s.boxes.push(box);
  }
  // A bigger ship takes more: each room adds to the hull.
  s.ship.maxHull += T.moduleHull; s.ship.hull += T.moduleHull;
  s.events.push({ type: "moduleOn", module: mod.id, kind, side: a.side });
  return mod;
}

/** A module box (found, bought or offered): placed like any box, at an attach point. */
export function moduleBox(s: GameState, kind: ModuleKind, look: number, from: Box["from"], price = 0): Box {
  const b = newBox(s, "module", from, null, price);
  b.module = kind;
  b.look = look;
  return b;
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
