# Simulation report (rules v2)

Generated 2026-12-22 by `npm run sim` (mockups/src/game/headless.ts): 160 whole Sector 1 runs, 20 per crew config, seeds 1..20, in 354 s.
Rules v2 (docs/redesign.md): each star system is a journey up a winding route to a jump beacon, with places beside it, hazards across it and the Devourer coming up behind; a small, generated ship you build up (and bolt modules onto) in build breaks. Sector 1 = eight stretches of about two minutes: system 1 (calm), 2 and 3 (forks), a port, 4, a quiet 5th, 6, the second port, 7, then 8, the Moth's (sim/map.ts).
Every crew member is a bot standing in for a player. Skill profiles are in src/game/bots.ts, every rule number in src/game/sim/tuning.ts. Run length is game time, build breaks and the fork included (bots build quickly; people will take longer).

## Headline by crew

| Crew | Runs | Reach boss | Win | Win if reached | Run, median min | System, median s | Boss system, median s | Devourer caught you / run | Places done / system | Ship stopped | Busy | Longest idle, median | Crew-runs with an idle > 6 s | Idle > 6 s / crew member / run | Hot ≤ crew | Problems ≤ crew |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 20 | 50% | 45% | 90% | 19.1 | 122 | 91 | 0.7 | 2.5 | 2% | 96% | 1.6 s | 3% | 0.0 | 6% | 100% |
| 2-normal | 20 | 70% | 70% | 100% | 15.8 | 99 | 82 | 0.4 | 2.5 | 3% | 97% | 1.2 s | 3% | 0.0 | 5% | 100% |
| 4-easy | 20 | 70% | 65% | 93% | 18.7 | 115 | 91 | 0.8 | 3.3 | 1% | 95% | 2.4 s | 15% | 0.3 | 24% | 100% |
| 4-normal | 20 | 80% | 80% | 100% | 15.7 | 94 | 78 | 0.8 | 3.1 | 1% | 96% | 1.9 s | 15% | 0.3 | 23% | 100% |
| 6-easy | 20 | 35% | 30% | 86% | 14.8 | 106 | 86 | 0.5 | 2.9 | 1% | 96% | 1.8 s | 8% | 0.1 | 20% | 100% |
| 6-normal | 20 | 70% | 70% | 100% | 15.6 | 89 | 75 | 0.3 | 3.2 | 0% | 97% | 1.7 s | 13% | 0.1 | 21% | 100% |
| 8-easy | 20 | 20% | 20% | 100% | 13.3 | 107 | 76 | 0.5 | 3.1 | 0% | 93% | 2.8 s | 14% | 0.2 | 27% | 100% |
| 8-normal | 20 | 70% | 70% | 100% | 16.8 | 87 | 72 | 0.6 | 3.3 | 3% | 94% | 4.4 s | 39% | 0.8 | 33% | 100% |

## Systems: time, places, the Devourer

Per system played (all crews except toddlers). Flying = moving between places; exploring = at a place (inside its zone); still = sitting still elsewhere; stopped = under 40 px/s, not at a place and nobody working the hatch (pinned or waiting about, at the beacon too: target under 3%). Caught = the Devourer's front reached the ship (a bite, then a jump anyway; in the boss system it keeps biting every few seconds until her hull or yours is gone).

