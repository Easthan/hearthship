// HELPER ARMS (Ethan, 22 Dec: "I feel like we abandoned maybe some of the automation abilities"). An arm
// stands on a floor tile and works whatever is on the 8 tiles round it by itself: loads a gun from a
// shell crate, fires a gun, works a hatch, turns the crank, hands out snacks. One job at a time, whichever
// (and winds a room's machine). Whichever job
// matters most, at half a person's speed and for half the power; a power socket beside it brings it up to
// full speed. So WHERE it stands is the puzzle: a tile that touches a gun, its shells and a hatch does
// three jobs. A person always comes first: an arm lets go of anything somebody takes.

import { serve, doHatch, hatchWork } from "./ferry.ts";
import { maxShells } from "./hull.ts";
import { machineOver, wind } from "./machines.ts";
import { addBead, ARM } from "./power.ts";
import { gunReaches } from "./reach.ts";
import { gunTargets, leadAngle } from "./threats.ts";
import { gunMuzzle } from "./reach.ts";
import { T } from "./tuning.ts";
import type { GameState, Thing } from "./types.ts";

/** What an arm can work on. */
export const ARM_WORKS: readonly Thing["kind"][] = ["gun", "hatch", "crank", "snacks", "machine"];
/** Is a thing within an arm's reach (the 8 tiles round it)? */
export const inArmReach = (a: { tx: number; ty: number }, t: { tx: number; ty: number }) => Math.max(Math.abs(a.tx - t.tx), Math.abs(a.ty - t.ty)) === 1;

/** The nearest thing this gun could hit right now, as the angle to fire at (null: nothing). */
function shotAt(s: GameState, g: Thing): number | null {
  const from = gunMuzzle(s, g);
  let best: number | null = null, bd = Infinity;
  for (const t of gunTargets(s)) {
    const d = Math.hypot(t.x - from.x, t.y - from.y);
    if (d < bd && gunReaches(s, g, t.x, t.y)) { bd = d; best = leadAngle(s, from, t); }
  }
  return best;
}

/** What an arm could do with a thing beside it, and how much it matters (0 = nothing to do). */
function worth(s: GameState, arm: Thing, t: Thing, near: Thing[]): number {
  const mine = t.arm === arm.id;
  switch (t.kind) {
    case "gun": {
      const g = t.gun!, shells = near.some((x) => x.kind === "ammo" && !x.shorted);
      if (shells && (g.ammo === 0 || (mine && arm.load > 0) || (g.ammo < g.maxAmmo * 0.5 && shotAt(s, t) === null))) return 6;
      return g.ammo > 0 && shotAt(s, t) !== null ? 5 : 0;
    }
    case "hatch": { const w = hatchWork(s, t); return w && w.kind !== "cut" ? (w.kind === "reel" ? 2 : 4) : 0; }
    case "crank": return s.ship.needle > (mine ? 0.12 : 0.4) ? (s.ship.needle > 0.6 ? 5.5 : 3) : 0;
    case "snacks": return hungry(s, arm) ? 3.5 : 0;
    case "machine": return t.load < (mine ? 0.98 : 0.3) ? 3.2 : 0;
    default: return 0;
  }
}
const hungry = (s: GameState, arm: Thing) => s.passengers.find((p) => p.want === "snack" && p.mode === "seated" && Math.hypot(p.x - arm.x, p.y - arm.y) < T.armServe);

