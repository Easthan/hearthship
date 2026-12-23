// Placed things and the build break (redesign §1, like PlateUp's night). The ship starts bare:
// walls, floor, the helm, the Core and its lever. New things arrive as boxes on the delivery pad:
// the starter kit before system 1, then after each system the reward its mission earned,
// a choice of rooms (one of them, free: carry any of them about, the first one bolted on is the one)
// and a few boxes for sale (hold to buy with scrap), more at the port. Carry a box and tap facing a free tile to place it (a wall
// tile for guns and hatches, the power line for parts). In a build break anything placed can be
// picked up and moved. The break ends when every person taps Ready.
//
// Placing is checked so the ship always works: every open floor tile stays connected, and every
// thing keeps a free tile to be used from.

import { PARTS, PART_IDS, RARITY_WEIGHT } from "./parts.ts";
import type { PartId } from "./parts.ts";
import {
  CORE_TILE, FIXED, GRID_H, GRID_W, HELM_SEAT, LINE_TILES, NEIGHBORS4, PAD_TILES, SHIP_CENTER, TILE, WALL_SPOTS,
  distToTile, idx, inGrid, nearestWalkable, reachableTiles, tileAt, tileCenter, tileKind, walkable as walkableAt, wallSpot,
} from "./grid.ts";
import { MODULE_KINDS, ROOM_POWERS, roomsOf, attachModule, holdRow, moduleBox, refreshAttach, suggestAttach } from "./hull.ts";
import { finishPlace } from "./places.ts"; // (these files import each other: never call across at load time)
import { chance, int, pick, pickWeighted } from "./rng.ts";
import { inArmReach } from "./arms.ts";
import { newCover } from "./reach.ts";
import { coversSide, nextStretch, waveSides } from "./waves.ts";
import { machineOver } from "./machines.ts";
import { shipOf } from "./ships.ts";
import { T } from "./tuning.ts";
import type { Box, Crew, GameState, GearKind, Input, ModuleKind, Recap, Thing, ThingKind, ThingTrait } from "./types.ts";

export const WALL_KINDS: readonly ThingKind[] = ["gun", "hatch"];
/** A wall thing's standing spot sits this far (px) back from the middle of its inside tile. */
const STAND_BACK = 12;
export const FLOOR_KINDS: readonly ThingKind[] = ["crank", "ammo", "snacks", "patches", "socket", "lamp", "bunk", "arm"];
export const isWallKind = (k: ThingKind) => k === "gun" || k === "hatch";

// ------------------------------------------------------------------ things

/** Make a thing on a tile (doesn't add it to the state). */
export function makeThing(s: GameState, kind: ThingKind, tx: number, ty: number, part: PartId | null = null, id?: number, look = 0, trait: ThingTrait | null = null): Thing {
  const c = tileCenter(tx, ty);
  let facing = -Math.PI / 2, ax = c.x, ay = c.y;
  if (isWallKind(kind)) {
    const w = wallSpot(tx, ty)!;
    facing = w.facing;
    const inside = tileCenter(w.ix, w.iy);
    ax = inside.x; ay = inside.y;
    // Where you stand to use it: on the floor in front of it, a step back from the wall when
    // there's floor behind you (never in the wall's band). See wallStand.
    const st = wallStand(null, kind, tx, ty);
    ax = st.x; ay = st.y;
  } else if (kind === "helm") {
    const seat = tileCenter(HELM_SEAT.tx, HELM_SEAT.ty);
    ax = seat.x; ay = seat.y;
  }
  const slot = kind === "part" ? LINE_TILES.findIndex((t) => t.tx === tx && t.ty === ty) : -1;
  return {
    id: id ?? s.nextId++, kind, tx, ty, x: c.x, y: c.y, facing, ax, ay, fixed: kind === "helm" || kind === "core" || kind === "lever" || kind === "machine",
    part, slot,
    gun: kind === "gun" ? { yaw: facing, ammo: T.ammoPerBox + shipOf(s).shells, maxAmmo: T.ammoPerBox + shipOf(s).shells, cooldown: 0, fired: false, want: facing, trigger: false } : null,
    dark: false, powered: false, user: null, progress: 0, shorted: false, heat: 0, hot: false, needsYou: false, look, trait, arm: null, works: null, load: 0,
  };
}

/** Does this thing block its tile? (Wall things sit in the hull and parts in the floor's power
 *  line, so you walk over those; everything else blocks.) */
export const blocks = (t: Pick<Thing, "kind">) => !isWallKind(t.kind) && t.kind !== "part";

/**
 * Where you stand to use a gun or hatch on wall tile (tx, ty), SHIP FRAME: in front of it, stepped
 * back off the wall (critic v4 §5: a body is drawn standing up, so on a wall that faces up the
 * nose's gunner would otherwise overlap the wall's band). The step is bigger for a wall facing up
 * the screen; smaller, or none, when the tile behind is a wall or blocked by a thing.
 */
export function wallStand(s: GameState | null, kind: ThingKind, tx: number, ty: number): { x: number; y: number } {
  void kind;
  const w = wallSpot(tx, ty);
  if (!w) { const c = tileCenter(tx, ty); return c; }
  const inside = tileCenter(w.ix, w.iy);
  const fx = Math.cos(w.facing), fy = Math.sin(w.facing);
  const bx = w.ix - Math.round(fx), by = w.iy - Math.round(fy);
  const k = tileKind(bx, by);
  const open = (k === "floor" || k === "pad" || k === "line") && !(s && s.things.some((t) => blocks(t) && t.tx === bx && t.ty === by));
  const back = !open ? (fy < -0.5 ? T.standBackUpBlocked : 0) : fy < -0.5 ? T.standBackUp : STAND_BACK;
  return { x: inside.x - fx * back, y: inside.y - fy * back };
}

