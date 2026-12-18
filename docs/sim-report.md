# Simulation report (rules v2)

Generated 2026-12-18 by `npm run sim` (mockups/src/game/headless.ts): 2800 whole Sector 1 runs, 200 per crew config, seeds 1..200, in 1099 s.
Rules v2 (docs/redesign.md): each star system is a journey up a winding route to a jump beacon, with places beside it, hazards across it and the Devourer coming up behind; a small, generated ship you build up (and bolt modules onto) in build breaks. Sector 1 = system 1 (calm), system 2 (a choice), the port, then the Moth's system.
Every crew member is a bot standing in for a player. Skill profiles are in src/game/bots.ts, every rule number in src/game/sim/tuning.ts. Run length is game time, build breaks and the fork included (bots build quickly; people will take longer).

## Headline by crew

| Crew | Runs | Reach boss | Win | Win if reached | Run, median min | System, median s | Boss system, median s | Devourer caught you / run | Places done / system | Busy | Longest idle, median | Crew-runs with an idle > 6 s | Idle > 6 s / crew member / run | Hot ≤ crew | Problems ≤ crew |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 200 | 100% | 20% | 20% | 6.4 | 102 | 84 | 0.4 | 2.3 | 93% | 3.0 s | 20% | 0.3 | 21% | 100% |
| 2-normal | 200 | 100% | 58% | 58% | 5.7 | 87 | 83 | 0.4 | 2.4 | 93% | 3.4 s | 27% | 0.6 | 21% | 100% |
| 2-hard | 200 | 100% | 72% | 72% | 5.8 | 83 | 85 | 0.3 | 2.5 | 93% | 3.5 s | 31% | 0.5 | 19% | 100% |
| 4-easy | 200 | 95% | 32% | 34% | 6.4 | 109 | 82 | 0.4 | 2.9 | 86% | 7.2 s | 63% | 1.3 | 49% | 100% |
| 4-normal | 200 | 99% | 67% | 68% | 6.0 | 96 | 79 | 0.4 | 2.9 | 85% | 8.0 s | 63% | 1.3 | 49% | 100% |
| 4-hard | 200 | 99% | 78% | 79% | 6.0 | 97 | 88 | 0.4 | 3.0 | 85% | 7.8 s | 63% | 1.1 | 49% | 100% |
| 6-easy | 200 | 87% | 28% | 32% | 5.5 | 99 | 79 | 0.3 | 2.5 | 88% | 6.2 s | 52% | 0.9 | 47% | 100% |
| 6-normal | 200 | 97% | 70% | 72% | 5.5 | 89 | 74 | 0.3 | 2.7 | 85% | 8.5 s | 64% | 1.2 | 48% | 100% |
| 6-hard | 200 | 97% | 77% | 79% | 5.5 | 90 | 77 | 0.3 | 2.7 | 84% | 8.7 s | 66% | 1.2 | 49% | 100% |
| 8-easy | 200 | 77% | 24% | 31% | 5.3 | 96 | 69 | 0.3 | 2.7 | 83% | 9.7 s | 79% | 1.8 | 48% | 100% |
| 8-normal | 200 | 93% | 64% | 69% | 5.5 | 94 | 80 | 0.2 | 3.0 | 80% | 12.1 s | 77% | 2.4 | 49% | 100% |
| 8-hard | 200 | 91% | 63% | 69% | 5.7 | 97 | 86 | 0.3 | 2.9 | 80% | 11.8 s | 75% | 2.3 | 49% | 100% |
| 2-toddler | 200 | 90% | 1% | 1% | 6.9 | 145 | 48 | 1.0 | 1.7 | 83% | 4.6 s | 24% | 0.3 | 39% | 100% |
| normal+toddler | 200 | 93% | 5% | 5% | 7.0 | 129 | 88 | 0.8 | 2.1 | 90% | 3.5 s | 17% | 0.2 | 27% | 100% |

## Systems: time, places, the Devourer

Per system played (all crews except toddlers). Flying = moving between places; exploring = at a place (inside its zone); still = sitting still elsewhere. Caught = the Devourer's front reached the ship (a bite, then a jump anyway; in the boss system it keeps biting every few seconds until her hull or yours is gone).

