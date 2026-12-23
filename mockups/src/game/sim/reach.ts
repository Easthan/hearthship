// What a gun can reach: how far it swings before the ship's own hull is in the way, and how far it
// shoots. Used by the rules (threats.ts, boss.ts), for placing guns (build.ts), by the bots and by
// the view (threats.ts exports it all again).

import { HULL_KEY, SHIP_CENTER, TILE, inHull, tileCenter, toWorld, wallSpot } from "./grid.ts";
import { T } from "./tuning.ts";
import type { GameState, Thing, Vec } from "./types.ts";

const angDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** How far a gun shoots, x (waves.ts gunSpec has the rest). */
const RANGE = (t: Thing["trait"]) => (t === "long" ? 1.25 : t === "scatter" ? 0.72 : 1);

/** A gun's muzzle (WORLD FRAME). */
export function gunMuzzle(s: GameState, g: Thing): Vec {
  return toWorld(s, g.x + Math.cos(g.facing) * TILE * 0.5, g.y + Math.sin(g.facing) * TILE * 0.5);
}

/**
 * GUN REACH (Ethan, 20 Dec: "guns could be placed somewhere and not be able to reach enemies").
 * A gun swings T.gunSwing either side of straight out, and its shots fly `range` px from the muzzle
 * (the wall tile's outer edge). Where the ship's own bulk is in the way it swings less: pass `at`
 * (the wall tile) to have that counted; without it you get the widest it could be.
 * {from, to}: screen radians, from < to, sweeping clockwise on screen through `facing`.
 */
export function gunArc(facing: number, trait: Thing["trait"] = null, at?: { tx: number; ty: number }): { from: number; to: number; range: number } {
  const w = at ? gunSwing(at.tx, at.ty, facing) : { lo: T.gunSwing, hi: T.gunSwing };
  return { from: facing - w.lo, to: facing + w.hi, range: T.shotSpeed * T.shotLife * RANGE(trait) };
}

/** How far a gun on this wall tile can swing each way (rad): its shots may clip a corner of the
 *  hull (T.gunSkim px of it), no more. Worked out once per tile and floor plan. */
const swings = new Map<string, { lo: number; hi: number }>();
let swingsFor = "";
export function gunSwing(tx: number, ty: number, facing: number) {
  if (swingsFor !== HULL_KEY) { swings.clear(); swingsFor = HULL_KEY; }
  const key = `${tx},${ty},${facing.toFixed(2)}`;
  let w = swings.get(key);
  if (w) return w;
  const c = tileCenter(tx, ty), x = c.x + Math.cos(facing) * TILE * 0.5, y = c.y + Math.sin(facing) * TILE * 0.5;
  const through = (a: number) => {
    let px = 0;
    for (let r = 6; r < 1000; r += 6) if (inHull(x + Math.cos(a) * r, y + Math.sin(a) * r)) px += 6;
    return px;
  };
  const side = (sg: number) => {
    let d = T.gunSwingMin;
    while (d + 0.03 <= T.gunSwing && through(facing + sg * (d + 0.03)) <= T.gunSkim) d += 0.03;
    return d;
  };
  w = { lo: side(-1), hi: side(1) };
  swings.set(key, w);
  return w;
}

/** Can this gun point that way (screen angle)? */
export function gunCanAim(g: Thing, a: number) {
  const w = gunSwing(g.tx, g.ty, g.facing), d = angDiff(a, g.facing);
  return d >= -w.lo && d <= w.hi;
}

/** Could this gun hit something at a WORLD point (in its swing, and in range)? */
export function gunReaches(s: GameState, gun: Thing, worldX: number, worldY: number): boolean {
  const m = gunMuzzle(s, gun), dx = worldX - m.x, dy = worldY - m.y;
  return Math.hypot(dx, dy) <= T.shotSpeed * T.shotLife * RANGE(gun.trait) * 0.95 && gunCanAim(gun, Math.atan2(dy, dx));
}
/** Could any gun aboard (manned or not)? */
export const anyGunReaches = (s: GameState, worldX: number, worldY: number) => s.things.some((t) => t.kind === "gun" && gunReaches(s, t, worldX, worldY));

/** How much of the circle round the ship (at a raider's distance) a gun on this wall tile would
 *  cover that the guns aboard don't yet, 0..1 (suggestTile). */
export function newCover(s: GameState, tx: number, ty: number, guns: readonly Thing[]): number {
  const w = wallSpot(tx, ty);
  if (!w) return 0;
  const c = tileCenter(tx, ty), at = { tx, ty, facing: w.facing, trait: null, x: c.x, y: c.y } as Thing;
  let n = 0;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2, p = toWorld(s, SHIP_CENTER.x + Math.cos(a) * 720, SHIP_CENTER.y + Math.sin(a) * 720);
    if (gunReaches(s, at, p.x, p.y) && !guns.some((g) => gunReaches(s, g, p.x, p.y))) n++;
  }
  return n / 24;
}
