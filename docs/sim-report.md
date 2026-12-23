# Simulation report (rules v2)

Generated 2026-12-23 by `npm run sim` (mockups/src/game/headless.ts): 128 whole Sector 1 runs, 16 per crew config, seeds 1..16, in 618 s.
Rules v2 (docs/redesign.md): each star system is a journey up a winding route to a jump beacon, with places beside it, hazards across it and the Devourer coming up behind; a small, generated ship you build up (and bolt modules onto) in build breaks. Sector 1 = eight stretches of about two minutes: system 1 (calm), 2 and 3 (forks), a port, 4, a quiet 5th, 6, the second port, 7, then 8, the Moth's (sim/map.ts).
Every crew member is a bot standing in for a player. Skill profiles are in src/game/bots.ts, every rule number in src/game/sim/tuning.ts. Run length is game time, build breaks and the fork included (bots build quickly; people will take longer).

## Headline by crew

| Crew | Runs | Reach boss | Win | Win if reached | Run, median min | System, median s | Boss system, median s | Devourer caught you / run | Places done / system | Ship stopped | Busy | Longest idle, median | Crew-runs with an idle > 6 s | Idle > 6 s / crew member / run | Hot ≤ crew | Problems ≤ crew |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 16 | 81% | 69% | 85% | 18.0 | 95 | 85 | 0.4 | 2.7 | 1% | 91% | 5.0 s | 31% | 0.5 | 9% | 100% |
| 2-normal | 16 | 88% | 88% | 100% | 15.9 | 89 | 87 | 0.6 | 2.9 | 1% | 92% | 6.4 s | 53% | 0.7 | 10% | 100% |
| 4-easy | 16 | 75% | 75% | 100% | 17.9 | 99 | 82 | 0.7 | 3.4 | 1% | 92% | 6.5 s | 61% | 0.9 | 28% | 100% |
| 4-normal | 16 | 94% | 94% | 100% | 16.4 | 84 | 79 | 0.3 | 3.6 | 1% | 93% | 6.6 s | 59% | 1.1 | 29% | 100% |
| 6-easy | 16 | 56% | 50% | 89% | 16.1 | 91 | 79 | 0.3 | 3.2 | 0% | 94% | 3.6 s | 15% | 0.2 | 23% | 100% |
| 6-normal | 16 | 100% | 100% | 100% | 16.4 | 86 | 74 | 0.2 | 3.3 | 0% | 94% | 5.8 s | 47% | 0.6 | 28% | 100% |
| 8-easy | 16 | 75% | 75% | 100% | 16.9 | 98 | 78 | 0.6 | 3.6 | 1% | 92% | 5.9 s | 48% | 0.8 | 43% | 100% |
| 8-normal | 16 | 81% | 81% | 100% | 15.3 | 76 | 74 | 0.5 | 3.2 | 1% | 94% | 5.6 s | 45% | 0.8 | 45% | 100% |

## Systems: time, places, the Devourer

Per system played (all crews except toddlers). Flying = moving between places; exploring = at a place (inside its zone); still = sitting still elsewhere; stopped = under 40 px/s, not at a place and nobody working the hatch (pinned or waiting about, at the beacon too: target under 3%). Caught = the Devourer's front reached the ship (a bite, then a jump anyway; in the boss system it keeps biting every few seconds until her hull or yours is gone).