/** Recompute what the layout implies: blocked tiles, the power line's parts, socket boosts. */
export function refreshLayout(s: GameState) {
  const blocked = new Array(GRID_W * GRID_H).fill(0);
  for (const t of s.things) if (blocks(t)) blocked[idx(t.tx, t.ty)] = 1;
  s.blocked = blocked;
  // Guns' and hatches' stand spots (a thing placed behind one shortens its step back).
  for (const t of s.things) if (isWallKind(t.kind) && wallSpot(t.tx, t.ty)) { const p = wallStand(s, t.kind, t.tx, t.ty); t.ax = p.x; t.ay = p.y; }
  s.parts = LINE_TILES.map((lt) => s.things.find((t) => t.kind === "part" && t.tx === lt.tx && t.ty === lt.ty)?.part ?? null);
  for (const t of s.things) if (t.kind === "part") t.slot = LINE_TILES.findIndex((lt) => lt.tx === t.tx && lt.ty === t.ty);
  refreshPowered(s);
  if (s.hull) refreshAttach(s);
}

/** Is a gun in a gun room, a hatch in an airlock, a lamp in a lookout? */
function inOwnRoom(s: GameState, t: Thing) {
  return !!s.hull && s.hull.modules.some((m) => ROOM_POWERS[m.kind] === t.kind && t.tx >= m.tx && t.tx < m.tx + m.w && t.ty >= m.ty && t.ty < m.ty + m.h);
}

/** A lit socket boosts the things on the 8 tiles around it; a room built for a
 *  thing boosts it too. */
export function refreshPowered(s: GameState) {
  const lit = s.things.filter((t) => t.kind === "socket" && !t.dark && !t.shorted);
  for (const t of s.things) t.powered = t.kind !== "socket" && (lit.some((k) => Math.max(Math.abs(k.tx - t.tx), Math.abs(k.ty - t.ty)) === 1) || inOwnRoom(s, t));
}

export const thingsOf = (s: GameState, kind: ThingKind) => s.things.filter((t) => t.kind === kind);
export const thingAt = (s: GameState, tx: number, ty: number) => s.things.find((t) => t.tx === tx && t.ty === ty) ?? null;

// ------------------------------------------------------------------ where things can go

/** Could a thing of this kind go on this tile right now? (`moving`: a thing being moved, ignored.) */
export function canPlace(s: GameState, kind: ThingKind, tx: number, ty: number, moving: number | null = null, anyone = false): boolean {
  if (!inGrid(tx, ty)) return false;
  const others = s.things.filter((t) => t.id !== moving);
  if (others.some((t) => t.tx === tx && t.ty === ty)) return false;
  const tk = tileKind(tx, ty);
  if (isWallKind(kind)) {
    const w = wallSpot(tx, ty);
    if (!w) return false;
    // Its inside tile must stay open (someone has to stand there).
    if (others.some((t) => blocks(t) && t.tx === w.ix && t.ty === w.iy)) return false;
    return true;
  }
  if (kind === "part") return tk === "line";
  if (tk !== "floor") return false;
  if (tx === HELM_SEAT.tx && ty === HELM_SEAT.ty) return false;
  // Not on someone's head (`anyone`: never mind who's standing there now).
  if (!anyone) for (const c of s.crew) if (distToTile(c.x, c.y, tx, ty) < 8) return false;
  if (!anyone) for (const p of s.passengers) if (p.mode !== "gone" && distToTile(p.x, p.y, tx, ty) < 8) return false;
  // Not on the inside tile of a gun or hatch.
  for (const t of others) if (isWallKind(t.kind)) { const a = tileAt(t.ax, t.ay); if (a.tx === tx && a.ty === ty) return false; }
  // The ship must still work with it there.
  const blocked = new Array(GRID_W * GRID_H).fill(0);
  for (const t of others) if (blocks(t)) blocked[idx(t.tx, t.ty)] = 1;
  blocked[idx(tx, ty)] = 1;
  return layoutWorks(blocked, others);
}

/** Could a gun (box) go onto the gun already on this tile, and join it (twin barrels, then triple)? */
export function canJoin(s: GameState, kind: ThingKind, tx: number, ty: number, level = 1): boolean {
  if (kind !== "gun") return false;
  const g = s.things.find((t) => t.kind === "gun" && t.tx === tx && t.ty === ty);
  return !!g && (g.level ?? 1) + level <= T.gunLevels;
}
/** Could it go here at all, on its own or joining what's there? */
export const canPut = (s: GameState, kind: ThingKind, tx: number, ty: number, level = 1) => canPlace(s, kind, tx, ty) || canJoin(s, kind, tx, ty, level);

/** Every open floor tile connected, and every thing usable from an open tile. */
function layoutWorks(blocked: number[], things: readonly Thing[]): boolean {
  const start = tileAt(tileCenter(HELM_SEAT.tx, HELM_SEAT.ty).x, tileCenter(HELM_SEAT.tx, HELM_SEAT.ty).y);
  const seen = reachableTiles(blocked, start.tx, start.ty);
  for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++) {
    const k = tileKind(tx, ty);
    if ((k === "floor" || k === "pad" || k === "line") && !blocked[idx(tx, ty)] && !seen[idx(tx, ty)]) return false;
  }
  for (const t of things) {
    if (isWallKind(t.kind)) {
      const a = tileAt(t.ax, t.ay);
      if (!seen[idx(a.tx, a.ty)]) return false;
    } else if (t.kind !== "part") {
      if (!NEIGHBORS4.some(([dx, dy]) => inGrid(t.tx + dx, t.ty + dy) && seen[idx(t.tx + dx, t.ty + dy)])) return false;
    }
  }
  return true;
}

/**
 * The tile a crew member carrying a box would place it on: the neighboring tile they face (the
 * best-facing valid one within 100 degrees), or the faced one marked not ok.
 */
