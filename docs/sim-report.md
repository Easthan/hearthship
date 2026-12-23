# Simulation report (rules v2)

Generated 2026-12-23 by `npm run sim` (mockups/src/game/headless.ts): 128 whole Sector 1 runs, 16 per crew config, seeds 1..16, in 232 s.
Rules v2 (docs/redesign.md): each star system is a journey up a winding route to a jump beacon, with places beside it, hazards across it and the Devourer coming up behind; a small, generated ship you build up (and bolt modules onto) in build breaks. Sector 1 = eight stretches of about two minutes: system 1 (calm), 2 and 3 (forks), a port, 4, a quiet 5th, 6, the second port, 7, then 8, the Moth's (sim/map.ts).
Every crew member is a bot standing in for a player. Skill profiles are in src/game/bots.ts, every rule number in src/game/sim/tuning.ts. Run length is game time, build breaks and the fork included (bots build quickly; people will take longer).

## Headline by crew

| Crew | Runs | Reach boss | Win | Win if reached | Run, median min | System, median s | Boss system, median s | Devourer caught you / run | Places done / system | Ship stopped | Busy | Longest idle, median | Crew-runs with an idle > 6 s | Idle > 6 s / crew member / run | Hot ≤ crew | Problems ≤ crew |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 16 | 88% | 88% | 100% | 18.1 | 101 | 89 | 0.4 | 3.0 | 1% | 93% | 4.4 s | 16% | 0.3 | 6% | 100% |
| 2-normal | 16 | 81% | 81% | 100% | 17.0 | 95 | 80 | 0.4 | 3.0 | 1% | 93% | 6.1 s | 56% | 0.6 | 7% | 100% |
| 4-easy | 16 | 88% | 88% | 100% | 17.5 | 96 | 77 | 0.7 | 3.6 | 1% | 93% | 5.4 s | 31% | 0.5 | 31% | 100% |
| 4-normal | 16 | 94% | 94% | 100% | 16.8 | 87 | 75 | 0.8 | 3.3 | 0% | 92% | 6.9 s | 66% | 1.0 | 30% | 100% |
| 6-easy | 16 | 81% | 81% | 100% | 17.7 | 90 | 78 | 0.2 | 3.2 | 0% | 95% | 3.9 s | 20% | 0.2 | 25% | 100% |
| 6-normal | 16 | 88% | 88% | 100% | 17.1 | 85 | 75 | 0.4 | 3.2 | 0% | 94% | 5.7 s | 47% | 0.7 | 26% | 100% |
| 8-easy | 16 | 63% | 63% | 100% | 17.5 | 97 | 77 | 0.5 | 3.4 | 1% | 92% | 5.5 s | 41% | 0.9 | 45% | 100% |
| 8-normal | 16 | 88% | 88% | 100% | 16.0 | 84 | 74 | 0.6 | 3.4 | 0% | 93% | 6.7 s | 65% | 0.9 | 48% | 100% |

## Systems: time, places, the Devourer

Per system played (all crews except toddlers). Flying = moving between places; exploring = at a place (inside its zone); still = sitting still elsewhere; stopped = under 40 px/s, not at a place and nobody working the hatch (pinned or waiting about, at the beacon too: target under 3%). Caught = the Devourer's front reached the ship (a bite, then a jump anyway; in the boss system it keeps biting every few seconds until her hull or yours is gone).