| System | Played | Seconds, median | Flying | Exploring | Still | Stopped | Places there | Places done | Gauge filled | Filled at, median s | Route done when full, median | Full → jump, median s | Caught | Hull lost | Scrap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1: calm | 128 | 82 | 37% | 62% | 1% | 0% | 6.9 | 3.2 | 96% | 63 | 79% | 17 | 4% | 0.8 | 9.8 |
| 2: calm | 51 | 94 | 32% | 65% | 2% | 3% | 8.5 | 3.7 | 94% | 67 | 73% | 24 | 8% | 11.6 | 9.5 |
| 2: nebula | 37 | 108 | 27% | 72% | 1% | 0% | 8.5 | 3.9 | 86% | 78 | 66% | 25 | 19% | 10.7 | 11.2 |
| 2: pirate | 40 | 95 | 35% | 62% | 3% | 2% | 8.1 | 4.5 | 98% | 71 | 79% | 23 | 5% | 14.0 | 14.1 |
| 3: calm | 59 | 102 | 32% | 67% | 1% | 0% | 8.4 | 3.5 | 93% | 77 | 71% | 23 | 12% | 14.3 | 9.6 |
| 3: nebula | 24 | 102 | 21% | 77% | 2% | 0% | 8.3 | 3.9 | 92% | 70 | 59% | 26 | 8% | 12.3 | 10.6 |
| 3: pirate | 45 | 93 | 35% | 64% | 1% | 0% | 7.2 | 4.1 | 100% | 67 | 74% | 20 | 2% | 16.0 | 13.2 |
| 4: calm | 18 | 98 | 30% | 68% | 2% | 1% | 8.4 | 3.5 | 94% | 78 | 59% | 25 | 17% | 22.6 | 9.4 |
| 4: nebula | 67 | 93 | 30% | 69% | 1% | 1% | 8.1 | 3.2 | 96% | 67 | 69% | 22 | 6% | 23.3 | 11.4 |
| 4: pirate | 43 | 89 | 40% | 58% | 2% | 1% | 7.0 | 3.4 | 100% | 61 | 63% | 25 | 2% | 26.7 | 13.6 |
| 5: quiet calm | 53 | 86 | 23% | 76% | 1% | 1% | 7.9 | 2.7 | 96% | 63 | 66% | 23 | 6% | 14.7 | 8.6 |
| 5: quiet nebula | 75 | 93 | 23% | 75% | 1% | 0% | 7.7 | 2.7 | 100% | 59 | 60% | 23 | 3% | 11.2 | 9.1 |
| 6: calm | 33 | 91 | 34% | 65% | 1% | 1% | 7.7 | 2.7 | 91% | 59 | 60% | 29 | 9% | 36.3 | 9.6 |
| 6: nebula | 64 | 92 | 33% | 65% | 2% | 3% | 7.8 | 3.1 | 92% | 58 | 56% | 27 | 8% | 34.3 | 11.5 |
| 6: pirate | 31 | 83 | 39% | 60% | 1% | 0% | 7.2 | 3.2 | 97% | 54 | 56% | 29 | 0% | 37.1 | 13.4 |
| 7: calm | 35 | 82 | 30% | 69% | 1% | 0% | 8.8 | 3.1 | 97% | 54 | 58% | 30 | 0% | 42.9 | 9.9 |
| 7: nebula | 22 | 91 | 30% | 70% | 1% | 0% | 8.4 | 3.3 | 86% | 51 | 42% | 40 | 14% | 47.5 | 10.5 |
| 7: pirate | 63 | 80 | 40% | 59% | 1% | 1% | 7.3 | 3.2 | 92% | 50 | 54% | 31 | 6% | 47.3 | 12.4 |
| 8: the Moth's | 104 | 79 | 28% | 69% | 3% | 1% | 3.4 | 2.5 | 0% | – | – | – | 0% | 24.0 | 4.0 |

## The run's shape

Run length in game minutes, a won run only: time in star systems, in build breaks (bots take about 15 s; people more like 45 s) and at the forks. "With people's breaks" counts every break as 45 s.

| Crew | Won runs | Won run, median min (10%–90%) | In systems | In breaks | With people's breaks |
|---|---|---|---|---|---|
| 2-easy | 11 | 18.0 (16.2–18.6) | 13.5 | 2.3 | 21.4 |
| 2-normal | 14 | 15.9 (14.3–18.4) | 11.5 | 2.6 | 19.3 |
| 4-easy | 12 | 18.2 (16.6–21.3) | 14.4 | 2.2 | 22.3 |
| 4-normal | 15 | 16.4 (14.7–18.7) | 11.8 | 2.3 | 19.7 |
| 6-easy | 8 | 17.4 (14.9–19.8) | 12.8 | 2.7 | 20.7 |
| 6-normal | 16 | 16.4 (14.2–17.2) | 11.8 | 2.6 | 19.7 |
| 8-easy | 12 | 17.8 (15.9–20.9) | 13.1 | 2.6 | 20.9 |
| 8-normal | 13 | 15.3 (13.9–18.0) | 10.7 | 2.9 | 18.6 |

