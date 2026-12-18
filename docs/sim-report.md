# Simulation report (rules v2)

Generated 2026-12-18 by `npm run sim` (mockups/src/game/headless.ts): 2800 whole Sector 1 runs, 200 per crew config, seeds 1..200, in 825 s.
Rules v2 (docs/redesign.md): each star system is a journey up a winding route to a jump beacon, with places beside it, hazards across it and the Devourer coming up behind; a small, generated ship you build up (and bolt modules onto) in build breaks. Sector 1 = system 1 (calm), system 2 (a choice), the port, then the Moth's system.
Every crew member is a bot standing in for a player. Skill profiles are in src/game/bots.ts, every rule number in src/game/sim/tuning.ts. Run length is game time, build breaks and the fork included (bots build quickly; people will take longer).

## Headline by crew

| Crew | Runs | Reach boss | Win | Win if reached | Run, median min | System, median s | Boss system, median s | Devourer caught you / run | Places done / system | Busy | Longest idle, median | Crew-runs with an idle > 6 s | Idle > 6 s / crew member / run | Hot ≤ crew | Problems ≤ crew |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 200 | 88% | 23% | 26% | 6.7 | 98 | 134 | 0.7 | 2.4 | 94% | 2.3 s | 10% | 0.1 | 12% | 100% |
| 2-normal | 200 | 86% | 47% | 54% | 6.2 | 88 | 119 | 0.9 | 2.5 | 94% | 2.3 s | 20% | 0.3 | 12% | 100% |
| 2-hard | 200 | 89% | 56% | 63% | 6.1 | 87 | 124 | 0.9 | 2.6 | 95% | 2.3 s | 20% | 0.3 | 12% | 100% |
| 4-easy | 200 | 77% | 33% | 42% | 6.6 | 108 | 127 | 0.6 | 2.8 | 92% | 3.3 s | 23% | 0.3 | 28% | 100% |
| 4-normal | 200 | 92% | 74% | 80% | 6.2 | 98 | 115 | 0.6 | 3.1 | 91% | 4.6 s | 38% | 0.5 | 31% | 100% |
| 4-hard | 200 | 89% | 62% | 70% | 6.4 | 98 | 125 | 1.0 | 3.1 | 91% | 4.7 s | 38% | 0.5 | 31% | 100% |
| 6-easy | 200 | 54% | 17% | 31% | 4.9 | 95 | 117 | 0.4 | 2.7 | 92% | 3.3 s | 23% | 0.3 | 35% | 100% |
| 6-normal | 200 | 76% | 52% | 68% | 5.9 | 92 | 125 | 0.6 | 2.9 | 90% | 5.0 s | 40% | 0.6 | 38% | 100% |
| 6-hard | 200 | 84% | 63% | 75% | 6.0 | 95 | 117 | 0.7 | 3.1 | 90% | 5.2 s | 43% | 0.7 | 37% | 100% |
| 8-easy | 200 | 48% | 17% | 36% | 4.7 | 100 | 116 | 0.4 | 2.9 | 90% | 4.0 s | 30% | 0.5 | 40% | 100% |
| 8-normal | 200 | 87% | 58% | 67% | 6.5 | 100 | 136 | 1.1 | 3.2 | 88% | 5.9 s | 49% | 0.8 | 44% | 100% |
| 8-hard | 200 | 87% | 60% | 69% | 6.6 | 102 | 139 | 1.1 | 3.2 | 89% | 5.9 s | 49% | 0.8 | 43% | 100% |
| 2-toddler | 200 | 77% | 2% | 3% | 6.9 | 119 | 101 | 0.6 | 1.6 | 85% | 3.6 s | 12% | 0.1 | 22% | 100% |
| normal+toddler | 200 | 78% | 7% | 8% | 7.5 | 116 | 150 | 1.3 | 2.1 | 91% | 3.0 s | 10% | 0.1 | 14% | 100% |

## Systems: time, places, the Devourer

