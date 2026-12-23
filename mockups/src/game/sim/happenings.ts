// Little things that happen on the way (Ethan, 22 Dec): one a stretch from the second on, never the
// same twice in a row, dealt from the seed. None of them is a punishment: a treat, a surprise or a
// laugh, over in a few seconds.
//   shadow    something huge passes over and the lights dip (Mother Moth: she's after our fire)
//   parcels   somebody's lost post tumbles past, for the hatches
//   stars     a shower of sparks: power for whoever hooks them
//   gravity   the floor tips one way, then the other, and everyone slides
//   tailwind  the ship surfs: the dark falls behind for a bit
//   hiccup    the Hearth hiccups and two things trip out at once
import { spawnDamage } from "./damage.ts";
import { SHIP_CENTER, walkable } from "./grid.ts";
import { spawnPiece } from "./ferry.ts";
import { range, seedRng, shuffle } from "./rng.ts";
import { T } from "./tuning.ts";
import type { GameState, Happening, HappeningKind } from "./types.ts";

const LASTS: Record<HappeningKind, number> = { shadow: 7, parcels: 5, stars: 5, gravity: 9, tailwind: 11, hiccup: 3 };

/** What happens in this stretch, and when. */
export function planHappening(s: GameState, stretch: number): Happening | null {
  if (stretch < 2 || stretch >= s.map.stretches) return null;
  const order = shuffle({ rng: seedRng(s.seed ^ 0x3b9ac) }, ["parcels", "gravity", "stars", "tailwind", "hiccup"] as HappeningKind[]);
  const kind: HappeningKind = stretch === 2 || stretch === s.map.stretches - 1 ? "shadow" : order[(stretch - 3) % order.length];
  return { kind, at: T.happenAt[0] + (s.seed * 7 + stretch * 13) % (T.happenAt[1] - T.happenAt[0]), t: -1, lasts: LASTS[kind] };
}

export const happeningNow = (s: GameState, k: HappeningKind) => !!s.system?.happening && s.system.happening.kind === k && s.system.happening.t >= 0 && s.system.happening.t < s.system.happening.lasts;
/** The ship's speed, x (a tailwind). */
export const windSpeed = (s: GameState) => (happeningNow(s, "tailwind") ? T.tailwind : 1);
/** Which way the floor tips, -1..1 (left..right on the screen). */
export function floorTip(s: GameState) {
  const h = s.system?.happening;
  return h && happeningNow(s, "gravity") ? Math.sin((h.t / h.lasts) * Math.PI * 4) * Math.min(1, h.t, h.lasts - h.t) : 0;
}

export function updateHappening(s: GameState, dt: number) {
  const sys = s.system, h = sys?.happening;
  if (!sys || !h || !s.stop || h.t >= h.lasts) return;
  if (h.t < 0) {
    if (s.stop.t < h.at) return;
    h.t = 0;
    s.events.push({ type: "happening", kind: h.kind });
    s.log.happened = [...(s.log.happened ?? []), h.kind];
    const v = s.ship.vel, a = sys.ahead, p = s.ship.pos;
    const stream = (n: number, kind: "loot" | "salvage" | "spark", speed: number) => {
      for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1, off = range(s, 330, 560) * side, on = range(s, 500, 1300);
        spawnPiece(s, i % 3 && kind === "loot" ? "salvage" : kind, p.x + a.x * on - a.y * off, p.y + a.y * on + a.x * off,
          v.x * 0.6 - a.x * speed, v.y * 0.6 - a.y * speed, -1, 24);
      }
    };
    if (h.kind === "parcels") stream(T.parcels + s.crew.length, "loot", 45);
    if (h.kind === "stars") stream(T.starShower + s.crew.length * 2, "spark", 90);
    if (h.kind === "hiccup") for (let i = 0; i < (s.crew.length >= 3 ? 2 : 1); i++) spawnDamage(s, "short", SHIP_CENTER.x + range(s, -300, 300), SHIP_CENTER.y + range(s, -300, 300));
  }
  h.t += dt;
  const tip = floorTip(s);
  if (tip) for (const c of s.crew) {
    if (c.station || c.working) continue; // (holding on to something)
    const x = c.x + tip * T.slide * dt;
    if (walkable(s, x, c.y)) c.x = x;
  }
}