By stretch (all crews except toddlers): how the ship stands on arrival, and what the stretch costs. Runs lost there = of the runs that reached it.

| Stretch | Played | Seconds, median | Hull on arrival | Max hull | Rooms and engines | Hull lost | Scrap in hand | Scrap won | Caught | Runs lost there |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 128 | 82 | 100% | 26.0 | 0.0 | 0.8 | 0.5 | 9.8 | 4% | 0% |
| 2 | 128 | 98 | 100% | 28.4 | 1.0 | 12.1 | 1.2 | 11.4 | 10% | 0% |
| 3 | 128 | 96 | 100% | 33.8 | 2.5 | 14.5 | 4.5 | 11.0 | 8% | 0% |
| 4 | 128 | 93 | 100% | 39.1 | 3.6 | 24.4 | 2.7 | 11.9 | 6% | 0% |
| 5 (quiet) | 128 | 91 | 99% | 43.6 | 4.9 | 12.6 | 6.2 | 8.9 | 4% | 0% |
| 6 | 128 | 89 | 100% | 46.7 | 6.0 | 35.5 | 5.0 | 11.5 | 6% | 6% |
| 7 | 120 | 83 | 100% | 54.2 | 7.4 | 46.1 | 4.3 | 11.3 | 6% | 13% |
| 8 (the Moth) | 104 | 79 | 93% | 57.3 | 8.7 | 24.0 | 8.1 | 4.0 | 0% | 3% |

The same condition or set-piece twice running: 0 of 864 pairs of stretches.

## Missions ("jobs")

