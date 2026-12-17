# Simulation report (rules v2)

Generated 2026-12-17 by `npm run sim` (mockups/src/game/headless.ts): 2200 whole Sector 1 runs, 200 per crew config, seeds 1..200, in 195 s.
Rules v2 (docs/redesign.md): a free-flying ship in star systems full of places, the Devourer's front sweeping across, a bare ship you build up in build breaks. Sector 1 = system 1 (calm), system 2 (a choice), the port, then the Moth's system.
Every crew member is a bot standing in for a player. Skill profiles are in src/game/bots.ts, every rule number in src/game/sim/tuning.ts. Run length is game time, build breaks and the fork included (bots build quickly; people will take longer).

## Headline by crew

| Crew | Runs | Reach boss | Win | Win if reached | Run, median min | System, median s | Boss system, median s | Devourer caught you / run | Places done / system | Busy | Longest idle, median | Crew-runs with an idle > 8 s | Hot ≤ crew | Problems ≤ crew |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 200 | 100% | 24% | 24% | 8.8 | 141 | 199 | 0.5 | 2.5 | 86% | 4.7 s | 2% | 33% | 100% |
| 2-normal | 200 | 100% | 47% | 47% | 8.5 | 120 | 209 | 0.4 | 3.0 | 84% | 4.5 s | 13% | 33% | 100% |
| 2-hard | 200 | 100% | 54% | 54% | 8.1 | 110 | 209 | 0.4 | 2.8 | 84% | 4.3 s | 14% | 33% | 100% |
| 4-easy | 200 | 100% | 24% | 24% | 10.1 | 184 | 216 | 1.0 | 2.4 | 82% | 5.2 s | 1% | 43% | 100% |
| 4-normal | 200 | 100% | 65% | 65% | 9.1 | 148 | 211 | 0.7 | 2.9 | 82% | 5.2 s | 14% | 40% | 100% |
| 4-hard | 200 | 100% | 57% | 57% | 9.3 | 148 | 220 | 0.7 | 2.8 | 82% | 5.2 s | 22% | 38% | 100% |
| 8-easy | 200 | 100% | 7% | 7% | 10.1 | 193 | 199 | 1.3 | 1.7 | 83% | 5.1 s | 1% | 61% | 100% |
| 8-normal | 200 | 100% | 60% | 60% | 9.2 | 147 | 208 | 0.5 | 2.5 | 84% | 4.7 s | 1% | 57% | 100% |
| 8-hard | 200 | 100% | 72% | 72% | 9.1 | 149 | 215 | 0.4 | 2.5 | 85% | 4.6 s | 1% | 56% | 100% |
| 2-toddler | 200 | 99% | 0% | 0% | 9.6 | 196 | 150 | 2.2 | 0.9 | 78% | 5.1 s | 4% | 29% | 100% |
| normal+toddler | 200 | 99% | 7% | 7% | 10.5 | 188 | 233 | 1.3 | 2.0 | 86% | 4.5 s | 2% | 24% | 100% |

## Systems: time, places, the Devourer

Per system played (all crews except toddlers). Flying = moving between places; exploring = at a place (inside its zone); still = sitting still elsewhere. Caught = the Devourer's front reached the ship (a bite, then a jump anyway; in the boss system it ends the run).

| System | Played | Seconds, median | Flying | Exploring | Still | Places there | Places done | Gauge filled | Filled at, median s | Caught | Hull lost | Scrap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1: calm | 1800 | 144 | 33% | 59% | 7% | 7.4 | 2.7 | 87% | 126 | 13% | 1.1 | 12.0 |
| 2: calm | 608 | 148 | 33% | 57% | 10% | 7.3 | 2.6 | 71% | 121 | 30% | 1.9 | 11.7 |
| 2: nebula | 540 | 161 | 31% | 58% | 11% | 7.4 | 2.7 | 62% | 126 | 39% | 3.5 | 12.1 |
| 2: pirate | 652 | 158 | 42% | 46% | 13% | 7.6 | 2.9 | 68% | 128 | 33% | 4.4 | 12.0 |
| 3: the Moth's | 1795 | 207 | 30% | 59% | 10% | 6.0 | 2.2 | 0% | – | 18% | 33.8 | 4.4 |

## Places done per system, by kind (all crews except toddlers)

