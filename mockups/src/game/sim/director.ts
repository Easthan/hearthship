// Heat and the director (design §3.6–3.7). Each tick it works out how much every station matters
// right now ("hot" stations glow on the TV), then spawns the stop's events, keeping the number
// of hot things near crew + 1: never 6 crises for 2 people, never 1 crisis for 6.

import { dockArrives, freeSeats, hatchHasDockWork, shuttleSize, spawnFlotsam } from "./ferry.ts";
import { spawnDamage } from "./damage.ts";
import { DAMAGE_SPOTS } from "./layout.ts";
import { pick, pickWeighted, range } from "./rng.ts";
import { incomingRock, spawnEnemy, spawnRock } from "./threats.ts";
import { T } from "./tuning.ts";
import type { GameState, StationId } from "./types.ts";

/** Stations that count toward "hot" (patches feed breaches, which count on their own). */
const COUNTED: StationId[] = ["helm", "gun", "crank", "core", "lever", "ammo", "hatch", "snacks", "sockets", "crates"];

export function updateHeat(s: GameState) {
  const st = s.stations, ship = s.ship, m = s.moth;
  const heat: Partial<Record<StationId, number>> = {};
  const shotsIn = s.shots.some((x) => x.from === "enemy");
  const bossThreat = !!m && (m.grab !== null || (m.attack !== null && (m.attack.kind === "gust" || m.attack.kind === "lunge" || m.attack.kind === "grab")));
  heat.helm = incomingRock(s) || shotsIn || bossThreat ? 1 : 0;
  const enemies = s.enemies.some((e) => e.seen);
  heat.gun = enemies || (m !== null && m.eyesOpen > 0) ? 1 : s.rocks.some((r) => r.seen) ? 0.3 : 0;
  // The crank is "always a little" warm (§3.5); it's hot once a cell is in danger of going dark.
  heat.crank = ship.needle >= T.needleGreen
    ? (ship.needleHot >= T.needleDarkAfter * T.crankHotAt || ship.needle >= 0.7 ? 1 : 0.4)
    : ship.needle * 0.8;
  heat.core = m && m.eyesOpen > 0 && s.core.bank.length > 0 ? 1 : 0;
  heat.lever = s.jump.full && s.stop?.kind !== "boss" ? 1 : 0;
  heat.ammo = ship.gun.ammo < ship.gun.maxAmmo * 0.3 && heat.gun >= 0.5 ? 1 : 0;
  heat.crates = s.ship.heavyCrates > 0 ? 0.6 : s.ship.crates > 0 ? 0.25 : 0;
  // Floating scrap in reach makes the hatch warm (worth a look), not hot: it's a bonus, not a crisis.
  heat.hatch = hatchHasDockWork(s) || (m?.grab ?? null) !== null ? 1 : s.flotsam.some((f) => f.inReach) ? 0.4 : 0;
  heat.snacks = s.passengers.some((p) => p.want === "snack") ? 1 : 0;
  heat.patches = s.damage.some((d) => d.kind === "breach" && !d.plated) && !s.crew.some((c) => c.carrying === "patch") ? 1 : 0;
  const darkRoom = m !== null && (m.dark.cockpit > 0 || m.dark.hold > 0) && (s.sockets.lamps.cell === null);
  heat.sockets = s.cells.some((c) => c.dark) || darkRoom ? 0.8 : 0;
  heat.repairs = s.damage.length ? 1 : 0;
  let hot = 0;
  for (const id of Object.keys(st) as StationId[]) {
    const h = heat[id] ?? 0;
    st[id].heat = h;
    st[id].hot = h >= 0.5;
    if (st[id].hot && COUNTED.includes(id)) hot++;
  }
  s.director.hotNow = hot + s.damage.length;
}

type Ev = "raiders" | "leech" | "short" | "fire" | "pod" | "rocks" | "shuttle";

const EVENTS: Record<string, [Ev, number][]> = {
  combat: [["raiders", 5], ["leech", 2.5], ["short", 1], ["pod", 1], ["fire", 0.5]],
  hazard: [["rocks", 5], ["pod", 2], ["short", 1], ["leech", 1], ["fire", 0.5]],
  ferry: [["shuttle", 5], ["short", 1], ["leech", 1], ["pod", 0.5], ["fire", 0.5]],
  boss: [["leech", 1], ["short", 1], ["fire", 1]],
};

