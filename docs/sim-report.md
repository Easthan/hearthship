# Simulation report

Generated 2026-12-17 by `npm run sim` (mockups/src/game/headless.ts): 2200 whole Sector 1 runs, 200 per crew config, seeds 1..200, in 35 s.
Every crew member is a bot standing in for a player. Skill profiles are in src/game/bots.ts, every rule number in src/game/sim/tuning.ts.
Run length is game time including the shop and fork (bots shop quickly, so people will take a little longer).

## Headline by crew

| Crew | Runs | Reach boss | Win | Win if reached | Run length, median (p90) | Bites / run | Surges with 3+ kinds | Median overkill | Busy | Longest idle, median | Runs with an idle > 8 s | Hot ≤ 3 (2 crew) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 200 | 46% | 20% | 42% | 4.7 min (6.6) | 0.1 | 66% | 21% | 90% | 3.8 s | 9% | 79% |
| 2-normal | 200 | 57% | 39% | 68% | 5.4 min (7.0) | 0.2 | 65% | 35% | 85% | 5.5 s | 19% | 79% |
| 2-hard | 200 | 62% | 30% | 48% | 5.9 min (7.4) | 0.2 | 58% | 44% | 82% | 6.5 s | 28% | 77% |
| 4-easy | 200 | 57% | 18% | 31% | 5.3 min (7.1) | 0.1 | 90% | 15% | 81% | 11.1 s | 81% | – |
| 4-normal | 200 | 79% | 65% | 82% | 6.1 min (7.4) | 0.1 | 90% | 31% | 78% | 15.7 s | 96% | – |
| 4-hard | 200 | 85% | 71% | 83% | 6.0 min (7.0) | 0.1 | 89% | 40% | 77% | 16.8 s | 95% | – |
| 8-easy | 200 | 23% | 4% | 18% | 2.8 min (6.3) | 0.0 | 97% | 16% | 62% | 21.5 s | 100% | – |
| 8-normal | 200 | 63% | 37% | 59% | 5.6 min (7.2) | 0.0 | 95% | 20% | 59% | 31.6 s | 100% | – |
| 8-hard | 200 | 62% | 46% | 74% | 5.3 min (6.6) | 0.0 | 95% | 12% | 58% | 36.8 s | 100% | – |
| 2-toddler | 200 | 6% | 0% | 0% | 2.4 min (5.0) | 0.2 | 39% | 22% | 90% | 3.5 s | 6% | 59% |
| normal+toddler | 200 | 30% | 14% | 49% | 3.2 min (7.2) | 0.3 | 51% | 19% | 85% | 4.5 s | 12% | 67% |

## Where runs are lost

| Crew | Losses | combat | hazard | ferry | boss | Boss lost to the Devourer (time) |
|---|---|---|---|---|---|---|
| all | 1515 | 20% | 36% | 15% | 30% | 3% |
| 2-easy | 161 | 3% | 52% | 12% | 33% | 9% |
| 2-normal | 122 | 11% | 33% | 25% | 30% | 0% |
| 2-hard | 140 | 10% | 22% | 22% | 46% | 3% |
| 4-easy | 164 | 5% | 32% | 15% | 48% | 5% |
| 4-normal | 71 | 8% | 23% | 30% | 39% | 0% |
| 4-hard | 59 | 15% | 14% | 24% | 47% | 4% |
| 8-easy | 192 | 45% | 32% | 4% | 19% | 0% |
| 8-normal | 126 | 40% | 13% | 6% | 41% | 0% |
| 8-hard | 109 | 37% | 22% | 12% | 29% | 0% |
| 2-toddler | 200 | 26% | 59% | 10% | 6% | 0% |
| normal+toddler | 171 | 8% | 53% | 22% | 18% | 3% |

## Stops by type (all crews)

