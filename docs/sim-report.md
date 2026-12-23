# Simulation report (rules v2)

Generated 2026-12-23 by `npm run sim` (mockups/src/game/headless.ts): 160 whole Sector 1 runs, 20 per crew config, seeds 1..20, in 645 s.
Rules v2 (docs/redesign.md): each star system is a journey up a winding route to a jump beacon, with places beside it, hazards across it and the Devourer coming up behind; a small, generated ship you build up (and bolt modules onto) in build breaks. Sector 1 = eight stretches of about two minutes: system 1 (calm), 2 and 3 (forks), a port, 4, a quiet 5th, 6, the second port, 7, then 8, the Moth's (sim/map.ts).
Every crew member is a bot standing in for a player. Skill profiles are in src/game/bots.ts, every rule number in src/game/sim/tuning.ts. Run length is game time, build breaks and the fork included (bots build quickly; people will take longer).

## Headline by crew

| Crew | Runs | Reach boss | Win | Win if reached | Run, median min | System, median s | Boss system, median s | Devourer caught you / run | Places done / system | Ship stopped | Busy | Longest idle, median | Crew-runs with an idle > 6 s | Idle > 6 s / crew member / run | Hot ≤ crew | Problems ≤ crew |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 20 | 75% | 65% | 87% | 16.7 | 103 | 86 | 0.3 | 2.5 | 1% | 94% | 1.6 s | 0% | 0.0 | 7% | 100% |
| 2-normal | 20 | 80% | 80% | 100% | 16.0 | 92 | 85 | 0.4 | 2.5 | 2% | 96% | 1.5 s | 3% | 0.1 | 10% | 100% |
| 4-easy | 20 | 70% | 70% | 100% | 19.5 | 119 | 85 | 0.8 | 3.4 | 1% | 92% | 3.0 s | 20% | 0.3 | 31% | 100% |
| 4-normal | 20 | 100% | 100% | 100% | 17.1 | 100 | 78 | 0.3 | 3.4 | 0% | 96% | 2.7 s | 19% | 0.2 | 29% | 100% |
| 6-easy | 20 | 80% | 80% | 100% | 17.7 | 108 | 82 | 0.5 | 3.2 | 1% | 94% | 2.3 s | 16% | 0.3 | 17% | 100% |
| 6-normal | 20 | 90% | 90% | 100% | 16.8 | 94 | 77 | 0.3 | 3.2 | 0% | 97% | 2.0 s | 9% | 0.1 | 22% | 100% |
| 8-easy | 20 | 85% | 85% | 100% | 18.7 | 112 | 82 | 0.7 | 3.3 | 0% | 93% | 4.0 s | 27% | 0.3 | 25% | 100% |
| 8-normal | 20 | 100% | 100% | 100% | 17.0 | 97 | 76 | 0.5 | 3.5 | 0% | 95% | 3.1 s | 21% | 0.2 | 29% | 100% |

## Systems: time, places, the Devourer

Per system played (all crews except toddlers). Flying = moving between places; exploring = at a place (inside its zone); still = sitting still elsewhere; stopped = under 40 px/s, not at a place and nobody working the hatch (pinned or waiting about, at the beacon too: target under 3%). Caught = the Devourer's front reached the ship (a bite, then a jump anyway; in the boss system it keeps biting every few seconds until her hull or yours is gone).

