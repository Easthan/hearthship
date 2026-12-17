# Simulation report

Generated 2026-12-17 by `npm run sim` (mockups/src/game/headless.ts): 660 whole Sector 1 runs, 60 per crew config, seeds 1..60, in 12 s.
Every crew member is a bot standing in for a player. Skill profiles are in src/game/bots.ts, every rule number in src/game/sim/tuning.ts.
Run length is game time including the shop and fork (bots shop quickly, so people will take a little longer).

## Headline by crew

| Crew | Runs | Reach boss | Win | Win if reached | Run length, median (p90) | Bites / run | Surges with 3+ kinds | Median overkill | Busy | Longest idle, median | Runs with an idle > 8 s | Hot ≤ 3 (2 crew) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 60 | 57% | 22% | 38% | 4.9 min (6.7) | 0.4 | 66% | 25% | 89% | 3.7 s | 13% | 77% |
| 2-normal | 60 | 57% | 42% | 74% | 4.9 min (6.7) | 0.4 | 61% | 34% | 85% | 5.5 s | 15% | 78% |
| 2-hard | 60 | 67% | 35% | 53% | 5.4 min (6.9) | 0.5 | 56% | 47% | 83% | 6.6 s | 32% | 78% |
| 4-easy | 60 | 80% | 43% | 54% | 5.4 min (6.6) | 0.2 | 91% | 20% | 82% | 11.3 s | 83% | – |
| 4-normal | 60 | 97% | 83% | 86% | 5.6 min (6.1) | 0.2 | 90% | 25% | 80% | 13.8 s | 98% | – |
| 4-hard | 60 | 95% | 80% | 84% | 5.3 min (6.1) | 0.2 | 86% | 31% | 78% | 14.7 s | 97% | – |
| 8-easy | 60 | 35% | 3% | 10% | 3.6 min (6.3) | 0.0 | 95% | 23% | 62% | 22.8 s | 100% | – |
| 8-normal | 60 | 68% | 38% | 56% | 4.9 min (6.8) | 0.1 | 96% | 16% | 59% | 31.8 s | 100% | – |
| 8-hard | 60 | 78% | 63% | 81% | 5.3 min (6.5) | 0.1 | 93% | 11% | 58% | 38.4 s | 100% | – |
| 2-toddler | 60 | 8% | 0% | 0% | 2.5 min (4.9) | 0.4 | 38% | 27% | 90% | 3.6 s | 5% | 61% |
| normal+toddler | 60 | 40% | 25% | 63% | 3.9 min (7.1) | 0.5 | 55% | 23% | 85% | 5.6 s | 20% | 70% |

## Where runs are lost

| Crew | Losses | combat | hazard | ferry | boss | Boss lost to the Devourer (time) |
|---|---|---|---|---|---|---|
| all | 399 | 17% | 34% | 12% | 37% | 5% |
| 2-easy | 47 | 4% | 40% | 11% | 45% | 0% |
| 2-normal | 35 | 14% | 26% | 34% | 26% | 0% |
| 2-hard | 39 | 5% | 31% | 15% | 49% | 5% |
| 4-easy | 34 | 3% | 21% | 12% | 65% | 14% |
| 4-normal | 10 | 0% | 0% | 20% | 80% | 0% |
| 4-hard | 12 | 8% | 8% | 8% | 75% | 0% |
| 8-easy | 58 | 33% | 28% | 7% | 33% | 5% |
| 8-normal | 37 | 38% | 14% | 0% | 49% | 0% |
| 8-hard | 22 | 27% | 27% | 5% | 41% | 0% |
| 2-toddler | 60 | 23% | 60% | 8% | 8% | 0% |
| normal+toddler | 45 | 11% | 51% | 18% | 20% | 22% |

## Stops by type (all crews)

| Stop | Played | Filled the gauge | Mean gauge / target | Mean hull lost | Mean bite when bitten | Mean seconds |
|---|---|---|---|---|---|---|
| combat 1 | 202 | 100% | 1.6 | 7.7 | 3.0 | 42.9 |
| combat 2 | 162 | 100% | 1.4 | 13.6 | – | 47.5 |
| combat 3 | 148 | 100% | 1.4 | 14.4 | – | 54.8 |
| hazard 1 | 209 | 95% | 1.3 | 17.8 | 15.8 | 53.3 |
| hazard 2 | 150 | 86% | 1.1 | 22.1 | 13.0 | 63.9 |
| hazard 3 | 108 | 91% | 1.1 | 22.1 | 9.7 | 69.8 |
| ferry 1 | 218 | 89% | 1.3 | 7.5 | 13.3 | 62.3 |
| ferry 2 | 207 | 73% | 1.2 | 8.8 | 12.0 | 74.6 |
| ferry 3 | 162 | 69% | 1.1 | 9.1 | 11.5 | 82.0 |
| boss | 409 | 64% | 0.8 | 21.4 | – | 100.0 |