function fireAt(gun: Thing, a: number) {
  const g = gun.gun!;
  g.want = a;
  g.trigger = Math.abs(Math.atan2(Math.sin(g.yaw - a), Math.cos(g.yaw - a))) < 0.12;
}
function workHatch(s: GameState, h: Thing, rate: number) {
  const w = hatchWork(s, h);
  if (!w || w.kind === "cut") return;
  if (w.kind === "reel") {
    const f = s.flotsam.find((x) => x.id === w.piece);
    if (f && f.reel !== h.id) { for (const o of s.flotsam) if (o.reel === h.id) o.reel = -1; f.reel = h.id; s.events.push({ type: "reel", hatch: h.id, piece: f.id, x: f.x, y: f.y }); }
    return;
  }
  h.progress += rate / w.hold;
  if (h.progress >= 1) { h.progress = 0; doHatch(s, h, ARM, w); }
}
/** A wound-up gun room or airlock: whatever of its kind is in the room and nobody has, it works. */
function runRoom(s: GameState, m: Thing, dt: number) {
  const kind = m.room === "gunBay" ? "gun" : "hatch";
  for (const t of s.things) {
    if (t.kind !== kind || t.shorted || t.user !== null || (t.arm !== null && t.arm !== m.id) || machineOver(s, t, m.room!) !== m) continue;
    const a = kind === "gun" && t.gun!.ammo > 0 ? shotAt(s, t) : null, w = kind === "hatch" ? hatchWork(s, t) : null;
    t.arm = a !== null || (w && w.kind !== "cut") ? m.id : null;
    if (a !== null) fireAt(t, a);
    else if (t.arm !== null) workHatch(s, t, T.armSpeed * dt);
    else if (kind === "hatch") t.progress = 0;
  }
}

/** Every arm picks its job and does a tick of it (after the crew have moved, before the guns fire). */
export function updateArms(s: GameState, dt: number) {
  const arms = s.things.filter((t) => t.kind === "arm");
  const on = s.things.filter((t) => t.kind === "machine" && t.load > 0 && (t.room === "gunBay" || t.room === "hatchBay"));
  if (!arms.length && !on.length) { for (const t of s.things) t.arm = null; return; }
  for (const t of s.things) if (t.arm !== null && (t.user !== null || t.shorted || !(arms.some((a) => a.id === t.arm && !a.shorted) || on.some((m) => m.id === t.arm)))) t.arm = null;
  for (const arm of arms) {
    const near = s.things.filter((t) => inArmReach(arm, t));
    let best: Thing | null = null, bv = 0;
    if (!arm.shorted) for (const t of near) {
      if (!ARM_WORKS.includes(t.kind) || t.shorted || t.user !== null || (t.arm !== null && t.arm !== arm.id)) continue;
      const v = worth(s, arm, t, near) * (t.arm === arm.id ? 1.15 : 1);
      if (v > bv) { bv = v; best = t; }
    }
    if (arm.works !== (best?.id ?? null)) arm.load = 0;
    for (const t of near) if (t.arm === arm.id && t !== best) { t.arm = null; if (t.kind === "hatch") t.progress = 0; }
    arm.works = best?.id ?? null;
    if (!best) continue;
    best.arm = arm.id;
    const rate = (arm.powered ? 1 : T.armSpeed) * dt;
    switch (best.kind) {
      case "gun": {
        const g = best.gun!, a = shotAt(s, best);
        if (near.some((x) => x.kind === "ammo" && !x.shorted) && (g.ammo === 0 || arm.load > 0 || a === null)) {
          arm.load += rate / T.armLoad;
          if (arm.load >= 1) { arm.load = 0; g.maxAmmo = maxShells(s); g.ammo = g.maxAmmo; addBead(s, "delivery", ARM, best.ax, best.ay); s.events.push({ type: "loaded", crew: -1 }); }
        } else if (a !== null) fireAt(best, a);
        break;
      }
      case "hatch": workHatch(s, best, rate); break;
      case "machine": wind(s, best, ARM, rate); break;
      case "crank":
        s.ship.needle = Math.max(0, s.ship.needle - T.needleCrank * (best.trait === "smooth" ? 1.2 : 1) * rate);
        best.progress += rate / T.tuneEvery;
        if (best.progress >= 1) { best.progress = 0; addBead(s, "tune", ARM, best.x, best.y); }
        break;
      case "snacks": {
        arm.load += rate / T.armLoad;
        const p = hungry(s, arm);
        if (p && arm.load >= 1) { arm.load = 0; serve(s, p, ARM); }
        break;
      }
      default: break;
    }
  }
  for (const m of on) runRoom(s, m, dt);
}
