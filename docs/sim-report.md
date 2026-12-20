# Simulation report (rules v2)

Generated 2026-12-20 by `npm run sim` (mockups/src/game/headless.ts): 840 whole Sector 1 runs, 60 per crew config, seeds 1..60, in 1186 s.
Rules v2 (docs/redesign.md): each star system is a journey up a winding route to a jump beacon, with places beside it, hazards across it and the Devourer coming up behind; a small, generated ship you build up (and bolt modules onto) in build breaks. Sector 1 = eight stretches of about two minutes: system 1 (calm), 2 and 3 (forks), a port, 4, a quiet 5th, 6, the second port, 7, then 8, the Moth's (sim/map.ts).
Every crew member is a bot standing in for a player. Skill profiles are in src/game/bots.ts, every rule number in src/game/sim/tuning.ts. Run length is game time, build breaks and the fork included (bots build quickly; people will take longer).

## Headline by crew

| Crew | Runs | Reach boss | Win | Win if reached | Run, median min | System, median s | Boss system, median s | Devourer caught you / run | Places done / system | Ship stopped | Busy | Longest idle, median | Crew-runs with an idle > 6 s | Idle > 6 s / crew member / run | Hot ≤ crew | Problems ≤ crew |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 60 | 72% | 35% | 49% | 20.8 | 136 | 114 | 1.1 | 2.6 | 2% | 96% | 1.7 s | 4% | 0.1 | 7% | 100% |
| 2-normal | 60 | 93% | 88% | 95% | 17.6 | 110 | 84 | 0.5 | 2.6 | 2% | 97% | 1.6 s | 8% | 0.1 | 6% | 100% |
| 2-hard | 60 | 83% | 83% | 100% | 17.0 | 105 | 87 | 0.5 | 2.6 | 2% | 97% | 1.4 s | 2% | 0.0 | 6% | 100% |
| 4-easy | 60 | 50% | 38% | 77% | 17.1 | 120 | 91 | 0.5 | 3.1 | 1% | 94% | 3.2 s | 20% | 0.3 | 26% | 100% |
| 4-normal | 60 | 85% | 83% | 98% | 16.1 | 97 | 80 | 0.6 | 3.1 | 1% | 96% | 2.3 s | 15% | 0.2 | 25% | 100% |
| 4-hard | 60 | 87% | 87% | 100% | 16.0 | 97 | 81 | 0.5 | 3.3 | 1% | 95% | 2.4 s | 16% | 0.3 | 27% | 100% |
| 6-easy | 60 | 53% | 35% | 66% | 16.4 | 108 | 84 | 0.4 | 2.9 | 0% | 96% | 2.4 s | 11% | 0.1 | 21% | 100% |
| 6-normal | 60 | 93% | 93% | 100% | 15.0 | 89 | 76 | 0.4 | 3.2 | 0% | 97% | 2.0 s | 10% | 0.1 | 22% | 100% |
| 6-hard | 60 | 93% | 93% | 100% | 15.3 | 90 | 77 | 0.6 | 3.0 | 0% | 97% | 2.3 s | 18% | 0.3 | 24% | 100% |
| 8-easy | 60 | 43% | 38% | 88% | 15.7 | 112 | 85 | 0.7 | 3.2 | 0% | 94% | 3.3 s | 25% | 0.4 | 28% | 100% |
| 8-normal | 60 | 95% | 93% | 98% | 16.0 | 92 | 76 | 0.4 | 3.4 | 0% | 95% | 4.5 s | 38% | 0.6 | 33% | 100% |
| 8-hard | 60 | 97% | 97% | 100% | 16.4 | 98 | 77 | 0.6 | 3.5 | 0% | 95% | 5.4 s | 44% | 0.8 | 35% | 100% |
| 2-toddler | 60 | 27% | 0% | 0% | 19.8 | 198 | 101 | 2.4 | 1.9 | 3% | 86% | 4.8 s | 20% | 0.2 | 20% | 100% |
| normal+toddler | 60 | 33% | 12% | 35% | 21.7 | 184 | 116 | 2.1 | 2.3 | 4% | 92% | 3.3 s | 10% | 0.1 | 13% | 100% |

## Systems: time, places, the Devourer

Per system played (all crews except toddlers). Flying = moving between places; exploring = at a place (inside its zone); still = sitting still elsewhere; stopped = under 40 px/s, not at a place and nobody working the hatch (pinned or waiting about, at the beacon too: target under 3%). Caught = the Devourer's front reached the ship (a bite, then a jump anyway; in the boss system it keeps biting every few seconds until her hull or yours is gone).

