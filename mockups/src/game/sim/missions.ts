// MISSIONS ("jobs" to the players; docs/redesign.md, "Making sense of it"). Every fork lane offers
// one, with the reward it earns: the only free thing at the next build break. Never needed to jump.
//
//   dealMissions  the whole map's offers (the lobby, and again at the start for the final crew)
//   fitMissions   the lanes of one column: each keeps its offer if it still suits what the lane
//                 holds (dealAhead can re-deal a lane), else a new one; no two lanes alike
//   missionPlaces what a stretch must hold so its mission can be done, with slack (places.ts)
//   missionStep   one more done (called where it happens: ferry.ts, threats.ts, places.ts)
//   updateMission each tick: the outrun clock, the hunted raiders that come to you, and giving up
//                 on one that can't be done any more
//   missionJump   the stretch is over: outrun is won by the jump, anything else open has failed
//
// `need` scales with the crew (T.mission*). Its own generator (seed and node), so dealing one
// changes nothing else in the run.

import { troubleRoom } from "./damage.ts";
import { onRoute } from "./route.ts";
import { pickWeighted, range, seedRng } from "./rng.ts";
import { maxChasers, spawnPatrol } from "./threats.ts";
import { T } from "./tuning.ts";
import type { GameState, MapNode, Mission, MissionKind, MissionOffer, MissionReward, Place, PlaceKind, StarSystem } from "./types.ts";

export const MISSION_KINDS: readonly MissionKind[] = ["rescue", "hunt", "salvage", "mine", "outrun", "catch"];
export const MISSION_REWARDS: readonly MissionReward[] = ["room", "gun", "hatch", "part", "repair", "scrap"];

/** Does a lane offer a mission at all? (Not stretch 1, the ports or the Moth's.) */
const offers = (n: MapNode) => n.system !== "port" && n.system !== "boss" && (n.stretch ?? 1) > 1;

/** How well a kind suits what a lane holds (0: never offered there). */
function fit(s: GameState, n: MapNode, k: MissionKind): number {
  const common = s.run.flavour.common;
  switch (k) {
    case "rescue": return (n.system === "calm" ? 3 : 1.5) + (n.condition === "convoy" ? 1 : 0) + (common.includes("pod") ? 1 : 0);
    // (Raiders only where there are raiders.)
    case "hunt": return n.quiet ? 0 : n.condition === "pirates" ? 5 : n.system === "pirate" ? 4 : 0;
    // (Wreckage: a derelict, a graveyard, or a convoy dropping crates.)
    case "salvage": return (n.setpiece === "derelict" ? 4 : 0) + (n.condition === "graveyard" ? 3 : n.condition === "convoy" ? 2 : 0);
    case "mine": return 1.5 + (n.condition === "meteors" ? 2.5 : 0) + (common.includes("rock") ? 1 : 0);
    case "outrun": return n.quiet ? 0 : 1 + (n.condition === "ionStorm" || n.condition === "clear" ? 1.5 : 0) + (n.shape === "straight" ? 0.5 : 0) + (n.setpiece === "canyon" ? 0.5 : 0);
    case "catch": return 1 + (n.condition === "ionStorm" || n.condition === "whales" ? 1.5 : 0) + (common.includes("comet") || common.includes("cloud") ? 1 : 0);
  }
}

/** How many it asks for, by crew size (outrun: the seconds to jump in, by stretch). */
export function missionNeed(s: GameState, k: MissionKind, stretch: number): number {
  const c = Math.max(1, Math.min(8, s.crew.length));
  return k === "outrun" ? T.outrunTime[stretch] ?? 90 : T.missionNeed[k][c - 1];
}

const REWARD_OF: Record<MissionReward, (n: MapNode) => number> = {
  // (Rooms come at a steady pace, from the harder lanes first; never all at once.)
  room: (n) => (n.quiet ? 0.6 : n.system === "pirate" ? 2.4 : 1.4),
  gun: () => 1, hatch: () => 1, part: () => 2.2,
  repair: (n) => ((n.stretch ?? 1) <= 2 ? 0.3 : 1.2), scrap: () => 1.4,
};

/** Deal (or keep) the offers of lanes a crew chooses between: each suits its lane, no two alike. */
export function fitMissions(s: GameState, lanes: MapNode[], notKind: MissionKind | null = null) {
  const kinds: MissionKind[] = [], rewards: MissionReward[] = [];
  for (const n of lanes) {
    if (!offers(n)) { delete n.mission; continue; }
    const stretch = n.stretch ?? 1;
    const h = { rng: seedRng((s.seed ^ 0x6a0b5) + n.id * 6151) };
    const had = n.mission;
    let kind: MissionKind, reward: MissionReward;
    if (had && fit(s, n, had.kind) > 0 && !kinds.includes(had.kind)) kind = had.kind;
    else {
      const open = MISSION_KINDS.filter((k) => !kinds.includes(k) && fit(s, n, k) > 0);
      kind = pickWeighted(h, open, (k) => fit(s, n, k) * (k === notKind ? 0.25 : 1));
    }
    if (had && !rewards.includes(had.reward)) reward = had.reward;
    else reward = pickWeighted(h, MISSION_REWARDS.filter((r) => !rewards.includes(r)), (r) => REWARD_OF[r](n));
    kinds.push(kind); rewards.push(reward);
    n.mission = { kind, need: missionNeed(s, kind, stretch), reward };
  }
}