| System | Played | Seconds, median | Flying | Exploring | Still | Stopped | Places there | Places done | Gauge filled | Filled at, median s | Route done when full, median | Full → jump, median s | Caught | Hull lost | Scrap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1: calm | 128 | 82 | 37% | 62% | 1% | 0% | 6.9 | 3.2 | 96% | 63 | 79% | 17 | 4% | 0.8 | 9.8 |
| 2: calm | 55 | 104 | 34% | 64% | 2% | 2% | 8.3 | 3.5 | 93% | 73 | 70% | 21 | 9% | 11.6 | 9.3 |
| 2: nebula | 32 | 113 | 25% | 74% | 1% | 0% | 8.6 | 4.1 | 94% | 93 | 68% | 26 | 9% | 9.7 | 12.3 |
| 2: pirate | 41 | 105 | 35% | 63% | 2% | 0% | 7.9 | 3.8 | 93% | 79 | 79% | 17 | 7% | 13.7 | 12.6 |
| 3: calm | 59 | 97 | 29% | 69% | 1% | 1% | 8.7 | 3.3 | 90% | 70 | 64% | 25 | 12% | 12.4 | 9.1 |
| 3: nebula | 25 | 90 | 24% | 75% | 1% | 0% | 8.5 | 4.0 | 92% | 55 | 60% | 27 | 8% | 13.3 | 11.6 |
| 3: pirate | 44 | 94 | 34% | 65% | 1% | 1% | 7.3 | 4.1 | 95% | 69 | 74% | 19 | 9% | 19.1 | 12.1 |
| 4: calm | 18 | 127 | 25% | 74% | 1% | 1% | 8.2 | 3.5 | 100% | 88 | 81% | 28 | 0% | 20.5 | 9.2 |
| 4: nebula | 66 | 101 | 30% | 69% | 1% | 1% | 7.9 | 3.2 | 97% | 73 | 67% | 23 | 5% | 23.8 | 11.6 |
| 4: pirate | 44 | 92 | 39% | 59% | 1% | 0% | 7.0 | 3.5 | 98% | 66 | 63% | 28 | 5% | 26.6 | 13.8 |
| 5: quiet calm | 57 | 86 | 28% | 69% | 3% | 2% | 8.0 | 2.9 | 98% | 59 | 64% | 26 | 11% | 11.7 | 9.0 |
| 5: quiet nebula | 69 | 93 | 25% | 75% | 1% | 0% | 7.7 | 2.7 | 99% | 62 | 61% | 29 | 4% | 12.2 | 8.8 |
| 6: calm | 40 | 94 | 37% | 62% | 1% | 1% | 7.7 | 3.1 | 98% | 65 | 58% | 27 | 8% | 39.5 | 10.8 |
| 6: nebula | 57 | 84 | 33% | 66% | 1% | 1% | 7.6 | 3.0 | 95% | 50 | 51% | 32 | 7% | 32.3 | 11.8 |
| 6: pirate | 29 | 87 | 42% | 57% | 1% | 1% | 6.8 | 3.4 | 93% | 51 | 63% | 25 | 7% | 37.5 | 13.4 |
| 7: calm | 40 | 92 | 34% | 65% | 1% | 1% | 8.6 | 3.0 | 90% | 53 | 51% | 39 | 18% | 47.0 | 10.5 |
| 7: nebula | 22 | 84 | 33% | 66% | 0% | 0% | 8.2 | 3.5 | 100% | 53 | 67% | 33 | 5% | 50.4 | 11.7 |
| 7: pirate | 57 | 87 | 37% | 62% | 2% | 1% | 7.5 | 3.9 | 95% | 55 | 54% | 29 | 5% | 48.9 | 13.5 |
| 8: the Moth's | 107 | 77 | 27% | 70% | 3% | 1% | 3.4 | 2.5 | 0% | – | – | – | 0% | 22.0 | 3.9 |

## The run's shape

Run length in game minutes, a won run only: time in star systems, in build breaks (bots take about 15 s; people more like 45 s) and at the forks. "With people's breaks" counts every break as 45 s.

| Crew | Won runs | Won run, median min (10%–90%) | In systems | In breaks | With people's breaks |
|---|---|---|---|---|---|
| 2-easy | 14 | 18.3 (15.9–19.8) | 14.2 | 2.6 | 22.1 |
| 2-normal | 13 | 17.0 (16.1–19.2) | 12.7 | 2.5 | 20.6 |
| 4-easy | 14 | 17.5 (16.2–21.5) | 13.6 | 2.3 | 21.5 |
| 4-normal | 15 | 16.8 (14.4–19.5) | 11.8 | 2.7 | 19.7 |
| 6-easy | 13 | 17.8 (15.3–18.9) | 13.1 | 2.5 | 20.9 |
| 6-normal | 14 | 17.1 (14.8–17.4) | 12.2 | 2.9 | 20.1 |
| 8-easy | 10 | 18.2 (17.1–19.9) | 13.2 | 2.8 | 21.1 |
| 8-normal | 14 | 17.3 (14.4–22.3) | 12.0 | 3.0 | 19.9 |

