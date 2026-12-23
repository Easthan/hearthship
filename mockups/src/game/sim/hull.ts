// The ship's floor plan. EVERY RUN STARTS AS A COCKPIT AND ONE BASE ROOM and grows BACKWARD (Ethan, 22
// Dec: "its own cockpit and a base room, and then expand from there downward so the cockpit is always
// on the front, and so that keeps it grounded like a spaceship"). The cockpit is the nose: the helm,
// its seat and an open neck into the base room, where the Hearth, its lever and the pad are.
//
// At every stop after that the crew are offered a few drifting ROOMS and bolt on ONE of them
// (build.ts: startBuild, takePick), at an ATTACH POINT: a ghost shows where it goes. Rooms are all the
// same clean 3 x 3 square and sit on one lattice level with the back of the base room or behind it, so
// the ship is always one tidy shape with the cockpit in front. THERE ARE NO INSIDE WALLS: where a room
// meets the ship the wall between them goes and the floor runs on, so she's one open deck inside one
// outer hull. Each room brings what it needs (a gun room a gun, a bunk room a bunk, ...), one more part
// slot on the power line, and a standing benefit (ROOM_POWERS below), so which ones you pick is how you
// play the run.
//
// Everything here is SHIP FRAME tiles on grid.ts's fixed canvas. The plan is `state.hull.rows`.

import { blocks, isWallKind, makeThing, newBox, refreshLayout, stillToCome } from "./build.ts";
import {
  CORE_TILE, GRID_H, GRID_W, HELM_SEAT, PAD_TILES, WALL_SPOTS, idx, loadPlan, reachableTiles, tileCenter, useHull, wallSpot,
} from "./grid.ts";
import { running } from "./machines.ts";
import { shipOf } from "./ships.ts"; // (these two import each other: never call across at load time)
import { T } from "./tuning.ts";
import type { AttachPoint, Box, GameState, Hull, HullStyle, ModuleKind, Room, ShipModule, ThingKind } from "./types.ts";

