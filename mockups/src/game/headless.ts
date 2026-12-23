// The headless runner: plays many seeded whole runs with bot crews, as fast as it can, and writes
// docs/sim-report.md (rules v2: the free-flying ship, star systems with places, build breaks).
//
//   npm run sim                       # 200 runs per config, all cores
//   npm run sim -- --runs 50          # quicker
//   npm run sim -- --runs 20 --only 2-normal
//   npm run sim -- --check            # only the self-checks (determinism, layout, the fork)
//   npm run sim -- --set targetScale=1.2,frontSpeed.1=20 --out file:///C:/tmp/r.md   # try tuning values
//
// Every crew member is driven by a bot standing in for a player (control "human", so the crew
// factor on targets counts them as people, and build breaks wait for them all to be Ready).
// Runs are seeded 1..N per config, so any run can be replayed exactly from its seed.

import { writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { makeTeam, teamInputs } from "./bots.ts";
import { MODULE_KINDS, attachModule, engineBoost, suggestAttach } from "./sim/hull.ts";
import { mothPace, updateMachines, wellFed, wind } from "./sim/machines.ts";
import { canPlace, makeThing, newBox, placeBoxAt, starterKit, stillToCome, suggestTile } from "./sim/build.ts";
import { GRID_H, GRID_W, HELM_SEAT, idx, isFloor, reachableTiles, tileKind } from "./sim/grid.ts";
import { PARTS, PART_IDS } from "./sim/parts.ts";
import type { PartId } from "./sim/parts.ts";
import { chooseShip, newGame } from "./sim/state.ts";
import { SHIP_ORDER, TRIPS, shipOf } from "./sim/ships.ts";
import { FRESH, OPENS, afterRun, optionsFrom, readSaved, shipsOpen, wayToNext } from "./saved.ts";
import { GEARS } from "./sim/variety.ts";
import { startRun, updateFork } from "./sim/flow.ts";
import { cloneState, hash, step } from "./sim/step.ts";
import { CREW_FACTOR, T } from "./sim/tuning.ts";
import { MISSION_KINDS, MISSION_REWARDS } from "./sim/missions.ts";
import { PLACE_KINDS, POWER_KINDS } from "./sim/types.ts";
import type { BotLevel, Crew, DamageSource, GameOptions, GameState, PlaceKind, PowerKind, SystemKind, SystemLog, ThingKind, ThingTrait } from "./sim/types.ts";

// ------------------------------------------------------------------ configs

export interface RunConfig { id: string; levels: BotLevel[]; opts?: Partial<GameOptions> }

const cfg = (n: number, level: BotLevel): RunConfig => ({ id: `${n}-${level}`, levels: new Array(n).fill(level) });
export const CONFIGS: RunConfig[] = [
  ...[2, 4, 6, 8].flatMap((n) => (["easy", "normal", "hard"] as BotLevel[]).map((l) => cfg(n, l))),
  { id: "2-toddler", levels: ["toddler", "toddler"] },
  { id: "normal+toddler", levels: ["normal", "toddler"] },
];

/** Each ship and each harder trip, four aboard (only when named: --only ship-dart,trip-3). */
const EXTRA: RunConfig[] = [
  ...SHIP_ORDER.map((ship) => ({ ...cfg(4, "normal"), id: `ship-${ship}`, opts: { ship } })),
  ...Array.from({ length: TRIPS }, (_, i) => ({ ...cfg(4, "normal"), id: `trip-${i + 1}`, opts: { ship: "barge" as const, trip: i + 1, guns: ["quick", "long"] as ThingTrait[] } })),
];

// ------------------------------------------------------------------ one run

export interface RunResult {
  cfg: string;
  seed: number;
  won: boolean;
  reachedBoss: boolean;
  endedAt: SystemKind | null;
  endReason: string;
  minutes: number;
  systems: SystemLog[];
  bossHpLeft: number | null;
  bossSeconds: number | null;
  /** Seconds from the Moth's arrival to the end of the fight (won or lost there), or null. */
  mothFight: number | null;
  surges: number;
  surges3: number;
  biggestSurge: number;
  busy: number[];
  longestIdle: number[];
  /** Hot things (and problems) per second of system time, and the crew size to compare with. */
  hotSamples: number[];
  problemSamples: number[];
  crew: number;
  catches: number;
  clutches: number;
  served: number;
  kills: number;
  placesDone: number;
  bites: number;
  buildSeconds: number[];
  placed: number;
  boxesBought: number;
  things: Partial<Record<ThingKind, number>>;
  offered: PartId[];
  bought: PartId[];
  owned: PartId[];
  power: Record<PowerKind, number>;
  damageBy: Record<DamageSource, number>;
  scrapEarned: number;
  /** Excitement moments (events) per run. */
  moments: Record<string, number>;
  /** Work events per run (WORK). */
  work: Record<string, number>;
  /** The run's flavour and starting gear. */
  flavour: string;
  gear: string;
  /** Raider-seconds chasing the ship, those out of every gun's reach, and scrap unspent at the end. */
  raiderChase: number;
  raiderOut: number;
  scrapLeft: number;
  /** Crew-member idle stretches over 6 s (system time), per run. */
  idle6: number;
  ms: number;
}

const MOMENTS = ["bigSurge", "placeDone", "bigHaul", "pirateDown", "whaleSong", "jump", "clutch", "frontNear", "frontWarn", "bite"] as const;
/** The work from outside and the ship's own parts, counted per run (events). */
const WORK = ["drift", "reel", "cargoAboard", "fed", "hungry", "meteor", "patrol", "derelictDone"] as const;

/** Play one whole run with bots and report what happened. */
export function runOne(c: RunConfig, seed: number): RunResult {
  const t0 = performance.now();
  const s = newGame({
    seed, ...c.opts,
    crew: c.levels.map((level, i) => ({ name: `Bot ${i + 1}`, color: i, control: "human" as const, botLevel: level })),
  });
  const team = makeTeam(s, seed, s.crew.map((m) => m.id));
  for (const b of team.brains) b.level = c.levels[b.crew];
  startRun(s);
  const n = s.crew.length, z = () => new Array(n).fill(0);
  const act = z(), busy = z(), idle = z(), longest = z();
  const problemSamples: number[] = [];
  const buildSeconds: number[] = [];
  const moments: Record<string, number> = {};
  for (const k of MOMENTS) moments[k] = 0;
  const work: Record<string, number> = {};
  for (const k of WORK) work[k] = 0;
  let idle6 = 0;
  let bossT0 = -1, bossSeconds: number | null = null, buildT0 = -1;
  const maxTime = 60 * 60;
  while (s.phase !== "won" && s.phase !== "lost" && s.time < maxTime) {
    const before = s.phase;
    step(s, teamInputs(s, team));
    if (s.phase === "system" && s.stop && s.stop.t >= T.arrival) {
      for (const m of s.crew) {
        const i = m.id, on = busyNow(s, m, team.brains[i].task.k);
        act[i] += T.dt;
        if (on) { busy[i] += T.dt; if (idle[i] > 6) idle6++; idle[i] = 0; } else { idle[i] += T.dt; longest[i] = Math.max(longest[i], idle[i]); }
      }
      if (s.tick % 60 === 0) problemSamples.push(s.damage.length);
    } else idle.fill(0);
    if (s.phase === "build" && before !== "build") buildT0 = s.time;
    if (before === "build" && s.phase !== "build" && buildT0 >= 0) { buildSeconds.push(s.time - buildT0); buildT0 = -1; }
    for (const e of s.events) {
      if (e.type in moments) moments[e.type]++;
      if (e.type in work) work[e.type]++;
      if (e.type === "arrive" && s.stop?.system === "boss") bossT0 = s.time;
      if ((e.type === "won" || e.type === "lost") && bossT0 >= 0) bossSeconds = s.time - bossT0;
    }
  }
  const power = {} as Record<PowerKind, number>;
  for (const k of POWER_KINDS) power[k] = s.crew.reduce((a, m) => a + m.stats.power[k], 0);
  const things: Partial<Record<ThingKind, number>> = {};
  for (const t of s.things) things[t.kind] = (things[t.kind] ?? 0) + 1;
  return {
    cfg: c.id, seed, won: s.phase === "won", reachedBoss: bossT0 >= 0,
    endedAt: (s.stop?.system ?? null), endReason: s.log.endReason || "timeout", minutes: s.log.time / 60,
    systems: s.log.systems, bossHpLeft: s.moth ? s.moth.hp / s.moth.maxHp : null, bossSeconds,
    mothFight: s.moth?.here ? s.moth.foughtFor ?? null : null,
    surges: s.log.surges, surges3: s.log.surges3, biggestSurge: s.log.biggestSurge,
    busy: busy.map((b, i) => b / Math.max(1, act[i])), longestIdle: longest,
    hotSamples: s.log.hotSamples, problemSamples, crew: n,
    catches: s.log.catches, clutches: s.log.clutches, served: s.log.passengersServed, kills: s.log.kills, placesDone: s.log.placesDone,
    bites: s.log.bites, buildSeconds, placed: s.log.placed, boxesBought: s.log.boxesBought, things,
    offered: s.log.offered, bought: s.log.bought, owned: s.parts.filter((p): p is PartId => p !== null),
    power, damageBy: s.log.damageBy, scrapEarned: s.log.scrapEarned, moments, work, idle6,
    raiderChase: s.log.raiderChase ?? 0, raiderOut: s.log.raiderOut ?? 0, scrapLeft: s.ship.scrap,
    flavour: s.run.flavour.kind, gear: s.run.flavour.gear, ms: performance.now() - t0,
  };
}

/**
 * Busy right now: working a job (catching at a hatch, fixing, cranking, ...), carrying something
 * (shells, a patch, a snack, a box in a build break), at a station that has work now (the helm
 * always counts: someone is flying), or walking toward a job. Walking to a waiting spot, or
 * standing at a station with nothing to do, is idle. (No cargo hauling any more: crates ride the
 * rail to the Core by themselves.)
 */
function busyNow(s: GameState, m: Crew, task: string) {
  const st = m.stationThing !== null ? s.things.find((t) => t.id === m.stationThing) : null;
  return m.working || m.carrying !== null || m.carryBox !== null || m.carryCargo !== null || m.station === "helm" || (st?.hot ?? false) || (m.walking && task !== "idle");
}

// ------------------------------------------------------------------ stats helpers

const pct = (x: number) => (Number.isFinite(x) ? `${Math.round(x * 100)}%` : "–");
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
function quantile(xs: number[], q: number) {
  if (!xs.length) return NaN;
  const a = [...xs].sort((p, r) => p - r);
  return a[Math.min(a.length - 1, Math.floor(q * a.length))];
}
const f1 = (x: number) => (Number.isFinite(x) ? x.toFixed(1) : "–");
const f0 = (x: number) => (Number.isFinite(x) ? Math.round(x).toString() : "–");
const rate = (xs: boolean[]) => (xs.length ? xs.filter(Boolean).length / xs.length : NaN);

// ------------------------------------------------------------------ the report

/** Written by hand after reading the numbers (kept here so reruns keep it). */
const NOTES = `
- **Making sense of it (Ethan, 20 Dec): the Hearth flies the ship.** Power landing in the Core warms
  it (\`ship.heat\`), time cools it, and the ship's speed follows: 0.68x stone cold, full speed from
  0.8 up. The gain is per crew factor, so a pair and a crew of eight keep it about as warm. Each
  stretch starts at 0.7 or better.
- **Jobs (missions.ts).** Every fork lane offers one that suits what it holds, and the stretch is
  given what it needs with at least one to spare. A hunt sends raiders to you until there have
  been enough; salvage drifts are thicker; a mining job's rocks sit nearer the lane and break in
  half the hits. The goal picker leans toward the job and stays up to 32 s past a full gauge for
  it. Nothing about a job is ever needed to jump.
- **Rewards are earned.** The job's reward is the only free thing at a break. Everything else has a
  price, duplicates are rarely offered, each room makes the next one dearer, and a repair past
  full hull thickens the hull, so there's always something to spend on.
- **Gun reach (reach.ts).** A gun swings up to 125 degrees either side of straight out, less where
  its shots would cross more than 220 px of the ship's own hull (never under 107). Raiders and the
  Moth only hold where a gun aboard can reach. "Raiders out of every gun's reach" counts every
  second of a chase, including flying in from off the screen, which is nearly all of it: once
  settled they were out of reach for about 1% of the time.
- **Catching up.** Trouble starts gentler and ends harder than before (T.danger, 0.7 to 1.7), a
  battered crew gets more mended at a break, and hits land at half once the hull is under 45%
  (T.mercy). That helps weaker crews most; T.dangerCrew is what balances the crew sizes.
- **Who it's tuned for.** Weaker (Easy) crews win about two thirds to four fifths of runs, since
  first-time players are nearer those than the Normal bots, who never forget a job. That leaves
  Normal well above its 55-75% target on purpose, until real playtests say otherwise. Fixing things
  mends the hull a little (T.fixMend), which lifts weaker crews most; the late stretches and the
  Moth hit harder to make up for it, so most losses now come in stretches 6 and 7.
- **Job sizes are set against bots**, who catch far more than people will (a crew of eight reels in
  about 200 pieces a stretch). "salvage" and "catch" are the first to check with real players:
  T.missionNeed.
- **Eight stretches (Ethan, 18 Dec: more short ones, not fewer long ones).** Calm, two forks, a port,
  a fork, a quiet stretch, a fork, the second port, a fork, then the Moth's. Trouble rises with
  the stretch (T.danger), by crew size too (T.dangerCrew); the quiet one and the ports are the
  breathers. The lanes ahead never repeat the condition or set-piece you're in, and pirate lanes
  pay 2 more scrap, nebulas 1.
- **The longer run's economy.** Catches pay at most 2 scrap a stretch, the Scrap Magnet stops at 3 a
  stretch, and rooms are for sale after stretches 3, 5 and 6 (the rest are earned), so the ship
  grows over the run instead of filling up by the second port. Each room adds 2 max hull; each
  break mends 4 (or half of what's missing) and sells a repair (10 for 4 scrap; a port sells two, 20 for 6).
- **Stops.** Long stalls were the ship caught in a pocket between two bodies, a round body in a
  notch of a grown hull, a lane corner, or two crew head-on in a doorway: each now works itself
  free. Waiting at the beacon with the gauge short is a slow holding circle. "Alongside a place" is
  measured from the hull (it grows), mining from gun range and the derelict count as work.
- **Critic v4: the ship never stops (§1).** Solid bodies deflect the ship round them, up the route
  and back toward the lane's middle; a bot pilot stalled for 3 s flies a short detour and leaves
  that goal for a while. The new "Ship stopped" column is the share of system time under 40 px/s,
  not at a place and nobody working a hatch (waiting at the beacon counts). Two crew walking
  head-on inside could block each other for good (once for 50 s at the open lever): fixed.
- **The Moth (§2).** Gust 3, lunge 4, a failed grab 4 hull (they were 8 and 9), about every 2.5 to
  4.5 s plus a 2 s tell that shows where the blow will land; each leaves a mark and a fire or
  breach there. Hazards and raiders' shots take 1.5 hull and can end a run, so losses no longer
  all fall in her system.
- **Work for every hand (§3).** A drift now comes sooner, and from that side, when a hatch has
  nothing in front of it; two people on one hatch's line haul it in 1.6x faster; the grapple
  reaches 1400 px. Bots put fires, breaches and shorts ahead of catching.
- **Ship growth (§4).** Guns and hatches in a room's way move to the nearest free wall spot, rooms
  go amidships to aft, engines stop at two.
- **Waves (22 Dec).** Little moths come in waves (sim/waves.ts): one in stretch 1, up to three later,
  each bigger. Rocks come less often and hit softer to make room for them. A gun put on a gun joins
  it (three levels); twists after stretches 2, 4 and 6 make the rest of the run harder for a reward.
- The bullets below are from earlier passes; where a number differs, the tables above are right.
- **The trouble budget (critic v3 §1).** \`director.trouble\` is the crew's hull hits per minute
  lately (a 30 s running average) and \`director.troubleCap\` their share (0.4 + 1 per crew
  member). Past 80% of it raiders hold fire (keeping their standoff), meteors, patrols
  and the Moth's larvae wait, mines sleep, hazard fields come thinner, and the Moth's blows land
  at 60%. At most one raider per two crew chases at once; they hold off 320 px from the hull's
  edge, spread evenly round the ship, and never overlap the hull or each other; a patrol gives
  up after 40 s. Meteors are slower (130-180 px/s) and announced as they spawn, well off the
  lane. Hits per crew member per minute now sit at about 0.7-1.6 in every condition (was
  0.3-2.7), and pirate and meteor systems lose about the same hull as the rest (see the
  table). System 1 is calm: no field reaches the ship and nothing fires in its first minute
  (gentle fields only after that, thinner); a few systems still take one hit there (an ore rock
  bumped into, or a slow piece).
- **Cargo carries itself (§3).** Caught ore, salvage and loot glide from the hatch to the Core
  by themselves (\`Cargo.ride\`, \`fromX..toY\`), dropping in for
  Delivery power and fuel. Nothing lies on the floor and nobody hauls. Busy is now measured
  without hauling: catching at hatches, guns, the helm, repairs, shells and snacks. Big crews got
  a little more outside work to stay at 80%+: a fourth hatch from 5 crew, a fourth gun at 8,
  more frequent drifts with more hatches and hands, and more pieces in clouds. Busy is 93% at 2,
  84-88% at 4-6 and 80-83% at 8.
- **Outside stays outside (§2).** Every moving place (whales, pods, traders, comets) eases its
  path out round giant rocks, the derelict, planets, ore rocks, the pirates' nest and earlier
  whales, and if squeezed between the ship and something solid it slides round the ship to the
  nearest clear spot. clearOfHull now really clears a long hull's corners (it could land a body
  back over the hull before). Pods reach 100 px, pieces 28 px; graveyard wrecks sit outside the
  ship's reach and drift aside with their parallax. A scratch check over 60 min of play at 4 and
  8 crew found no overlaps left except whales for a handful of frames.
- **The ship grows a room at a time (22 Dec).** She starts as one plain room; every break offers two
  loose rooms (three at a port) and one is kept. Rooms are 3x3 with one door, on a fixed grid: two
  places a side, more on the outer wall of rooms already there, engines at the stern.
- **Gauge tension (§7).** The gauge holds at most 1.5x its target; full for 14 s and the goal is
  the beacon. It fills about 75% of the way along the route, and the jump follows about 15 s
  later. Targets are x1.9 (systems run about 1.4-1.7 min). The Moth's Lance does at most the
  room built up (8% of her HP to start, then 1/73 of it a second), and power banked before she
  arrives hits her for 12% at most: that is what sets how long her fight lasts.
- **Hot things + problems <= crew** is often over: "hot" counts every station that has work right
  now, and there is nearly always work now. Problems alone stay within crew size.
`;

/** The share of system time the ship sat stopped (SystemLog.stopped), over all those systems. */
const stoppedShare = (ss: SystemLog[]) => ss.reduce((a, x) => a + (x.stopped ?? 0), 0) / Math.max(1, ss.reduce((a, x) => a + x.seconds, 0));

export function report(results: RunResult[], runs: number, seconds: number): string {
  const by = new Map<string, RunResult[]>();
  for (const r of results) { if (!by.has(r.cfg)) by.set(r.cfg, []); by.get(r.cfg)!.push(r); }
  const L: string[] = [];
  const date = new Date().toISOString().slice(0, 10);
  L.push(`# Simulation report (rules v2)`, ``,
    `Generated ${date} by \`npm run sim\` (mockups/src/game/headless.ts): ${results.length} whole Sector 1 runs, ${runs} per crew config, seeds 1..${runs}, in ${seconds.toFixed(0)} s.`,
    `Rules v2 (docs/redesign.md): each star system is a journey up a winding route to a jump beacon, with places beside it, hazards across it and the Devourer coming up behind; a small, generated ship you build up (and bolt modules onto) in build breaks. Sector 1 = eight stretches of about two minutes: system 1 (calm), 2 and 3 (forks), a port, 4, a quiet 5th, 6, the second port, 7, then 8, the Moth's (sim/map.ts).`,
    `Every crew member is a bot standing in for a player. Skill profiles are in src/game/bots.ts, every rule number in src/game/sim/tuning.ts. Run length is game time, build breaks and the fork included (bots build quickly; people will take longer).`, ``);

  // Headline.
  L.push(`## Headline by crew`, ``,
    `| Crew | Runs | Reach boss | Win | Win if reached | Run, median min | System, median s | Boss system, median s | Devourer caught you / run | Places done / system | Ship stopped | Busy | Longest idle, median | Crew-runs with an idle > 6 s | Idle > 6 s / crew member / run | Hot ≤ crew | Problems ≤ crew |`,
    `|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|`);
  for (const [id, rs] of by) {
    const reach = rs.filter((r) => r.reachedBoss);
    const sysS = rs.flatMap((r) => r.systems.filter((x) => x.system !== "boss").map((x) => x.seconds));
    const bossS = rs.filter((r) => r.bossSeconds !== null).map((r) => r.bossSeconds!);
    const busy = rs.flatMap((r) => r.busy), idle = rs.flatMap((r) => r.longestIdle);
    const hot = rs.flatMap((r) => r.hotSamples.map((h) => h <= r.crew));
    const probs = rs.flatMap((r) => r.problemSamples.map((h) => h <= r.crew));
    const sysDone = rs.flatMap((r) => r.systems.map((x) => Object.values(x.done).reduce((a, b) => a + (b ?? 0), 0)));
    L.push(`| ${id} | ${rs.length} | ${pct(rate(rs.map((r) => r.reachedBoss)))} | ${pct(rate(rs.map((r) => r.won)))} | ${reach.length ? pct(rate(reach.map((r) => r.won))) : "–"} | ${f1(quantile(rs.map((r) => r.minutes), 0.5))} | ${f0(quantile(sysS, 0.5))} | ${f0(quantile(bossS, 0.5))} | ${f1(mean(rs.map((r) => r.bites)))} | ${f1(mean(sysDone))} | ${pct(stoppedShare(rs.flatMap((r) => r.systems)))} | ${pct(mean(busy))} | ${f1(quantile(idle, 0.5))} s | ${pct(rate(idle.map((x) => x > 6)))} | ${f1(mean(rs.map((r) => r.idle6 / r.crew)))} | ${pct(rate(hot))} | ${pct(rate(probs))} |`);
  }
  L.push(``);

  // Systems.
  L.push(`## Systems: time, places, the Devourer`, ``,
    `Per system played (all crews except toddlers). Flying = moving between places; exploring = at a place (inside its zone); still = sitting still elsewhere; stopped = under 40 px/s, not at a place and nobody working the hatch (pinned or waiting about, at the beacon too: target under 3%). Caught = the Devourer's front reached the ship (a bite, then a jump anyway; in the boss system it keeps biting every few seconds until her hull or yours is gone).`, ``,
    `| System | Played | Seconds, median | Flying | Exploring | Still | Stopped | Places there | Places done | Gauge filled | Filled at, median s | Route done when full, median | Full → jump, median s | Caught | Hull lost | Scrap |`,
    `|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|`);
  const adults = results.filter((r) => !r.cfg.includes("toddler"));
  const sysAll = adults.flatMap((r) => r.systems);
  const sysKey = (x: SystemLog) => (x.system === "boss" ? `${x.index}: the Moth's` : `${x.index}: ${x.quiet ? "quiet " : ""}${x.system}`);
  const keys = [...new Set(sysAll.map(sysKey))].sort();
  for (const k of keys) {
    const ss = sysAll.filter((x) => sysKey(x) === k);
    const tot = (x: SystemLog) => Math.max(1, x.flying + x.exploring + x.still);
    const done = ss.map((x) => Object.values(x.done).reduce((a, b) => a + (b ?? 0), 0));
    L.push(`| ${k} | ${ss.length} | ${f0(quantile(ss.map((x) => x.seconds), 0.5))} | ${pct(mean(ss.map((x) => x.flying / tot(x))))} | ${pct(mean(ss.map((x) => x.exploring / tot(x))))} | ${pct(mean(ss.map((x) => x.still / tot(x))))} | ${pct(stoppedShare(ss))} | ${f1(mean(ss.map((x) => x.places)))} | ${f1(mean(done))} | ${pct(rate(ss.map((x) => x.gaugeFull)))} | ${f0(quantile(ss.filter((x) => x.fullAt >= 0).map((x) => x.fullAt), 0.5))} | ${pct(quantile(ss.filter((x) => (x.fullProgress ?? -1) >= 0).map((x) => x.fullProgress!), 0.5))} | ${f0(quantile(ss.filter((x) => (x.fullWait ?? -1) >= 0).map((x) => x.fullWait!), 0.5))} | ${pct(rate(ss.map((x) => x.bitten)))} | ${f1(mean(ss.map((x) => x.hullLost)))} | ${f1(mean(ss.map((x) => x.scrap)))} |`);
  }
  L.push(``);

  // The run's shape: how long it is, how the ship grows, where it hurts.
  L.push(`## The run's shape`, ``,
    `Run length in game minutes, a won run only: time in star systems, in build breaks (bots take about 15 s; people more like 45 s) and at the forks. "With people's breaks" counts every break as 45 s.`, ``,
    `| Crew | Won runs | Won run, median min (10%–90%) | In systems | In breaks | With people's breaks |`, `|---|---|---|---|---|---|`);
  for (const [id, rs] of by) {
    const w = rs.filter((r) => r.won);
    const sysM = (r: RunResult) => r.systems.reduce((a, x) => a + x.seconds, 0) / 60, brk = (r: RunResult) => r.buildSeconds.reduce((a, b) => a + b, 0) / 60;
    const m = w.map((r) => r.minutes);
    L.push(`| ${id} | ${w.length} | ${f1(quantile(m, 0.5))} (${f1(quantile(m, 0.1))}–${f1(quantile(m, 0.9))}) | ${f1(quantile(w.map(sysM), 0.5))} | ${f1(quantile(w.map(brk), 0.5))} | ${f1(quantile(w.map((r) => r.minutes - brk(r) + r.buildSeconds.length * 0.75), 0.5))} |`);
  }
  L.push(``, `By stretch (all crews except toddlers): how the ship stands on arrival, and what the stretch costs. Runs lost there = of the runs that reached it.`, ``,
    `| Stretch | Played | Seconds, median | Hull on arrival | Max hull | Rooms and engines | Hull lost | Scrap in hand | Scrap won | Caught | Runs lost there |`, `|---|---|---|---|---|---|---|---|---|---|---|`);
  for (const i of [...new Set(sysAll.map((x) => x.index))].sort((a, b) => a - b)) {
    const ss = sysAll.filter((x) => x.index === i);
    const lost = adults.filter((r) => !r.won && r.systems[r.systems.length - 1]?.index === i).length;
    L.push(`| ${i}${ss[0].quiet ? " (quiet)" : ss[0].system === "boss" ? " (the Moth)" : ""} | ${ss.length} | ${f0(quantile(ss.map((x) => x.seconds), 0.5))} | ${pct(mean(ss.map((x) => (x.hullIn ?? 0) / Math.max(1, x.maxHull ?? 1))))} | ${f1(mean(ss.map((x) => x.maxHull ?? 0)))} | ${f1(mean(ss.map((x) => x.modules ?? 0)))} | ${f1(mean(ss.map((x) => x.hullLost)))} | ${f1(mean(ss.map((x) => x.scrapIn ?? 0)))} | ${f1(mean(ss.map((x) => x.scrap)))} | ${pct(rate(ss.map((x) => x.bitten)))} | ${pct(lost / ss.length)} |`);
  }
  {
    let pairs = 0, same = 0;
    for (const r of results) for (let i = 1; i < r.systems.length; i++) { pairs++; if (r.systems[i].condition === r.systems[i - 1].condition || r.systems[i].setpiece === r.systems[i - 1].setpiece) same++; }
    L.push(``, `The same condition or set-piece twice running: ${same} of ${pairs} pairs of stretches.`, ``);
  }

  // Missions.
  const withM = (ss: SystemLog[]) => ss.filter((x) => x.mission && (x.clean !== undefined) && x.system !== "boss");
  const doneM = (ss: SystemLog[]) => ss.filter((x) => x.mission!.state === "done");
  L.push(`## Missions ("jobs")`, ``,
    `Every lane after stretch 1 (not the ports or the Moth's) offers one; its reward is the only free thing at the next break. Done / taken on, by crew (a stretch the run ended in counts as not done).`, ``,
    `| Crew | Taken on | Done | ${MISSION_KINDS.join(" | ")} | Hearth's heat, mean | Raiders out of every gun's reach | Scrap left at the end |`, `|---|---|---|${MISSION_KINDS.map(() => "---").join("|")}|---|---|---|`);
  for (const [id, rs] of by) {
    const ss = withM(rs.flatMap((r) => r.systems)), all = rs.flatMap((r) => r.systems);
    L.push(`| ${id} | ${ss.length} | ${pct(doneM(ss).length / Math.max(1, ss.length))} | ${MISSION_KINDS.map((k) => { const m = ss.filter((x) => x.mission!.kind === k); return m.length ? `${pct(doneM(m).length / m.length)} of ${m.length}` : "–"; }).join(" | ")} | ${(all.reduce((a, x) => a + (x.heatSum ?? 0), 0) / Math.max(1, all.reduce((a, x) => a + x.seconds, 0))).toFixed(2)} | ${pct(rs.reduce((a, r) => a + r.raiderOut, 0) / Math.max(1, rs.reduce((a, r) => a + r.raiderChase, 0)))} | ${f1(mean(rs.map((r) => r.scrapLeft)))} |`);
  }
  {
    const ss = withM(sysAll);
    L.push(``, `By kind and by reward (all crews except toddlers). "Got to" = how far along the ones that fell short were; the clock is seconds for an outrun.`, ``,
      `| Mission | Taken on | Done | Got to, when short | Seconds, median | Hull lost |`, `|---|---|---|---|---|---|`);
    for (const k of MISSION_KINDS) {
      const m = ss.filter((x) => x.mission!.kind === k), short = m.filter((x) => x.mission!.state !== "done");
      L.push(`| ${k} | ${m.length} | ${pct(doneM(m).length / Math.max(1, m.length))} | ${k === "outrun" ? "–" : pct(mean(short.map((x) => x.mission!.have / x.mission!.need)))} | ${f0(quantile(m.map((x) => x.seconds), 0.5))} | ${f1(mean(m.map((x) => x.hullLost)))} |`);
    }
    L.push(``, `| Reward | Taken on | Earned |`, `|---|---|---|`);
    for (const k of MISSION_REWARDS) { const m = ss.filter((x) => x.mission!.reward === k); L.push(`| ${k} | ${m.length} | ${pct(doneM(m).length / Math.max(1, m.length))} |`); }
    L.push(``);
  }

  // Places by kind: how often each is finished when it's there.
  const kinds = PLACE_KINDS.filter((k) => k !== "planet") as PlaceKind[];
  // Run variety.
  L.push(`## Run variety: flavours, conditions, set-pieces`, ``,
    `Each run deals a flavour (its biome order, common and rare places, the conditions it draws from, its set-pieces and its starting gear: sim/variety.ts); each system gets a condition and a set-piece, and its route a shape. All crews except toddlers.`, ``,
    `| Flavour | Runs | Win | Starting gear seen |`, `|---|---|---|---|`);
  for (const k of [...new Set(adults.map((r) => r.flavour))].sort()) {
    const rs = adults.filter((r) => r.flavour === k);
    L.push(`| ${k} | ${rs.length} | ${pct(rate(rs.map((r) => r.won)))} | ${[...new Set(rs.map((r) => r.gear))].sort().join(", ")} |`);
  }
  L.push(``, `| Condition (systems 1–7) | Played | Seconds, median | Caught | Hull lost | Cargo fed to the Core |`, `|---|---|---|---|---|---|`);
  const sys12 = sysAll.filter((x) => x.system !== "boss");
  for (const k of [...new Set(sys12.map((x) => x.condition))].sort()) {
    const ss = sys12.filter((x) => x.condition === k);
    L.push(`| ${k} | ${ss.length} | ${f0(quantile(ss.map((x) => x.seconds), 0.5))} | ${pct(rate(ss.map((x) => x.bitten)))} | ${f1(mean(ss.map((x) => x.hullLost)))} | ${f1(mean(ss.map((x) => x.fed)))} |`);
  }
  // The trouble budget: hits per crew member per minute, by condition and crew size (Normal).
  const hpm = (x: SystemLog) => (x.hits ?? 0) / Math.max(1, x.crew ?? 1) / Math.max(0.25, x.seconds / 60);
  const conds = [...new Set(sys12.filter((x) => x.index >= 2).map((x) => x.condition))].sort();
  L.push(``, `The trouble budget: hull hits per crew member per minute (mean over systems), Normal crews; and hull lost per system, all crews (excl. toddlers). Conditions are system 2 on; system 1 (calm, any condition) and the Moth's system have their own rows.`, ``,
    `| Condition | 2 | 4 | 6 | 8 | Hull lost / system |`, `|---|---|---|---|---|---|`);
  const normal = (n: number) => results.filter((r) => r.cfg === `${n}-normal`).flatMap((r) => r.systems);
  for (const k of ["system 1", ...conds, "the Moth's"]) {
    const pick_ = (x: SystemLog) => (k === "the Moth's" ? x.system === "boss" : k === "system 1" ? x.system !== "boss" && x.index === 1
      : x.system !== "boss" && x.index >= 2 && x.condition === k);
    L.push(`| ${k} | ${[2, 4, 6, 8].map((n) => f1(mean(normal(n).filter(pick_).map(hpm)))).join(" | ")} | ${f1(mean(sysAll.filter(pick_).map((x) => x.hullLost)))} |`);
  }
  {
    const s1 = sysAll.filter((x) => x.index === 1 && x.system !== "boss");
    L.push(``, `System 1 (calm): hull lost ${f1(mean(s1.map((x) => x.hullLost)))} per system on average; ${pct(rate(s1.map((x) => x.hullLost > 0)))} of them lose any; ${pct(rate(s1.map((x) => (x.early ?? 0) > 0)))} take a hit in their first minute.`);
  }
  L.push(``, `| Set-piece | Played | Done (derelict emptied, leviathan's song sung, canyon/island flown) | Seconds, median | Caught |`, `|---|---|---|---|---|`);
  for (const k of [...new Set(sysAll.map((x) => x.setpiece))].sort()) {
    const ss = sysAll.filter((x) => x.setpiece === k);
    L.push(`| ${k} | ${ss.length} | ${k === "moth" || k === "none" ? "–" : pct(rate(ss.map((x) => x.setpieceDone)))} | ${f0(quantile(ss.map((x) => x.seconds), 0.5))} | ${pct(rate(ss.map((x) => x.bitten)))} |`);
  }
  L.push(``, `Work from outside and the ship's own parts, per run: drifts of loose pieces across the route, pieces reeled in on a hatch's grapple, cargo crates aboard and fed to the Core, passengers hungry again, meteors, raider patrols, derelicts emptied.`, ``,
    `| Crew | ${WORK.join(" | ")} |`, `|---|${WORK.map(() => "---").join("|")}|`);
  for (const [id, rs] of by) L.push(`| ${id} | ${WORK.map((k) => f1(mean(rs.map((r) => r.work[k] ?? 0)))).join(" | ")} |`);
  L.push(``);

  L.push(`## Places finished, by kind (share of those there; all crews except toddlers)`, ``,
    `Done / present over every system played. The row "there" is how many of each a system holds on average.`, ``,
    `| Crew | ${kinds.join(" | ")} | all |`, `|---|${kinds.map(() => "---").join("|")}|---|`);
  const doneRate = (ss: SystemLog[], k?: PlaceKind) => {
    const sum = (o: Partial<Record<PlaceKind, number>>) => (k ? o[k] ?? 0 : Object.values(o).reduce((a, b) => a + (b ?? 0), 0));
    const there = ss.reduce((a, x) => a + sum(x.present ?? {}), 0);
    return there ? ss.reduce((a, x) => a + sum(x.done), 0) / there : NaN;
  };
  for (const [id, rs] of by) {
    if (id.includes("toddler")) continue;
    const ss = rs.flatMap((r) => r.systems);
    L.push(`| ${id} | ${kinds.map((k) => pct(doneRate(ss, k))).join(" | ")} | ${pct(doneRate(ss))} |`);
  }
  L.push(`| there | ${kinds.map((k) => f1(mean(sysAll.map((x) => x.present?.[k] ?? 0)))).join(" | ")} | ${f1(mean(sysAll.map((x) => x.places)))} |`, ``);

  // Where runs are lost.
  const losses = results.filter((r) => !r.won);
  const STAGES = [1, 2, 3, 4, 5, 6, 7];
  L.push(`## Where runs are lost`, ``, `| Crew | Losses | ${STAGES.map((i) => `Stretch ${i}`).join(" | ")} | The Moth: hull | The Moth: Devourer | Other |`, `|---|---|${STAGES.map(() => "---").join("|")}|---|---|---|`);
  const lossRow = (name: string, ls: RunResult[]) => {
    const at = (r: RunResult) => r.systems[r.systems.length - 1];
    const ks = STAGES.map((i) => ls.filter((r) => at(r)?.index === i && at(r)?.system !== "boss").length);
    const bh = ls.filter((r) => r.endedAt === "boss" && r.endReason === "hull").length;
    const bd = ls.filter((r) => r.endedAt === "boss" && r.endReason === "devourer").length;
    const d = Math.max(1, ls.length);
    L.push(`| ${name} | ${ls.length} | ${ks.map((k) => pct(k / d)).join(" | ")} | ${pct(bh / d)} | ${pct(bd / d)} | ${pct((ls.length - ks.reduce((a, b) => a + b, 0) - bh - bd) / d)} |`);
  };
  lossRow("all", losses);
  for (const [id, rs] of by) lossRow(id, rs.filter((r) => !r.won));
  const bosses = results.filter((r) => r.reachedBoss);
  const fights = (rs: RunResult[]) => rs.filter((r) => r.mothFight !== null).map((r) => r.mothFight!);
  L.push(``, `The Moth's fight (her arrival to the end), seconds: ${[...by.keys()].filter((k) => !k.includes("toddler")).map((k) => { const f = fights(by.get(k)!); return `${k} ${f0(quantile(f, 0.5))} (${f0(quantile(f, 0.1))}–${f0(quantile(f, 0.9))})`; }).join("; ")}.`);
  L.push(``, `Boss: reached in ${bosses.length} runs, beaten in ${bosses.filter((r) => r.won).length}; on a loss she had ${pct(mean(bosses.filter((r) => !r.won).map((r) => r.bossHpLeft ?? 1)))} HP left on average.`, ``);

  // Building.
  const thingKinds: ThingKind[] = ["gun", "hatch", "crank", "ammo", "snacks", "patches", "socket", "lamp", "bunk", "arm", "part"];
  L.push(`## Build breaks and the ship at the end`, ``,
    `Build break length (bots ready up quickly), things placed and boxes bought per run, and how many of each thing the ship had at the end.`, ``,
    `| Crew | Break, median s | Placed / run | Bought / run | ${thingKinds.join(" | ")} |`, `|---|---|---|---|${thingKinds.map(() => "---").join("|")}|`);
  for (const [id, rs] of by) {
    L.push(`| ${id} | ${f1(quantile(rs.flatMap((r) => r.buildSeconds), 0.5))} | ${f1(mean(rs.map((r) => r.placed)))} | ${f1(mean(rs.map((r) => r.boxesBought)))} | ${thingKinds.map((k) => f1(mean(rs.map((r) => r.things[k] ?? 0)))).join(" | ")} |`);
  }
  L.push(``);

  // Moments.
  L.push(`## Exciting moments per run`, ``, `| Crew | ${MOMENTS.join(" | ")} | catches | passengers | kills |`, `|---|${MOMENTS.map(() => "---").join("|")}|---|---|---|`);
  for (const [id, rs] of by) L.push(`| ${id} | ${MOMENTS.map((k) => f1(mean(rs.map((r) => r.moments[k] ?? 0)))).join(" | ")} | ${f1(mean(rs.map((r) => r.catches)))} | ${f1(mean(rs.map((r) => r.served)))} | ${f1(mean(rs.map((r) => r.kills)))} |`);
  L.push(``);

  // Busy per slot.
  L.push(`## Busy time per crew member (system time)`, ``, `Share of system time spent busy (working a job, carrying, at the helm, at a station that needs someone, or walking to a job), and the longest idle stretch (median over crew-runs).`, ``,
    `| Crew | Busy by slot | Longest idle by slot (median s) |`, `|---|---|---|`);
  for (const [id, rs] of by) {
    const n = rs[0].busy.length;
    L.push(`| ${id} | ${Array.from({ length: n }, (_, i) => pct(mean(rs.map((r) => r.busy[i])))).join(" · ")} | ${Array.from({ length: n }, (_, i) => f1(quantile(rs.map((r) => r.longestIdle[i]), 0.5))).join(" · ")} |`);
  }
  L.push(``);

  // Power mix.
  L.push(`## Power made, by kind (share of all base power)`, ``, `| Crew | ${POWER_KINDS.join(" | ")} | surges with 3+ kinds |`, `|---|${POWER_KINDS.map(() => "---").join("|")}|---|`);
  for (const [id, rs] of by) {
    const tot = POWER_KINDS.map((k) => rs.reduce((a, r) => a + r.power[k], 0));
    const sum = tot.reduce((a, b) => a + b, 0) || 1;
    L.push(`| ${id} | ${tot.map((t) => pct(t / sum)).join(" | ")} | ${pct(rs.reduce((a, r) => a + r.surges3, 0) / Math.max(1, rs.reduce((a, r) => a + r.surges, 0)))} |`);
  }
  L.push(``);

  // Damage by cause.
  const causes: DamageSource[] = ["shot", "rock", "gnaw", "moth", "fire", "breach", "bite"];
  L.push(`## Hull lost per run, by cause`, ``, `| Crew | ${causes.join(" | ")} | total |`, `|---|${causes.map(() => "---").join("|")}|---|`);
  for (const [id, rs] of by) {
    const per = causes.map((k) => mean(rs.map((r) => r.damageBy[k])));
    L.push(`| ${id} | ${per.map(f1).join(" | ")} | ${f1(per.reduce((a, b) => a + b, 0))} |`);
  }
  L.push(``);

  // Parts.
  L.push(`## Parts: pick rate`, ``, `Pick rate = taken (free pick or bought) / times offered. Bots value parts by a table, so this says more about the bots than the parts.`, ``,
    `| Part | Rarity | Offered | On the line at the end | Win owning | Win not owning |`, `|---|---|---|---|---|---|`);
  for (const p of PART_IDS) {
    const offered = results.reduce((a, r) => a + r.offered.filter((x) => x === p).length, 0);
    if (!offered) continue;
    const own = results.filter((r) => r.owned.includes(p)), not = results.filter((r) => !r.owned.includes(p));
    L.push(`| ${PARTS[p].name} | ${PARTS[p].rarity} | ${offered} | ${own.length} | ${own.length ? pct(rate(own.map((r) => r.won))) : "–"} | ${pct(rate(not.map((r) => r.won)))} |`);
  }
  L.push(``);

  // Targets.
  const g = (id: string) => by.get(id) ?? [];
  const reach = (id: string) => rate(g(id).map((r) => r.reachedBoss)), win = (id: string) => rate(g(id).map((r) => r.won));
  const busyAll = mean(adults.flatMap((r) => r.busy));
  const allIdle = adults.flatMap((r) => r.longestIdle);
  const hotOk = rate(adults.flatMap((r) => r.hotSamples.map((h) => h <= r.crew)));
  const probOk = rate(adults.flatMap((r) => r.problemSamples.map((h) => h <= r.crew)));
  const r2 = reach("2-normal");
  const hardOk = [2, 4, 6, 8].every((n) => win(`${n}-hard`) >= win(`${n}-normal`) - 0.05);
  const check = (ok: boolean) => (ok ? "✅" : "❌");
  const in_ = (x: number, lo: number, hi: number) => x >= lo && x <= hi;
  const sysS = adults.flatMap((r) => r.systems.filter((x) => x.system !== "boss").map((x) => x.seconds));
  const caught = rate(adults.flatMap((r) => r.systems.filter((x) => x.system !== "boss").map((x) => x.bitten)));
  const SIZES = [2, 4, 6, 8];
  const busyOf = (n: number) => mean(g(`${n}-normal`).flatMap((r) => r.busy));
  const idleOf = (n: number) => quantile(g(`${n}-normal`).flatMap((r) => r.longestIdle), 0.5);
  const busyOk = SIZES.every((n) => busyOf(n) >= 0.895), idleOk = SIZES.every((n) => idleOf(n) <= 6);
  const wonMin = quantile(adults.filter((r) => r.won).map((r) => r.minutes), 0.5);
  const missionOf = (id: string) => { const ss = withM(g(id).flatMap((r) => r.systems)); return doneM(ss).length / Math.max(1, ss.length); };
  const outOf = (id: string) => g(id).reduce((a, r) => a + r.raiderOut, 0) / Math.max(1, g(id).reduce((a, r) => a + r.raiderChase, 0));
  const heatOf = (id: string) => { const ss = g(id).flatMap((r) => r.systems); return ss.reduce((a, x) => a + (x.heatSum ?? 0), 0) / Math.max(1, ss.reduce((a, x) => a + x.seconds, 0)); };
  const fightOf = (id: string) => quantile(fights(g(id)), 0.5);
  const stopOf = (id: string) => stoppedShare(g(id).flatMap((r) => r.systems));
  const worst = (id: string) => { const ls = g(id).filter((r) => !r.won); const n = new Map<number, number>(); for (const r of ls) { const i = r.systems[r.systems.length - 1]?.index ?? 0; n.set(i, (n.get(i) ?? 0) + 1); } return ls.length ? Math.max(...n.values()) / ls.length : 0; };
  const worstAll = (() => { const n = new Map<number, number>(); const ls = adults.filter((r) => !r.won); for (const r of ls) { const i = r.systems[r.systems.length - 1]?.index ?? 0; n.set(i, (n.get(i) ?? 0) + 1); } return Math.max(0, ...n.values()) / Math.max(1, ls.length); })();
  L.push(`## Against this pass's targets`, ``,
    `| Measure | Target | Now | |`, `|---|---|---|---|`,
    `| Busy per crew member, Normal | ≥ 90% at every crew size | ${SIZES.map((n) => `${n}: ${pct(busyOf(n))}`).join("; ")} | ${check(busyOk)} |`,
    `| Longest idle stretch, Normal (median over crew-runs) | ≤ 6 s at every crew size | ${SIZES.map((n) => `${n}: ${f1(idleOf(n))} s`).join("; ")} | ${check(idleOk)} |`,
    `| Problems at once ≤ crew size | 95% of the time | ${pct(probOk)} | ${check(probOk >= 0.95)} |`,
    `| Normal win | 55–75% at 2, 4, 6, 8 | ${SIZES.map((n) => `${n}: ${pct(win(`${n}-normal`))}`).join("; ")} | ${check(SIZES.every((n) => in_(win(`${n}-normal`), 0.545, 0.755)))} |`,
    `| Easy win | 25% or more at 2, 4, 6, 8 | ${SIZES.map((n) => `${n}: ${pct(win(`${n}-easy`))}`).join("; ")} | ${check(SIZES.every((n) => win(`${n}-easy`) >= 0.25))} |`,
    `| Missions done, Normal | 50–80% of stretches, every kind doable | ${SIZES.map((n) => `${n}: ${pct(missionOf(`${n}-normal`))}`).join("; ")} | ${check(SIZES.every((n) => in_(missionOf(`${n}-normal`), 0.495, 0.805)))} |`,
    `| Raiders out of every gun's reach | under 10% of their chase | ${SIZES.map((n) => `${n}: ${pct(outOf(`${n}-normal`))}`).join("; ")} | ${check(SIZES.every((n) => outOf(`${n}-normal`) < 0.1))} |`,
    `| The Hearth's heat, Normal | 0.6–0.9 | ${SIZES.map((n) => `${n}: ${heatOf(`${n}-normal`).toFixed(2)}`).join("; ")} | ${check(SIZES.every((n) => in_(heatOf(`${n}-normal`), 0.6, 0.9)))} |`,
    `| The Moth's fight | 60–90 s | ${SIZES.map((n) => `${n}: ${f0(fightOf(`${n}-normal`))} s`).join("; ")} | ${check(SIZES.every((n) => in_(fightOf(`${n}-normal`), 59.5, 90.5)))} |`,
    `| Scrap left unspent, Normal | mostly used | ${SIZES.map((n) => `${n}: ${f1(mean(g(`${n}-normal`).map((r) => r.scrapLeft)))}`).join("; ")} | |`,
    `| A won run (with bots' build breaks) | 14–20 min | median ${f1(wonMin)} min | ${check(in_(wonMin, 14, 20))} |`,
    `| Ship stopped | under 3% of system time | 2-easy: ${pct(stopOf("2-easy"))}; ${SIZES.map((n) => `${n}: ${pct(stopOf(`${n}-normal`))}`).join("; ")} | ${check(["2-easy", ...SIZES.map((n) => `${n}-normal`)].every((id) => stopOf(id) < 0.03))} |`,
    `| Losses spread | no stretch over 60% of them | worst, all crews: ${pct(worstAll)}; ${SIZES.map((n) => `${n}: ${pct(worst(`${n}-normal`))}`).join("; ")} | ${check(worstAll <= 0.6)} |`,
    `| 2 Normal reach the Moth | – | ${pct(r2)} | |`,
    `| Hard doesn't lose to Normal | Hard win ≥ Normal − 5 pts at 2, 4, 6, 8 | ${SIZES.map((n) => `${n}: ${pct(win(`${n}-hard`))} vs ${pct(win(`${n}-normal`))}`).join("; ")} | ${check(hardOk)} |`,
    `| The Devourer catches you (systems 1–7) | now and then, not every time | ${pct(caught)} of systems | ${check(caught > 0.03 && caught < 0.35)} |`,
    `| System length | about 2 min | median ${f0(quantile(sysS, 0.5))} s | ${check(in_(quantile(sysS, 0.5), 90, 150))} |`,
    `| Hot things + problems ≤ crew size | most of the time | ${pct(hotOk)} | |`,
    `| Busy, all crews (excl. toddlers) | – | ${pct(busyAll)}; ${pct(rate(allIdle.map((x) => x > 6)))} of crew-runs have an idle stretch over 6 s | |`,
    ``);
  L.push(`## What's off, and why`, NOTES.trim(), ``);
  return L.join("\n");
}

// ------------------------------------------------------------------ main / workers

interface Job { cfg: RunConfig; seed: number; set: string }

/** Override tuning numbers for a trial: "a=1,b.c=2" sets T.a and T.b.c; "CF.8=3" sets CREW_FACTOR[8]. */
function applySet(spec: string) {
  for (const kv of spec.split(",").filter(Boolean)) {
    const [k, v] = kv.split("=");
    const path = k.split(".");
    let o: Record<string, unknown> = path[0] === "CF" ? (CREW_FACTOR as unknown as Record<string, unknown>) : (T as unknown as Record<string, unknown>);
    if (path[0] === "CF") path.shift();
    for (let i = 0; i < path.length - 1; i++) o = o[path[i]] as Record<string, unknown>;
    if (!(path[path.length - 1] in o)) throw new Error(`--set: no tuning value ${k}`);
    o[path[path.length - 1]] = Number(v);
  }
}

/**
 * Self-checks, run before every report (and alone with --check):
 * - the bare ship's floor is all connected, and the starter kit (for 1–8 crew) finds tiles;
 * - the same seed and inputs give the same state hash (twice over, and from a cloned state);
 * - the fork's nose settles straight ahead when pulls cancel.
 */
export function selfCheck(): string[] {
  const fails: string[] = [];
  {
    const s = newGame({ seed: 1, crew: [{ name: "A", color: 0, control: "human" }] });
    const seen = reachableTiles(s.blocked, HELM_SEAT.tx, HELM_SEAT.ty);
    for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++)
      if (isFloor(tileKind(tx, ty)) && !s.blocked[idx(tx, ty)] && !seen[idx(tx, ty)]) fails.push(`bare ship: floor tile (${tx},${ty}) cut off`);
    // Every ship shape (seeds), crew size and starting gear: the floor is one piece and the whole
    // starter kit has somewhere to go.
    for (let seed = 1; seed <= 40; seed++) for (let n = 1; n <= 8; n++) {
      const t = newGame({ seed, crew: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, color: i, control: "human" as const })) });
      const reach = reachableTiles(t.blocked, HELM_SEAT.tx, HELM_SEAT.ty);
      for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++)
        if (isFloor(tileKind(tx, ty)) && !t.blocked[idx(tx, ty)] && !reach[idx(tx, ty)]) fails.push(`seed ${seed} (${t.hull.style}), ${n} crew: floor tile (${tx},${ty}) cut off`);
      for (const kind of starterKit(n, GEARS[seed % GEARS.length])) {
        const tile = suggestTile(t, kind);
        const box = newBox(t, kind, "kit");
        t.boxes.push(box);
        if (!tile || !canPlace(t, kind, tile.tx, tile.ty) || !placeBoxAt(t, box, tile.tx, tile.ty, -1)) fails.push(`seed ${seed} (${t.hull.style}), starter kit for ${n} (${GEARS[seed % GEARS.length]}): nowhere for a ${kind}`);
      }
    }
  }
  const play = (seed: number, n: number, secs: number, mid?: (s: GameState) => GameState) => {
    let s = newGame({ seed, crew: Array.from({ length: n }, (_, i) => ({ name: `Bot ${i + 1}`, color: i, control: "human" as const, botLevel: "normal" as BotLevel })) });
    const team = makeTeam(s, seed, s.crew.map((m) => m.id));
    startRun(s);
    for (let k = 0; k < secs * 60 && s.phase !== "won" && s.phase !== "lost"; k++) {
      if (mid && k === secs * 30) s = mid(s);
      step(s, teamInputs(s, team));
    }
    return { h: hash(s), phase: s.phase };
  };
  {
    const s = newGame({ seed: 3, crew: [0, 1, 2].map((i) => ({ name: `P${i}`, color: i, control: "human" as const })) });
    s.fork = { lanes: [-0.5, 0, 0.5].map((angle, node) => ({ node, angle })), nose: 0, noseVel: 0, timeLeft: 10 };
    const inputs = (t: number) => [{ sx: 1, sy: 0, btn: false, shout: false }, { sx: t < 3 ? 0 : -1, sy: 0, btn: false, shout: false }, { sx: 0, sy: 0, btn: false, shout: false }];
    let nose = 0;
    for (let t = 0; t < 9.9; t += T.dt) { updateFork(s, inputs(t), T.dt); nose = s.fork!.nose; }
    if (Math.abs(nose) > 0.05) fails.push(`fork: cancelling pulls left the nose at ${nose.toFixed(2)}, not straight ahead`);
  }
  for (const [seed, n] of [[1, 2], [7, 8]]) {
    const a = play(seed, n, 150), b = play(seed, n, 150), c = play(seed, n, 150, cloneState);
    if (a.h !== b.h || a.h !== c.h) fails.push(`not deterministic: seed ${seed}, ${n} crew: ${a.h} / ${b.h} / ${c.h} (clone)`);
  }
  // Every ship, picked in the lobby (over another), at every crew size: its strengths are on, once,
  // and the whole kit has somewhere to go.
  for (const ship of SHIP_ORDER) for (let n = 1; n <= 8; n++) {
    const t = newGame({ seed: n * 7, crew: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, color: i, control: "human" as const })) });
    chooseShip(t, "winged", 2);
    chooseShip(t, ship, 3);
    const d = shipOf(t), rooms = d.room ? 1 : 0;
    if (t.hull.style !== ship || t.hull.modules.length !== rooms || t.boxes.length !== rooms || t.twists.length !== 2 || t.ship.maxHull !== T.startHull + d.hull + rooms * T.moduleHull) fails.push(`picking the ${ship} with ${n} crew: not as it should be`);
    const reach = reachableTiles(t.blocked, HELM_SEAT.tx, HELM_SEAT.ty);
    for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++)
      if (isFloor(tileKind(tx, ty)) && !t.blocked[idx(tx, ty)] && !reach[idx(tx, ty)]) fails.push(`${ship}, ${n} crew: floor tile (${tx},${ty}) cut off`);
    t.boxes = [];
    for (const kind of [...(d.room ? ["gun" as const] : []), ...(d.kit ? [d.kit] : []), ...starterKit(n, "gunner")]) {
      const tile = suggestTile(t, kind), box = newBox(t, kind, "kit");
      t.boxes.push(box);
      if (!tile || !placeBoxAt(t, box, tile.tx, tile.ty, -1)) fails.push(`${ship}, kit for ${n}: nowhere for a ${kind}`);
    }
  }
  // The rooms' machines (machines.ts): one in the middle of every room, always reachable, and each does
  // its job while it's wound, only then, and runs down.
  for (const kind of MODULE_KINDS) for (let seed = 1; seed <= 6; seed++) {
    const t = newGame({ seed, crew: [0, 1, 2].map((i) => ({ name: `P${i}`, color: i, control: "human" as const })) });
    startRun(t);
    for (const k of [kind, ...MODULE_KINDS]) { const a = suggestAttach(t, k); if (a) attachModule(t, a.id, k, seed, 0); }
    const reach = reachableTiles(t.blocked, HELM_SEAT.tx, HELM_SEAT.ty), ms = t.things.filter((x) => x.kind === "machine"), it = ms[0];
    if (ms.length !== t.hull.modules.length || it.room !== kind) fails.push(`machines, ${kind}, seed ${seed}: ${ms.length} for ${t.hull.modules.length} rooms`);
    for (const m of ms) if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([x, y]) => reach[idx(m.tx + x, m.ty + y)])) fails.push(`machines, ${kind}, seed ${seed}: can't get to the one in the ${m.room}`);
    for (const m of ms) m.load = 0;
    const boost = engineBoost(t), at = suggestTile(t, "gun")!, gun = makeThing(t, "gun", at.tx, at.ty);
    gun.gun!.ammo = 0; t.things.push(gun);
    const d = { id: 9999, kind: "fire", x: it.x, y: it.y, progress: 0, holders: 0, age: 1, thing: -1, chore: false, spreadIn: 99, needsYou: true } as unknown as GameState["damage"][number];
    t.damage = [d];
    const did = () => (kind === "engine" ? engineBoost(t) > boost : kind === "lounge" ? wellFed(t) > 1 : kind === "mast" ? mothPace(t) < 1 : kind === "hold" ? gun.gun!.ammo > 0 : kind === "deck" ? d.progress > 0 : true);
    updateMachines(t, T.dt);
    if (kind !== "gunBay" && kind !== "hatchBay" && did()) fails.push(`machines: the ${kind}'s works without being wound`);
    for (let k = 0; k * T.dt < T.machineWind + 0.1; k++) wind(t, it, 0, T.dt);
    if (it.load < 1) fails.push(`machines: the ${kind}'s doesn't wind up`);
    for (let k = 0; k < 40; k++) updateMachines(t, T.dt);
    if (!did()) fails.push(`machines: the ${kind}'s does nothing`);
    for (let k = 0; k * T.dt < T.machineRun[3] + 0.1; k++) updateMachines(t, T.dt);
    if (it.load !== 0) fails.push(`machines: the ${kind}'s never runs down`);
  }
  // Rooms bring the guns and hatches a crew is still short of (build.ts), then no more.
  for (let n = 1; n <= 8; n++) {
    const t = newGame({ seed: 4, crew: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, color: i, control: "human" as const })) });
    startRun(t);
    t.phase = "build";
    t.boxes = starterKit(n).map((k) => newBox(t, k, "kit"));
    const count = () => t.boxes.filter((b) => b.item === "gun" || b.item === "hatch").length;
    for (let k = 0; k < 5; k++) { const a = suggestAttach(t, "lounge"); if (a) attachModule(t, a.id, "lounge", 1, 0); }
    const full = [2, 2, 3, 4, 5, 6, 7, 8][n - 1];
    if (count() !== full || stillToCome(t, "lounge")) fails.push(`${n} crew: ${count()} guns and hatches after five rooms, not ${full}`);
  }
  // What carries over (saved.ts): runs add up, each thing opens once, winning opens a harder trip.
  {
    const end = (won: boolean, v: typeof FRESH) => {
      const t = newGame({ seed: 5, crew: [{ name: "A", color: 0, control: "human" }], ...optionsFrom(v) });
      t.map.visited = t.map.nodes.filter((x) => x.system !== "port").slice(0, won ? 8 : 3).map((x) => x.id);
      t.phase = won ? "won" : "lost";
      return t;
    };
    let v = readSaved(null), got = 0;
    for (let i = 0; i < 40; i++) {
      const before = v, r = afterRun(v, end(i % 3 === 2, v));
      v = readSaved(JSON.stringify(r.saved));
      got += r.opened.filter((o) => o.kind !== "trip").length;
      const w = wayToNext(before.far, v.far);
      if (JSON.stringify(v) !== JSON.stringify(r.saved)) fails.push("saved: doesn't read back as written");
      if (w && (w.now <= w.was || w.now > w.n || (w.now === w.n) !== r.opened.some((o) => o.kind !== "trip"))) fails.push(`saved: the way to the next thing is off (${JSON.stringify(w)})`);
    }
    if (got !== OPENS.length || shipsOpen(v).length !== SHIP_ORDER.length || v.trip !== TRIPS) fails.push(`saved: opened ${got} of ${OPENS.length}, trip ${v.trip}`);
    for (const bad of ["", "nope", "[]", "7", '{"far":"x","trip":99,"ship":"winged","home":null}']) {
      const b = readSaved(bad);
      if (b.far !== 0 || b.ship !== "barge" || b.trip > TRIPS || b.at !== 1) fails.push(`saved: "${bad}" read as ${JSON.stringify(b)}`);
    }
  }
  return fails;
}

