# Simulation report (rules v2)

Generated 2026-12-19 by `npm run sim` (mockups/src/game/headless.ts): 1400 whole Sector 1 runs, 100 per crew config, seeds 1..100, in 1706 s.
Rules v2 (docs/redesign.md): each star system is a journey up a winding route to a jump beacon, with places beside it, hazards across it and the Devourer coming up behind; a small, generated ship you build up (and bolt modules onto) in build breaks. Sector 1 = eight stretches of about two minutes: system 1 (calm), 2 and 3 (forks), a port, 4, a quiet 5th, 6, the second port, 7, then 8, the Moth's (sim/map.ts).
Every crew member is a bot standing in for a player. Skill profiles are in src/game/bots.ts, every rule number in src/game/sim/tuning.ts. Run length is game time, build breaks and the fork included (bots build quickly; people will take longer).

## Headline by crew

| Crew | Runs | Reach boss | Win | Win if reached | Run, median min | System, median s | Boss system, median s | Devourer caught you / run | Places done / system | Ship stopped | Busy | Longest idle, median | Crew-runs with an idle > 6 s | Idle > 6 s / crew member / run | Hot ≤ crew | Problems ≤ crew |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 100 | 59% | 30% | 51% | 17.4 | 117 | 90 | 0.6 | 2.5 | 2% | 96% | 1.5 s | 6% | 0.1 | 8% | 100% |
| 2-normal | 100 | 81% | 73% | 90% | 14.9 | 95 | 73 | 0.4 | 2.5 | 1% | 97% | 1.4 s | 6% | 0.1 | 9% | 100% |
| 2-hard | 100 | 78% | 71% | 91% | 15.0 | 91 | 75 | 0.3 | 2.5 | 1% | 97% | 1.5 s | 3% | 0.0 | 7% | 100% |
| 4-easy | 100 | 46% | 32% | 70% | 15.9 | 112 | 76 | 0.6 | 2.9 | 1% | 95% | 3.4 s | 25% | 0.4 | 29% | 100% |
| 4-normal | 100 | 70% | 68% | 97% | 14.6 | 97 | 65 | 0.5 | 2.9 | 0% | 95% | 3.2 s | 26% | 0.4 | 29% | 100% |
| 4-hard | 100 | 81% | 81% | 100% | 15.0 | 97 | 64 | 0.5 | 2.7 | 1% | 96% | 2.7 s | 14% | 0.2 | 27% | 100% |
| 6-easy | 100 | 21% | 12% | 57% | 11.4 | 98 | 67 | 0.4 | 2.5 | 0% | 96% | 1.9 s | 10% | 0.1 | 24% | 100% |
| 6-normal | 100 | 64% | 60% | 94% | 14.3 | 90 | 67 | 0.5 | 2.7 | 0% | 96% | 2.8 s | 22% | 0.3 | 26% | 100% |
| 6-hard | 100 | 70% | 65% | 93% | 14.2 | 92 | 62 | 0.4 | 2.7 | 0% | 96% | 2.4 s | 20% | 0.3 | 24% | 100% |
| 8-easy | 100 | 16% | 14% | 88% | 9.2 | 97 | 73 | 0.3 | 2.7 | 0% | 94% | 3.6 s | 25% | 0.4 | 31% | 100% |
| 8-normal | 100 | 69% | 64% | 93% | 14.7 | 92 | 67 | 0.4 | 2.9 | 0% | 94% | 5.1 s | 44% | 0.9 | 33% | 100% |
| 8-hard | 100 | 76% | 76% | 100% | 14.6 | 91 | 64 | 0.4 | 2.8 | 0% | 94% | 4.7 s | 38% | 0.7 | 32% | 100% |
| 2-toddler | 100 | 17% | 0% | 0% | 13.1 | 170 | 87 | 1.8 | 2.0 | 3% | 86% | 4.6 s | 16% | 0.2 | 24% | 100% |
| normal+toddler | 100 | 32% | 8% | 25% | 16.1 | 148 | 107 | 1.4 | 2.4 | 3% | 92% | 3.1 s | 11% | 0.1 | 14% | 100% |

## Systems: time, places, the Devourer

Per system played (all crews except toddlers). Flying = moving between places; exploring = at a place (inside its zone); still = sitting still elsewhere; stopped = under 40 px/s, not at a place and nobody working the hatch (pinned or waiting about, at the beacon too: target under 3%). Caught = the Devourer's front reached the ship (a bite, then a jump anyway; in the boss system it keeps biting every few seconds until her hull or yours is gone).