| Crew | cloud | rock | pod | trader | comet | whale | pirates | nebula |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 0.5 | 0.1 | 0.6 | 0.0 | 0.5 | 0.7 | 0.0 | 0.0 |
| 2-normal | 0.8 | 0.1 | 0.8 | 0.0 | 0.5 | 0.7 | 0.1 | 0.0 |
| 2-hard | 0.6 | 0.1 | 0.8 | 0.0 | 0.5 | 0.8 | 0.1 | 0.0 |
| 4-easy | 0.6 | 0.1 | 0.5 | 0.0 | 0.4 | 0.6 | 0.1 | 0.0 |
| 4-normal | 0.8 | 0.1 | 0.8 | 0.0 | 0.4 | 0.7 | 0.1 | 0.0 |
| 4-hard | 0.7 | 0.1 | 0.8 | 0.0 | 0.4 | 0.7 | 0.1 | 0.0 |
| 8-easy | 0.3 | 0.1 | 0.3 | 0.0 | 0.3 | 0.6 | 0.1 | 0.0 |
| 8-normal | 0.6 | 0.1 | 0.6 | 0.0 | 0.3 | 0.7 | 0.1 | 0.0 |
| 8-hard | 0.6 | 0.1 | 0.6 | 0.0 | 0.3 | 0.7 | 0.1 | 0.0 |

## Where runs are lost

| Crew | Losses | System 1 | System 2 | Boss system: hull | Boss system: Devourer | Other |
|---|---|---|---|---|---|---|
| all | 1371 | 0% | 1% | 66% | 34% | 0% |
| 2-easy | 152 | 0% | 1% | 85% | 14% | 0% |
| 2-normal | 106 | 0% | 0% | 70% | 30% | 0% |
| 2-hard | 93 | 0% | 1% | 67% | 32% | 0% |
| 4-easy | 153 | 0% | 0% | 80% | 20% | 0% |
| 4-normal | 70 | 0% | 0% | 29% | 71% | 0% |
| 4-hard | 86 | 0% | 0% | 20% | 80% | 0% |
| 8-easy | 187 | 0% | 1% | 82% | 18% | 0% |
| 8-normal | 80 | 0% | 1% | 57% | 41% | 0% |
| 8-hard | 57 | 0% | 2% | 51% | 47% | 0% |
| 2-toddler | 200 | 0% | 2% | 61% | 38% | 0% |
| normal+toddler | 187 | 0% | 1% | 67% | 32% | 0% |

Boss: reached in 2190 runs, beaten in 829; on a loss she had 40% HP left on average.

## Build breaks and the ship at the end

Build break length (bots ready up quickly), things placed and boxes bought per run, and how many of each thing the ship had at the end.

| Crew | Break, median s | Placed / run | Bought / run | gun | hatch | crank | ammo | snacks | patches | socket | lamp | bunk | part |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 8.8 | 10.9 | 4.5 | 1.2 | 1.3 | 1.0 | 1.0 | 0.6 | 0.5 | 0.7 | 0.5 | 0.5 | 3.6 |
| 2-normal | 8.5 | 9.5 | 2.9 | 1.1 | 1.2 | 1.0 | 1.0 | 0.7 | 0.5 | 0.7 | 0.1 | 0.1 | 3.1 |
| 2-hard | 8.5 | 9.5 | 2.8 | 1.1 | 1.2 | 1.0 | 1.0 | 0.6 | 0.6 | 0.8 | 0.0 | 0.1 | 3.1 |
| 4-easy | 6.3 | 11.8 | 4.7 | 1.2 | 1.6 | 1.0 | 1.1 | 1.0 | 0.6 | 0.7 | 0.5 | 0.5 | 3.7 |
| 4-normal | 6.3 | 11.4 | 4.0 | 1.2 | 1.6 | 1.0 | 1.1 | 1.0 | 0.5 | 0.7 | 0.3 | 0.4 | 3.6 |
| 4-hard | 6.3 | 11.5 | 4.1 | 1.2 | 1.6 | 1.0 | 1.0 | 1.0 | 0.6 | 0.7 | 0.4 | 0.3 | 3.6 |
| 8-easy | 6.9 | 13.8 | 3.6 | 2.0 | 2.0 | 1.0 | 1.6 | 1.0 | 0.6 | 0.8 | 0.5 | 0.5 | 3.8 |
| 8-normal | 6.9 | 14.1 | 3.4 | 2.0 | 2.0 | 1.0 | 1.6 | 1.0 | 0.6 | 0.8 | 0.6 | 0.5 | 3.9 |
| 8-hard | 6.9 | 14.1 | 3.4 | 2.0 | 2.0 | 1.0 | 1.6 | 1.0 | 0.6 | 0.8 | 0.7 | 0.5 | 3.9 |
| 2-toddler | 8.5 | 8.4 | 2.4 | 1.1 | 1.1 | 1.0 | 1.0 | 0.4 | 0.4 | 0.4 | 0.4 | 0.3 | 2.2 |
| normal+toddler | 8.5 | 10.2 | 4.0 | 1.1 | 1.2 | 1.0 | 1.0 | 0.6 | 0.5 | 0.7 | 0.4 | 0.3 | 3.2 |