export function placeTileFor(s: GameState, c: Crew, kind: ThingKind, moving: number | null, level = 1): { tx: number; ty: number; ok: boolean } {
  const me = tileAt(c.x, c.y);
  const dirs = isWallKind(kind) || kind === "part" ? NEIGHBORS4 : [...NEIGHBORS4, [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
  let best: { tx: number; ty: number; ok: boolean } | null = null, bd = Infinity;
  let faced: { tx: number; ty: number } | null = null, fd = Infinity;
  for (const [dx, dy] of dirs) {
    const tx = me.tx + dx, ty = me.ty + dy;
    const c2 = tileCenter(tx, ty);
    const a = Math.atan2(c2.y - c.y, c2.x - c.x);
    const diff = Math.abs(Math.atan2(Math.sin(a - c.facing), Math.cos(a - c.facing)));
    if (diff < fd) { fd = diff; faced = { tx, ty }; }
    if (diff < 1.75 && diff < bd && (canPlace(s, kind, tx, ty, moving) || canJoin(s, kind, tx, ty, level))) { bd = diff; best = { tx, ty, ok: true }; }
  }
  return best ?? { tx: faced!.tx, ty: faced!.ty, ok: false };
}

/**
 * A good tile for a thing (bots, the helper arrow, and owned boxes left at the end of a break):
 * short runs between things that work together (ammo by the gun, snacks by the hatch, the crank
 * by the Core, a socket where it boosts the most). Returns null if there's nowhere.
 */
/** How many of the sides the next stretch's moths come from this wall spot would cover, and no gun does yet. */
function bareSides(s: GameState, tx: number, ty: number, guns: readonly Thing[]) {
  const w = wallSpot(tx, ty), c = tileCenter(tx, ty);
  if (!w) return 0;
  const g = { tx, ty, facing: w.facing, trait: null, x: c.x, y: c.y } as Thing;
  return waveSides(s, nextStretch(s)).filter((a) => coversSide(s, g, a) && !guns.some((o) => coversSide(s, o, a))).length;
}

export function suggestTile(s: GameState, kind: ThingKind, moving: number | null = null): { tx: number; ty: number } | null {
  const others = s.things.filter((t) => t.id !== moving);
  // (Enough guns for the hands aboard: the next one makes the weakest of them stronger.)
  if (kind === "gun") {
    const guns = others.filter((t) => t.kind === "gun"), weak = guns.filter((g) => canJoin(s, "gun", g.tx, g.ty)).sort((a, b) => (a.level ?? 1) - (b.level ?? 1))[0];
    if (weak && guns.length >= gunsWanted(s)) return { tx: weak.tx, ty: weak.ty };
  }
  const near = (k: ThingKind) => others.filter((t) => t.kind === k);
  const hold = { x: SHIP_CENTER.x, y: tileCenter(0, holdRow()).y };
  let cands: { tx: number; ty: number }[];
  if (isWallKind(kind)) cands = WALL_SPOTS.map((w) => ({ tx: w.tx, ty: w.ty }));
  else if (kind === "part") cands = LINE_TILES.slice();
  else {
    cands = [];
    for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++) if (tileKind(tx, ty) === "floor") cands.push({ tx, ty });
  }
  const dist = (tx: number, ty: number, x: number, y: number) => Math.hypot(tileCenter(tx, ty).x - x, tileCenter(tx, ty).y - y) / TILE;
  const minDist = (tx: number, ty: number, list: { x: number; y: number }[]) => list.length ? Math.min(...list.map((p) => dist(tx, ty, p.x, p.y))) : 6;
  // Both halves of the ship get their share of stations (so a big crew spreads out): the side
  // with fewer of this kind (and of wall things overall) scores higher.
  const sideOf = (x: number) => (x < SHIP_CENTER.x - 1 ? -1 : x > SHIP_CENTER.x + 1 ? 1 : 0);
  const sideCount = (k: ThingKind | null, sd: number) => others.filter((t) => (k ? t.kind === k : isWallKind(t.kind)) && sideOf(t.x) === sd).length;
  const balance = (tx: number) => {
    const sd = sideOf(tileCenter(tx, 0).x);
    if (!sd) return 0;
    return (sideCount(kind, -sd) - sideCount(kind, sd)) * 2.5 + (sideCount(null, -sd) - sideCount(null, sd)) * 0.8;
  };
  // Spread out: a wall in a room with no gun or hatch yet beats one beside others (the cockpit and the
  // first room count as one).
  const part = (tx: number, ty: number) => s.hull.modules.find((m) => tx >= m.tx && tx < m.tx + m.w && ty >= m.ty && ty < m.ty + m.h)?.id ?? -1;
  const crowd = (tx: number, ty: number) => { const p = part(tx, ty); return Math.min(4, others.filter((t) => isWallKind(t.kind) && part(t.tx, t.ty) === p).length) * 2.5; };
  const score = (tx: number, ty: number): number => {
    const w = wallSpot(tx, ty);
    switch (kind) {
      case "gun": {
        // The nose first (it sees where you fly), then the sides of the cockpit, away from other guns.
        const up = Math.abs(Math.atan2(Math.sin(w!.facing + Math.PI / 2), Math.cos(w!.facing + Math.PI / 2)));
        // ...and most of all where it covers what the guns aboard can't reach yet.
        const guns = near("gun");
        return 10 - (part(tx, ty) < 0 ? up * 3 + ty * 0.3 : 5) - crowd(tx, ty) + Math.min(4, minDist(tx, ty, guns.map((g) => ({ x: g.x, y: g.y }))) * 0.8) + balance(tx)
          + (machineOver(s, { tx, ty }, "gunBay") ? 4 : 0) + newCover(s, tx, ty, guns) * (guns.length ? 22 : 8) + bareSides(s, tx, ty, guns) * 9;
      }
      case "hatch": {
        // A side of the hold, away from other hatches and guns.
        const side = Math.abs(Math.cos(w!.facing)) > 0.9 ? 3 : 0;
        return 10 + (part(tx, ty) < 0 ? side - Math.abs(ty - holdRow()) * 0.6 : side * 0.4) - crowd(tx, ty) + Math.min(4, minDist(tx, ty, near("hatch").map((g) => ({ x: g.x, y: g.y }))) * 0.8)
          - (near("gun").some((g) => Math.abs(g.tx - tx) + Math.abs(g.ty - ty) <= 1) ? 3 : 0) + balance(tx) + (machineOver(s, { tx, ty }, "hatchBay") ? 5 : 0);
      }
      case "part": return 10 - LINE_TILES.findIndex((t) => t.tx === tx && t.ty === ty);
      case "ammo": return 10 - minDist(tx, ty, near("gun").map((g) => ({ x: g.ax, y: g.ay }))) - 0.2 * near("ammo").length;
      case "crank": { const c = tileCenter(CORE_TILE.tx, CORE_TILE.ty); return 10 - dist(tx, ty, c.x, c.y); }
      case "snacks": return 10 - minDist(tx, ty, near("hatch").map((g) => ({ x: g.ax, y: g.ay })));
      case "bunk": return 10 - minDist(tx, ty, near("hatch").map((g) => ({ x: g.ax, y: g.ay }))) * 0.7 - dist(tx, ty, hold.x, hold.y) * 0.2;
      case "patches": return 10 - dist(tx, ty, hold.x, hold.y);
      case "lamp": return 10 - dist(tx, ty, hold.x, hold.y - TILE);
      case "socket": {
        const worth: Partial<Record<ThingKind, number>> = { gun: 3, helm: 3, hatch: 2, lamp: 1 };
        let v = 0;
        for (const t of others) if (Math.max(Math.abs(t.tx - tx), Math.abs(t.ty - ty)) === 1) v += worth[t.kind] ?? 0;
        for (const k of near("socket")) if (Math.max(Math.abs(k.tx - tx), Math.abs(k.ty - ty)) <= 2) v -= 2;
        return v;
      }
      case "arm": {
        // Where it has the most to do: a gun (better with shells in reach too), a hatch, the crank.
        const by = others.filter((t) => inArmReach({ tx, ty }, t)), has = (k: ThingKind) => by.some((t) => t.kind === k);
        const taken = (t: Thing) => others.some((a) => a.kind === "arm" && inArmReach(a, t));
        let v = has("socket") ? 1.5 : 0;
        for (const t of by) if (!taken(t)) v += t.kind === "gun" ? (has("ammo") ? 5 : 2.5) : t.kind === "hatch" ? 3.5 : t.kind === "crank" ? 2.5 : t.kind === "machine" ? 4 : t.kind === "snacks" ? 1 : 0;
        return v - dist(tx, ty, hold.x, hold.y) * 0.05;
      }
      default: return 0;
    }
  };
  let best: { tx: number; ty: number } | null = null, bv = -Infinity;
  // Cheap scores first, then the (costlier) placing check only for the best few.
  const scored = cands.map((c) => ({ ...c, v: score(c.tx, c.ty) })).sort((a, b) => b.v - a.v);
  for (const c of scored) {
    if (c.v <= bv) break;
    if (canPlace(s, kind, c.tx, c.ty, moving)) { best = { tx: c.tx, ty: c.ty }; bv = c.v; break; }
  }
  return best;
}

// ------------------------------------------------------------------ boxes

/** Where box number i of n sits on the delivery pad. */
function padSpot(i: number, n: number) {
  const x0 = tileCenter(PAD_TILES[0].tx, PAD_TILES[0].ty).x - TILE / 2, x1 = tileCenter(PAD_TILES[PAD_TILES.length - 1].tx, 0).x + TILE / 2;
  const y = tileCenter(PAD_TILES[0].tx, PAD_TILES[0].ty).y;
  const perRow = Math.min(n, 4), row = Math.floor(i / perRow), k = i % perRow, cols = Math.min(perRow, n - row * perRow);
  return { x: x0 + ((k + 0.5) * (x1 - x0)) / cols, y: y - row * TILE * 0.8 };
}

export function newBox(s: GameState, item: Box["item"], from: Box["from"], part: PartId | null = null, price = 0): Box {
  // Each new thing gets its own look; guns and cranks sometimes a small trait.
  const look = item === "repair" ? 0 : int(s, 1, 0x7fffffff);
  const trait: ThingTrait | null = item === "gun" && from !== "kit" && chance(s, T.gunTraitChance) ? pick(s, s.opts.guns)
    : item === "crank" && chance(s, T.traitChance) ? "smooth" : null;
  return {
    id: s.nextId++, item, part, price, state: from === "kit" || from === "moved" ? "owned" : "offered", from, x: 0, y: 0, carriedBy: null,
    thing: null, buy: 0, trader: -1, module: null, look, trait,
  };
}

/** Lay boxes out on the delivery pad, each on open floor (the rows past the first can fall on
 *  something built there: then the nearest clear tile) and clear of the others. */
export function putOnPad(s: GameState, boxes: Box[], picks: Box[] = []) {
  const at: { x: number; y: number }[] = [];
  const clear = (p: { x: number; y: number }) => at.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > 30);
  // The rooms to choose from: in a row of their own, either side of the Hearth.
  picks.forEach((b, i) => {
    const c = tileCenter(CORE_TILE.tx + [2, -2, 0][i % 3], CORE_TILE.ty + (i % 3 === 2 ? 1 : 0)), p = nearestWalkable(s, c.x, c.y);
    b.x = p.x; b.y = p.y;
    at.push(p);
  });
  boxes.forEach((b, i) => {
    let p = padSpot(i, boxes.length);
    if (i >= 4 && (!walkableAt(s, p.x, p.y) || !clear(p))) {
      let bd = Infinity; const want = p;
      for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++) {
        const c = tileCenter(tx, ty), d = Math.hypot(c.x - want.x, c.y - want.y);
        if (d < bd && walkableAt(s, c.x, c.y) && clear(c)) { bd = d; p = c; }
      }
    }
    b.x = p.x; b.y = p.y;
    at.push(p);
  });
}