| Stop | Played | Filled the gauge | Mean gauge / target | Mean hull lost | Mean bite when bitten | Mean seconds |
|---|---|---|---|---|---|---|
| combat 1 | 639 | 100% | 1.5 | 9.9 | – | 49.2 |
| combat 2 | 554 | 100% | 1.3 | 14.6 | 10.5 | 57.6 |
| combat 3 | 424 | 99% | 1.3 | 16.6 | 10.0 | 65.1 |
| hazard 1 | 627 | 96% | 1.3 | 20.9 | 10.4 | 63.7 |
| hazard 2 | 414 | 92% | 1.2 | 22.5 | 9.5 | 78.3 |
| hazard 3 | 333 | 91% | 1.2 | 24.4 | 8.0 | 87.7 |
| ferry 1 | 729 | 97% | 1.4 | 5.4 | 8.9 | 73.1 |
| ferry 2 | 559 | 87% | 1.2 | 7.5 | 11.3 | 89.0 |
| ferry 3 | 395 | 80% | 1.2 | 7.1 | 9.9 | 99.8 |
| boss | 1137 | 60% | 0.8 | 21.4 | – | 98.8 |

Boss: reached in 1137 runs, beaten in 685; on a loss she had 56% HP left on average.

## Win rate at 8 crew vs 2 crew (same skill)

| Skill | 2 crew | 4 crew | 8 crew | 8 minus 2 |
|---|---|---|---|---|
| easy | 20% | 18% | 4% | -15 pts |
| normal | 39% | 65% | 37% | -2 pts |
| hard | 30% | 71% | 46% | 16 pts |

## Busy time per crew member (action phases)

Mean share of stop and boss time spent working, carrying, walking to a job or on a hot station; and the longest idle stretch (median over runs).

| Crew | Busy by slot | Longest idle by slot (median s) |
|---|---|---|
| 2-easy | 90% · 89% | 3.0 · 2.9 |
| 2-normal | 86% · 84% | 4.0 · 4.2 |
| 2-hard | 83% · 82% | 4.7 · 5.3 |
| 4-easy | 81% · 82% · 81% · 81% | 7.1 · 6.6 · 7.5 · 7.9 |
| 4-normal | 78% · 79% · 78% · 77% | 9.4 · 9.3 · 9.9 · 10.3 |
| 4-hard | 78% · 78% · 76% · 77% | 9.7 · 10.0 · 10.7 · 10.3 |
| 8-easy | 63% · 66% · 62% · 61% · 62% · 60% · 59% · 60% | 12.9 · 10.7 · 11.8 · 13.7 · 12.4 · 13.8 · 13.4 · 13.0 |
| 8-normal | 60% · 64% · 61% · 59% · 58% · 57% · 56% · 56% | 16.9 · 15.7 · 17.2 · 18.3 · 17.9 · 18.6 · 19.4 · 19.8 |
| 8-hard | 61% · 65% · 60% · 60% · 56% · 53% · 52% · 54% | 17.9 · 15.8 · 18.0 · 20.8 · 20.5 · 23.4 · 22.3 · 22.6 |
| 2-toddler | 91% · 90% | 2.7 · 2.8 |
| normal+toddler | 82% · 88% | 2.9 · 4.3 |

## Power made, by kind (share of all base power)

| Crew | hit | dodge | repair | delivery | tune | catch | clutch |
|---|---|---|---|---|---|---|---|
| 2-easy | 38% | 4% | 23% | 21% | 14% | 0% | 1% |
| 2-normal | 40% | 7% | 19% | 19% | 14% | 0% | 1% |
| 2-hard | 39% | 9% | 18% | 20% | 13% | 0% | 1% |
| 4-easy | 43% | 2% | 22% | 24% | 8% | 0% | 0% |
| 4-normal | 48% | 3% | 19% | 23% | 8% | 0% | 1% |
| 4-hard | 47% | 3% | 19% | 23% | 8% | 0% | 1% |
| 8-easy | 40% | 1% | 26% | 26% | 6% | 0% | 0% |
| 8-normal | 45% | 2% | 23% | 23% | 6% | 0% | 1% |
| 8-hard | 44% | 3% | 24% | 23% | 6% | 0% | 1% |
| 2-toddler | 26% | 1% | 35% | 22% | 17% | 0% | 0% |
| normal+toddler | 35% | 10% | 22% | 18% | 14% | 0% | 0% |

## Hull lost per run, by cause