Boss: reached in 409 runs, beaten in 261; on a loss she had 53% HP left on average.

## Win rate at 8 crew vs 2 crew (same skill)

| Skill | 2 crew | 4 crew | 8 crew | 8 minus 2 |
|---|---|---|---|---|
| easy | 22% | 43% | 3% | -18 pts |
| normal | 42% | 83% | 38% | -3 pts |
| hard | 35% | 80% | 63% | 28 pts |

## Busy time per crew member (action phases)

Mean share of stop and boss time spent working, carrying, walking to a job or on a hot station; and the longest idle stretch (median over runs).

| Crew | Busy by slot | Longest idle by slot (median s) |
|---|---|---|
| 2-easy | 90% · 89% | 3.0 · 2.8 |
| 2-normal | 85% · 85% | 4.4 · 4.1 |
| 2-hard | 84% · 83% | 4.6 · 5.4 |
| 4-easy | 82% · 82% · 82% · 82% | 7.7 · 7.2 · 6.9 · 6.7 |
| 4-normal | 80% · 81% · 80% · 79% | 8.9 · 8.3 · 8.0 · 9.0 |
| 4-hard | 78% · 78% · 77% · 78% | 9.7 · 8.9 · 10.6 · 9.1 |
| 8-easy | 64% · 66% · 61% · 62% · 63% · 58% · 62% · 60% | 12.1 · 12.1 · 13.7 · 12.0 · 11.8 · 15.0 · 13.5 · 13.8 |
| 8-normal | 60% · 64% · 62% · 59% · 58% · 56% · 55% · 56% | 17.6 · 13.2 · 16.2 · 19.5 · 17.1 · 17.1 · 17.3 · 20.1 |
| 8-hard | 60% · 65% · 62% · 60% · 55% · 54% · 52% · 53% | 15.7 · 17.0 · 18.9 · 18.1 · 20.4 · 23.1 · 22.5 · 22.7 |
| 2-toddler | 90% · 89% | 2.9 · 2.8 |
| normal+toddler | 82% · 88% | 3.0 · 4.4 |

## Power made, by kind (share of all base power)

| Crew | hit | dodge | repair | delivery | tune | catch | clutch |
|---|---|---|---|---|---|---|---|
| 2-easy | 38% | 3% | 24% | 21% | 14% | 0% | 1% |
| 2-normal | 41% | 6% | 20% | 18% | 13% | 0% | 1% |
| 2-hard | 41% | 9% | 20% | 17% | 13% | 0% | 0% |
| 4-easy | 48% | 2% | 20% | 22% | 8% | 0% | 1% |
| 4-normal | 49% | 3% | 18% | 22% | 7% | 0% | 1% |
| 4-hard | 47% | 3% | 19% | 22% | 8% | 0% | 1% |
| 8-easy | 41% | 1% | 26% | 25% | 6% | 0% | 0% |
| 8-normal | 46% | 2% | 24% | 22% | 6% | 0% | 1% |
| 8-hard | 45% | 3% | 23% | 22% | 6% | 0% | 1% |
| 2-toddler | 28% | 1% | 34% | 22% | 16% | 0% | 0% |
| normal+toddler | 38% | 8% | 20% | 19% | 14% | 0% | 0% |

## Hull lost per run, by cause