/** Which room to offer: what the ship lacks most, never one of `not`. */
function pickModule(s: GameState, not: ModuleKind[] = []): ModuleKind {
  const has = (k: ModuleKind) => s.hull.modules.filter((m) => m.kind === k).length;
  const n = (kind: ThingKind) => s.things.filter((t) => t.kind === kind).length;
  const fits = MODULE_KINDS.filter((k) => !not.includes(k) && (k !== "engine" || has(k) < T.maxEngines));
  return pickWeighted(s, fits, (k) => {
    const w: Record<ModuleKind, number> = {
      deck: s.crew.length >= 5 ? 2 : 1, gunBay: n("gun") < 2 ? 2 : 0.7, hatchBay: n("hatch") < 2 ? 2 : 0.7, hold: 1, lounge: 1,
      engine: has("engine") ? 0.3 : 1, mast: n("lamp") ? 0.4 : 1,
    };
    return w[k] / (1 + has(k));
  });
}

/** Draw parts for an offer (no legendaries unless allowed), avoiding repeats. */
function drawPart(s: GameState, avoid: PartId[]): PartId {
  const pool = PART_IDS.filter((p) => (s.opts.legendaries || PARTS[p].rarity !== "legendary") && !avoid.includes(p));
  const p = pickWeighted(s, pool, (x) => RARITY_WEIGHT[PARTS[x].rarity] / 10);
  s.log.offered.push(p);
  return p;
}