| System | Played | Seconds, median | Flying | Exploring | Still | Stopped | Places there | Places done | Gauge filled | Filled at, median s | Route done when full, median | Full → jump, median s | Caught | Hull lost | Scrap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1: calm | 720 | 82 | 33% | 66% | 1% | 0% | 6.2 | 2.9 | 95% | 63 | 72% | 17 | 6% | 1.3 | 9.6 |
| 2: calm | 228 | 99 | 32% | 66% | 2% | 1% | 7.8 | 3.3 | 96% | 77 | 68% | 19 | 7% | 12.2 | 10.1 |
| 2: nebula | 174 | 103 | 26% | 72% | 1% | 1% | 8.0 | 3.6 | 97% | 79 | 68% | 22 | 4% | 12.0 | 11.9 |
| 2: pirate | 318 | 97 | 37% | 61% | 2% | 0% | 7.7 | 3.7 | 94% | 76 | 74% | 19 | 6% | 14.6 | 12.7 |
| 3: calm | 236 | 105 | 30% | 68% | 2% | 1% | 8.1 | 3.3 | 94% | 78 | 72% | 21 | 8% | 13.3 | 9.5 |
| 3: nebula | 167 | 105 | 25% | 73% | 2% | 1% | 8.2 | 3.5 | 96% | 81 | 66% | 23 | 4% | 12.2 | 10.8 |
| 3: pirate | 312 | 102 | 39% | 59% | 2% | 1% | 7.3 | 3.1 | 90% | 79 | 76% | 18 | 10% | 17.0 | 11.4 |
| 4: calm | 168 | 116 | 31% | 67% | 3% | 2% | 8.4 | 3.2 | 89% | 82 | 75% | 22 | 13% | 18.3 | 9.1 |
| 4: nebula | 238 | 110 | 31% | 68% | 2% | 1% | 7.8 | 3.1 | 90% | 85 | 75% | 20 | 9% | 18.9 | 10.8 |
| 4: pirate | 292 | 110 | 40% | 58% | 2% | 1% | 7.4 | 3.4 | 91% | 84 | 73% | 20 | 9% | 21.2 | 11.8 |
| 5: quiet calm | 269 | 107 | 29% | 68% | 2% | 2% | 7.9 | 2.7 | 92% | 77 | 72% | 22 | 10% | 9.5 | 8.6 |
| 5: quiet nebula | 400 | 99 | 28% | 71% | 1% | 1% | 7.2 | 2.9 | 95% | 71 | 69% | 21 | 7% | 7.7 | 9.2 |
| 6: calm | 173 | 114 | 32% | 66% | 2% | 1% | 8.1 | 3.1 | 86% | 77 | 67% | 25 | 13% | 23.1 | 10.2 |
| 6: nebula | 249 | 111 | 33% | 65% | 2% | 1% | 7.6 | 3.1 | 89% | 87 | 75% | 20 | 10% | 20.8 | 10.9 |
| 6: pirate | 246 | 111 | 40% | 57% | 3% | 1% | 7.6 | 3.3 | 84% | 81 | 72% | 22 | 8% | 26.6 | 11.8 |
| 7: calm | 171 | 114 | 33% | 64% | 2% | 2% | 8.0 | 3.2 | 91% | 84 | 69% | 25 | 7% | 25.6 | 10.2 |
| 7: nebula | 130 | 107 | 29% | 69% | 2% | 1% | 8.0 | 3.5 | 92% | 83 | 71% | 23 | 9% | 21.8 | 12.1 |
| 7: pirate | 303 | 109 | 40% | 57% | 2% | 1% | 7.1 | 3.0 | 87% | 81 | 68% | 23 | 11% | 28.5 | 11.7 |
| 8: the Moth's | 567 | 80 | 36% | 62% | 2% | 1% | 4.8 | 2.1 | 0% | – | – | – | 2% | 14.1 | 3.9 |

## The run's shape

Run length in game minutes, a won run only: time in star systems, in build breaks (bots take about 15 s; people more like 45 s) and at the forks. "With people's breaks" counts every break as 45 s.

| Crew | Won runs | Won run, median min (10%–90%) | In systems | In breaks | With people's breaks |
|---|---|---|---|---|---|
| 2-easy | 21 | 21.9 (18.6–24.5) | 19.0 | 1.6 | 26.4 |
| 2-normal | 53 | 17.7 (15.2–20.8) | 14.7 | 1.6 | 22.1 |
| 2-hard | 50 | 17.7 (15.3–20.2) | 14.5 | 1.6 | 21.8 |
| 4-easy | 23 | 19.0 (16.4–22.6) | 15.7 | 1.7 | 23.1 |
| 4-normal | 50 | 16.6 (14.4–18.7) | 13.1 | 1.9 | 20.4 |
| 4-hard | 52 | 16.3 (15.0–18.8) | 12.9 | 1.9 | 20.2 |
| 6-easy | 21 | 17.5 (16.4–19.4) | 14.1 | 1.8 | 21.5 |
| 6-normal | 56 | 15.1 (13.8–18.1) | 12.1 | 1.8 | 19.4 |
| 6-hard | 56 | 15.6 (14.0–17.3) | 12.3 | 1.7 | 19.6 |
| 8-easy | 23 | 18.3 (16.6–21.4) | 14.6 | 1.9 | 21.9 |
| 8-normal | 56 | 16.1 (14.2–18.6) | 12.8 | 1.9 | 20.1 |
| 8-hard | 58 | 16.5 (14.4–18.8) | 13.2 | 1.9 | 20.5 |
| 2-toddler | 0 | – (–––) | – | – | – |
| normal+toddler | 7 | 24.1 (21.8–26.3) | 20.1 | 1.4 | 27.4 |

By stretch (all crews except toddlers): how the ship stands on arrival, and what the stretch costs. Runs lost there = of the runs that reached it.

