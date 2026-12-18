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
import { canPlace, newBox, placeBoxAt, starterKit, suggestTile } from "./sim/build.ts";
import { GRID_H, GRID_W, HELM_SEAT, idx, isFloor, reachableTiles, tileKind } from "./sim/grid.ts";
import { PARTS, PART_IDS } from "./sim/parts.ts";
import type { PartId } from "./sim/parts.ts";
import { newGame } from "./sim/state.ts";
import { GEARS } from "./sim/variety.ts";
import { startRun, updateFork } from "./sim/flow.ts";
import { cloneState, hash, step } from "./sim/step.ts";
import { CREW_FACTOR, T } from "./sim/tuning.ts";
import { PLACE_KINDS, POWER_KINDS } from "./sim/types.ts";
import type { BotLevel, Crew, DamageSource, GameState, PlaceKind, PowerKind, SystemKind, SystemLog, ThingKind } from "./sim/types.ts";

// ------------------------------------------------------------------ configs

export interface RunConfig { id: string; levels: BotLevel[] }

const cfg = (n: number, level: BotLevel): RunConfig => ({ id: `${n}-${level}`, levels: new Array(n).fill(level) });
export const CONFIGS: RunConfig[] = [
  ...[2, 4, 6, 8].flatMap((n) => (["easy", "normal", "hard"] as BotLevel[]).map((l) => cfg(n, l))),
  { id: "2-toddler", levels: ["toddler", "toddler"] },
  { id: "normal+toddler", levels: ["normal", "toddler"] },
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
    seed,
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
    surges: s.log.surges, surges3: s.log.surges3, biggestSurge: s.log.biggestSurge,
    busy: busy.map((b, i) => b / Math.max(1, act[i])), longestIdle: longest,
    hotSamples: s.log.hotSamples, problemSamples, crew: n,
    catches: s.log.catches, clutches: s.log.clutches, served: s.log.passengersServed, kills: s.log.kills, placesDone: s.log.placesDone,
    bites: s.log.bites, buildSeconds, placed: s.log.placed, boxesBought: s.log.boxesBought, things,
    offered: s.log.offered, bought: s.log.bought, owned: s.parts.filter((p): p is PartId => p !== null),
    power, damageBy: s.log.damageBy, scrapEarned: s.log.scrapEarned, moments, work, idle6,
    flavour: s.run.flavour.kind, gear: s.run.flavour.gear, ms: performance.now() - t0,
  };
}