/** Run the stop: background hazards plus the director's events. */
export function updateDirector(s: GameState, dt: number) {
  const stop = s.stop, d = s.director;
  if (!stop || stop.t < T.arrival) return;
  const n = s.crew.length;
  d.hotTarget = T.hotTarget(n);

  // Hazard stops: a steady rain of rocks, heavier in bursts and at later stops.
  if (stop.kind === "hazard") {
    d.rockIn -= dt;
    if (d.rockIn <= 0) {
      spawnRock(s, range(s, 0, 1) < 0.25);
      // (Not scaled by crew: there's one helm, whoever's aboard.)
      d.rockIn = (T.rockEvery - 0.25 * stop.index) * range(s, 0.6, 1.4);
    }
  }

  // Floating scrap drifts past the hatch now and then, in every stop.
  d.flotsamIn -= dt;
  if (d.flotsamIn <= 0) {
    spawnFlotsam(s);
    d.flotsamIn = T.flotsamEvery(n) * range(s, 0.6, 1.4);
  }

  // Big crews: while too few things are hot, sparks keep flying at stations nobody's using (no
  // hull damage: a job for spare hands, most of all in the boss fight, which has fewer events).
  if (T.choreEvery(n) > 0) {
    d.choreIn = (d.choreIn ?? T.choreEvery(n)) - dt;
    if (d.choreIn <= 0) {
      d.choreIn = T.choreEvery(n) * range(s, 0.7, 1.3);
      if (d.hotNow <= d.hotTarget - T.burstGap) fire(s, "short");
    }
  }

  d.nextIn -= dt;
  if (d.nextIn > 0) return;
  const every = T.eventEvery(n) * (stop.kind === "boss" ? T.bossEventSlow(n) : 1);
  if (d.hotNow >= d.hotTarget - T.hotSlack(n)) { d.nextIn = 1.5; return; }
  d.nextIn = every * range(s, 0.8, 1.2) * (d.hotNow < d.hotTarget - 1 ? 0.75 : 1);

  // Bigger crews get more of the jobs that need hands rather than the one gun (shorts, pods, leeches).
  const extra = Math.max(0, (n - 2) / 2);
  const table = (EVENTS[stop.kind] ?? EVENTS.combat).map(([e, w]): [Ev, number] =>
    [e, w + (e === "short" ? extra : e === "pod" || e === "leech" ? extra * 0.5 : 0)]);
  const drill = s.parts.includes("fireDrill") ? 1.5 : 1;
  const weight = ([e, w]: [Ev, number]) => {
    if (e === "shuttle" && (d.passengersLeft <= 0 || s.dock || freeSeats(s).length === 0)) return 0;
    if (e === "pod" && s.dock) return 0;
    // One nose gun, whatever the crew size: cap the raiders it has to deal with.
    if (e === "raiders" && s.enemies.filter((x) => x.kind === "raider").length >= T.maxRaiders(n)) return 0;
    return e === "fire" ? w * drill : w;
  };
  // Big crews: several things at once (§3.7, 4-8 hot), each a job for different hands.
  fire(s, pickWeighted(s, table, weight)[0]);
  // Big crews: more things at once (§3.7, 4-8 hot), but jobs for hands inside the ship, not more
  // for the one gun and the one helm.
  if (d.hotNow <= d.hotTarget - T.burstGap) {
    // Mostly things that bring work rather than hull damage: salvage pods (heavy crates),
    // shuttles, shorts; a fire now and then.
    const inside = table.filter(([e]) => e !== "raiders" && e !== "rocks" && e !== "leech")
      .map(([e, w]): [Ev, number] => [e, e === "fire" ? w * T.burstFire : e === "pod" ? w + 1 : w]);
    for (let i = 1; i < T.burst(n); i++) fire(s, pickWeighted(s, inside, weight)[0]);
  }
}

function fire(s: GameState, ev: Ev) {
  const stop = s.stop!;
  switch (ev) {
    case "raiders": {
      const count = 1 + (stop.index >= 2 && range(s, 0, 1) < 0.5 ? 1 : 0);
      for (let i = 0; i < count; i++) spawnEnemy(s, "raider");
      return;
    }
    case "leech": spawnEnemy(s, "leech"); return;
    case "rocks": spawnRock(s, true); return;
    case "pod": dockArrives(s, "pod"); return;
    case "shuttle": {
      const k = Math.min(shuttleSize(s), s.director.passengersLeft);
      if (k > 0 && dockArrives(s, "shuttle", k)) s.director.passengersLeft -= k;
      return;
    }
    case "short": {
      if (s.damage.filter((x) => x.kind === "short").length >= T.maxShorts(s.crew.length)) return;
      const p = pick(s, DAMAGE_SPOTS); spawnDamage(s, "short", p.x, p.y, true); return;
    }
    case "fire": { const p = pick(s, DAMAGE_SPOTS); spawnDamage(s, "fire", p.x, p.y); return; }
  }
}

/** Set up the director for a new stop. */
export function startDirector(s: GameState) {
  const n = s.crew.length, stop = s.stop!;
  const d = s.director;
  d.nextIn = 0.3; // something to do as soon as the arrival is over
  d.rockIn = 0.5;
  d.flotsamIn = range(s, 2, 6);
  d.choreIn = T.choreEvery(s.crew.length) + 4;
  d.hotTarget = T.hotTarget(n);
  d.passengersLeft = stop.kind === "ferry" ? Math.round((3 + stop.index) * T.crewScale(n)) : 0;
  if (stop.kind === "ferry") { dockArrives(s, "shuttle", Math.min(2, d.passengersLeft)); d.passengersLeft -= Math.min(2, d.passengersLeft); }
}
