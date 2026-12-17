# Simulation report

Generated 2026-12-17 by `npm run sim` (mockups/src/game/headless.ts): 660 whole Sector 1 runs, 60 per crew config, seeds 1..60, in 12 s.
Every crew member is a bot standing in for a player. Skill profiles are in src/game/bots.ts, every rule number in src/game/sim/tuning.ts.
Run length is game time including the shop and fork (bots shop quickly, so people will take a little longer).

## Headline by crew

| Crew | Runs | Reach boss | Win | Win if reached | Run length, median (p90) | Bites / run | Surges with 3+ kinds | Median overkill | Busy | Longest idle, median | Runs with an idle > 8 s | Hot ≤ 3 (2 crew) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 60 | 53% | 22% | 41% | 4.7 min (6.6) | 0.5 | 63% | 26% | 87% | 5.6 s | 37% | 79% |
| 2-normal | 60 | 67% | 35% | 53% | 5.3 min (7.0) | 0.6 | 62% | 33% | 81% | 21.4 s | 73% | 78% |
| 2-hard | 60 | 62% | 28% | 46% | 5.4 min (7.1) | 0.7 | 54% | 41% | 79% | 12.2 s | 68% | 72% |
| 4-easy | 60 | 78% | 35% | 45% | 5.5 min (6.4) | 0.3 | 91% | 22% | 78% | 14.2 s | 92% | – |
| 4-normal | 60 | 85% | 78% | 92% | 5.4 min (6.6) | 0.1 | 90% | 27% | 76% | 22.7 s | 93% | – |
| 4-hard | 60 | 83% | 70% | 84% | 5.5 min (6.4) | 0.3 | 84% | 42% | 73% | 25.1 s | 100% | – |
| 8-easy | 60 | 35% | 2% | 5% | 3.6 min (5.7) | 0.1 | 95% | 23% | 60% | 24.7 s | 100% | – |
| 8-normal | 60 | 65% | 33% | 51% | 5.3 min (6.6) | 0.1 | 95% | 18% | 57% | 34.0 s | 100% | – |
| 8-hard | 60 | 73% | 58% | 80% | 5.3 min (6.3) | 0.1 | 93% | 9% | 55% | 43.5 s | 100% | – |
| 2-toddler | 60 | 7% | 0% | 0% | 2.5 min (4.7) | 0.5 | 39% | 19% | 89% | 3.8 s | 2% | 60% |
| normal+toddler | 60 | 33% | 10% | 30% | 3.5 min (6.7) | 0.6 | 50% | 25% | 83% | 6.9 s | 37% | 69% |

## Where runs are lost

| Crew | Losses | combat | hazard | ferry | boss | Boss lost to the Devourer (time) |
|---|---|---|---|---|---|---|
| all | 437 | 18% | 31% | 14% | 37% | 6% |
| 2-easy | 47 | 4% | 45% | 11% | 40% | 16% |
| 2-normal | 39 | 5% | 31% | 15% | 49% | 5% |
| 2-hard | 43 | 7% | 23% | 23% | 47% | 15% |
| 4-easy | 39 | 8% | 18% | 8% | 67% | 4% |
| 4-normal | 13 | 15% | 31% | 23% | 31% | 0% |
| 4-hard | 18 | 6% | 22% | 28% | 44% | 0% |
| 8-easy | 59 | 31% | 25% | 10% | 34% | 5% |
| 8-normal | 40 | 33% | 20% | 0% | 48% | 0% |
| 8-hard | 25 | 32% | 16% | 16% | 36% | 0% |
| 2-toddler | 60 | 32% | 47% | 15% | 7% | 0% |
| normal+toddler | 54 | 11% | 43% | 20% | 26% | 7% |

## Stops by type (all crews)

| Stop | Played | Filled the gauge | Mean gauge / target | Mean hull lost | Mean bite when bitten | Mean seconds |
|---|---|---|---|---|---|---|
| combat 1 | 205 | 100% | 1.6 | 9.1 | 3.0 | 43.6 |
| combat 2 | 162 | 99% | 1.3 | 13.7 | 5.0 | 48.0 |
| combat 3 | 142 | 99% | 1.3 | 16.7 | 10.5 | 56.7 |
| hazard 1 | 206 | 93% | 1.4 | 19.2 | 11.5 | 56.8 |
| hazard 2 | 137 | 80% | 1.1 | 24.0 | 10.3 | 69.7 |
| hazard 3 | 107 | 84% | 1.2 | 25.1 | 14.4 | 76.6 |
| ferry 1 | 216 | 86% | 1.3 | 8.0 | 13.5 | 63.0 |
| ferry 2 | 208 | 63% | 1.0 | 11.0 | 13.6 | 76.1 |
| ferry 3 | 149 | 58% | 1.0 | 9.2 | 11.1 | 83.6 |
| boss | 385 | 58% | 0.8 | 20.4 | – | 98.6 |

