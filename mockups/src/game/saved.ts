// WHAT CARRIES OVER between runs, on this computer: how far this family has flown altogether, what
// that has opened (ships, guns, parts), which ships got home, and the hardest trip open. Every run
// counts, won or lost: the further it got, the sooner the next thing opens. The rules never read
// this; main.ts turns it into GameOptions.
import { stretchesFlown } from "./sim/build.ts";
import { SHIP_ORDER, TRIPS } from "./sim/ships.ts";
import type { GameOptions, GameState, HullStyle, ThingTrait } from "./sim/types.ts";

/** Something that opens: a ship, a kind of gun, the rare parts, or a harder trip. */
export type Opened = { kind: "ship"; ship: HullStyle } | { kind: "gun"; gun: "scatter" | "boom" } | { kind: "parts" } | { kind: "trip"; trip: number };

/** What opens, in order, and after how many stretches flown in all (a run is 8). */
export const OPENS: readonly { at: number; what: Opened }[] = [
  { at: 4, what: { kind: "ship", ship: "dart" } },
  { at: 10, what: { kind: "gun", gun: "scatter" } },
  { at: 17, what: { kind: "ship", ship: "hauler" } },
  { at: 25, what: { kind: "parts" } },
  { at: 33, what: { kind: "ship", ship: "round" } },
  { at: 42, what: { kind: "gun", gun: "boom" } },
  { at: 51, what: { kind: "ship", ship: "winged" } },
];
/** Getting home counts for this many more. */
const HOME = 2;

export interface Saved {
  /** Stretches flown, in all. */
  far: number;
  /** The hardest trip open. */
  trip: number;
  /** The hardest trip each ship has got home from. */
  home: Partial<Record<HullStyle, number>>;
  /** What was picked last time. */
  ship: HullStyle;
  at: number;
}
export const FRESH: Saved = { far: 0, trip: 1, home: {}, ship: "barge", at: 1 };

const whole = (v: unknown, lo: number, hi: number, or: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : or);

/** Read what was saved; anything missing or odd falls back to the start. */
export function readSaved(text: string | null): Saved {
  let o: Partial<Saved> | null = null;
  try { o = JSON.parse(text ?? "null") as Partial<Saved> | null; } catch { /* not ours: start fresh */ }
  if (!o || typeof o !== "object") return { ...FRESH, home: {} };
  const out: Saved = { far: whole(o.far, 0, 1e6, 0), trip: whole(o.trip, 1, TRIPS, 1), home: {}, ship: "barge", at: 1 };
  for (const k of SHIP_ORDER) { const h = whole(o.home?.[k], 0, TRIPS, 0); if (h) out.home[k] = h; }
  if (o.ship && shipsOpen(out).includes(o.ship)) out.ship = o.ship;
  out.at = whole(o.at, 1, out.trip, 1);
  return out;
}

const opened = (v: Saved) => OPENS.filter((o) => v.far >= o.at).map((o) => o.what);
export const shipsOpen = (v: Saved): HullStyle[] => ["barge", ...opened(v).flatMap((o) => (o.kind === "ship" ? [o.ship] : []))];

/** This run's options from what's open. */
export function optionsFrom(v: Saved): Pick<GameOptions, "ship" | "trip" | "guns" | "legendaries"> {
  const has = opened(v);
  const guns: ThingTrait[] = ["quick", "long", ...has.flatMap((o) => (o.kind === "gun" ? [o.gun] : []))];
  return { ship: v.ship, trip: v.at, guns, legendaries: has.some((o) => o.kind === "parts") };
}

/** A run ended: what's saved now, and what it opened. */
export function afterRun(v: Saved, s: GameState): { saved: Saved; opened: Opened[] } {
  const won = s.phase === "won", far = v.far + stretchesFlown(s) + (won ? HOME : 0);
  const news = OPENS.filter((o) => o.at > v.far && o.at <= far).map((o) => o.what);
  const out: Saved = { ...v, far, home: { ...v.home } };
  if (won) {
    const ship = s.opts.ship ?? "barge";
    out.home[ship] = Math.max(out.home[ship] ?? 0, s.opts.trip);
    // Home from the hardest trip there is: a harder one opens, and it's the one offered next.
    if (s.opts.trip >= v.trip && v.trip < TRIPS) { out.trip = v.trip + 1; out.at = out.trip; news.push({ kind: "trip", trip: out.trip }); }
  }
  const ship = news.find((o) => o.kind === "ship");
  if (ship?.kind === "ship") out.ship = ship.ship; // (a new ship waits ready to try)
  return { saved: out, opened: news };
}

/** The way to the next thing: `n` steps in all, `was` lit before this run and `now` lit after; null once
 *  everything's open. (When this run opened something, it's the way to that, full.) */
export function wayToNext(before: number, after: number): { n: number; was: number; now: number } | null {
  const i = OPENS.findIndex((o) => o.at > before);
  if (i < 0) return null;
  const from = i ? OPENS[i - 1].at : 0, n = OPENS[i].at - from;
  return { n, was: before - from, now: Math.min(n, after - from) };
}