Per system played (all crews except toddlers). Flying = moving between places; exploring = at a place (inside its zone); still = sitting still elsewhere. Caught = the Devourer's front reached the ship (a bite, then a jump anyway; in the boss system it keeps biting every few seconds until her hull or yours is gone).

| System | Played | Seconds, median | Flying | Exploring | Still | Places there | Places done | Gauge filled | Filled at, median s | Caught | Hull lost | Scrap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1: calm | 2400 | 98 | 37% | 50% | 14% | 6.7 | 3.2 | 89% | 80 | 13% | 7.5 | 8.6 |
| 2: calm | 770 | 99 | 35% | 51% | 14% | 7.5 | 3.1 | 78% | 85 | 14% | 23.6 | 8.1 |
| 2: nebula | 673 | 101 | 32% | 54% | 13% | 7.5 | 3.0 | 84% | 82 | 10% | 22.0 | 8.3 |
| 2: pirate | 957 | 90 | 41% | 44% | 15% | 6.9 | 2.6 | 61% | 84 | 8% | 32.1 | 6.3 |
| 3: the Moth's | 1909 | 124 | 49% | 37% | 13% | 4.8 | 2.5 | 0% | – | 25% | 23.9 | 2.5 |

## Run variety: flavours, conditions, set-pieces

Each run deals a flavour (its biome order, common and rare places, the conditions it draws from, its set-pieces and its starting gear: sim/variety.ts); each system gets a condition and a set-piece, and its route a shape. All crews except toddlers.

| Flavour | Runs | Win | Starting gear seen |
|---|---|---|---|
| boneyard | 468 | 41% | hauler, tinker |
| frontier | 276 | 45% | cozy, gunner, hauler, scout, tinker, trader |
| raiderreach | 456 | 42% | gunner, tinker |
| squalls | 396 | 55% | gunner, scout |
| tradelanes | 420 | 43% | cozy, trader |
| wilds | 384 | 55% | cozy, scout |

| Condition (systems 1–2) | Played | Seconds, median | Caught | Hull lost | Cargo fed to the Core |
|---|---|---|---|---|---|
| clear | 383 | 104 | 11% | 13.9 | 15.5 |
| convoy | 633 | 105 | 13% | 13.4 | 15.7 |
| graveyard | 1037 | 103 | 12% | 11.5 | 16.7 |
| ionStorm | 678 | 86 | 14% | 12.9 | 12.6 |
| meteors | 408 | 102 | 10% | 27.4 | 9.1 |
| pirates | 741 | 86 | 10% | 34.7 | 6.0 |
| whales | 920 | 94 | 11% | 11.1 | 15.4 |