| System | Played | Seconds, median | Flying | Exploring | Still | Stopped | Places there | Places done | Gauge filled | Filled at, median s | Route done when full, median | Full → jump, median s | Caught | Hull lost | Scrap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1: calm | 160 | 84 | 33% | 66% | 1% | 1% | 6.7 | 3.1 | 94% | 64 | 68% | 20 | 6% | 2.0 | 9.5 |
| 2: calm | 65 | 111 | 37% | 61% | 2% | 1% | 8.1 | 3.5 | 92% | 88 | 65% | 23 | 9% | 16.2 | 9.5 |
| 2: nebula | 43 | 101 | 26% | 72% | 2% | 2% | 8.5 | 3.4 | 91% | 80 | 66% | 20 | 9% | 14.4 | 10.8 |
| 2: pirate | 52 | 105 | 33% | 64% | 3% | 3% | 8.3 | 3.9 | 92% | 80 | 70% | 22 | 10% | 18.3 | 12.5 |
| 3: calm | 72 | 108 | 32% | 66% | 2% | 1% | 8.5 | 3.0 | 89% | 85 | 76% | 20 | 7% | 18.8 | 8.5 |
| 3: nebula | 31 | 89 | 25% | 74% | 1% | 0% | 8.1 | 3.8 | 100% | 69 | 65% | 19 | 0% | 17.3 | 10.9 |
| 3: pirate | 51 | 106 | 38% | 60% | 2% | 1% | 7.4 | 3.2 | 88% | 84 | 90% | 15 | 10% | 21.7 | 10.5 |
| 4: calm | 22 | 113 | 30% | 69% | 1% | 0% | 8.0 | 3.0 | 91% | 80 | 66% | 23 | 18% | 20.2 | 8.8 |
| 4: nebula | 68 | 109 | 29% | 69% | 2% | 2% | 8.2 | 3.0 | 93% | 75 | 66% | 24 | 10% | 23.7 | 10.1 |
| 4: pirate | 55 | 106 | 49% | 48% | 3% | 1% | 7.0 | 2.5 | 80% | 84 | 62% | 22 | 5% | 28.0 | 10.2 |
| 5: quiet calm | 54 | 106 | 35% | 63% | 2% | 2% | 7.7 | 2.5 | 91% | 65 | 62% | 29 | 17% | 12.7 | 8.2 |
| 5: quiet nebula | 74 | 102 | 27% | 71% | 2% | 2% | 7.5 | 2.8 | 96% | 71 | 62% | 28 | 8% | 10.7 | 9.4 |
| 6: calm | 30 | 105 | 33% | 63% | 4% | 6% | 8.0 | 3.1 | 83% | 65 | 65% | 33 | 10% | 28.3 | 10.1 |
| 6: nebula | 58 | 104 | 35% | 63% | 2% | 1% | 7.9 | 2.7 | 93% | 69 | 56% | 34 | 7% | 28.8 | 10.8 |
| 6: pirate | 39 | 106 | 40% | 57% | 3% | 1% | 7.3 | 3.4 | 82% | 73 | 63% | 30 | 10% | 33.5 | 11.6 |
| 7: calm | 25 | 105 | 28% | 70% | 2% | 1% | 8.5 | 2.8 | 88% | 59 | 51% | 35 | 12% | 34.9 | 8.9 |
| 7: nebula | 19 | 114 | 34% | 65% | 1% | 0% | 8.6 | 3.3 | 84% | 53 | 46% | 50 | 21% | 32.8 | 10.0 |
| 7: pirate | 67 | 94 | 36% | 62% | 2% | 0% | 7.3 | 3.2 | 87% | 65 | 58% | 30 | 9% | 38.4 | 11.1 |
| 8: the Moth's | 93 | 78 | 37% | 61% | 2% | 1% | 4.8 | 2.2 | 0% | – | – | – | 2% | 16.6 | 4.1 |

## The run's shape

Run length in game minutes, a won run only: time in star systems, in build breaks (bots take about 15 s; people more like 45 s) and at the forks. "With people's breaks" counts every break as 45 s.

| Crew | Won runs | Won run, median min (10%–90%) | In systems | In breaks | With people's breaks |
|---|---|---|---|---|---|
| 2-easy | 9 | 20.0 (17.3–22.7) | 15.6 | 2.3 | 22.9 |
| 2-normal | 14 | 16.9 (14.6–20.8) | 13.4 | 2.3 | 20.8 |
| 4-easy | 13 | 19.0 (16.6–21.7) | 15.7 | 2.2 | 23.0 |
| 4-normal | 16 | 15.9 (14.4–19.5) | 12.4 | 2.4 | 19.7 |
| 6-easy | 6 | 18.3 (14.8–18.9) | 14.5 | 2.3 | 21.9 |
| 6-normal | 14 | 16.0 (14.5–17.6) | 12.4 | 2.4 | 19.8 |
| 8-easy | 4 | 19.7 (17.9–19.9) | 14.5 | 3.2 | 21.8 |
| 8-normal | 14 | 17.6 (15.0–19.7) | 12.5 | 3.5 | 19.9 |

