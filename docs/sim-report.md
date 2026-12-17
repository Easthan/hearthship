# Simulation report (rules v2)

Generated 2026-12-17 by `npm run sim` (mockups/src/game/headless.ts): 2200 whole Sector 1 runs, 200 per crew config, seeds 1..200, in 384 s.
Rules v2 (docs/redesign.md): each star system is a journey up a winding route to a jump beacon, with places beside it, hazards across it and the Devourer coming up behind; a small, generated ship you build up (and bolt modules onto) in build breaks. Sector 1 = system 1 (calm), system 2 (a choice), the port, then the Moth's system.
Every crew member is a bot standing in for a player. Skill profiles are in src/game/bots.ts, every rule number in src/game/sim/tuning.ts. Run length is game time, build breaks and the fork included (bots build quickly; people will take longer).

## Headline by crew

| Crew | Runs | Reach boss | Win | Win if reached | Run, median min | System, median s | Boss system, median s | Devourer caught you / run | Places done / system | Busy | Longest idle, median | Crew-runs with an idle > 8 s | Hot ≤ crew | Problems ≤ crew |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 200 | 98% | 23% | 23% | 7.8 | 122 | 137 | 1.4 | 2.1 | 86% | 7.4 s | 43% | 36% | 100% |
| 2-normal | 200 | 99% | 48% | 48% | 7.4 | 112 | 139 | 1.6 | 2.2 | 86% | 7.0 s | 41% | 34% | 100% |
| 2-hard | 200 | 99% | 56% | 57% | 7.6 | 121 | 146 | 1.8 | 2.3 | 86% | 7.7 s | 47% | 35% | 100% |
| 4-easy | 200 | 98% | 52% | 53% | 7.8 | 134 | 130 | 1.6 | 2.6 | 65% | 18.1 s | 98% | 82% | 100% |
| 4-normal | 200 | 95% | 70% | 74% | 7.4 | 133 | 122 | 1.7 | 2.7 | 68% | 15.9 s | 91% | 82% | 100% |
| 4-hard | 200 | 96% | 70% | 73% | 7.5 | 132 | 118 | 1.8 | 2.5 | 68% | 15.0 s | 87% | 81% | 100% |
| 8-easy | 200 | 96% | 65% | 68% | 6.8 | 108 | 120 | 0.6 | 2.7 | 57% | 16.7 s | 99% | 96% | 100% |
| 8-normal | 200 | 97% | 78% | 81% | 6.6 | 108 | 112 | 0.8 | 2.7 | 56% | 19.2 s | 99% | 98% | 100% |
| 8-hard | 200 | 99% | 85% | 86% | 6.4 | 104 | 103 | 0.8 | 2.8 | 56% | 17.5 s | 98% | 98% | 100% |
| 2-toddler | 200 | 81% | 3% | 3% | 8.4 | 187 | 109 | 1.5 | 1.4 | 75% | 7.7 s | 45% | 54% | 100% |
| normal+toddler | 200 | 95% | 6% | 6% | 8.9 | 157 | 158 | 2.4 | 1.7 | 84% | 6.1 s | 27% | 40% | 100% |

## Systems: time, places, the Devourer

Per system played (all crews except toddlers). Flying = moving between places; exploring = at a place (inside its zone); still = sitting still elsewhere. Caught = the Devourer's front reached the ship (a bite, then a jump anyway; in the boss system it keeps biting every few seconds until her hull or yours is gone).

| System | Played | Seconds, median | Flying | Exploring | Still | Places there | Places done | Gauge filled | Filled at, median s | Caught | Hull lost | Scrap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1: calm | 1800 | 114 | 46% | 38% | 16% | 4.5 | 2.9 | 83% | 91 | 18% | 6.2 | 6.9 |
| 2: calm | 580 | 124 | 43% | 41% | 16% | 5.5 | 3.0 | 79% | 98 | 21% | 18.3 | 7.6 |
| 2: nebula | 543 | 115 | 34% | 51% | 14% | 5.5 | 3.0 | 80% | 92 | 19% | 16.5 | 7.6 |
| 2: pirate | 677 | 128 | 45% | 36% | 20% | 4.6 | 2.6 | 76% | 104 | 22% | 21.4 | 6.2 |
| 3: the Moth's | 1748 | 125 | 42% | 38% | 20% | 4.0 | 1.8 | 0% | – | 33% | 24.5 | 1.8 |

