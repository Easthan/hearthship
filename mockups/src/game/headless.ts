// The headless runner (design §16): plays many seeded whole runs with bot crews, as fast as it
// can, and writes docs/sim-report.md.
//
//   npm run sim                       # 200 runs per config, all cores
//   npm run sim -- --runs 50          # quicker
//   npm run sim -- --runs 20 --only 2-normal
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
import { startRun } from "./sim/flow.ts";
import { step } from "./sim/step.ts";
import { POWER_KINDS } from "./sim/types.ts";
import type { BotLevel, DamageSource, PowerKind, StopKind } from "./sim/types.ts";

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
  busy: number[];
  longestIdle: number[];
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
  let cur: StopResult | null = null, hullAt = s.ship.hull, startT = 0;
  const maxTime = 60 * 60; // a safety stop: no run should go past an hour
  while (s.phase !== "won" && s.phase !== "lost" && s.time < maxTime) {
    step(s, teamInputs(s, team));
    for (const e of s.events) {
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
    busy: s.crew.map((m) => m.stats.busyTime / Math.max(1, m.stats.activeTime)), longestIdle: s.crew.map((m) => m.stats.longestIdle),
    hotSamples: s.log.hotSamples, hotTarget: s.director.hotTarget,
    offered: s.log.offered, bought: s.log.bought, owned: s.parts.filter((p): p is PartId => p !== null),
    power, damageBy: { ...s.log.damageBy }, scrapEarned: s.log.scrapEarned, ms: performance.now() - t0,
  };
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
Written after the 17 Dec tuning pass (200 runs per crew). The numbers above may drift from these notes as tuning changes.

**Where the balance is now.** 2 Normal bots reach the boss a bit over half the time and win about 4 runs in 10; 2 Easy reach her about half the time and win 1 in 5; two toddlers almost never get there. 8 Normal wins about as often as 2 Normal, which is the target, but **4 crew is the easy spot (about 65–70% wins)**: the crew-factor table in \`tuning.ts\` (\`CREW_FACTOR\`) is flat-ish between 2 and 8 and should get one more push at 3–5.

**Changes from the design's numbers, and why.**
- *Breaches leak 0.2 hull/s, not 1.* At 1/s with a 60-hull ship a single unnoticed breach ended runs; bots (and probably people) can't keep up while flying through rocks.
- *Boss HP 2000, not 800,* and her attacks come every 9.5 s, not 8. At 800 a 4-crew beat her in about a minute; now the fight lasts about 1.5 min.
- *Crew factor is a table, not 1 + 0.15 per extra player.* Bigger crews make far more power than 15% per head (more hands on more stations), so 8 crew needs about 2.6× the 2-crew target, not 1.9×.
- *Hits from outside land softer for small crews* (\`threatDamage\`: 0.85× at 2 crew, 1.3× at 8). Without it 2 crew lost almost every hazard stop.
- *Targets ×1.3 and stop clocks 95/105/115 s* (design 75/80/90): runs were 4.5 min a sector; now about 6.
- *Three part slots* on the power line, not two, so the shop has somewhere to put things in a one-sector run.

**What's off.**
- **Big crews stand around.** 8 crew: about 60% busy and every run has someone idle for more than 8 s (median 30 s+). There are only so many stations, and the director's extra shorts and pods for big crews only help a bit. This needs design, not tuning: more parallel jobs (a second gun, a cargo hold, the lounge), or stations that want two people.
- **Hazard stops are the killers for small crews** (a third of 2-crew losses; about 20–25 hull per hazard stop). One person flies, the other runs between fires and breaches, and the gun sits empty. Rocks need to be fewer and bigger-telegraphed, or shooting rocks should be the main way through.
- **8 crews die to shots.** Raiders' fire scales with crew (more raiders, harder hits) and one nose gun can't keep up; about 25–30 hull a run from shots at 8 crew.
- **Losses at the boss are about 30%,** below the 40–60% the design wants: stops still kill too many runs first.
- **3+ kind surges are too common for 4+ crews (about 90%).** Lots of hands make every kind at once; for 2 crew it's about 65% (in range). A bigger boost gap between 2 and 3 kinds, or a stricter "kind" rule (2 beads of a kind to count), would fix it.
- **Hot stations with 2 crew:** about 78% of the time 3 or fewer are hot (target 90%). Damage counts as hot, and fires spread.
- **Hard bots lose more than Normal at 2 crew.** They stay longer to overcharge and get bitten or burnt; the leave-the-stop rule in \`bots.ts\` (\`wantsToLeave\`) is the place to fix it.
- **Parts:** Pen Pal Antenna, Close Shave, Hot Streak, Scrap Magnet and Autopilot look weak (owning them goes with losing, though bots pick them rarely, so samples are small). Bots buy by a simple value table (\`partValue\`), so pick rates say more about the bots than about the parts.
- **Not built yet:** Catch power (floating scrap at the airlock, §6.1) never happens, so surges are made from six kinds. Legendaries aren't offered in Sector 1. Ferry passengers are simplified (one want, a snack); no lounge.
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
    `| Crew | Runs | Reach boss | Win | Win if reached | Run length, median (p90) | Bites / run | Surges with 3+ kinds | Median overkill | Busy | Longest idle, median | Runs with an idle > 8 s | Hot ≤ 3 (2 crew) |`,
    `|---|---|---|---|---|---|---|---|---|---|---|---|---|`);
  for (const [id, rs] of by) {
    const reach = rs.filter((r) => r.reachedBoss);
    const over = rs.flatMap((r) => r.overcharges);
    const busy = rs.flatMap((r) => r.busy);
    const idle = rs.map((r) => Math.max(...r.longestIdle));
    const hot = rs.flatMap((r) => r.hotSamples);
    const two = rs[0] && id.startsWith("2-") || id === "normal+toddler";
    L.push(`| ${id} | ${rs.length} | ${pct(rate(rs.map((r) => r.reachedBoss)))} | ${pct(rate(rs.map((r) => r.won)))} | ${reach.length ? pct(rate(reach.map((r) => r.won))) : "–"} | ${f1(quantile(rs.map((r) => r.minutes), 0.5))} min (${f1(quantile(rs.map((r) => r.minutes), 0.9))}) | ${f1(mean(rs.map((r) => r.stops.filter((x) => x.bite > 0).length)))} | ${pct(rs.reduce((a, r) => a + r.surges3, 0) / Math.max(1, rs.reduce((a, r) => a + r.surges, 0)))} | ${over.length ? pct(quantile(over, 0.5)) : "–"} | ${pct(mean(busy))} | ${f1(quantile(idle, 0.5))} s | ${pct(rate(idle.map((x) => x > 8)))} | ${two ? pct(hot.filter((h) => h <= 3).length / Math.max(1, hot.length)) : "–"} |`);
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
  L.push(`## Busy time per crew member (action phases)`, ``, `Mean share of stop and boss time spent working, carrying, walking to a job or on a hot station; and the longest idle stretch (median over runs).`, ``,
    `| Crew | Busy by slot | Longest idle by slot (median s) |`, `|---|---|---|`);
  for (const [id, rs] of by) {
    const n = rs[0].busy.length;
    const busy = Array.from({ length: n }, (_, i) => pct(mean(rs.map((r) => r.busy[i]))));
    const idle = Array.from({ length: n }, (_, i) => f1(quantile(rs.map((r) => r.longestIdle[i]), 0.5)));
    L.push(`| ${id} | ${busy.join(" · ")} | ${idle.join(" · ")} |`);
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
  const r2n = g("2-normal"), r2e = g("2-easy");
  const allSurges = results.reduce((a, r) => a + r.surges, 0), all3 = results.reduce((a, r) => a + r.surges3, 0);
  const allOver = results.flatMap((r) => r.overcharges);
  const twoHot = [...g("2-easy"), ...g("2-normal"), ...g("2-hard")].flatMap((r) => r.hotSamples);
  const allIdle = results.flatMap((r) => r.longestIdle);
  const bossLossShare = losses.filter((r) => r.endedAt === "boss").length / Math.max(1, losses.length);
  const check = (ok: boolean) => (ok ? "✅" : "❌");
  const w8 = rate(g("8-normal").map((r) => r.won)), w2 = rate(r2n.map((r) => r.won));
  L.push(`## Against the design's targets (§16, the ones that apply to one sector)`, ``,
    `The design's targets are for a 4-sector run; for one sector the closest reading is used. "Casual" is read as Easy and "Good" as Normal.`, ``,
    `| Measure | Target | Now | |`, `|---|---|---|---|`,
    `| 2 Easy reach the sector 1 boss | 40–60% | ${pct(rate(r2e.map((r) => r.reachedBoss)))} | ${check(Math.abs(rate(r2e.map((r) => r.reachedBoss)) - 0.5) <= 0.1)} |`,
    `| 2 Normal reach the boss and sometimes beat her (prompt: "sometimes but not always") | win 20–70% | reach ${pct(rate(r2n.map((r) => r.reachedBoss)))}, win ${pct(w2)} | ${check(w2 >= 0.2 && w2 <= 0.7)} |`,
    `| Win rate at 8 vs 2 (Normal) | within ±8 pts | ${Math.round((w8 - w2) * 100)} pts | ${check(Math.abs(w8 - w2) <= 0.08)} |`,
    `| Losses at the boss | 40–60% of losses | ${pct(bossLossShare)} | ${check(bossLossShare >= 0.4 && bossLossShare <= 0.6)} |`,
    `| Surges with 3+ kinds of power | 40–70% | ${pct(all3 / Math.max(1, allSurges))} | ${check(all3 / allSurges >= 0.4 && all3 / allSurges <= 0.7)} |`,
    `| Median overkill | 10–40% | ${pct(quantile(allOver, 0.5))} | ${check(quantile(allOver, 0.5) >= 0.1 && quantile(allOver, 0.5) <= 0.4)} |`,
    `| Busy time per player in action phases | ≥ 70% | ${pct(mean(results.flatMap((r) => r.busy)))} | ${check(mean(results.flatMap((r) => r.busy)) >= 0.7)} |`,
    `| No idle stretch > 8 s | (share of crew-runs with one) | ${pct(rate(allIdle.map((x) => x > 8)))} | ${check(rate(allIdle.map((x) => x > 8)) <= 0.1)} |`,
    `| Hot stations with 2 crew | ≤ 3 at once, 90% of the time | ${pct(twoHot.filter((h) => h <= 3).length / Math.max(1, twoHot.length))} | ${check(twoHot.filter((h) => h <= 3).length / Math.max(1, twoHot.length) >= 0.9)} |`,
    `| Sector length | about 9 min per sector in a 35 min run (prototype plan: about 12 min) | median ${f1(quantile(results.filter((r) => r.won).map((r) => r.minutes), 0.5))} min for wins | |`,
    ``);
  L.push(`## What's off, and why`, NOTES.trim(), ``);
  return L.join("\n");
}

// ------------------------------------------------------------------ main / workers

interface Job { cfg: RunConfig; seed: number }

function arg(name: string, def: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : def;
}

if (!isMainThread) {
  const jobs = workerData as Job[];
  for (const j of jobs) parentPort!.postMessage(runOne(j.cfg, j.seed));
} else {
  const runs = Number(arg("runs", "200"));
  const only = arg("only", "");
  const out = arg("out", new URL("../../../docs/sim-report.md", import.meta.url).href);
  const configs = CONFIGS.filter((c) => !only || only.split(",").includes(c.id));
  const jobs: Job[] = configs.flatMap((c) => Array.from({ length: runs }, (_, i) => ({ cfg: c, seed: i + 1 })));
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