By stretch (all crews except toddlers): how the ship stands on arrival, and what the stretch costs. Runs lost there = of the runs that reached it.

| Stretch | Played | Seconds, median | Hull on arrival | Max hull | Rooms and engines | Hull lost | Scrap in hand | Scrap won | Caught | Runs lost there |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 128 | 82 | 100% | 26.0 | 0.0 | 0.8 | 0.5 | 9.8 | 4% | 0% |
| 2 | 128 | 105 | 100% | 28.4 | 1.0 | 11.8 | 1.3 | 11.1 | 9% | 0% |
| 3 | 128 | 96 | 100% | 33.8 | 2.5 | 14.8 | 4.3 | 10.6 | 10% | 0% |
| 4 | 128 | 99 | 100% | 38.7 | 3.6 | 24.3 | 2.5 | 12.0 | 4% | 2% |
| 5 (quiet) | 126 | 92 | 99% | 43.6 | 4.9 | 12.0 | 7.7 | 8.9 | 7% | 0% |
| 6 | 126 | 88 | 100% | 46.8 | 6.0 | 35.8 | 7.8 | 11.8 | 7% | 6% |
| 7 | 119 | 87 | 99% | 54.4 | 7.5 | 48.5 | 6.6 | 12.2 | 9% | 10% |
| 8 (the Moth) | 107 | 77 | 92% | 57.7 | 8.7 | 22.0 | 10.1 | 3.9 | 0% | 0% |

The same condition or set-piece twice running: 0 of 862 pairs of stretches.

## Missions ("jobs")

