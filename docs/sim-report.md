# Simulation report (rules v2)

Generated 2026-12-19 by `npm run sim` (mockups/src/game/headless.ts): 2800 whole Sector 1 runs, 200 per crew config, seeds 1..200, in 1092 s.
Rules v2 (docs/redesign.md): each star system is a journey up a winding route to a jump beacon, with places beside it, hazards across it and the Devourer coming up behind; a small, generated ship you build up (and bolt modules onto) in build breaks. Sector 1 = system 1 (calm), system 2 (a choice), the port, then the Moth's system.
Every crew member is a bot standing in for a player. Skill profiles are in src/game/bots.ts, every rule number in src/game/sim/tuning.ts. Run length is game time, build breaks and the fork included (bots build quickly; people will take longer).

## Headline by crew

| Crew | Runs | Reach boss | Win | Win if reached | Run, median min | System, median s | Boss system, median s | Devourer caught you / run | Places done / system | Ship stopped | Busy | Longest idle, median | Crew-runs with an idle > 6 s | Idle > 6 s / crew member / run | Hot ≤ crew | Problems ≤ crew |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 200 | 99% | 33% | 33% | 6.5 | 95 | 91 | 0.3 | 2.4 | 6% | 96% | 1.3 s | 5% | 0.1 | 15% | 100% |
| 2-normal | 200 | 100% | 78% | 78% | 5.6 | 81 | 83 | 0.2 | 2.5 | 4% | 97% | 1.1 s | 3% | 0.0 | 14% | 100% |
| 2-hard | 200 | 100% | 74% | 74% | 5.6 | 78 | 80 | 0.2 | 2.5 | 3% | 97% | 1.0 s | 2% | 0.0 | 14% | 100% |
| 4-easy | 200 | 91% | 44% | 48% | 6.0 | 97 | 83 | 0.3 | 2.8 | 3% | 94% | 2.7 s | 10% | 0.1 | 45% | 100% |
| 4-normal | 200 | 93% | 84% | 90% | 5.5 | 88 | 72 | 0.2 | 2.9 | 1% | 95% | 2.0 s | 10% | 0.1 | 44% | 100% |
| 4-hard | 200 | 92% | 81% | 88% | 5.5 | 88 | 76 | 0.3 | 2.8 | 1% | 96% | 1.8 s | 8% | 0.1 | 44% | 100% |
| 6-easy | 200 | 65% | 32% | 49% | 4.7 | 83 | 73 | 0.2 | 2.5 | 1% | 96% | 1.8 s | 7% | 0.1 | 44% | 100% |
| 6-normal | 200 | 83% | 71% | 85% | 4.8 | 79 | 65 | 0.2 | 2.6 | 0% | 96% | 1.7 s | 12% | 0.2 | 46% | 100% |
| 6-hard | 200 | 74% | 69% | 93% | 4.6 | 77 | 67 | 0.2 | 2.6 | 0% | 96% | 1.5 s | 9% | 0.1 | 47% | 100% |
| 8-easy | 200 | 54% | 28% | 51% | 4.5 | 86 | 81 | 0.2 | 2.7 | 1% | 93% | 3.0 s | 16% | 0.2 | 51% | 100% |
| 8-normal | 200 | 79% | 67% | 85% | 4.9 | 81 | 71 | 0.2 | 2.8 | 0% | 93% | 3.2 s | 25% | 0.3 | 54% | 100% |
| 8-hard | 200 | 78% | 72% | 92% | 4.9 | 83 | 70 | 0.3 | 2.8 | 0% | 93% | 3.0 s | 25% | 0.4 | 53% | 100% |
| 2-toddler | 200 | 86% | 3% | 3% | 7.1 | 135 | 78 | 0.8 | 1.8 | 12% | 85% | 3.8 s | 8% | 0.1 | 30% | 100% |
| normal+toddler | 200 | 96% | 13% | 13% | 7.5 | 123 | 106 | 0.7 | 2.2 | 8% | 92% | 2.9 s | 7% | 0.1 | 20% | 100% |

