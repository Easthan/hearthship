# Simulation report

Generated 2026-12-17 by `npm run sim` (mockups/src/game/headless.ts): 2200 whole Sector 1 runs, 200 per crew config, seeds 1..200, in 54 s.
Every crew member is a bot standing in for a player. Skill profiles are in src/game/bots.ts, every rule number in src/game/sim/tuning.ts.
Run length is game time including the shop and fork (bots shop quickly, so people will take a little longer).

## Headline by crew

| Crew | Runs | Reach boss | Win | Win if reached | Run length, median (p90) | Stop, median s | Boss fight, median s | Bites / run | Surges with 3+ kinds | Median overkill | Busy | Longest idle, median | Crew with an idle > 8 s | Hot ≤ 3 (2 crew) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 200 | 31% | 1% | 2% | 3.6 min (7.3) | 78 | 104 | 0.5 | 61% | 17% | 87% | 3.7 s | 8% | 89% |
| 2-normal | 200 | 61% | 26% | 43% | 6.4 min (8.4) | 77 | 157 | 0.5 | 65% | 11% | 87% | 6.2 s | 24% | 88% |
| 2-hard | 200 | 79% | 54% | 68% | 6.9 min (8.9) | 74 | 156 | 0.6 | 68% | 7% | 86% | 6.1 s | 18% | 91% |
| 4-easy | 200 | 19% | 0% | 0% | 3.0 min (6.1) | 73 | 57 | 0.2 | 62% | 11% | 88% | 3.4 s | 2% | – |
| 4-normal | 200 | 65% | 35% | 53% | 6.5 min (8.3) | 66 | 161 | 0.2 | 65% | 8% | 88% | 5.2 s | 15% | – |
| 4-hard | 200 | 81% | 60% | 73% | 6.6 min (8.2) | 66 | 152 | 0.2 | 65% | 5% | 89% | 5.1 s | 12% | – |
| 8-easy | 200 | 12% | 1% | 4% | 2.0 min (4.6) | 53 | 53 | 0.0 | 45% | 8% | 80% | 4.8 s | 12% | – |
| 8-normal | 200 | 62% | 26% | 42% | 4.9 min (6.5) | 50 | 113 | 0.0 | 50% | 7% | 78% | 7.2 s | 40% | – |
| 8-hard | 200 | 69% | 42% | 60% | 4.8 min (6.3) | 49 | 106 | 0.0 | 50% | 7% | 79% | 6.8 s | 36% | – |
| 2-toddler | 200 | 1% | 0% | 0% | 1.7 min (3.5) | 97 | 77 | 0.4 | 28% | 10% | 81% | 3.7 s | 6% | 66% |
| normal+toddler | 200 | 24% | 1% | 4% | 3.7 min (7.3) | 97 | 110 | 0.7 | 50% | 14% | 82% | 4.3 s | 10% | 80% |

## Where runs are lost

| Crew | Losses | combat | hazard | ferry | boss | Boss lost to the Devourer (time) |
|---|---|---|---|---|---|---|
| all | 1713 | 20% | 46% | 4% | 30% | 8% |
| 2-easy | 199 | 10% | 59% | 1% | 30% | 2% |
| 2-normal | 148 | 5% | 44% | 5% | 47% | 10% |
| 2-hard | 92 | 3% | 42% | 0% | 54% | 20% |
| 4-easy | 200 | 22% | 59% | 1% | 19% | 3% |
| 4-normal | 131 | 7% | 44% | 3% | 46% | 20% |
| 4-hard | 81 | 10% | 37% | 0% | 53% | 23% |
| 8-easy | 199 | 41% | 45% | 3% | 11% | 0% |
| 8-normal | 148 | 30% | 19% | 2% | 49% | 0% |
| 8-hard | 117 | 35% | 18% | 0% | 47% | 2% |
| 2-toddler | 200 | 28% | 54% | 17% | 1% | 0% |
| normal+toddler | 198 | 13% | 56% | 9% | 23% | 2% |

## Stops by type (all crews)