Boss: reached in 385 runs, beaten in 223; on a loss she had 54% HP left on average.

## Win rate at 8 crew vs 2 crew (same skill)

| Skill | 2 crew | 4 crew | 8 crew | 8 minus 2 |
|---|---|---|---|---|
| easy | 22% | 35% | 2% | -20 pts |
| normal | 35% | 78% | 33% | -2 pts |
| hard | 28% | 70% | 58% | 30 pts |

## Busy time per crew member (action phases)

Mean share of stop and boss time spent working, carrying, walking to a job or on a hot station; and the longest idle stretch (median over runs).

| Crew | Busy by slot | Longest idle by slot (median s) |
|---|---|---|
| 2-easy | 87% · 87% | 3.7 · 3.7 |
| 2-normal | 81% · 81% | 8.9 · 6.6 |
| 2-hard | 79% · 79% | 10.4 · 6.8 |
| 4-easy | 79% · 79% · 78% · 78% | 8.1 · 8.6 · 8.3 · 9.1 |
| 4-normal | 75% · 78% · 75% · 75% | 13.3 · 9.2 · 10.1 · 10.1 |
| 4-hard | 73% · 75% · 71% · 71% | 12.5 · 11.4 · 14.8 · 11.6 |
| 8-easy | 60% · 64% · 62% · 60% · 58% · 58% · 58% · 59% | 13.4 · 13.3 · 12.0 · 15.3 · 12.9 · 14.0 · 14.9 · 15.1 |
| 8-normal | 57% · 63% · 60% · 58% · 55% · 54% · 54% · 55% | 19.1 · 15.8 · 16.0 · 19.3 · 19.7 · 19.2 · 20.5 · 20.1 |
| 8-hard | 56% · 64% · 57% · 56% · 53% · 50% · 49% · 52% | 18.7 · 16.6 · 21.0 · 22.0 · 21.5 · 26.6 · 27.1 · 22.2 |
| 2-toddler | 90% · 88% | 2.6 · 2.8 |
| normal+toddler | 79% · 87% | 4.2 · 5.1 |

## Power made, by kind (share of all base power)

| Crew | hit | dodge | repair | delivery | tune | catch | clutch |
|---|---|---|---|---|---|---|---|
| 2-easy | 38% | 4% | 23% | 20% | 14% | 0% | 1% |
| 2-normal | 42% | 7% | 19% | 17% | 13% | 0% | 1% |
| 2-hard | 38% | 10% | 21% | 17% | 13% | 0% | 1% |
| 4-easy | 48% | 2% | 20% | 21% | 8% | 0% | 1% |
| 4-normal | 51% | 3% | 19% | 19% | 8% | 0% | 1% |
| 4-hard | 47% | 4% | 19% | 21% | 8% | 0% | 1% |
| 8-easy | 41% | 1% | 28% | 24% | 6% | 0% | 0% |
| 8-normal | 49% | 2% | 24% | 18% | 6% | 0% | 1% |
| 8-hard | 48% | 3% | 23% | 19% | 6% | 0% | 1% |
| 2-toddler | 30% | 1% | 33% | 20% | 16% | 0% | 0% |
| normal+toddler | 36% | 9% | 22% | 18% | 14% | 0% | 0% |

## Hull lost per run, by cause