## Places finished, by kind (share of those there; all crews except toddlers)

Done / present over every system played. The row "there" is how many of each a system holds on average.

| Crew | cloud | rock | pod | trader | comet | whale | pirates | nebula | all |
|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 65% | 23% | 30% | 26% | 96% | 31% | 39% | 60% | 46% |
| 2-normal | 71% | 24% | 31% | 26% | 96% | 34% | 44% | 57% | 49% |
| 2-hard | 73% | 23% | 31% | 41% | 96% | 36% | 40% | 66% | 50% |
| 4-easy | 82% | 29% | 46% | 52% | 97% | 31% | 66% | 61% | 57% |
| 4-normal | 84% | 19% | 48% | 45% | 97% | 41% | 52% | 66% | 58% |
| 4-hard | 81% | 18% | 45% | 41% | 97% | 38% | 48% | 62% | 55% |
| 8-easy | 91% | 41% | 34% | 37% | 94% | 33% | 65% | 72% | 58% |
| 8-normal | 94% | 39% | 34% | 47% | 90% | 43% | 58% | 62% | 59% |
| 8-hard | 94% | 41% | 34% | 32% | 91% | 47% | 62% | 76% | 60% |
| there | 1.0 | 0.6 | 1.0 | 0.1 | 0.6 | 0.9 | 0.3 | 0.1 | 4.6 |

## Where runs are lost

| Crew | Losses | System 1 | System 2 | Boss system: hull | Boss system: Devourer | Other |
|---|---|---|---|---|---|---|
| all | 1091 | 0% | 9% | 45% | 46% | 0% |
| 2-easy | 154 | 0% | 3% | 58% | 39% | 0% |
| 2-normal | 105 | 0% | 3% | 46% | 51% | 0% |
| 2-hard | 88 | 0% | 3% | 33% | 64% | 0% |
| 4-easy | 96 | 0% | 5% | 40% | 55% | 0% |
| 4-normal | 60 | 0% | 17% | 13% | 70% | 0% |
| 4-hard | 60 | 0% | 13% | 17% | 70% | 0% |
| 8-easy | 70 | 0% | 13% | 56% | 31% | 0% |
| 8-normal | 44 | 0% | 16% | 18% | 66% | 0% |
| 8-hard | 30 | 0% | 10% | 17% | 73% | 0% |
| 2-toddler | 195 | 0% | 20% | 71% | 9% | 0% |
| normal+toddler | 189 | 0% | 5% | 39% | 56% | 0% |

Boss: reached in 2099 runs, beaten in 1109; on a loss she had 43% HP left on average.

## Build breaks and the ship at the end

Build break length (bots ready up quickly), things placed and boxes bought per run, and how many of each thing the ship had at the end.

| Crew | Break, median s | Placed / run | Bought / run | gun | hatch | crank | ammo | snacks | patches | socket | lamp | bunk | part |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 14.0 | 13.3 | 5.2 | 1.5 | 1.5 | 1.0 | 1.4 | 0.5 | 0.4 | 0.6 | 0.6 | 0.5 | 3.1 |
| 2-normal | 14.0 | 12.8 | 4.5 | 1.6 | 1.5 | 1.0 | 1.4 | 0.5 | 0.5 | 0.6 | 0.2 | 0.3 | 2.8 |
| 2-hard | 14.0 | 12.7 | 4.5 | 1.5 | 1.5 | 1.0 | 1.4 | 0.5 | 0.5 | 0.7 | 0.2 | 0.4 | 2.7 |
| 4-easy | 14.0 | 16.0 | 6.5 | 1.7 | 1.9 | 1.0 | 1.6 | 1.0 | 0.5 | 0.6 | 0.6 | 0.6 | 4.0 |
| 4-normal | 12.8 | 14.6 | 5.5 | 1.7 | 1.8 | 1.0 | 1.4 | 1.0 | 0.5 | 0.7 | 0.5 | 0.5 | 3.3 |
| 4-hard | 12.9 | 14.6 | 5.5 | 1.6 | 1.8 | 1.0 | 1.4 | 1.0 | 0.5 | 0.6 | 0.4 | 0.5 | 3.4 |
| 8-easy | 12.4 | 18.8 | 5.8 | 2.4 | 2.2 | 1.0 | 2.1 | 1.0 | 0.6 | 0.9 | 0.8 | 0.7 | 4.6 |
| 8-normal | 12.2 | 18.9 | 5.9 | 2.3 | 2.2 | 1.0 | 2.0 | 1.0 | 0.6 | 0.9 | 0.8 | 0.7 | 4.8 |
| 8-hard | 12.2 | 18.9 | 5.8 | 2.3 | 2.2 | 1.0 | 2.0 | 1.0 | 0.6 | 0.9 | 0.7 | 0.8 | 4.8 |
| 2-toddler | 14.0 | 10.8 | 3.2 | 1.5 | 1.4 | 1.0 | 1.3 | 0.3 | 0.3 | 0.3 | 0.3 | 0.4 | 2.1 |
| normal+toddler | 14.0 | 11.8 | 4.0 | 1.5 | 1.4 | 1.0 | 1.3 | 0.4 | 0.3 | 0.5 | 0.4 | 0.5 | 2.5 |