| System | Played | Seconds, median | Flying | Exploring | Still | Stopped | Places there | Places done | Gauge filled | Filled at, median s | Route done when full, median | Full → jump, median s | Caught | Hull lost | Scrap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1: calm | 1200 | 84 | 34% | 65% | 1% | 0% | 6.4 | 2.9 | 93% | 65 | 74% | 18 | 7% | 1.3 | 11.0 |
| 2: calm | 431 | 97 | 33% | 65% | 2% | 1% | 7.2 | 2.8 | 94% | 73 | 70% | 20 | 7% | 14.0 | 11.3 |
| 2: nebula | 308 | 96 | 31% | 68% | 1% | 0% | 7.1 | 3.0 | 94% | 75 | 74% | 21 | 6% | 13.3 | 12.8 |
| 2: pirate | 461 | 99 | 33% | 65% | 2% | 1% | 6.9 | 2.9 | 93% | 78 | 72% | 18 | 6% | 16.5 | 13.5 |
| 3: calm | 359 | 95 | 32% | 66% | 2% | 0% | 7.4 | 3.0 | 90% | 73 | 69% | 22 | 6% | 15.0 | 11.5 |
| 3: nebula | 299 | 92 | 31% | 67% | 2% | 0% | 7.2 | 2.8 | 90% | 72 | 72% | 20 | 6% | 13.8 | 12.2 |
| 3: pirate | 516 | 98 | 33% | 65% | 2% | 1% | 6.9 | 2.7 | 87% | 78 | 72% | 20 | 6% | 18.5 | 12.0 |
| 4: calm | 262 | 102 | 36% | 61% | 2% | 1% | 7.0 | 2.6 | 89% | 78 | 67% | 22 | 10% | 19.3 | 11.1 |
| 4: nebula | 347 | 103 | 34% | 64% | 2% | 0% | 6.9 | 2.7 | 93% | 76 | 70% | 22 | 6% | 16.7 | 12.3 |
| 4: pirate | 446 | 106 | 38% | 59% | 3% | 1% | 6.9 | 2.5 | 86% | 82 | 71% | 20 | 8% | 21.5 | 12.4 |
| 5: quiet calm | 467 | 96 | 35% | 63% | 2% | 1% | 6.8 | 2.6 | 94% | 70 | 67% | 21 | 7% | 9.2 | 11.0 |
| 5: quiet nebula | 509 | 89 | 32% | 66% | 1% | 1% | 6.6 | 2.7 | 95% | 63 | 67% | 21 | 6% | 7.5 | 11.4 |
| 6: calm | 254 | 105 | 38% | 59% | 3% | 1% | 6.8 | 2.6 | 86% | 84 | 70% | 20 | 10% | 20.3 | 11.3 |
| 6: nebula | 280 | 102 | 36% | 62% | 2% | 1% | 6.8 | 2.6 | 86% | 77 | 73% | 21 | 8% | 18.7 | 12.5 |
| 6: pirate | 417 | 105 | 37% | 60% | 3% | 1% | 6.9 | 2.5 | 82% | 84 | 74% | 19 | 7% | 22.8 | 12.9 |
| 7: calm | 232 | 108 | 37% | 61% | 2% | 0% | 7.5 | 2.9 | 88% | 88 | 71% | 21 | 6% | 20.8 | 11.8 |
| 7: nebula | 202 | 107 | 35% | 62% | 2% | 2% | 7.2 | 3.0 | 89% | 85 | 74% | 21 | 7% | 19.7 | 13.0 |
| 7: pirate | 400 | 106 | 38% | 60% | 3% | 1% | 7.0 | 2.6 | 83% | 84 | 71% | 20 | 8% | 23.7 | 12.5 |
| 8: the Moth's | 731 | 69 | 34% | 64% | 2% | 1% | 4.7 | 1.8 | 0% | – | – | – | 1% | 10.4 | 4.6 |

## The run's shape

Run length in game minutes, a won run only: time in star systems, in build breaks (bots take about 15 s; people more like 45 s) and at the forks. "With people's breaks" counts every break as 45 s.

| Crew | Won runs | Won run, median min (10%–90%) | In systems | In breaks | With people's breaks |
|---|---|---|---|---|---|
| 2-easy | 30 | 18.5 (15.5–22.4) | 15.5 | 1.5 | 22.9 |
| 2-normal | 73 | 15.5 (13.2–18.5) | 12.5 | 1.4 | 19.8 |
| 2-hard | 71 | 15.3 (13.2–18.4) | 12.5 | 1.4 | 19.8 |
| 4-easy | 32 | 17.7 (15.9–20.4) | 14.9 | 1.4 | 22.2 |
| 4-normal | 68 | 15.5 (13.3–18.2) | 12.3 | 1.3 | 19.7 |
| 4-hard | 81 | 15.4 (13.5–18.5) | 12.6 | 1.3 | 20.0 |
| 6-easy | 12 | 15.3 (13.0–18.2) | 12.8 | 1.3 | 20.2 |
| 6-normal | 60 | 15.0 (13.2–17.4) | 12.4 | 1.3 | 19.8 |
| 6-hard | 65 | 14.7 (12.7–17.6) | 12.1 | 1.3 | 19.4 |
| 8-easy | 14 | 15.8 (15.1–17.9) | 13.0 | 1.3 | 20.4 |
| 8-normal | 64 | 15.3 (12.8–18.0) | 12.3 | 1.3 | 19.7 |
| 8-hard | 76 | 15.0 (12.9–17.9) | 12.4 | 1.3 | 19.7 |
| 2-toddler | 0 | – (–––) | – | – | – |
| normal+toddler | 8 | 21.2 (19.5–24.4) | 18.1 | 1.6 | 25.4 |

