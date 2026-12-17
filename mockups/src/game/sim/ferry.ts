// The hatch and passengers (design §3.5 Hatch/Lounge, §7.3 Ferry, simplified): shuttles and
// salvage pods dock at the hatch; holding the hatch open brings them in. Passengers sit down,
// want a snack carried from the shelf (some get peckish again), ride a while, then wait at the
// hatch to be dropped off. Floating scrap drifts past the hatch side of the ship: hold the hatch
// open while a piece is close to catch it (Catch power, §6.1).

import { HATCH, SEATS, SHIP_CENTER } from "./layout.ts";
import { navStep } from "./nav.ts";
import { addBead } from "./power.ts";
import { chance, int, pick, range } from "./rng.ts";
import { T } from "./tuning.ts";
import type { Dock, Flotsam, GameState, Passenger } from "./types.ts";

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

/** A dock or passengers to deal with (the slow hatch job: the whole door opens). */
export const hatchHasDockWork = (s: GameState) => (s.dock !== null && s.dock.arrive >= 1) || waitingAtHatch(s).length > 0;

/** Is there anything for the hatch to do right now? */
export function hatchHasWork(s: GameState) {
  return hatchHasDockWork(s) || s.flotsam.some((f) => f.inReach) || (s.moth?.grab ?? null) !== null;
}

/** The hatch has been held open: bring in what's docked, let off who's waiting, catch what's close. */
export function openHatch(s: GameState, by: number) {
  s.events.push({ type: "hatchOpened", by });
  const d = s.dock;
  if (d && d.arrive >= 1) {
    if (d.kind === "pod") {
      // Bigger crews' pods often bring a heavy crate: a two-person job (crew.ts).
      if (chance(s, T.heavyCrate(s.crew.length))) s.ship.heavyCrates++;
      else s.ship.crates++;
      addBead(s, "delivery", by, HATCH.x, HATCH.y);
    } else {
      const seats = freeSeats(s);
      for (let k = 0; k < d.passengers && seats.length; k++) {
        const seat = seats.shift()!;
        const species = int(s, 0, SPECIES.length - 1);
        const p: Passenger = {
          id: s.nextId++, species, name: SPECIES[species], x: HATCH.x + 10, y: HATCH.y + range(s, -20, 20), seat,
          mode: "boarding", want: null, patience: 1, happy: true, rideLeft: range(s, T.ride[0], T.ride[1]), hungryIn: -1,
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
  for (const f of s.flotsam.filter((x) => x.inReach)) catchFlotsam(s, f, by);
}

/** Pull a piece of floating scrap in through the hatch. */
function catchFlotsam(s: GameState, f: Flotsam, by: number) {
  s.flotsam = s.flotsam.filter((x) => x !== f);
  const scrap = f.kind === "scrap" && chance(s, T.catchScrap) ? 1 : 0;
  s.ship.scrap += scrap;
  s.log.scrapEarned += scrap;
  if (f.kind === "salvage") s.ship.crates++;
  addBead(s, "catch", by, HATCH.x, HATCH.y);
  s.log.catches++;
  const c = s.crew[by];
  if (c) c.stats.catches++;
  s.events.push({ type: "caught", id: f.id, kind: f.kind, by, x: f.x, y: f.y, scrap });
}

/** A piece of floating scrap starts drifting down past the hatch side, above the screen. */
export function spawnFlotsam(s: GameState) {
  const f: Flotsam = {
    id: s.nextId++, kind: chance(s, T.salvageChance) ? "salvage" : "scrap",
    x: HATCH.outside.x + range(s, -70, 20), y: -60, vx: range(s, -6, 6), vy: range(s, T.flotsamSpeed[0], T.flotsamSpeed[1]),
    spin: range(s, 0, Math.PI * 2), inReach: false, seen: false,
  };
  s.flotsam.push(f);
}

/** Flotsam drifts; what's near the hatch can be caught; what's past is gone. */
export function updateFlotsam(s: GameState, dt: number) {
  for (const f of s.flotsam) {
    f.x += f.vx * dt; f.y += f.vy * dt;
    f.spin += dt * 0.8;
    f.inReach = Math.hypot(f.x - HATCH.outside.x, f.y - HATCH.outside.y) <= T.catchReach;
    f.seen = Math.hypot(f.x - SHIP_CENTER.x, f.y - SHIP_CENTER.y) <= s.ship.sight;
  }
  s.flotsam = s.flotsam.filter((f) => f.y < 1150 && Math.abs(f.x - SHIP_CENTER.x) < 1400);
}

/** Hand a snack to a passenger who wants one. */
export function serve(s: GameState, p: Passenger, by: number) {
  p.want = null;
  p.patience = 1;
  // Some get peckish again before their ride is up.
  p.hungryIn = chance(s, T.secondSnack(s.crew.length)) ? range(s, T.hungryAgain[0], T.hungryAgain[1]) : -1;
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
  updateFlotsam(s, dt);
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
        if (p.want === "snack") { p.want = null; p.hungryIn = -1; }
      }
      p.patience = Math.max(0, p.patience);
    } else if (p.mode === "seated") {
      if (p.hungryIn > 0) {
        p.hungryIn -= dt;
        if (p.hungryIn <= 0) { p.hungryIn = -1; p.want = "snack"; p.patience = 1; continue; }
      }
      p.rideLeft -= dt;
      if (p.rideLeft <= 0) { p.mode = "leaving"; p.want = "dropoff"; p.patience = 1; p.hungryIn = -1; }
    }
  }
}

/** A stop ends: whoever is still aboard leaves without paying; docks fly off; scrap drifts away. */
export function clearFerry(s: GameState) {
  s.passengers = [];
  s.dock = null;
  s.flotsam = [];
}

/** A random passenger count for a shuttle, scaled by crew. */
export const shuttleSize = (s: GameState) => Math.min(freeSeats(s).length, s.crew.length >= 6 ? pick(s, [2, 3]) : pick(s, [1, 2]));