## Systems: time, places, the Devourer

Per system played (all crews except toddlers). Flying = moving between places; exploring = at a place (inside its zone); still = sitting still elsewhere; stopped = under 40 px/s, not at a place and nobody working the hatch (pinned or waiting about, at the beacon too: target under 3%). Caught = the Devourer's front reached the ship (a bite, then a jump anyway; in the boss system it keeps biting every few seconds until her hull or yours is gone).

| System | Played | Seconds, median | Flying | Exploring | Still | Stopped | Places there | Places done | Gauge filled | Filled at, median s | Route done when full, median | Full → jump, median s | Caught | Hull lost | Scrap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1: calm | 2400 | 84 | 41% | 50% | 8% | 1% | 6.7 | 2.9 | 91% | 65 | 81% | 15 | 10% | 1.4 | 8.5 |
| 2: calm | 792 | 85 | 42% | 47% | 10% | 2% | 7.2 | 2.8 | 78% | 71 | 78% | 16 | 14% | 14.9 | 7.8 |
| 2: nebula | 697 | 83 | 37% | 55% | 8% | 1% | 7.4 | 2.8 | 85% | 67 | 77% | 16 | 9% | 13.1 | 8.5 |
| 2: pirate | 911 | 86 | 49% | 40% | 12% | 3% | 7.0 | 2.7 | 73% | 73 | 79% | 15 | 13% | 16.8 | 7.4 |
| 3: the Moth's | 2011 | 77 | 49% | 43% | 7% | 2% | 4.8 | 2.2 | 0% | – | – | – | 2% | 13.0 | 2.3 |

## Run variety: flavours, conditions, set-pieces

Each run deals a flavour (its biome order, common and rare places, the conditions it draws from, its set-pieces and its starting gear: sim/variety.ts); each system gets a condition and a set-piece, and its route a shape. All crews except toddlers.

| Flavour | Runs | Win | Starting gear seen |
|---|---|---|---|
| boneyard | 468 | 61% | hauler, tinker |
| frontier | 276 | 60% | cozy, gunner, hauler, scout, tinker, trader |
| raiderreach | 456 | 63% | gunner, tinker |
| squalls | 396 | 60% | gunner, scout |
| tradelanes | 420 | 61% | cozy, trader |
| wilds | 384 | 58% | cozy, scout |

| Condition (systems 1–2) | Played | Seconds, median | Caught | Hull lost | Cargo fed to the Core |
|---|---|---|---|---|---|
| clear | 441 | 88 | 9% | 7.8 | 54.3 |
| convoy | 639 | 87 | 8% | 5.2 | 82.8 |
| graveyard | 875 | 77 | 9% | 2.4 | 97.3 |
| ionStorm | 600 | 79 | 14% | 6.2 | 47.2 |
| meteors | 694 | 83 | 11% | 16.0 | 56.9 |
| pirates | 699 | 86 | 12% | 17.3 | 52.8 |
| whales | 852 | 88 | 14% | 4.7 | 54.4 |

The trouble budget: hull hits per crew member per minute (mean over systems), Normal crews; and hull lost per system, all crews (excl. toddlers). Conditions are system 2 on; system 1 (calm, any condition) and the Moth's system have their own rows.

| Condition | 2 | 4 | 6 | 8 | Hull lost / system |
|---|---|---|---|---|---|
| system 1 | 0.1 | 0.1 | 0.1 | 0.0 | 1.4 |
| clear | 1.5 | 1.2 | 1.1 | 1.0 | 13.8 |
| convoy | 1.3 | 1.0 | 1.5 | 0.9 | 13.2 |
| graveyard | 1.5 | 1.3 | 1.7 | 1.3 | 13.8 |
| ionStorm | 1.6 | 1.4 | 1.7 | 1.1 | 13.6 |
| meteors | 1.9 | 1.2 | 1.6 | 1.1 | 16.0 |
| pirates | 1.7 | 1.6 | 1.4 | 1.3 | 17.3 |
| whales | 1.2 | 0.9 | 1.2 | 0.7 | 11.8 |
| the Moth's | 1.9 | 0.6 | 0.6 | 0.3 | 13.0 |

