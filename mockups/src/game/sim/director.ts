// Heat and the director (design §3.6–3.7). Each tick it works out how much every station matters
// right now ("hot" stations glow on the TV), then spawns the stop's events, keeping the number
// of hot things near crew + 1: never 6 crises for 2 people, never 1 crisis for 6.

import { dockArrives, freeSeats, hatchHasWork, shuttleSize } from "./ferry.ts";
import { spawnDamage } from "./damage.ts";
import { DAMAGE_SPOTS } from "./layout.ts";
import { pick, pickWeighted, range } from "./rng.ts";
import { incomingRock, spawnEnemy, spawnRock } from "./threats.ts";
import { T } from "./tuning.ts";
import type { GameState, StationId } from "./types.ts";

/** Stations that count toward "hot" (patches feed breaches, which count on their own). */
const COUNTED: StationId[] = ["helm", "gun", "crank", "core", "lever", "ammo", "hatch", "snacks", "sockets"];

export function updateHeat(s: GameState) {
  const st = s.stations, ship = s.ship, m = s.moth;
  const heat: Partial<Record<StationId, number>> = {};
  const shotsIn = s.shots.some((x) => x.from === "enemy");
  const bossThreat = !!m && (m.grab !== null || (m.attack !== null && (m.attack.kind === "gust" || m.attack.kind === "lunge" || m.attack.kind === "grab")));
  heat.helm = incomingRock(s) || shotsIn || bossThreat ? 1 : 0;
  const enemies = s.enemies.some((e) => e.seen);
  heat.gun = enemies || (m !== null && m.eyesOpen > 0) ? 1 : s.rocks.some((r) => r.seen) ? 0.3 : 0;
  heat.crank = ship.needle >= T.needleGreen ? Math.min(1, 0.5 + (ship.needle - T.needleGreen)) : ship.needle * 0.8;
  heat.core = m && m.eyesOpen > 0 && s.core.bank.length > 0 ? 1 : 0;
  heat.lever = s.jump.full && s.stop?.kind !== "boss" ? 1 : 0;
  heat.ammo = ship.gun.ammo < ship.gun.maxAmmo * 0.3 && heat.gun >= 0.5 ? 1 : 0;
  heat.crates = s.ship.crates > 0 ? 0.25 : 0;
  heat.hatch = hatchHasWork(s) ? 1 : 0;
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
      d.rockIn = (3.4 - 0.25 * stop.index) / Math.sqrt(T.crewScale(n)) * range(s, 0.6, 1.4);
    }
  }

  d.nextIn -= dt;
  if (d.nextIn > 0) return;
  const every = T.eventEvery(n) * (stop.kind === "boss" ? 1.8 : 1);
  if (d.hotNow >= d.hotTarget) { d.nextIn = 1.5; return; }
  d.nextIn = every * range(s, 0.8, 1.2) * (d.hotNow < d.hotTarget - 1 ? 0.75 : 1);

  // Bigger crews get more of the jobs that need hands rather than the one gun (shorts, pods, leeches).
  const extra = Math.max(0, (n - 2) / 2);
  const table = (EVENTS[stop.kind] ?? EVENTS.combat).map(([e, w]): [Ev, number] =>
    [e, w + (e === "short" ? extra : e === "pod" || e === "leech" ? extra * 0.5 : 0)]);
  const drill = s.parts.includes("fireDrill") ? 1.5 : 1;
  const ev = pickWeighted(s, table, ([e, w]) => {
    if (e === "shuttle" && (d.passengersLeft <= 0 || s.dock || freeSeats(s).length === 0)) return 0;
    if (e === "pod" && s.dock) return 0;
    // One nose gun, whatever the crew size: cap the raiders it has to deal with.
    if (e === "raiders" && s.enemies.filter((x) => x.kind === "raider").length >= 2 + Math.floor(n / 4)) return 0;
    return e === "fire" ? w * drill : w;
  })[0];
  fire(s, ev);
}

function fire(s: GameState, ev: Ev) {
  const n = s.crew.length, stop = s.stop!;
  switch (ev) {
    case "raiders": {
      const count = 1 + (stop.index >= 2 && range(s, 0, 1) < 0.5 ? 1 : 0) + (n >= 6 ? 1 : 0);
      for (let i = 0; i < count; i++) spawnEnemy(s, "raider");
      return;
    }
    case "leech": spawnEnemy(s, "leech"); return;
    case "rocks": for (let i = 0, k = n >= 5 ? 2 : 1; i < k; i++) spawnRock(s, true); return;
    case "pod": dockArrives(s, "pod"); return;
    case "shuttle": {
      const k = Math.min(shuttleSize(s), s.director.passengersLeft);
      if (k > 0 && dockArrives(s, "shuttle", k)) s.director.passengersLeft -= k;
      return;
    }
    case "short": { const p = pick(s, DAMAGE_SPOTS); spawnDamage(s, "short", p.x, p.y); return; }
    case "fire": { const p = pick(s, DAMAGE_SPOTS); spawnDamage(s, "fire", p.x, p.y); return; }
  }
}

/** Set up the director for a new stop. */
export function startDirector(s: GameState) {
  const n = s.crew.length, stop = s.stop!;
  const d = s.director;
  d.nextIn = stop.kind === "combat" ? 0.5 : 3;
  d.rockIn = 0.5;
  d.hotTarget = T.hotTarget(n);
  d.passengersLeft = stop.kind === "ferry" ? Math.round((3 + stop.index) * T.crewScale(n)) : 0;
  if (stop.kind === "ferry") { dockArrives(s, "shuttle", Math.min(2, d.passengersLeft)); d.passengersLeft -= Math.min(2, d.passengersLeft); }
}