function arg(name: string, def: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : def;
}

if (!isMainThread) {
  const jobs = workerData as Job[];
  if (jobs[0]?.set) applySet(jobs[0].set);
  for (const j of jobs) parentPort!.postMessage(runOne(j.cfg, j.seed));
} else {
  const set = arg("set", "");
  applySet(set);
  const fails = selfCheck();
  process.stdout.write(fails.length ? `SELF-CHECK FAILED:\n${fails.map((x) => `  ${x}\n`).join("")}` : "Self-checks passed (layout and starter kit, deterministic hash, fork settles).\n");
  if (fails.length) process.exit(1);
  if (process.argv.includes("--check")) process.exit(0);
  const runs = Number(arg("runs", "200"));
  const only = arg("only", "");
  const out = arg("out", new URL("../../../docs/sim-report.md", import.meta.url).href);
  const configs = [...CONFIGS, ...(only ? EXTRA : [])].filter((c) => !only || only.split(",").includes(c.id));
  const jobs: Job[] = configs.flatMap((c) => Array.from({ length: runs }, (_, i) => ({ cfg: c, seed: i + 1, set })));
  const threads = Math.max(1, Math.min(Number(arg("threads", String(availableParallelism() - 2))), jobs.length));
  const t0 = performance.now();
  const results: RunResult[] = [];
  let done = 0;
  const buckets: Job[][] = Array.from({ length: threads }, () => []);
  jobs.forEach((j, i) => buckets[i % threads].push(j));
  process.stdout.write(`Running ${jobs.length} runs on ${threads} threads...\n`);
  await Promise.all(buckets.map((b) => new Promise<void>((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: b });
    w.on("message", (r) => {
      results.push(r as RunResult);
      if (++done % 100 === 0) process.stdout.write(`  ${done}/${jobs.length}\n`);
    });
    w.on("error", reject);
    w.on("exit", () => resolve());
  })));
  const secs = (performance.now() - t0) / 1000;
  const order = new Map(configs.map((c, i) => [c.id, i]));
  results.sort((a, b) => (order.get(a.cfg)! - order.get(b.cfg)!) || a.seed - b.seed);
  const md = report(results, runs, secs);
  writeFileSync(new URL(out), md);
  process.stdout.write(md.split("\n").slice(0, 20).join("\n") + `\n\nWrote ${out} in ${secs.toFixed(0)} s.\n`);
}