Every lane after stretch 1 (not the ports or the Moth's) offers one; its reward is the only free thing at the next break. Done / taken on, by crew (a stretch the run ended in counts as not done).

| Crew | Taken on | Done | rescue | hunt | salvage | mine | outrun | catch | Hearth's heat, mean | Raiders out of every gun's reach | Scrap left at the end |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 95 | 82% | 57% of 28 | 92% of 13 | 100% of 14 | 100% of 20 | 25% of 4 | 94% of 16 | 0.74 | 6% | 21.3 |
| 2-normal | 96 | 79% | 66% of 29 | 87% of 15 | 92% of 12 | 89% of 19 | 50% of 4 | 82% of 17 | 0.74 | 6% | 19.1 |
| 4-easy | 95 | 92% | 77% of 26 | 100% of 16 | 100% of 13 | 100% of 18 | 50% of 4 | 100% of 18 | 0.75 | 8% | 29.0 |
| 4-normal | 96 | 89% | 85% of 27 | 100% of 16 | 100% of 15 | 83% of 18 | 20% of 5 | 100% of 15 | 0.77 | 10% | 28.9 |
| 6-easy | 94 | 85% | 79% of 24 | 93% of 14 | 100% of 14 | 75% of 20 | 50% of 6 | 100% of 16 | 0.78 | 8% | 21.9 |
| 6-normal | 93 | 85% | 85% of 27 | 75% of 16 | 100% of 12 | 71% of 17 | 100% of 4 | 94% of 17 | 0.79 | 10% | 25.1 |
| 8-easy | 94 | 77% | 74% of 23 | 76% of 17 | 100% of 14 | 56% of 18 | 40% of 5 | 94% of 17 | 0.76 | 11% | 22.5 |
| 8-normal | 92 | 83% | 86% of 21 | 95% of 19 | 100% of 11 | 56% of 18 | 43% of 7 | 100% of 16 | 0.78 | 14% | 27.5 |

By kind and by reward (all crews except toddlers). "Got to" = how far along the ones that fell short were; the clock is seconds for an outrun.

| Mission | Taken on | Done | Got to, when short | Seconds, median | Hull lost |
|---|---|---|---|---|---|
| rescue | 205 | 76% | 42% | 101 | 19.5 |
| hunt | 126 | 90% | 65% | 88 | 28.7 |
| salvage | 105 | 99% | 50% | 88 | 29.4 |
| mine | 148 | 79% | 45% | 99 | 23.9 |
| outrun | 39 | 46% | – | 97 | 20.5 |
| catch | 132 | 95% | 72% | 87 | 24.6 |

| Reward | Taken on | Earned |
|---|---|---|
| room | 168 | 84% |
| gun | 105 | 85% |
| hatch | 76 | 75% |
| part | 151 | 85% |
| repair | 134 | 83% |
| scrap | 121 | 88% |

## Run variety: flavours, conditions, set-pieces

Each run deals a flavour (its biome order, common and rare places, the conditions it draws from, its set-pieces and its starting gear: sim/variety.ts); each system gets a condition and a set-piece, and its route a shape. All crews except toddlers.

| Flavour | Runs | Win | Starting gear seen |
|---|---|---|---|
| boneyard | 40 | 80% | hauler, tinker |
| frontier | 8 | 75% | trader |
| raiderreach | 16 | 88% | tinker |
| squalls | 24 | 83% | scout |
| tradelanes | 16 | 94% | cozy, trader |
| wilds | 24 | 83% | cozy, scout |

| Condition (systems 1–7) | Played | Seconds, median | Caught | Hull lost | Cargo fed to the Core |
|---|---|---|---|---|---|
| clear | 90 | 90 | 8% | 19.9 | 72.7 |
| convoy | 146 | 94 | 8% | 20.3 | 99.3 |
| graveyard | 173 | 88 | 6% | 17.6 | 116.6 |
| ionStorm | 101 | 93 | 7% | 22.2 | 71.4 |
| meteors | 109 | 100 | 7% | 26.2 | 86.6 |
| pirates | 121 | 90 | 7% | 27.6 | 73.6 |
| whales | 143 | 91 | 8% | 15.1 | 66.5 |

The trouble budget: hull hits per crew member per minute (mean over systems), Normal crews; and hull lost per system, all crews (excl. toddlers). Conditions are system 2 on; system 1 (calm, any condition) and the Moth's system have their own rows.

| Condition | 2 | 4 | 6 | 8 | Hull lost / system |
|---|---|---|---|---|---|
| system 1 | 0.0 | 0.0 | 0.1 | 0.0 | 0.8 |
| clear | 3.9 | 2.0 | 2.3 | 1.1 | 21.8 |
| convoy | 3.8 | 3.4 | 2.3 | 1.5 | 25.7 |
| graveyard | 3.8 | 2.8 | 1.4 | 1.6 | 22.8 |
| ionStorm | 3.7 | 1.8 | 2.6 | 1.9 | 26.4 |
| meteors | 4.1 | 2.3 | 2.0 | 1.7 | 26.2 |
| pirates | 3.8 | 3.3 | 1.8 | 1.4 | 27.6 |
| whales | 2.2 | 2.1 | 1.5 | 1.7 | 19.1 |
| the Moth's | 1.9 | 1.1 | 0.7 | 0.7 | 22.0 |

System 1 (calm): hull lost 0.8 per system on average; 23% of them lose any; 2% take a hit in their first minute.

| Set-piece | Played | Done (derelict emptied, leviathan's song sung, canyon/island flown) | Seconds, median | Caught |
|---|---|---|---|---|
| canyon | 241 | 91% | 94 | 11% |
| derelict | 227 | 33% | 88 | 2% |
| island | 195 | 84% | 94 | 14% |
| leviathan | 220 | 54% | 90 | 2% |
| moth | 107 | – | 77 | 0% |

Work from outside and the ship's own parts, per run: drifts of loose pieces across the route, pieces reeled in on a hatch's grapple, cargo crates aboard and fed to the Core, passengers hungry again, meteors, raider patrols, derelicts emptied.

| Crew | drift | reel | cargoAboard | fed | hungry | meteor | patrol | derelictDone |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 162.6 | 335.9 | 242.6 | 237.3 | 0.7 | 2.2 | 1.4 | 0.6 |
| 2-normal | 167.3 | 312.4 | 204.2 | 200.9 | 0.7 | 5.4 | 1.1 | 0.5 |
| 4-easy | 287.1 | 763.9 | 586.8 | 577.6 | 4.9 | 4.7 | 2.8 | 0.6 |
| 4-normal | 270.8 | 772.2 | 525.0 | 514.8 | 2.1 | 6.7 | 2.6 | 0.8 |
| 6-easy | 398.3 | 1361.7 | 800.6 | 786.4 | 3.4 | 4.9 | 2.8 | 0.4 |
| 6-normal | 400.2 | 1325.1 | 769.6 | 758.2 | 3.5 | 10.8 | 3.3 | 0.8 |
| 8-easy | 441.9 | 1582.6 | 1035.5 | 1019.1 | 7.5 | 12.8 | 4.4 | 0.4 |
| 8-normal | 465.2 | 1800.5 | 1051.6 | 1036.2 | 6.1 | 11.7 | 4.8 | 0.6 |

## Places finished, by kind (share of those there; all crews except toddlers)

Done / present over every system played. The row "there" is how many of each a system holds on average.

| Crew | cloud | rock | pod | trader | comet | whale | pirates | nebula | all |
|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 70% | 36% | 9% | 11% | 82% | 22% | 68% | 25% | 42% |
| 2-normal | 73% | 41% | 12% | 8% | 72% | 22% | 67% | 24% | 43% |
| 4-easy | 75% | 60% | 17% | 27% | 64% | 25% | 85% | 30% | 50% |
| 4-normal | 76% | 47% | 16% | 17% | 69% | 19% | 90% | 21% | 46% |
| 6-easy | 80% | 39% | 18% | 25% | 52% | 19% | 87% | 29% | 44% |
| 6-normal | 74% | 40% | 20% | 34% | 49% | 13% | 82% | 23% | 43% |
| 8-easy | 70% | 47% | 11% | 24% | 59% | 24% | 87% | 34% | 45% |
| 8-normal | 70% | 54% | 23% | 21% | 46% | 26% | 90% | 31% | 47% |
| there | 1.7 | 1.0 | 1.4 | 0.4 | 0.6 | 1.0 | 0.6 | 0.5 | 7.3 |

## Where runs are lost

| Crew | Losses | Stretch 1 | Stretch 2 | Stretch 3 | Stretch 4 | Stretch 5 | Stretch 6 | Stretch 7 | The Moth: hull | The Moth: Devourer | Other |
|---|---|---|---|---|---|---|---|---|---|---|---|
| all | 21 | 0% | 0% | 0% | 10% | 0% | 33% | 57% | 0% | 0% | 0% |
| 2-easy | 2 | 0% | 0% | 0% | 0% | 0% | 50% | 50% | 0% | 0% | 0% |
| 2-normal | 3 | 0% | 0% | 0% | 0% | 0% | 0% | 100% | 0% | 0% | 0% |
| 4-easy | 2 | 0% | 0% | 0% | 0% | 0% | 50% | 50% | 0% | 0% | 0% |
| 4-normal | 1 | 0% | 0% | 0% | 0% | 0% | 0% | 100% | 0% | 0% | 0% |
| 6-easy | 3 | 0% | 0% | 0% | 0% | 0% | 67% | 33% | 0% | 0% | 0% |
| 6-normal | 2 | 0% | 0% | 0% | 50% | 0% | 0% | 50% | 0% | 0% | 0% |
| 8-easy | 6 | 0% | 0% | 0% | 0% | 0% | 33% | 67% | 0% | 0% | 0% |
| 8-normal | 2 | 0% | 0% | 0% | 50% | 0% | 50% | 0% | 0% | 0% | 0% |

The Moth's fight (her arrival to the end), seconds: 2-easy 77 (66–79); 2-normal 68 (59–78); 4-easy 65 (59–82); 4-normal 63 (59–69); 6-easy 66 (61–72); 6-normal 63 (59–64); 8-easy 65 (61–70); 8-normal 62 (59–67).

Boss: reached in 107 runs, beaten in 107; on a loss she had – HP left on average.

## Build breaks and the ship at the end

Build break length (bots ready up quickly), things placed and boxes bought per run, and how many of each thing the ship had at the end.

| Crew | Break, median s | Placed / run | Bought / run | gun | hatch | crank | ammo | snacks | patches | socket | lamp | bunk | arm | part |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 18.0 | 42.1 | 23.6 | 1.8 | 3.0 | 1.0 | 2.5 | 0.9 | 0.9 | 2.3 | 1.8 | 2.5 | 3.9 | 9.8 |
| 2-normal | 17.8 | 42.5 | 23.5 | 2.1 | 3.2 | 1.0 | 2.4 | 1.0 | 0.9 | 2.6 | 1.2 | 2.3 | 3.6 | 10.5 |
| 4-easy | 15.7 | 46.6 | 25.9 | 2.6 | 3.6 | 1.0 | 3.4 | 1.0 | 0.8 | 2.6 | 1.5 | 2.5 | 3.8 | 10.9 |
| 4-normal | 17.1 | 47.9 | 25.9 | 2.6 | 3.4 | 1.0 | 3.1 | 1.0 | 0.9 | 2.9 | 1.6 | 2.6 | 4.4 | 11.2 |
| 6-easy | 18.1 | 49.1 | 25.9 | 3.0 | 5.6 | 1.0 | 3.6 | 1.0 | 0.9 | 2.6 | 1.5 | 2.3 | 4.0 | 11.5 |
| 6-normal | 18.9 | 50.6 | 26.2 | 3.1 | 5.5 | 1.0 | 4.0 | 1.0 | 1.0 | 2.9 | 1.4 | 2.3 | 4.3 | 11.1 |
| 8-easy | 18.3 | 51.3 | 25.8 | 4.0 | 5.3 | 1.0 | 4.3 | 1.0 | 0.8 | 2.3 | 1.3 | 2.6 | 3.9 | 11.4 |
| 8-normal | 18.5 | 53.5 | 26.5 | 4.0 | 5.1 | 1.0 | 4.4 | 1.0 | 0.9 | 3.1 | 1.4 | 2.6 | 4.6 | 11.3 |

## Exciting moments per run

| Crew | bigSurge | placeDone | bigHaul | pirateDown | whaleSong | jump | clutch | frontNear | frontWarn | bite | catches | passengers | kills |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 29.7 | 23.6 | 11.4 | 8.6 | 1.7 | 6.8 | 2.3 | 1.8 | 0.6 | 0.4 | 538.7 | 1.5 | 102.1 |
| 2-normal | 28.6 | 23.4 | 11.8 | 7.5 | 1.8 | 6.8 | 4.9 | 2.6 | 0.9 | 0.4 | 491.1 | 2.1 | 109.3 |
| 4-easy | 4.4 | 28.1 | 13.6 | 11.3 | 1.8 | 6.9 | 4.8 | 1.9 | 0.9 | 0.7 | 1203.8 | 5.4 | 236.9 |
| 4-normal | 7.8 | 26.3 | 13.6 | 11.4 | 1.4 | 6.9 | 7.0 | 1.8 | 1.1 | 0.8 | 1134.1 | 4.8 | 245.4 |
| 6-easy | 1.8 | 24.8 | 12.8 | 14.3 | 1.5 | 6.7 | 5.2 | 1.6 | 0.4 | 0.2 | 1687.1 | 5.4 | 246.6 |
| 6-normal | 2.6 | 24.8 | 12.7 | 15.8 | 0.9 | 6.8 | 7.6 | 1.8 | 0.9 | 0.4 | 1618.9 | 5.5 | 251.4 |
| 8-easy | 0.9 | 25.3 | 13.1 | 17.3 | 1.9 | 6.5 | 7.0 | 1.9 | 0.6 | 0.5 | 2164.6 | 4.7 | 342.4 |
| 8-normal | 2.1 | 26.1 | 12.9 | 17.6 | 2.0 | 6.6 | 9.3 | 2.1 | 1.2 | 0.6 | 2180.5 | 8.8 | 292.9 |

## Busy time per crew member (system time)

Share of system time spent busy (working a job, carrying, at the helm, at a station that needs someone, or walking to a job), and the longest idle stretch (median over crew-runs).

| Crew | Busy by slot | Longest idle by slot (median s) |
|---|---|---|
| 2-easy | 93% · 93% | 4.5 · 4.3 |
| 2-normal | 93% · 94% | 6.2 · 6.0 |
| 4-easy | 92% · 92% · 93% · 93% | 4.9 · 5.6 · 5.4 · 5.5 |
| 4-normal | 93% · 93% · 91% · 91% | 7.0 · 7.2 · 7.3 · 6.7 |
| 6-easy | 95% · 95% · 94% · 94% · 95% · 95% | 4.0 · 3.0 · 4.5 · 5.5 · 3.0 · 3.8 |
| 6-normal | 95% · 95% · 94% · 92% · 94% · 92% | 5.2 · 5.2 · 6.5 · 7.0 · 5.1 · 7.2 |
| 8-easy | 91% · 90% · 92% · 92% · 92% · 92% · 92% · 92% | 5.0 · 5.6 · 4.6 · 5.8 · 5.3 · 7.2 · 5.5 · 6.5 |
| 8-normal | 92% · 96% · 93% · 93% · 93% · 92% · 91% · 94% | 7.3 · 5.1 · 7.0 · 6.8 · 6.2 · 7.3 · 7.7 · 6.6 |

## Power made, by kind (share of all base power)

| Crew | hit | dodge | repair | delivery | tune | catch | clutch | surges with 3+ kinds |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 26% | 1% | 3% | 19% | 9% | 40% | 2% | 49% |
| 2-normal | 20% | 1% | 1% | 21% | 7% | 46% | 3% | 39% |
| 4-easy | 19% | 0% | 2% | 27% | 4% | 45% | 2% | 47% |
| 4-normal | 19% | 1% | 1% | 27% | 4% | 46% | 2% | 44% |
| 6-easy | 14% | 0% | 2% | 29% | 3% | 50% | 1% | 43% |
| 6-normal | 14% | 0% | 2% | 30% | 3% | 50% | 2% | 43% |
| 8-easy | 13% | 0% | 1% | 31% | 3% | 51% | 1% | 42% |
| 8-normal | 12% | 0% | 1% | 32% | 3% | 51% | 1% | 40% |

## Hull lost per run, by cause

| Crew | shot | rock | gnaw | moth | fire | breach | bite | total |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 14.0 | 57.0 | 71.4 | 25.6 | 2.2 | 4.5 | 2.3 | 176.8 |
| 2-normal | 17.4 | 52.8 | 55.5 | 8.2 | 1.0 | 3.4 | 2.9 | 141.2 |
| 4-easy | 18.9 | 49.0 | 88.8 | 19.5 | 1.9 | 5.7 | 4.3 | 188.1 |
| 4-normal | 15.1 | 52.9 | 65.5 | 6.3 | 0.9 | 2.7 | 3.6 | 147.0 |
| 6-easy | 15.8 | 55.5 | 86.5 | 19.0 | 2.4 | 5.9 | 1.1 | 186.2 |
| 6-normal | 22.2 | 50.2 | 63.1 | 7.1 | 1.4 | 4.1 | 2.4 | 150.4 |
| 8-easy | 22.2 | 40.7 | 77.3 | 12.6 | 2.2 | 4.8 | 3.1 | 162.9 |
| 8-normal | 18.8 | 34.0 | 76.6 | 8.3 | 1.6 | 2.6 | 2.9 | 144.9 |

## Parts: pick rate

Pick rate = taken (free pick or bought) / times offered. Bots value parts by a table, so this says more about the bots than the parts.

| Part | Rarity | Offered | On the line at the end | Win owning | Win not owning |
|---|---|---|---|---|---|
| Spark Plug | common | 185 | 82 | 85% | 80% |
| Lucky Rivet | common | 204 | 94 | 85% | 79% |
| Fire Bucket | common | 178 | 75 | 85% | 81% |
| Gun Oil | common | 193 | 95 | 86% | 76% |
| Cupholder | common | 163 | 73 | 79% | 89% |
| Swerve Bell | common | 187 | 77 | 81% | 88% |
| Busy Bee | common | 168 | 75 | 80% | 89% |
| Pen Pal Antenna | common | 185 | 63 | 84% | 83% |
| Scrap Magnet | common | 171 | 59 | 93% | 75% |
| Autopilot | common | 181 | 57 | 84% | 83% |
| Patch Drone | common | 194 | 73 | 88% | 78% |
| Echo Chamber | rare | 61 | 30 | 80% | 85% |
| Tuning Fork | rare | 57 | 19 | 84% | 83% |
| Hat Trick | rare | 60 | 33 | 79% | 85% |
| Hot Streak | rare | 74 | 31 | 90% | 81% |
| Hoarder's Pride | rare | 76 | 23 | 96% | 81% |
| Fire Drill | rare | 56 | 23 | 91% | 82% |
| Close Shave | rare | 62 | 19 | 84% | 83% |

## Against this pass's targets

| Measure | Target | Now | |
|---|---|---|---|
| Busy per crew member, Normal | ≥ 90% at every crew size | 2: 93%; 4: 92%; 6: 94%; 8: 93% | ✅ |
| Longest idle stretch, Normal (median over crew-runs) | ≤ 6 s at every crew size | 2: 6.1 s; 4: 6.9 s; 6: 5.7 s; 8: 6.7 s | ❌ |
| Problems at once ≤ crew size | 95% of the time | 100% | ✅ |
| Normal win | 55–75% at 2, 4, 6, 8 | 2: 81%; 4: 94%; 6: 88%; 8: 88% | ❌ |
| Easy win | 25% or more at 2, 4, 6, 8 | 2: 88%; 4: 88%; 6: 81%; 8: 63% | ✅ |
| Missions done, Normal | 50–80% of stretches, every kind doable | 2: 79%; 4: 89%; 6: 85%; 8: 83% | ❌ |
| Raiders out of every gun's reach | under 10% of their chase | 2: 6%; 4: 10%; 6: 10%; 8: 14% | ❌ |
| The Hearth's heat, Normal | 0.6–0.9 | 2: 0.74; 4: 0.77; 6: 0.79; 8: 0.78 | ✅ |
| The Moth's fight | 60–90 s | 2: 68 s; 4: 63 s; 6: 63 s; 8: 62 s | ✅ |
| Scrap left unspent, Normal | mostly used | 2: 19.1; 4: 28.9; 6: 25.1; 8: 27.5 | |
| A won run (with bots' build breaks) | 14–20 min | median 17.3 min | ✅ |
| Ship stopped | under 3% of system time | 2-easy: 1%; 2: 1%; 4: 0%; 6: 0%; 8: 0% | ✅ |
| Losses spread | no stretch over 60% of them | worst, all crews: 57%; 2: 100%; 4: 100%; 6: 50%; 8: 50% | ✅ |
| 2 Normal reach the Moth | – | 81% | |
| Hard doesn't lose to Normal | Hard win ≥ Normal − 5 pts at 2, 4, 6, 8 | 2: – vs 81%; 4: – vs 94%; 6: – vs 88%; 8: – vs 88% | ❌ |
| The Devourer catches you (systems 1–7) | now and then, not every time | 7% of systems | ✅ |
| System length | about 2 min | median 92 s | ✅ |
| Hot things + problems ≤ crew size | most of the time | 27% | |
| Busy, all crews (excl. toddlers) | – | 93%; 44% of crew-runs have an idle stretch over 6 s | |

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