| System | Played | Seconds, median | Flying | Exploring | Still | Places there | Places done | Gauge filled | Filled at, median s | Route done when full, median | Full → jump, median s | Caught | Hull lost | Scrap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1: calm | 2400 | 90 | 39% | 48% | 13% | 6.7 | 3.0 | 87% | 73 | 75% | 16 | 14% | 1.7 | 7.9 |
| 2: calm | 811 | 100 | 40% | 46% | 14% | 7.3 | 3.1 | 83% | 82 | 76% | 15 | 16% | 11.8 | 8.0 |
| 2: nebula | 680 | 101 | 34% | 54% | 12% | 7.4 | 3.1 | 83% | 82 | 76% | 16 | 16% | 11.0 | 8.2 |
| 2: pirate | 909 | 102 | 42% | 41% | 17% | 6.9 | 3.0 | 78% | 83 | 78% | 15 | 18% | 14.3 | 7.8 |
| 3: the Moth's | 2266 | 81 | 46% | 45% | 9% | 4.8 | 2.1 | 0% | – | – | – | 2% | 17.5 | 1.9 |

## Run variety: flavours, conditions, set-pieces

Each run deals a flavour (its biome order, common and rare places, the conditions it draws from, its set-pieces and its starting gear: sim/variety.ts); each system gets a condition and a set-piece, and its route a shape. All crews except toddlers.

| Flavour | Runs | Win | Starting gear seen |
|---|---|---|---|
| boneyard | 468 | 61% | hauler, tinker |
| frontier | 276 | 54% | cozy, gunner, hauler, scout, tinker, trader |
| raiderreach | 456 | 59% | gunner, tinker |
| squalls | 396 | 50% | gunner, scout |
| tradelanes | 420 | 53% | cozy, trader |
| wilds | 384 | 46% | cozy, scout |

| Condition (systems 1–2) | Played | Seconds, median | Caught | Hull lost | Cargo fed to the Core |
|---|---|---|---|---|---|
| clear | 466 | 100 | 13% | 6.7 | 49.9 |
| convoy | 644 | 96 | 12% | 4.8 | 72.4 |
| graveyard | 881 | 81 | 14% | 2.5 | 87.8 |
| ionStorm | 615 | 86 | 15% | 5.4 | 42.3 |
| meteors | 652 | 102 | 13% | 13.4 | 53.5 |
| pirates | 693 | 104 | 23% | 14.1 | 45.7 |
| whales | 849 | 102 | 16% | 4.5 | 49.9 |

The trouble budget: hull hits per crew member per minute (mean over systems), Normal crews; and hull lost per system, all crews (excl. toddlers). Conditions are system 2 on; system 1 (calm, any condition) and the Moth's system have their own rows.

| Condition | 2 | 4 | 6 | 8 | Hull lost / system |
|---|---|---|---|---|---|
| system 1 | 0.1 | 0.1 | 0.1 | 0.0 | 1.7 |
| clear | 1.2 | 1.1 | 1.1 | 0.9 | 11.4 |
| convoy | 1.4 | 1.0 | 0.9 | 0.9 | 11.5 |
| graveyard | 1.6 | 1.1 | 1.3 | 0.8 | 9.8 |
| ionStorm | 1.3 | 1.2 | 1.4 | 0.8 | 11.1 |
| meteors | 1.6 | 1.0 | 1.2 | 1.0 | 13.4 |
| pirates | 1.5 | 1.2 | 1.3 | 1.0 | 14.1 |
| whales | 1.1 | 0.7 | 1.0 | 0.7 | 10.4 |
| the Moth's | 1.6 | 0.7 | 0.5 | 0.3 | 17.5 |

System 1 (calm): hull lost 1.7 per system on average; 35% of them lose any; 5% take a hit in their first minute.