| Crew | shot | rock | gnaw | moth | fire | breach | bite | total |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 4.3 | 22.3 | 3.6 | 10.9 | 8.6 | 15.3 | 5.4 | 70.4 |
| 2-normal | 3.0 | 11.2 | 5.6 | 6.8 | 9.8 | 14.6 | 7.2 | 58.2 |
| 2-hard | 3.6 | 4.8 | 7.8 | 2.1 | 11.3 | 19.3 | 10.7 | 59.6 |
| 4-easy | 9.0 | 17.2 | 5.1 | 19.5 | 5.4 | 10.7 | 2.8 | 69.8 |
| 4-normal | 6.9 | 11.0 | 4.9 | 5.3 | 4.3 | 7.4 | 1.2 | 41.1 |
| 4-hard | 6.2 | 6.9 | 7.4 | 4.2 | 4.5 | 9.7 | 3.0 | 42.0 |
| 8-easy | 23.1 | 23.7 | 7.1 | 8.2 | 3.8 | 10.0 | 0.8 | 76.8 |
| 8-normal | 28.3 | 16.5 | 3.9 | 7.9 | 4.4 | 7.6 | 0.9 | 69.5 |
| 8-hard | 24.1 | 14.5 | 5.0 | 6.7 | 4.0 | 7.9 | 0.6 | 62.7 |
| 2-toddler | 12.8 | 17.0 | 2.3 | 1.3 | 11.9 | 16.4 | 6.7 | 68.4 |
| normal+toddler | 3.2 | 10.0 | 6.5 | 2.7 | 11.8 | 19.4 | 9.3 | 62.8 |

## Parts: pick rate and the effect of owning one

Pick rate = bought / times offered. Owning effect = win rate of runs that ended with the part on the line minus runs that didn't (all configs pooled; small samples are noisy). Legendaries are not offered in Sector 1.

| Part | Rarity | Offered | Bought | Pick rate | Runs owning | Win owning | Win not owning | Effect |
|---|---|---|---|---|---|---|---|---|
| Spark Plug | common | 436 | 148 | 34% | 134 | 51% | 29% | 21 pts |
| Lucky Rivet | common | 422 | 224 | 53% | 187 | 57% | 25% | 32 pts |
| Fire Bucket | common | 441 | 83 | 19% | 74 | 39% | 33% | 6 pts |
| Gun Oil | common | 421 | 216 | 51% | 181 | 49% | 28% | 21 pts |
| Cupholder | common | 441 | 130 | 29% | 119 | 41% | 32% | 9 pts |
| Swerve Bell | common | 394 | 74 | 19% | 63 | 21% | 35% | -15 pts |
| Busy Bee | common | 449 | 181 | 40% | 157 | 54% | 27% | 27 pts |
| Pen Pal Antenna | common | 451 | 35 | 8% | 35 | 29% | 34% | -6 pts |
| Scrap Magnet | common | 444 | 32 | 7% | 30 | 27% | 34% | -7 pts |
| Autopilot | common | 448 | 36 | 8% | 33 | 18% | 35% | -16 pts |
| Patch Drone | common | 423 | 55 | 13% | 55 | 31% | 34% | -3 pts |
| Echo Chamber | rare | 170 | 40 | 24% | 40 | 50% | 33% | 17 pts |
| Tuning Fork | rare | 160 | 17 | 11% | 17 | 47% | 33% | 14 pts |
| Hat Trick | rare | 178 | 51 | 29% | 49 | 63% | 31% | 32 pts |
| Hot Streak | rare | 170 | 8 | 5% | 8 | 0% | 34% | -34 pts |
| Hoarder's Pride | rare | 158 | 11 | 7% | 11 | 45% | 34% | 12 pts |
| Fire Drill | rare | 151 | 8 | 5% | 8 | 25% | 34% | -9 pts |
| Close Shave | rare | 147 | 7 | 5% | 7 | 43% | 34% | 9 pts |

## Against the design's targets (§16, the ones that apply to one sector)

The design's targets are for a 4-sector run; for one sector the closest reading is used. "Casual" is read as Easy and "Good" as Normal.

| Measure | Target | Now | |
|---|---|---|---|
| 2 Easy reach the sector 1 boss | 40–60% | 53% | ✅ |
| 2 Normal reach the boss and sometimes beat her (prompt: "sometimes but not always") | win 20–70% | reach 67%, win 35% | ✅ |
| Win rate at 8 vs 2 (Normal) | within ±8 pts | -2 pts | ✅ |
| Losses at the boss | 40–60% of losses | 37% | ❌ |
| Surges with 3+ kinds of power | 40–70% | 75% | ❌ |
| Median overkill | 10–40% | 23% | ✅ |
| Busy time per player in action phases | ≥ 70% | 68% | ❌ |
| No idle stretch > 8 s | (share of crew-runs with one) | 71% | ❌ |
| Hot stations with 2 crew | ≤ 3 at once, 90% of the time | 76% | ❌ |
| Sector length | about 9 min per sector in a 35 min run (prototype plan: about 12 min) | median 5.8 min for wins | |

## What's off, and why
_No notes yet._
