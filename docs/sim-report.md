# Simulation report (rules v2)

Generated 2026-12-23 by `npm run sim` (mockups/src/game/headless.ts): 128 whole Sector 1 runs, 16 per crew config, seeds 1..16, in 256 s.
Rules v2 (docs/redesign.md): each star system is a journey up a winding route to a jump beacon, with places beside it, hazards across it and the Devourer coming up behind; a small, generated ship you build up (and bolt modules onto) in build breaks. Sector 1 = eight stretches of about two minutes: system 1 (calm), 2 and 3 (forks), a port, 4, a quiet 5th, 6, the second port, 7, then 8, the Moth's (sim/map.ts).
Every crew member is a bot standing in for a player. Skill profiles are in src/game/bots.ts, every rule number in src/game/sim/tuning.ts. Run length is game time, build breaks and the fork included (bots build quickly; people will take longer).

## Headline by crew

| Crew | Runs | Reach boss | Win | Win if reached | Run, median min | System, median s | Boss system, median s | Devourer caught you / run | Places done / system | Ship stopped | Busy | Longest idle, median | Crew-runs with an idle > 6 s | Idle > 6 s / crew member / run | Hot ≤ crew | Problems ≤ crew |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 16 | 88% | 88% | 100% | 18.0 | 106 | 85 | 0.3 | 2.9 | 1% | 93% | 4.3 s | 9% | 0.1 | 6% | 100% |
| 2-normal | 16 | 88% | 88% | 100% | 17.5 | 96 | 79 | 0.3 | 2.8 | 1% | 93% | 5.8 s | 38% | 0.5 | 7% | 100% |
| 4-easy | 16 | 69% | 69% | 100% | 19.2 | 110 | 79 | 0.6 | 3.7 | 2% | 90% | 8.7 s | 75% | 1.6 | 31% | 100% |
| 4-normal | 16 | 88% | 88% | 100% | 16.2 | 89 | 76 | 0.6 | 3.5 | 0% | 92% | 7.0 s | 70% | 1.4 | 31% | 100% |
| 6-easy | 16 | 56% | 56% | 100% | 17.3 | 101 | 75 | 0.6 | 3.4 | 1% | 93% | 5.3 s | 42% | 0.9 | 29% | 100% |
| 6-normal | 16 | 100% | 100% | 100% | 17.3 | 86 | 73 | 0.5 | 3.4 | 0% | 94% | 6.0 s | 49% | 0.7 | 28% | 100% |
| 8-easy | 16 | 69% | 69% | 100% | 19.7 | 104 | 74 | 0.4 | 3.5 | 1% | 91% | 7.2 s | 69% | 1.1 | 46% | 100% |
| 8-normal | 16 | 94% | 94% | 100% | 17.7 | 85 | 75 | 0.3 | 3.6 | 0% | 92% | 7.1 s | 74% | 1.1 | 44% | 100% |

## Systems: time, places, the Devourer

Per system played (all crews except toddlers). Flying = moving between places; exploring = at a place (inside its zone); still = sitting still elsewhere; stopped = under 40 px/s, not at a place and nobody working the hatch (pinned or waiting about, at the beacon too: target under 3%). Caught = the Devourer's front reached the ship (a bite, then a jump anyway; in the boss system it keeps biting every few seconds until her hull or yours is gone).