/** Every lane's offer, for the crew as it is now. */
export function dealMissions(s: GameState) {
  const cols = new Map<number, MapNode[]>();
  for (const n of s.map.nodes) { delete n.mission; if (!cols.has(n.col)) cols.set(n.col, []); cols.get(n.col)!.push(n); }
  for (const lanes of cols.values()) fitMissions(s, lanes);
}

/** The places a stretch's mission needs, added to its list if they're short (with one to spare). */
export function missionPlaces(s: GameState, m: MissionOffer | undefined, L: PlaceKind[]) {
  if (!m) return;
  const n = (k: PlaceKind) => L.filter((x) => x === k).length;
  const atLeast = (k: PlaceKind, want: number) => { while (n(k) < want) L.push(k); };
  switch (m.kind) {
    case "rescue": atLeast("pod", Math.ceil(m.need / podHolds(s, m)) + 1); break;
    case "mine": atLeast("rock", m.need + 1); break;
    case "hunt": atLeast("pirates", 1); break;
    case "salvage": case "catch": atLeast("cloud", 1); break;
    case "outrun": break;
  }
  // (Not crowded: anything past 8 goes, the ones the mission doesn't need first.)
  const mine: PlaceKind[] = m.kind === "rescue" ? ["pod"] : m.kind === "mine" ? ["rock"] : m.kind === "hunt" ? ["pirates"] : ["cloud"];
  for (const k of ["trader", "nebula", "comet", "rock", "whale"] as PlaceKind[]) {
    while (L.filter((x) => x !== "planet").length > 7 && n(k) > 1 && !mine.includes(k)) L.splice(L.lastIndexOf(k), 1);
  }
}

/** People in each drifting pod (more on a rescue). */
export const podHolds = (s: GameState, m?: MissionOffer | null) => 1 + Math.floor((s.crew.length - 1) / 3) + (m?.kind === "rescue" ? 1 : 0);

/** This stretch's mission, if it's still open and of this kind. */
export const openMission = (s: GameState, k?: MissionKind): Mission | null => {
  const m = s.system?.mission;
  return m && m.state === "open" && (!k || m.kind === k) ? m : null;
};

/** How much more a place is worth as a goal while its mission is open. */
export function missionWorth(s: GameState, p: Place): number {
  const m = openMission(s);
  if (!m) return 0;
  switch (m.kind) {
    case "rescue": return p.kind === "pod" ? T.missionGoal : 0;
    case "hunt": return p.kind === "pirates" ? T.missionGoal : 0;
    case "mine": return p.kind === "rock" ? T.missionGoal : 0;
    case "salvage": case "catch": return p.kind === "cloud" || (m.kind === "catch" && p.kind === "comet") ? T.missionGoal * 0.4 : 0;
    default: return 0;
  }
}

/** One more (or `n`) done, at WORLD (x, y). */
export function missionStep(s: GameState, kind: MissionKind, x: number, y: number, n = 1) {
  const m = openMission(s, kind);
  if (!m) return;
  m.have = Math.min(m.need, m.have + n);
  s.events.push({ type: "missionStep", kind, have: m.have, need: m.need, x, y });
  if (m.have >= m.need) done(s, m);
}

function done(s: GameState, m: Mission) {
  m.state = "done";
  s.events.push({ type: "missionDone", kind: m.kind, reward: m.reward });
}
function fail(s: GameState, m: Mission) {
  m.state = "failed";
  s.events.push({ type: "missionFailed", kind: m.kind });
}

/** Can it still be done here, by what's left? (hunt, salvage and catch: more always comes.) */
function possible(sys: StarSystem, m: Mission): boolean {
  const live = (k: PlaceKind) => sys.places.filter((p) => p.kind === k && (p.state === "waiting" || (k === "rock" && p.state === "active")));
  if (m.kind === "rescue") return m.have + live("pod").reduce((a, p) => a + Math.max(1, p.count), 0) >= m.need;
  if (m.kind === "mine") return m.have + live("rock").length >= m.need;
  return true;
}

export function updateMission(s: GameState, dt: number) {
  const sys = s.system, m = openMission(s), stop = s.stop;
  if (!sys || !m || !stop || stop.t < T.arrival) return;
  if (m.kind === "outrun") {
    m.have = stop.t;
    if (m.have > m.need) fail(s, m);
    return;
  }
  if (!possible(sys, m)) { fail(s, m); return; }
  if (m.kind === "hunt") {
    // The hunted come looking for you too: another once the last is dealt with, until there have
    // been enough (the trouble budget, and the end of the lane, still hold them back).
    sys.huntIn = (sys.huntIn ?? T.huntFirst) - dt;
    if (sys.huntIn > 0) return;
    sys.huntIn = 2;
    const me = onRoute(sys, s.ship.pos.x, s.ship.pos.y);
    const out = s.enemies.filter((e) => e.kind === "raider" && e.mode === "chase" && !e.leaveTo).length;
    if (out >= Math.min(maxChasers(s), m.need - m.have) || !troubleRoom(s) || (me.d > sys.route.length - 900 && s.jump.full)) return;
    const e = spawnPatrol(s, sys);
    sys.huntIn = T.huntEvery * range(s, 0.8, 1.2) / Math.sqrt(maxChasers(s));
    s.events.push({ type: "patrol", id: e.id, x: e.x, y: e.y });
  }
}

/** The stretch ends: `clean` = jumped with a full charge. */
export function missionJump(s: GameState, clean: boolean) {
  const m = openMission(s);
  if (!m) return;
  if (m.kind === "outrun" && clean && m.have <= m.need) done(s, m);
  else fail(s, m);
}