## Exciting moments per run

| Crew | bigSurge | placeDone | bigHaul | pirateDown | whaleSong | jump | clutch | frontNear | frontWarn | bite | catches | passengers | kills |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2-easy | 4.8 | 6.3 | 2.0 | 0.7 | 0.8 | 2.0 | 2.7 | 2.2 | 1.1 | 1.4 | 26.4 | 0.9 | 1.3 |
| 2-normal | 5.5 | 6.7 | 2.3 | 0.7 | 0.9 | 2.0 | 3.5 | 2.1 | 0.9 | 1.6 | 29.8 | 0.9 | 1.4 |
| 2-hard | 5.4 | 6.8 | 2.3 | 0.7 | 1.0 | 2.0 | 3.5 | 2.1 | 1.0 | 1.8 | 29.5 | 0.9 | 1.5 |
| 4-easy | 3.2 | 7.8 | 3.0 | 1.1 | 0.8 | 2.0 | 5.3 | 2.2 | 1.3 | 1.6 | 52.7 | 2.8 | 8.3 |
| 4-normal | 3.5 | 7.9 | 3.2 | 0.8 | 1.1 | 2.0 | 6.3 | 2.2 | 1.1 | 1.7 | 54.2 | 2.9 | 8.0 |
| 4-hard | 3.4 | 7.4 | 3.1 | 0.8 | 1.0 | 2.0 | 5.9 | 2.2 | 1.2 | 1.8 | 53.9 | 2.7 | 8.0 |
| 8-easy | 1.1 | 7.8 | 3.8 | 1.9 | 0.8 | 2.0 | 5.7 | 1.7 | 0.5 | 0.6 | 113.1 | 3.4 | 39.8 |
| 8-normal | 1.1 | 8.0 | 4.0 | 1.9 | 1.1 | 2.0 | 6.6 | 1.8 | 0.5 | 0.8 | 119.4 | 3.3 | 41.0 |
| 8-hard | 1.3 | 8.3 | 4.1 | 1.9 | 1.2 | 2.0 | 6.7 | 1.6 | 0.4 | 0.8 | 121.9 | 3.3 | 39.8 |
| 2-toddler | 2.3 | 4.0 | 0.8 | 0.6 | 0.2 | 1.9 | 0.5 | 2.2 | 1.6 | 1.5 | 18.0 | 0.4 | 0.8 |
| normal+toddler | 3.1 | 4.9 | 1.4 | 0.4 | 0.5 | 2.0 | 1.7 | 2.6 | 1.9 | 2.4 | 21.5 | 0.6 | 0.8 |

## Busy time per crew member (system time)

Share of system time spent busy (working a job, carrying, at the helm, at a station that needs someone, or walking to a job), and the longest idle stretch (median over crew-runs).

| Crew | Busy by slot | Longest idle by slot (median s) |
|---|---|---|
| 2-easy | 85% · 87% | 7.7 · 7.2 |
| 2-normal | 87% · 85% | 6.9 · 7.3 |
| 2-hard | 87% · 85% | 7.0 · 8.2 |
| 4-easy | 62% · 63% · 65% · 69% | 17.8 · 18.2 · 18.2 · 18.4 |
| 4-normal | 69% · 68% · 68% · 68% | 15.1 · 15.3 · 16.5 · 16.2 |
| 4-hard | 69% · 69% · 68% · 68% | 15.1 · 15.7 · 14.0 · 15.4 |
| 8-easy | 54% · 54% · 56% · 56% · 57% · 57% · 60% · 61% | 16.4 · 16.7 · 16.8 · 16.7 · 16.9 · 16.4 · 16.9 · 17.3 |
| 8-normal | 56% · 57% · 56% · 56% · 54% · 54% · 56% · 54% | 18.5 · 19.7 · 19.5 · 18.3 · 19.4 · 20.3 · 18.8 · 20.0 |
| 8-hard | 58% · 59% · 57% · 57% · 56% · 54% · 55% · 53% | 17.0 · 15.8 · 16.4 · 17.2 · 18.2 · 19.0 · 18.7 · 19.3 |
| 2-toddler | 74% · 76% | 7.8 · 7.6 |
| normal+toddler | 94% · 74% | 5.3 · 7.1 |