| Stop | Played | Filled the gauge | Mean gauge / target | Mean hull lost | Mean bite when bitten | Mean seconds |
|---|---|---|---|---|---|---|
| combat 1 | 637 | 99% | 1.1 | 15.9 | 14.7 | 48.4 |
| combat 2 | 530 | 99% | 1.1 | 20.4 | 4.2 | 59.6 |
| combat 3 | 393 | 97% | 1.1 | 23.9 | 14.3 | 66.7 |
| hazard 1 | 575 | 84% | 1.1 | 24.6 | 12.0 | 61.5 |
| hazard 2 | 330 | 79% | 1.0 | 25.2 | 12.1 | 77.4 |
| hazard 3 | 277 | 73% | 1.0 | 27.6 | 13.1 | 82.7 |
| ferry 1 | 771 | 92% | 1.1 | 6.6 | 11.6 | 70.8 |
| ferry 2 | 536 | 66% | 1.0 | 8.8 | 10.4 | 89.4 |
| ferry 3 | 376 | 53% | 0.9 | 11.0 | 12.0 | 100.0 |
| boss | 1002 | 49% | 0.8 | 22.2 | – | 134.2 |

Boss: reached in 1002 runs, beaten in 487; on a loss she had 46% HP left on average.

## Win rate at 8 crew vs 2 crew (same skill)

| Skill | 2 crew | 4 crew | 8 crew | 8 minus 2 |
|---|---|---|---|---|
| easy | 1% | 0% | 1% | 0 pts |
| normal | 26% | 35% | 26% | 0 pts |
| hard | 54% | 60% | 42% | -13 pts |

## Busy time per crew member (action phases)