| Set-piece | Played | Done (derelict emptied, leviathan's song sung, canyon/island flown) | Seconds, median | Caught |
|---|---|---|---|---|
| canyon | 1333 | 82% | 94 | 17% |
| derelict | 1338 | 57% | 102 | 7% |
| island | 1193 | 82% | 95 | 17% |
| leviathan | 936 | 15% | 95 | 3% |
| moth | 1909 | – | 124 | 25% |

Work from outside and the ship's own parts, per run: drifts of loose pieces across the route, pieces reeled in on a hatch's grapple, cargo crates aboard and fed to the Core, passengers hungry again, meteors, raider patrols, derelicts emptied.

| Crew | drift | reel | cargoAboard | fed | hungry | meteor | patrol | derelictDone |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 36.6 | 58.0 | 12.5 | 6.1 | 0.1 | 2.2 | 0.3 | 0.2 |
| 2-normal | 33.8 | 64.4 | 9.5 | 1.9 | 0.0 | 1.7 | 0.4 | 0.3 |
| 2-hard | 34.0 | 66.1 | 9.6 | 1.9 | 0.0 | 1.9 | 0.3 | 0.3 |
| 4-easy | 63.5 | 160.6 | 39.5 | 28.3 | 0.7 | 2.2 | 0.3 | 0.3 |
| 4-normal | 63.0 | 193.5 | 33.8 | 21.1 | 0.6 | 3.4 | 0.3 | 0.4 |
| 4-hard | 63.1 | 191.6 | 32.3 | 19.5 | 0.6 | 3.0 | 0.3 | 0.4 |
| 6-easy | 75.3 | 227.0 | 55.8 | 40.5 | 0.5 | 3.2 | 0.3 | 0.2 |
| 6-normal | 82.4 | 287.1 | 56.2 | 39.3 | 0.6 | 2.9 | 0.4 | 0.4 |
| 6-hard | 85.1 | 294.7 | 55.9 | 38.6 | 0.7 | 2.6 | 0.3 | 0.3 |
| 8-easy | 89.3 | 264.5 | 83.6 | 64.4 | 0.9 | 3.2 | 0.3 | 0.2 |
| 8-normal | 108.2 | 389.5 | 96.5 | 74.9 | 1.3 | 3.4 | 0.3 | 0.4 |
| 8-hard | 109.0 | 390.5 | 94.9 | 73.0 | 0.9 | 4.1 | 0.4 | 0.4 |
| 2-toddler | 36.5 | 45.4 | 14.1 | 12.1 | 0.1 | 2.4 | 0.3 | 0.0 |
| normal+toddler | 40.2 | 40.5 | 12.7 | 9.7 | 0.1 | 3.2 | 0.3 | 0.0 |

## Places finished, by kind (share of those there; all crews except toddlers)

Done / present over every system played. The row "there" is how many of each a system holds on average.

| Crew | cloud | rock | pod | trader | comet | whale | pirates | nebula | all |
|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 69% | 2% | 10% | 15% | 86% | 27% | 14% | 32% | 37% |
| 2-normal | 76% | 6% | 15% | 14% | 84% | 30% | 14% | 32% | 40% |
| 2-hard | 75% | 6% | 15% | 21% | 84% | 32% | 12% | 33% | 41% |
| 4-easy | 82% | 16% | 19% | 22% | 84% | 26% | 30% | 45% | 45% |
| 4-normal | 86% | 23% | 27% | 31% | 86% | 29% | 41% | 35% | 49% |
| 4-hard | 86% | 25% | 25% | 36% | 83% | 30% | 38% | 41% | 50% |
| 6-easy | 83% | 14% | 17% | 28% | 74% | 25% | 12% | 40% | 42% |
| 6-normal | 87% | 23% | 24% | 36% | 77% | 24% | 27% | 44% | 47% |
| 6-hard | 87% | 21% | 26% | 40% | 80% | 29% | 33% | 40% | 49% |
| 8-easy | 82% | 20% | 22% | 27% | 70% | 27% | 23% | 37% | 43% |
| 8-normal | 86% | 31% | 32% | 37% | 74% | 28% | 51% | 47% | 51% |
| 8-hard | 87% | 32% | 33% | 31% | 77% | 28% | 49% | 43% | 51% |
| there | 1.5 | 0.7 | 1.0 | 0.4 | 0.7 | 1.4 | 0.5 | 0.3 | 6.4 |

## Where runs are lost

| Crew | Losses | System 1 | System 2 | Boss system: hull | Boss system: Devourer | Other |
|---|---|---|---|---|---|---|
| all | 1666 | 0% | 35% | 42% | 23% | 0% |
| 2-easy | 154 | 0% | 16% | 60% | 24% | 0% |
| 2-normal | 107 | 0% | 26% | 44% | 30% | 0% |
| 2-hard | 89 | 0% | 26% | 39% | 35% | 0% |
| 4-easy | 135 | 0% | 34% | 50% | 16% | 0% |
| 4-normal | 53 | 0% | 32% | 38% | 30% | 0% |
| 4-hard | 76 | 0% | 29% | 28% | 43% | 0% |
| 6-easy | 167 | 0% | 56% | 40% | 5% | 0% |
| 6-normal | 97 | 0% | 49% | 28% | 23% | 0% |
| 6-hard | 74 | 0% | 43% | 32% | 24% | 0% |
| 8-easy | 166 | 0% | 63% | 29% | 8% | 0% |
| 8-normal | 84 | 0% | 31% | 26% | 43% | 0% |
| 8-hard | 81 | 0% | 33% | 19% | 48% | 0% |
| 2-toddler | 196 | 0% | 23% | 69% | 7% | 0% |
| normal+toddler | 187 | 0% | 24% | 41% | 35% | 0% |

Boss: reached in 2218 runs, beaten in 1134; on a loss she had 38% HP left on average.

## Build breaks and the ship at the end

Build break length (bots ready up quickly), things placed and boxes bought per run, and how many of each thing the ship had at the end.

| Crew | Break, median s | Placed / run | Bought / run | gun | hatch | crank | ammo | snacks | patches | socket | lamp | bunk | part |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 14.0 | 14.7 | 5.4 | 1.5 | 1.6 | 1.0 | 1.6 | 0.6 | 0.5 | 0.7 | 0.7 | 0.7 | 3.6 |
| 2-normal | 14.0 | 13.8 | 4.4 | 1.5 | 1.6 | 1.0 | 1.6 | 0.6 | 0.4 | 0.7 | 0.4 | 0.6 | 3.0 |
| 2-hard | 14.0 | 13.9 | 4.3 | 1.6 | 1.7 | 1.0 | 1.5 | 0.5 | 0.5 | 0.7 | 0.4 | 0.6 | 3.1 |
| 4-easy | 14.0 | 17.6 | 5.6 | 2.4 | 2.4 | 1.0 | 2.0 | 1.0 | 0.5 | 0.8 | 0.7 | 0.8 | 3.8 |
| 4-normal | 13.2 | 18.2 | 5.3 | 2.4 | 2.4 | 1.0 | 2.2 | 1.0 | 0.5 | 0.8 | 0.6 | 0.8 | 3.6 |
| 4-hard | 13.6 | 17.7 | 4.9 | 2.4 | 2.4 | 1.0 | 2.1 | 1.0 | 0.5 | 0.8 | 0.6 | 0.9 | 3.3 |
| 6-easy | 13.4 | 18.8 | 4.2 | 2.2 | 3.4 | 1.0 | 2.5 | 1.0 | 0.5 | 0.9 | 0.8 | 0.8 | 3.9 |
| 6-normal | 11.9 | 20.3 | 4.6 | 2.4 | 3.4 | 1.0 | 2.6 | 1.0 | 0.6 | 1.0 | 0.7 | 0.8 | 4.4 |
| 6-hard | 12.0 | 21.0 | 5.0 | 2.3 | 3.4 | 1.0 | 2.7 | 1.0 | 0.6 | 0.9 | 0.8 | 0.9 | 4.9 |
| 8-easy | 13.3 | 19.9 | 4.3 | 3.3 | 3.3 | 1.0 | 2.9 | 1.0 | 0.4 | 0.8 | 0.7 | 0.9 | 3.8 |
| 8-normal | 12.9 | 23.0 | 5.5 | 3.4 | 3.5 | 1.0 | 3.2 | 1.0 | 0.6 | 1.1 | 0.8 | 0.9 | 4.8 |
| 8-hard | 13.0 | 22.9 | 5.5 | 3.4 | 3.4 | 1.0 | 3.2 | 1.0 | 0.6 | 1.0 | 0.9 | 1.0 | 4.8 |
| 2-toddler | 14.0 | 13.1 | 4.6 | 1.5 | 1.6 | 1.0 | 1.4 | 0.6 | 0.4 | 0.6 | 0.6 | 0.6 | 3.1 |
| normal+toddler | 14.0 | 13.1 | 4.4 | 1.5 | 1.6 | 1.0 | 1.4 | 0.6 | 0.4 | 0.6 | 0.5 | 0.7 | 3.0 |

## Exciting moments per run

| Crew | bigSurge | placeDone | bigHaul | pirateDown | whaleSong | jump | clutch | frontNear | frontWarn | bite | catches | passengers | kills |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 5.9 | 6.8 | 3.5 | 0.4 | 1.1 | 1.9 | 1.6 | 1.7 | 0.8 | 0.7 | 80.5 | 0.3 | 0.7 |
| 2-normal | 6.3 | 7.3 | 4.1 | 0.5 | 1.1 | 1.9 | 2.6 | 1.6 | 0.8 | 0.9 | 104.4 | 0.4 | 0.9 |
| 2-hard | 6.4 | 7.5 | 4.1 | 0.4 | 1.3 | 1.9 | 2.6 | 1.4 | 0.7 | 0.9 | 105.3 | 0.4 | 0.7 |
| 4-easy | 1.0 | 7.8 | 4.5 | 0.8 | 1.0 | 1.8 | 3.0 | 1.7 | 0.6 | 0.6 | 223.8 | 1.1 | 3.1 |
| 4-normal | 1.1 | 9.0 | 5.2 | 1.1 | 1.1 | 1.9 | 4.5 | 1.7 | 0.5 | 0.6 | 279.5 | 1.6 | 3.8 |
| 4-hard | 1.1 | 9.0 | 5.3 | 1.1 | 1.2 | 1.9 | 4.5 | 1.7 | 0.6 | 1.0 | 281.3 | 1.5 | 4.1 |
| 6-easy | 0.2 | 6.8 | 4.4 | 0.9 | 0.9 | 1.5 | 2.5 | 1.3 | 0.5 | 0.4 | 299.0 | 0.9 | 6.2 |
| 6-normal | 0.2 | 8.1 | 5.1 | 1.7 | 0.9 | 1.8 | 4.3 | 1.5 | 0.5 | 0.6 | 383.6 | 1.4 | 9.9 |
| 6-hard | 0.3 | 8.8 | 5.3 | 1.7 | 1.1 | 1.9 | 4.3 | 1.6 | 0.5 | 0.7 | 395.2 | 1.5 | 10.6 |
| 8-easy | 0.0 | 7.1 | 4.5 | 1.4 | 0.9 | 1.5 | 3.0 | 1.3 | 0.5 | 0.4 | 398.3 | 1.7 | 12.1 |
| 8-normal | 0.0 | 9.3 | 5.5 | 2.4 | 1.1 | 1.9 | 5.7 | 1.7 | 0.7 | 1.1 | 547.6 | 2.9 | 18.4 |
| 8-hard | 0.0 | 9.2 | 5.7 | 2.4 | 1.1 | 1.9 | 5.9 | 1.7 | 0.7 | 1.1 | 559.1 | 2.8 | 18.1 |
| 2-toddler | 4.2 | 4.5 | 1.3 | 0.4 | 0.8 | 1.8 | 0.1 | 1.4 | 0.8 | 0.6 | 47.3 | 0.1 | 0.6 |
| normal+toddler | 4.2 | 5.7 | 2.3 | 0.4 | 1.0 | 1.8 | 0.9 | 2.1 | 1.1 | 1.3 | 51.2 | 0.2 | 0.6 |

## Busy time per crew member (system time)

Share of system time spent busy (working a job, carrying, at the helm, at a station that needs someone, or walking to a job), and the longest idle stretch (median over crew-runs).

| Crew | Busy by slot | Longest idle by slot (median s) |
|---|---|---|
| 2-easy | 94% · 94% | 2.5 · 2.1 |
| 2-normal | 94% · 94% | 2.3 · 2.4 |
| 2-hard | 95% · 94% | 2.1 · 2.4 |
| 4-easy | 92% · 92% · 92% · 92% | 3.0 · 3.1 · 3.6 · 3.4 |
| 4-normal | 91% · 91% · 91% · 91% | 5.0 · 4.2 · 4.2 · 5.0 |
| 4-hard | 92% · 92% · 91% · 91% | 4.2 · 4.8 · 4.9 · 5.0 |
| 6-easy | 91% · 92% · 92% · 92% · 91% · 92% | 3.1 · 3.1 · 3.2 · 3.7 · 3.7 · 3.3 |
| 6-normal | 90% · 91% · 90% · 90% · 89% · 90% | 4.7 · 4.5 · 5.2 · 5.2 · 5.3 · 5.1 |
| 6-hard | 91% · 90% · 90% · 90% · 89% · 89% | 4.6 · 4.6 · 5.0 · 5.3 · 5.6 · 5.9 |
| 8-easy | 90% · 90% · 90% · 90% · 90% · 90% · 91% · 90% | 4.2 · 3.8 · 3.7 · 4.1 · 4.1 · 4.0 · 3.9 · 4.2 |
| 8-normal | 88% · 89% · 89% · 88% · 89% · 87% · 88% · 88% | 5.9 · 6.0 · 6.0 · 5.8 · 5.5 · 6.5 · 5.4 · 6.5 |
| 8-hard | 90% · 89% · 89% · 89% · 89% · 88% · 88% · 89% | 5.5 · 5.8 · 5.6 · 6.2 · 6.1 · 5.6 · 6.7 · 6.2 |
| 2-toddler | 85% · 85% | 3.6 · 3.6 |
| normal+toddler | 98% · 84% | 1.1 · 3.7 |

## Power made, by kind (share of all base power)

| Crew | hit | dodge | repair | delivery | tune | catch | clutch | surges with 3+ kinds |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 5% | 3% | 6% | 7% | 17% | 58% | 4% | 33% |
| 2-normal | 5% | 3% | 5% | 5% | 16% | 62% | 6% | 27% |
| 2-hard | 4% | 3% | 4% | 5% | 16% | 61% | 6% | 29% |
| 4-easy | 6% | 1% | 7% | 13% | 8% | 61% | 4% | 43% |
| 4-normal | 7% | 1% | 5% | 10% | 8% | 63% | 5% | 37% |
| 4-hard | 8% | 2% | 5% | 10% | 8% | 63% | 5% | 36% |
| 6-easy | 5% | 1% | 8% | 13% | 6% | 65% | 3% | 37% |
| 6-normal | 7% | 1% | 7% | 12% | 6% | 64% | 4% | 36% |
| 6-hard | 8% | 1% | 6% | 11% | 6% | 64% | 4% | 35% |
| 8-easy | 6% | 1% | 7% | 16% | 4% | 63% | 2% | 40% |
| 8-normal | 10% | 1% | 5% | 15% | 4% | 61% | 3% | 39% |
| 8-hard | 10% | 1% | 5% | 15% | 4% | 61% | 3% | 39% |
| 2-toddler | 7% | 1% | 10% | 16% | 15% | 51% | 1% | 34% |
| normal+toddler | 5% | 5% | 6% | 11% | 22% | 49% | 3% | 32% |

## Hull lost per run, by cause

| Crew | shot | rock | gnaw | moth | fire | breach | bite | total |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 15.1 | 10.6 | 5.5 | 17.0 | 1.4 | 4.6 | 5.3 | 59.6 |
| 2-normal | 15.9 | 9.9 | 5.9 | 7.9 | 1.3 | 4.4 | 6.5 | 51.7 |
| 2-hard | 15.3 | 10.0 | 6.3 | 5.8 | 1.2 | 4.4 | 6.1 | 49.2 |
| 4-easy | 14.3 | 11.1 | 7.8 | 13.8 | 1.4 | 6.1 | 4.0 | 58.6 |
| 4-normal | 11.7 | 10.1 | 6.1 | 8.9 | 1.0 | 4.7 | 4.1 | 46.6 |
| 4-hard | 12.1 | 10.3 | 6.6 | 7.1 | 1.0 | 5.1 | 6.8 | 49.1 |
| 6-easy | 14.8 | 11.3 | 12.2 | 9.2 | 1.4 | 7.9 | 2.6 | 59.3 |
| 6-normal | 16.5 | 9.5 | 8.7 | 8.6 | 1.1 | 4.6 | 3.8 | 52.9 |
| 6-hard | 14.3 | 9.4 | 9.4 | 7.2 | 1.1 | 5.1 | 4.4 | 50.9 |
| 8-easy | 12.7 | 10.4 | 13.9 | 8.7 | 1.2 | 8.0 | 3.1 | 57.9 |
| 8-normal | 11.9 | 7.7 | 8.2 | 10.2 | 0.9 | 4.0 | 7.7 | 50.6 |
| 8-hard | 12.4 | 8.1 | 8.9 | 7.8 | 0.8 | 4.3 | 7.6 | 49.9 |
| 2-toddler | 18.9 | 9.1 | 1.4 | 22.0 | 2.9 | 3.7 | 4.3 | 62.2 |
| normal+toddler | 18.0 | 9.0 | 5.3 | 12.1 | 2.7 | 5.2 | 10.2 | 62.5 |

## Parts: pick rate

Pick rate = taken (free pick or bought) / times offered. Bots value parts by a table, so this says more about the bots than the parts.

| Part | Rarity | Offered | On the line at the end | Win owning | Win not owning |
|---|---|---|---|---|---|
| Spark Plug | common | 1025 | 775 | 53% | 36% |
| Lucky Rivet | common | 1005 | 791 | 59% | 33% |
| Fire Bucket | common | 961 | 720 | 44% | 39% |
| Gun Oil | common | 1030 | 797 | 49% | 37% |
| Cupholder | common | 1105 | 806 | 47% | 38% |
| Swerve Bell | common | 1025 | 778 | 44% | 39% |
| Busy Bee | common | 1093 | 843 | 56% | 34% |
| Pen Pal Antenna | common | 990 | 577 | 41% | 40% |
| Scrap Magnet | common | 988 | 591 | 40% | 41% |
| Autopilot | common | 986 | 635 | 39% | 41% |
| Patch Drone | common | 989 | 669 | 46% | 39% |
| Echo Chamber | rare | 436 | 339 | 50% | 39% |
| Tuning Fork | rare | 349 | 274 | 55% | 39% |
| Hat Trick | rare | 377 | 293 | 46% | 40% |
| Hot Streak | rare | 377 | 296 | 57% | 38% |
| Hoarder's Pride | rare | 382 | 271 | 78% | 36% |
| Fire Drill | rare | 367 | 204 | 45% | 40% |
| Close Shave | rare | 357 | 198 | 39% | 41% |

## Against this pass's targets

| Measure | Target | Now | |
|---|---|---|---|
| Busy per crew member, Normal | ≥ 80% at every crew size | 2: 94%; 4: 91%; 6: 90%; 8: 88% | ✅ |
| Longest idle stretch, Normal (median over crew-runs) | ≤ 6 s at every crew size | 2: 2.3 s; 4: 4.6 s; 6: 5.0 s; 8: 5.9 s | ✅ |
| Problems at once ≤ crew size | 95% of the time | 100% | ✅ |
| 2 Normal reach the boss | 75% or more | 86% | ✅ |
| 2 Normal win | 45–60% | 47% | ✅ |
| 2 Easy win | 20–30% | 23% | ✅ |
| 8 Normal win | 55–65% | 58% | ✅ |
| Hard doesn't lose to Normal | Hard win ≥ Normal − 5 pts at 2, 4, 6, 8 | 2: 56% vs 47%; 4: 62% vs 74%; 6: 63% vs 52%; 8: 60% vs 58% | ❌ |
| The Devourer catches you (systems 1–2) | now and then, not every time | 12% of systems | ✅ |
| System length | about 2 min | median 97 s | ✅ |
| Hot things + problems ≤ crew size | most of the time | 30% | |
| Busy, all crews (excl. toddlers) | – | 91%; 36% of crew-runs have an idle stretch over 6 s | |

## What's off, and why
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