## Power made, by kind (share of all base power)

| Crew | hit | dodge | repair | delivery | tune | catch | clutch | surges with 3+ kinds |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 16% | 4% | 9% | 10% | 19% | 32% | 9% | 34% |
| 2-normal | 16% | 4% | 8% | 10% | 19% | 33% | 10% | 35% |
| 2-hard | 16% | 5% | 8% | 10% | 19% | 32% | 10% | 34% |
| 4-easy | 17% | 2% | 11% | 16% | 12% | 32% | 10% | 44% |
| 4-normal | 16% | 3% | 10% | 15% | 13% | 32% | 11% | 39% |
| 4-hard | 16% | 3% | 11% | 14% | 13% | 32% | 11% | 38% |
| 8-easy | 21% | 1% | 16% | 13% | 6% | 36% | 6% | 46% |
| 8-normal | 20% | 2% | 15% | 12% | 7% | 37% | 7% | 44% |
| 8-hard | 20% | 2% | 14% | 12% | 8% | 37% | 7% | 43% |
| 2-toddler | 19% | 2% | 14% | 10% | 21% | 31% | 3% | 22% |
| normal+toddler | 14% | 6% | 9% | 9% | 23% | 32% | 7% | 27% |

## Hull lost per run, by cause

| Crew | shot | rock | gnaw | moth | fire | breach | bite | total |
|---|---|---|---|---|---|---|---|---|
| 2-easy | 11.8 | 10.0 | 5.2 | 18.6 | 1.3 | 3.8 | 10.4 | 61.1 |
| 2-normal | 9.2 | 9.2 | 6.5 | 11.4 | 1.0 | 3.4 | 11.4 | 52.1 |
| 2-hard | 9.7 | 9.0 | 6.3 | 8.7 | 1.0 | 3.4 | 12.3 | 50.5 |
| 4-easy | 7.1 | 9.6 | 5.1 | 19.8 | 0.8 | 2.8 | 10.6 | 55.8 |
| 4-normal | 7.6 | 10.3 | 3.6 | 10.5 | 0.8 | 2.2 | 11.5 | 46.5 |
| 4-hard | 8.2 | 10.3 | 4.3 | 7.9 | 0.8 | 2.3 | 12.3 | 46.2 |
| 8-easy | 9.9 | 6.4 | 8.0 | 20.3 | 0.8 | 3.2 | 4.0 | 52.6 |
| 8-normal | 10.4 | 5.8 | 4.6 | 11.3 | 0.7 | 1.8 | 5.8 | 40.4 |
| 8-hard | 9.8 | 5.2 | 4.0 | 8.1 | 0.7 | 1.5 | 5.5 | 34.6 |
| 2-toddler | 14.7 | 10.3 | 1.3 | 23.4 | 2.7 | 3.0 | 10.2 | 65.6 |
| normal+toddler | 11.6 | 10.3 | 3.9 | 16.4 | 1.8 | 4.3 | 18.5 | 66.8 |

## Parts: pick rate

Pick rate = taken (free pick or bought) / times offered. Bots value parts by a table, so this says more about the bots than the parts.