Mean share of stop and boss time spent busy: working a job, carrying something, at a station that needs someone, or walking to a job (walking to a waiting spot doesn't count). And the longest idle stretch per crew member (median over crew-runs), and how many crew-runs have one over 8 s.

| Crew | Busy by slot | Longest idle by slot (median s) |
|---|---|---|
| 2-easy | 87% · 87% | 4.0 · 3.4 |
| 2-normal | 87% · 86% | 7.0 · 5.5 |
| 2-hard | 87% · 85% | 6.1 · 6.1 |
| 4-easy | 87% · 88% · 88% · 88% | 4.1 · 3.2 · 3.2 · 3.3 |
| 4-normal | 87% · 87% · 88% · 88% | 5.6 · 5.0 · 5.3 · 5.1 |
| 4-hard | 88% · 87% · 90% · 90% | 5.3 · 5.3 · 4.7 · 4.9 |
| 8-easy | 80% · 82% · 82% · 81% · 79% · 80% · 79% · 79% | 4.8 · 4.3 · 4.3 · 4.5 · 5.0 · 4.7 · 5.0 · 5.0 |
| 8-normal | 77% · 80% · 80% · 79% · 78% · 77% · 77% · 77% | 7.5 · 6.7 · 7.0 · 6.8 · 7.2 · 7.1 · 8.0 · 7.8 |
| 8-hard | 78% · 81% · 81% · 80% · 79% · 78% · 77% · 77% | 7.2 · 6.3 · 6.4 · 6.1 · 7.2 · 6.8 · 7.5 · 7.3 |
| 2-toddler | 81% · 81% | 3.7 · 3.7 |
| normal+toddler | 85% · 79% | 3.6 · 5.4 |

## The boss fight, the lever and the jobs for many hands

Boss: busy share and longest idle in the fight only (design §8.2 asks ≥ 70% busy and no idle stretch over 6 s). Lever wait: seconds from the gauge filling to the jump, per stop that filled. Catches: floating scrap pulled in at the hatch. Two-person jobs: big breaches, heavy crates and the grab, finished together.

| Crew | Boss fights | Busy in the fight | Crew with a boss idle > 6 s | Lever wait, median (p90) s | Catches / run | Two-person jobs / run | Prised off / run |
|---|---|---|---|---|---|---|---|
| 2-easy | 61 | 88% | 4% | 2.7 (4.4) | 3.6 | 0.0 | 4.3 |
| 2-normal | 121 | 86% | 21% | 2.5 (3.9) | 4.8 | 0.2 | 6.9 |
| 2-hard | 158 | 87% | 33% | 2.7 (4.0) | 5.0 | 0.5 | 8.3 |
| 4-easy | 38 | 85% | 7% | 2.6 (4.5) | 4.9 | 1.8 | 8.0 |
| 4-normal | 129 | 88% | 22% | 2.3 (3.9) | 7.5 | 4.2 | 14.0 |
| 4-hard | 162 | 88% | 30% | 2.3 (4.0) | 7.1 | 4.8 | 15.3 |
| 8-easy | 23 | 73% | 21% | 2.6 (5.3) | 5.8 | 4.4 | 8.1 |
| 8-normal | 124 | 71% | 58% | 2.6 (5.6) | 9.5 | 9.5 | 16.3 |
| 8-hard | 138 | 70% | 62% | 2.5 (5.1) | 8.7 | 9.3 | 15.4 |
| 2-toddler | 1 | 81% | 0% | 6.7 (13.9) | 1.4 | 0.0 | 1.2 |
| normal+toddler | 47 | 83% | 3% | 3.0 (5.2) | 2.7 | 0.0 | 4.0 |

## Power made, by kind (share of all base power)

| Crew | hit | dodge | repair | delivery | tune | catch | clutch |
|---|---|---|---|---|---|---|---|
| 2-easy | 22% | 4% | 36% | 21% | 14% | 3% | 0% |
| 2-normal | 28% | 7% | 30% | 18% | 13% | 3% | 1% |
| 2-hard | 28% | 9% | 28% | 18% | 13% | 3% | 2% |
| 4-easy | 12% | 2% | 53% | 19% | 6% | 2% | 5% |
| 4-normal | 20% | 3% | 47% | 17% | 5% | 2% | 6% |
| 4-hard | 21% | 4% | 47% | 17% | 5% | 2% | 6% |
| 8-easy | 6% | 1% | 64% | 15% | 2% | 2% | 9% |
| 8-normal | 12% | 1% | 60% | 14% | 2% | 2% | 10% |
| 8-hard | 12% | 2% | 60% | 13% | 2% | 1% | 9% |
| 2-toddler | 12% | 1% | 45% | 22% | 16% | 4% | 0% |
| normal+toddler | 20% | 8% | 34% | 20% | 14% | 3% | 0% |

## Hull lost per run, by cause

| Crew | shot | rock | gnaw | moth | fire | breach | bite | total |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 13.3 | 25.7 | 3.2 | 6.1 | 6.7 | 13.3 | 4.9 | 73.3 |
| 2-normal | 8.7 | 15.7 | 6.6 | 5.9 | 8.8 | 15.4 | 6.3 | 67.5 |
| 2-hard | 8.7 | 11.6 | 5.7 | 5.8 | 6.5 | 12.4 | 6.7 | 57.5 |
| 4-easy | 18.5 | 30.0 | 3.9 | 3.4 | 5.8 | 10.5 | 1.4 | 73.5 |
| 4-normal | 12.5 | 17.2 | 6.8 | 5.6 | 9.1 | 13.4 | 2.2 | 66.8 |
| 4-hard | 13.8 | 12.4 | 5.1 | 6.2 | 8.4 | 9.7 | 2.0 | 57.7 |
| 8-easy | 24.6 | 27.2 | 4.5 | 3.2 | 3.9 | 7.4 | 0.0 | 70.9 |
| 8-normal | 26.8 | 18.1 | 6.9 | 5.1 | 7.8 | 9.0 | 0.0 | 73.8 |
| 8-hard | 25.8 | 11.7 | 7.2 | 4.7 | 7.5 | 8.5 | 0.0 | 65.4 |
| 2-toddler | 9.1 | 16.0 | 4.9 | 0.1 | 7.4 | 20.0 | 6.3 | 63.9 |
| normal+toddler | 8.2 | 13.2 | 7.9 | 1.5 | 8.6 | 21.7 | 9.7 | 70.8 |

## Parts: pick rate and the effect of owning one

Pick rate = bought / times offered. Owning effect = win rate of runs that ended with the part on the line minus runs that didn't (all configs pooled; small samples are noisy). Legendaries are not offered in Sector 1.

| Part | Rarity | Offered | Bought | Pick rate | Runs owning | Win owning | Win not owning | Effect |
|---|---|---|---|---|---|---|---|---|
| Spark Plug | common | 1266 | 512 | 40% | 423 | 25% | 22% | 3 pts |
| Lucky Rivet | common | 1192 | 723 | 61% | 590 | 40% | 16% | 24 pts |
| Fire Bucket | common | 1154 | 424 | 37% | 322 | 46% | 18% | 28 pts |
| Gun Oil | common | 1199 | 624 | 52% | 529 | 36% | 18% | 18 pts |
| Cupholder | common | 1220 | 388 | 32% | 327 | 29% | 21% | 8 pts |
| Swerve Bell | common | 1258 | 217 | 17% | 180 | 12% | 23% | -11 pts |
| Busy Bee | common | 1279 | 582 | 46% | 503 | 42% | 16% | 25 pts |
| Pen Pal Antenna | common | 1206 | 94 | 8% | 90 | 0% | 23% | -23 pts |
| Scrap Magnet | common | 1225 | 122 | 10% | 118 | 13% | 23% | -10 pts |
| Autopilot | common | 1254 | 127 | 10% | 123 | 10% | 23% | -13 pts |
| Patch Drone | common | 1234 | 200 | 16% | 191 | 25% | 22% | 3 pts |
| Echo Chamber | rare | 494 | 154 | 31% | 147 | 38% | 21% | 17 pts |
| Tuning Fork | rare | 515 | 93 | 18% | 91 | 30% | 22% | 8 pts |
| Hat Trick | rare | 516 | 255 | 49% | 234 | 56% | 18% | 38 pts |
| Hot Streak | rare | 483 | 35 | 7% | 35 | 23% | 22% | 1 pts |
| Hoarder's Pride | rare | 499 | 61 | 12% | 58 | 26% | 22% | 4 pts |
| Fire Drill | rare | 463 | 28 | 6% | 28 | 11% | 22% | -12 pts |
| Close Shave | rare | 466 | 30 | 6% | 30 | 10% | 22% | -12 pts |

## Against the design's targets (§16, read for one sector)

The design's targets are for a 4-sector run; these are the one-sector readings set for this pass. Normal bots stand in for a casual-ish family crew. Rows marked "excl. toddlers" leave out the two toddler configs (they're there to show a very young crew rarely gets far, and would swamp the loss and idle shares).