| System | Played | Seconds, median | Flying | Exploring | Still | Stopped | Places there | Places done | Gauge filled | Filled at, median s | Route done when full, median | Full → jump, median s | Caught | Hull lost | Scrap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1: calm | 128 | 90 | 35% | 64% | 1% | 0% | 6.8 | 3.4 | 95% | 71 | 82% | 19 | 5% | 0.9 | 9.8 |
| 2: calm | 52 | 110 | 30% | 70% | 1% | 0% | 8.1 | 3.6 | 92% | 80 | 70% | 21 | 8% | 11.9 | 9.5 |
| 2: nebula | 37 | 113 | 21% | 78% | 1% | 0% | 8.4 | 4.4 | 97% | 92 | 69% | 23 | 3% | 10.0 | 12.5 |
| 2: pirate | 39 | 98 | 35% | 64% | 1% | 0% | 7.7 | 3.7 | 90% | 77 | 76% | 19 | 10% | 15.1 | 12.3 |
| 3: calm | 59 | 101 | 28% | 69% | 3% | 4% | 8.7 | 4.0 | 93% | 74 | 67% | 23 | 14% | 12.7 | 10.4 |
| 3: nebula | 25 | 110 | 18% | 80% | 1% | 0% | 9.0 | 3.8 | 80% | 86 | 57% | 29 | 28% | 14.3 | 10.0 |
| 3: pirate | 44 | 103 | 30% | 69% | 1% | 0% | 7.3 | 4.3 | 91% | 80 | 73% | 23 | 9% | 16.8 | 12.5 |
| 4: calm | 20 | 127 | 28% | 71% | 1% | 1% | 8.2 | 3.3 | 90% | 91 | 71% | 24 | 10% | 18.0 | 9.5 |
| 4: nebula | 65 | 103 | 31% | 67% | 2% | 2% | 7.9 | 3.1 | 95% | 80 | 77% | 22 | 8% | 20.6 | 11.3 |
| 4: pirate | 43 | 97 | 44% | 55% | 1% | 0% | 6.9 | 3.7 | 98% | 71 | 67% | 26 | 5% | 25.7 | 13.8 |
| 5: quiet calm | 58 | 100 | 30% | 69% | 1% | 0% | 7.9 | 2.5 | 98% | 63 | 59% | 25 | 3% | 10.0 | 8.4 |
| 5: quiet nebula | 70 | 90 | 26% | 73% | 1% | 1% | 7.8 | 2.8 | 100% | 68 | 57% | 28 | 1% | 10.9 | 9.3 |
| 6: calm | 38 | 90 | 37% | 63% | 1% | 0% | 7.8 | 3.5 | 95% | 55 | 55% | 33 | 3% | 29.2 | 11.7 |
| 6: nebula | 59 | 97 | 31% | 68% | 1% | 1% | 7.9 | 3.6 | 97% | 59 | 57% | 28 | 3% | 35.8 | 12.1 |
| 6: pirate | 31 | 94 | 37% | 61% | 2% | 1% | 7.1 | 3.4 | 90% | 63 | 53% | 33 | 6% | 37.9 | 13.2 |
| 7: calm | 36 | 96 | 32% | 67% | 1% | 0% | 8.6 | 2.7 | 94% | 52 | 50% | 40 | 11% | 44.5 | 9.9 |
| 7: nebula | 21 | 86 | 34% | 64% | 1% | 1% | 8.2 | 3.3 | 100% | 51 | 51% | 30 | 0% | 34.1 | 11.3 |
| 7: pirate | 60 | 85 | 35% | 63% | 2% | 2% | 7.4 | 3.5 | 95% | 47 | 51% | 31 | 0% | 46.4 | 13.1 |
| 8: the Moth's | 104 | 76 | 27% | 70% | 3% | 1% | 3.4 | 2.6 | 0% | – | – | – | 0% | 20.4 | 3.9 |

## The run's shape

Run length in game minutes, a won run only: time in star systems, in build breaks (bots take about 15 s; people more like 45 s) and at the forks. "With people's breaks" counts every break as 45 s.

| Crew | Won runs | Won run, median min (10%–90%) | In systems | In breaks | With people's breaks |
|---|---|---|---|---|---|
| 2-easy | 14 | 18.3 (16.3–21.0) | 13.7 | 2.6 | 21.6 |
| 2-normal | 14 | 18.0 (14.5–20.3) | 13.4 | 2.8 | 21.3 |
| 4-easy | 11 | 19.6 (17.3–22.3) | 15.4 | 2.7 | 23.3 |
| 4-normal | 14 | 16.2 (14.5–17.6) | 11.9 | 2.3 | 19.8 |
| 6-easy | 9 | 19.4 (15.4–22.1) | 13.9 | 3.0 | 21.8 |
| 6-normal | 16 | 17.3 (14.4–18.8) | 11.9 | 3.1 | 19.8 |
| 8-easy | 11 | 20.6 (17.0–21.8) | 14.6 | 3.4 | 22.5 |
| 8-normal | 15 | 17.7 (15.3–20.5) | 12.4 | 3.8 | 20.3 |

By stretch (all crews except toddlers): how the ship stands on arrival, and what the stretch costs. Runs lost there = of the runs that reached it.

| Stretch | Played | Seconds, median | Hull on arrival | Max hull | Rooms and engines | Hull lost | Scrap in hand | Scrap won | Caught | Runs lost there |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 128 | 90 | 100% | 26.0 | 0.0 | 0.9 | 0.5 | 9.8 | 5% | 0% |
| 2 | 128 | 109 | 100% | 28.6 | 1.0 | 12.3 | 1.3 | 11.2 | 7% | 0% |
| 3 | 128 | 104 | 100% | 34.0 | 2.4 | 14.4 | 4.3 | 11.0 | 15% | 0% |
| 4 | 128 | 101 | 100% | 39.2 | 3.6 | 21.9 | 2.1 | 11.9 | 7% | 0% |
| 5 (quiet) | 128 | 92 | 98% | 44.1 | 4.9 | 10.5 | 7.6 | 8.9 | 2% | 0% |
| 6 | 128 | 94 | 100% | 47.3 | 5.9 | 34.3 | 6.8 | 12.2 | 4% | 9% |
| 7 | 117 | 87 | 100% | 55.4 | 7.3 | 43.6 | 4.5 | 11.8 | 3% | 11% |
| 8 (the Moth) | 104 | 76 | 94% | 58.5 | 8.6 | 20.4 | 8.5 | 3.9 | 0% | 0% |

