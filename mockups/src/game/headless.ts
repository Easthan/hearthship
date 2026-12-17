// The headless runner (design §16): plays many seeded whole runs with bot crews, as fast as it
// can, and writes docs/sim-report.md.
//
//   npm run sim                       # 200 runs per config, all cores
//   npm run sim -- --runs 50          # quicker
//   npm run sim -- --runs 20 --only 2-normal
//   npm run sim -- --check            # only the self-checks (determinism, reachable damage spots)
//   npm run sim -- --set targetScale=1.6,CF.8=3 --out file:///C:/tmp/r.md   # try tuning values
//
// Every crew member is driven by a bot standing in for a player (control "human", so the crew
// factor on targets counts them as people). Runs are seeded 1..N per config, so any run can be
// replayed exactly from its seed.

import { writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { makeTeam, teamInputs } from "./bots.ts";
import { PARTS, PART_IDS } from "./sim/parts.ts";
import type { PartId } from "./sim/parts.ts";
import { newGame } from "./sim/state.ts";
import { startRun, updateFork } from "./sim/flow.ts";
import { cloneState, hash, step } from "./sim/step.ts";
import { DAMAGE_SPOTS, USE } from "./sim/layout.ts";
import { pathLength } from "./sim/nav.ts";
import { CREW_FACTOR } from "./sim/tuning.ts";
import { POWER_KINDS } from "./sim/types.ts";
import type { BotLevel, Crew, DamageSource, GameState, PowerKind, StopKind } from "./sim/types.ts";
import { T } from "./sim/tuning.ts";

// ------------------------------------------------------------------ configs

export interface RunConfig { id: string; levels: BotLevel[] }

const cfg = (n: number, level: BotLevel): RunConfig => ({ id: `${n}-${level}`, levels: new Array(n).fill(level) });
export const CONFIGS: RunConfig[] = [
  ...[2, 4, 8].flatMap((n) => (["easy", "normal", "hard"] as BotLevel[]).map((l) => cfg(n, l))),
  { id: "2-toddler", levels: ["toddler", "toddler"] },
  { id: "normal+toddler", levels: ["normal", "toddler"] },
];

// ------------------------------------------------------------------ one run

export interface StopResult {
  kind: StopKind;
  index: number;
  target: number;
  gauge: number;
  full: boolean;
  bite: number;
  hullLost: number;
  seconds: number;
  diedHere: boolean;
}

export interface RunResult {
  cfg: string;
  seed: number;
  won: boolean;
  reachedBoss: boolean;
  endedAt: StopKind | null;
  endReason: string;
  minutes: number;
  actionMinutes: number;
  stops: StopResult[];
  bossHpLeft: number | null;
  surges: number;
  surges3: number;
  overcharges: number[];
  biggestSurge: number;
  /** Per crew member, action phases: share of time busy (see `busyNow`) and the longest idle stretch (s). */
  busy: number[];
  longestIdle: number[];
  /** The same, in the boss fight only (design §8.2: ≥ 70% busy, no idle stretch over 6 s). */
  bossBusy: number[];
  bossLongestIdle: number[];
  bossSeconds: number | null;
  /** Per normal stop that filled: seconds from the gauge filling to the jump. */
  leverWaits: number[];
  catches: number;
  clutches: number;
  prised: number;
  hotSamples: number[];
  hotTarget: number;
  offered: PartId[];
  bought: PartId[];
  owned: PartId[];
  power: Record<PowerKind, number>;
  damageBy: Record<DamageSource, number>;
  scrapEarned: number;
  ms: number;
}

/** Play one whole run with bots and report what happened. */
export function runOne(c: RunConfig, seed: number): RunResult {
  const t0 = performance.now();
  const s = newGame({
    seed,
    crew: c.levels.map((level, i) => ({ name: `Bot ${i + 1}`, color: i, control: "human" as const, botLevel: level })),
  });
  const team = makeTeam(s, seed, s.crew.map((m) => m.id));
  for (const b of team.brains) { b.level = c.levels[b.crew]; }
  startRun(s);
  const stops: StopResult[] = [];
  let cur: StopResult | null = null, hullAt = s.ship.hull, startT = 0, fullAt = -1, bossT0 = -1, bossSeconds: number | null = null;
  const leverWaits: number[] = [];
  const n = s.crew.length, z = () => new Array(n).fill(0);
  const act = z(), busy = z(), idle = z(), longest = z(), bAct = z(), bBusy = z(), bIdle = z(), bLongest = z();
  const maxTime = 60 * 60; // a safety stop: no run should go past an hour
  while (s.phase !== "won" && s.phase !== "lost" && s.time < maxTime) {
    step(s, teamInputs(s, team));
    if (s.phase === "stop") {
      const boss = s.stop?.kind === "boss";
      for (const m of s.crew) {
        const i = m.id, on = busyNow(s, m, team.brains[i].task.k);
        act[i] += T.dt; if (on) { busy[i] += T.dt; idle[i] = 0; } else { idle[i] += T.dt; longest[i] = Math.max(longest[i], idle[i]); }
        if (boss) { bAct[i] += T.dt; if (on) { bBusy[i] += T.dt; bIdle[i] = 0; } else { bIdle[i] += T.dt; bLongest[i] = Math.max(bLongest[i], bIdle[i]); } }
      }
    } else idle.fill(0);
    for (const e of s.events) {
      if (e.type === "gaugeFull" && s.stop?.kind !== "boss") fullAt = s.time;
      if (e.type === "arrive" && s.stop?.kind === "boss") bossT0 = s.time;
      if ((e.type === "won" || e.type === "lost") && bossT0 >= 0) bossSeconds = s.time - bossT0;
      if (e.type === "jump" && fullAt >= 0) { leverWaits.push(s.time - fullAt); fullAt = -1; }
      if (e.type === "arrive") fullAt = -1;
      if (e.type === "arrive" && s.stop) {
        cur = { kind: s.stop.kind, index: s.stop.index, target: s.jump.target, gauge: 0, full: false, bite: 0, hullLost: 0, seconds: 0, diedHere: false };
        hullAt = s.ship.hull; startT = s.time;
      }
      if (e.type === "bite" && cur) cur.bite = e.damage;
      if ((e.type === "jump" || e.type === "won" || e.type === "lost") && cur) {
        cur.gauge = s.jump.gauge; cur.full = s.jump.gauge >= s.jump.target;
        cur.hullLost = Math.max(0, hullAt - s.ship.hull); cur.seconds = s.time - startT;
        cur.diedHere = e.type === "lost";
        stops.push(cur); cur = null;
      }
    }
  }
  const power = {} as Record<PowerKind, number>;
  for (const k of POWER_KINDS) power[k] = s.crew.reduce((a, m) => a + m.stats.power[k], 0);
  return {
    cfg: c.id, seed, won: s.phase === "won", reachedBoss: s.stop?.kind === "boss" || s.phase === "won",
    endedAt: s.log.endedAt, endReason: s.log.endReason || "timeout", minutes: s.log.time / 60, actionMinutes: s.log.actionTime / 60,
    stops, bossHpLeft: s.moth ? s.moth.hp / s.moth.maxHp : null,
    surges: s.log.surges, surges3: s.log.surges3, overcharges: s.log.overcharges, biggestSurge: s.log.biggestSurge,
    busy: busy.map((b, i) => b / Math.max(1, act[i])), longestIdle: longest,
    bossBusy: bBusy.map((b, i) => b / Math.max(1, bAct[i])), bossLongestIdle: bLongest, bossSeconds, leverWaits,
    catches: s.log.catches, clutches: s.log.clutches, prised: s.log.prised,
    hotSamples: s.log.hotSamples, hotTarget: s.director.hotTarget,
    offered: s.log.offered, bought: s.log.bought, owned: s.parts.filter((p): p is PartId => p !== null),
    power, damageBy: { ...s.log.damageBy }, scrapEarned: s.log.scrapEarned, ms: performance.now() - t0,
  };
}

/**
 * Is this crew member busy right now? Working a job (holding on it, steering, firing), carrying
 * something, sitting at a station that matters, or walking to a job. Walking with nothing to do
 * (a bot heading to its waiting place) doesn't count, and neither does waiting at the hatch for
 * scrap that hasn't arrived yet. (The sim's own CrewStats count all walking as busy, because the
 * rules can't tell where a person is heading; this report uses the bots' intent.)
 */
function busyNow(s: GameState, m: Crew, task: string) {
  return m.working || m.carrying !== null || (m.station !== null && s.stations[m.station].hot) || (m.walking && task !== "idle");
}

// ------------------------------------------------------------------ stats helpers

const pct = (x: number) => `${Math.round(x * 100)}%`;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
function quantile(xs: number[], q: number) {
  if (!xs.length) return NaN;
  const a = [...xs].sort((p, r) => p - r);
  return a[Math.min(a.length - 1, Math.floor(q * a.length))];
}
const f1 = (x: number) => (Number.isFinite(x) ? x.toFixed(1) : "–");
const rate = (xs: boolean[]) => (xs.length ? xs.filter(Boolean).length / xs.length : NaN);

// ------------------------------------------------------------------ the report

/** What's still off, written by hand after reading the numbers (kept here so reruns keep it). */
const NOTES = `
Written after the second 17 Dec tuning pass (200 runs per crew config). Rerunning after tuning changes will move the tables; these notes describe the numbers they were written against.

**Where the balance is now.** 2 Normal bots reach the boss about 6 runs in 10 and win about 1 in 4; 4 and 8 Normal land within a few points of that (8 Normal: same reach, same win rate). Hard beats Normal at every crew size, Easy is far behind, and two toddlers almost never reach the boss. Normal and Hard crews lose about half their runs at the boss (46–54%). The overall share in the targets table is lower (about 36%) because Easy crews mostly die in hazard stops.

**What changed in the rules this pass.**
- *Honest busy time.* Walking counts only when it's toward a job; walking to a waiting spot is idle. The old report counted all walking as busy.
- *Crowding.* Crew stand at least 48 px apart. Passengers are pushed too. Someone walking may pass at 34 px, or 24 px past someone busy at a job. Two people walking into each other both step to their right. Head-on shoving in the 54 px aisles had been jamming 8 crews for many seconds at a time, and fixing it was the single biggest change for big crews. Two people can work one damage, because repair reach is now 50 px.
- *Nose gun.* It covers only the forward half, plus 0.33 rad below level on each side; below that, shots would cross the hull. Raiders patrol the front of their ring. Leeches and larvae latched where the gun can't reach are prised off from inside, at the nearest floor spot: hold for 2.2 s, and it makes Repair power.
- *Jobs for many hands.* Big breaches (35% of breaches at 4–5 crew, 60% at 6+) need two welders. Salvage pods may bring a heavy crate (50% at 4–5, 80% at 6+) that two people crack together. Finishing either gives each of the two a Clutch bead. Passengers may want a second snack. Big crews get bursts of indoor events, while the director keeps the raiders and the gun's load capped. When few things are hot, shorts break out at stations nobody is using: never the helm or gun while someone is on it, and at most 1, 2 or 4 at once by crew size.
- *Catch power.* Scrap and salvage drift past the airlock. Hold at the hatch while a piece is in reach to catch it. Each catch is a Catch bead; scrap has a 35% chance of +1 scrap, and salvage becomes a crate.
- *The Moth's grab* is a real two-person job (three at 6+ crew). The pilot burns while one or two cutters hold at the airlock. Cutting counts only once she has hold of the nose, and takes 5 s, so a grab now lasts about 7–8 s instead of 4–5. Cutting free gives everyone involved a Clutch bead.
- *The lever.* Bots pull promptly once the gauge is full. They wait for the next 25% overcharge step only when the surge in flight will reach it, the hull is at 70% or more, and nothing threatens. The 25 s Core banking stops once the gauge is full. The median wait from a full gauge to the jump is now about 2.5 s; the p90 is about 5 s.
- *Hard bots* keep some noise in their choices. With almost none, two Hard bots made the same call every time, starved the same jobs and lost more boss fights than Normal.
- *Damage spots* are only where crew can walk to; two spots behind the helm dash were cut off. The fork's nose springs back to straight ahead, so pulls that cancel out choose the middle lane. Both are covered by the self-checks this tool runs first.

**Numbers that differ from the design on purpose.**
- *Boss HP 2,200 × crew factor*, not 800: ×1.15 at 4–5 crew and ×0.85 at 6+, where one gun and one helm limit how fast she can be hurt. Her attacks come every 9.5 s, and her events are 1.8–2.2× slower than at a stop.
- *Three part slots* on the power line, not two, so the shop has room in a one-sector run.
- *The crew factor is a table* (\`CREW_FACTOR\`: 1.2 at 2 crew, 2.6 at 4, 3.6 at 8), not 1 + 0.15 per extra player. Many hands make far more power than 15% a head.
- *Hits from outside scale with crew* (\`threatDamage\` = 0.66 + 0.14 per crew member: 0.94× at 2 crew, 1.78× at 8). The director's rocks no longer scale with crew, because there's one helm whoever is aboard.
- *Targets ×1.5 and stop clocks of 95/105/115 s* (design: 75/80/90).
- *A kind of power counts toward the mix* only if it is at least 9% of the surge, so a stray bead doesn't make a surge "mixed". The Core surges by itself when its bank reaches 80 power (160 with the big battery).
- *Breaches leak 0.2 hull/s*, not 1.

**What's still off.**
- **Overkill is low (median about 8%, target 10–40%).** This is the other side of pulling the lever promptly, which the critic asked for. Overkill now comes almost only from the last surge. To raise it without slow pulls, make the last surge bigger (for example a bigger Core cap near the end), or let bots chase the next step when it is truly safe.
- **The boss fight is about 2.2–2.6 min** (design: about 4). Longer fights at these win rates would need her to hit less often as well as have more HP.
- **8-crew stops are short (about 50 s; 2 crew about 77 s).** Raising the 8-crew factor further lengthened them but made the boss too hard for 8, so stops come out short and the boss is the test for big crews.
- **Idle stretches.** Busy time is fine everywhere (about 78% at 8 crew, 87% at 2), and the median longest idle is about 5–7 s. But about 1 crew-run in 4 still has someone idle for more than 8 s at some point (fewer at 4 crew, about 2 in 5 at 8 crew). This is usually after a stop's opening rush, while the director waits for things to cool down.
- **8 crews still have idle moments in the boss fight.** About 71% are busy, but more than half of crew members have a 6 s idle stretch at some point. The fight has fewer events, and one gun and one helm. It needs another inside job during the fight, such as the design's lamps or power-cell carry in her Dust phase.
- **8 crews lose about 26 hull a run to raider shots.** There is one nose gun, so raiders are capped (3 at 6+ crew) but still get shots in.
- **Easy bots at 4 and 8 crew almost never win.** Easy bots react slowly and crowd; many Easy hands don't add up the way many Normal hands do. People will probably do better than these bots.
- **Power at 8 crew is 60% Repair.** Spare hands mostly fix things, which is the jobs-for-hands design working. 3+ kind surges are still 50% for 8 crew because the 9% rule counts real strands only.
- **Parts:** Swerve Bell, Scrap Magnet, Autopilot, Fire Drill and Close Shave look weak. Owning them goes with losing, but bots rarely pick them, so the samples are small. Pick rates say more about the bots' value table (\`partValue\`) than about the parts.
- **Not built yet:** Legendaries aren't offered in Sector 1. There's no lounge for passengers.
`;

export function report(results: RunResult[], runs: number, seconds: number): string {
  const by = new Map<string, RunResult[]>();
  for (const r of results) { if (!by.has(r.cfg)) by.set(r.cfg, []); by.get(r.cfg)!.push(r); }
  const L: string[] = [];
  const date = new Date().toISOString().slice(0, 10);
  L.push(`# Simulation report`, ``,
    `Generated ${date} by \`npm run sim\` (mockups/src/game/headless.ts): ${results.length} whole Sector 1 runs, ${runs} per crew config, seeds 1..${runs}, in ${seconds.toFixed(0)} s.`,
    `Every crew member is a bot standing in for a player. Skill profiles are in src/game/bots.ts, every rule number in src/game/sim/tuning.ts.`,
    `Run length is game time including the shop and fork (bots shop quickly, so people will take a little longer).`, ``);

  // Headline.
  L.push(`## Headline by crew`, ``,
    `| Crew | Runs | Reach boss | Win | Win if reached | Run length, median (p90) | Stop, median s | Boss fight, median s | Bites / run | Surges with 3+ kinds | Median overkill | Busy | Longest idle, median | Crew with an idle > 8 s | Hot ≤ 3 (2 crew) |`,
    `|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|`);
  for (const [id, rs] of by) {
    const reach = rs.filter((r) => r.reachedBoss);
    const over = rs.flatMap((r) => r.overcharges);
    const busy = rs.flatMap((r) => r.busy);
    const idle = rs.flatMap((r) => r.longestIdle);
    const stopS = rs.flatMap((r) => r.stops.filter((x) => x.kind !== "boss" && !x.diedHere).map((x) => x.seconds));
    const bossS = rs.filter((r) => r.bossSeconds !== null).map((r) => r.bossSeconds!);
    const hot = rs.flatMap((r) => r.hotSamples);
    const two = rs[0] && id.startsWith("2-") || id === "normal+toddler";
    L.push(`| ${id} | ${rs.length} | ${pct(rate(rs.map((r) => r.reachedBoss)))} | ${pct(rate(rs.map((r) => r.won)))} | ${reach.length ? pct(rate(reach.map((r) => r.won))) : "–"} | ${f1(quantile(rs.map((r) => r.minutes), 0.5))} min (${f1(quantile(rs.map((r) => r.minutes), 0.9))}) | ${stopS.length ? Math.round(quantile(stopS, 0.5)) : "–"} | ${bossS.length ? Math.round(quantile(bossS, 0.5)) : "–"} | ${f1(mean(rs.map((r) => r.stops.filter((x) => x.bite > 0).length)))} | ${pct(rs.reduce((a, r) => a + r.surges3, 0) / Math.max(1, rs.reduce((a, r) => a + r.surges, 0)))} | ${over.length ? pct(quantile(over, 0.5)) : "–"} | ${pct(mean(busy))} | ${f1(quantile(idle, 0.5))} s | ${pct(rate(idle.map((x) => x > 8)))} | ${two ? pct(hot.filter((h) => h <= 3).length / Math.max(1, hot.length)) : "–"} |`);
  }
  L.push(``);

  // Losses by stop type.
  const losses = results.filter((r) => !r.won);
  const kinds: StopKind[] = ["combat", "hazard", "ferry", "boss"];
  L.push(`## Where runs are lost`, ``, `| Crew | Losses | ${kinds.join(" | ")} | Boss lost to the Devourer (time) |`, `|---|---|${kinds.map(() => "---").join("|")}|---|`);
  const lossRow = (name: string, ls: RunResult[]) => {
    const bossLs = ls.filter((r) => r.endedAt === "boss");
    L.push(`| ${name} | ${ls.length} | ${kinds.map((k) => pct(ls.filter((r) => r.endedAt === k).length / Math.max(1, ls.length))).join(" | ")} | ${bossLs.length ? pct(bossLs.filter((r) => r.endReason === "devourer").length / bossLs.length) : "–"} |`);
  };
  lossRow("all", losses);
  for (const [id, rs] of by) lossRow(id, rs.filter((r) => !r.won));
  L.push(``);

  // Stops by type.
  L.push(`## Stops by type (all crews)`, ``, `| Stop | Played | Filled the gauge | Mean gauge / target | Mean hull lost | Mean bite when bitten | Mean seconds |`, `|---|---|---|---|---|---|---|`);
  const allStops = results.flatMap((r) => r.stops);
  for (const k of ["combat", "hazard", "ferry", "boss"] as StopKind[]) {
    for (const idx of k === "boss" ? [3] : [1, 2, 3]) {
      const ss = allStops.filter((x) => x.kind === k && x.index === idx && (k === "boss" || !x.diedHere));
      if (!ss.length) continue;
      const bitten = ss.filter((x) => x.bite > 0);
      L.push(`| ${k === "boss" ? "boss" : `${k} ${idx}`} | ${ss.length} | ${pct(rate(ss.map((x) => x.full)))} | ${f1(mean(ss.map((x) => x.gauge / x.target)))} | ${f1(mean(ss.map((x) => x.hullLost)))} | ${bitten.length ? f1(mean(bitten.map((x) => x.bite))) : "–"} | ${f1(mean(ss.map((x) => x.seconds)))} |`);
    }
  }
  const bosses = results.filter((r) => r.reachedBoss);
  L.push(``, `Boss: reached in ${bosses.length} runs, beaten in ${bosses.filter((r) => r.won).length}; on a loss she had ${pct(mean(bosses.filter((r) => !r.won).map((r) => r.bossHpLeft ?? 1)))} HP left on average.`, ``);

  // 8 vs 2.
  L.push(`## Win rate at 8 crew vs 2 crew (same skill)`, ``, `| Skill | 2 crew | 4 crew | 8 crew | 8 minus 2 |`, `|---|---|---|---|---|`);
  for (const l of ["easy", "normal", "hard"]) {
    const w = (n: number) => rate((by.get(`${n}-${l}`) ?? []).map((r) => r.won));
    L.push(`| ${l} | ${pct(w(2))} | ${pct(w(4))} | ${pct(w(8))} | ${Number.isFinite(w(8) - w(2)) ? `${Math.round((w(8) - w(2)) * 100)} pts` : "–"} |`);
  }
  L.push(``);

  // Busy per crew member (median of each slot).
  L.push(`## Busy time per crew member (action phases)`, ``, `Mean share of stop and boss time spent busy: working a job, carrying something, at a station that needs someone, or walking to a job (walking to a waiting spot doesn't count). And the longest idle stretch per crew member (median over crew-runs), and how many crew-runs have one over 8 s.`, ``,
    `| Crew | Busy by slot | Longest idle by slot (median s) |`, `|---|---|---|`);
  for (const [id, rs] of by) {
    const n = rs[0].busy.length;
    const busy = Array.from({ length: n }, (_, i) => pct(mean(rs.map((r) => r.busy[i]))));
    const idle = Array.from({ length: n }, (_, i) => f1(quantile(rs.map((r) => r.longestIdle[i]), 0.5)));
    L.push(`| ${id} | ${busy.join(" · ")} | ${idle.join(" · ")} |`);
  }
  L.push(``);

  // The boss fight against design §8.2, the lever, and the new jobs.
  L.push(`## The boss fight, the lever and the jobs for many hands`, ``,
    `Boss: busy share and longest idle in the fight only (design §8.2 asks ≥ 70% busy and no idle stretch over 6 s). Lever wait: seconds from the gauge filling to the jump, per stop that filled. Catches: floating scrap pulled in at the hatch. Two-person jobs: big breaches, heavy crates and the grab, finished together.`, ``,
    `| Crew | Boss fights | Busy in the fight | Crew with a boss idle > 6 s | Lever wait, median (p90) s | Catches / run | Two-person jobs / run | Prised off / run |`, `|---|---|---|---|---|---|---|---|`);
  for (const [id, rs] of by) {
    const fights = rs.filter((r) => r.bossSeconds !== null);
    const waits = rs.flatMap((r) => r.leverWaits);
    L.push(`| ${id} | ${fights.length} | ${fights.length ? pct(mean(fights.flatMap((r) => r.bossBusy))) : "–"} | ${fights.length ? pct(rate(fights.flatMap((r) => r.bossLongestIdle).map((x) => x > 6))) : "–"} | ${waits.length ? `${f1(quantile(waits, 0.5))} (${f1(quantile(waits, 0.9))})` : "–"} | ${f1(mean(rs.map((r) => r.catches)))} | ${f1(mean(rs.map((r) => r.clutches)))} | ${f1(mean(rs.map((r) => r.prised)))} |`);
  }
  L.push(``);

  // Power mix.
  L.push(`## Power made, by kind (share of all base power)`, ``, `| Crew | ${POWER_KINDS.join(" | ")} |`, `|---|${POWER_KINDS.map(() => "---").join("|")}|`);
  for (const [id, rs] of by) {
    const tot = POWER_KINDS.map((k) => rs.reduce((a, r) => a + r.power[k], 0));
    const sum = tot.reduce((a, b) => a + b, 0) || 1;
    L.push(`| ${id} | ${tot.map((t) => pct(t / sum)).join(" | ")} |`);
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
  L.push(`## Parts: pick rate and the effect of owning one`, ``,
    `Pick rate = bought / times offered. Owning effect = win rate of runs that ended with the part on the line minus runs that didn't (all configs pooled; small samples are noisy). Legendaries are not offered in Sector 1.`, ``,
    `| Part | Rarity | Offered | Bought | Pick rate | Runs owning | Win owning | Win not owning | Effect |`, `|---|---|---|---|---|---|---|---|---|`);
  for (const p of PART_IDS) {
    const offered = results.reduce((a, r) => a + r.offered.filter((x) => x === p).length, 0);
    if (!offered) continue;
    const bought = results.reduce((a, r) => a + r.bought.filter((x) => x === p).length, 0);
    const own = results.filter((r) => r.owned.includes(p)), not = results.filter((r) => !r.owned.includes(p));
    const wo = rate(own.map((r) => r.won)), wn = rate(not.map((r) => r.won));
    L.push(`| ${PARTS[p].name} | ${PARTS[p].rarity} | ${offered} | ${bought} | ${pct(bought / offered)} | ${own.length} | ${own.length ? pct(wo) : "–"} | ${pct(wn)} | ${own.length ? `${Math.round((wo - wn) * 100)} pts` : "–"} |`);
  }
  L.push(``);

  // Targets.
  const g = (id: string) => by.get(id) ?? [];
  const reach = (id: string) => rate(g(id).map((r) => r.reachedBoss)), win = (id: string) => rate(g(id).map((r) => r.won));
  const allSurges = results.reduce((a, r) => a + r.surges, 0), all3 = results.reduce((a, r) => a + r.surges3, 0);
  const allOver = results.flatMap((r) => r.overcharges);
  const twoHot = [...g("2-easy"), ...g("2-normal"), ...g("2-hard")].flatMap((r) => r.hotSamples);
  const notToddler = results.filter((r) => !r.cfg.includes("toddler"));
  const allIdle = notToddler.flatMap((r) => r.longestIdle);
  const tLosses = notToddler.filter((r) => !r.won);
  const bossLossShare = tLosses.filter((r) => r.endedAt === "boss").length / Math.max(1, tLosses.length);
  const busyAll = mean(notToddler.flatMap((r) => r.busy));
  const fights = notToddler.filter((r) => r.bossSeconds !== null);
  const bossBusy = mean(fights.flatMap((r) => r.bossBusy)), bossIdle6 = rate(fights.flatMap((r) => r.bossLongestIdle).map((x) => x > 6));
  const stopS = notToddler.flatMap((r) => r.stops.filter((x) => x.kind !== "boss" && !x.diedHere).map((x) => x.seconds));
  const bossS = fights.map((r) => r.bossSeconds!);
  const hot3 = twoHot.filter((h) => h <= 3).length / Math.max(1, twoHot.length);
  const r2 = reach("2-normal"), w2 = win("2-normal"), r8 = reach("8-normal"), w8 = win("8-normal");
  const hardOk = [2, 4, 8].every((n) => win(`${n}-hard`) >= win(`${n}-normal`) - 0.03);
  const pts = (x: number) => `${x >= 0 ? "+" : ""}${Math.round(x * 100)} pts`;
  const check = (ok: boolean) => (ok ? "✅" : "❌");
  const in_ = (x: number, lo: number, hi: number) => x >= lo && x <= hi;
  L.push(`## Against the design's targets (§16, read for one sector)`, ``,
    `The design's targets are for a 4-sector run; these are the one-sector readings set for this pass. Normal bots stand in for a casual-ish family crew. Rows marked "excl. toddlers" leave out the two toddler configs (they're there to show a very young crew rarely gets far, and would swamp the loss and idle shares).`, ``,
    `| Measure | Target | Now | |`, `|---|---|---|---|`,
    `| 2 Normal reach the boss | 40–60% | ${pct(r2)} | ${check(in_(r2, 0.4, 0.6))} |`,
    `| 2 Normal win | 25–40% | ${pct(w2)} | ${check(in_(w2, 0.25, 0.4))} |`,
    `| 2 Easy lower than 2 Normal | reach and win below Normal | reach ${pct(reach("2-easy"))}, win ${pct(win("2-easy"))} | ${check(reach("2-easy") < r2 && win("2-easy") < w2)} |`,
    `| 2 Toddler rarely get there | reach well under 10% | reach ${pct(reach("2-toddler"))}, win ${pct(win("2-toddler"))} | ${check(reach("2-toddler") < 0.1)} |`,
    `| 8 Normal vs 2 Normal | within ±8 pts | reach ${pts(r8 - r2)}, win ${pts(w8 - w2)} | ${check(Math.abs(r8 - r2) <= 0.08 && Math.abs(w8 - w2) <= 0.08)} |`,
    `| Hard doesn't lose to Normal | Hard win ≥ Normal at 2, 4 and 8 crew | 2: ${pct(win("2-hard"))} vs ${pct(w2)}; 4: ${pct(win("4-hard"))} vs ${pct(win("4-normal"))}; 8: ${pct(win("8-hard"))} vs ${pct(w8)} | ${check(hardOk)} |`,
    `| Losses at the boss (excl. toddlers) | 40–60% of losses | ${pct(bossLossShare)} | ${check(in_(bossLossShare, 0.4, 0.6))} |`,
    `| Surges with 3+ kinds of power | 40–70% | ${pct(all3 / Math.max(1, allSurges))} | ${check(in_(all3 / Math.max(1, allSurges), 0.4, 0.7))} |`,
    `| Median overkill | 10–40% | ${pct(quantile(allOver, 0.5))} | ${check(in_(quantile(allOver, 0.5), 0.1, 0.4))} |`,
    `| Busy per crew member, stops and boss (excl. toddlers) | ≥ 70% | ${pct(busyAll)} | ${check(busyAll >= 0.7)} |`,
    `| No idle stretch over 8 s (excl. toddlers) | at most 1 crew-run in 10 has one | ${pct(rate(allIdle.map((x) => x > 8)))} of crew-runs have one (longest idle, median: ${f1(quantile(allIdle, 0.5))} s) | ${check(rate(allIdle.map((x) => x > 8)) <= 0.1)} |`,
    `| Busy in the boss fight (§8.2, excl. toddlers) | ≥ 70%, no idle over 6 s | ${pct(bossBusy)} busy; ${pct(bossIdle6)} of crew-fights have an idle over 6 s | ${check(bossBusy >= 0.7 && bossIdle6 <= 0.1)} |`,
    `| Hot stations with 2 crew | ≤ 3 at once, 90% of the time | ${pct(hot3)} | ${check(hot3 >= 0.88)} |`,
    `| Stop length (§3.2) | 60–90 s | median ${Math.round(quantile(stopS, 0.5))} s (2 crew ${Math.round(quantile(g("2-normal").flatMap((r) => r.stops.filter((x) => x.kind !== "boss" && !x.diedHere).map((x) => x.seconds)), 0.5))} s, 8 crew ${Math.round(quantile(g("8-normal").flatMap((r) => r.stops.filter((x) => x.kind !== "boss" && !x.diedHere).map((x) => x.seconds)), 0.5))} s) | ${check(in_(quantile(stopS, 0.5), 60, 90))} |`,
    `| Boss fight length (§8) | about 4 min | median ${Math.round(quantile(bossS, 0.5))} s | ${check(in_(quantile(bossS, 0.5), 180, 300))} |`,
    `| Sector length | about 9 min per sector in a 35 min run (prototype plan: about 12 min) | median ${f1(quantile(results.filter((r) => r.won).map((r) => r.minutes), 0.5))} min for wins | |`,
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
 * - every spot where damage can start is reachable on foot from the hold;
 * - the same seed and inputs give the same state hash (twice over, and from a cloned state);
 * - crew never stand closer than T.crewSpacing apart unless one is walking past or both are
 *   pinned at stations/jobs (reported, not failed: pinned pairs can't move).
 */
export function selfCheck(): string[] {
  const fails: string[] = [];
  const from = USE.core.spot;
  const cut = DAMAGE_SPOTS.filter((p) => !Number.isFinite(pathLength(from.x, from.y, p.x, p.y)));
  if (cut.length) fails.push(`damage spots nobody can reach: ${cut.map((p) => `(${p.x},${p.y})`).join(" ")}`);
  const play = (seed: number, n: number, secs: number, mid?: (s: GameState) => GameState) => {
    let s = newGame({ seed, crew: Array.from({ length: n }, (_, i) => ({ name: `Bot ${i + 1}`, color: i, control: "human" as const, botLevel: "normal" as BotLevel })) });
    const team = makeTeam(s, seed, s.crew.map((m) => m.id));
    startRun(s);
    let tooClose = 0;
    for (let k = 0; k < secs * 60 && s.phase !== "won" && s.phase !== "lost"; k++) {
      if (mid && k === secs * 30) s = mid(s);
      step(s, teamInputs(s, team));
      if (s.phase === "stop") for (let i = 0; i < s.crew.length; i++) for (let j = i + 1; j < s.crew.length; j++) {
        const a = s.crew[i], b = s.crew[j];
        const pinned = (m: Crew) => m.station !== null || m.job !== null;
        if (a.walking || b.walking || (pinned(a) && pinned(b))) continue;
        if (Math.hypot(a.x - b.x, a.y - b.y) < T.crewSpacing - 1) tooClose++;
      }
    }
    return { h: hash(s), tooClose };
  };
  // The fork: one stick pulls for 3 s, then a second pulls the other way; the nose must settle
  // back straight ahead (the middle lane) before time is up.
  {
    const s = newGame({ seed: 3, crew: [0, 1, 2].map((i) => ({ name: `P${i}`, color: i, control: "human" as const })) });
    s.fork = { lanes: [-0.5, 0, 0.5].map((angle, node) => ({ node, angle })), nose: 0, noseVel: 0, timeLeft: 10 };
    const inputs = (t: number) => [{ sx: 1, sy: 0, btn: false, shout: false }, { sx: t < 3 ? 0 : -1, sy: 0, btn: false, shout: false }, { sx: 0, sy: 0, btn: false, shout: false }];
    let nose = 0;
    for (let t = 0; t < 9.9; t += T.dt) { updateFork(s, inputs(t), T.dt); nose = s.fork!.nose; }
    if (Math.abs(nose) > 0.05) fails.push(`fork: cancelling pulls left the nose at ${nose.toFixed(2)}, not straight ahead`);
  }
  for (const [seed, n] of [[1, 2], [7, 8]]) {
    const a = play(seed, n, 120), b = play(seed, n, 120), c = play(seed, n, 120, cloneState);
    if (a.h !== b.h || a.h !== c.h) fails.push(`not deterministic: seed ${seed}, ${n} crew: ${a.h} / ${b.h} / ${c.h} (clone)`);
    if (a.tooClose) process.stdout.write(`  note: ${n} crew, seed ${seed}: ${a.tooClose} crew-pair ticks closer than ${T.crewSpacing} px while standing\n`);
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
  process.stdout.write(fails.length ? `SELF-CHECK FAILED:\n${fails.map((x) => `  ${x}\n`).join("")}` : "Self-checks passed (reachable damage spots, deterministic hash, fork settles).\n");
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
  process.stdout.write(md.split("\n").slice(0, 24).join("\n") + `\n\nWrote ${out} in ${secs.toFixed(0)} s.\n`);
}
