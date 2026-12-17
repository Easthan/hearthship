// The hatch and passengers (design §3.5 Hatch/Lounge, §7.3 Ferry, simplified): shuttles and
// salvage pods dock at the hatch; holding the hatch open brings them in. Passengers sit down,
// want a snack carried from the shelf, ride a while, then wait at the hatch to be dropped off.

import { HATCH, SEATS } from "./layout.ts";
import { navStep } from "./nav.ts";
import { addBead } from "./power.ts";
import { int, pick, range } from "./rng.ts";
import { T } from "./tuning.ts";
import type { Dock, GameState, Passenger } from "./types.ts";

export const SPECIES = ["Plobbit", "Zirra", "Mmkt", "Oolo", "Fennik", "Quib"];
/** Where passengers wait to get off, just inside the hatch. */
export const WAIT_SPOTS = [{ x: 742, y: 612 }, { x: 742, y: 692 }, { x: 768, y: 640 }, { x: 768, y: 552 }, { x: 722, y: 700 }, { x: 772, y: 690 }];
const WALK = 85;

export function dockArrives(s: GameState, kind: Dock["kind"], passengers = 0) {
  if (s.dock) return false;
  s.dock = { kind, arrive: 0, passengers, pickup: false, waitLeft: T.dockWait };
  return true;
}

/** Free passenger seats. */
export function freeSeats(s: GameState) {
  const taken = new Set(s.passengers.filter((p) => p.mode !== "gone").map((p) => p.seat));
  return SEATS.map((_, i) => i).filter((i) => !taken.has(i));
}

/** Passengers standing at the hatch waiting to get off. */
export const waitingAtHatch = (s: GameState) =>
  s.passengers.filter((p) => p.mode === "leaving" && Math.hypot(p.x - WAIT_SPOTS[p.seat].x, p.y - WAIT_SPOTS[p.seat].y) < 8);

/** Is there anything for the hatch to do right now? */
export function hatchHasWork(s: GameState) {
  return (s.dock !== null && s.dock.arrive >= 1) || waitingAtHatch(s).length > 0 || (s.moth?.grab ?? null) !== null;
}

/** The hatch has been held open: bring in what's docked, let off who's waiting. */
export function openHatch(s: GameState, by: number) {
  s.events.push({ type: "hatchOpened", by });
  const d = s.dock;
  if (d && d.arrive >= 1) {
    if (d.kind === "pod") {
      s.ship.crates++;
      addBead(s, "delivery", by, HATCH.x, HATCH.y);
    } else {
      const seats = freeSeats(s);
      for (let k = 0; k < d.passengers && seats.length; k++) {
        const seat = seats.shift()!;
        const species = int(s, 0, SPECIES.length - 1);
        const p: Passenger = {
          id: s.nextId++, species, name: SPECIES[species], x: HATCH.x + 10, y: HATCH.y + range(s, -20, 20), seat,
          mode: "boarding", want: null, patience: 1, happy: true, rideLeft: range(s, T.ride[0], T.ride[1]),
        };
        s.passengers.push(p);
        s.events.push({ type: "board", passenger: p.id });
      }
    }
    s.dock = null;
  }
  for (const p of waitingAtHatch(s)) {
    p.mode = "gone";
    const tip = p.happy ? T.tip : 0;
    s.ship.scrap += tip;
    s.log.scrapEarned += tip;
    addBead(s, "delivery", by, p.x, p.y, p.happy ? T.happyDropoff : T.value.delivery);
    s.events.push({ type: "dropoff", passenger: p.id, tip });
  }
  s.passengers = s.passengers.filter((p) => p.mode !== "gone");
}

/** Hand a snack to a passenger who wants one. */
export function serve(s: GameState, p: Passenger, by: number) {
  p.want = null;
  p.patience = 1;
  addBead(s, "delivery", by, p.x, p.y);
  s.log.passengersServed++;
  const c = s.crew[by];
  if (c) c.stats.served++;
  s.events.push({ type: "served", passenger: p.id });
}

export function updateFerry(s: GameState, dt: number) {
  const d = s.dock;
  if (d) {
    d.arrive = Math.min(1, d.arrive + dt / 3);
    if (d.arrive >= 1) {
      if (d.waitLeft === T.dockWait) s.events.push({ type: "docked", kind: d.kind });
      d.waitLeft -= dt;
      if (d.waitLeft <= 0) s.dock = null; // gave up and flew off
    }
  }
  for (const p of s.passengers) {
    const goal = p.mode === "leaving" ? WAIT_SPOTS[p.seat] : SEATS[p.seat];
    const dist = Math.hypot(goal.x - p.x, goal.y - p.y);
    if (dist > 2) {
      // Follow the walk grid, then hop straight onto the seat (seats sit on furniture).
      const st = dist < 70 ? { dx: (goal.x - p.x) / dist, dy: (goal.y - p.y) / dist } : navStep(p.x, p.y, goal.x, goal.y);
      const step = Math.min(dist, WALK * dt);
      p.x += st.dx * step; p.y += st.dy * step;
    } else if (p.mode === "boarding") {
      p.mode = "seated";
      p.want = "snack";
      p.patience = 1;
    }
    if (p.want) {
      p.patience -= dt / T.passengerPatience;
      if (p.patience <= 0 && p.happy) {
        p.happy = false;
        s.events.push({ type: "grumpy", passenger: p.id });
        if (p.want === "snack") { p.want = null; }
      }
      p.patience = Math.max(0, p.patience);
    } else if (p.mode === "seated") {
      p.rideLeft -= dt;
      if (p.rideLeft <= 0) { p.mode = "leaving"; p.want = "dropoff"; p.patience = 1; }
    }
  }
}

/** A stop ends: whoever is still aboard leaves without paying; docks fly off. */
export function clearFerry(s: GameState) {
  s.passengers = [];
  s.dock = null;
}

/** A random passenger count for a shuttle, scaled by crew. */
export const shuttleSize = (s: GameState) => Math.min(freeSeats(s).length, s.crew.length >= 6 ? pick(s, [2, 3]) : pick(s, [1, 2]));