/**
 * What the starter kit holds, by crew size and the run's starting gear (variety.ts). Only the first few
 * guns and hatches: a big crew's others come inside the rooms they add (`stillToCome`), so the first room
 * stays clear and people spread out as the ship grows (Ethan, 23 Dec: "Spread them out").
 */
export function starterKit(crew: number, gear: GearKind | null = null): ThingKind[] {
  const kit: ThingKind[] = ["gun", "hatch", "crank", "ammo"];
  if (crew >= 3) kit.push("snacks");
  if (crew >= 5) kit.push("hatch");
  if (crew >= 6) kit.push("gun", "hatch");
  if (crew >= 8) kit.push("gun");
  switch (gear) {
    case "gunner": kit.push("ammo"); break;
    case "hauler": kit.push("hatch"); break;
    case "cozy": kit.push("bunk"); if (!kit.includes("snacks")) kit.push("snacks"); break;
    case "scout": kit.push("lamp", "socket"); break;
    default: break;
  }
  return kit;
}

/** All the guns and hatches a crew this size gets for nothing, by crew size. */
const FULL_SET = { gun: [1, 1, 1, 2, 2, 2, 3, 4], hatch: [1, 1, 2, 2, 3, 4, 4, 4] };
/** What a room just added brings along besides its own thing: the gun or hatch the crew is still short of. */
export function stillToCome(s: GameState, room: ModuleKind): "gun" | "hatch" | null {
  const short = (k: "gun" | "hatch") => FULL_SET[k][Math.max(0, Math.min(7, s.crew.length - 1))]
    - s.things.reduce((n, t) => n + (t.kind === k ? t.level ?? 1 : 0), 0) - s.boxes.filter((b) => b.state === "owned" && b.item === k).length;
  const g = short("gun"), h = short("hatch");
  if (g <= 0 && h <= 0) return null;
  return room === "gunBay" && g > 0 ? "gun" : room === "hatchBay" && h > 0 ? "hatch" : g > h ? "gun" : h > 0 ? "hatch" : "gun";
}

/** A gun or hatch that would do more in one of the added rooms: the front has three of them, or two and its
 *  own kind of room has none. (A tip says so, and stand-in bots move it.) */
export function worthMoving(s: GameState): Thing | null {
  const inside = (t: Thing, m: { tx: number; ty: number; w: number; h: number }) => t.tx >= m.tx && t.tx < m.tx + m.w && t.ty >= m.ty && t.ty < m.ty + m.h;
  for (const [kind, own] of [["hatch", "hatchBay"], ["gun", "gunBay"]] as const) {
    const all = s.things.filter((t) => t.kind === kind), front = all.filter((t) => !s.hull.modules.some((m) => inside(t, m)));
    if (front.length < 2) continue;
    const bare = s.hull.modules.some((m) => m.kind === own && !all.some((t) => inside(t, m)));
    const empty = s.hull.modules.some((m) => !s.things.some((t) => isWallKind(t.kind) && inside(t, m)));
    if (!bare && !(front.length > 2 && empty)) continue;
    const t = front.sort((a, b) => (a.level ?? 1) - (b.level ?? 1) || b.ty - a.ty)[0], to = suggestTile(s, kind, t.id);
    if (to && s.hull.modules.some((m) => to.tx >= m.tx && to.tx < m.tx + m.w && to.ty >= m.ty && to.ty < m.ty + m.h)) return t;
  }
  return null;
}

/** Guns worth having aboard for this many hands. */
export const gunsWanted = (s: GameState) => Math.min(4, Math.max(1, Math.ceil(s.crew.length / 2)));