System 1 (calm): hull lost 1.4 per system on average; 31% of them lose any; 4% take a hit in their first minute.

| Set-piece | Played | Done (derelict emptied, leviathan's song sung, canyon/island flown) | Seconds, median | Caught |
|---|---|---|---|---|
| canyon | 1339 | 79% | 82 | 17% |
| derelict | 1323 | 48% | 81 | 2% |
| island | 1179 | 75% | 89 | 20% |
| leviathan | 959 | 63% | 82 | 4% |
| moth | 2011 | – | 77 | 2% |

Work from outside and the ship's own parts, per run: drifts of loose pieces across the route, pieces reeled in on a hatch's grapple, cargo crates aboard and fed to the Core, passengers hungry again, meteors, raider patrols, derelicts emptied.

| Crew | drift | reel | cargoAboard | fed | hungry | meteor | patrol | derelictDone |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 43.5 | 71.0 | 37.2 | 36.9 | 0.1 | 1.7 | 0.2 | 0.1 |
| 2-normal | 38.9 | 81.5 | 45.9 | 45.6 | 0.1 | 1.2 | 0.2 | 0.2 |
| 2-hard | 39.0 | 74.2 | 45.0 | 44.8 | 0.1 | 1.4 | 0.2 | 0.2 |
| 4-easy | 85.6 | 211.1 | 128.7 | 126.6 | 0.9 | 2.7 | 0.3 | 0.3 |
| 4-normal | 82.0 | 235.4 | 149.4 | 146.4 | 0.7 | 2.5 | 0.3 | 0.3 |
| 4-hard | 81.3 | 229.5 | 148.8 | 145.3 | 0.8 | 2.8 | 0.3 | 0.3 |
| 6-easy | 118.4 | 352.9 | 197.0 | 192.3 | 0.3 | 1.9 | 0.3 | 0.2 |
| 6-normal | 125.4 | 406.5 | 233.2 | 226.6 | 0.4 | 2.3 | 0.2 | 0.3 |
| 6-hard | 121.4 | 395.6 | 219.2 | 212.8 | 0.4 | 2.3 | 0.2 | 0.3 |
| 8-easy | 134.5 | 403.8 | 270.6 | 263.8 | 0.6 | 2.5 | 0.3 | 0.2 |
| 8-normal | 148.3 | 529.5 | 322.4 | 312.9 | 0.7 | 3.3 | 0.3 | 0.3 |
| 8-hard | 146.0 | 527.3 | 327.5 | 318.0 | 0.6 | 3.2 | 0.3 | 0.3 |
| 2-toddler | 47.3 | 61.2 | 27.4 | 27.4 | 0.1 | 1.6 | 0.2 | 0.0 |
| normal+toddler | 49.3 | 56.9 | 27.6 | 27.5 | 0.1 | 1.6 | 0.2 | 0.1 |

## Places finished, by kind (share of those there; all crews except toddlers)

Done / present over every system played. The row "there" is how many of each a system holds on average.

| Crew | cloud | rock | pod | trader | comet | whale | pirates | nebula | all |
|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 73% | 5% | 10% | 10% | 88% | 23% | 14% | 43% | 38% |
| 2-normal | 79% | 4% | 13% | 20% | 85% | 24% | 8% | 36% | 40% |
| 2-hard | 80% | 3% | 12% | 14% | 86% | 25% | 11% | 41% | 40% |
| 4-easy | 83% | 17% | 14% | 27% | 85% | 20% | 48% | 50% | 45% |
| 4-normal | 87% | 19% | 16% | 29% | 78% | 24% | 47% | 43% | 46% |
| 4-hard | 85% | 16% | 17% | 26% | 76% | 22% | 51% | 45% | 45% |
| 6-easy | 83% | 8% | 13% | 23% | 64% | 23% | 17% | 39% | 39% |
| 6-normal | 86% | 10% | 17% | 25% | 65% | 24% | 29% | 36% | 42% |
| 6-hard | 86% | 9% | 17% | 21% | 66% | 20% | 24% | 47% | 41% |
| 8-easy | 83% | 22% | 15% | 36% | 53% | 25% | 32% | 37% | 42% |
| 8-normal | 83% | 24% | 20% | 39% | 57% | 23% | 49% | 40% | 44% |
| 8-hard | 85% | 26% | 19% | 39% | 57% | 22% | 46% | 47% | 45% |
| there | 1.5 | 0.7 | 1.0 | 0.4 | 0.7 | 1.3 | 0.4 | 0.3 | 6.3 |

## Where runs are lost

| Crew | Losses | System 1 | System 2 | Boss system: hull | Boss system: Devourer | Other |
|---|---|---|---|---|---|---|
| all | 1312 | 0% | 32% | 65% | 2% | 0% |
| 2-easy | 135 | 0% | 1% | 96% | 3% | 0% |
| 2-normal | 45 | 0% | 2% | 98% | 0% | 0% |
| 2-hard | 52 | 0% | 0% | 98% | 2% | 0% |
| 4-easy | 112 | 0% | 16% | 82% | 2% | 0% |
| 4-normal | 32 | 0% | 44% | 56% | 0% | 0% |
| 4-hard | 39 | 0% | 44% | 54% | 3% | 0% |
| 6-easy | 137 | 0% | 52% | 47% | 1% | 0% |
| 6-normal | 59 | 0% | 58% | 42% | 0% | 0% |
| 6-hard | 62 | 0% | 84% | 16% | 0% | 0% |
| 8-easy | 145 | 0% | 64% | 35% | 1% | 0% |
| 8-normal | 67 | 0% | 64% | 33% | 3% | 0% |
| 8-hard | 57 | 0% | 77% | 16% | 7% | 0% |
| 2-toddler | 195 | 0% | 14% | 85% | 1% | 0% |
| normal+toddler | 175 | 0% | 5% | 87% | 8% | 0% |

The Moth's fight (her arrival to the end), seconds: 2-easy 79 (56–107); 2-normal 71 (52–102); 2-hard 68 (51–100); 4-easy 71 (51–98); 4-normal 60 (47–96); 4-hard 64 (47–93); 6-easy 61 (46–96); 6-normal 53 (44–84); 6-hard 55 (44–89); 8-easy 69 (45–100); 8-normal 59 (44–98); 8-hard 58 (44–105).

Boss: reached in 2374 runs, beaten in 1488; on a loss she had 36% HP left on average.

## Build breaks and the ship at the end

Build break length (bots ready up quickly), things placed and boxes bought per run, and how many of each thing the ship had at the end.

| Crew | Break, median s | Placed / run | Bought / run | gun | hatch | crank | ammo | snacks | patches | socket | lamp | bunk | part |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 14.0 | 14.1 | 5.5 | 1.4 | 1.5 | 1.0 | 1.4 | 0.6 | 0.5 | 0.7 | 0.6 | 0.6 | 3.7 |
| 2-normal | 14.0 | 13.2 | 4.7 | 1.4 | 1.5 | 1.0 | 1.4 | 0.7 | 0.5 | 0.7 | 0.3 | 0.5 | 3.1 |
| 2-hard | 14.0 | 13.4 | 4.8 | 1.4 | 1.5 | 1.0 | 1.4 | 0.7 | 0.5 | 0.7 | 0.3 | 0.5 | 3.3 |
| 4-easy | 14.0 | 17.6 | 6.0 | 2.2 | 2.3 | 1.0 | 1.8 | 1.0 | 0.5 | 0.8 | 0.6 | 0.7 | 4.2 |
| 4-normal | 14.0 | 17.0 | 5.2 | 2.2 | 2.4 | 1.0 | 1.9 | 1.0 | 0.6 | 0.8 | 0.5 | 0.8 | 3.5 |
| 4-hard | 14.0 | 17.1 | 5.3 | 2.2 | 2.3 | 1.0 | 1.9 | 1.0 | 0.5 | 0.8 | 0.5 | 0.7 | 3.6 |
| 6-easy | 12.6 | 19.9 | 4.5 | 2.1 | 4.3 | 1.0 | 2.4 | 1.0 | 0.6 | 0.9 | 0.7 | 0.8 | 4.3 |
| 6-normal | 12.3 | 20.9 | 4.9 | 2.2 | 4.3 | 1.0 | 2.5 | 1.0 | 0.6 | 1.1 | 0.7 | 0.8 | 4.7 |
| 6-hard | 12.3 | 20.4 | 4.7 | 2.2 | 4.3 | 1.0 | 2.4 | 1.0 | 0.5 | 1.0 | 0.7 | 0.9 | 4.5 |
| 8-easy | 13.1 | 21.8 | 4.7 | 4.2 | 4.3 | 1.0 | 3.0 | 1.0 | 0.5 | 0.8 | 0.7 | 0.7 | 3.8 |
| 8-normal | 12.6 | 23.5 | 5.5 | 4.2 | 4.3 | 1.0 | 3.0 | 1.0 | 0.6 | 1.0 | 0.8 | 0.9 | 4.7 |
| 8-hard | 12.4 | 23.5 | 5.6 | 4.2 | 4.3 | 1.0 | 3.2 | 1.0 | 0.5 | 1.0 | 0.7 | 0.8 | 4.6 |
| 2-toddler | 14.0 | 13.4 | 5.0 | 1.4 | 1.5 | 1.0 | 1.4 | 0.6 | 0.5 | 0.7 | 0.5 | 0.6 | 3.4 |
| normal+toddler | 14.0 | 13.8 | 5.2 | 1.4 | 1.5 | 1.0 | 1.4 | 0.6 | 0.5 | 0.8 | 0.5 | 0.6 | 3.4 |

## Exciting moments per run

| Crew | bigSurge | placeDone | bigHaul | pirateDown | whaleSong | jump | clutch | frontNear | frontWarn | bite | catches | passengers | kills |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 6.3 | 7.1 | 4.1 | 0.4 | 0.9 | 2.0 | 1.7 | 1.4 | 0.4 | 0.3 | 102.9 | 0.3 | 0.6 |
| 2-normal | 7.5 | 7.4 | 4.6 | 0.2 | 0.9 | 2.0 | 2.9 | 1.1 | 1.1 | 0.2 | 122.6 | 0.4 | 0.4 |
| 2-hard | 7.7 | 7.4 | 4.6 | 0.3 | 1.0 | 2.0 | 2.9 | 1.0 | 0.3 | 0.2 | 122.7 | 0.4 | 0.5 |
| 4-easy | 0.4 | 8.2 | 5.1 | 1.1 | 0.8 | 1.9 | 2.6 | 1.3 | 0.5 | 0.3 | 298.6 | 0.9 | 2.5 |
| 4-normal | 0.3 | 8.5 | 5.4 | 1.2 | 0.9 | 1.9 | 3.5 | 1.1 | 1.3 | 0.2 | 340.2 | 1.0 | 3.0 |
| 4-hard | 0.5 | 8.3 | 5.2 | 1.2 | 0.8 | 1.9 | 3.6 | 1.1 | 0.3 | 0.3 | 335.6 | 1.1 | 2.8 |
| 6-easy | 0.3 | 6.5 | 4.4 | 1.0 | 0.8 | 1.7 | 2.2 | 0.9 | 0.4 | 0.2 | 442.9 | 0.7 | 3.1 |
| 6-normal | 0.4 | 7.4 | 5.0 | 1.3 | 0.9 | 1.8 | 3.4 | 0.9 | 0.4 | 0.2 | 524.6 | 1.0 | 4.1 |
| 6-hard | 0.3 | 7.1 | 4.9 | 1.2 | 0.7 | 1.8 | 3.1 | 0.9 | 0.4 | 0.2 | 499.3 | 1.0 | 4.0 |
| 8-easy | 0.1 | 6.9 | 4.5 | 1.6 | 0.9 | 1.6 | 2.5 | 0.8 | 0.3 | 0.2 | 597.7 | 1.2 | 6.5 |
| 8-normal | 0.2 | 7.8 | 4.9 | 2.0 | 0.9 | 1.8 | 3.9 | 0.9 | 0.3 | 0.2 | 710.0 | 1.8 | 8.5 |
| 8-hard | 0.3 | 7.9 | 5.1 | 2.0 | 0.8 | 1.8 | 3.9 | 1.0 | 0.3 | 0.3 | 722.6 | 1.7 | 8.5 |
| 2-toddler | 3.5 | 5.2 | 2.0 | 0.6 | 0.7 | 2.0 | 0.3 | 1.5 | 1.0 | 0.8 | 70.1 | 0.1 | 0.6 |
| normal+toddler | 4.4 | 6.5 | 2.9 | 0.5 | 0.9 | 2.0 | 1.1 | 1.9 | 0.8 | 0.7 | 75.3 | 0.3 | 0.6 |

## Busy time per crew member (system time)

Share of system time spent busy (working a job, carrying, at the helm, at a station that needs someone, or walking to a job), and the longest idle stretch (median over crew-runs).

| Crew | Busy by slot | Longest idle by slot (median s) |
|---|---|---|
| 2-easy | 96% · 96% | 1.3 · 1.4 |
| 2-normal | 97% · 97% | 1.2 · 1.1 |
| 2-hard | 97% · 97% | 0.9 · 1.1 |
| 4-easy | 94% · 94% · 95% · 95% | 3.0 · 2.7 · 2.6 · 2.6 |
| 4-normal | 96% · 96% · 95% · 95% | 2.0 · 2.1 · 2.1 · 2.1 |
| 4-hard | 96% · 96% · 95% · 96% | 1.6 · 1.6 · 2.1 · 1.9 |
| 6-easy | 96% · 95% · 96% · 96% · 95% · 96% | 1.7 · 1.9 · 1.7 · 1.8 · 1.8 · 1.7 |
| 6-normal | 96% · 96% · 96% · 95% · 95% · 95% | 1.4 · 1.6 · 1.6 · 1.9 · 2.1 · 1.8 |
| 6-hard | 97% · 96% · 97% · 96% · 96% · 95% | 1.5 · 1.5 · 1.4 · 1.4 · 1.8 · 1.8 |
| 8-easy | 92% · 92% · 92% · 92% · 93% · 93% · 94% · 94% | 2.9 · 3.3 · 3.3 · 3.2 · 2.9 · 2.9 · 2.5 · 2.9 |
| 8-normal | 93% · 93% · 93% · 93% · 93% · 92% · 93% · 93% | 2.9 · 3.5 · 3.0 · 3.1 · 3.2 · 3.4 · 3.1 · 3.2 |
| 8-hard | 94% · 94% · 93% · 93% · 93% · 93% · 92% · 93% | 2.5 · 2.8 · 2.9 · 3.1 · 3.0 · 3.2 · 3.0 · 3.3 |
| 2-toddler | 85% · 85% | 3.7 · 3.9 |
| normal+toddler | 98% · 85% | 0.8 · 4.0 |

## Power made, by kind (share of all base power)

| Crew | hit | dodge | repair | delivery | tune | catch | clutch | surges with 3+ kinds |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 2% | 3% | 4% | 21% | 11% | 56% | 4% | 38% |
| 2-normal | 1% | 3% | 3% | 22% | 10% | 56% | 5% | 39% |
| 2-hard | 1% | 3% | 3% | 21% | 10% | 56% | 5% | 39% |
| 4-easy | 3% | 1% | 2% | 29% | 5% | 57% | 2% | 34% |
| 4-normal | 3% | 1% | 2% | 29% | 5% | 57% | 3% | 32% |
| 4-hard | 3% | 1% | 2% | 30% | 4% | 57% | 3% | 32% |
| 6-easy | 2% | 1% | 2% | 31% | 3% | 60% | 2% | 24% |
| 6-normal | 2% | 1% | 2% | 31% | 3% | 60% | 2% | 25% |
| 6-hard | 2% | 1% | 2% | 31% | 3% | 60% | 2% | 25% |
| 8-easy | 3% | 0% | 2% | 32% | 2% | 59% | 1% | 25% |
| 8-normal | 4% | 0% | 2% | 32% | 2% | 58% | 2% | 26% |
| 8-hard | 4% | 0% | 1% | 32% | 2% | 58% | 2% | 27% |
| 2-toddler | 3% | 1% | 5% | 24% | 12% | 54% | 1% | 30% |
| normal+toddler | 3% | 4% | 4% | 20% | 15% | 51% | 3% | 34% |

## Hull lost per run, by cause

| Crew | shot | rock | gnaw | moth | fire | breach | bite | total |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 3.6 | 5.5 | 4.1 | 12.9 | 0.6 | 2.6 | 1.7 | 31.0 |
| 2-normal | 2.8 | 5.5 | 4.5 | 7.4 | 0.4 | 2.1 | 1.6 | 24.2 |
| 2-hard | 2.7 | 5.3 | 5.6 | 5.2 | 0.3 | 2.0 | 1.3 | 22.5 |
| 4-easy | 3.6 | 9.0 | 4.4 | 11.2 | 0.5 | 2.7 | 2.3 | 33.7 |
| 4-normal | 3.8 | 8.6 | 2.6 | 6.3 | 0.4 | 1.4 | 1.7 | 24.6 |
| 4-hard | 3.7 | 8.4 | 3.3 | 5.0 | 0.3 | 1.6 | 1.8 | 23.9 |
| 6-easy | 4.9 | 11.8 | 4.9 | 6.9 | 0.5 | 2.5 | 1.4 | 32.9 |
| 6-normal | 5.0 | 10.4 | 4.2 | 4.3 | 0.4 | 1.6 | 1.5 | 27.6 |
| 6-hard | 5.2 | 10.8 | 4.0 | 3.0 | 0.3 | 1.6 | 1.5 | 26.4 |
| 8-easy | 5.8 | 10.3 | 5.4 | 5.9 | 0.4 | 2.6 | 1.5 | 31.8 |
| 8-normal | 5.3 | 8.9 | 3.5 | 5.1 | 0.3 | 1.3 | 1.6 | 26.2 |
| 8-hard | 5.9 | 8.9 | 3.0 | 3.8 | 0.3 | 1.1 | 1.6 | 24.6 |
| 2-toddler | 4.1 | 5.9 | 0.1 | 15.5 | 1.7 | 3.0 | 5.6 | 35.9 |
| normal+toddler | 4.3 | 5.4 | 3.3 | 13.3 | 1.2 | 3.2 | 4.8 | 35.6 |

## Parts: pick rate

Pick rate = taken (free pick or bought) / times offered. Bots value parts by a table, so this says more about the bots than the parts.

| Part | Rarity | Offered | On the line at the end | Win owning | Win not owning |
|---|---|---|---|---|---|
| Spark Plug | common | 1028 | 782 | 62% | 50% |
| Lucky Rivet | common | 1078 | 830 | 64% | 49% |
| Fire Bucket | common | 1015 | 721 | 62% | 50% |
| Gun Oil | common | 1037 | 792 | 58% | 51% |
| Cupholder | common | 1097 | 847 | 65% | 48% |
| Swerve Bell | common | 1035 | 759 | 58% | 51% |
| Busy Bee | common | 1087 | 850 | 64% | 48% |
| Pen Pal Antenna | common | 1030 | 598 | 55% | 53% |
| Scrap Magnet | common | 1043 | 577 | 54% | 53% |
| Autopilot | common | 1005 | 672 | 53% | 53% |
| Patch Drone | common | 1054 | 728 | 60% | 51% |
| Echo Chamber | rare | 371 | 284 | 58% | 53% |
| Tuning Fork | rare | 383 | 294 | 64% | 52% |
| Hat Trick | rare | 402 | 330 | 60% | 52% |
| Hot Streak | rare | 405 | 289 | 67% | 51% |
| Hoarder's Pride | rare | 418 | 304 | 73% | 51% |
| Fire Drill | rare | 436 | 263 | 54% | 53% |
| Close Shave | rare | 382 | 230 | 54% | 53% |

## Against this pass's targets

| Measure | Target | Now | |
|---|---|---|---|
| Busy per crew member, Normal | ≥ 80% at every crew size | 2: 97%; 4: 95%; 6: 96%; 8: 93% | ✅ |
| Longest idle stretch, Normal (median over crew-runs) | ≤ 6 s at every crew size | 2: 1.1 s; 4: 2.0 s; 6: 1.7 s; 8: 3.2 s | ✅ |
| Problems at once ≤ crew size | 95% of the time | 100% | ✅ |
| 2 Normal reach the boss | 75% or more | 100% | ✅ |
| 2 Normal win | 45–60% | 78% | ❌ |
| 2 Easy win | 20–30% | 33% | ❌ |
| 8 Normal win | 55–65% | 67% | ❌ |
| Hard doesn't lose to Normal | Hard win ≥ Normal − 5 pts at 2, 4, 6, 8 | 2: 74% vs 78%; 4: 81% vs 84%; 6: 69% vs 71%; 8: 72% vs 67% | ✅ |
| The Devourer catches you (systems 1–2) | now and then, not every time | 11% of systems | ✅ |
| System length | about 2 min | median 84 s | ❌ |
| Hot things + problems ≤ crew size | most of the time | 38% | |
| Busy, all crews (excl. toddlers) | – | 95%; 14% of crew-runs have an idle stretch over 6 s | |

## What's off, and why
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
- The bullets below are from earlier passes; where a number differs, the tables above are right.
- **The trouble budget (critic v3 §1).** `director.trouble` is the crew's hull hits per minute
  lately (a 30 s running average) and `director.troubleCap` their share (0.4 + 1 per crew
  member). Past 80% of it raiders hold fire (keeping their standoff), meteors, patrols, strays
  and the Moth's larvae wait, mines sleep, hazard fields come thinner, and the Moth's blows land
  at 60%. At most one raider per two crew chases at once; they hold off 320 px from the hull's
  edge, spread evenly round the ship, and never overlap the hull or each other; a patrol gives
  up after 40 s. Meteors are slower (130-180 px/s) and announced as they spawn, well off the
  lane. Hits per crew member per minute now sit at about 0.7-1.6 in every condition (was
  0.3-2.7), and pirate and meteor systems lose about the same hull as the rest (see the
  table). System 1 is calm: no field reaches the ship and nothing fires in its first minute
  (gentle fields only after that, thinner); a few systems still take one hit there (an ore rock
  bumped into, or a slow piece).
- **Cargo rides a rail (§3).** Caught ore, salvage and loot hook onto an overhead rail inside the
  hatch and ride to the Core by themselves (`Cargo.ride`, `fromX..toY`), dropping in for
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
- **Modules make a real ship (§5).** Engines bolt on only at the stern, on the spine (and stack);
  rooms bolt on in mirrored pairs at the same rows on both sides, amidships, against the body's
  own wall (never a wing, fin, sponson or pod). Winged and barge ships therefore often have no
  side pairs (only engines): that is the price of keeping wings and sponsons. Round hulls are a
  real egg (7+ wide).
- **Gauge tension (§7).** The gauge holds at most 1.5x its target; full for 14 s and the goal is
  the beacon. It fills about 75% of the way along the route, and the jump follows about 15 s
  later. Targets are x1.9 (systems run about 1.4-1.7 min). The Moth's Lance does at most the
  room built up (10% of her HP to start, then 1/55 of it a second), and power banked before she
  arrives hits her for 12% at most, so her fight is about 60-75 s (median) at every crew size.
- **Hot things + problems <= crew** is often over: "hot" counts every station that has work right
  now, and there is nearly always work now. Problems alone stay within crew size.