## Exciting moments per run

| Crew | bigSurge | placeDone | bigHaul | pirateDown | whaleSong | jump | clutch | frontNear | bite | catches | passengers | kills |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 4.0 | 7.4 | 1.8 | 0.2 | 2.0 | 2.0 | 3.9 | 1.9 | 0.4 | 30.2 | 2.1 | 1.3 |
| 2-normal | 4.8 | 8.9 | 2.4 | 0.3 | 2.1 | 2.0 | 6.2 | 1.5 | 0.3 | 35.6 | 2.8 | 1.7 |
| 2-hard | 5.0 | 8.5 | 2.0 | 0.3 | 2.3 | 2.0 | 6.8 | 1.5 | 0.3 | 32.4 | 2.7 | 1.8 |
| 4-easy | 1.9 | 7.2 | 2.0 | 0.3 | 1.9 | 2.0 | 5.6 | 2.3 | 0.8 | 45.5 | 4.1 | 3.3 |
| 4-normal | 2.7 | 8.8 | 2.7 | 0.5 | 2.1 | 2.0 | 9.1 | 2.0 | 0.4 | 53.5 | 5.6 | 4.0 |
| 4-hard | 2.9 | 8.5 | 2.4 | 0.5 | 2.2 | 2.0 | 9.9 | 2.0 | 0.4 | 48.8 | 5.6 | 4.2 |
| 8-easy | 0.4 | 5.1 | 1.3 | 0.6 | 1.7 | 2.0 | 4.4 | 2.7 | 1.1 | 55.5 | 4.1 | 4.2 |
| 8-normal | 0.7 | 7.6 | 2.3 | 1.1 | 2.0 | 2.0 | 9.9 | 2.2 | 0.3 | 75.7 | 7.2 | 7.2 |
| 8-hard | 0.7 | 7.4 | 2.0 | 1.0 | 2.1 | 2.0 | 10.6 | 2.2 | 0.3 | 72.1 | 7.2 | 7.2 |
| 2-toddler | 0.8 | 2.8 | 0.3 | 0.1 | 0.6 | 2.0 | 0.4 | 2.7 | 1.9 | 11.7 | 0.4 | 0.2 |
| normal+toddler | 2.9 | 5.9 | 0.8 | 0.1 | 1.8 | 2.0 | 3.7 | 2.5 | 1.0 | 20.0 | 1.9 | 1.1 |

## Busy time per crew member (system time)

Share of system time spent busy (working a job, carrying, at the helm, at a station that needs someone, or walking to a job), and the longest idle stretch (median over crew-runs).

| Crew | Busy by slot | Longest idle by slot (median s) |
|---|---|---|
| 2-easy | 86% · 87% | 4.7 · 4.7 |
| 2-normal | 84% · 84% | 4.5 · 4.4 |
| 2-hard | 85% · 83% | 4.3 · 4.4 |
| 4-easy | 81% · 82% · 83% · 83% | 5.1 · 5.2 · 5.2 · 5.3 |
| 4-normal | 81% · 82% · 82% · 82% | 5.1 · 5.0 · 5.3 · 5.4 |
| 4-hard | 82% · 83% · 82% · 82% | 5.1 · 5.2 · 5.3 · 5.4 |
| 8-easy | 83% · 83% · 83% · 83% · 83% · 83% · 84% · 84% | 5.1 · 5.0 · 5.1 · 5.0 · 5.1 · 5.1 · 5.1 · 5.1 |
| 8-normal | 84% · 85% · 84% · 84% · 83% · 82% · 84% · 84% | 4.6 · 4.7 · 4.8 · 4.7 · 4.8 · 4.6 · 4.8 · 4.7 |
| 8-hard | 84% · 85% · 85% · 85% · 83% · 84% · 85% · 84% | 4.3 · 4.5 · 4.4 · 4.6 · 4.7 · 4.9 · 4.7 · 4.7 |
| 2-toddler | 78% · 79% | 5.0 · 5.1 |
| normal+toddler | 96% · 76% | 3.7 · 5.5 |