By stretch (all crews except toddlers): how the ship stands on arrival, and what the stretch costs. Runs lost there = of the runs that reached it.

| Stretch | Played | Seconds, median | Hull on arrival | Max hull | Rooms and engines | Hull lost | Scrap in hand | Scrap won | Caught | Runs lost there |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 160 | 84 | 100% | 26.0 | 0.0 | 2.0 | 0.4 | 9.5 | 6% | 0% |
| 2 | 160 | 105 | 99% | 28.5 | 1.0 | 16.4 | 1.0 | 10.8 | 9% | 4% |
| 3 | 154 | 106 | 99% | 31.7 | 2.3 | 19.5 | 3.4 | 9.6 | 6% | 6% |
| 4 | 145 | 108 | 99% | 36.5 | 3.4 | 24.8 | 1.3 | 9.9 | 10% | 12% |
| 5 (quiet) | 128 | 105 | 96% | 39.4 | 4.6 | 11.5 | 4.7 | 8.9 | 12% | 1% |
| 6 | 127 | 105 | 99% | 42.6 | 5.7 | 30.1 | 5.4 | 10.9 | 9% | 13% |
| 7 | 111 | 100 | 99% | 48.7 | 6.9 | 36.6 | 5.2 | 10.5 | 12% | 16% |
| 8 (the Moth) | 93 | 78 | 93% | 51.8 | 8.1 | 16.6 | 9.9 | 4.1 | 2% | 3% |

The same condition or set-piece twice running: 0 of 918 pairs of stretches.

## Missions ("jobs")