Every lane after stretch 1 (not the ports or the Moth's) offers one; its reward is the only free thing at the next break. Done / taken on, by crew (a stretch the run ended in counts as not done).

| Crew | Taken on | Done | rescue | hunt | salvage | mine | outrun | catch | Hearth's heat, mean | Raiders out of every gun's reach | Scrap left at the end |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 95 | 77% | 48% of 29 | 69% of 13 | 100% of 15 | 95% of 21 | 50% of 2 | 93% of 15 | 0.74 | 4% | 19.5 |
| 2-normal | 96 | 85% | 86% of 29 | 82% of 17 | 83% of 12 | 88% of 17 | 40% of 5 | 100% of 16 | 0.75 | 8% | 21.0 |
| 4-easy | 96 | 86% | 89% of 27 | 71% of 14 | 92% of 13 | 94% of 18 | 0% of 3 | 95% of 21 | 0.75 | 7% | 22.1 |
| 4-normal | 96 | 93% | 82% of 22 | 94% of 18 | 100% of 15 | 90% of 20 | 100% of 4 | 100% of 17 | 0.78 | 10% | 30.7 |
| 6-easy | 94 | 76% | 84% of 19 | 50% of 16 | 93% of 14 | 65% of 23 | 63% of 8 | 100% of 14 | 0.77 | 6% | 16.6 |
| 6-normal | 96 | 94% | 100% of 27 | 94% of 17 | 100% of 12 | 76% of 17 | 100% of 5 | 94% of 18 | 0.80 | 11% | 21.0 |
| 8-easy | 93 | 78% | 91% of 22 | 59% of 17 | 100% of 11 | 67% of 21 | 40% of 5 | 94% of 17 | 0.76 | 8% | 18.2 |
| 8-normal | 94 | 84% | 92% of 26 | 88% of 16 | 100% of 14 | 47% of 17 | 50% of 4 | 100% of 17 | 0.78 | 10% | 24.4 |

By kind and by reward (all crews except toddlers). "Got to" = how far along the ones that fell short were; the clock is seconds for an outrun.

| Mission | Taken on | Done | Got to, when short | Seconds, median | Hull lost |
|---|---|---|---|---|---|
| rescue | 201 | 84% | 41% | 94 | 18.2 |
| hunt | 128 | 77% | 59% | 87 | 28.3 |
| salvage | 106 | 96% | 71% | 89 | 27.3 |
| mine | 154 | 78% | 42% | 97 | 23.8 |
| outrun | 36 | 58% | – | 93 | 21.9 |
| catch | 135 | 97% | 70% | 88 | 26.5 |

| Reward | Taken on | Earned |
|---|---|---|
| room | 164 | 84% |
| gun | 101 | 80% |
| hatch | 66 | 76% |
| part | 170 | 86% |
| repair | 145 | 88% |
| scrap | 114 | 85% |

## Run variety: flavours, conditions, set-pieces

Each run deals a flavour (its biome order, common and rare places, the conditions it draws from, its set-pieces and its starting gear: sim/variety.ts); each system gets a condition and a set-piece, and its route a shape. All crews except toddlers.

| Flavour | Runs | Win | Starting gear seen |
|---|---|---|---|
| boneyard | 40 | 78% | hauler, tinker |
| frontier | 8 | 88% | trader |
| raiderreach | 16 | 75% | tinker |
| squalls | 24 | 71% | scout |
| tradelanes | 16 | 88% | cozy, trader |
| wilds | 24 | 83% | cozy, scout |

| Condition (systems 1–7) | Played | Seconds, median | Caught | Hull lost | Cargo fed to the Core |
|---|---|---|---|---|---|
| clear | 98 | 95 | 6% | 18.6 | 76.1 |
| convoy | 143 | 91 | 7% | 18.3 | 93.7 |
| graveyard | 179 | 83 | 4% | 17.5 | 121.9 |
| ionStorm | 106 | 91 | 5% | 22.3 | 71.6 |
| meteors | 100 | 99 | 11% | 27.2 | 81.8 |
| pirates | 120 | 85 | 5% | 26.9 | 75.5 |
| whales | 142 | 89 | 8% | 17.0 | 65.5 |

The trouble budget: hull hits per crew member per minute (mean over systems), Normal crews; and hull lost per system, all crews (excl. toddlers). Conditions are system 2 on; system 1 (calm, any condition) and the Moth's system have their own rows.

| Condition | 2 | 4 | 6 | 8 | Hull lost / system |
|---|---|---|---|---|---|
| system 1 | 0.0 | 0.0 | 0.1 | 0.0 | 0.8 |
| clear | 3.5 | 1.5 | 1.6 | 1.8 | 20.3 |
| convoy | 3.7 | 1.8 | 1.9 | 1.3 | 23.2 |
| graveyard | 3.4 | 2.3 | 2.1 | 1.4 | 22.4 |
| ionStorm | 4.1 | 2.7 | 2.2 | 2.3 | 26.3 |
| meteors | 3.7 | 2.5 | 1.8 | 2.0 | 27.2 |
| pirates | 3.2 | 2.0 | 1.9 | 2.0 | 26.9 |
| whales | 3.1 | 2.6 | 1.8 | 2.1 | 21.6 |
| the Moth's | 2.8 | 1.2 | 1.0 | 0.7 | 24.0 |

System 1 (calm): hull lost 0.8 per system on average; 23% of them lose any; 2% take a hit in their first minute.

| Set-piece | Played | Done (derelict emptied, leviathan's song sung, canyon/island flown) | Seconds, median | Caught |
|---|---|---|---|---|
| canyon | 235 | 89% | 88 | 7% |
| derelict | 231 | 30% | 90 | 2% |
| island | 195 | 80% | 92 | 15% |
| leviathan | 227 | 51% | 91 | 2% |
| moth | 104 | – | 79 | 0% |

Work from outside and the ship's own parts, per run: drifts of loose pieces across the route, pieces reeled in on a hatch's grapple, cargo crates aboard and fed to the Core, passengers hungry again, meteors, raider patrols, derelicts emptied.

| Crew | drift | reel | cargoAboard | fed | hungry | meteor | patrol | derelictDone |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 153.9 | 372.2 | 249.6 | 245.1 | 1.3 | 4.2 | 1.4 | 0.4 |
| 2-normal | 155.4 | 320.8 | 216.3 | 213.2 | 0.6 | 3.8 | 1.6 | 0.5 |
| 4-easy | 299.9 | 743.4 | 556.9 | 547.4 | 6.6 | 5.3 | 2.6 | 0.6 |
| 4-normal | 264.3 | 739.4 | 557.7 | 547.9 | 2.6 | 5.9 | 2.7 | 0.8 |
| 6-easy | 376.7 | 1416.4 | 782.1 | 771.0 | 2.0 | 6.3 | 3.0 | 0.3 |
| 6-normal | 376.2 | 1416.5 | 814.5 | 802.9 | 2.4 | 5.6 | 3.6 | 0.7 |
| 8-easy | 465.1 | 1709.5 | 1082.5 | 1066.9 | 6.7 | 12.1 | 4.6 | 0.3 |
| 8-normal | 399.2 | 1675.5 | 999.6 | 983.0 | 4.8 | 8.4 | 4.1 | 0.6 |

## Places finished, by kind (share of those there; all crews except toddlers)

Done / present over every system played. The row "there" is how many of each a system holds on average.

| Crew | cloud | rock | pod | trader | comet | whale | pirates | nebula | all |
|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 65% | 29% | 10% | 20% | 78% | 20% | 59% | 21% | 38% |
| 2-normal | 68% | 36% | 10% | 9% | 66% | 20% | 76% | 19% | 40% |
| 4-easy | 77% | 42% | 16% | 18% | 64% | 29% | 81% | 31% | 46% |
| 4-normal | 77% | 60% | 20% | 22% | 71% | 23% | 88% | 24% | 50% |
| 6-easy | 74% | 37% | 17% | 25% | 54% | 20% | 77% | 31% | 44% |
| 6-normal | 78% | 48% | 19% | 33% | 53% | 16% | 88% | 27% | 46% |
| 8-easy | 72% | 54% | 18% | 33% | 57% | 28% | 86% | 28% | 48% |
| 8-normal | 70% | 49% | 18% | 13% | 39% | 26% | 83% | 25% | 43% |
| there | 1.7 | 1.0 | 1.4 | 0.4 | 0.6 | 1.0 | 0.6 | 0.5 | 7.3 |

## Where runs are lost

| Crew | Losses | Stretch 1 | Stretch 2 | Stretch 3 | Stretch 4 | Stretch 5 | Stretch 6 | Stretch 7 | The Moth: hull | The Moth: Devourer | Other |
|---|---|---|---|---|---|---|---|---|---|---|---|
| all | 27 | 0% | 0% | 0% | 0% | 0% | 30% | 59% | 11% | 0% | 0% |
| 2-easy | 5 | 0% | 0% | 0% | 0% | 0% | 20% | 40% | 40% | 0% | 0% |
| 2-normal | 2 | 0% | 0% | 0% | 0% | 0% | 0% | 100% | 0% | 0% | 0% |
| 4-easy | 4 | 0% | 0% | 0% | 0% | 0% | 0% | 100% | 0% | 0% | 0% |
| 4-normal | 1 | 0% | 0% | 0% | 0% | 0% | 0% | 100% | 0% | 0% | 0% |
| 6-easy | 8 | 0% | 0% | 0% | 0% | 0% | 25% | 63% | 13% | 0% | 0% |
| 6-normal | 0 | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% |
| 8-easy | 4 | 0% | 0% | 0% | 0% | 0% | 75% | 25% | 0% | 0% | 0% |
| 8-normal | 3 | 0% | 0% | 0% | 0% | 0% | 67% | 33% | 0% | 0% | 0% |

The Moth's fight (her arrival to the end), seconds: 2-easy 73 (67–80); 2-normal 75 (62–80); 4-easy 70 (61–78); 4-normal 67 (59–73); 6-easy 67 (60–74); 6-normal 62 (59–67); 8-easy 66 (62–71); 8-normal 62 (60–67).

Boss: reached in 104 runs, beaten in 101; on a loss she had 6% HP left on average.

## Build breaks and the ship at the end

Build break length (bots ready up quickly), things placed and boxes bought per run, and how many of each thing the ship had at the end.

| Crew | Break, median s | Placed / run | Bought / run | gun | hatch | crank | ammo | snacks | patches | socket | lamp | bunk | arm | part |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 18.1 | 40.8 | 23.0 | 2.0 | 2.9 | 1.0 | 2.3 | 1.0 | 1.0 | 2.6 | 1.3 | 2.1 | 4.3 | 9.3 |
| 2-normal | 19.0 | 43.8 | 24.4 | 1.9 | 3.0 | 1.0 | 2.1 | 1.0 | 0.9 | 2.8 | 1.3 | 2.5 | 4.4 | 11.0 |
| 4-easy | 15.2 | 45.3 | 25.3 | 2.4 | 3.8 | 1.0 | 3.0 | 1.0 | 0.9 | 2.5 | 1.4 | 2.7 | 4.0 | 10.3 |
| 4-normal | 15.8 | 47.4 | 26.1 | 2.6 | 3.8 | 1.0 | 3.3 | 1.0 | 1.0 | 3.0 | 1.6 | 2.5 | 3.8 | 10.8 |
| 6-easy | 17.8 | 48.2 | 24.7 | 3.1 | 5.6 | 1.0 | 3.7 | 1.0 | 0.9 | 2.6 | 1.3 | 2.5 | 3.8 | 10.6 |
| 6-normal | 18.4 | 53.1 | 27.3 | 3.1 | 5.2 | 1.0 | 4.3 | 1.0 | 1.0 | 2.9 | 1.5 | 2.5 | 4.4 | 11.8 |
| 8-easy | 18.5 | 53.3 | 27.8 | 4.0 | 5.7 | 1.0 | 4.6 | 1.0 | 1.0 | 2.7 | 1.3 | 2.7 | 4.3 | 11.2 |
| 8-normal | 19.9 | 54.2 | 27.6 | 4.0 | 5.5 | 1.0 | 4.8 | 1.0 | 0.9 | 3.2 | 1.4 | 2.3 | 4.3 | 11.6 |

## Exciting moments per run

| Crew | bigSurge | placeDone | bigHaul | pirateDown | whaleSong | jump | clutch | frontNear | frontWarn | bite | catches | passengers | kills |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 28.0 | 21.3 | 10.7 | 6.8 | 1.6 | 6.8 | 3.1 | 1.6 | 0.7 | 0.4 | 536.4 | 1.7 | 72.6 |
| 2-normal | 31.8 | 22.7 | 10.9 | 9.4 | 1.8 | 6.9 | 4.3 | 2.5 | 1.4 | 0.6 | 484.3 | 1.9 | 78.6 |
| 4-easy | 3.1 | 26.1 | 12.6 | 10.1 | 2.3 | 6.8 | 6.1 | 2.1 | 0.9 | 0.7 | 1167.5 | 5.1 | 163.1 |
| 4-normal | 8.1 | 28.8 | 14.3 | 11.5 | 1.8 | 6.9 | 6.9 | 1.5 | 0.8 | 0.3 | 1137.3 | 5.6 | 205.9 |
| 6-easy | 1.6 | 23.8 | 12.5 | 14.3 | 1.6 | 6.4 | 4.8 | 1.8 | 0.9 | 0.3 | 1644.1 | 4.5 | 161.3 |
| 6-normal | 1.2 | 26.6 | 14.1 | 15.9 | 1.3 | 7.0 | 8.9 | 1.0 | 0.4 | 0.2 | 1729.4 | 6.1 | 198.9 |
| 8-easy | 0.5 | 27.4 | 14.3 | 16.1 | 2.3 | 6.6 | 6.1 | 1.8 | 0.8 | 0.6 | 2251.6 | 7.3 | 260.5 |
| 8-normal | 1.0 | 24.7 | 13.3 | 16.5 | 1.9 | 6.7 | 8.4 | 1.2 | 0.7 | 0.5 | 2062.8 | 8.6 | 239.9 |

## Busy time per crew member (system time)

Share of system time spent busy (working a job, carrying, at the helm, at a station that needs someone, or walking to a job), and the longest idle stretch (median over crew-runs).

| Crew | Busy by slot | Longest idle by slot (median s) |
|---|---|---|
| 2-easy | 91% · 91% | 5.0 · 5.2 |
| 2-normal | 93% · 90% | 6.0 · 6.9 |
| 4-easy | 91% · 91% · 92% · 92% | 6.2 · 6.8 · 6.2 · 7.1 |
| 4-normal | 94% · 92% · 93% · 92% | 6.4 · 7.0 · 6.1 · 6.7 |
| 6-easy | 94% · 93% · 93% · 94% · 95% · 94% | 3.9 · 4.4 · 4.1 · 4.5 · 3.0 · 2.9 |
| 6-normal | 94% · 94% · 95% · 94% · 95% · 94% | 5.8 · 7.1 · 6.7 · 6.6 · 6.7 · 4.3 |
| 8-easy | 92% · 91% · 92% · 91% · 92% · 93% · 93% · 92% | 5.9 · 7.3 · 5.8 · 6.1 · 7.0 · 6.7 · 5.9 · 5.3 |
| 8-normal | 95% · 95% · 94% · 94% · 93% · 93% · 94% · 94% | 5.4 · 4.0 · 6.7 · 6.7 · 7.2 · 6.4 · 5.6 · 6.5 |

## Power made, by kind (share of all base power)

| Crew | hit | dodge | repair | delivery | tune | catch | clutch | surges with 3+ kinds |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 22% | 1% | 4% | 21% | 6% | 42% | 3% | 48% |
| 2-normal | 25% | 2% | 2% | 20% | 7% | 42% | 4% | 44% |
| 4-easy | 15% | 0% | 2% | 30% | 3% | 48% | 2% | 44% |
| 4-normal | 17% | 1% | 1% | 30% | 3% | 46% | 2% | 44% |
| 6-easy | 13% | 0% | 2% | 30% | 2% | 51% | 1% | 42% |
| 6-normal | 13% | 0% | 1% | 31% | 2% | 51% | 2% | 42% |
| 8-easy | 13% | 0% | 1% | 32% | 2% | 51% | 1% | 41% |
| 8-normal | 11% | 0% | 1% | 33% | 2% | 52% | 1% | 41% |

## Hull lost per run, by cause

| Crew | shot | rock | gnaw | moth | fire | breach | bite | total |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 15.5 | 62.3 | 54.1 | 21.4 | 3.0 | 6.4 | 2.1 | 164.8 |
| 2-normal | 18.2 | 45.7 | 54.5 | 11.8 | 1.8 | 4.1 | 3.8 | 139.8 |
| 4-easy | 19.0 | 52.6 | 73.6 | 17.1 | 2.0 | 5.7 | 4.0 | 174.1 |
| 4-normal | 19.8 | 43.1 | 56.9 | 8.7 | 1.4 | 3.3 | 1.7 | 135.0 |
| 6-easy | 21.3 | 72.0 | 78.6 | 13.7 | 3.4 | 7.4 | 1.3 | 197.6 |
| 6-normal | 20.0 | 48.8 | 73.3 | 7.8 | 1.7 | 3.4 | 1.3 | 156.3 |
| 8-easy | 22.7 | 40.0 | 86.1 | 17.1 | 1.8 | 5.5 | 3.4 | 176.7 |
| 8-normal | 18.5 | 35.9 | 84.6 | 9.4 | 1.4 | 3.5 | 2.6 | 155.9 |

## Parts: pick rate

Pick rate = taken (free pick or bought) / times offered. Bots value parts by a table, so this says more about the bots than the parts.

| Part | Rarity | Offered | On the line at the end | Win owning | Win not owning |
|---|---|---|---|---|---|
| Spark Plug | common | 173 | 82 | 83% | 72% |
| Lucky Rivet | common | 187 | 91 | 79% | 78% |
| Fire Bucket | common | 187 | 83 | 78% | 80% |
| Gun Oil | common | 173 | 89 | 85% | 64% |
| Cupholder | common | 200 | 88 | 83% | 70% |
| Swerve Bell | common | 176 | 73 | 81% | 76% |
| Busy Bee | common | 190 | 84 | 82% | 73% |
| Pen Pal Antenna | common | 162 | 61 | 80% | 78% |
| Scrap Magnet | common | 162 | 59 | 78% | 80% |
| Autopilot | common | 183 | 56 | 79% | 79% |
| Patch Drone | common | 208 | 78 | 87% | 66% |
| Echo Chamber | rare | 74 | 40 | 75% | 81% |
| Tuning Fork | rare | 62 | 27 | 78% | 79% |
| Hat Trick | rare | 78 | 39 | 79% | 79% |
| Hot Streak | rare | 63 | 21 | 81% | 79% |
| Hoarder's Pride | rare | 54 | 22 | 59% | 83% |
| Fire Drill | rare | 64 | 20 | 85% | 78% |
| Close Shave | rare | 65 | 11 | 82% | 79% |

## Against this pass's targets

| Measure | Target | Now | |
|---|---|---|---|
| Busy per crew member, Normal | ≥ 90% at every crew size | 2: 92%; 4: 93%; 6: 94%; 8: 94% | ✅ |
| Longest idle stretch, Normal (median over crew-runs) | ≤ 6 s at every crew size | 2: 6.4 s; 4: 6.6 s; 6: 5.8 s; 8: 5.6 s | ❌ |
| Problems at once ≤ crew size | 95% of the time | 100% | ✅ |
| Normal win | 55–75% at 2, 4, 6, 8 | 2: 88%; 4: 94%; 6: 100%; 8: 81% | ❌ |
| Easy win | 25% or more at 2, 4, 6, 8 | 2: 69%; 4: 75%; 6: 50%; 8: 75% | ✅ |
| Missions done, Normal | 50–80% of stretches, every kind doable | 2: 85%; 4: 93%; 6: 94%; 8: 84% | ❌ |
| Raiders out of every gun's reach | under 10% of their chase | 2: 8%; 4: 10%; 6: 11%; 8: 10% | ❌ |
| The Hearth's heat, Normal | 0.6–0.9 | 2: 0.75; 4: 0.78; 6: 0.80; 8: 0.78 | ✅ |
| The Moth's fight | 60–90 s | 2: 75 s; 4: 67 s; 6: 62 s; 8: 62 s | ✅ |
| Scrap left unspent, Normal | mostly used | 2: 21.0; 4: 30.7; 6: 21.0; 8: 24.4 | |
| A won run (with bots' build breaks) | 14–20 min | median 16.6 min | ✅ |
| Ship stopped | under 3% of system time | 2-easy: 1%; 2: 1%; 4: 1%; 6: 0%; 8: 1% | ✅ |
| Losses spread | no stretch over 60% of them | worst, all crews: 59%; 2: 100%; 4: 100%; 6: 0%; 8: 67% | ✅ |
| 2 Normal reach the Moth | – | 88% | |
| Hard doesn't lose to Normal | Hard win ≥ Normal − 5 pts at 2, 4, 6, 8 | 2: – vs 88%; 4: – vs 94%; 6: – vs 100%; 8: – vs 81% | ❌ |
| The Devourer catches you (systems 1–7) | now and then, not every time | 6% of systems | ✅ |
| System length | about 2 min | median 91 s | ✅ |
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