| Crew | shot | rock | gnaw | moth | fire | breach | bite | total |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 5.5 | 22.8 | 3.5 | 9.1 | 8.5 | 16.3 | 0.8 | 66.4 |
| 2-normal | 3.6 | 12.5 | 7.7 | 4.6 | 7.8 | 17.6 | 1.6 | 55.4 |
| 2-hard | 3.9 | 7.0 | 9.0 | 4.8 | 10.6 | 19.2 | 2.6 | 56.9 |
| 4-easy | 10.0 | 21.8 | 7.2 | 12.8 | 5.6 | 13.8 | 0.6 | 71.7 |
| 4-normal | 7.5 | 12.6 | 8.8 | 5.6 | 4.7 | 10.3 | 1.5 | 51.0 |
| 4-hard | 8.3 | 8.7 | 7.1 | 5.6 | 4.3 | 8.7 | 0.6 | 43.2 |
| 8-easy | 29.8 | 23.1 | 3.0 | 6.5 | 4.4 | 6.8 | 0.1 | 73.6 |
| 8-normal | 28.2 | 17.3 | 5.5 | 8.3 | 4.7 | 8.5 | 0.1 | 72.5 |
| 8-hard | 24.9 | 16.3 | 5.8 | 7.2 | 3.7 | 7.5 | 0.1 | 65.6 |
| 2-toddler | 10.7 | 19.9 | 2.9 | 1.2 | 11.8 | 18.3 | 2.5 | 67.3 |
| normal+toddler | 4.4 | 12.5 | 5.8 | 3.0 | 14.2 | 21.3 | 3.0 | 64.1 |

## Parts: pick rate and the effect of owning one

Pick rate = bought / times offered. Owning effect = win rate of runs that ended with the part on the line minus runs that didn't (all configs pooled; small samples are noisy). Legendaries are not offered in Sector 1.

| Part | Rarity | Offered | Bought | Pick rate | Runs owning | Win owning | Win not owning | Effect |
|---|---|---|---|---|---|---|---|---|
| Spark Plug | common | 1289 | 527 | 41% | 439 | 41% | 29% | 13 pts |
| Lucky Rivet | common | 1279 | 761 | 59% | 607 | 48% | 25% | 24 pts |
| Fire Bucket | common | 1355 | 302 | 22% | 257 | 37% | 30% | 7 pts |
| Gun Oil | common | 1307 | 794 | 61% | 613 | 49% | 24% | 25 pts |
| Cupholder | common | 1349 | 488 | 36% | 406 | 41% | 29% | 12 pts |
| Swerve Bell | common | 1290 | 274 | 21% | 231 | 26% | 32% | -6 pts |
| Busy Bee | common | 1356 | 621 | 46% | 524 | 49% | 26% | 24 pts |
| Pen Pal Antenna | common | 1315 | 127 | 10% | 117 | 11% | 32% | -21 pts |
| Scrap Magnet | common | 1345 | 157 | 12% | 145 | 22% | 32% | -10 pts |
| Autopilot | common | 1339 | 173 | 13% | 165 | 24% | 32% | -8 pts |
| Patch Drone | common | 1397 | 272 | 19% | 249 | 37% | 30% | 7 pts |
| Echo Chamber | rare | 540 | 155 | 29% | 151 | 50% | 30% | 20 pts |
| Tuning Fork | rare | 562 | 107 | 19% | 103 | 40% | 31% | 9 pts |
| Hat Trick | rare | 525 | 220 | 42% | 212 | 61% | 28% | 33 pts |
| Hot Streak | rare | 529 | 51 | 10% | 51 | 22% | 31% | -10 pts |
| Hoarder's Pride | rare | 487 | 62 | 13% | 62 | 47% | 31% | 16 pts |
| Fire Drill | rare | 510 | 49 | 10% | 48 | 25% | 31% | -6 pts |
| Close Shave | rare | 553 | 35 | 6% | 35 | 17% | 31% | -14 pts |

## Against the design's targets (§16, the ones that apply to one sector)

The design's targets are for a 4-sector run; for one sector the closest reading is used. "Casual" is read as Easy and "Good" as Normal.