/**
 * Busy right now: working a job, carrying something, at a station (the helm always counts: someone
 * is flying), or walking toward a job. Walking to a waiting spot is idle.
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
- **Idle fixed with real work from outside and the ship's own parts.** Short streams of loose
  pieces drift across the ship's path every few seconds (more often with more hatches and more
  crew); a hatch with nothing in catch reach fires its grapple at a piece further out and reels
  it in while held; ore, salvage and loot come aboard as cargo crates on the floor inside the
  hatch, to carry to the Core and feed in (Delivery power, and fuel for the burn, which is weaker
  when the tank is dry); seated passengers get hungry again. Bigger crews start with a hatch and
  a gun on each side, meet hazard fields a little more often and get bigger drifts. Busy is
  88-94% at every Normal crew size and the median longest idle stretch is 2-6 s (was 85%/7 s at
  2, 70%/15 s at 4, 55%/19 s at 8). Strays (larvae shed by the Devourer for big crews) are rarer
  now that there's real work; they were mostly filler.
- **Each run is its own.** A flavour (frontier, boneyard, wilds, tradelanes, raiderreach,
  squalls) sets the biome order, which places are common or rare, the conditions it draws from,
  its set-pieces and its starting gear. Each system gets a condition (clear, meteors, ion storm,
  derelict graveyard, whale pod, trade convoy, pirate territory), a set-piece (a derelict to
  salvage alongside, a canyon between giant rocks, an island rock splitting the lane, a leviathan
  to sing with) and a route shape (winding, straight, S-bend, zigzag). Win rates by flavour stay
  within about 40-55%: none is a trap.
- **Pirate territory and meteors are the hard conditions** (about 27-35 hull lost per system vs
  11-14 elsewhere). Patrols are gentler and rarer for 2-3 crew and where a nest is already there.
- **The leviathan is rarely sung (15%)**: its song is long and the bots don't often commit to it
  before the gauge is full. The derelict is emptied 57% of the time it's there (bots abandon it
  when raiders arrive or the front gets close). Both are worth a look in play.
- **Hard vs Normal at 4 crew** came out 62% vs 74% here (68% vs 65% in a 200-run run before the
  last drift change): Hard bots are caught by the Moth's-system front more (bite 6.8 vs 4.1).
  Hard is at or above Normal at 2, 6 and 8. Worth watching, not a rules problem as far as I can see.
- **Systems run about 1.5-1.7 min** (median 97 s) with targets ×1.35; the boss system about 2 min.
  The Moth's HP gets an extra ×1.1-1.2 for 6-8 crew (T.bossCrewTrim) so 8 Normal sits at ~58%.
- **Easy big crews (6-8 Easy) often die in system 2** (reach boss ~50%): many slow hands and a lot
  of traffic. Fine for Easy bots; real players of that size will cover each other.
- **Hot things + problems ≤ crew** is often over: "hot" counts every station that has work right
  now, and there is nearly always work now. Problems alone stay within crew size.
`;

export function report(results: RunResult[], runs: number, seconds: number): string {
  const by = new Map<string, RunResult[]>();
  for (const r of results) { if (!by.has(r.cfg)) by.set(r.cfg, []); by.get(r.cfg)!.push(r); }
  const L: string[] = [];
  const date = new Date().toISOString().slice(0, 10);
  L.push(`# Simulation report (rules v2)`, ``,
    `Generated ${date} by \`npm run sim\` (mockups/src/game/headless.ts): ${results.length} whole Sector 1 runs, ${runs} per crew config, seeds 1..${runs}, in ${seconds.toFixed(0)} s.`,
    `Rules v2 (docs/redesign.md): each star system is a journey up a winding route to a jump beacon, with places beside it, hazards across it and the Devourer coming up behind; a small, generated ship you build up (and bolt modules onto) in build breaks. Sector 1 = system 1 (calm), system 2 (a choice), the port, then the Moth's system.`,
    `Every crew member is a bot standing in for a player. Skill profiles are in src/game/bots.ts, every rule number in src/game/sim/tuning.ts. Run length is game time, build breaks and the fork included (bots build quickly; people will take longer).`, ``);

  // Headline.
  L.push(`## Headline by crew`, ``,
    `| Crew | Runs | Reach boss | Win | Win if reached | Run, median min | System, median s | Boss system, median s | Devourer caught you / run | Places done / system | Busy | Longest idle, median | Crew-runs with an idle > 6 s | Idle > 6 s / crew member / run | Hot ≤ crew | Problems ≤ crew |`,
    `|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|`);
  for (const [id, rs] of by) {
    const reach = rs.filter((r) => r.reachedBoss);
    const sysS = rs.flatMap((r) => r.systems.filter((x) => x.system !== "boss").map((x) => x.seconds));
    const bossS = rs.filter((r) => r.bossSeconds !== null).map((r) => r.bossSeconds!);
    const busy = rs.flatMap((r) => r.busy), idle = rs.flatMap((r) => r.longestIdle);
    const hot = rs.flatMap((r) => r.hotSamples.map((h) => h <= r.crew));
    const probs = rs.flatMap((r) => r.problemSamples.map((h) => h <= r.crew));
    const sysDone = rs.flatMap((r) => r.systems.map((x) => Object.values(x.done).reduce((a, b) => a + (b ?? 0), 0)));
    L.push(`| ${id} | ${rs.length} | ${pct(rate(rs.map((r) => r.reachedBoss)))} | ${pct(rate(rs.map((r) => r.won)))} | ${reach.length ? pct(rate(reach.map((r) => r.won))) : "–"} | ${f1(quantile(rs.map((r) => r.minutes), 0.5))} | ${f0(quantile(sysS, 0.5))} | ${f0(quantile(bossS, 0.5))} | ${f1(mean(rs.map((r) => r.bites)))} | ${f1(mean(sysDone))} | ${pct(mean(busy))} | ${f1(quantile(idle, 0.5))} s | ${pct(rate(idle.map((x) => x > 6)))} | ${f1(mean(rs.map((r) => r.idle6 / r.crew)))} | ${pct(rate(hot))} | ${pct(rate(probs))} |`);
  }
  L.push(``);

  // Systems.
  L.push(`## Systems: time, places, the Devourer`, ``,
    `Per system played (all crews except toddlers). Flying = moving between places; exploring = at a place (inside its zone); still = sitting still elsewhere. Caught = the Devourer's front reached the ship (a bite, then a jump anyway; in the boss system it keeps biting every few seconds until her hull or yours is gone).`, ``,
    `| System | Played | Seconds, median | Flying | Exploring | Still | Places there | Places done | Gauge filled | Filled at, median s | Caught | Hull lost | Scrap |`,
    `|---|---|---|---|---|---|---|---|---|---|---|---|---|`);
  const adults = results.filter((r) => !r.cfg.includes("toddler"));
  const sysAll = adults.flatMap((r) => r.systems);
  const sysKey = (x: SystemLog) => (x.system === "boss" ? "3: the Moth's" : `${x.index}: ${x.system}`);
  const keys = [...new Set(sysAll.map(sysKey))].sort();
  for (const k of keys) {
    const ss = sysAll.filter((x) => sysKey(x) === k);
    const tot = (x: SystemLog) => Math.max(1, x.flying + x.exploring + x.still);
    const done = ss.map((x) => Object.values(x.done).reduce((a, b) => a + (b ?? 0), 0));
    L.push(`| ${k} | ${ss.length} | ${f0(quantile(ss.map((x) => x.seconds), 0.5))} | ${pct(mean(ss.map((x) => x.flying / tot(x))))} | ${pct(mean(ss.map((x) => x.exploring / tot(x))))} | ${pct(mean(ss.map((x) => x.still / tot(x))))} | ${f1(mean(ss.map((x) => x.places)))} | ${f1(mean(done))} | ${pct(rate(ss.map((x) => x.gaugeFull)))} | ${f0(quantile(ss.filter((x) => x.fullAt >= 0).map((x) => x.fullAt), 0.5))} | ${pct(rate(ss.map((x) => x.bitten)))} | ${f1(mean(ss.map((x) => x.hullLost)))} | ${f1(mean(ss.map((x) => x.scrap)))} |`);
  }
  L.push(``);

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
  L.push(``, `| Condition (systems 1–2) | Played | Seconds, median | Caught | Hull lost | Cargo fed to the Core |`, `|---|---|---|---|---|---|`);
  const sys12 = sysAll.filter((x) => x.system !== "boss");
  for (const k of [...new Set(sys12.map((x) => x.condition))].sort()) {
    const ss = sys12.filter((x) => x.condition === k);
    L.push(`| ${k} | ${ss.length} | ${f0(quantile(ss.map((x) => x.seconds), 0.5))} | ${pct(rate(ss.map((x) => x.bitten)))} | ${f1(mean(ss.map((x) => x.hullLost)))} | ${f1(mean(ss.map((x) => x.fed)))} |`);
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
  L.push(`## Where runs are lost`, ``, `| Crew | Losses | System 1 | System 2 | Boss system: hull | Boss system: Devourer | Other |`, `|---|---|---|---|---|---|---|`);
  const lossRow = (name: string, ls: RunResult[]) => {
    const at = (r: RunResult) => r.systems[r.systems.length - 1];
    const k1 = ls.filter((r) => at(r)?.index === 1 && at(r)?.system !== "boss").length;
    const k2 = ls.filter((r) => at(r)?.index === 2 && at(r)?.system !== "boss").length;
    const bh = ls.filter((r) => r.endedAt === "boss" && r.endReason === "hull").length;
    const bd = ls.filter((r) => r.endedAt === "boss" && r.endReason === "devourer").length;
    const d = Math.max(1, ls.length);
    L.push(`| ${name} | ${ls.length} | ${pct(k1 / d)} | ${pct(k2 / d)} | ${pct(bh / d)} | ${pct(bd / d)} | ${pct((ls.length - k1 - k2 - bh - bd) / d)} |`);
  };
  lossRow("all", losses);
  for (const [id, rs] of by) lossRow(id, rs.filter((r) => !r.won));
  const bosses = results.filter((r) => r.reachedBoss);
  L.push(``, `Boss: reached in ${bosses.length} runs, beaten in ${bosses.filter((r) => r.won).length}; on a loss she had ${pct(mean(bosses.filter((r) => !r.won).map((r) => r.bossHpLeft ?? 1)))} HP left on average.`, ``);

  // Building.
  const thingKinds: ThingKind[] = ["gun", "hatch", "crank", "ammo", "snacks", "patches", "socket", "lamp", "bunk", "part"];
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
  const r2 = reach("2-normal"), w2 = win("2-normal");
  const hardOk = [2, 4, 6, 8].every((n) => win(`${n}-hard`) >= win(`${n}-normal`) - 0.05);
  const check = (ok: boolean) => (ok ? "✅" : "❌");
  const in_ = (x: number, lo: number, hi: number) => x >= lo && x <= hi;
  const sysS = adults.flatMap((r) => r.systems.filter((x) => x.system !== "boss").map((x) => x.seconds));
  const caught = rate(adults.flatMap((r) => r.systems.filter((x) => x.system !== "boss").map((x) => x.bitten)));
  const SIZES = [2, 4, 6, 8];
  const busyOf = (n: number) => mean(g(`${n}-normal`).flatMap((r) => r.busy));
  const idleOf = (n: number) => quantile(g(`${n}-normal`).flatMap((r) => r.longestIdle), 0.5);
  const busyOk = SIZES.every((n) => busyOf(n) >= 0.8), idleOk = SIZES.every((n) => idleOf(n) <= 6);
  const w8 = win("8-normal");
  L.push(`## Against this pass's targets`, ``,
    `| Measure | Target | Now | |`, `|---|---|---|---|`,
    `| Busy per crew member, Normal | ≥ 80% at every crew size | ${SIZES.map((n) => `${n}: ${pct(busyOf(n))}`).join("; ")} | ${check(busyOk)} |`,
    `| Longest idle stretch, Normal (median over crew-runs) | ≤ 6 s at every crew size | ${SIZES.map((n) => `${n}: ${f1(idleOf(n))} s`).join("; ")} | ${check(idleOk)} |`,
    `| Problems at once ≤ crew size | 95% of the time | ${pct(probOk)} | ${check(probOk >= 0.95)} |`,
    `| 2 Normal reach the boss | 75% or more | ${pct(r2)} | ${check(r2 >= 0.75)} |`,
    `| 2 Normal win | 45–60% | ${pct(w2)} | ${check(in_(w2, 0.45, 0.6))} |`,
    `| 2 Easy win | 20–30% | ${pct(win("2-easy"))} | ${check(in_(win("2-easy"), 0.2, 0.3))} |`,
    `| 8 Normal win | 55–65% | ${pct(w8)} | ${check(in_(w8, 0.55, 0.65))} |`,
    `| Hard doesn't lose to Normal | Hard win ≥ Normal − 5 pts at 2, 4, 6, 8 | ${SIZES.map((n) => `${n}: ${pct(win(`${n}-hard`))} vs ${pct(win(`${n}-normal`))}`).join("; ")} | ${check(hardOk)} |`,
    `| The Devourer catches you (systems 1–2) | now and then, not every time | ${pct(caught)} of systems | ${check(caught > 0.03 && caught < 0.35)} |`,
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
  const configs = CONFIGS.filter((c) => !only || only.split(",").includes(c.id));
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