| Crew | shot | rock | gnaw | moth | fire | breach | bite | total |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 5.4 | 18.2 | 4.2 | 11.8 | 8.1 | 16.8 | 4.6 | 69.2 |
| 2-normal | 3.9 | 8.4 | 7.2 | 3.8 | 6.6 | 16.7 | 6.6 | 53.2 |
| 2-hard | 3.3 | 7.6 | 8.0 | 4.3 | 9.3 | 16.2 | 6.3 | 54.9 |
| 4-easy | 8.9 | 18.1 | 4.6 | 17.9 | 5.4 | 10.7 | 1.3 | 67.0 |
| 4-normal | 5.3 | 8.2 | 5.7 | 5.9 | 3.9 | 7.2 | 1.5 | 37.7 |
| 4-hard | 6.9 | 7.4 | 7.1 | 7.2 | 3.2 | 8.2 | 2.3 | 42.3 |
| 8-easy | 23.1 | 24.8 | 4.1 | 9.9 | 4.3 | 7.9 | 0.1 | 74.1 |
| 8-normal | 28.6 | 15.0 | 3.7 | 9.6 | 4.4 | 7.0 | 0.2 | 68.4 |
| 8-hard | 21.8 | 16.7 | 5.8 | 8.4 | 3.6 | 7.9 | 0.6 | 64.9 |
| 2-toddler | 9.2 | 20.2 | 2.8 | 2.1 | 12.3 | 16.5 | 5.4 | 68.5 |
| normal+toddler | 3.4 | 10.8 | 5.6 | 5.5 | 12.1 | 17.5 | 6.2 | 61.1 |

## Parts: pick rate and the effect of owning one

Pick rate = bought / times offered. Owning effect = win rate of runs that ended with the part on the line minus runs that didn't (all configs pooled; small samples are noisy). Legendaries are not offered in Sector 1.

| Part | Rarity | Offered | Bought | Pick rate | Runs owning | Win owning | Win not owning | Effect |
|---|---|---|---|---|---|---|---|---|
| Spark Plug | common | 435 | 166 | 38% | 143 | 58% | 34% | 24 pts |
| Lucky Rivet | common | 411 | 215 | 52% | 179 | 56% | 33% | 23 pts |
| Fire Bucket | common | 448 | 103 | 23% | 83 | 45% | 39% | 6 pts |
| Gun Oil | common | 448 | 239 | 53% | 199 | 57% | 32% | 25 pts |
| Cupholder | common | 465 | 157 | 34% | 134 | 47% | 38% | 9 pts |
| Swerve Bell | common | 448 | 85 | 19% | 77 | 52% | 38% | 14 pts |
| Busy Bee | common | 437 | 169 | 39% | 147 | 56% | 35% | 22 pts |
| Pen Pal Antenna | common | 465 | 42 | 9% | 38 | 13% | 41% | -28 pts |
| Scrap Magnet | common | 412 | 47 | 11% | 41 | 27% | 40% | -14 pts |
| Autopilot | common | 479 | 39 | 8% | 37 | 24% | 40% | -16 pts |
| Patch Drone | common | 448 | 74 | 17% | 69 | 46% | 39% | 8 pts |
| Echo Chamber | rare | 149 | 30 | 20% | 30 | 43% | 39% | 4 pts |
| Tuning Fork | rare | 169 | 26 | 15% | 24 | 46% | 39% | 7 pts |
| Hat Trick | rare | 199 | 78 | 39% | 71 | 73% | 35% | 38 pts |
| Hot Streak | rare | 163 | 10 | 6% | 10 | 50% | 39% | 11 pts |
| Hoarder's Pride | rare | 173 | 23 | 13% | 22 | 50% | 39% | 11 pts |
| Fire Drill | rare | 168 | 10 | 6% | 10 | 60% | 39% | 21 pts |
| Close Shave | rare | 194 | 11 | 6% | 11 | 27% | 40% | -12 pts |

## Against the design's targets (§16, the ones that apply to one sector)

The design's targets are for a 4-sector run; for one sector the closest reading is used. "Casual" is read as Easy and "Good" as Normal.

| Measure | Target | Now | |
|---|---|---|---|
| 2 Easy reach the sector 1 boss | 40–60% | 57% | ✅ |
| 2 Normal reach the boss and sometimes beat her (prompt: "sometimes but not always") | win 20–70% | reach 57%, win 42% | ✅ |
| Win rate at 8 vs 2 (Normal) | within ±8 pts | -3 pts | ✅ |
| Losses at the boss | 40–60% of losses | 37% | ❌ |
| Surges with 3+ kinds of power | 40–70% | 76% | ❌ |
| Median overkill | 10–40% | 23% | ✅ |
| Busy time per player in action phases | ≥ 70% | 71% | ✅ |
| No idle stretch > 8 s | (share of crew-runs with one) | 64% | ❌ |
| Hot stations with 2 crew | ≤ 3 at once, 90% of the time | 78% | ❌ |
| Sector length | about 9 min per sector in a 35 min run (prototype plan: about 12 min) | median 5.6 min for wins | |

## What's off, and why
_No notes yet._