Every lane after stretch 1 (not the ports or the Moth's) offers one; its reward is the only free thing at the next break. Done / taken on, by crew (a stretch the run ended in counts as not done).

| Crew | Taken on | Done | rescue | hunt | salvage | mine | outrun | catch | Hearth's heat, mean | Raiders out of every gun's reach | Scrap left at the end |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 106 | 77% | 44% of 27 | 84% of 19 | 93% of 15 | 95% of 19 | 60% of 5 | 90% of 21 | 0.64 | 3% | 9.7 |
| 2-normal | 112 | 78% | 68% of 28 | 47% of 17 | 89% of 18 | 86% of 22 | 67% of 6 | 100% of 21 | 0.70 | 3% | 11.4 |
| 4-easy | 111 | 85% | 76% of 29 | 84% of 19 | 88% of 17 | 90% of 21 | 0% of 3 | 100% of 22 | 0.71 | 5% | 24.4 |
| 4-normal | 109 | 87% | 92% of 26 | 83% of 18 | 94% of 16 | 78% of 18 | 57% of 7 | 96% of 24 | 0.76 | 6% | 20.1 |
| 6-easy | 87 | 68% | 71% of 21 | 43% of 14 | 100% of 7 | 53% of 19 | 29% of 7 | 100% of 19 | 0.75 | 5% | 10.8 |
| 6-normal | 111 | 73% | 81% of 27 | 52% of 21 | 100% of 13 | 59% of 22 | 33% of 9 | 100% of 19 | 0.81 | 6% | 16.6 |
| 8-easy | 82 | 72% | 74% of 19 | 71% of 17 | 100% of 12 | 44% of 16 | 0% of 4 | 100% of 14 | 0.75 | 5% | 12.4 |
| 8-normal | 107 | 77% | 68% of 28 | 89% of 19 | 93% of 15 | 39% of 18 | 71% of 7 | 100% of 20 | 0.78 | 8% | 22.6 |

By kind and by reward (all crews except toddlers). "Got to" = how far along the ones that fell short were; the clock is seconds for an outrun.

| Mission | Taken on | Done | Got to, when short | Seconds, median | Hull lost |
|---|---|---|---|---|---|
| rescue | 205 | 72% | 48% | 114 | 20.9 |
| hunt | 144 | 70% | 54% | 107 | 28.1 |
| salvage | 113 | 94% | 73% | 94 | 22.0 |
| mine | 155 | 69% | 41% | 108 | 20.7 |
| outrun | 48 | 44% | – | 98 | 18.5 |
| catch | 160 | 98% | 72% | 99 | 23.0 |

| Reward | Taken on | Earned |
|---|---|---|
| room | 194 | 80% |
| gun | 108 | 72% |
| hatch | 54 | 63% |
| part | 177 | 77% |
| repair | 131 | 80% |
| scrap | 161 | 81% |

## Run variety: flavours, conditions, set-pieces

Each run deals a flavour (its biome order, common and rare places, the conditions it draws from, its set-pieces and its starting gear: sim/variety.ts); each system gets a condition and a set-piece, and its route a shape. All crews except toddlers.

| Flavour | Runs | Win | Starting gear seen |
|---|---|---|---|
| boneyard | 64 | 53% | hauler, tinker |
| frontier | 8 | 38% | trader |
| raiderreach | 24 | 58% | gunner, tinker |
| squalls | 24 | 58% | scout |
| tradelanes | 16 | 56% | cozy, trader |
| wilds | 24 | 67% | cozy, scout |

| Condition (systems 1–7) | Played | Seconds, median | Caught | Hull lost | Cargo fed to the Core |
|---|---|---|---|---|---|
| clear | 80 | 104 | 11% | 19.9 | 66.7 |
| convoy | 160 | 107 | 11% | 16.1 | 93.8 |
| graveyard | 238 | 92 | 4% | 15.5 | 118.6 |
| ionStorm | 93 | 102 | 8% | 18.7 | 66.5 |
| meteors | 123 | 107 | 10% | 25.7 | 67.4 |
| pirates | 168 | 107 | 10% | 25.7 | 75.4 |
| whales | 123 | 99 | 13% | 14.9 | 64.6 |

The trouble budget: hull hits per crew member per minute (mean over systems), Normal crews; and hull lost per system, all crews (excl. toddlers). Conditions are system 2 on; system 1 (calm, any condition) and the Moth's system have their own rows.

| Condition | 2 | 4 | 6 | 8 | Hull lost / system |
|---|---|---|---|---|---|
| system 1 | 0.2 | 0.1 | 0.1 | 0.1 | 2.0 |
| clear | 1.4 | 1.1 | 1.4 | 0.8 | 22.0 |
| convoy | 1.3 | 1.2 | 1.6 | 0.6 | 19.6 |
| graveyard | 1.0 | 1.5 | 1.4 | 0.9 | 21.3 |
| ionStorm | 2.2 | 1.5 | 1.1 | 0.6 | 22.1 |
| meteors | 2.1 | 1.2 | 1.6 | 1.1 | 25.7 |
| pirates | 1.8 | 1.5 | 1.7 | 1.1 | 25.7 |
| whales | 1.2 | 0.9 | 1.0 | 1.1 | 19.6 |
| the Moth's | 1.8 | 0.8 | 0.8 | 0.5 | 16.6 |

System 1 (calm): hull lost 2.0 per system on average; 38% of them lose any; 4% take a hit in their first minute.

| Set-piece | Played | Done (derelict emptied, leviathan's song sung, canyon/island flown) | Seconds, median | Caught |
|---|---|---|---|---|
| canyon | 269 | 84% | 102 | 14% |
| derelict | 271 | 32% | 99 | 3% |
| island | 224 | 84% | 100 | 14% |
| leviathan | 221 | 48% | 104 | 5% |
| moth | 93 | – | 78 | 2% |

Work from outside and the ship's own parts, per run: drifts of loose pieces across the route, pieces reeled in on a hatch's grapple, cargo crates aboard and fed to the Core, passengers hungry again, meteors, raider patrols, derelicts emptied.

| Crew | drift | reel | cargoAboard | fed | hungry | meteor | patrol | derelictDone |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 165.1 | 202.2 | 130.7 | 130.2 | 1.5 | 7.3 | 1.9 | 0.2 |
| 2-normal | 160.1 | 239.7 | 167.1 | 166.4 | 1.1 | 5.0 | 1.4 | 0.1 |
| 4-easy | 293.1 | 587.8 | 441.7 | 436.8 | 5.8 | 7.2 | 2.9 | 0.7 |
| 4-normal | 264.3 | 674.1 | 513.0 | 504.1 | 3.4 | 8.6 | 2.5 | 0.9 |
| 6-easy | 335.4 | 889.8 | 540.6 | 530.8 | 2.5 | 8.8 | 2.4 | 0.3 |
| 6-normal | 400.1 | 1412.8 | 829.0 | 803.8 | 0.7 | 5.8 | 3.6 | 0.6 |
| 8-easy | 371.1 | 1014.8 | 784.5 | 772.1 | 5.2 | 7.9 | 4.8 | 0.6 |
| 8-normal | 432.5 | 1679.1 | 1092.2 | 1068.3 | 5.9 | 6.6 | 4.5 | 0.9 |

## Places finished, by kind (share of those there; all crews except toddlers)

Done / present over every system played. The row "there" is how many of each a system holds on average.

| Crew | cloud | rock | pod | trader | comet | whale | pirates | nebula | all |
|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 56% | 19% | 5% | 12% | 82% | 23% | 29% | 39% | 34% |
| 2-normal | 67% | 19% | 8% | 17% | 79% | 25% | 18% | 24% | 35% |
| 4-easy | 68% | 39% | 11% | 15% | 85% | 26% | 77% | 37% | 45% |
| 4-normal | 76% | 34% | 14% | 20% | 69% | 20% | 61% | 30% | 43% |
| 6-easy | 76% | 24% | 15% | 14% | 52% | 21% | 52% | 33% | 39% |
| 6-normal | 79% | 28% | 16% | 27% | 57% | 25% | 65% | 30% | 43% |
| 8-easy | 73% | 35% | 10% | 12% | 61% | 22% | 62% | 31% | 41% |
| 8-normal | 72% | 37% | 14% | 31% | 51% | 14% | 78% | 44% | 43% |
| there | 1.8 | 1.0 | 1.3 | 0.4 | 0.6 | 1.1 | 0.7 | 0.5 | 7.4 |

## Where runs are lost

| Crew | Losses | Stretch 1 | Stretch 2 | Stretch 3 | Stretch 4 | Stretch 5 | Stretch 6 | Stretch 7 | The Moth: hull | The Moth: Devourer | Other |
|---|---|---|---|---|---|---|---|---|---|---|---|
| all | 70 | 0% | 9% | 13% | 24% | 1% | 23% | 26% | 1% | 3% | 0% |
| 2-easy | 11 | 0% | 0% | 0% | 36% | 0% | 18% | 36% | 0% | 9% | 0% |
| 2-normal | 6 | 0% | 0% | 17% | 0% | 0% | 67% | 17% | 0% | 0% | 0% |
| 4-easy | 7 | 0% | 14% | 0% | 14% | 0% | 14% | 43% | 0% | 14% | 0% |
| 4-normal | 4 | 0% | 0% | 50% | 25% | 0% | 0% | 25% | 0% | 0% | 0% |
| 6-easy | 14 | 0% | 14% | 14% | 29% | 0% | 21% | 14% | 7% | 0% | 0% |
| 6-normal | 6 | 0% | 17% | 0% | 17% | 0% | 17% | 50% | 0% | 0% | 0% |
| 8-easy | 16 | 0% | 13% | 25% | 13% | 6% | 25% | 19% | 0% | 0% | 0% |
| 8-normal | 6 | 0% | 0% | 0% | 67% | 0% | 17% | 17% | 0% | 0% | 0% |

The Moth's fight (her arrival to the end), seconds: 2-easy 79 (70–142); 2-normal 70 (65–79); 4-easy 79 (66–89); 4-normal 66 (61–71); 6-easy 74 (60–83); 6-normal 63 (61–67); 8-easy 64 (62–67); 8-normal 60 (59–63).

Boss: reached in 93 runs, beaten in 90; on a loss she had 31% HP left on average.

## Build breaks and the ship at the end

Build break length (bots ready up quickly), things placed and boxes bought per run, and how many of each thing the ship had at the end.

| Crew | Break, median s | Placed / run | Bought / run | gun | hatch | crank | ammo | snacks | patches | socket | lamp | bunk | part |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 14.0 | 29.0 | 15.7 | 2.5 | 2.5 | 1.0 | 2.6 | 0.9 | 0.8 | 1.9 | 1.1 | 1.8 | 7.3 |
| 2-normal | 14.7 | 31.6 | 16.3 | 2.9 | 3.0 | 1.0 | 2.9 | 0.9 | 0.8 | 2.0 | 1.2 | 2.2 | 7.5 |
| 4-easy | 14.5 | 34.9 | 20.1 | 3.4 | 3.3 | 1.0 | 3.6 | 1.0 | 0.9 | 3.0 | 1.3 | 2.0 | 8.4 |
| 4-normal | 16.2 | 36.3 | 20.7 | 3.4 | 3.3 | 1.0 | 3.8 | 1.0 | 0.9 | 3.2 | 1.3 | 2.3 | 8.9 |
| 6-easy | 14.0 | 30.6 | 15.3 | 2.9 | 4.7 | 1.0 | 3.0 | 1.0 | 0.8 | 1.8 | 1.1 | 1.9 | 7.3 |
| 6-normal | 15.9 | 39.0 | 21.0 | 3.5 | 5.2 | 1.0 | 3.6 | 1.0 | 0.9 | 2.8 | 1.2 | 2.3 | 10.4 |
| 8-easy | 18.2 | 33.2 | 15.3 | 5.0 | 4.8 | 1.0 | 4.2 | 1.0 | 0.8 | 1.9 | 0.9 | 1.6 | 7.2 |
| 8-normal | 20.6 | 42.6 | 21.9 | 5.2 | 5.4 | 1.0 | 5.2 | 1.0 | 0.9 | 3.0 | 1.2 | 2.1 | 10.5 |

## Exciting moments per run

| Crew | bigSurge | placeDone | bigHaul | pirateDown | whaleSong | jump | clutch | frontNear | frontWarn | bite | catches | passengers | kills |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 14.4 | 17.1 | 7.8 | 4.7 | 1.5 | 5.8 | 2.6 | 3.2 | 0.9 | 0.7 | 298.1 | 1.1 | 4.7 |
| 2-normal | 20.9 | 18.6 | 10.1 | 2.9 | 2.0 | 6.3 | 5.4 | 2.3 | 0.8 | 0.4 | 386.6 | 1.3 | 3.0 |
| 4-easy | 1.3 | 24.1 | 11.8 | 10.2 | 2.0 | 6.3 | 6.5 | 3.1 | 1.1 | 0.8 | 925.7 | 3.5 | 15.7 |
| 4-normal | 3.3 | 22.8 | 12.8 | 8.8 | 1.4 | 6.3 | 8.4 | 1.9 | 1.1 | 0.8 | 1061.5 | 3.6 | 12.3 |
| 6-easy | 0.6 | 16.8 | 9.2 | 9.8 | 1.4 | 4.7 | 4.3 | 2.5 | 1.1 | 0.5 | 1155.7 | 3.0 | 17.3 |
| 6-normal | 1.1 | 23.1 | 12.9 | 13.1 | 1.9 | 6.3 | 8.1 | 1.6 | 0.7 | 0.3 | 1755.8 | 4.0 | 22.7 |
| 8-easy | 0.3 | 16.6 | 9.6 | 11.9 | 1.2 | 4.3 | 4.3 | 2.0 | 0.7 | 0.5 | 1568.5 | 3.0 | 31.7 |
| 8-normal | 1.8 | 23.2 | 12.8 | 16.6 | 1.1 | 6.0 | 7.9 | 2.1 | 1.1 | 0.6 | 2213.5 | 5.7 | 46.7 |

## Busy time per crew member (system time)

Share of system time spent busy (working a job, carrying, at the helm, at a station that needs someone, or walking to a job), and the longest idle stretch (median over crew-runs).

| Crew | Busy by slot | Longest idle by slot (median s) |
|---|---|---|
| 2-easy | 96% · 96% | 1.6 · 1.8 |
| 2-normal | 98% · 96% | 1.1 · 1.4 |
| 4-easy | 95% · 95% · 95% · 95% | 2.9 · 2.9 · 2.3 · 2.3 |
| 4-normal | 96% · 94% · 96% · 96% | 1.5 · 2.4 · 1.7 · 2.7 |
| 6-easy | 95% · 96% · 96% · 96% · 95% · 96% | 2.2 · 2.0 · 2.1 · 1.4 · 1.7 · 1.7 |
| 6-normal | 97% · 97% · 97% · 97% · 96% · 97% | 1.9 · 1.3 · 2.9 · 1.7 · 1.9 · 1.5 |
| 8-easy | 92% · 93% · 93% · 93% · 93% · 94% · 94% · 94% | 3.7 · 2.9 · 4.0 · 3.5 · 2.9 · 2.1 · 2.8 · 2.7 |
| 8-normal | 94% · 94% · 94% · 94% · 94% · 95% · 96% · 94% | 5.1 · 6.2 · 4.5 · 4.6 · 5.2 · 3.4 · 3.2 · 2.9 |

## Power made, by kind (share of all base power)

| Crew | hit | dodge | repair | delivery | tune | catch | clutch | surges with 3+ kinds |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 5% | 1% | 2% | 27% | 9% | 53% | 2% | 34% |
| 2-normal | 4% | 1% | 2% | 27% | 8% | 55% | 3% | 32% |
| 4-easy | 6% | 1% | 3% | 32% | 4% | 53% | 2% | 36% |
| 4-normal | 5% | 1% | 2% | 33% | 3% | 54% | 2% | 33% |
| 6-easy | 4% | 0% | 3% | 33% | 2% | 56% | 1% | 32% |
| 6-normal | 4% | 0% | 3% | 33% | 2% | 56% | 1% | 32% |
| 8-easy | 6% | 0% | 2% | 35% | 2% | 54% | 1% | 32% |
| 8-normal | 6% | 0% | 2% | 35% | 2% | 54% | 1% | 33% |

## Hull lost per run, by cause

| Crew | shot | rock | gnaw | moth | fire | breach | bite | total |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 22.5 | 84.6 | 0.8 | 9.8 | 2.2 | 4.4 | 4.2 | 128.5 |
| 2-normal | 22.3 | 82.2 | 3.2 | 4.6 | 1.4 | 3.5 | 2.4 | 119.6 |
| 4-easy | 22.7 | 96.0 | 10.2 | 9.7 | 1.8 | 7.5 | 5.3 | 153.3 |
| 4-normal | 17.8 | 95.0 | 4.9 | 5.3 | 1.9 | 4.8 | 4.1 | 133.8 |
| 6-easy | 14.1 | 70.1 | 17.6 | 4.9 | 2.1 | 11.7 | 2.6 | 123.2 |
| 6-normal | 14.8 | 88.7 | 15.8 | 4.5 | 1.6 | 7.6 | 2.1 | 135.1 |
| 8-easy | 18.2 | 58.8 | 17.4 | 2.1 | 1.7 | 9.3 | 3.3 | 110.7 |
| 8-normal | 21.0 | 69.3 | 14.1 | 4.2 | 1.2 | 5.8 | 2.9 | 118.4 |

## Parts: pick rate

Pick rate = taken (free pick or bought) / times offered. Bots value parts by a table, so this says more about the bots than the parts.

| Part | Rarity | Offered | On the line at the end | Win owning | Win not owning |
|---|---|---|---|---|---|
| Spark Plug | common | 197 | 100 | 64% | 43% |
| Lucky Rivet | common | 218 | 99 | 65% | 43% |
| Fire Bucket | common | 199 | 80 | 59% | 54% |
| Gun Oil | common | 204 | 88 | 63% | 49% |
| Cupholder | common | 171 | 66 | 77% | 41% |
| Swerve Bell | common | 203 | 73 | 68% | 46% |
| Busy Bee | common | 184 | 82 | 65% | 47% |
| Pen Pal Antenna | common | 201 | 58 | 64% | 52% |
| Scrap Magnet | common | 200 | 60 | 58% | 55% |
| Autopilot | common | 205 | 63 | 62% | 53% |
| Patch Drone | common | 209 | 77 | 71% | 42% |
| Echo Chamber | rare | 73 | 29 | 69% | 53% |
| Tuning Fork | rare | 71 | 30 | 83% | 50% |
| Hat Trick | rare | 81 | 43 | 65% | 53% |
| Hot Streak | rare | 92 | 31 | 77% | 51% |
| Hoarder's Pride | rare | 70 | 21 | 71% | 54% |
| Fire Drill | rare | 63 | 14 | 50% | 57% |
| Close Shave | rare | 55 | 13 | 77% | 54% |

## Against this pass's targets

| Measure | Target | Now | |
|---|---|---|---|
| Busy per crew member, Normal | ≥ 90% at every crew size | 2: 97%; 4: 96%; 6: 97%; 8: 94% | ✅ |
| Longest idle stretch, Normal (median over crew-runs) | ≤ 6 s at every crew size | 2: 1.2 s; 4: 1.9 s; 6: 1.7 s; 8: 4.4 s | ✅ |
| Problems at once ≤ crew size | 95% of the time | 100% | ✅ |
| Normal win | 55–75% at 2, 4, 6, 8 | 2: 70%; 4: 80%; 6: 70%; 8: 70% | ❌ |
| Easy win | 25% or more at 2, 4, 6, 8 | 2: 45%; 4: 65%; 6: 30%; 8: 20% | ❌ |
| Missions done, Normal | 50–80% of stretches, every kind doable | 2: 78%; 4: 87%; 6: 73%; 8: 77% | ❌ |
| Raiders out of every gun's reach | under 10% of their chase | 2: 3%; 4: 6%; 6: 6%; 8: 8% | ✅ |
| The Hearth's heat, Normal | 0.6–0.9 | 2: 0.70; 4: 0.76; 6: 0.81; 8: 0.78 | ✅ |
| The Moth's fight | 60–90 s | 2: 70 s; 4: 66 s; 6: 63 s; 8: 60 s | ✅ |
| Scrap left unspent, Normal | mostly used | 2: 11.4; 4: 20.1; 6: 16.6; 8: 22.6 | |
| A won run (with bots' build breaks) | 14–20 min | median 17.3 min | ✅ |
| Ship stopped | under 3% of system time | 2-easy: 2%; 2: 3%; 4: 1%; 6: 0%; 8: 3% | ❌ |
| Losses spread | no stretch over 60% of them | worst, all crews: 26%; 2: 67%; 4: 50%; 6: 50%; 8: 67% | ✅ |
| 2 Normal reach the Moth | – | 70% | |
| Hard doesn't lose to Normal | Hard win ≥ Normal − 5 pts at 2, 4, 6, 8 | 2: – vs 70%; 4: – vs 80%; 6: – vs 70%; 8: – vs 70% | ❌ |
| The Devourer catches you (systems 1–7) | now and then, not every time | 9% of systems | ✅ |
| System length | about 2 min | median 101 s | ✅ |
| Hot things + problems ≤ crew size | most of the time | 19% | |
| Busy, all crews (excl. toddlers) | – | 95%; 17% of crew-runs have an idle stretch over 6 s | |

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
- **Catching up.** Trouble starts gentler and ends harder than before (T.danger, 0.7 to 1.3), a
  battered crew gets more mended at a break, and hits land at half once the hull is under 45%
  (T.mercy). That helps weaker crews most; T.dangerCrew is what balances the crew sizes.
- **Who it's tuned for.** Weaker (Easy) crews win a bit over a third of runs at every size, since
  first-time players are nearer those than the Normal bots, who never forget a job. That leaves
  Normal above its 55-75% target on purpose, until real playtests say otherwise.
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