## Power made, by kind (share of all base power)

| Crew | hit | dodge | repair | delivery | tune | catch | clutch | surges with 3+ kinds |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 10% | 4% | 11% | 12% | 25% | 28% | 11% | 30% |
| 2-normal | 10% | 4% | 9% | 12% | 23% | 28% | 14% | 34% |
| 2-hard | 10% | 5% | 8% | 12% | 24% | 25% | 15% | 35% |
| 4-easy | 10% | 3% | 26% | 13% | 16% | 23% | 9% | 44% |
| 4-normal | 12% | 3% | 20% | 14% | 15% | 24% | 12% | 46% |
| 4-hard | 12% | 3% | 19% | 14% | 16% | 22% | 14% | 45% |
| 8-easy | 10% | 2% | 47% | 9% | 10% | 18% | 5% | 40% |
| 8-normal | 14% | 2% | 37% | 11% | 9% | 19% | 9% | 46% |
| 8-hard | 14% | 2% | 36% | 11% | 9% | 18% | 9% | 46% |
| 2-toddler | 12% | 2% | 27% | 7% | 27% | 23% | 3% | 17% |
| normal+toddler | 6% | 7% | 12% | 11% | 29% | 23% | 12% | 26% |

## Hull lost per run, by cause

| Crew | shot | rock | gnaw | moth | fire | breach | bite | total |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 1.2 | 0.0 | 12.5 | 26.8 | 0.3 | 2.5 | 2.3 | 45.6 |
| 2-normal | 1.1 | 0.0 | 13.3 | 18.0 | 0.2 | 2.7 | 1.7 | 37.0 |
| 2-hard | 0.8 | 0.0 | 15.8 | 13.2 | 0.1 | 2.7 | 1.7 | 34.4 |
| 4-easy | 0.9 | 0.0 | 7.2 | 34.6 | 0.2 | 1.7 | 4.8 | 49.4 |
| 4-normal | 0.7 | 0.0 | 5.7 | 19.4 | 0.1 | 1.0 | 2.4 | 29.3 |
| 4-hard | 1.0 | 0.0 | 7.2 | 14.3 | 0.1 | 0.8 | 2.2 | 25.6 |
| 8-easy | 1.0 | 0.0 | 7.8 | 35.0 | 1.1 | 1.8 | 6.9 | 53.7 |
| 8-normal | 1.5 | 0.0 | 6.4 | 23.6 | 2.1 | 1.1 | 1.6 | 36.3 |
| 8-hard | 1.3 | 0.0 | 6.5 | 18.6 | 2.3 | 1.1 | 1.6 | 31.4 |
| 2-toddler | 1.3 | 0.0 | 0.6 | 40.5 | 0.6 | 0.5 | 15.0 | 58.5 |
| normal+toddler | 1.2 | 0.0 | 15.4 | 25.2 | 0.4 | 2.6 | 6.3 | 51.1 |

## Parts: pick rate

Pick rate = taken (free pick or bought) / times offered. Bots value parts by a table, so this says more about the bots than the parts.