| Set-piece | Played | Done (derelict emptied, leviathan's song sung, canyon/island flown) | Seconds, median | Caught |
|---|---|---|---|---|
| canyon | 1332 | 79% | 84 | 25% |
| derelict | 1331 | 66% | 95 | 9% |
| island | 1186 | 84% | 97 | 16% |
| leviathan | 951 | 13% | 106 | 8% |
| moth | 2266 | – | 81 | 2% |

Work from outside and the ship's own parts, per run: drifts of loose pieces across the route, pieces reeled in on a hatch's grapple, cargo crates aboard and fed to the Core, passengers hungry again, meteors, raider patrols, derelicts emptied.

| Crew | drift | reel | cargoAboard | fed | hungry | meteor | patrol | derelictDone |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 35.7 | 64.5 | 33.6 | 33.6 | 0.1 | 1.7 | 0.2 | 0.2 |
| 2-normal | 32.0 | 66.1 | 40.1 | 40.0 | 0.1 | 1.4 | 0.2 | 0.3 |
| 2-hard | 31.7 | 65.8 | 39.7 | 39.5 | 0.1 | 1.3 | 0.2 | 0.3 |
| 4-easy | 69.0 | 174.8 | 111.5 | 110.0 | 1.1 | 2.9 | 0.3 | 0.3 |
| 4-normal | 65.9 | 190.6 | 126.6 | 124.3 | 1.0 | 2.4 | 0.3 | 0.5 |
| 4-hard | 66.3 | 191.3 | 127.4 | 125.4 | 0.8 | 2.7 | 0.3 | 0.5 |
| 6-easy | 103.3 | 348.3 | 187.7 | 184.0 | 0.5 | 2.2 | 0.3 | 0.3 |
| 6-normal | 100.0 | 367.3 | 202.6 | 197.7 | 0.8 | 2.9 | 0.3 | 0.4 |
| 6-hard | 100.7 | 380.1 | 203.0 | 198.5 | 0.7 | 2.4 | 0.3 | 0.4 |
| 8-easy | 119.6 | 397.8 | 255.1 | 248.8 | 0.8 | 3.6 | 0.3 | 0.3 |
| 8-normal | 124.6 | 479.9 | 290.5 | 283.0 | 0.9 | 3.8 | 0.3 | 0.5 |
| 8-hard | 126.7 | 477.6 | 286.6 | 279.7 | 1.2 | 3.3 | 0.3 | 0.4 |
| 2-toddler | 35.9 | 54.0 | 23.7 | 23.6 | 0.0 | 2.0 | 0.2 | 0.0 |
| normal+toddler | 39.5 | 52.6 | 25.1 | 25.0 | 0.1 | 2.6 | 0.2 | 0.1 |

## Places finished, by kind (share of those there; all crews except toddlers)

Done / present over every system played. The row "there" is how many of each a system holds on average.

| Crew | cloud | rock | pod | trader | comet | whale | pirates | nebula | all |
|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 74% | 7% | 11% | 18% | 86% | 12% | 28% | 50% | 37% |
| 2-normal | 80% | 8% | 15% | 22% | 84% | 12% | 19% | 48% | 39% |
| 2-hard | 81% | 10% | 15% | 19% | 85% | 14% | 22% | 45% | 40% |
| 4-easy | 82% | 21% | 21% | 42% | 86% | 11% | 59% | 48% | 46% |
| 4-normal | 86% | 24% | 26% | 36% | 82% | 12% | 62% | 48% | 47% |
| 4-hard | 86% | 24% | 27% | 32% | 84% | 13% | 58% | 54% | 48% |
| 6-easy | 83% | 9% | 20% | 35% | 74% | 9% | 33% | 48% | 40% |
| 6-normal | 85% | 16% | 24% | 30% | 69% | 14% | 39% | 43% | 43% |
| 6-hard | 84% | 19% | 23% | 38% | 71% | 12% | 32% | 49% | 43% |
| 8-easy | 85% | 23% | 18% | 39% | 67% | 10% | 44% | 49% | 43% |
| 8-normal | 88% | 28% | 28% | 40% | 70% | 11% | 59% | 50% | 47% |
| 8-hard | 88% | 27% | 27% | 41% | 69% | 13% | 54% | 48% | 47% |
| there | 1.5 | 0.7 | 1.0 | 0.4 | 0.7 | 1.3 | 0.4 | 0.3 | 6.2 |

## Where runs are lost

| Crew | Losses | System 1 | System 2 | Boss system: hull | Boss system: Devourer | Other |
|---|---|---|---|---|---|---|
| all | 1488 | 0% | 11% | 86% | 3% | 0% |
| 2-easy | 161 | 0% | 0% | 99% | 1% | 0% |
| 2-normal | 84 | 0% | 0% | 96% | 4% | 0% |
| 2-hard | 57 | 0% | 0% | 88% | 12% | 0% |
| 4-easy | 136 | 0% | 7% | 90% | 3% | 0% |
| 4-normal | 66 | 0% | 5% | 94% | 2% | 0% |
| 4-hard | 44 | 0% | 5% | 89% | 7% | 0% |
| 6-easy | 145 | 0% | 19% | 79% | 2% | 0% |
| 6-normal | 61 | 0% | 11% | 89% | 0% | 0% |
| 6-hard | 47 | 0% | 13% | 81% | 6% | 0% |
| 8-easy | 152 | 0% | 30% | 68% | 1% | 0% |
| 8-normal | 73 | 0% | 21% | 78% | 1% | 0% |
| 8-hard | 74 | 0% | 24% | 66% | 9% | 0% |
| 2-toddler | 198 | 0% | 10% | 90% | 0% | 0% |
| normal+toddler | 190 | 0% | 7% | 89% | 3% | 0% |

The Moth's fight (her arrival to the end), seconds: 2-easy 72 (35–104); 2-normal 71 (48–109); 2-hard 73 (52–115); 4-easy 70 (39–108); 4-normal 67 (47–107); 4-hard 76 (50–109); 6-easy 67 (40–91); 6-normal 62 (46–100); 6-hard 65 (46–102); 8-easy 57 (33–92); 8-normal 68 (44–110); 8-hard 74 (47–113).

Boss: reached in 2632 runs, beaten in 1312; on a loss she had 45% HP left on average.

## Build breaks and the ship at the end

Build break length (bots ready up quickly), things placed and boxes bought per run, and how many of each thing the ship had at the end.

| Crew | Break, median s | Placed / run | Bought / run | gun | hatch | crank | ammo | snacks | patches | socket | lamp | bunk | part |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 14.0 | 13.6 | 5.4 | 1.2 | 1.4 | 1.0 | 1.3 | 0.6 | 0.5 | 0.8 | 0.5 | 0.6 | 3.6 |
| 2-normal | 14.0 | 12.8 | 4.6 | 1.3 | 1.4 | 1.0 | 1.3 | 0.6 | 0.5 | 0.9 | 0.2 | 0.4 | 3.2 |
| 2-hard | 14.0 | 12.7 | 4.5 | 1.3 | 1.4 | 1.0 | 1.3 | 0.6 | 0.5 | 0.8 | 0.2 | 0.4 | 3.1 |
| 4-easy | 14.0 | 16.7 | 6.0 | 2.0 | 2.2 | 1.0 | 1.6 | 1.0 | 0.6 | 0.9 | 0.6 | 0.6 | 4.1 |
| 4-normal | 14.0 | 16.1 | 5.4 | 2.0 | 2.2 | 1.0 | 1.7 | 1.0 | 0.5 | 0.9 | 0.3 | 0.6 | 3.6 |
| 4-hard | 13.1 | 16.1 | 5.4 | 2.0 | 2.2 | 1.0 | 1.7 | 1.0 | 0.6 | 0.8 | 0.4 | 0.6 | 3.6 |
| 6-easy | 10.3 | 19.4 | 4.9 | 2.0 | 4.1 | 1.0 | 2.2 | 1.0 | 0.6 | 1.1 | 0.6 | 0.7 | 4.6 |
| 6-normal | 10.9 | 19.6 | 4.8 | 2.0 | 4.1 | 1.0 | 2.2 | 1.0 | 0.6 | 1.0 | 0.7 | 0.7 | 4.8 |
| 6-hard | 10.2 | 19.7 | 5.0 | 2.0 | 4.1 | 1.0 | 2.2 | 1.0 | 0.7 | 1.1 | 0.7 | 0.7 | 4.8 |
| 8-easy | 11.0 | 21.5 | 5.1 | 4.0 | 4.1 | 1.0 | 2.9 | 1.0 | 0.6 | 1.0 | 0.6 | 0.6 | 4.2 |
| 8-normal | 10.7 | 22.2 | 5.5 | 4.0 | 4.1 | 1.0 | 3.1 | 1.0 | 0.6 | 1.0 | 0.7 | 0.7 | 4.7 |
| 8-hard | 11.0 | 22.0 | 5.4 | 4.0 | 4.1 | 1.0 | 3.0 | 1.0 | 0.6 | 0.9 | 0.6 | 0.6 | 4.7 |
| 2-toddler | 14.0 | 13.0 | 5.1 | 1.3 | 1.4 | 1.0 | 1.3 | 0.7 | 0.5 | 0.7 | 0.5 | 0.6 | 3.3 |
| normal+toddler | 14.0 | 13.2 | 5.1 | 1.2 | 1.4 | 1.0 | 1.3 | 0.6 | 0.5 | 0.8 | 0.5 | 0.5 | 3.4 |

## Exciting moments per run

| Crew | bigSurge | placeDone | bigHaul | pirateDown | whaleSong | jump | clutch | frontNear | frontWarn | bite | catches | passengers | kills |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 5.7 | 6.9 | 4.1 | 0.7 | 0.5 | 2.0 | 1.9 | 1.7 | 0.6 | 0.4 | 93.5 | 0.3 | 0.8 |
| 2-normal | 7.4 | 7.3 | 4.6 | 0.5 | 0.5 | 2.0 | 2.8 | 1.5 | 0.6 | 0.4 | 110.3 | 0.4 | 0.8 |
| 2-hard | 7.6 | 7.5 | 4.8 | 0.5 | 0.5 | 2.0 | 3.0 | 1.5 | 0.4 | 0.3 | 110.9 | 0.4 | 0.8 |
| 4-easy | 0.3 | 8.5 | 5.3 | 1.4 | 0.4 | 2.0 | 3.2 | 1.6 | 0.6 | 0.4 | 262.5 | 1.3 | 3.0 |
| 4-normal | 0.4 | 8.8 | 5.5 | 1.5 | 0.5 | 2.0 | 4.2 | 1.6 | 0.4 | 0.4 | 295.5 | 1.6 | 3.4 |
| 4-hard | 0.4 | 8.9 | 5.6 | 1.4 | 0.5 | 2.0 | 4.5 | 1.5 | 0.4 | 0.4 | 295.7 | 1.7 | 3.5 |
| 6-easy | 0.1 | 7.3 | 5.0 | 1.5 | 0.4 | 1.9 | 2.9 | 1.4 | 0.5 | 0.3 | 428.5 | 1.2 | 4.8 |
| 6-normal | 0.2 | 7.9 | 5.3 | 1.8 | 0.5 | 2.0 | 4.1 | 1.4 | 0.5 | 0.3 | 461.9 | 1.5 | 5.8 |
| 6-hard | 0.1 | 7.9 | 5.4 | 1.7 | 0.5 | 2.0 | 4.2 | 1.5 | 0.5 | 0.3 | 467.3 | 1.4 | 5.9 |
| 8-easy | 0.1 | 7.6 | 5.2 | 2.0 | 0.4 | 1.8 | 3.3 | 1.2 | 0.4 | 0.3 | 574.1 | 1.7 | 8.3 |
| 8-normal | 0.1 | 8.7 | 5.7 | 2.3 | 0.4 | 1.9 | 5.1 | 1.4 | 0.3 | 0.2 | 660.0 | 2.6 | 10.1 |
| 8-hard | 0.0 | 8.5 | 5.7 | 2.3 | 0.5 | 1.9 | 5.5 | 1.6 | 0.4 | 0.3 | 654.6 | 2.6 | 10.3 |
| 2-toddler | 3.1 | 5.0 | 2.2 | 0.6 | 0.3 | 2.0 | 0.4 | 1.6 | 1.3 | 1.0 | 64.3 | 0.1 | 0.6 |
| normal+toddler | 3.8 | 6.0 | 3.0 | 0.4 | 0.4 | 2.0 | 1.1 | 2.1 | 1.0 | 0.8 | 69.8 | 0.3 | 0.6 |

## Busy time per crew member (system time)

Share of system time spent busy (working a job, carrying, at the helm, at a station that needs someone, or walking to a job), and the longest idle stretch (median over crew-runs).

| Crew | Busy by slot | Longest idle by slot (median s) |
|---|---|---|
| 2-easy | 93% · 94% | 3.2 · 2.8 |
| 2-normal | 94% · 92% | 3.3 · 3.5 |
| 2-hard | 94% · 93% | 3.1 · 3.8 |
| 4-easy | 85% · 86% · 87% · 89% | 7.5 · 6.9 · 7.7 · 6.8 |
| 4-normal | 86% · 85% · 83% · 84% | 8.0 · 7.1 · 8.6 · 7.7 |
| 4-hard | 87% · 86% · 84% · 84% | 7.7 · 6.3 · 8.2 · 9.1 |
| 6-easy | 87% · 87% · 88% · 88% · 89% · 90% | 6.2 · 6.9 · 6.4 · 6.3 · 5.5 · 6.2 |
| 6-normal | 85% · 86% · 84% · 85% · 85% · 83% | 8.0 · 7.8 · 8.9 · 8.6 · 8.6 · 9.2 |
| 6-hard | 86% · 86% · 85% · 83% · 83% · 82% | 8.2 · 7.7 · 8.6 · 9.1 · 8.4 · 10.5 |
| 8-easy | 79% · 80% · 81% · 81% · 82% · 83% · 86% · 88% | 10.8 · 10.3 · 9.8 · 10.9 · 10.1 · 9.4 · 7.9 · 7.8 |
| 8-normal | 81% · 81% · 81% · 79% · 81% · 79% · 79% · 79% | 12.1 · 11.0 · 11.3 · 12.8 · 12.0 · 12.8 · 13.3 · 11.7 |
| 8-hard | 83% · 81% · 81% · 79% · 81% · 80% · 79% · 78% | 10.4 · 11.8 · 11.1 · 11.4 · 11.8 · 12.3 · 13.2 · 13.3 |
| 2-toddler | 82% · 83% | 4.6 · 4.9 |
| normal+toddler | 98% · 82% | 1.6 · 4.8 |

## Power made, by kind (share of all base power)

| Crew | hit | dodge | repair | delivery | tune | catch | clutch | surges with 3+ kinds |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 4% | 2% | 2% | 21% | 11% | 55% | 4% | 35% |
| 2-normal | 4% | 2% | 2% | 22% | 9% | 56% | 5% | 35% |
| 2-hard | 4% | 2% | 1% | 21% | 9% | 56% | 6% | 36% |
| 4-easy | 5% | 1% | 2% | 29% | 5% | 55% | 3% | 37% |
| 4-normal | 6% | 1% | 2% | 29% | 4% | 55% | 4% | 38% |
| 4-hard | 6% | 1% | 2% | 29% | 5% | 54% | 4% | 38% |
| 6-easy | 4% | 1% | 2% | 31% | 3% | 58% | 2% | 29% |
| 6-normal | 5% | 1% | 2% | 30% | 3% | 57% | 3% | 33% |
| 6-hard | 5% | 1% | 2% | 30% | 3% | 57% | 3% | 32% |
| 8-easy | 4% | 0% | 2% | 31% | 2% | 58% | 2% | 29% |
| 8-normal | 6% | 0% | 2% | 31% | 2% | 57% | 2% | 33% |
| 8-hard | 6% | 1% | 2% | 31% | 2% | 57% | 2% | 33% |
| 2-toddler | 4% | 1% | 3% | 23% | 12% | 56% | 1% | 30% |
| normal+toddler | 4% | 3% | 3% | 20% | 14% | 54% | 3% | 31% |

## Hull lost per run, by cause

| Crew | shot | rock | gnaw | moth | fire | breach | bite | total |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 2.4 | 4.0 | 2.6 | 18.5 | 0.6 | 2.4 | 2.5 | 33.2 |
| 2-normal | 2.1 | 3.6 | 3.5 | 12.5 | 0.3 | 2.2 | 2.7 | 26.8 |
| 2-hard | 1.9 | 3.8 | 3.6 | 8.7 | 0.4 | 2.0 | 2.2 | 22.6 |
| 4-easy | 2.9 | 5.9 | 3.5 | 18.4 | 0.5 | 2.6 | 2.9 | 36.7 |
| 4-normal | 2.5 | 5.4 | 3.3 | 11.6 | 0.4 | 2.3 | 2.5 | 28.0 |
| 4-hard | 2.4 | 5.3 | 3.4 | 9.0 | 0.3 | 2.3 | 2.7 | 25.4 |
| 6-easy | 4.2 | 7.9 | 4.8 | 15.9 | 0.6 | 3.2 | 2.3 | 38.7 |
| 6-normal | 3.7 | 7.3 | 4.2 | 10.7 | 0.5 | 2.5 | 2.0 | 30.9 |
| 6-hard | 4.0 | 6.4 | 4.5 | 8.0 | 0.5 | 2.4 | 2.4 | 28.2 |
| 8-easy | 4.2 | 6.3 | 6.1 | 14.5 | 0.5 | 3.8 | 1.9 | 37.3 |
| 8-normal | 3.9 | 5.8 | 5.2 | 11.6 | 0.4 | 2.6 | 1.4 | 31.0 |
| 8-hard | 4.4 | 5.2 | 6.3 | 7.4 | 0.4 | 3.3 | 2.4 | 29.4 |
| 2-toddler | 2.8 | 4.1 | 0.1 | 21.0 | 1.3 | 1.3 | 7.1 | 37.7 |
| normal+toddler | 2.8 | 4.2 | 2.6 | 17.6 | 1.1 | 2.6 | 6.0 | 36.8 |

## Parts: pick rate

Pick rate = taken (free pick or bought) / times offered. Bots value parts by a table, so this says more about the bots than the parts.

| Part | Rarity | Offered | On the line at the end | Win owning | Win not owning |
|---|---|---|---|---|---|
| Spark Plug | common | 1106 | 803 | 51% | 45% |
| Lucky Rivet | common | 1134 | 872 | 55% | 43% |
| Fire Bucket | common | 1104 | 751 | 50% | 46% |
| Gun Oil | common | 1142 | 847 | 50% | 46% |
| Cupholder | common | 1117 | 814 | 56% | 43% |
| Swerve Bell | common | 1120 | 777 | 47% | 47% |
| Busy Bee | common | 1127 | 860 | 54% | 44% |
| Pen Pal Antenna | common | 1109 | 620 | 47% | 47% |
| Scrap Magnet | common | 1120 | 606 | 45% | 47% |
| Autopilot | common | 1116 | 691 | 43% | 48% |
| Patch Drone | common | 1106 | 727 | 49% | 46% |
| Echo Chamber | rare | 431 | 316 | 51% | 46% |
| Tuning Fork | rare | 418 | 317 | 63% | 45% |
| Hat Trick | rare | 397 | 301 | 50% | 46% |
| Hot Streak | rare | 406 | 284 | 62% | 45% |
| Hoarder's Pride | rare | 412 | 292 | 71% | 44% |
| Fire Drill | rare | 439 | 248 | 47% | 47% |
| Close Shave | rare | 413 | 227 | 43% | 47% |

## Against this pass's targets

| Measure | Target | Now | |
|---|---|---|---|
| Busy per crew member, Normal | ≥ 80% at every crew size | 2: 93%; 4: 85%; 6: 85%; 8: 80% | ❌ |
| Longest idle stretch, Normal (median over crew-runs) | ≤ 6 s at every crew size | 2: 3.4 s; 4: 8.0 s; 6: 8.5 s; 8: 12.1 s | ❌ |
| Problems at once ≤ crew size | 95% of the time | 100% | ✅ |
| 2 Normal reach the boss | 75% or more | 100% | ✅ |
| 2 Normal win | 45–60% | 58% | ✅ |
| 2 Easy win | 20–30% | 20% | ❌ |
| 8 Normal win | 55–65% | 64% | ✅ |
| Hard doesn't lose to Normal | Hard win ≥ Normal − 5 pts at 2, 4, 6, 8 | 2: 72% vs 58%; 4: 78% vs 67%; 6: 77% vs 70%; 8: 63% vs 64% | ✅ |
| The Devourer catches you (systems 1–2) | now and then, not every time | 15% of systems | ✅ |
| System length | about 2 min | median 95 s | ✅ |
| Hot things + problems ≤ crew size | most of the time | 41% | |
| Busy, all crews (excl. toddlers) | – | 84%; 64% of crew-runs have an idle stretch over 6 s | |

## What's off, and why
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
- **Win rates.** Start hull 26; the Moth hits harder (gust 8, lunge 9) and more often for 2-3
  and 6-8 crews, and has 0.8x HP for 2 crew. The Easy bot was nudged up (it fell to ~13% once
  the trouble budget took the early systems' danger away): Easy bots react in 0.8 s, dodge 70%.
  Losses now come mostly in the Moth's system (the run is three systems and the port repairs
  between); system 2 takes none of the 2-crew losses, 5-11% at 4-6 and 21-30% at 8 (was 35%
  overall). 2 Easy / Normal / Hard win 20% / 58% / 72%.
- **Hard vs Normal at 8 crew** is a tie within noise (63% vs 64%; Hard dies a little more often
  in system 2). Hard is above Normal at 2, 4 and 6.
- **Hot things + problems <= crew** is often over: "hot" counts every station that has work right
  now, and there is nearly always work now. Problems alone stay within crew size.