| Stretch | Played | Seconds, median | Hull on arrival | Max hull | Rooms and engines | Hull lost | Scrap in hand | Scrap won | Caught | Runs lost there |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 720 | 82 | 100% | 26.0 | 0.0 | 1.3 | 0.1 | 9.6 | 6% | 0% |
| 2 | 720 | 99 | 100% | 26.4 | 0.0 | 13.2 | 1.0 | 11.7 | 6% | 1% |
| 3 | 715 | 104 | 99% | 28.3 | 0.6 | 14.7 | 2.7 | 10.6 | 8% | 2% |
| 4 | 698 | 111 | 99% | 33.1 | 2.0 | 19.7 | 0.8 | 10.8 | 10% | 4% |
| 5 (quiet) | 669 | 103 | 97% | 34.1 | 2.2 | 8.4 | 4.4 | 9.0 | 9% | 0% |
| 6 | 668 | 112 | 99% | 36.6 | 3.0 | 23.5 | 2.8 | 11.1 | 10% | 10% |
| 7 | 604 | 110 | 99% | 40.8 | 3.6 | 26.2 | 3.3 | 11.4 | 9% | 6% |
| 8 (the Moth) | 567 | 80 | 93% | 41.5 | 3.7 | 14.1 | 10.5 | 3.9 | 2% | 8% |

The same condition or set-piece twice running: 0 of 5222 pairs of stretches.

## Missions ("jobs")