/** Offer weights: more of what you lack, less of what you have plenty of. */
function offerWeight(s: GameState, k: ThingKind | "part"): number {
  const n = (kind: ThingKind) => s.things.filter((t) => t.kind === kind).length + s.boxes.filter((b) => b.state === "owned" && b.item === kind).length;
  const crew = s.crew.length;
  // (A grown ship has room for a fourth gun or hatch.)
  const most = s.hull.modules.length >= 4 ? 4 : 3;
  switch (k) {
    case "part": return s.parts.includes(null) ? 4 : 0.2;
    case "gun": return n("gun") < gunsWanted(s) ? 2 : s.things.some((t) => t.kind === "gun" && (t.level ?? 1) < T.gunLevels) ? 1.3 : n("gun") < most ? 0.4 : 0;
    case "hatch": return n("hatch") < (crew >= 4 ? 2 : 1) ? 1.5 : n("hatch") < most ? 0.4 : 0;
    case "crank": return n("crank") ? 0.03 : 1.5;
    case "ammo": return n("ammo") < n("gun") ? 1.4 : 0.05;
    case "snacks": return n("snacks") ? 0.03 : 1.6;
    case "patches": return n("patches") ? 0.03 : 1.2;
    case "socket": return n("socket") < 3 ? 1.5 : 0.3;
    case "lamp": return n("lamp") ? 0.03 : 1.2;
    case "arm": return n("arm") < 1 ? 1.8 : n("arm") < 4 ? 0.9 : 0;
    case "bunk": return n("bunk") < 2 ? 1 : 0.05;
    default: return 0;
  }
}

/** Make n offers: at least one part (with a free slot for it), a helper arm if asked for, the rest drawn by weight, no two of the same thing kind. */
export function makeOffers(s: GameState, n: number, from: "offer" | "trader", arm = false): Box[] {
  const out: Box[] = [];
  const parts: PartId[] = [];
  const kinds: (ThingKind | "part")[] = ["part", "gun", "hatch", "crank", "ammo", "snacks", "patches", "socket", "lamp", "bunk", "arm"];
  const addPart = () => { const p = drawPart(s, parts); parts.push(p); out.push(newBox(s, "part", from, p, T.partPrice[PARTS[p].rarity])); };
  if (s.parts.includes(null)) addPart();
  if (arm) out.push(newBox(s, "arm", from, null, T.price.arm));
  while (out.length < n) {
    const k = pickWeighted(s, kinds, (x) => (x !== "part" && out.some((b) => b.item === x) ? 0 : offerWeight(s, x)));
    if (k === "part") addPart();
    else out.push(newBox(s, k, from, null, T.price[k]));
  }
  // (The "dear" twist: everything costs one more.)
  if (s.twists.includes("dear")) for (const b of out) b.price++;
  return out;
}

// ------------------------------------------------------------------ the build break

function breakUp(s: GameState) {
  s.ship.scrap += T.salvageScrap; s.log.scrapEarned += T.salvageScrap;
  s.events.push({ type: "brokenUp", scrap: T.salvageScrap });
}

/** A twist's reward, on the pad and already yours (scrap and hull are paid on the spot). */
function payTwist(s: GameState): Box | null {
  const r = s.twistPay;
  s.twistPay = null;
  let box: Box | null = null;
  switch (r) {
    case "gun": case "arm": box = newBox(s, r, "offer"); break;
    case "part": box = newBox(s, "part", "offer", drawPart(s, [])); break;
    case "room": if (s.hull.attach.some((a) => a.ok)) { box = moduleBox(s, pickModule(s), int(s, 1, 0x7fffffff), "offer"); break; }
    // (Nowhere to bolt it on: scrap instead.) falls through
    case "scrap": s.ship.scrap += T.twistScrap; s.log.scrapEarned += T.twistScrap; break;
    case "plate": s.ship.maxHull += T.twistPlate; s.ship.hull += T.twistPlate; break;
    default: return null;
  }
  if (box) { box.state = "owned"; box.reward = true; }
  return box;
}

/** How the stretch just left went (its log entry), for the break's card. */
function recapOf(s: GameState): Recap | undefined {
  const sl = s.log.systems[s.log.systems.length - 1];
  return sl && {
    stretch: sl.index, of: s.map.stretches, clean: !!sl.clean, seconds: sl.seconds, hullLost: sl.hullLost,
    scrap: s.log.scrapEarned - (sl.earnedIn ?? 0), mission: sl.mission ?? null,
  };
}

/** The mission's reward, on the pad and already yours ("repair" and "scrap" are paid on the spot). */
function payReward(s: GameState, recap: Recap): Box | null {
  const m = recap.mission;
  if (!m || m.state !== "done") return null;
  let reward = m.reward, box: Box | null = null, amount = 0;
  if (reward === "room" && !s.hull.attach.some((a) => a.ok)) reward = "scrap"; // (nowhere to bolt one on)
  switch (reward) {
    case "room": box = moduleBox(s, pickModule(s), int(s, 1, 0x7fffffff), "offer"); break;
    case "part": box = newBox(s, "part", "offer", drawPart(s, [])); break;
    case "gun": case "hatch": box = newBox(s, reward, "offer"); break;
    case "repair": amount = Math.min(T.rewardRepair, s.ship.maxHull - s.ship.hull); s.ship.hull += amount; break;
    case "scrap": amount = T.rewardScrap; s.ship.scrap += amount; s.log.scrapEarned += amount; break;
  }
  if (box) { box.state = "owned"; box.reward = true; }
  recap.got = { reward, box: box?.id ?? -1, amount };
  s.events.push({ type: "reward", kind: m.kind, reward, box: box?.id ?? -1, amount });
  return box;
}

/** How many stretches this ship has set off on. */
export const stretchesFlown = (s: GameState) => s.map.visited.filter((id) => s.map.nodes[id].system !== "port").length;

/** A LOST RUN IS NEVER FOR NOTHING: what this ship leaves for the next one, by how far it got. */
export function giftFor(s: GameState): number {
  if (s.phase !== "lost") return 0;
  const got = stretchesFlown(s);
  return got >= T.giftAt[1] ? 3 : got >= T.giftAt[0] ? 2 : 1;
}