| System | Played | Seconds, median | Flying | Exploring | Still | Stopped | Places there | Places done | Gauge filled | Filled at, median s | Route done when full, median | Full → jump, median s | Caught | Hull lost | Scrap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1: calm | 160 | 83 | 33% | 66% | 1% | 0% | 6.7 | 3.0 | 94% | 65 | 68% | 18 | 7% | 1.6 | 9.4 |
| 2: calm | 75 | 102 | 34% | 65% | 2% | 1% | 8.0 | 3.3 | 97% | 79 | 70% | 21 | 4% | 17.6 | 9.8 |
| 2: nebula | 39 | 113 | 24% | 75% | 1% | 0% | 8.4 | 3.8 | 100% | 91 | 71% | 25 | 0% | 14.9 | 11.7 |
| 2: pirate | 46 | 102 | 36% | 62% | 2% | 0% | 8.3 | 3.1 | 93% | 82 | 70% | 19 | 7% | 21.4 | 11.3 |
| 3: calm | 82 | 109 | 27% | 71% | 1% | 0% | 8.8 | 3.9 | 89% | 88 | 79% | 21 | 13% | 19.1 | 9.5 |
| 3: nebula | 31 | 110 | 24% | 76% | 1% | 0% | 7.9 | 3.5 | 97% | 82 | 63% | 26 | 3% | 20.6 | 10.5 |
| 3: pirate | 47 | 113 | 35% | 62% | 2% | 1% | 7.5 | 3.5 | 94% | 91 | 80% | 22 | 4% | 25.1 | 11.4 |
| 4: calm | 22 | 133 | 23% | 76% | 1% | 0% | 8.0 | 3.1 | 86% | 82 | 73% | 22 | 14% | 27.6 | 8.5 |
| 4: nebula | 76 | 114 | 30% | 69% | 2% | 1% | 8.1 | 3.3 | 93% | 88 | 76% | 21 | 9% | 26.6 | 10.7 |
| 4: pirate | 60 | 117 | 45% | 52% | 3% | 1% | 7.4 | 3.4 | 90% | 98 | 89% | 18 | 5% | 32.5 | 11.7 |
| 5: quiet calm | 70 | 105 | 28% | 71% | 1% | 0% | 7.8 | 2.7 | 96% | 79 | 69% | 23 | 10% | 11.5 | 8.6 |
| 5: quiet nebula | 85 | 109 | 23% | 75% | 2% | 3% | 7.4 | 2.8 | 95% | 82 | 69% | 23 | 8% | 11.4 | 9.2 |
| 6: calm | 36 | 98 | 30% | 69% | 1% | 0% | 8.1 | 3.5 | 94% | 67 | 66% | 28 | 6% | 31.4 | 11.5 |
| 6: nebula | 72 | 101 | 34% | 65% | 1% | 0% | 7.7 | 3.1 | 93% | 68 | 67% | 24 | 7% | 30.6 | 11.9 |
| 6: pirate | 46 | 112 | 35% | 63% | 3% | 1% | 7.4 | 3.4 | 91% | 80 | 78% | 27 | 4% | 38.7 | 11.8 |
| 7: calm | 37 | 102 | 31% | 68% | 1% | 1% | 8.7 | 3.0 | 95% | 67 | 51% | 34 | 11% | 32.9 | 10.1 |
| 7: nebula | 27 | 119 | 28% | 71% | 1% | 0% | 8.5 | 3.9 | 93% | 64 | 61% | 29 | 4% | 34.7 | 11.6 |
| 7: pirate | 81 | 101 | 33% | 66% | 1% | 0% | 7.4 | 3.1 | 91% | 63 | 62% | 26 | 5% | 40.9 | 12.2 |
| 8: the Moth's | 136 | 80 | 35% | 63% | 2% | 1% | 4.7 | 2.2 | 0% | – | – | – | 1% | 18.5 | 4.2 |

## The run's shape

Run length in game minutes, a won run only: time in star systems, in build breaks (bots take about 15 s; people more like 45 s) and at the forks. "With people's breaks" counts every break as 45 s.

| Crew | Won runs | Won run, median min (10%–90%) | In systems | In breaks | With people's breaks |
|---|---|---|---|---|---|
| 2-easy | 13 | 16.8 (15.1–18.7) | 13.4 | 2.1 | 20.8 |
| 2-normal | 16 | 16.1 (13.8–18.5) | 12.8 | 2.1 | 20.1 |
| 4-easy | 14 | 21.0 (17.2–23.9) | 17.3 | 2.1 | 24.6 |
| 4-normal | 20 | 17.1 (15.1–18.9) | 13.0 | 2.3 | 20.3 |
| 6-easy | 16 | 19.1 (15.8–20.6) | 14.3 | 2.4 | 21.7 |
| 6-normal | 18 | 17.3 (15.3–19.0) | 13.1 | 2.6 | 20.4 |
| 8-easy | 17 | 18.9 (16.1–22.1) | 15.4 | 2.2 | 22.8 |
| 8-normal | 20 | 17.0 (14.8–20.2) | 13.2 | 2.5 | 20.6 |

