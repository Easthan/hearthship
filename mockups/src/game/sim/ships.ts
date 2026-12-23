// WHICH SHIP, AND HOW HARD A TRIP. The crew start with one old ship and find others between runs
// (saved.ts); each is good at one thing and bad at one. After getting home, the next trip can be a
// harder one: it sets off with twists already on. Both are only options here (GameOptions), so a run
// still depends on nothing but its seed, its options and what the crew do.
import { attachModule, suggestAttach } from "./hull.ts";
import { seedRng, shuffle } from "./rng.ts";
import { T } from "./tuning.ts";
import { TWISTS } from "./twists.ts";
import type { GameState, HullStyle, ModuleKind, ThingKind, TwistKind } from "./types.ts";

export interface ShipDef {
  /** Added to the starting hull. */
  hull: number;
  /** Its speed, x the usual. */
  speed: number;
  /** Bigger or smaller moth waves, x the usual. */
  moths: number;
  /** Shells each gun holds, more or less than usual. */
  shells: number;
  /** An extra box in its starter kit, and a room it already has. */
  kit: ThingKind | null;
  room: ModuleKind | null;
}
const D = (o: Partial<ShipDef>): ShipDef => ({ hull: 0, speed: 1, moths: 1, shells: 0, kit: null, room: null, ...o });

/** The ships in the order they turn up; the first is the one everyone starts with. */
export const SHIPS: Record<HullStyle, ShipDef> = {
  barge: D({}),
  dart: D({ speed: 1.18, hull: -5 }),
  hauler: D({ hull: 12, speed: 0.9 }),
  round: D({ kit: "arm", shells: -8 }),
  winged: D({ room: "gunBay", moths: 1.2 }),
};
export const SHIP_ORDER: readonly HullStyle[] = ["barge", "dart", "hauler", "round", "winged"];

/** The ship this run flies (none chosen: a plain one, whatever it looks like). */
export const shipOf = (s: Pick<GameState, "opts">): ShipDef => SHIPS[s.opts.ship ?? "barge"];

/** Trips go from 1 (the first) to this; each past the first sets off with one more twist on. */
export const TRIPS = 5;
/** The twists a trip sets off with, from the run's seed. */
export function tripTwists(seed: number, trip: number): TwistKind[] {
  return trip <= 1 ? [] : shuffle({ rng: seedRng(seed ^ 0x7a1957) }, TWISTS).slice(0, Math.min(TRIPS, trip) - 1);
}

/** The ship's own strengths, put on the bare ship in the lobby (state.ts). */
export function fitShip(s: GameState) {
  const d = shipOf(s);
  s.ship.hull = s.ship.maxHull = T.startHull + d.hull;
  s.boxes = []; // (what another ship's room brought)
  if (!d.room) return;
  const a = suggestAttach(s, d.room);
  if (a) attachModule(s, a.id, d.room, s.hull.seed, 0);
}