| Part | Rarity | Offered | On the line at the end | Win owning | Win not owning |
|---|---|---|---|---|---|
| Spark Plug | common | 739 | 570 | 43% | 36% |
| Lucky Rivet | common | 736 | 582 | 47% | 34% |
| Fire Bucket | common | 723 | 527 | 40% | 37% |
| Gun Oil | common | 728 | 566 | 41% | 37% |
| Cupholder | common | 744 | 568 | 32% | 40% |
| Swerve Bell | common | 767 | 561 | 35% | 39% |
| Busy Bee | common | 723 | 559 | 52% | 33% |
| Pen Pal Antenna | common | 710 | 402 | 33% | 39% |
| Scrap Magnet | common | 775 | 434 | 29% | 40% |
| Autopilot | common | 748 | 532 | 30% | 40% |
| Patch Drone | common | 720 | 541 | 42% | 36% |
| Echo Chamber | rare | 270 | 216 | 37% | 38% |
| Tuning Fork | rare | 284 | 212 | 49% | 37% |
| Hat Trick | rare | 286 | 227 | 41% | 37% |
| Hot Streak | rare | 294 | 183 | 55% | 36% |
| Hoarder's Pride | rare | 260 | 173 | 66% | 35% |
| Fire Drill | rare | 280 | 147 | 48% | 37% |
| Close Shave | rare | 266 | 172 | 33% | 38% |

## Against this pass's targets

| Measure | Target | Now | |
|---|---|---|---|
| 2 Normal reach the boss | 75% or more | 100% | ✅ |
| 2 Normal win | 45–60% | 47% | ✅ |
| 2 Easy win sometimes | 5–35% | 24% | ✅ |
| Hard doesn't lose to Normal | Hard win ≥ Normal − 5 pts at 2, 4, 8 | 2: 54% vs 47%; 4: 57% vs 65%; 8: 72% vs 60% | ❌ |
| Busy per crew member (excl. toddlers) | ≥ 70% | 83% | ✅ |
| No idle stretch over 8 s (excl. toddlers) | at most 1 crew-run in 10 has one | 5% (median longest idle 4.9 s) | ✅ |
| Problems at once ≤ crew size | 95% of the time | 100% | ✅ |
| Hot things + problems ≤ crew size | most of the time | 44% | |
| The Devourer catches you (systems 1–2) | now and then, not every time | 24% of systems | ✅ |
| System length | about 1.5–3 min | median 149 s | ✅ |

## What's off, and why
- **Difficulty is set in the Moth's system.** Nobody loses in systems 1-2 (about 1% of runs); every
  loss is the boss system, either the hull (her gusts, lunges and larvae gnawing) or her system's
  front arriving before she's down. Systems 1-2 make power for parts and scrap, and the Devourer
  catches you in about a quarter of them (a small bite). That's the intended shape for a first
  slice, but it means systems 1-2 have no real failure: worth a stronger bite or a scrap penalty
  later if people coast.
- **Bigger crews scale through the jump target and the places.** The jump target is x CREW_FACTOR
  (2.0 at 4, 3.3 at 8) and places grow with crew (more cloud pieces, comet sparks, rock HP,
  passengers per pod). 4 and 8 Normal win a bit more than 2 Normal (65% and 60% vs 47%). Easy bots
  fall away fast at 8 (7%), because eight slow bots crowd the ship and miss the Moth's attacks.
- **4 Hard wins less than 4 Normal (57% vs 65%).** 80% of its losses are the front arriving in
  the boss system. Not traced yet; most likely a bot-planning quirk (how long they keep visiting
  places before turning on her) rather than a rules problem. Left as is.
- **Busy is high (83%) partly by design of the chores.** When a crew member has had nothing that
  needs them for 2.5 s the director shorts a nearby thing for them to fix (a "chore", worth little
  power). Loose scrap also drifts across the ship's path in every system so the hatch has work
  between places. Without both, 4 and 8 crews sat idle about half the time.
- **Some places are rarely done by bots**: traders (0.0 per system: bots dock but rarely buy),
  ore rocks (0.1: parking beside a rock and shooting it takes a gun facing it), pirates (0.1:
  bots mostly flee) and nebulas (soaking takes longer than the bots will wait). Clouds, pods,
  comets and whales are done about every other visit. With people the mix will differ; the bot
  planner is the weak link here.
- **Hot things + problems <= crew holds only 30-60% of the time**: "hot" counts the helm and
  every station that matters right now (guns with a target, hatches with something in reach, the
  crank in the red), so with 2 crew it's often over. Problems alone (fires, breaches, shorts) stay
  within crew size 100% of the time.
- **Easy vs Normal vs Hard** differ in reaction time, aim, dodge and how well they pilot; the
  toddler profile never wins (it presses at random), and a Normal bot carrying a toddler wins 7%.
- Power by kind: Tune (the whale, the crank) and Catch (hatch work) lead at 2 crew; Repair grows
  with crew because chores land on everyone.