export function startBuild(s: GameState, kind: "kit" | "break" | "port") {
  const recap = kind === "kit" ? undefined : recapOf(s);
  // Anything in hand is put down; boxes carried stay owned.
  for (const c of s.crew) {
    c.station = null; c.stationThing = null; c.job = null; c.carrying = null; c.carryCargo = null;
    if (c.carryBox !== null) dropBox(s, c);
  }
  s.items = [];
  s.boxes = s.boxes.filter((b) => b.state === "owned");
  // Rooms with nowhere left to bolt on are broken up for scrap; the rest of what's left over goes
  // back on the pad with the new boxes, each in its own spot.
  for (const b of s.boxes.filter((x) => x.item === "module" && !s.hull.attach.some((a) => a.ok))) {
    s.boxes = s.boxes.filter((x) => x !== b);
    breakUp(s);
  }
  const left = s.boxes.slice();
  const fresh: Box[] = [];
  let picks: Box[] = [];
  if (kind === "kit") {
    const gear = s.run.flavour.gear;
    for (const k of starterKit(s.crew.length, gear)) fresh.push(newBox(s, k, "kit"));
    if (gear === "gunner") { const g = fresh.find((b) => b.item === "gun"); if (g) g.trait = "quick"; }
    if (gear === "tinker") { const p = drawPart(s, []); fresh.push(newBox(s, "part", "kit", p)); }
    const own = shipOf(s).kit;
    if (own) fresh.push(newBox(s, own, "kit"));
    if (s.opts.gift >= 2) fresh.push(newBox(s, "arm", "kit"));
    if (s.opts.gift % 2) { s.ship.scrap += T.giftScrap; s.log.scrapEarned += T.giftScrap; }
    if (gear === "trader") { s.ship.scrap += 4; s.log.scrapEarned += 4; }
  } else {
    // The crew patch the hull up a little by themselves, and there's a proper repair to buy.
    const mend = Math.min(Math.max(T.breakMend, Math.round((s.ship.maxHull - s.ship.hull) * T.breakMendShare)) + T.workshopMend * roomsOf(s, "deck"), s.ship.maxHull - s.ship.hull);
    if (mend > 0) { s.ship.hull += mend; s.events.push({ type: "mended", amount: mend }); }
    // What the mission earned (the only free thing), then what's for sale.
    const got = recap && payReward(s, recap);
    // (Everyone gets the chance of a helper arm by the second stop.)
    const armed = s.things.some((t) => t.kind === "arm") || s.boxes.some((b) => b.item === "arm");
    if (got) fresh.push(got);
    const extra = payTwist(s);
    if (extra) fresh.push(extra);
    fresh.push(...makeOffers(s, kind === "port" ? T.portOffers : T.offers(s.crew.length), "offer", !armed && s.log.systems.length >= T.armFrom));
    // (A repair's always worth having: past full it thickens the hull. The port has two.)
    for (let i = 0; i < (kind === "port" ? 2 : 1); i++) fresh.push(newBox(s, "repair", "offer", null, kind === "port" ? T.portRepairPrice : T.repairBoxPrice));
    // Rooms drifting by: the crew haul in ONE of them (free), so the ship grows at every stop.
    if (s.hull.attach.some((a) => a.ok)) {
      const n = kind === "port" ? T.roomChoicesPort : T.roomChoices, kinds: ModuleKind[] = [];
      while (kinds.length < n) kinds.push(pickModule(s, kinds));
      picks = kinds.map((k) => moduleBox(s, k, int(s, 1, 0x7fffffff), "pick"));
    }
  }
  putOnPad(s, [...left, ...fresh], picks);
  s.boxes.push(...picks, ...fresh);
  s.build = { kind, freeLeft: 0, ready: s.crew.map(() => false), t: 0, minLeft: kind === "kit" ? T.buildMinKit : T.buildMin };
  if (recap) s.build.recap = recap;
}

/** One tick of a build break's bookkeeping (crew walk, carry and place in crew.ts). Returns true when it's over. */
export function updateBuild(s: GameState, inputs: readonly Input[], dt: number): boolean {
  const b = s.build!;
  b.t += dt;
  b.minLeft = Math.max(0, b.minLeft - dt);
  s.log.buildTime += dt;
  while (b.ready.length < s.crew.length) b.ready.push(false);
  for (const c of s.crew) {
    if (inputs[c.id]?.ready) {
      b.ready[c.id] = !b.ready[c.id];
      if (b.ready[c.id]) s.events.push({ type: "ready", crew: c.id });
    }
  }
  // It lasts at least a few seconds (time to look at what came), then waits for every person's
  // Ready. Bots only: once they're all ready (they ready up after placing), or after a while.
  if (b.minLeft > 0) return false;
  const people = s.crew.filter((c) => c.control === "human");
  if (people.length) return people.every((c) => b.ready[c.id]);
  return s.crew.every((c) => b.ready[c.id]) || b.t >= T.buildBotMax;
}

/** The break is over: owned boxes nobody placed go on sensible tiles; offers not taken go away. */
export function finishBuild(s: GameState) {
  for (const c of s.crew) if (c.carryBox !== null) dropBox(s, c);
  // Nobody chose a room: the one somebody last held (or the first) goes on by itself.
  const pick = s.boxes.find((x) => x.from === "pick");
  if (pick) { const a = suggestAttach(s, pick.module!); if (a) attachModule(s, a.id, pick.module!, pick.look, pick.look % 3); roomChosen(s); }
  // Rooms first (they make space), then the rest.
  for (const box of s.boxes.filter((x) => x.state === "owned" && x.item === "module" && x.module)) {
    const a = suggestAttach(s, box.module!);
    if (a && attachModule(s, a.id, box.module!, box.look, box.look % 3)) s.boxes = s.boxes.filter((x) => x !== box);
  }
  for (const box of s.boxes.filter((x) => x.state === "owned" && x.item !== "repair" && x.item !== "module")) {
    const kind = box.item as ThingKind;
    const tile = suggestTile(s, kind);
    if (!tile) continue;
    placeBoxAt(s, box, tile.tx, tile.ty, -1);
  }
  s.boxes = s.boxes.filter((x) => x.state === "owned");
  s.build = null;
  s.events.push({ type: "buildDone" });
}