| Measure | Target | Now | |
|---|---|---|---|
| 2 Normal reach the boss | 40–60% | 61% | ❌ |
| 2 Normal win | 25–40% | 26% | ✅ |
| 2 Easy lower than 2 Normal | reach and win below Normal | reach 31%, win 1% | ✅ |
| 2 Toddler rarely get there | reach well under 10% | reach 1%, win 0% | ✅ |
| 8 Normal vs 2 Normal | within ±8 pts | reach +2 pts, win +0 pts | ✅ |
| Hard doesn't lose to Normal | Hard win ≥ Normal at 2, 4 and 8 crew | 2: 54% vs 26%; 4: 60% vs 35%; 8: 42% vs 26% | ✅ |
| Losses at the boss (excl. toddlers) | 40–60% of losses | 36% | ❌ |
| Surges with 3+ kinds of power | 40–70% | 57% | ✅ |
| Median overkill | 10–40% | 8% | ❌ |
| Busy per crew member, stops and boss (excl. toddlers) | ≥ 70% | 83% | ✅ |
| No idle stretch over 8 s (excl. toddlers) | at most 1 crew-run in 10 has one | 22% of crew-runs have one (longest idle, median: 5.4 s) | ❌ |
| Busy in the boss fight (§8.2, excl. toddlers) | ≥ 70%, no idle over 6 s | 79% busy; 42% of crew-fights have an idle over 6 s | ❌ |
| Hot stations with 2 crew | ≤ 3 at once, 90% of the time | 89% | ✅ |
| Stop length (§3.2) | 60–90 s | median 63 s (2 crew 77 s, 8 crew 50 s) | ✅ |
| Boss fight length (§8) | about 4 min | median 133 s | ❌ |
| Sector length | about 9 min per sector in a 35 min run (prototype plan: about 12 min) | median 6.7 min for wins | |

## What's off, and why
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
- *The crew factor is a table* (`CREW_FACTOR`: 1.2 at 2 crew, 2.6 at 4, 3.6 at 8), not 1 + 0.15 per extra player. Many hands make far more power than 15% a head.
- *Hits from outside scale with crew* (`threatDamage` = 0.66 + 0.14 per crew member: 0.94× at 2 crew, 1.78× at 8). The director's rocks no longer scale with crew, because there's one helm whoever is aboard.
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
- **Parts:** Swerve Bell, Scrap Magnet, Autopilot, Fire Drill and Close Shave look weak. Owning them goes with losing, but bots rarely pick them, so the samples are small. Pick rates say more about the bots' value table (`partValue`) than about the parts.
- **Not built yet:** Legendaries aren't offered in Sector 1. There's no lounge for passengers.