| Part | Rarity | Offered | On the line at the end | Win owning | Win not owning |
|---|---|---|---|---|---|
| Spark Plug | common | 745 | 598 | 60% | 47% |
| Lucky Rivet | common | 744 | 613 | 64% | 45% |
| Fire Bucket | common | 746 | 535 | 57% | 48% |
| Gun Oil | common | 730 | 560 | 60% | 47% |
| Cupholder | common | 743 | 560 | 62% | 46% |
| Swerve Bell | common | 759 | 556 | 61% | 47% |
| Busy Bee | common | 763 | 634 | 67% | 44% |
| Pen Pal Antenna | common | 740 | 365 | 54% | 50% |
| Scrap Magnet | common | 736 | 391 | 57% | 49% |
| Autopilot | common | 709 | 472 | 53% | 50% |
| Patch Drone | common | 723 | 517 | 54% | 49% |
| Echo Chamber | rare | 293 | 211 | 55% | 50% |
| Tuning Fork | rare | 270 | 198 | 66% | 49% |
| Hat Trick | rare | 263 | 203 | 56% | 50% |
| Hot Streak | rare | 265 | 189 | 70% | 49% |
| Hoarder's Pride | rare | 291 | 203 | 81% | 47% |
| Fire Drill | rare | 280 | 146 | 60% | 50% |
| Close Shave | rare | 290 | 154 | 63% | 49% |

## Against this pass's targets

| Measure | Target | Now | |
|---|---|---|---|
| 2 Normal reach the boss | 75% or more | 99% | ✅ |
| 2 Normal win | 45–60% | 48% | ✅ |
| 2 Easy win sometimes | 5–35% | 23% | ✅ |
| Hard doesn't lose to Normal | Hard win ≥ Normal − 5 pts at 2, 4, 8 | 2: 56% vs 48%; 4: 70% vs 70%; 8: 85% vs 78% | ✅ |
| Busy per crew member (excl. toddlers) | ≥ 70% | 64% | ❌ |
| No idle stretch over 8 s (excl. toddlers) | at most 1 crew-run in 10 has one | 89% (median longest idle 16.2 s) | ❌ |
| Problems at once ≤ crew size | 95% of the time | 100% | ✅ |
| Hot things + problems ≤ crew size | most of the time | 70% | |
| The Devourer catches you (systems 1–2) | now and then, not every time | 19% of systems | ✅ |
| System length | about 1.5–3 min | median 118 s | ✅ |

## What's off, and why
- **Each system is a journey now.** The ship enters at the bottom of a long winding route and
  cruises up it on its own; places sit beside the route as detours (pods drift across it, traders
  sail on up it, the whale swims along it, the comet loops over it, pirates come out to meet
  you), and the jump beacon is at the far end. The Devourer comes up from behind. "Caught" is
  now rare (about a fifth of systems 1-2) because the beacon gives the crew somewhere to be.
- **Flying is never just cruising.** Hazard fields are laid across the route ahead every ~600-900
  px (rock clusters, debris lines with one ship-wide gap, mines that wake and drift at you, ice
  slabs that crack into shards). The Helm steers through them (a close pass is Dodge power), the
  guns shoot them (Hit power), and a hit is one hull (mines two) with a chance of a fire, breach
  or short. Hazards alone never take the hull below 30%, and small crews get thinner fields.
  Most of the "rock" column in the damage table is hazard hits.
- **Difficulty sits in the Moth's system**, as before: almost every loss is there (her hull damage
  or her system's front arriving). A few runs (about 5%) are lost in system 2 to pirates plus
  fires. 2 Normal wins about half, 2 Easy about a fifth, and Hard wins at least as often as Normal.
- **Big crews win more.** 4 and 8 Normal win more often than 2 Normal even with the Moth's HP
  scaled up with crew (T.bossCrewScale 0.7). That's acceptable for now (more hands, more power),
  but it's the next knob if 6-8 player games feel easy.
- **Busy is fine for 2 crew (~85%), low for big crews (~70% at 4, ~55% at 8).** The idle-hands
  chores are gone; what fills hands now is real work: hazards (guns, repairs), junk drifting
  across the route (hatch), strays (with 4+ crew the Devourer sheds larvae that chase the ship:
  gun work, or a breach to fix), moving places to match speed with. With 8 crew there are more
  people than stations most of the time, so a few bots wait; people will chat, swap and help.
- **Bots now finish most places they try**: clouds (pieces that bump the hull roll along it to
  an open hatch), comets, pirates and nebulas; rocks, pods and traders less often (traders sail
  away and pods drift, and bots don't always catch them before the gauge is full).
- **Modules**: pirates drop one as salvage and each break offers one (3 scrap); bots attach them.
  The ship starts small (5-7 tiles wide for 1-3 crew, 9 for 6-8).
- **Hot things + problems <= crew** is often over with 2 crew: "hot" counts the helm and every
  station that matters right now, and on a journey something usually does. Problems alone stay
  within crew size.