By stretch (all crews except toddlers): how the ship stands on arrival, and what the stretch costs. Runs lost there = of the runs that reached it.

| Stretch | Played | Seconds, median | Hull on arrival | Max hull | Rooms and engines | Hull lost | Scrap in hand | Scrap won | Caught | Runs lost there |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 1200 | 84 | 100% | 26.0 | 0.0 | 1.3 | 0.2 | 11.0 | 7% | 0% |
| 2 | 1200 | 97 | 99% | 30.1 | 2.1 | 14.8 | 5.2 | 12.5 | 6% | 2% |
| 3 | 1174 | 96 | 92% | 30.7 | 2.4 | 16.2 | 14.0 | 11.9 | 6% | 10% |
| 4 | 1055 | 104 | 98% | 33.4 | 3.7 | 19.4 | 21.1 | 12.0 | 8% | 7% |
| 5 (quiet) | 976 | 93 | 85% | 34.8 | 4.4 | 8.3 | 30.6 | 11.2 | 6% | 3% |
| 6 | 951 | 104 | 93% | 34.9 | 4.4 | 20.9 | 42.1 | 12.4 | 8% | 12% |
| 7 | 834 | 107 | 96% | 35.1 | 4.5 | 21.9 | 56.1 | 12.4 | 7% | 12% |
| 8 (the Moth) | 731 | 69 | 79% | 35.1 | 4.5 | 10.4 | 70.4 | 4.6 | 1% | 12% |

The same condition or set-piece twice running: 0 of 7734 pairs of stretches.

## Run variety: flavours, conditions, set-pieces

Each run deals a flavour (its biome order, common and rare places, the conditions it draws from, its set-pieces and its starting gear: sim/variety.ts); each system gets a condition and a set-piece, and its route a shape. All crews except toddlers.

| Flavour | Runs | Win | Starting gear seen |
|---|---|---|---|
| boneyard | 264 | 48% | hauler, tinker |
| frontier | 156 | 54% | cozy, gunner, hauler, scout, tinker, trader |
| raiderreach | 288 | 46% | gunner, tinker |
| squalls | 168 | 61% | gunner, scout |
| tradelanes | 144 | 59% | cozy, trader |
| wilds | 180 | 63% | cozy, scout |

| Condition (systems 1–7) | Played | Seconds, median | Caught | Hull lost | Cargo fed to the Core |
|---|---|---|---|---|---|
| clear | 796 | 102 | 7% | 13.7 | 70.6 |
| convoy | 977 | 96 | 6% | 12.9 | 100.8 |
| graveyard | 1534 | 87 | 8% | 10.6 | 113.6 |
| ionStorm | 832 | 92 | 4% | 11.5 | 63.6 |
| meteors | 1099 | 102 | 7% | 18.8 | 74.6 |
| pirates | 1097 | 105 | 8% | 20.3 | 71.1 |
| whales | 1055 | 97 | 8% | 12.0 | 67.9 |

The trouble budget: hull hits per crew member per minute (mean over systems), Normal crews; and hull lost per system, all crews (excl. toddlers). Conditions are system 2 on; system 1 (calm, any condition) and the Moth's system have their own rows.

| Condition | 2 | 4 | 6 | 8 | Hull lost / system |
|---|---|---|---|---|---|
| system 1 | 0.1 | 0.1 | 0.1 | 0.0 | 1.3 |
| clear | 1.6 | 1.3 | 1.5 | 1.0 | 16.4 |
| convoy | 1.5 | 1.5 | 1.5 | 1.0 | 16.0 |
| graveyard | 1.6 | 1.5 | 1.5 | 1.1 | 15.1 |
| ionStorm | 1.5 | 1.4 | 1.3 | 1.0 | 14.5 |
| meteors | 2.1 | 1.6 | 1.5 | 1.3 | 18.8 |
| pirates | 2.1 | 1.7 | 1.7 | 1.4 | 20.3 |
| whales | 1.4 | 1.1 | 1.3 | 0.7 | 14.1 |
| the Moth's | 2.1 | 0.5 | 0.6 | 0.3 | 10.4 |