export const HULL_STYLES: readonly HullStyle[] = ["dart", "barge", "round", "hauler", "winged"];
export const MODULE_KINDS: readonly ModuleKind[] = ["deck", "gunBay", "hatchBay", "hold", "lounge", "engine", "mast"];
/** What each module brings aboard (as a box to place inside), if anything. */
export const MODULE_BRINGS: Record<ModuleKind, ThingKind | null> = {
  deck: "arm", gunBay: "gun", hatchBay: "hatch", hold: "ammo", lounge: "bunk", engine: null, mast: "lamp",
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

/** Every ship's cockpit: three tiles wide; the helm's row, the seat's row, and the neck. */
const NOSE_ROWS = 3;
/** The base room behind it: tiles wide and long, by crew size. */
export const baseSize = (crew: number) => ({ w: 7, l: crew >= 6 ? 7 : 5 });
/** From the start of one room to the start of the next (they share the hull between them). */
const PITCH = 4;

/** The starting ship: the cockpit and the base room. Its style (nose, wings) is the ship picked, or the seed's. */
export function makeHull(seed: number, crew: number, ship: HullStyle | null = null): Hull {
  const r = rngOf(seed);
  const own = HULL_STYLES[Math.floor(r() * HULL_STYLES.length)], style = ship ?? own;
  const { w: iw, l } = baseSize(crew);
  const R = NOSE_ROWS + l, max = (iw - 1) / 2, cx = Math.floor(GRID_W / 2);
  const ty0 = l > 5 ? 3 : 4; // the nose's own row (she grows backward from here)
  const g: string[][] = Array.from({ length: GRID_H }, () => new Array(GRID_W).fill(" "));
  const cockpit: { tx: number; ty: number }[] = [], base: { tx: number; ty: number }[] = [];
  const row = (i: number) => ty0 + 1 + i;
  for (let i = NOSE_ROWS - 1; i <= R; i++) for (let dx = -max - 1; dx <= max + 1; dx++) {
    const wall = i < NOSE_ROWS || i === R || Math.abs(dx) > max;
    g[row(i)][cx + dx] = wall ? "W" : ".";
    if (!wall) base.push({ tx: cx + dx, ty: row(i) });
  }
  for (let i = -1; i < NOSE_ROWS; i++) for (let dx = -2; dx <= 2; dx++) {
    const wall = i < 0 || Math.abs(dx) > 1;
    if (!wall) { g[row(i)][cx + dx] = "."; cockpit.push({ tx: cx + dx, ty: row(i) }); }
    else g[row(i)][cx + dx] = "N"; // (glass and nose cone: nothing mounts there)
  }
  // The fixed things and special tiles down the middle: the power line runs from the neck to the Hearth.
  const core = NOSE_ROWS + (l - 1) / 2;
  g[row(0)][cx] = "H";
  for (let i = NOSE_ROWS - 1; i < core; i++) g[row(i)][cx] = "|";
  g[row(core)][cx] = "C";
  g[row(core)][cx - 1] = "L";
  for (let dx = -1; dx <= 1; dx++) g[row(R - 1)][cx + dx] = "P";
  const rows = g.map((x) => x.join(""));
  return {
    seed, style, width: iw, length: R, rows, key: keyOf(rows), modules: [], attach: [],
    rooms: [{ id: 0, kind: "cockpit", module: -1, tiles: cockpit }, { id: 1, kind: "base", module: -1, tiles: base }],
  };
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
export const maxShells = (s: GameState) => T.ammoPerBox + T.magazineShells * roomsOf(s, "hold") + shipOf(s).shells;

// ------------------------------------------------------------------ attach points

/**
 * Where a room can bolt on right now, always on the same lattice so the ship stays one tidy shape:
 * - a WING each side, level with the back of the base room;
 * - two columns straight BEHIND the base room, each room behind the last;
 * - beside those, once there's one to hang on to.
 * Nothing ever goes in front of the wings. Recomputed whenever the ship changes; `ok` is false while
 * something on the hull is in the way.
 */
export function findAttach(s: GameState): AttachPoint[] {
  const base = s.hull.rooms[1].tiles, cx = Math.floor(GRID_W / 2);
  const back = Math.max(...base.map((t) => t.ty));
  const has = (x: number, y: number) => s.hull.modules.some((m) => m.tx === x && m.ty === y);
  const out: AttachPoint[] = [];
  /** Its floor's top-left tile, and the side of it that meets the ship. */
  const add = (fx: number, fy: number, side: AttachPoint["side"]) => {
    const tx = fx - 1, ty = fy - 1;
    if (has(tx, ty) || tx < 0 || ty < 0 || tx + 5 > GRID_W || ty + 5 > GRID_H) return;
    const door = [0, 1, 2].map((k) => (side === "stern" ? { tx: fx + k, ty } : { tx: side === "right" ? tx : tx + 4, ty: fy + k }));
    const mid = tileCenter(door[1].tx, door[1].ty);
    out.push({ id: out.length, side, tx, ty, w: 5, h: 5, rot: side === "right" ? 0 : side === "stern" ? Math.PI / 2 : Math.PI, door, x: mid.x, y: mid.y, ok: true, why: "" });
  };
  const L2 = cx - 7, A = cx - 3, B = cx + 1, R2 = cx + 5, wing = back - 2;
  add(L2, wing, "left"); add(R2, wing, "right");
  for (let row = 1; row <= 2; row++) {
    const fy = wing + PITCH * row;
    for (const x of [A, B]) if (row === 1 || has(x - 1, fy - PITCH - 1)) add(x, fy, "stern");
    if (has(A - 1, fy - 1)) add(L2, fy, "left");
    if (has(B - 1, fy - 1)) add(R2, fy, "right");
  }
  for (const a of out) { a.why = blockedWhy(s, a); a.ok = a.why === ""; }
  return out;
}

const floorCh = (ch: string | undefined) => ch !== undefined && ch !== " " && ch !== "W" && ch !== "N";

/** The plan with a room merged in at an attach point (`slotCh`: its part-slot char, or null to leave it
 *  out): wherever its hull ring has floor on both sides, the wall goes and the floor runs on. */
function merged(rows: readonly string[], a: AttachPoint, slotCh: string | null): { rows: string[]; tiles: { tx: number; ty: number }[]; opened: { tx: number; ty: number }[]; slot: { tx: number; ty: number } } {
  const g = rows.map((r) => [...r]);
  const tiles: { tx: number; ty: number }[] = [], ring: { tx: number; ty: number }[] = [], opened: { tx: number; ty: number }[] = [];
  for (let ty = a.ty; ty < a.ty + a.h; ty++) for (let tx = a.tx; tx < a.tx + a.w; tx++) {
    if (tx === a.tx || ty === a.ty || tx === a.tx + a.w - 1 || ty === a.ty + a.h - 1) { if (g[ty][tx] === " ") g[ty][tx] = "W"; ring.push({ tx, ty }); }
    else { g[ty][tx] = "."; tiles.push({ tx, ty }); }
  }
  // (Twice round: a corner opens once the walls that met there have.)
  for (let k = 0; k < 2; k++) for (const t of ring) {
    if (g[t.ty][t.tx] !== "W") continue;
    const f = (dx: number, dy: number) => floorCh(g[t.ty + dy]?.[t.tx + dx]);
    if ((f(-1, 0) && f(1, 0)) || (f(0, -1) && f(0, 1))) { g[t.ty][t.tx] = "."; opened.push(t); }
  }
  // Its part slot: out toward its far side (its machine stands in the middle).
  const mid = { tx: a.tx + 2, ty: a.ty + 2 }, ux = a.side === "right" ? 1 : a.side === "left" ? -1 : 0, uy = a.side === "stern" ? 1 : 0;
  const slot = { tx: mid.tx + ux, ty: mid.ty + uy };
  if (slotCh !== null) g[slot.ty][slot.tx] = slotCh;
  return { rows: g.map((r) => r.join("")), tiles, opened, slot };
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

/** Why a module can't bolt on here right now ("" if it can). */
function blockedWhy(s: GameState, a: AttachPoint): AttachPoint["why"] {
  // A gun or hatch on a wall tile that opens up, or whose outside gets covered, moves out onto
  // the new room's wall (critic v4 §4); only if one has nowhere to go is the spot blocked.
  const { rows, tiles } = merged(s.hull.rows, a, "9");
  loadPlan(rows, "trial");
  let why: AttachPoint["why"] = "";
  if (!wallMoves(s)) why = "wallThing";
  if (!why) {
    // Everything still reachable on foot (a crate in the way could cut the room off).
    const blocked = s.blocked.slice(), mid = idx(a.tx + 2, a.ty + 2);
    blocked[mid] = 1; // (its machine)
    const seen = reachableTiles(blocked, HELM_SEAT.tx, HELM_SEAT.ty);
    for (const t of tiles) if (idx(t.tx, t.ty) !== mid && !seen[idx(t.tx, t.ty)]) { why = "doorway"; break; }
  }
  useHull(s);
  return why;
}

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
  if (!a || !a.ok) return null;
  const m = merged(s.hull.rows, a, String.fromCharCode(49 + Math.min(8, s.hull.modules.length)));
  const mod: ShipModule = {
    id: s.nextId++, kind, look, variant, side: a.side, tx: a.tx, ty: a.ty, w: a.w, h: a.h, rot: a.rot,
    door: a.door.map((d) => ({ ...d })), tiles: m.tiles, slot: m.slot,
  };
  s.hull.rows = m.rows;
  s.hull.rooms.push({ id: s.hull.rooms.length, kind, module: mod.id, tiles: [...m.tiles, ...m.opened] });
  s.hull.key = keyOf(s.hull.rows);
  s.hull.modules.push(mod);
  useHull(s);
  // Guns and hatches on hull that opened up move out onto the new room's.
  for (const mv of wallMoves(s) ?? []) {
    const t = s.things.find((x) => x.id === mv.id);
    if (!t) continue;
    const n = makeThing(s, t.kind, mv.tx, mv.ty, t.part, t.id, t.look, t.trait);
    t.tx = n.tx; t.ty = n.ty; t.x = n.x; t.y = n.y; t.facing = n.facing; t.ax = n.ax; t.ay = n.ay;
    if (t.gun) { t.gun.yaw = n.facing; t.gun.want = n.facing; }
    s.events.push({ type: "thingMoved", thing: t.id, kind: t.kind, tx: t.tx, ty: t.ty });
  }
  const machine = makeThing(s, "machine", a.tx + 2, a.ty + 2, null, undefined, look);
  machine.room = kind;
  machine.load = 1;
  s.things.push(machine);
  refreshLayout(s);
  refreshAttach(s);
  // What it brings, inside it.
  const brings = MODULE_BRINGS[kind];
  const put = (item: ThingKind, by: { tx: number; ty: number }) => {
    const box: Box = newBox(s, item, "kit"), c = tileCenter(by.tx, by.ty);
    box.x = c.x; box.y = c.y;
    s.boxes.push(box);
  };
  if (brings) put(brings, mod.tiles[mod.tiles.length - 1]);
  const more = s.phase === "build" ? stillToCome(s, kind) : null;
  if (more) put(more, mod.tiles[mod.tiles.length - 3]);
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
export const engineBoost = (s: GameState) => shipOf(s).speed + T.engineModule * s.hull.modules.filter((m) => m.kind === "engine").length + T.engineRun * running(s, "engine");

/** The attach point a crew member carrying a room would use: the nearest one within reach, one that's
 *  free first; null if none is near. */
export function attachFor(s: GameState, x: number, y: number): AttachPoint | null {
  let best: AttachPoint | null = null, bd = Infinity;
  for (const a of s.hull.attach) {
    const r = Math.hypot(a.x - x, a.y - y), d = r - (a.ok ? T.attachReach : 0);
    if (r < T.attachReach && d < bd) { bd = d; best = a; }
  }
  return best;
}

/** The best attach point for a kind of room (bots, and boxes left at the end of a break): guns want the
 *  wings (they see ahead), engines the back, the rest fill in close to the Hearth. */
export function suggestAttach(s: GameState, kind: ModuleKind): AttachPoint | null {
  const ok = s.hull.attach.filter((a) => a.ok);
  if (!ok.length) return null;
  const c = tileCenter(CORE_TILE.tx, CORE_TILE.ty);
  const score = (a: AttachPoint) => {
    const near = -Math.hypot(a.x - c.x, a.y - c.y) / 200, wing = a.side === "stern" ? 0 : 1;
    // (A plain tie-break from the ship's own seed, so ships don't all grow the same way.)
    const taste = ((s.hull.seed >>> (a.id % 8)) & 1) * 0.35;
    return near + taste + (kind === "gunBay" || kind === "hatchBay" || kind === "mast" ? wing : kind === "engine" ? -wing : 0);
  };
  return ok.reduce((b, a) => (score(a) > score(b) ? a : b));
}

/** The base room's back row (for "near the hold" placing), just ahead of the pad. */
export const holdRow = () => (PAD_TILES.length ? PAD_TILES[0].ty - 1 : HELM_SEAT.ty + 5);