The same condition or set-piece twice running: 0 of 861 pairs of stretches.

## Missions ("jobs")

Every lane after stretch 1 (not the ports or the Moth's) offers one; its reward is the only free thing at the next break. Done / taken on, by crew (a stretch the run ended in counts as not done).

| Crew | Taken on | Done | rescue | hunt | salvage | mine | outrun | catch | Hearth's heat, mean | Raiders out of every gun's reach | Scrap left at the end |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 94 | 81% | 54% of 28 | 92% of 13 | 100% of 14 | 100% of 20 | 25% of 4 | 93% of 15 | 0.72 | 6% | 17.2 |
| 2-normal | 96 | 82% | 59% of 29 | 87% of 15 | 100% of 12 | 95% of 19 | 50% of 4 | 100% of 17 | 0.74 | 8% | 21.3 |
| 4-easy | 94 | 86% | 79% of 24 | 82% of 17 | 100% of 13 | 84% of 19 | 50% of 4 | 100% of 17 | 0.74 | 8% | 23.6 |
| 4-normal | 96 | 90% | 75% of 20 | 94% of 17 | 100% of 12 | 81% of 21 | 100% of 6 | 100% of 20 | 0.78 | 9% | 24.5 |
| 6-easy | 91 | 81% | 92% of 26 | 75% of 16 | 93% of 14 | 60% of 15 | 25% of 4 | 94% of 16 | 0.76 | 6% | 21.2 |
| 6-normal | 96 | 88% | 86% of 22 | 82% of 17 | 100% of 12 | 83% of 18 | 40% of 5 | 100% of 22 | 0.80 | 8% | 25.0 |
| 8-easy | 95 | 85% | 96% of 28 | 79% of 19 | 100% of 15 | 62% of 13 | 0% of 3 | 94% of 17 | 0.76 | 8% | 27.0 |
| 8-normal | 95 | 87% | 97% of 29 | 75% of 16 | 100% of 14 | 65% of 17 | 0% of 1 | 100% of 18 | 0.79 | 9% | 32.6 |

By kind and by reward (all crews except toddlers). "Got to" = how far along the ones that fell short were; the clock is seconds for an outrun.

| Mission | Taken on | Done | Got to, when short | Seconds, median | Hull lost |
|---|---|---|---|---|---|
| rescue | 206 | 80% | 29% | 101 | 18.6 |
| hunt | 130 | 83% | 75% | 96 | 30.3 |
| salvage | 106 | 99% | 54% | 89 | 25.5 |
| mine | 142 | 80% | 49% | 104 | 21.5 |
| outrun | 31 | 45% | – | 100 | 17.0 |
| catch | 142 | 98% | 61% | 96 | 21.3 |

| Reward | Taken on | Earned |
|---|---|---|
| room | 158 | 87% |
| gun | 108 | 88% |
| hatch | 68 | 85% |
| part | 159 | 83% |
| repair | 142 | 80% |
| scrap | 122 | 89% |

## Run variety: flavours, conditions, set-pieces

Each run deals a flavour (its biome order, common and rare places, the conditions it draws from, its set-pieces and its starting gear: sim/variety.ts); each system gets a condition and a set-piece, and its route a shape. All crews except toddlers.

| Flavour | Runs | Win | Starting gear seen |
|---|---|---|---|
| boneyard | 40 | 75% | hauler, tinker |
| frontier | 8 | 88% | trader |
| raiderreach | 16 | 81% | tinker |
| squalls | 24 | 75% | scout |
| tradelanes | 16 | 88% | cozy, trader |
| wilds | 24 | 92% | cozy, scout |

| Condition (systems 1–7) | Played | Seconds, median | Caught | Hull lost | Cargo fed to the Core |
|---|---|---|---|---|---|
| clear | 80 | 98 | 4% | 14.3 | 72.8 |
| convoy | 151 | 98 | 9% | 16.7 | 113.4 |
| graveyard | 179 | 89 | 5% | 17.9 | 123.5 |
| ionStorm | 95 | 96 | 4% | 20.3 | 66.3 |
| meteors | 113 | 100 | 8% | 23.5 | 88.5 |
| pirates | 129 | 97 | 6% | 27.5 | 86.2 |
| whales | 138 | 103 | 7% | 15.8 | 74.5 |

The trouble budget: hull hits per crew member per minute (mean over systems), Normal crews; and hull lost per system, all crews (excl. toddlers). Conditions are system 2 on; system 1 (calm, any condition) and the Moth's system have their own rows.

| Condition | 2 | 4 | 6 | 8 | Hull lost / system |
|---|---|---|---|---|---|
| system 1 | 0.0 | 0.1 | 0.1 | 0.0 | 0.9 |
| clear | 3.4 | 1.2 | 0.6 | 0.8 | 15.9 |
| convoy | 3.0 | 1.6 | 1.1 | 0.7 | 20.8 |
| graveyard | 3.3 | 2.6 | 1.6 | 1.1 | 23.0 |
| ionStorm | 4.4 | 2.0 | 1.2 | 1.1 | 24.4 |
| meteors | 4.4 | 1.5 | 1.6 | 1.3 | 23.5 |
| pirates | 3.6 | 1.8 | 1.5 | 1.4 | 27.5 |
| whales | 2.9 | 1.8 | 1.2 | 1.3 | 20.0 |
| the Moth's | 2.4 | 0.6 | 0.3 | 0.3 | 20.4 |

System 1 (calm): hull lost 0.9 per system on average; 19% of them lose any; 2% take a hit in their first minute.

| Set-piece | Played | Done (derelict emptied, leviathan's song sung, canyon/island flown) | Seconds, median | Caught |
|---|---|---|---|---|
| canyon | 232 | 93% | 94 | 7% |
| derelict | 233 | 36% | 95 | 3% |
| island | 201 | 84% | 101 | 13% |
| leviathan | 219 | 56% | 97 | 4% |
| moth | 104 | – | 76 | 0% |

Work from outside and the ship's own parts, per run: drifts of loose pieces across the route, pieces reeled in on a hatch's grapple, cargo crates aboard and fed to the Core, passengers hungry again, meteors, raider patrols, derelicts emptied.

| Crew | drift | reel | cargoAboard | fed | hungry | meteor | patrol | derelictDone |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 158.8 | 280.8 | 198.9 | 195.1 | 0.8 | 3.1 | 1.5 | 0.4 |
| 2-normal | 159.7 | 276.4 | 202.0 | 199.1 | 0.4 | 4.6 | 1.3 | 0.5 |
| 4-easy | 291.7 | 718.1 | 553.6 | 545.4 | 6.0 | 5.3 | 2.9 | 0.9 |
| 4-normal | 239.3 | 655.4 | 497.9 | 488.0 | 1.6 | 10.7 | 2.9 | 0.4 |
| 6-easy | 430.7 | 1390.4 | 886.0 | 868.3 | 3.8 | 12.9 | 3.3 | 0.8 |
| 6-normal | 411.3 | 1416.3 | 885.7 | 864.8 | 2.4 | 7.6 | 3.9 | 0.5 |
| 8-easy | 561.5 | 1649.1 | 1288.9 | 1266.8 | 8.5 | 14.5 | 4.9 | 0.8 |
| 8-normal | 471.8 | 1660.1 | 1163.3 | 1139.0 | 6.0 | 13.3 | 4.3 | 1.0 |

## Places finished, by kind (share of those there; all crews except toddlers)

Done / present over every system played. The row "there" is how many of each a system holds on average.

| Crew | cloud | rock | pod | trader | comet | whale | pirates | nebula | all |
|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 63% | 36% | 9% | 8% | 80% | 22% | 71% | 26% | 40% |
| 2-normal | 68% | 43% | 11% | 6% | 73% | 16% | 63% | 15% | 40% |
| 4-easy | 69% | 54% | 19% | 20% | 77% | 30% | 85% | 43% | 49% |
| 4-normal | 77% | 61% | 11% | 10% | 63% | 27% | 89% | 27% | 48% |
| 6-easy | 79% | 35% | 23% | 21% | 58% | 22% | 77% | 40% | 45% |
| 6-normal | 81% | 50% | 20% | 24% | 47% | 19% | 88% | 29% | 48% |
| 8-easy | 74% | 50% | 22% | 16% | 47% | 26% | 89% | 42% | 48% |
| 8-normal | 76% | 51% | 19% | 37% | 43% | 27% | 94% | 35% | 49% |
| there | 1.7 | 1.0 | 1.4 | 0.5 | 0.6 | 1.0 | 0.6 | 0.5 | 7.3 |

## Where runs are lost

| Crew | Losses | Stretch 1 | Stretch 2 | Stretch 3 | Stretch 4 | Stretch 5 | Stretch 6 | Stretch 7 | The Moth: hull | The Moth: Devourer | Other |
|---|---|---|---|---|---|---|---|---|---|---|---|
| all | 24 | 0% | 0% | 0% | 0% | 0% | 46% | 54% | 0% | 0% | 0% |
| 2-easy | 2 | 0% | 0% | 0% | 0% | 0% | 100% | 0% | 0% | 0% | 0% |
| 2-normal | 2 | 0% | 0% | 0% | 0% | 0% | 0% | 100% | 0% | 0% | 0% |
| 4-easy | 5 | 0% | 0% | 0% | 0% | 0% | 40% | 60% | 0% | 0% | 0% |
| 4-normal | 2 | 0% | 0% | 0% | 0% | 0% | 0% | 100% | 0% | 0% | 0% |
| 6-easy | 7 | 0% | 0% | 0% | 0% | 0% | 71% | 29% | 0% | 0% | 0% |
| 6-normal | 0 | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% |
| 8-easy | 5 | 0% | 0% | 0% | 0% | 0% | 20% | 80% | 0% | 0% | 0% |
| 8-normal | 1 | 0% | 0% | 0% | 0% | 0% | 100% | 0% | 0% | 0% | 0% |

The Moth's fight (her arrival to the end), seconds: 2-easy 73 (64–81); 2-normal 67 (60–78); 4-easy 67 (60–71); 4-normal 64 (60–68); 6-easy 63 (59–68); 6-normal 61 (59–69); 8-easy 62 (59–67); 8-normal 63 (60–66).

Boss: reached in 104 runs, beaten in 104; on a loss she had – HP left on average.

## Build breaks and the ship at the end

Build break length (bots ready up quickly), things placed and boxes bought per run, and how many of each thing the ship had at the end.

| Crew | Break, median s | Placed / run | Bought / run | gun | hatch | crank | ammo | snacks | patches | socket | lamp | bunk | arm | part |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 18.2 | 42.1 | 24.4 | 2.1 | 2.7 | 1.0 | 2.4 | 0.8 | 0.9 | 2.4 | 1.6 | 2.8 | 3.8 | 10.1 |
| 2-normal | 19.1 | 43.9 | 24.1 | 2.1 | 3.0 | 1.0 | 2.7 | 0.9 | 0.9 | 2.8 | 1.3 | 2.3 | 4.2 | 10.9 |
| 4-easy | 17.7 | 45.6 | 26.2 | 2.5 | 3.3 | 1.0 | 2.9 | 1.0 | 1.0 | 3.1 | 1.4 | 2.7 | 3.9 | 10.8 |
| 4-normal | 16.5 | 46.7 | 26.1 | 2.4 | 3.3 | 1.0 | 3.4 | 1.0 | 1.0 | 2.9 | 1.4 | 2.5 | 4.1 | 10.9 |
| 6-easy | 18.8 | 49.0 | 24.9 | 3.0 | 5.6 | 1.0 | 3.3 | 1.0 | 0.9 | 2.3 | 1.3 | 2.3 | 4.1 | 10.5 |
| 6-normal | 19.7 | 54.0 | 27.6 | 3.1 | 5.5 | 1.0 | 3.8 | 1.0 | 1.0 | 3.2 | 1.5 | 2.3 | 4.5 | 11.2 |
| 8-easy | 22.0 | 53.8 | 27.4 | 4.0 | 5.8 | 1.0 | 4.4 | 1.0 | 1.0 | 2.4 | 1.3 | 2.1 | 4.4 | 11.2 |
| 8-normal | 23.3 | 56.0 | 28.0 | 4.1 | 5.0 | 1.0 | 4.6 | 1.0 | 1.0 | 2.9 | 1.5 | 2.6 | 4.7 | 11.6 |

## Exciting moments per run

| Crew | bigSurge | placeDone | bigHaul | pirateDown | whaleSong | jump | clutch | frontNear | frontWarn | bite | catches | passengers | kills |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 29.6 | 22.3 | 10.5 | 8.7 | 1.8 | 6.8 | 2.7 | 2.3 | 0.5 | 0.3 | 456.1 | 1.4 | 109.3 |
| 2-normal | 31.7 | 22.3 | 11.3 | 7.8 | 1.3 | 6.9 | 4.3 | 2.7 | 1.7 | 0.3 | 477.1 | 1.9 | 112.7 |
| 4-easy | 4.3 | 27.7 | 12.4 | 11.7 | 2.3 | 6.6 | 4.6 | 2.3 | 0.9 | 0.6 | 1171.3 | 5.3 | 236.6 |
| 4-normal | 7.8 | 27.6 | 14.3 | 10.8 | 2.2 | 6.9 | 6.9 | 1.9 | 0.9 | 0.6 | 1064.9 | 3.2 | 278.6 |
| 6-easy | 0.4 | 24.6 | 12.6 | 14.4 | 1.6 | 6.3 | 5.3 | 2.2 | 0.8 | 0.6 | 1824.5 | 7.1 | 245.0 |
| 6-normal | 5.6 | 27.4 | 15.1 | 16.6 | 1.5 | 7.0 | 7.7 | 1.9 | 1.1 | 0.5 | 1850.9 | 5.7 | 297.9 |
| 8-easy | 1.4 | 26.8 | 14.0 | 18.0 | 1.8 | 6.6 | 7.7 | 2.3 | 0.9 | 0.4 | 2626.1 | 9.4 | 361.2 |
| 8-normal | 1.4 | 28.3 | 13.9 | 18.1 | 2.0 | 6.9 | 9.4 | 1.6 | 0.8 | 0.3 | 2407.2 | 8.3 | 390.2 |

## Busy time per crew member (system time)

Share of system time spent busy (working a job, carrying, at the helm, at a station that needs someone, or walking to a job), and the longest idle stretch (median over crew-runs).

| Crew | Busy by slot | Longest idle by slot (median s) |
|---|---|---|
| 2-easy | 93% · 92% | 4.6 · 4.1 |
| 2-normal | 93% · 94% | 5.9 · 5.7 |
| 4-easy | 90% · 90% · 90% · 91% | 7.7 · 8.7 · 10.0 · 9.3 |
| 4-normal | 92% · 92% · 91% · 91% | 6.7 · 6.8 · 7.3 · 8.3 |
| 6-easy | 93% · 92% · 92% · 93% · 93% · 93% | 5.8 · 4.4 · 7.5 · 6.2 · 5.2 · 5.1 |
| 6-normal | 94% · 93% · 93% · 95% · 93% · 94% | 5.8 · 5.7 · 6.4 · 5.8 · 6.0 · 6.1 |
| 8-easy | 90% · 91% · 90% · 90% · 91% · 90% · 91% · 92% | 7.3 · 6.8 · 7.8 · 8.1 · 8.0 · 6.6 · 10.6 · 6.0 |
| 8-normal | 93% · 91% · 92% · 92% · 90% · 92% · 92% · 93% | 6.8 · 6.9 · 8.1 · 6.7 · 9.1 · 6.8 · 7.6 · 7.5 |

## Power made, by kind (share of all base power)

| Crew | hit | dodge | repair | delivery | tune | catch | clutch | surges with 3+ kinds |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 24% | 1% | 3% | 19% | 9% | 42% | 2% | 45% |
| 2-normal | 23% | 1% | 1% | 21% | 6% | 44% | 3% | 37% |
| 4-easy | 18% | 0% | 2% | 28% | 5% | 45% | 1% | 46% |
| 4-normal | 20% | 0% | 1% | 25% | 5% | 46% | 2% | 48% |
| 6-easy | 14% | 0% | 2% | 30% | 4% | 48% | 1% | 43% |
| 6-normal | 14% | 0% | 1% | 29% | 3% | 50% | 1% | 45% |
| 8-easy | 12% | 0% | 1% | 33% | 3% | 51% | 1% | 40% |
| 8-normal | 13% | 0% | 1% | 31% | 3% | 50% | 1% | 44% |

## Hull lost per run, by cause

| Crew | shot | rock | gnaw | moth | fire | breach | bite | total |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 14.4 | 50.5 | 65.9 | 27.7 | 2.8 | 5.0 | 1.4 | 167.9 |
| 2-normal | 11.7 | 56.8 | 54.1 | 12.5 | 0.9 | 4.1 | 2.2 | 142.2 |
| 4-easy | 22.2 | 51.9 | 74.7 | 13.7 | 1.5 | 4.0 | 2.9 | 171.0 |
| 4-normal | 17.5 | 47.0 | 42.5 | 7.9 | 1.0 | 2.3 | 3.9 | 122.1 |
| 6-easy | 23.8 | 59.6 | 65.6 | 13.8 | 1.8 | 4.7 | 4.0 | 173.4 |
| 6-normal | 28.9 | 55.3 | 33.4 | 9.0 | 1.4 | 2.8 | 3.1 | 133.9 |
| 8-easy | 27.4 | 49.2 | 68.1 | 14.4 | 1.7 | 3.4 | 2.4 | 166.5 |
| 8-normal | 23.5 | 41.8 | 49.4 | 9.6 | 1.3 | 2.7 | 1.6 | 129.9 |

## Parts: pick rate

Pick rate = taken (free pick or bought) / times offered. Bots value parts by a table, so this says more about the bots than the parts.

| Part | Rarity | Offered | On the line at the end | Win owning | Win not owning |
|---|---|---|---|---|---|
| Spark Plug | common | 174 | 81 | 79% | 85% |
| Lucky Rivet | common | 187 | 87 | 82% | 80% |
| Fire Bucket | common | 170 | 75 | 87% | 74% |
| Gun Oil | common | 177 | 86 | 85% | 74% |
| Cupholder | common | 172 | 81 | 85% | 74% |
| Swerve Bell | common | 178 | 75 | 80% | 83% |
| Busy Bee | common | 190 | 90 | 87% | 68% |
| Pen Pal Antenna | common | 170 | 66 | 85% | 77% |
| Scrap Magnet | common | 161 | 57 | 77% | 85% |
| Autopilot | common | 173 | 47 | 79% | 83% |
| Patch Drone | common | 183 | 71 | 83% | 79% |
| Echo Chamber | rare | 74 | 38 | 87% | 79% |
| Tuning Fork | rare | 56 | 28 | 93% | 78% |
| Hat Trick | rare | 64 | 40 | 90% | 77% |
| Hot Streak | rare | 54 | 25 | 92% | 79% |
| Hoarder's Pride | rare | 66 | 27 | 85% | 80% |
| Fire Drill | rare | 74 | 21 | 90% | 79% |
| Close Shave | rare | 67 | 20 | 70% | 83% |

## Against this pass's targets

| Measure | Target | Now | |
|---|---|---|---|
| Busy per crew member, Normal | ≥ 90% at every crew size | 2: 93%; 4: 92%; 6: 94%; 8: 92% | ✅ |
| Longest idle stretch, Normal (median over crew-runs) | ≤ 6 s at every crew size | 2: 5.8 s; 4: 7.0 s; 6: 6.0 s; 8: 7.1 s | ❌ |
| Problems at once ≤ crew size | 95% of the time | 100% | ✅ |
| Normal win | 55–75% at 2, 4, 6, 8 | 2: 88%; 4: 88%; 6: 100%; 8: 94% | ❌ |
| Easy win | 25% or more at 2, 4, 6, 8 | 2: 88%; 4: 69%; 6: 56%; 8: 69% | ✅ |
| Missions done, Normal | 50–80% of stretches, every kind doable | 2: 82%; 4: 90%; 6: 88%; 8: 87% | ❌ |
| Raiders out of every gun's reach | under 10% of their chase | 2: 8%; 4: 9%; 6: 8%; 8: 9% | ✅ |
| The Hearth's heat, Normal | 0.6–0.9 | 2: 0.74; 4: 0.78; 6: 0.80; 8: 0.79 | ✅ |
| The Moth's fight | 60–90 s | 2: 67 s; 4: 64 s; 6: 61 s; 8: 63 s | ✅ |
| Scrap left unspent, Normal | mostly used | 2: 21.3; 4: 24.5; 6: 25.0; 8: 32.6 | |
| A won run (with bots' build breaks) | 14–20 min | median 17.9 min | ✅ |
| Ship stopped | under 3% of system time | 2-easy: 1%; 2: 1%; 4: 0%; 6: 0%; 8: 0% | ✅ |
| Losses spread | no stretch over 60% of them | worst, all crews: 54%; 2: 100%; 4: 100%; 6: 0%; 8: 100% | ✅ |
| 2 Normal reach the Moth | – | 88% | |
| Hard doesn't lose to Normal | Hard win ≥ Normal − 5 pts at 2, 4, 6, 8 | 2: – vs 88%; 4: – vs 88%; 6: – vs 100%; 8: – vs 94% | ❌ |
| The Devourer catches you (systems 1–7) | now and then, not every time | 6% of systems | ✅ |
| System length | about 2 min | median 97 s | ✅ |
| Hot things + problems ≤ crew size | most of the time | 28% | |
| Busy, all crews (excl. toddlers) | – | 92%; 59% of crew-runs have an idle stretch over 6 s | |

## What's off, and why
- **Making sense of it (Ethan, 20 Dec): the Hearth flies the ship.** Power landing in the Core warms
  it (`ship.heat`), time cools it, and the ship's speed follows: 0.68x stone cold, full speed from
  0.8 up. The gain is per crew factor, so a pair and a crew of eight keep it about as warm. Each
  stretch starts at 0.7 or better.
- **Jobs (missions.ts).** Every fork lane offers one that suits what it holds, and the stretch is
  given what it needs with at least one to spare. A hunt sends raiders to you until there have
  been enough; salvage drifts are thicker; a mining job's rocks sit nearer the lane and break in
  half the hits. The goal picker leans toward the job and stays up to 32 s past a full gauge for
  it. Nothing about a job is ever needed to jump.
- **Rewards are earned.** The job's reward is the only free thing at a break. Everything else has a
  price, duplicates are rarely offered, each room makes the next one dearer, and a repair past
  full hull thickens the hull, so there's always something to spend on.
- **Gun reach (reach.ts).** A gun swings up to 125 degrees either side of straight out, less where
  its shots would cross more than 220 px of the ship's own hull (never under 107). Raiders and the
  Moth only hold where a gun aboard can reach. "Raiders out of every gun's reach" counts every
  second of a chase, including flying in from off the screen, which is nearly all of it: once
  settled they were out of reach for about 1% of the time.
- **Catching up.** Trouble starts gentler and ends harder than before (T.danger, 0.7 to 1.7), a
  battered crew gets more mended at a break, and hits land at half once the hull is under 45%
  (T.mercy). That helps weaker crews most; T.dangerCrew is what balances the crew sizes.
- **Who it's tuned for.** Weaker (Easy) crews win about two thirds to four fifths of runs, since
  first-time players are nearer those than the Normal bots, who never forget a job. That leaves
  Normal well above its 55-75% target on purpose, until real playtests say otherwise. Fixing things
  mends the hull a little (T.fixMend), which lifts weaker crews most; the late stretches and the
  Moth hit harder to make up for it, so most losses now come in stretches 6 and 7.
- **Job sizes are set against bots**, who catch far more than people will (a crew of eight reels in
  about 200 pieces a stretch). "salvage" and "catch" are the first to check with real players:
  T.missionNeed.
- **Eight stretches (Ethan, 18 Dec: more short ones, not fewer long ones).** Calm, two forks, a port,
  a fork, a quiet stretch, a fork, the second port, a fork, then the Moth's. Trouble rises with
  the stretch (T.danger), by crew size too (T.dangerCrew); the quiet one and the ports are the
  breathers. The lanes ahead never repeat the condition or set-piece you're in, and pirate lanes
  pay 2 more scrap, nebulas 1.
- **The longer run's economy.** Catches pay at most 2 scrap a stretch, the Scrap Magnet stops at 3 a
  stretch, and rooms are for sale after stretches 3, 5 and 6 (the rest are earned), so the ship
  grows over the run instead of filling up by the second port. Each room adds 2 max hull; each
  break mends 4 (or half of what's missing) and sells a repair (10 for 4 scrap; a port sells two, 20 for 6).
- **Stops.** Long stalls were the ship caught in a pocket between two bodies, a round body in a
  notch of a grown hull, a lane corner, or two crew head-on in a doorway: each now works itself
  free. Waiting at the beacon with the gauge short is a slow holding circle. "Alongside a place" is
  measured from the hull (it grows), mining from gun range and the derelict count as work.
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
- **Waves (22 Dec).** Little moths come in waves (sim/waves.ts): one in stretch 1, up to three later,
  each bigger. Rocks come less often and hit softer to make room for them. A gun put on a gun joins
  it (three levels); twists after stretches 2, 4 and 6 make the rest of the run harder for a reward.
- The bullets below are from earlier passes; where a number differs, the tables above are right.
- **The trouble budget (critic v3 §1).** `director.trouble` is the crew's hull hits per minute
  lately (a 30 s running average) and `director.troubleCap` their share (0.4 + 1 per crew
  member). Past 80% of it raiders hold fire (keeping their standoff), meteors, patrols
  and the Moth's larvae wait, mines sleep, hazard fields come thinner, and the Moth's blows land
  at 60%. At most one raider per two crew chases at once; they hold off 320 px from the hull's
  edge, spread evenly round the ship, and never overlap the hull or each other; a patrol gives
  up after 40 s. Meteors are slower (130-180 px/s) and announced as they spawn, well off the
  lane. Hits per crew member per minute now sit at about 0.7-1.6 in every condition (was
  0.3-2.7), and pirate and meteor systems lose about the same hull as the rest (see the
  table). System 1 is calm: no field reaches the ship and nothing fires in its first minute
  (gentle fields only after that, thinner); a few systems still take one hit there (an ore rock
  bumped into, or a slow piece).
- **Cargo carries itself (§3).** Caught ore, salvage and loot glide from the hatch to the Core
  by themselves (`Cargo.ride`, `fromX..toY`), dropping in for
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
- **The ship grows a room at a time (22 Dec).** She starts as one plain room; every break offers two
  loose rooms (three at a port) and one is kept. Rooms are 3x3 with one door, on a fixed grid: two
  places a side, more on the outer wall of rooms already there, engines at the stern.
- **Gauge tension (§7).** The gauge holds at most 1.5x its target; full for 14 s and the goal is
  the beacon. It fills about 75% of the way along the route, and the jump follows about 15 s
  later. Targets are x1.9 (systems run about 1.4-1.7 min). The Moth's Lance does at most the
  room built up (8% of her HP to start, then 1/73 of it a second), and power banked before she
  arrives hits her for 12% at most: that is what sets how long her fight lasts.
- **Hot things + problems <= crew** is often over: "hot" counts every station that has work right
  now, and there is nearly always work now. Problems alone stay within crew size.