By stretch (all crews except toddlers): how the ship stands on arrival, and what the stretch costs. Runs lost there = of the runs that reached it.

| Stretch | Played | Seconds, median | Hull on arrival | Max hull | Rooms and engines | Hull lost | Scrap in hand | Scrap won | Caught | Runs lost there |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 160 | 83 | 100% | 26.0 | 0.0 | 1.6 | 0.4 | 9.4 | 7% | 0% |
| 2 | 160 | 103 | 100% | 28.3 | 1.0 | 18.0 | 1.0 | 10.7 | 4% | 0% |
| 3 | 160 | 111 | 100% | 31.6 | 2.3 | 21.1 | 2.1 | 10.3 | 9% | 1% |
| 4 | 158 | 116 | 99% | 36.2 | 3.4 | 29.0 | 1.8 | 10.8 | 8% | 2% |
| 5 (quiet) | 155 | 105 | 98% | 39.0 | 4.6 | 11.5 | 4.1 | 9.0 | 9% | 1% |
| 6 | 154 | 103 | 100% | 42.3 | 5.6 | 33.2 | 4.1 | 11.8 | 6% | 6% |
| 7 | 145 | 102 | 99% | 47.6 | 6.8 | 37.7 | 3.8 | 11.5 | 6% | 6% |
| 8 (the Moth) | 136 | 80 | 97% | 50.6 | 8.1 | 18.5 | 7.2 | 4.2 | 1% | 1% |

The same condition or set-piece twice running: 0 of 1068 pairs of stretches.

## Missions ("jobs")