/** One of the offered rooms is on the ship: the others drift away. */
export function roomChosen(s: GameState) {
  const gone = s.boxes.filter((b) => b.from === "pick");
  for (const c of s.crew) if (gone.some((b) => b.id === c.carryBox)) { c.carryBox = null; c.placeTile = null; c.placeAttach = null; }
  s.boxes = s.boxes.filter((b) => b.from !== "pick");
}

/** Take a box into your hands (it's yours: a kit box, a free pick, or bought). */
export function takeBox(s: GameState, c: Crew, box: Box, how: "free" | "bought" | "owned") {
  if (how !== "owned") {
    box.state = "owned";
    if (how === "free" && s.build) s.build.freeLeft = Math.max(0, s.build.freeLeft - 1);
    if (how === "bought") { s.ship.scrap -= box.price; s.log.boxesBought++; if (box.part) s.log.bought.push(box.part); }
    s.events.push({ type: "boxTaken", crew: c.id, box: box.id, item: box.item, price: how === "bought" ? box.price : 0, free: how === "free" });
    if (box.from === "trader") {
      // A trader sells one thing: the other wares go back.
      s.boxes = s.boxes.filter((x) => x === box || x.trader !== box.trader || x.state === "owned");
      const p = s.system?.places.find((x) => x.id === box.trader);
      if (p && p.state !== "done") finishPlace(s, p);
    }
    if (box.item === "repair") {
      const amount = s.build?.kind === "port" ? T.portRepair : s.build ? T.breakRepair : T.traderRepair;
      const plated = Math.round(Math.max(0, s.ship.hull + amount - s.ship.maxHull) * T.plating);
      s.ship.maxHull += plated;
      s.ship.hull = Math.min(s.ship.maxHull, s.ship.hull + amount);
      s.boxes = s.boxes.filter((x) => x !== box);
      s.events.push({ type: "repairBought", amount, plated });
      return;
    }
  }
  box.carriedBy = c.id;
  c.carryBox = box.id;
}

export function dropBox(s: GameState, c: Crew) {
  const box = s.boxes.find((b) => b.id === c.carryBox);
  c.carryBox = null;
  c.placeTile = null;
  if (!box) return;
  box.carriedBy = null;
  if (box.from === "pick") s.boxes = [box, ...s.boxes.filter((b) => b !== box)]; // (the last one held comes first)
  const p = nearestWalkable(s, c.x, c.y);
  box.x = p.x; box.y = p.y;
}

/** Open a box onto a tile: it becomes a thing. */
export function placeBoxAt(s: GameState, box: Box, tx: number, ty: number, by: number): Thing | null {
  if (box.item === "repair") return null;
  const kind = box.item;
  const join = kind === "gun" && canJoin(s, kind, tx, ty, box.level ?? 1) ? s.things.find((x) => x.kind === "gun" && x.tx === tx && x.ty === ty) : undefined;
  if (join) {
    join.level = (join.level ?? 1) + (box.level ?? 1);
    join.trait ??= box.trait;
    if (join.gun) join.gun.ammo = join.gun.maxAmmo;
    s.boxes = s.boxes.filter((b) => b !== box);
    const m = s.crew[by];
    if (m) { m.carryBox = null; m.placeTile = null; m.stats.placed++; }
    s.log.placed++;
    s.events.push({ type: "gunUp", thing: join.id, level: join.level, crew: by });
    return join;
  }
  if (!canPlace(s, kind, tx, ty)) return null;
  const t = makeThing(s, kind, tx, ty, box.part, box.thing ?? undefined, box.look, box.trait);
  if ((box.level ?? 1) > 1) t.level = box.level;
  s.things.push(t);
  s.boxes = s.boxes.filter((b) => b !== box);
  const c = s.crew[by];
  if (c) { c.carryBox = null; c.placeTile = null; c.stats.placed++; }
  s.log.placed++;
  refreshLayout(s);
  // Anyone standing half on that tile steps off it; anything small lying there is nudged off.
  for (const m of s.crew) if (!m.station && !walkableAt(s, m.x, m.y)) { const p = nearestWalkable(s, m.x, m.y); m.x = p.x; m.y = p.y; }
  for (const it of s.items) if (tileAt(it.x, it.y).tx === tx && tileAt(it.x, it.y).ty === ty) { const p = nearestWalkable(s, it.x, it.y); it.x = p.x; it.y = p.y; }
  for (const b of s.boxes) if (b.carriedBy === null && tileAt(b.x, b.y).tx === tx && tileAt(b.x, b.y).ty === ty) { const p = nearestWalkable(s, b.x, b.y); b.x = p.x; b.y = p.y; }
  s.events.push({ type: "placed", crew: by, thing: t.id, kind, tx, ty });
  return t;
}

/** Pick a placed thing up to move it (build breaks only): it becomes a box in your hands. */
export function pickUpThing(s: GameState, c: Crew, t: Thing) {
  if (t.fixed) return;
  s.things = s.things.filter((x) => x !== t);
  const box = newBox(s, t.kind, "moved", t.part);
  box.thing = t.id; box.look = t.look; box.trait = t.trait; box.level = t.level;
  box.carriedBy = c.id;
  box.x = c.x; box.y = c.y;
  s.boxes.push(box);
  c.carryBox = box.id;
  refreshLayout(s);
  s.events.push({ type: "pickedUp", crew: c.id, thing: t.id, kind: t.kind });
}

/** The bare ship: walls, floor, the helm, the Core and its lever. */
export function bareShip(s: GameState) {
  s.things = FIXED.map((f) => makeThing(s, f.kind, f.tx, f.ty));
  refreshLayout(s);
}

/** Use reach for a thing: standing on a tile around it (wall things: around their inside tile). */
export function nearThing(c: { x: number; y: number }, t: Thing) {
  if (isWallKind(t.kind) || t.kind === "helm") return Math.hypot(c.x - t.ax, c.y - t.ay) <= T.useReach - 4;
  return distToTile(c.x, c.y, t.tx, t.ty) <= T.useReach;
}