System 1 (calm): hull lost 1.3 per system on average; 34% of them lose any; 4% take a hit in their first minute.

| Set-piece | Played | Done (derelict emptied, leviathan's song sung, canyon/island flown) | Seconds, median | Caught |
|---|---|---|---|---|
| canyon | 1996 | 84% | 98 | 12% |
| derelict | 1944 | 46% | 94 | 2% |
| island | 1820 | 88% | 101 | 10% |
| leviathan | 1630 | 65% | 94 | 3% |
| moth | 731 | – | 69 | 1% |

Work from outside and the ship's own parts, per run: drifts of loose pieces across the route, pieces reeled in on a hatch's grapple, cargo crates aboard and fed to the Core, passengers hungry again, meteors, raider patrols, derelicts emptied.

| Crew | drift | reel | cargoAboard | fed | hungry | meteor | patrol | derelictDone |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 144.4 | 184.6 | 106.5 | 106.1 | 0.4 | 5.9 | 0.9 | 0.3 |
| 2-normal | 137.5 | 220.5 | 142.2 | 141.9 | 0.2 | 5.7 | 0.9 | 0.5 |
| 2-hard | 135.9 | 230.4 | 152.5 | 152.0 | 0.1 | 5.0 | 0.9 | 0.6 |
| 4-easy | 243.4 | 500.6 | 349.1 | 344.3 | 1.6 | 8.2 | 1.1 | 0.6 |
| 4-normal | 255.2 | 681.4 | 446.5 | 437.6 | 1.7 | 8.4 | 0.9 | 0.9 |
| 4-hard | 270.3 | 678.4 | 474.7 | 464.5 | 1.8 | 8.5 | 1.2 | 1.1 |
| 6-easy | 316.0 | 768.1 | 504.0 | 492.7 | 0.5 | 6.5 | 0.7 | 0.4 |
| 6-normal | 425.3 | 1293.9 | 784.4 | 765.4 | 0.9 | 7.2 | 1.2 | 0.9 |
| 6-hard | 422.9 | 1271.6 | 794.6 | 773.7 | 0.9 | 7.6 | 1.1 | 0.9 |
| 8-easy | 330.4 | 821.6 | 631.3 | 616.1 | 1.6 | 6.3 | 0.8 | 0.5 |
| 8-normal | 500.7 | 1623.5 | 1093.3 | 1064.2 | 2.1 | 10.7 | 1.0 | 1.1 |
| 8-hard | 503.6 | 1633.5 | 1105.8 | 1075.2 | 2.0 | 10.8 | 1.2 | 1.1 |
| 2-toddler | 119.3 | 129.5 | 62.1 | 62.0 | 0.2 | 4.8 | 0.6 | 0.0 |
| normal+toddler | 135.1 | 126.5 | 61.9 | 61.7 | 0.2 | 5.9 | 0.7 | 0.1 |

## Places finished, by kind (share of those there; all crews except toddlers)

Done / present over every system played. The row "there" is how many of each a system holds on average.

| Crew | cloud | rock | pod | trader | comet | whale | pirates | nebula | all |
|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 75% | 3% | 7% | 21% | 85% | 27% | 8% | 43% | 37% |
| 2-normal | 81% | 2% | 9% | 15% | 79% | 28% | 5% | 38% | 37% |
| 2-hard | 83% | 1% | 10% | 18% | 80% | 27% | 3% | 34% | 38% |
| 4-easy | 85% | 10% | 12% | 20% | 77% | 30% | 26% | 46% | 42% |
| 4-normal | 89% | 10% | 16% | 21% | 68% | 31% | 31% | 40% | 43% |
| 4-hard | 87% | 7% | 12% | 24% | 72% | 29% | 26% | 38% | 41% |
| 6-easy | 85% | 8% | 8% | 20% | 53% | 29% | 10% | 39% | 37% |
| 6-normal | 86% | 11% | 14% | 23% | 55% | 29% | 18% | 37% | 40% |
| 6-hard | 87% | 10% | 14% | 26% | 55% | 29% | 16% | 32% | 40% |
| 8-easy | 84% | 16% | 10% | 23% | 50% | 31% | 28% | 34% | 40% |
| 8-normal | 88% | 18% | 14% | 29% | 50% | 31% | 37% | 37% | 43% |
| 8-hard | 87% | 15% | 14% | 34% | 51% | 30% | 36% | 35% | 42% |
| there | 1.5 | 0.7 | 0.9 | 0.5 | 0.7 | 1.2 | 0.7 | 0.5 | 6.7 |

## Where runs are lost

| Crew | Losses | Stretch 1 | Stretch 2 | Stretch 3 | Stretch 4 | Stretch 5 | Stretch 6 | Stretch 7 | The Moth: hull | The Moth: Devourer | Other |
|---|---|---|---|---|---|---|---|---|---|---|---|
| all | 746 | 0% | 6% | 22% | 16% | 4% | 21% | 15% | 16% | 1% | 0% |
| 2-easy | 70 | 0% | 3% | 13% | 17% | 0% | 14% | 11% | 40% | 1% | 0% |
| 2-normal | 27 | 0% | 0% | 7% | 22% | 0% | 26% | 15% | 30% | 0% | 0% |
| 2-hard | 29 | 0% | 0% | 24% | 17% | 0% | 14% | 21% | 24% | 0% | 0% |
| 4-easy | 68 | 0% | 3% | 26% | 13% | 1% | 18% | 18% | 19% | 1% | 0% |
| 4-normal | 32 | 0% | 3% | 13% | 16% | 0% | 34% | 28% | 6% | 0% | 0% |
| 4-hard | 19 | 0% | 5% | 11% | 16% | 0% | 32% | 37% | 0% | 0% | 0% |
| 6-easy | 88 | 0% | 8% | 30% | 9% | 8% | 15% | 20% | 10% | 0% | 0% |
| 6-normal | 40 | 0% | 0% | 8% | 18% | 8% | 30% | 28% | 10% | 0% | 0% |
| 6-hard | 35 | 0% | 3% | 17% | 14% | 9% | 23% | 20% | 14% | 0% | 0% |
| 8-easy | 86 | 0% | 13% | 34% | 13% | 8% | 23% | 7% | 2% | 0% | 0% |
| 8-normal | 36 | 0% | 3% | 19% | 14% | 0% | 28% | 22% | 14% | 0% | 0% |
| 8-hard | 24 | 0% | 0% | 25% | 13% | 17% | 17% | 29% | 0% | 0% | 0% |
| 2-toddler | 100 | 0% | 15% | 21% | 20% | 2% | 23% | 2% | 15% | 2% | 0% |
| normal+toddler | 92 | 0% | 8% | 24% | 18% | 1% | 15% | 8% | 25% | 1% | 0% |

The Moth's fight (her arrival to the end), seconds: 2-easy 78 (61–113); 2-normal 61 (50–84); 2-hard 63 (50–90); 4-easy 64 (48–101); 4-normal 53 (46–81); 4-hard 52 (45–72); 6-easy 55 (44–73); 6-normal 55 (45–82); 6-hard 50 (45–83); 8-easy 61 (47–81); 8-normal 55 (44–81); 8-hard 52 (44–87).

Boss: reached in 780 runs, beaten in 654; on a loss she had 24% HP left on average.

## Build breaks and the ship at the end

Build break length (bots ready up quickly), things placed and boxes bought per run, and how many of each thing the ship had at the end.

| Crew | Break, median s | Placed / run | Bought / run | gun | hatch | crank | ammo | snacks | patches | socket | lamp | bunk | part |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 10.9 | 20.0 | 11.2 | 1.6 | 1.7 | 1.0 | 1.7 | 0.9 | 0.8 | 2.3 | 0.9 | 0.8 | 5.5 |
| 2-normal | 10.1 | 20.6 | 11.0 | 1.6 | 1.8 | 1.0 | 1.7 | 1.0 | 0.9 | 2.3 | 0.7 | 0.9 | 5.8 |
| 2-hard | 9.7 | 20.5 | 10.7 | 1.7 | 1.8 | 1.0 | 1.7 | 0.9 | 0.9 | 2.2 | 0.8 | 0.8 | 5.8 |
| 4-easy | 9.0 | 22.6 | 11.0 | 2.2 | 2.4 | 1.0 | 2.1 | 1.0 | 0.8 | 2.0 | 0.9 | 0.9 | 6.4 |
| 4-normal | 8.4 | 24.2 | 11.9 | 2.2 | 2.4 | 1.0 | 2.3 | 1.0 | 0.9 | 2.4 | 0.9 | 1.0 | 7.0 |
| 4-hard | 8.4 | 24.9 | 11.9 | 2.3 | 2.5 | 1.0 | 2.3 | 1.0 | 0.9 | 2.4 | 0.9 | 1.1 | 7.2 |
| 6-easy | 8.7 | 24.4 | 7.6 | 2.2 | 4.4 | 1.0 | 2.6 | 1.0 | 0.9 | 2.1 | 0.9 | 0.9 | 6.0 |
| 6-normal | 8.2 | 27.1 | 8.6 | 2.3 | 4.4 | 1.0 | 2.7 | 1.0 | 1.0 | 3.0 | 1.0 | 1.1 | 6.8 |
| 6-hard | 8.0 | 27.3 | 8.6 | 2.3 | 4.4 | 1.0 | 2.8 | 1.0 | 0.9 | 3.1 | 1.0 | 1.1 | 6.8 |
| 8-easy | 9.5 | 26.5 | 7.9 | 4.2 | 4.3 | 1.0 | 3.6 | 1.0 | 0.8 | 1.9 | 0.9 | 0.9 | 5.6 |
| 8-normal | 8.2 | 30.5 | 9.2 | 4.3 | 4.4 | 1.0 | 4.2 | 1.0 | 0.9 | 3.0 | 1.0 | 1.1 | 6.8 |
| 8-hard | 8.4 | 30.6 | 9.7 | 4.2 | 4.4 | 1.0 | 4.2 | 1.0 | 0.9 | 3.0 | 1.1 | 1.1 | 6.9 |
| 2-toddler | 12.5 | 15.8 | 7.9 | 1.5 | 1.5 | 1.0 | 1.5 | 0.8 | 0.6 | 1.2 | 0.7 | 0.7 | 4.4 |
| normal+toddler | 11.7 | 17.4 | 8.9 | 1.6 | 1.6 | 1.0 | 1.7 | 0.8 | 0.7 | 1.6 | 0.7 | 0.7 | 4.7 |

## Exciting moments per run

| Crew | bigSurge | placeDone | bigHaul | pirateDown | whaleSong | jump | clutch | frontNear | frontWarn | bite | catches | passengers | kills |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 13.5 | 16.7 | 9.0 | 1.4 | 2.2 | 5.8 | 3.0 | 3.0 | 1.0 | 0.6 | 279.9 | 0.5 | 1.4 |
| 2-normal | 19.9 | 18.5 | 11.4 | 0.9 | 2.6 | 6.5 | 4.9 | 2.0 | 0.7 | 0.4 | 374.3 | 0.6 | 1.0 |
| 2-hard | 20.1 | 18.2 | 11.6 | 0.7 | 2.4 | 6.3 | 4.8 | 2.1 | 0.6 | 0.3 | 385.2 | 0.7 | 0.8 |
| 4-easy | 0.9 | 17.9 | 10.8 | 3.3 | 2.1 | 5.3 | 4.4 | 2.3 | 1.3 | 0.6 | 790.1 | 1.5 | 6.3 |
| 4-normal | 1.4 | 20.9 | 12.8 | 3.9 | 2.8 | 6.3 | 6.7 | 1.9 | 0.9 | 0.5 | 1015.4 | 2.3 | 7.2 |
| 4-hard | 1.7 | 20.7 | 13.1 | 3.6 | 2.7 | 6.5 | 6.7 | 2.0 | 0.8 | 0.5 | 1073.9 | 1.8 | 7.0 |
| 6-easy | 0.4 | 13.3 | 8.8 | 2.7 | 2.0 | 4.3 | 3.4 | 1.6 | 0.7 | 0.4 | 1126.2 | 0.9 | 7.3 |
| 6-normal | 0.8 | 18.9 | 12.3 | 4.9 | 2.5 | 6.2 | 6.5 | 2.1 | 1.1 | 0.5 | 1746.8 | 2.0 | 13.3 |
| 6-hard | 1.1 | 18.9 | 12.4 | 5.0 | 2.5 | 6.1 | 6.3 | 2.2 | 1.0 | 0.4 | 1759.4 | 2.1 | 13.2 |
| 8-easy | 0.3 | 13.1 | 8.2 | 4.3 | 1.9 | 3.8 | 3.6 | 1.4 | 0.9 | 0.3 | 1379.5 | 1.5 | 15.8 |
| 8-normal | 0.8 | 20.5 | 12.4 | 7.8 | 2.9 | 6.1 | 7.3 | 2.0 | 0.8 | 0.4 | 2390.9 | 3.3 | 30.3 |
| 8-hard | 0.8 | 20.8 | 12.7 | 7.9 | 2.8 | 6.3 | 7.6 | 2.0 | 0.8 | 0.4 | 2445.1 | 3.2 | 29.8 |
| 2-toddler | 5.1 | 9.4 | 3.3 | 1.4 | 1.2 | 4.1 | 0.4 | 3.0 | 2.4 | 1.8 | 148.6 | 0.1 | 1.4 |
| normal+toddler | 7.7 | 12.8 | 5.4 | 0.9 | 2.1 | 4.7 | 1.4 | 3.5 | 1.8 | 1.4 | 169.9 | 0.3 | 1.0 |

## Busy time per crew member (system time)

Share of system time spent busy (working a job, carrying, at the helm, at a station that needs someone, or walking to a job), and the longest idle stretch (median over crew-runs).

| Crew | Busy by slot | Longest idle by slot (median s) |
|---|---|---|
| 2-easy | 96% · 96% | 1.5 · 1.6 |
| 2-normal | 97% · 97% | 1.4 · 1.5 |
| 2-hard | 97% · 97% | 1.4 · 1.6 |
| 4-easy | 94% · 95% · 95% · 95% | 3.6 · 3.2 · 3.6 · 3.3 |
| 4-normal | 96% · 96% · 95% · 95% | 3.4 · 2.9 · 3.1 · 3.4 |
| 4-hard | 96% · 96% · 96% · 96% | 2.4 · 2.6 · 3.0 · 3.2 |
| 6-easy | 96% · 96% · 96% · 96% · 96% · 96% | 2.0 · 1.9 · 1.8 · 1.7 · 2.1 · 1.9 |
| 6-normal | 96% · 96% · 96% · 96% · 96% · 96% | 2.8 · 2.7 · 3.5 · 2.4 · 3.5 · 2.6 |
| 6-hard | 97% · 97% · 97% · 96% · 97% · 96% | 2.3 · 2.4 · 2.4 · 2.4 · 2.6 · 2.9 |
| 8-easy | 93% · 93% · 93% · 94% · 93% · 93% · 94% · 95% | 3.6 · 3.5 · 3.4 · 3.3 · 3.8 · 4.0 · 3.9 · 3.6 |
| 8-normal | 94% · 94% · 94% · 93% · 94% · 93% · 94% · 94% | 4.8 · 4.5 · 6.0 · 4.7 · 5.1 · 5.1 · 5.5 · 6.5 |
| 8-hard | 94% · 94% · 94% · 94% · 94% · 94% · 94% · 93% | 4.7 · 5.1 · 4.8 · 3.9 · 5.3 · 4.2 · 4.3 · 5.6 |
| 2-toddler | 86% · 86% | 4.6 · 4.5 |
| normal+toddler | 98% · 86% | 1.1 · 4.5 |

## Power made, by kind (share of all base power)

| Crew | hit | dodge | repair | delivery | tune | catch | clutch | surges with 3+ kinds |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 2% | 1% | 3% | 23% | 12% | 56% | 3% | 32% |
| 2-normal | 1% | 1% | 3% | 24% | 9% | 58% | 3% | 32% |
| 2-hard | 1% | 2% | 2% | 25% | 9% | 59% | 3% | 31% |
| 4-easy | 3% | 1% | 3% | 30% | 5% | 57% | 2% | 32% |
| 4-normal | 3% | 1% | 3% | 30% | 5% | 57% | 2% | 31% |
| 4-hard | 3% | 1% | 3% | 30% | 4% | 58% | 2% | 31% |
| 6-easy | 2% | 0% | 3% | 32% | 3% | 60% | 1% | 26% |
| 6-normal | 2% | 0% | 3% | 32% | 3% | 59% | 1% | 27% |
| 6-hard | 2% | 1% | 3% | 32% | 2% | 59% | 1% | 27% |
| 8-easy | 3% | 0% | 3% | 33% | 2% | 58% | 1% | 28% |
| 8-normal | 3% | 0% | 2% | 33% | 2% | 58% | 1% | 29% |
| 8-hard | 3% | 0% | 2% | 33% | 2% | 58% | 1% | 29% |
| 2-toddler | 4% | 0% | 4% | 26% | 13% | 52% | 1% | 30% |
| normal+toddler | 2% | 2% | 4% | 21% | 17% | 53% | 2% | 28% |

## Hull lost per run, by cause

| Crew | shot | rock | gnaw | moth | fire | breach | bite | total |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 15.1 | 63.0 | 2.2 | 9.0 | 1.7 | 4.0 | 3.6 | 98.5 |
| 2-normal | 11.9 | 67.8 | 3.9 | 4.4 | 1.6 | 3.3 | 2.7 | 95.6 |
| 2-hard | 12.1 | 62.8 | 3.3 | 3.7 | 1.4 | 3.1 | 2.0 | 88.4 |
| 4-easy | 11.3 | 60.3 | 7.9 | 4.8 | 1.7 | 6.0 | 4.4 | 96.4 |
| 4-normal | 10.1 | 68.8 | 5.4 | 2.8 | 1.6 | 4.4 | 3.2 | 96.3 |
| 4-hard | 11.9 | 66.8 | 6.6 | 3.2 | 1.8 | 4.7 | 3.1 | 98.0 |
| 6-easy | 8.5 | 50.3 | 12.6 | 2.3 | 2.0 | 8.1 | 2.6 | 86.3 |
| 6-normal | 10.1 | 65.2 | 12.7 | 2.7 | 1.9 | 6.5 | 3.0 | 102.1 |
| 6-hard | 10.7 | 61.2 | 14.3 | 2.6 | 1.8 | 6.7 | 2.5 | 99.7 |
| 8-easy | 7.4 | 37.8 | 17.8 | 1.5 | 1.6 | 9.1 | 2.0 | 77.4 |
| 8-normal | 10.9 | 50.4 | 17.7 | 2.8 | 1.7 | 7.3 | 2.3 | 93.0 |
| 8-hard | 12.3 | 50.8 | 17.6 | 2.4 | 2.0 | 7.0 | 2.8 | 94.8 |
| 2-toddler | 12.9 | 42.3 | 0.1 | 3.7 | 2.7 | 4.3 | 12.7 | 78.6 |
| normal+toddler | 15.8 | 47.3 | 1.6 | 4.9 | 2.8 | 4.3 | 10.2 | 86.9 |

## Parts: pick rate

Pick rate = taken (free pick or bought) / times offered. Bots value parts by a table, so this says more about the bots than the parts.

| Part | Rarity | Offered | On the line at the end | Win owning | Win not owning |
|---|---|---|---|---|---|
| Spark Plug | common | 1299 | 588 | 53% | 42% |
| Lucky Rivet | common | 1302 | 588 | 56% | 40% |
| Fire Bucket | common | 1380 | 574 | 54% | 42% |
| Gun Oil | common | 1394 | 602 | 49% | 45% |
| Cupholder | common | 1325 | 546 | 56% | 41% |
| Swerve Bell | common | 1338 | 550 | 50% | 45% |
| Busy Bee | common | 1336 | 607 | 53% | 42% |
| Pen Pal Antenna | common | 1344 | 443 | 49% | 46% |
| Scrap Magnet | common | 1321 | 422 | 44% | 48% |
| Autopilot | common | 1341 | 524 | 50% | 45% |
| Patch Drone | common | 1398 | 552 | 51% | 44% |
| Echo Chamber | rare | 517 | 224 | 55% | 45% |
| Tuning Fork | rare | 471 | 228 | 56% | 45% |
| Hat Trick | rare | 498 | 240 | 52% | 46% |
| Hot Streak | rare | 466 | 213 | 61% | 44% |
| Hoarder's Pride | rare | 480 | 212 | 63% | 44% |
| Fire Drill | rare | 506 | 139 | 45% | 47% |
| Close Shave | rare | 488 | 160 | 47% | 47% |

## Against this pass's targets

| Measure | Target | Now | |
|---|---|---|---|
| Busy per crew member, Normal | ≥ 85% at every crew size | 2: 97%; 4: 95%; 6: 96%; 8: 94% | ✅ |
| Longest idle stretch, Normal (median over crew-runs) | ≤ 6 s at every crew size | 2: 1.4 s; 4: 3.2 s; 6: 2.8 s; 8: 5.1 s | ✅ |
| Problems at once ≤ crew size | 95% of the time | 100% | ✅ |
| Normal win | 55–75% at 2, 4, 6, 8 | 2: 73%; 4: 68%; 6: 60%; 8: 64% | ✅ |
| 2 Easy win | 25% or more | 30% | ✅ |
| A won run (with bots' build breaks) | 15–20 min | median 15.4 min | ✅ |
| Ship stopped | under 3% of system time | 2-easy: 2%; 2: 1%; 4: 0%; 6: 0%; 8: 0% | ✅ |
| Losses spread | no stretch over 60% of them | worst, all crews: 21%; 2: 30%; 4: 34%; 6: 30%; 8: 28% | ✅ |
| 2 Normal reach the Moth | – | 81% | |
| Hard doesn't lose to Normal | Hard win ≥ Normal − 5 pts at 2, 4, 6, 8 | 2: 71% vs 73%; 4: 81% vs 68%; 6: 65% vs 60%; 8: 76% vs 64% | ✅ |
| The Devourer catches you (systems 1–7) | now and then, not every time | 7% of systems | ✅ |
| System length | about 2 min | median 97 s | ✅ |
| Hot things + problems ≤ crew size | most of the time | 23% | |
| Busy, all crews (excl. toddlers) | – | 95%; 24% of crew-runs have an idle stretch over 6 s | |

## What's off, and why
- **Eight stretches (Ethan, 18 Dec: more short ones, not fewer long ones).** Calm, two forks, a port,
  a fork, a quiet stretch, a fork, the second port, a fork, then the Moth's. Trouble rises with
  the stretch (T.danger), by crew size too (T.dangerCrew); the quiet one and the ports are the
  breathers. The lanes ahead never repeat the condition or set-piece you're in, and pirate lanes
  pay 2 more scrap, nebulas 1.
- **The longer run's economy.** Catches pay at most 4 scrap a stretch, the Scrap Magnet stops at 4 a
  stretch, rooms are offered after stretches 1, 3, 4, 6 and 7 and beaten pirates leave one a third
  of the time, so the ship grows over the run instead of filling up by the second port. Each room
  adds 2 max hull; each break mends 4 and offers a repair (10 for 3 scrap, 20 at a port). Bots buy
  only what they lack, so their scrap piles up late ("Scrap in hand"); people will spend more.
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