| Measure | Target | Now | |
|---|---|---|---|
| 2 Easy reach the sector 1 boss | 40–60% | 46% | ✅ |
| 2 Normal reach the boss and sometimes beat her (prompt: "sometimes but not always") | win 20–70% | reach 57%, win 39% | ✅ |
| Win rate at 8 vs 2 (Normal) | within ±8 pts | -2 pts | ✅ |
| Losses at the boss | 40–60% of losses | 30% | ❌ |
| Surges with 3+ kinds of power | 40–70% | 77% | ❌ |
| Median overkill | 10–40% | 24% | ✅ |
| Busy time per player in action phases | ≥ 70% | 70% | ✅ |
| No idle stretch > 8 s | (share of crew-runs with one) | 64% | ❌ |
| Hot stations with 2 crew | ≤ 3 at once, 90% of the time | 78% | ❌ |
| Sector length | about 9 min per sector in a 35 min run (prototype plan: about 12 min) | median 6.3 min for wins | |

## What's off, and why
Written after the 17 Dec tuning pass (200 runs per crew). The numbers above may drift from these notes as tuning changes.

**Where the balance is now.** 2 Normal bots reach the boss a bit over half the time and win about 4 runs in 10; 2 Easy reach her about half the time and win 1 in 5; two toddlers almost never get there. 8 Normal wins about as often as 2 Normal, which is the target, but **4 crew is the easy spot (about 65–70% wins)**: the crew-factor table in `tuning.ts` (`CREW_FACTOR`) is flat-ish between 2 and 8 and should get one more push at 3–5.

**Changes from the design's numbers, and why.**
- *Breaches leak 0.2 hull/s, not 1.* At 1/s with a 60-hull ship a single unnoticed breach ended runs; bots (and probably people) can't keep up while flying through rocks.
- *Boss HP 2000, not 800,* and her attacks come every 9.5 s, not 8. At 800 a 4-crew beat her in about a minute; now the fight lasts about 1.5 min.
- *Crew factor is a table, not 1 + 0.15 per extra player.* Bigger crews make far more power than 15% per head (more hands on more stations), so 8 crew needs about 2.6× the 2-crew target, not 1.9×.
- *Hits from outside land softer for small crews* (`threatDamage`: 0.85× at 2 crew, 1.3× at 8). Without it 2 crew lost almost every hazard stop.
- *Targets ×1.3 and stop clocks 95/105/115 s* (design 75/80/90): runs were 4.5 min a sector; now about 6.
- *Three part slots* on the power line, not two, so the shop has somewhere to put things in a one-sector run.

**What's off.**
- **Big crews stand around.** 8 crew: about 60% busy and every run has someone idle for more than 8 s (median 30 s+). There are only so many stations, and the director's extra shorts and pods for big crews only help a bit. This needs design, not tuning: more parallel jobs (a second gun, a cargo hold, the lounge), or stations that want two people.
- **Hazard stops are the killers for small crews** (a third of 2-crew losses; about 20–25 hull per hazard stop). One person flies, the other runs between fires and breaches, and the gun sits empty. Rocks need to be fewer and bigger-telegraphed, or shooting rocks should be the main way through.
- **8 crews die to shots.** Raiders' fire scales with crew (more raiders, harder hits) and one nose gun can't keep up; about 25–30 hull a run from shots at 8 crew.
- **Losses at the boss are about 30%,** below the 40–60% the design wants: stops still kill too many runs first.
- **3+ kind surges are too common for 4+ crews (about 90%).** Lots of hands make every kind at once; for 2 crew it's about 65% (in range). A bigger boost gap between 2 and 3 kinds, or a stricter "kind" rule (2 beads of a kind to count), would fix it.
- **Hot stations with 2 crew:** about 78% of the time 3 or fewer are hot (target 90%). Damage counts as hot, and fires spread.
- **Hard bots lose more than Normal at 2 crew.** They stay longer to overcharge and get bitten or burnt; the leave-the-stop rule in `bots.ts` (`wantsToLeave`) is the place to fix it.
- **Parts:** Pen Pal Antenna, Close Shave, Hot Streak, Scrap Magnet and Autopilot look weak (owning them goes with losing, though bots pick them rarely, so samples are small). Bots buy by a simple value table (`partValue`), so pick rates say more about the bots than about the parts.
- **Not built yet:** Catch power (floating scrap at the airlock, §6.1) never happens, so surges are made from six kinds. Legendaries aren't offered in Sector 1. Ferry passengers are simplified (one want, a snack); no lounge.