Every lane after stretch 1 (not the ports or the Moth's) offers one; its reward is the only free thing at the next break. Done / taken on, by crew (a stretch the run ended in counts as not done).

| Crew | Taken on | Done | rescue | hunt | salvage | mine | outrun | catch | Hearth's heat, mean | Raiders out of every gun's reach | Scrap left at the end |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 117 | 73% | 68% of 28 | 58% of 24 | 83% of 23 | 83% of 18 | 29% of 7 | 94% of 17 | 0.72 | 3% | 9.9 |
| 2-normal | 112 | 77% | 67% of 30 | 43% of 21 | 94% of 17 | 82% of 17 | 100% of 3 | 100% of 24 | 0.76 | 3% | 10.1 |
| 4-easy | 111 | 80% | 83% of 30 | 80% of 20 | 94% of 16 | 63% of 16 | 0% of 5 | 96% of 24 | 0.71 | 4% | 17.1 |
| 4-normal | 120 | 85% | 89% of 27 | 67% of 18 | 100% of 16 | 73% of 26 | 67% of 6 | 100% of 27 | 0.78 | 5% | 23.4 |
| 6-easy | 117 | 79% | 89% of 36 | 61% of 18 | 100% of 15 | 55% of 20 | 20% of 5 | 100% of 23 | 0.75 | 5% | 16.4 |
| 6-normal | 120 | 84% | 96% of 26 | 79% of 19 | 100% of 17 | 59% of 27 | 57% of 7 | 100% of 24 | 0.79 | 6% | 17.7 |
| 8-easy | 115 | 75% | 82% of 28 | 72% of 18 | 84% of 19 | 64% of 22 | 17% of 6 | 86% of 22 | 0.74 | 5% | 21.1 |
| 8-normal | 120 | 84% | 87% of 30 | 81% of 16 | 100% of 22 | 58% of 24 | 50% of 4 | 100% of 24 | 0.79 | 7% | 23.5 |

By kind and by reward (all crews except toddlers). "Got to" = how far along the ones that fell short were; the clock is seconds for an outrun.

| Mission | Taken on | Done | Got to, when short | Seconds, median | Hull lost |
|---|---|---|---|---|---|
| rescue | 235 | 83% | 43% | 110 | 22.2 |
| hunt | 154 | 67% | 42% | 104 | 32.1 |
| salvage | 145 | 94% | 85% | 101 | 23.7 |
| mine | 170 | 66% | 35% | 117 | 25.4 |
| outrun | 43 | 40% | – | 102 | 21.4 |
| catch | 185 | 97% | 65% | 101 | 23.6 |

| Reward | Taken on | Earned |
|---|---|---|
| room | 201 | 81% |
| gun | 119 | 82% |
| hatch | 84 | 73% |
| part | 193 | 81% |
| repair | 153 | 80% |
| scrap | 182 | 78% |

## Run variety: flavours, conditions, set-pieces

Each run deals a flavour (its biome order, common and rare places, the conditions it draws from, its set-pieces and its starting gear: sim/variety.ts); each system gets a condition and a set-piece, and its route a shape. All crews except toddlers.

| Flavour | Runs | Win | Starting gear seen |
|---|---|---|---|
| boneyard | 64 | 84% | hauler, tinker |
| frontier | 8 | 75% | trader |
| raiderreach | 24 | 71% | gunner, tinker |
| squalls | 24 | 92% | scout |
| tradelanes | 16 | 81% | cozy, trader |
| wilds | 24 | 92% | cozy, scout |

| Condition (systems 1–7) | Played | Seconds, median | Caught | Hull lost | Cargo fed to the Core |
|---|---|---|---|---|---|
| clear | 80 | 117 | 9% | 19.8 | 87.4 |
| convoy | 173 | 103 | 9% | 18.8 | 117.0 |
| graveyard | 269 | 94 | 5% | 17.4 | 135.4 |
| ionStorm | 111 | 103 | 8% | 22.5 | 80.4 |
| meteors | 131 | 108 | 5% | 28.8 | 94.3 |
| pirates | 186 | 106 | 5% | 29.4 | 86.0 |
| whales | 142 | 97 | 11% | 15.4 | 68.2 |

The trouble budget: hull hits per crew member per minute (mean over systems), Normal crews; and hull lost per system, all crews (excl. toddlers). Conditions are system 2 on; system 1 (calm, any condition) and the Moth's system have their own rows.

| Condition | 2 | 4 | 6 | 8 | Hull lost / system |
|---|---|---|---|---|---|
| system 1 | 0.1 | 0.1 | 0.1 | 0.0 | 1.6 |
| clear | 2.4 | 1.0 | 1.1 | 0.3 | 22.0 |
| convoy | 1.9 | 1.1 | 0.8 | 0.8 | 22.7 |
| graveyard | 1.4 | 1.1 | 1.1 | 1.0 | 23.0 |
| ionStorm | 1.3 | 0.8 | 1.1 | 0.6 | 26.0 |
| meteors | 2.2 | 1.3 | 1.1 | 1.1 | 28.8 |
| pirates | 2.0 | 1.2 | 1.2 | 1.2 | 29.4 |
| whales | 1.5 | 0.9 | 1.1 | 0.6 | 19.6 |
| the Moth's | 1.9 | 0.7 | 0.5 | 0.3 | 18.5 |

System 1 (calm): hull lost 1.6 per system on average; 36% of them lose any; 9% take a hit in their first minute.

| Set-piece | Played | Done (derelict emptied, leviathan's song sung, canyon/island flown) | Seconds, median | Caught |
|---|---|---|---|---|
| canyon | 287 | 87% | 100 | 11% |
| derelict | 308 | 34% | 102 | 2% |
| island | 250 | 85% | 107 | 14% |
| leviathan | 247 | 51% | 102 | 1% |
| moth | 136 | – | 80 | 1% |

Work from outside and the ship's own parts, per run: drifts of loose pieces across the route, pieces reeled in on a hatch's grapple, cargo crates aboard and fed to the Core, passengers hungry again, meteors, raider patrols, derelicts emptied.

| Crew | drift | reel | cargoAboard | fed | hungry | meteor | patrol | derelictDone |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 159.9 | 336.9 | 203.6 | 200.7 | 1.1 | 5.5 | 2.3 | 0.2 |
| 2-normal | 151.9 | 313.1 | 218.4 | 216.3 | 0.7 | 2.2 | 1.8 | 0.3 |
| 4-easy | 309.9 | 724.8 | 528.5 | 521.9 | 7.8 | 8.0 | 3.1 | 0.6 |
| 4-normal | 301.5 | 959.6 | 634.5 | 623.4 | 4.5 | 8.8 | 2.6 | 0.9 |
| 6-easy | 458.6 | 1623.7 | 864.3 | 854.9 | 5.3 | 8.7 | 3.4 | 0.6 |
| 6-normal | 436.6 | 1695.8 | 928.2 | 914.3 | 4.7 | 9.6 | 3.9 | 0.9 |
| 8-easy | 598.5 | 1871.5 | 1294.2 | 1277.7 | 7.1 | 13.7 | 4.2 | 0.6 |
| 8-normal | 538.6 | 2183.6 | 1332.2 | 1310.3 | 5.8 | 11.8 | 4.0 | 1.1 |

## Places finished, by kind (share of those there; all crews except toddlers)

Done / present over every system played. The row "there" is how many of each a system holds on average.

| Crew | cloud | rock | pod | trader | comet | whale | pirates | nebula | all |
|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 68% | 17% | 9% | 16% | 74% | 20% | 24% | 36% | 35% |
| 2-normal | 69% | 16% | 5% | 9% | 69% | 23% | 26% | 33% | 34% |
| 4-easy | 71% | 29% | 16% | 28% | 87% | 31% | 68% | 38% | 46% |
| 4-normal | 76% | 36% | 19% | 21% | 72% | 16% | 74% | 45% | 45% |
| 6-easy | 75% | 22% | 18% | 26% | 60% | 30% | 57% | 37% | 43% |
| 6-normal | 75% | 33% | 18% | 24% | 64% | 22% | 70% | 23% | 43% |
| 8-easy | 75% | 40% | 18% | 16% | 59% | 20% | 70% | 33% | 44% |
| 8-normal | 76% | 44% | 19% | 34% | 54% | 24% | 78% | 31% | 47% |
| there | 1.8 | 1.0 | 1.4 | 0.4 | 0.6 | 1.1 | 0.7 | 0.5 | 7.4 |

## Where runs are lost

| Crew | Losses | Stretch 1 | Stretch 2 | Stretch 3 | Stretch 4 | Stretch 5 | Stretch 6 | Stretch 7 | The Moth: hull | The Moth: Devourer | Other |
|---|---|---|---|---|---|---|---|---|---|---|---|
| all | 26 | 0% | 0% | 8% | 12% | 4% | 35% | 35% | 8% | 0% | 0% |
| 2-easy | 7 | 0% | 0% | 0% | 0% | 0% | 43% | 29% | 29% | 0% | 0% |
| 2-normal | 4 | 0% | 0% | 25% | 25% | 0% | 25% | 25% | 0% | 0% | 0% |
| 4-easy | 6 | 0% | 0% | 17% | 17% | 0% | 33% | 33% | 0% | 0% | 0% |
| 4-normal | 0 | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% |
| 6-easy | 4 | 0% | 0% | 0% | 0% | 0% | 75% | 25% | 0% | 0% | 0% |
| 6-normal | 2 | 0% | 0% | 0% | 0% | 0% | 0% | 100% | 0% | 0% | 0% |
| 8-easy | 3 | 0% | 0% | 0% | 33% | 33% | 0% | 33% | 0% | 0% | 0% |
| 8-normal | 0 | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% |

The Moth's fight (her arrival to the end), seconds: 2-easy 74 (63–80); 2-normal 73 (63–81); 4-easy 73 (64–82); 4-normal 66 (61–74); 6-easy 70 (60–75); 6-normal 65 (59–71); 8-easy 70 (60–90); 8-normal 64 (59–73).

Boss: reached in 136 runs, beaten in 134; on a loss she had 16% HP left on average.

## Build breaks and the ship at the end

Build break length (bots ready up quickly), things placed and boxes bought per run, and how many of each thing the ship had at the end.

| Crew | Break, median s | Placed / run | Bought / run | gun | hatch | crank | ammo | snacks | patches | socket | lamp | bunk | arm | part |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 14.1 | 33.6 | 17.6 | 3.0 | 2.6 | 1.0 | 2.5 | 1.0 | 0.8 | 1.3 | 1.5 | 1.9 | 2.8 | 8.0 |
| 2-normal | 14.3 | 33.8 | 16.6 | 3.0 | 2.8 | 1.0 | 2.6 | 0.8 | 0.8 | 1.4 | 1.3 | 1.9 | 3.4 | 7.5 |
| 4-easy | 14.3 | 38.5 | 20.7 | 3.3 | 3.1 | 1.0 | 3.1 | 1.0 | 0.9 | 2.5 | 1.6 | 2.1 | 3.2 | 9.6 |
| 4-normal | 15.1 | 43.0 | 23.4 | 3.4 | 4.2 | 1.0 | 3.6 | 1.0 | 1.0 | 2.7 | 1.3 | 2.4 | 4.3 | 10.3 |
| 6-easy | 16.0 | 44.3 | 22.6 | 4.0 | 5.5 | 1.0 | 3.8 | 1.0 | 0.9 | 2.3 | 1.6 | 2.4 | 3.8 | 10.3 |
| 6-normal | 16.8 | 46.8 | 23.9 | 3.8 | 5.2 | 1.0 | 3.8 | 1.0 | 1.0 | 2.9 | 1.6 | 2.6 | 4.5 | 11.4 |
| 8-easy | 15.5 | 46.5 | 23.6 | 5.4 | 5.5 | 1.0 | 5.0 | 1.0 | 0.9 | 2.6 | 1.3 | 2.3 | 3.9 | 10.2 |
| 8-normal | 17.3 | 51.3 | 26.9 | 5.7 | 5.5 | 1.0 | 5.7 | 1.0 | 1.0 | 3.3 | 1.4 | 2.6 | 4.3 | 11.8 |

## Exciting moments per run

| Crew | bigSurge | placeDone | bigHaul | pirateDown | whaleSong | jump | clutch | frontNear | frontWarn | bite | catches | passengers | kills |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 20.9 | 19.3 | 11.3 | 4.5 | 1.6 | 6.6 | 3.5 | 2.1 | 0.5 | 0.3 | 465.7 | 1.6 | 4.7 |
| 2-normal | 22.3 | 18.3 | 10.9 | 3.8 | 1.9 | 6.4 | 5.3 | 2.0 | 0.8 | 0.4 | 494.3 | 0.9 | 4.2 |
| 4-easy | 0.9 | 24.4 | 12.4 | 9.3 | 2.3 | 6.3 | 5.9 | 2.8 | 1.1 | 0.8 | 1089.8 | 4.4 | 14.6 |
| 4-normal | 3.3 | 27.0 | 14.4 | 9.7 | 1.4 | 7.0 | 8.3 | 2.4 | 0.7 | 0.3 | 1327.0 | 5.8 | 14.8 |
| 6-easy | 0.8 | 24.4 | 13.7 | 14.2 | 2.4 | 6.7 | 6.5 | 2.4 | 1.1 | 0.5 | 1848.8 | 5.8 | 26.4 |
| 6-normal | 3.0 | 25.2 | 14.2 | 14.7 | 1.9 | 6.9 | 7.4 | 2.5 | 0.9 | 0.3 | 1883.5 | 5.3 | 30.4 |
| 8-easy | 1.2 | 25.3 | 15.1 | 14.9 | 1.6 | 6.6 | 6.3 | 3.3 | 1.5 | 0.7 | 2590.6 | 7.7 | 44.5 |
| 8-normal | 0.9 | 28.4 | 15.9 | 15.8 | 2.0 | 7.0 | 8.8 | 2.5 | 0.9 | 0.5 | 2671.9 | 8.5 | 52.0 |

## Busy time per crew member (system time)

Share of system time spent busy (working a job, carrying, at the helm, at a station that needs someone, or walking to a job), and the longest idle stretch (median over crew-runs).

| Crew | Busy by slot | Longest idle by slot (median s) |
|---|---|---|
| 2-easy | 94% · 94% | 1.6 · 1.8 |
| 2-normal | 97% · 95% | 1.3 · 2.1 |
| 4-easy | 92% · 93% · 92% · 93% | 2.7 · 2.9 · 3.3 · 3.3 |
| 4-normal | 96% · 96% · 95% · 96% | 3.0 · 3.1 · 1.9 · 2.5 |
| 6-easy | 94% · 94% · 93% · 94% · 94% · 95% | 2.7 · 2.3 · 2.5 · 2.0 · 2.3 · 2.3 |
| 6-normal | 96% · 97% · 97% · 97% · 96% · 96% | 2.0 · 2.0 · 2.5 · 2.0 · 1.7 · 2.6 |
| 8-easy | 93% · 92% · 93% · 93% · 93% · 93% · 92% · 93% | 4.5 · 4.6 · 4.0 · 3.9 · 4.3 · 4.7 · 3.4 · 3.3 |
| 8-normal | 96% · 96% · 96% · 95% · 96% · 95% · 96% · 96% | 3.1 · 2.4 · 4.0 · 4.0 · 2.5 · 3.1 · 3.0 · 3.6 |

## Power made, by kind (share of all base power)

| Crew | hit | dodge | repair | delivery | tune | catch | clutch | surges with 3+ kinds |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 5% | 1% | 3% | 26% | 7% | 54% | 3% | 39% |
| 2-normal | 4% | 1% | 2% | 27% | 6% | 56% | 3% | 34% |
| 4-easy | 6% | 1% | 3% | 33% | 3% | 52% | 2% | 37% |
| 4-normal | 5% | 1% | 2% | 33% | 3% | 55% | 2% | 31% |
| 6-easy | 4% | 0% | 4% | 33% | 3% | 54% | 1% | 36% |
| 6-normal | 4% | 0% | 3% | 34% | 2% | 55% | 1% | 32% |
| 8-easy | 5% | 0% | 4% | 35% | 2% | 53% | 1% | 35% |
| 8-normal | 5% | 0% | 2% | 35% | 2% | 54% | 1% | 35% |

## Hull lost per run, by cause

| Crew | shot | rock | gnaw | moth | fire | breach | bite | total |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 39.6 | 86.4 | 3.8 | 15.1 | 2.7 | 5.1 | 2.1 | 154.7 |
| 2-normal | 26.1 | 83.2 | 3.9 | 7.5 | 1.6 | 4.0 | 2.5 | 128.7 |
| 4-easy | 27.5 | 103.3 | 10.2 | 15.7 | 1.8 | 7.1 | 5.1 | 170.7 |
| 4-normal | 31.9 | 89.8 | 7.2 | 5.6 | 1.6 | 4.2 | 1.9 | 142.3 |
| 6-easy | 40.7 | 104.2 | 23.9 | 18.1 | 2.4 | 14.0 | 2.8 | 206.2 |
| 6-normal | 30.0 | 89.6 | 14.8 | 7.2 | 1.9 | 6.9 | 2.3 | 152.6 |
| 8-easy | 30.1 | 82.8 | 43.1 | 13.4 | 2.1 | 21.2 | 5.3 | 198.0 |
| 8-normal | 31.2 | 73.7 | 21.4 | 6.7 | 1.4 | 8.7 | 2.1 | 145.2 |

## Parts: pick rate

Pick rate = taken (free pick or bought) / times offered. Bots value parts by a table, so this says more about the bots than the parts.

| Part | Rarity | Offered | On the line at the end | Win owning | Win not owning |
|---|---|---|---|---|---|
| Spark Plug | common | 238 | 102 | 90% | 72% |
| Lucky Rivet | common | 238 | 105 | 89% | 75% |
| Fire Bucket | common | 249 | 84 | 92% | 75% |
| Gun Oil | common | 264 | 117 | 89% | 70% |
| Cupholder | common | 234 | 83 | 90% | 77% |
| Swerve Bell | common | 242 | 81 | 88% | 80% |
| Busy Bee | common | 235 | 92 | 86% | 81% |
| Pen Pal Antenna | common | 226 | 63 | 86% | 82% |
| Scrap Magnet | common | 240 | 74 | 89% | 79% |
| Autopilot | common | 220 | 58 | 88% | 81% |
| Patch Drone | common | 244 | 72 | 88% | 81% |
| Echo Chamber | rare | 103 | 51 | 92% | 80% |
| Tuning Fork | rare | 69 | 26 | 85% | 84% |
| Hat Trick | rare | 102 | 49 | 90% | 81% |
| Hot Streak | rare | 84 | 27 | 93% | 82% |
| Hoarder's Pride | rare | 82 | 27 | 96% | 81% |
| Fire Drill | rare | 76 | 27 | 96% | 81% |
| Close Shave | rare | 96 | 26 | 88% | 83% |

## Against this pass's targets

| Measure | Target | Now | |
|---|---|---|---|
| Busy per crew member, Normal | ≥ 90% at every crew size | 2: 96%; 4: 96%; 6: 97%; 8: 95% | ✅ |
| Longest idle stretch, Normal (median over crew-runs) | ≤ 6 s at every crew size | 2: 1.5 s; 4: 2.7 s; 6: 2.0 s; 8: 3.1 s | ✅ |
| Problems at once ≤ crew size | 95% of the time | 100% | ✅ |
| Normal win | 55–75% at 2, 4, 6, 8 | 2: 80%; 4: 100%; 6: 90%; 8: 100% | ❌ |
| Easy win | 25% or more at 2, 4, 6, 8 | 2: 65%; 4: 70%; 6: 80%; 8: 85% | ✅ |
| Missions done, Normal | 50–80% of stretches, every kind doable | 2: 77%; 4: 85%; 6: 84%; 8: 84% | ❌ |
| Raiders out of every gun's reach | under 10% of their chase | 2: 3%; 4: 5%; 6: 6%; 8: 7% | ✅ |
| The Hearth's heat, Normal | 0.6–0.9 | 2: 0.76; 4: 0.78; 6: 0.79; 8: 0.79 | ✅ |
| The Moth's fight | 60–90 s | 2: 73 s; 4: 66 s; 6: 65 s; 8: 64 s | ✅ |
| Scrap left unspent, Normal | mostly used | 2: 10.1; 4: 23.4; 6: 17.7; 8: 23.5 | |
| A won run (with bots' build breaks) | 14–20 min | median 17.4 min | ✅ |
| Ship stopped | under 3% of system time | 2-easy: 1%; 2: 2%; 4: 0%; 6: 0%; 8: 0% | ✅ |
| Losses spread | no stretch over 60% of them | worst, all crews: 35%; 2: 25%; 4: 0%; 6: 100%; 8: 0% | ✅ |
| 2 Normal reach the Moth | – | 80% | |
| Hard doesn't lose to Normal | Hard win ≥ Normal − 5 pts at 2, 4, 6, 8 | 2: – vs 80%; 4: – vs 100%; 6: – vs 90%; 8: – vs 100% | ❌ |
| The Devourer catches you (systems 1–7) | now and then, not every time | 7% of systems | ✅ |
| System length | about 2 min | median 102 s | ✅ |
| Hot things + problems ≤ crew size | most of the time | 21% | |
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