Every lane after stretch 1 (not the ports or the Moth's) offers one; its reward is the only free thing at the next break. Done / taken on, by crew (a stretch the run ended in counts as not done).

| Crew | Taken on | Done | rescue | hunt | salvage | mine | outrun | catch | Hearth's heat, mean | Raiders out of every gun's reach | Scrap left at the end |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 336 | 74% | 60% of 77 | 72% of 50 | 95% of 56 | 91% of 68 | 3% of 31 | 96% of 54 | 0.64 | 3% | 7.1 |
| 2-normal | 359 | 75% | 75% of 77 | 52% of 61 | 92% of 60 | 83% of 71 | 28% of 32 | 100% of 58 | 0.70 | 3% | 12.9 |
| 2-hard | 347 | 80% | 85% of 79 | 53% of 57 | 94% of 54 | 91% of 68 | 37% of 35 | 98% of 54 | 0.69 | 2% | 11.1 |
| 4-easy | 304 | 72% | 73% of 66 | 82% of 60 | 95% of 38 | 68% of 56 | 21% of 38 | 89% of 46 | 0.70 | 6% | 14.6 |
| 4-normal | 343 | 81% | 84% of 75 | 83% of 63 | 96% of 52 | 69% of 64 | 44% of 34 | 100% of 55 | 0.76 | 7% | 19.3 |
| 4-hard | 347 | 80% | 78% of 69 | 78% of 69 | 94% of 54 | 76% of 70 | 40% of 30 | 100% of 55 | 0.76 | 7% | 20.4 |
| 6-easy | 321 | 67% | 61% of 77 | 67% of 60 | 95% of 43 | 56% of 62 | 24% of 34 | 96% of 45 | 0.75 | 6% | 12.0 |
| 6-normal | 353 | 82% | 85% of 72 | 76% of 54 | 100% of 49 | 68% of 79 | 64% of 44 | 100% of 55 | 0.80 | 8% | 22.4 |
| 6-hard | 353 | 77% | 71% of 83 | 72% of 54 | 98% of 54 | 65% of 69 | 70% of 40 | 92% of 53 | 0.80 | 7% | 20.4 |
| 8-easy | 303 | 73% | 80% of 71 | 76% of 55 | 94% of 50 | 45% of 53 | 29% of 28 | 91% of 46 | 0.75 | 5% | 16.0 |
| 8-normal | 355 | 86% | 89% of 81 | 97% of 69 | 98% of 52 | 61% of 66 | 59% of 32 | 100% of 55 | 0.79 | 8% | 27.8 |
| 8-hard | 353 | 84% | 88% of 80 | 94% of 64 | 100% of 56 | 64% of 66 | 44% of 32 | 96% of 55 | 0.79 | 8% | 30.1 |
| 2-toddler | 259 | 49% | 17% of 53 | 86% of 43 | 70% of 37 | 32% of 53 | 3% of 29 | 82% of 44 | 0.55 | 3% | 4.4 |
| normal+toddler | 286 | 51% | 39% of 62 | 65% of 46 | 58% of 38 | 64% of 69 | 0% of 29 | 62% of 42 | 0.56 | 3% | 4.9 |

By kind and by reward (all crews except toddlers). "Got to" = how far along the ones that fell short were; the clock is seconds for an outrun.

| Mission | Taken on | Done | Got to, when short | Seconds, median | Hull lost |
|---|---|---|---|---|---|
| rescue | 907 | 77% | 46% | 105 | 16.3 |
| hunt | 716 | 76% | 45% | 108 | 21.1 |
| salvage | 618 | 96% | 80% | 98 | 16.6 |
| mine | 792 | 70% | 39% | 114 | 17.2 |
| outrun | 410 | 40% | – | 106 | 18.2 |
| catch | 631 | 97% | 75% | 101 | 15.4 |

| Reward | Taken on | Earned |
|---|---|---|
| room | 904 | 79% |
| gun | 497 | 76% |
| hatch | 354 | 76% |
| part | 937 | 78% |
| repair | 575 | 79% |
| scrap | 807 | 77% |

## Run variety: flavours, conditions, set-pieces

Each run deals a flavour (its biome order, common and rare places, the conditions it draws from, its set-pieces and its starting gear: sim/variety.ts); each system gets a condition and a set-piece, and its route a shape. All crews except toddlers.

| Flavour | Runs | Win | Starting gear seen |
|---|---|---|---|
| boneyard | 204 | 68% | hauler, tinker |
| frontier | 120 | 75% | cozy, gunner, hauler, scout, trader |
| raiderreach | 192 | 76% | gunner, tinker |
| squalls | 72 | 74% | gunner, scout |
| tradelanes | 60 | 67% | cozy, trader |
| wilds | 72 | 74% | cozy, scout |

| Condition (systems 1–7) | Played | Seconds, median | Caught | Hull lost | Cargo fed to the Core |
|---|---|---|---|---|---|
| clear | 403 | 107 | 10% | 12.9 | 78.8 |
| convoy | 687 | 102 | 8% | 13.7 | 109.0 |
| graveyard | 1246 | 93 | 7% | 11.4 | 121.1 |
| ionStorm | 414 | 96 | 7% | 12.0 | 66.9 |
| meteors | 569 | 112 | 9% | 20.2 | 83.0 |
| pirates | 964 | 107 | 9% | 20.3 | 80.7 |
| whales | 511 | 104 | 8% | 13.8 | 73.5 |

The trouble budget: hull hits per crew member per minute (mean over systems), Normal crews; and hull lost per system, all crews (excl. toddlers). Conditions are system 2 on; system 1 (calm, any condition) and the Moth's system have their own rows.

| Condition | 2 | 4 | 6 | 8 | Hull lost / system |
|---|---|---|---|---|---|
| system 1 | 0.1 | 0.1 | 0.1 | 0.0 | 1.3 |
| clear | 0.9 | 1.2 | 1.1 | 0.7 | 15.5 |
| convoy | 1.4 | 1.1 | 1.3 | 0.8 | 16.0 |
| graveyard | 1.3 | 1.2 | 1.3 | 0.7 | 15.6 |
| ionStorm | 1.5 | 1.1 | 1.0 | 0.5 | 15.5 |
| meteors | 1.6 | 1.3 | 1.3 | 0.9 | 20.2 |
| pirates | 1.8 | 1.4 | 1.5 | 1.0 | 20.3 |
| whales | 1.4 | 1.2 | 1.2 | 0.6 | 15.9 |
| the Moth's | 2.3 | 0.8 | 0.7 | 0.3 | 14.1 |

System 1 (calm): hull lost 1.3 per system on average; 32% of them lose any; 4% take a hit in their first minute.

| Set-piece | Played | Done (derelict emptied, leviathan's song sung, canyon/island flown) | Seconds, median | Caught |
|---|---|---|---|---|
| canyon | 1334 | 88% | 100 | 13% |
| derelict | 1326 | 49% | 97 | 3% |
| island | 1070 | 85% | 108 | 14% |
| leviathan | 1064 | 53% | 102 | 3% |
| moth | 567 | – | 80 | 2% |

Work from outside and the ship's own parts, per run: drifts of loose pieces across the route, pieces reeled in on a hatch's grapple, cargo crates aboard and fed to the Core, passengers hungry again, meteors, raider patrols, derelicts emptied.

| Crew | drift | reel | cargoAboard | fed | hungry | meteor | patrol | derelictDone |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 179.3 | 231.6 | 133.1 | 132.8 | 1.7 | 9.8 | 1.7 | 0.4 |
| 2-normal | 169.4 | 250.3 | 179.0 | 178.5 | 1.4 | 6.0 | 1.8 | 0.6 |
| 2-hard | 161.2 | 239.6 | 170.9 | 170.7 | 0.9 | 6.7 | 1.7 | 0.6 |
| 4-easy | 259.8 | 519.4 | 389.8 | 385.1 | 4.1 | 8.1 | 3.4 | 0.8 |
| 4-normal | 262.8 | 678.1 | 498.1 | 490.4 | 3.8 | 8.2 | 3.4 | 0.9 |
| 4-hard | 267.6 | 699.8 | 529.3 | 520.8 | 3.0 | 6.4 | 3.5 | 1.1 |
| 6-easy | 412.8 | 1009.0 | 737.5 | 724.9 | 2.0 | 7.2 | 4.2 | 0.8 |
| 6-normal | 421.9 | 1392.7 | 886.5 | 865.4 | 1.9 | 8.6 | 3.5 | 1.1 |
| 6-hard | 442.9 | 1374.8 | 884.5 | 865.4 | 2.0 | 9.1 | 3.6 | 1.1 |
| 8-easy | 494.0 | 1217.2 | 1030.4 | 1012.0 | 4.0 | 9.2 | 4.8 | 1.0 |
| 8-normal | 531.3 | 1815.0 | 1318.8 | 1288.3 | 4.5 | 11.7 | 5.7 | 1.0 |
| 8-hard | 558.7 | 1857.4 | 1332.4 | 1301.4 | 4.7 | 14.0 | 5.5 | 1.3 |
| 2-toddler | 154.5 | 170.4 | 81.8 | 81.7 | 1.1 | 6.5 | 1.7 | 0.1 |
| normal+toddler | 168.0 | 155.7 | 81.8 | 81.7 | 2.1 | 9.3 | 2.0 | 0.2 |

## Places finished, by kind (share of those there; all crews except toddlers)

Done / present over every system played. The row "there" is how many of each a system holds on average.

| Crew | cloud | rock | pod | trader | comet | whale | pirates | nebula | all |
|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 57% | 19% | 12% | 20% | 88% | 26% | 35% | 48% | 37% |
| 2-normal | 69% | 16% | 11% | 19% | 85% | 24% | 27% | 35% | 37% |
| 2-hard | 71% | 16% | 10% | 15% | 83% | 24% | 25% | 36% | 37% |
| 4-easy | 68% | 30% | 14% | 19% | 78% | 25% | 66% | 42% | 43% |
| 4-normal | 75% | 33% | 14% | 19% | 74% | 22% | 66% | 34% | 44% |
| 4-hard | 77% | 35% | 13% | 18% | 70% | 25% | 74% | 40% | 46% |
| 6-easy | 71% | 26% | 10% | 18% | 66% | 24% | 62% | 40% | 40% |
| 6-normal | 77% | 35% | 15% | 27% | 53% | 23% | 72% | 30% | 44% |
| 6-hard | 77% | 33% | 14% | 22% | 54% | 20% | 63% | 33% | 42% |
| 8-easy | 72% | 35% | 15% | 26% | 53% | 26% | 66% | 34% | 43% |
| 8-normal | 78% | 39% | 17% | 24% | 54% | 22% | 86% | 42% | 47% |
| 8-hard | 79% | 42% | 16% | 31% | 52% | 23% | 86% | 36% | 48% |
| there | 1.7 | 1.1 | 1.3 | 0.5 | 0.6 | 1.0 | 0.7 | 0.4 | 7.2 |

## Where runs are lost

| Crew | Losses | Stretch 1 | Stretch 2 | Stretch 3 | Stretch 4 | Stretch 5 | Stretch 6 | Stretch 7 | The Moth: hull | The Moth: Devourer | Other |
|---|---|---|---|---|---|---|---|---|---|---|---|
| all | 314 | 0% | 4% | 8% | 18% | 1% | 28% | 17% | 23% | 2% | 0% |
| 2-easy | 39 | 0% | 0% | 5% | 8% | 0% | 18% | 13% | 49% | 8% | 0% |
| 2-normal | 7 | 0% | 0% | 0% | 0% | 0% | 14% | 43% | 43% | 0% | 0% |
| 2-hard | 10 | 0% | 0% | 10% | 10% | 0% | 60% | 20% | 0% | 0% | 0% |
| 4-easy | 37 | 0% | 3% | 14% | 19% | 0% | 27% | 19% | 19% | 0% | 0% |
| 4-normal | 10 | 0% | 10% | 10% | 20% | 0% | 20% | 30% | 10% | 0% | 0% |
| 4-hard | 8 | 0% | 0% | 25% | 13% | 0% | 25% | 38% | 0% | 0% | 0% |
| 6-easy | 39 | 0% | 3% | 5% | 10% | 0% | 36% | 18% | 28% | 0% | 0% |
| 6-normal | 4 | 0% | 0% | 0% | 50% | 0% | 25% | 25% | 0% | 0% | 0% |
| 6-hard | 4 | 0% | 0% | 25% | 0% | 0% | 75% | 0% | 0% | 0% | 0% |
| 8-easy | 37 | 0% | 5% | 5% | 19% | 3% | 43% | 16% | 5% | 3% | 0% |
| 8-normal | 4 | 0% | 0% | 0% | 25% | 0% | 50% | 0% | 25% | 0% | 0% |
| 8-hard | 2 | 0% | 0% | 50% | 50% | 0% | 0% | 0% | 0% | 0% | 0% |
| 2-toddler | 60 | 0% | 5% | 12% | 25% | 2% | 18% | 12% | 27% | 0% | 0% |
| normal+toddler | 53 | 0% | 8% | 4% | 21% | 0% | 25% | 19% | 23% | 2% | 0% |

The Moth's fight (her arrival to the end), seconds: 2-easy 102 (74–141); 2-normal 72 (61–89); 2-hard 75 (66–93); 4-easy 79 (65–108); 4-normal 68 (62–72); 4-hard 69 (61–74); 6-easy 72 (66–84); 6-normal 64 (60–69); 6-hard 65 (59–72); 8-easy 73 (64–100); 8-normal 64 (60–77); 8-hard 65 (60–80).

Boss: reached in 603 runs, beaten in 526; on a loss she had 24% HP left on average.

## Build breaks and the ship at the end

Build break length (bots ready up quickly), things placed and boxes bought per run, and how many of each thing the ship had at the end.

| Crew | Break, median s | Placed / run | Bought / run | gun | hatch | crank | ammo | snacks | patches | socket | lamp | bunk | part |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 11.4 | 19.3 | 16.0 | 2.0 | 2.2 | 1.0 | 1.9 | 0.9 | 0.9 | 2.0 | 0.9 | 1.7 | 4.2 |
| 2-normal | 11.3 | 21.2 | 17.6 | 2.3 | 2.3 | 1.0 | 2.0 | 0.9 | 1.0 | 2.2 | 0.9 | 1.7 | 4.8 |
| 2-hard | 11.5 | 20.8 | 17.1 | 2.3 | 2.2 | 1.0 | 2.0 | 0.9 | 0.9 | 2.0 | 0.9 | 1.7 | 4.8 |
| 4-easy | 13.2 | 22.6 | 16.8 | 2.5 | 2.5 | 1.0 | 2.3 | 1.0 | 0.9 | 2.2 | 1.0 | 1.7 | 5.6 |
| 4-normal | 13.2 | 25.3 | 19.4 | 2.7 | 2.8 | 1.0 | 2.5 | 1.0 | 0.9 | 2.8 | 1.0 | 1.9 | 6.2 |
| 4-hard | 13.4 | 25.9 | 20.3 | 2.6 | 2.8 | 1.0 | 2.5 | 1.0 | 0.9 | 3.1 | 1.0 | 2.0 | 6.3 |
| 6-easy | 13.0 | 25.4 | 17.4 | 3.0 | 4.5 | 1.0 | 2.9 | 1.0 | 0.9 | 2.5 | 0.9 | 1.7 | 5.3 |
| 6-normal | 13.3 | 29.3 | 20.7 | 3.4 | 4.9 | 1.0 | 3.3 | 1.0 | 1.0 | 3.3 | 1.0 | 2.0 | 6.2 |
| 6-hard | 13.2 | 28.8 | 20.1 | 3.2 | 4.8 | 1.0 | 3.1 | 1.0 | 1.0 | 3.1 | 1.0 | 1.9 | 6.3 |
| 8-easy | 14.0 | 28.7 | 18.2 | 4.5 | 4.5 | 1.0 | 4.3 | 1.0 | 1.0 | 2.4 | 1.0 | 1.8 | 5.5 |
| 8-normal | 14.0 | 33.0 | 22.6 | 4.8 | 4.8 | 1.0 | 4.8 | 1.0 | 1.0 | 3.5 | 1.0 | 2.0 | 6.5 |
| 8-hard | 14.0 | 32.7 | 22.2 | 4.5 | 4.8 | 1.0 | 4.5 | 1.0 | 1.0 | 3.5 | 1.1 | 2.0 | 6.6 |
| 2-toddler | 9.1 | 13.1 | 9.3 | 1.6 | 1.8 | 1.0 | 1.5 | 0.8 | 0.6 | 0.8 | 0.6 | 1.2 | 2.8 |
| normal+toddler | 9.5 | 14.4 | 10.7 | 1.6 | 1.9 | 1.0 | 1.5 | 0.8 | 0.7 | 1.1 | 0.5 | 1.2 | 3.2 |

## Exciting moments per run

| Crew | bigSurge | placeDone | bigHaul | pirateDown | whaleSong | jump | clutch | frontNear | frontWarn | bite | catches | passengers | kills |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 10.7 | 19.1 | 8.2 | 5.0 | 2.0 | 6.4 | 4.8 | 4.2 | 1.4 | 1.1 | 307.1 | 2.0 | 5.2 |
| 2-normal | 17.1 | 20.6 | 11.3 | 4.4 | 2.0 | 6.9 | 6.9 | 2.6 | 0.6 | 0.5 | 415.2 | 1.7 | 4.6 |
| 2-hard | 16.1 | 19.8 | 11.2 | 3.8 | 1.9 | 6.7 | 6.8 | 2.8 | 0.8 | 0.5 | 400.1 | 1.5 | 4.1 |
| 4-easy | 0.7 | 20.6 | 9.8 | 9.9 | 1.6 | 5.6 | 5.7 | 2.6 | 0.7 | 0.5 | 803.1 | 3.3 | 14.4 |
| 4-normal | 1.7 | 23.8 | 12.9 | 10.8 | 1.8 | 6.6 | 8.7 | 2.1 | 0.8 | 0.6 | 1055.1 | 3.7 | 15.1 |
| 4-hard | 1.6 | 25.2 | 12.9 | 11.6 | 1.9 | 6.7 | 7.8 | 2.1 | 0.8 | 0.5 | 1090.2 | 3.4 | 16.0 |
| 6-easy | 0.4 | 20.0 | 10.9 | 14.1 | 1.6 | 5.9 | 5.2 | 2.0 | 0.7 | 0.4 | 1494.0 | 2.8 | 23.7 |
| 6-normal | 0.7 | 24.9 | 13.3 | 15.6 | 2.0 | 6.8 | 8.2 | 1.9 | 0.9 | 0.4 | 1846.9 | 4.0 | 27.9 |
| 6-hard | 0.7 | 23.4 | 13.2 | 15.1 | 1.7 | 6.8 | 8.3 | 2.3 | 1.5 | 0.6 | 1830.2 | 4.0 | 27.9 |
| 8-easy | 0.3 | 20.7 | 10.9 | 15.5 | 1.7 | 5.5 | 6.5 | 2.4 | 1.3 | 0.7 | 2039.4 | 5.4 | 41.8 |
| 8-normal | 0.3 | 26.8 | 14.2 | 20.0 | 1.8 | 6.9 | 9.9 | 2.0 | 1.2 | 0.4 | 2660.0 | 6.6 | 55.8 |
| 8-hard | 0.5 | 27.2 | 14.1 | 20.0 | 1.8 | 6.8 | 10.3 | 2.5 | 1.1 | 0.6 | 2679.6 | 6.6 | 57.9 |
| 2-toddler | 5.3 | 10.7 | 2.7 | 5.4 | 1.3 | 5.1 | 0.7 | 3.9 | 2.9 | 2.4 | 170.8 | 0.3 | 5.4 |
| normal+toddler | 7.0 | 14.3 | 4.8 | 4.6 | 1.6 | 5.5 | 2.6 | 4.6 | 2.5 | 2.1 | 186.8 | 1.0 | 4.6 |

## Busy time per crew member (system time)

Share of system time spent busy (working a job, carrying, at the helm, at a station that needs someone, or walking to a job), and the longest idle stretch (median over crew-runs).

| Crew | Busy by slot | Longest idle by slot (median s) |
|---|---|---|
| 2-easy | 96% · 96% | 1.8 · 1.7 |
| 2-normal | 97% · 97% | 1.6 · 1.6 |
| 2-hard | 97% · 96% | 1.4 · 1.5 |
| 4-easy | 95% · 94% · 95% · 95% | 3.1 · 3.9 · 3.5 · 3.0 |
| 4-normal | 97% · 96% · 95% · 95% | 1.9 · 2.6 · 2.2 · 2.9 |
| 4-hard | 96% · 95% · 95% · 95% | 2.3 · 3.3 · 2.4 · 3.0 |
| 6-easy | 96% · 96% · 96% · 96% · 96% · 96% | 2.3 · 2.1 · 2.5 · 2.6 · 2.3 · 2.4 |
| 6-normal | 97% · 97% · 97% · 97% · 97% · 97% | 2.2 · 1.6 · 1.8 · 2.0 · 1.8 · 2.3 |
| 6-hard | 97% · 97% · 97% · 97% · 96% · 96% | 2.3 · 2.8 · 1.8 · 1.7 · 2.6 · 2.9 |
| 8-easy | 94% · 94% · 94% · 94% · 94% · 95% · 94% · 95% | 4.0 · 3.4 · 3.8 · 3.7 · 3.7 · 3.3 · 3.2 · 3.0 |
| 8-normal | 95% · 95% · 95% · 95% · 95% · 95% · 95% · 94% | 4.1 · 4.2 · 4.9 · 6.2 · 4.3 · 4.7 · 4.4 · 4.4 |
| 8-hard | 95% · 95% · 95% · 94% · 95% · 95% · 94% · 94% | 4.5 · 4.4 · 5.6 · 7.6 · 4.7 · 5.7 · 5.5 · 6.4 |
| 2-toddler | 86% · 86% | 4.8 · 4.7 |
| normal+toddler | 98% · 86% | 1.3 · 4.7 |

## Power made, by kind (share of all base power)

| Crew | hit | dodge | repair | delivery | tune | catch | clutch | surges with 3+ kinds |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 5% | 1% | 3% | 26% | 11% | 50% | 3% | 37% |
| 2-normal | 4% | 2% | 3% | 27% | 8% | 53% | 4% | 35% |
| 2-hard | 4% | 2% | 3% | 27% | 8% | 54% | 4% | 35% |
| 4-easy | 6% | 1% | 3% | 33% | 4% | 52% | 2% | 37% |
| 4-normal | 6% | 1% | 2% | 32% | 3% | 54% | 2% | 35% |
| 4-hard | 6% | 1% | 2% | 33% | 3% | 53% | 2% | 34% |
| 6-easy | 5% | 0% | 3% | 34% | 2% | 55% | 1% | 33% |
| 6-normal | 5% | 0% | 2% | 33% | 2% | 55% | 1% | 33% |
| 6-hard | 5% | 0% | 2% | 34% | 2% | 55% | 1% | 32% |
| 8-easy | 6% | 0% | 2% | 36% | 2% | 54% | 1% | 33% |
| 8-normal | 7% | 0% | 2% | 35% | 2% | 54% | 1% | 34% |
| 8-hard | 7% | 0% | 1% | 35% | 2% | 54% | 1% | 34% |
| 2-toddler | 8% | 0% | 4% | 29% | 13% | 46% | 1% | 34% |
| normal+toddler | 6% | 2% | 4% | 25% | 16% | 45% | 3% | 33% |

## Hull lost per run, by cause

| Crew | shot | rock | gnaw | moth | fire | breach | bite | total |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 20.1 | 66.0 | 2.2 | 15.1 | 2.2 | 6.7 | 6.9 | 119.2 |
| 2-normal | 19.8 | 67.0 | 5.6 | 6.4 | 1.9 | 4.0 | 2.7 | 107.4 |
| 2-hard | 20.7 | 61.2 | 5.0 | 4.6 | 2.0 | 4.0 | 3.2 | 100.7 |
| 4-easy | 15.9 | 74.5 | 8.9 | 7.9 | 1.8 | 6.9 | 3.6 | 119.5 |
| 4-normal | 16.8 | 77.3 | 7.5 | 4.7 | 1.6 | 4.8 | 3.1 | 115.8 |
| 4-hard | 17.3 | 77.5 | 6.8 | 3.8 | 1.6 | 4.5 | 3.1 | 114.5 |
| 6-easy | 13.5 | 71.4 | 20.0 | 7.6 | 2.6 | 12.5 | 2.4 | 130.1 |
| 6-normal | 13.1 | 71.4 | 14.3 | 5.3 | 1.9 | 7.2 | 2.1 | 115.4 |
| 6-hard | 13.6 | 64.8 | 12.8 | 5.0 | 1.7 | 6.7 | 3.5 | 108.1 |
| 8-easy | 16.2 | 56.8 | 19.7 | 4.9 | 2.2 | 11.4 | 4.7 | 116.0 |
| 8-normal | 15.6 | 53.1 | 12.1 | 5.5 | 1.6 | 5.5 | 2.1 | 95.5 |
| 8-hard | 16.5 | 48.4 | 10.0 | 4.8 | 1.4 | 4.8 | 3.4 | 89.4 |
| 2-toddler | 17.2 | 46.2 | 0.0 | 6.6 | 2.8 | 3.9 | 17.2 | 93.9 |
| normal+toddler | 20.7 | 51.2 | 1.7 | 6.2 | 2.7 | 5.3 | 14.3 | 102.2 |

## Parts: pick rate

Pick rate = taken (free pick or bought) / times offered. Bots value parts by a table, so this says more about the bots than the parts.

| Part | Rarity | Offered | On the line at the end | Win owning | Win not owning |
|---|---|---|---|---|---|
| Spark Plug | common | 993 | 356 | 74% | 55% |
| Lucky Rivet | common | 1005 | 454 | 72% | 51% |
| Fire Bucket | common | 1018 | 268 | 69% | 59% |
| Gun Oil | common | 1019 | 406 | 71% | 54% |
| Cupholder | common | 1027 | 297 | 75% | 56% |
| Swerve Bell | common | 1015 | 256 | 70% | 59% |
| Busy Bee | common | 987 | 341 | 68% | 59% |
| Pen Pal Antenna | common | 1011 | 200 | 67% | 61% |
| Scrap Magnet | common | 1034 | 174 | 67% | 61% |
| Autopilot | common | 990 | 173 | 57% | 64% |
| Patch Drone | common | 1064 | 263 | 73% | 58% |
| Echo Chamber | rare | 364 | 92 | 71% | 62% |
| Tuning Fork | rare | 376 | 102 | 74% | 61% |
| Hat Trick | rare | 391 | 146 | 69% | 61% |
| Hot Streak | rare | 365 | 69 | 75% | 61% |
| Hoarder's Pride | rare | 399 | 74 | 78% | 61% |
| Fire Drill | rare | 387 | 51 | 57% | 63% |
| Close Shave | rare | 409 | 43 | 58% | 63% |

## Against this pass's targets

| Measure | Target | Now | |
|---|---|---|---|
| Busy per crew member, Normal | ≥ 90% at every crew size | 2: 97%; 4: 96%; 6: 97%; 8: 95% | ✅ |
| Longest idle stretch, Normal (median over crew-runs) | ≤ 6 s at every crew size | 2: 1.6 s; 4: 2.3 s; 6: 2.0 s; 8: 4.5 s | ✅ |
| Problems at once ≤ crew size | 95% of the time | 100% | ✅ |
| Normal win | 55–75% at 2, 4, 6, 8 | 2: 88%; 4: 83%; 6: 93%; 8: 93% | ❌ |
| Easy win | 25% or more at 2, 4, 6, 8 | 2: 35%; 4: 38%; 6: 35%; 8: 38% | ✅ |
| Missions done, Normal | 50–80% of stretches, every kind doable | 2: 75%; 4: 81%; 6: 82%; 8: 86% | ❌ |
| Raiders out of every gun's reach | under 10% of their chase | 2: 3%; 4: 7%; 6: 8%; 8: 8% | ✅ |
| The Hearth's heat, Normal | 0.6–0.9 | 2: 0.70; 4: 0.76; 6: 0.80; 8: 0.79 | ✅ |
| The Moth's fight | 60–90 s | 2: 72 s; 4: 68 s; 6: 64 s; 8: 64 s | ✅ |
| Scrap left unspent, Normal | mostly used | 2: 12.9; 4: 19.3; 6: 22.4; 8: 27.8 | |
| A won run (with bots' build breaks) | 14–20 min | median 16.7 min | ✅ |
| Ship stopped | under 3% of system time | 2-easy: 2%; 2: 2%; 4: 1%; 6: 0%; 8: 0% | ✅ |
| Losses spread | no stretch over 60% of them | worst, all crews: 32%; 2: 43%; 4: 30%; 6: 50%; 8: 50% | ✅ |
| 2 Normal reach the Moth | – | 93% | |
| Hard doesn't lose to Normal | Hard win ≥ Normal − 5 pts at 2, 4, 6, 8 | 2: 83% vs 88%; 4: 87% vs 83%; 6: 93% vs 93%; 8: 97% vs 93% | ✅ |
| The Devourer catches you (systems 1–7) | now and then, not every time | 8% of systems | ✅ |
| System length | about 2 min | median 102 s | ✅ |
| Hot things + problems ≤ crew size | most of the time | 21% | |
| Busy, all crews (excl. toddlers) | – | 96%; 22% of crew-runs have an idle stretch over 6 s | |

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
- **Modules make a real ship (§5).** Engines bolt on only at the stern, on the spine (and stack);
  rooms bolt on in mirrored pairs at the same rows on both sides, amidships, against the body's
  own wall (never a wing, fin, sponson or pod). Winged and barge ships therefore often have no
  side pairs (only engines): that is the price of keeping wings and sponsons. Round hulls are a
  real egg (7+ wide).
- **Gauge tension (§7).** The gauge holds at most 1.5x its target; full for 14 s and the goal is
  the beacon. It fills about 75% of the way along the route, and the jump follows about 15 s
  later. Targets are x1.9 (systems run about 1.4-1.7 min). The Moth's Lance does at most the
  room built up (8% of her HP to start, then 1/73 of it a second), and power banked before she
  arrives hits her for 12% at most: that is what sets how long her fight lasts.
- **Hot things + problems <= crew** is often over: "hot" counts every station that has work right
  now, and there is nearly always work now. Problems alone stay within crew size.
