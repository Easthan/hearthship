# Prototype plan (M3, the rough playable game)

Started 17 Dec, overnight, while Ethan sleeps. Goal: a whole Sector 1 run you can play on the TV
with phones, with bots filling empty spots, plus a headless runner that plays thousands of runs.
The design doc ([design.md](design.md)) is the source of truth; this file says what's in the
prototype, how the code is laid out, and what's deliberately left out.

## Scope

**In:**
- **Lobby:** the TV shows the join address; phones join as crew (up to 8, colors from the crew
  palette); a crew-size setting fills the rest with bots; anyone holds the big button to start.
- **One sector, about 12 minutes:** 3 stops, a port somewhere, then the boss.
  - Stop types: **Combat** (raiders and leeches), **Hazard** (asteroid field), **Ferry** (simple:
    passengers board at the hatch, want a snack, get dropped off), **Port** (shop, repairs), **Boss**
    (the Lantern Moth, simplified to its 3 phases).
- **Stations (design §3.5):** Helm, nose gun (+ ammo from the crates), Crank (reactor needle),
  Core (auto-surge every 15 s, or hold to surge early), Jump lever, 2 power cells and sockets
  (Guns, Shields, Engines, Lamps), Crates, Hatch, repairs (fire, breach with a patch plate, short).
- **Power (design §6):** beads by kind, surges = power × boost, the 22 example parts that make sense
  without rooms, the jump gauge, the Devourer timer, a bite when you miss, scrap rules (§6.6).
- **Between stops:** the hyperspace shelf (3 items, pointers, hold 1.5 s to buy, ready-up), then the
  route fork as a 10 s stick tug-of-war on the ship view.
- **End:** hull 0 or a lost boss → the wreck and a logbook card; beating the boss → a win card.
- **Bots** (design §3.7): Easy / Normal / Hard, acting only through the same inputs a phone sends.
- **Headless runner** (design §16): plays many seeded runs with bot crews of 2, 4 and 8 and writes a
  report of the measures that apply to one sector.

**Then keep going (Ethan, 17 Dec: "a polished vertical slice, but don't stop there"):** once the
sector 1 slice is polished and the critic is happy, keep adding the full vision in this order:
1. Sound: babble, surge pitch climb, hits, the Devourer's rumble (synthesized, no assets needed).
2. Ship growth: rooms on sockets (Gun Room, Engine Room, Lounge, Cargo Bay, Med Bay), Refits, armor, lamps, engines; the hull rebuilt around them.
3. More weapons (Harpoon, Flak Bloom, Chain Lightning, Mines) and hardpoints.
4. Sectors 2–4 with their biomes, targets and bosses (Old Harbor, the Hollow Choir), then the final run Home.
5. Derelicts (head lamps), mystery signals, contracts, shortcut lanes and tags, Tune-ups, Gadgets, Crates.
6. Meta-progression: the Junkyard, blueprints, starting wrecks, captains.
7. Procedural aliens and planets, the intercom dispatcher (text first), rare moments.
Each step stays playable, passes the critic, and gets committed.

**Out for the first slice:** rooms and ship growth, Refits, weapons other than the nose gun's Peashooter,
derelicts, mystery signals, contracts, meta-progression, NPC speech and voices, sound, saving.

## Code layout

All in `mockups/` (it already has Vite, Three.js, the ink renderer and the ship), under `src/game/`:

- `src/game/sim/`: the rules. Pure TypeScript, no DOM, no Three.js, deterministic from a seed.
  `step(state, inputs, dt)` at a fixed 60 Hz. Layout coordinates are the TV frame's pixels
  (1920×1080, ship as in the mockups; 50 px = 1 m).
- `src/game/bots.ts`: bots that turn the state into the same input a phone sends.
- `src/game/headless.ts` + `npm run sim`: the runner and its report (`docs/sim-report.md`).
- `src/game/view/`: the TV picture, drawn from the state (reuses `src/three/kit.ts`, `wreck.ts`,
  `ink.ts`, `env.ts`, `power.ts`).
- `game.html` + `src/game/main.ts`: the host page on the PC (TV). Runs the sim, draws it, talks to
  phones through the dev-server relay from the lag test (`vite.config.ts`).
- `pad.html` + `src/pad.ts`: the phone controller (extended for the shop pointer and Ready).
- Debug hooks for reviews: `game.html?bots=4&seed=7&at=stop` starts straight into a phase with bots,
  and `window.hs.step(seconds)` advances the game by hand (the browser pane doesn't animate while
  it's hidden).

## Log

Each helper adds a dated line here when it finishes a chunk.

- 17 Dec 2026: Rules engine, bots and headless runner built (`mockups/src/game/sim/`, `bots.ts`,
  `headless.ts`). Deterministic 60 Hz `step()` with seeded RNG and `hash()`; one Sector-1 map
  (3 stops, port, Lantern Moth boss); Easy/Normal/Hard/Toddler bots. `npm run sim` plays 200 seeded
  runs per crew size and skill and writes `docs/sim-report.md` (2 Normal: reach the boss 57%, win
  39%; 8 Normal wins about as often as 2). Off-design numbers and open problems (big crews idle,
  hazard stops too deadly for 2, 4 crew too easy, Catch power not built) are listed in the report.
- 17 Dec 2026: Sound built (`mockups/src/game/audio/`, test bench `sound.html`). All synthesized
  with Web Audio, no files: `GameAudio` reads the state and each tick's events (call `frame()`
  after every sim step, `unlockOn(window)` once). Bead landings per power kind, the surge sweep
  that grows with size, a climbing ding per part, the gauge leap, jump, Lance, hits, fires,
  breaches, shorts, crank, Devourer rumble with a last-15 s swell and heartbeat, raiders, gnawing,
  every Moth tell, crew Shout and passenger babble (formant voices), shop/fork UI, win/loss
  stings, and generative music per phase (thinned as the Devourer nears). Voice limit, glue
  compressor + limiter, music ducking, "Less spooky" switch. The bench's level check renders each
  sound offline (no NaNs, nothing clips on its own); its live bot game plays the real sim.
- 17 Dec 2026: The playable game built: `mockups/game.html` (TV) + `pad.html` (phones; the lag test
  moved to `pad.html?lag=1`). `src/game/main.ts` runs the sim at a fixed 60 Hz and plays the
  sound; `src/game/view/` draws everything from the state in the inked style (ship and new
  props, crew beans and crew robots, beads/Core/surges, raiders, leeches, rocks, the Lantern
  Moth, fires/breaches/shorts, passengers, hyperspace, fork lanes) with a DOM HUD (timer +
  gauge only in stops, shelf and port, sector map flash, lobby with QR, end cards with a
  tally logbook); `src/game/net/` routes phones through the dev-server relay (`hs:gpad` /
  `hs:gtv`); `src/game/ui/` has the icons and a QR encoder. Review with
  `game.html?bots=4&seed=7&at=stop|shop|fork|port|boss|won|lost` and `window.hs.step(s)` /
  `hs.state` / `hs.crop(x, y, w)`. Sim changes: part slots moved onto pedestals out of the
  walkways, raider aim tell 1.5 s, the Moth grabs the nose, phones toggle Ready; bots no longer
  shuffle power cells (they win more now, so `docs/sim-report.md` wants a re-run).
- 17 Dec 2026: Critic slice-1 picture fixes (TV + phone). The Moth lunges and grabs out in the
  ring around the ship (never under the stern or inside the hull), head toward the camera, big
  glowing gold eyes, soft plume antennae, wings folded or spread flat (no leg-like shapes);
  `sim/boss.ts` now owns her spots (`lungeSpot`, `GRAB_SPOT`). Surges braid up above the crew,
  parts pop, a Lance beam hits the boss, the gauge springs; gauge length shows the power each
  stop needs. Shop shelf on the right with the ship beside it; bought parts fly onto the line.
  Wreck sequence (`view/breakup.ts`): the ship splits along the power line, parts spin off,
  escape pods tumble out, then a wordless logbook card (wreck + why). The Moth spirals away
  when beaten. Taller inked lightning for shorts; fork lanes ringed by the timer with each
  player's pull shown; pirate-flag raider icon; mini map strip top-left; 8 distinct crew
  colors, robots wear accessories; 2-3 crew get a closer camera; phone shows no ms or
  instructions unless `?debug=1`; join address 28px, never broken mid-word.
- 17 Dec 2026: Sector 1 re-balanced, and rules added for big crews (`sim/`, `bots.ts`,
  `headless.ts`; numbers in `docs/sim-report.md`). Over 200 runs per config, 2 Normal bots
  reach the boss 61% of the time and win 26%; 8 Normal are within 2 points of that; Hard beats
  Normal at 2, 4 and 8 crew. New things the TV needs to draw:
  - Catch power: scrap and salvage drift past the airlock, and crew hold at the hatch to catch them.
  - Two-person jobs: big breaches, heavy crates, and the Moth's grab, which now needs two cutters at 6+ crew.
  - Clutch hearts when a two-person job is finished.
  - Passengers who want a second snack.
  - Crew prising latched leeches off from inside.
  - Crew keep 48 px apart and step aside to pass.
  The nose gun covers only the forward half, and raiders patrol in front. Damage never starts in
  the cut-off pocket behind the helm. The fork's nose springs back to straight ahead. Self-checks
  run before every `npm run sim`. The design doc notes the prototype's boss HP (2,200) and its 3 slots.
- 17 Dec 2026: Controllers. A new Expo app in `controller/` (Expo SDK 58, runs in Expo Go):
  landscape, floating stick, big context button with the TV's icon and a hold ring, Shout,
  portrait and what you hold, timer and gauge, Ready, a "can't find the ship" card, haptics, and
  joining by scanning the TV's QR or typing the address. The Vite dev server bridges a plain
  WebSocket (`/hs-ws`) to the game relay. Game controllers on the PC join through the Gamepad API.
  pad.html no longer selects, highlights, zooms or shows callouts on iOS. Checked with a Node
  pretend phone and with the app's web build driving the TV; a real iPhone still has to confirm
  touch feel and haptics.
- 17 Dec 2026: Rules v2 engine (the post-playtest redesign) in `mockups/src/game/sim/`, with new
  bots and runner. A free-flying ship in seeded star systems with places (scrap cloud, ore rock,
  distress pod, trader, comet, space whale, pirates, nebula, planets), the Devourer as a front
  sweeping across (it bites a little and jumps you), a bare ship on a floor grid built up in
  untimed build breaks (boxes on the pad, carry and place, pick up and move, a starter kit),
  idle-hands chores, per-crew helper and `needsYou` pulses, and excitement events. Sector 1 =
  calm system, a choice of system, the port, then the Moth's system. `npm run sim`: 2 Normal win
  47%, 2 Easy 24%, busy 83%, systems about 2.5 min. The state for the new TV renderer is
  documented at the top of `sim/types.ts`; `skipTo()` in `bots.ts` jumps straight to a phase. The
  old view still compiles against kept, deprecated fields.
- 17 Dec 2026: TV picture v2 (`mockups/src/game/view/`). The ship starts bare: hull, walls, floor
  plates, Helm, Core and lever, plus only the things the crew placed (`things.ts`), which pop in
  when placed and lift when picked up. Build breaks show pad boxes with nut prices, a gift
  sparkle while picks are free, a hold-to-buy ring, the box over its carrier, a green or red
  ghost on the target tile, and ready faces. In systems the camera follows the ship with a
  lead; each place has its own model and state (`places.ts`: cloud, rock, pod, trader, comet,
  whale, pirates, nebula, planets, the star). The Devourer is a violet-black front with a
  breathing edge that eats places and darkens the screen edge on its side (`front.ts`). The HUD
  shows only the timer, the gauge, edge markers (the goal is bigger), an on-screen goal pin and
  a corner map. Crew show action bubbles and, unless `&helpers=0`, chevron trails to their
  helper target. Scrap flies into the ship on placeDone and bigHaul, and bigSurge punches the
  camera and lights. v1-only view code was removed. Checked with crews of 2, 4 and 8 on seeds
  3, 7, 11 and 21, in every phase.
- 17 Dec 2026: Rules v2, second pass (`sim/`, `bots.ts`, `headless.ts`). Each system is now a
  journey: a winding route up the screen from the entry to a jump beacon, the ship cruising on
  its own (the Helm steers, burns, eases off), places as detours beside it, parallax scenery and
  a biome per system, and the Devourer coming up from behind on a countdown. Hazard fields
  across the route (rocks, debris lines, mines, cracking ice) to steer through or shoot; pods
  drift, traders sail on, pirates come out to meet you; strays chase big crews. The ship is
  generated per run (five hull styles, bigger for big crews) and starts small; modules found or
  bought are carried to attach points and bolted on (floor, walls, wall spots, +1 part slot).
  Things carry look seeds and small traits. Idle-hands chores removed; prices are 1-5; a human
  can take a station from a bot. `npm run sim`: 2 Normal win 48%, 2 Easy 23%, Hard >= Normal;
  busy 86% at 2 crew but 56-68% at 4-8 (the open problem).
- 17 Dec 2026: TV picture v3 (`mockups/src/game/view/`). The ship is drawn from the run's hull:
  a thin bevelled shell with plating, seams, a paint stripe and a crisp rim; per-style dressing
  (dart nose and fins, barge bumpers and armour skirts, round dome and pontoons, hauler canopy
  and cargo pods, winged blade nose and wings); seeded vents, portholes, hatches, tanks, dishes,
  antennas and running lights; engine nacelles at the stern. Inside: brick-laid deck plates, lit
  strips, the power line as a clamped conduit. Modules bolt on as their own pieces (slide in,
  clamps, sparks), with green/red attach markers and a ghost while one is carried. Things show
  their look and trait. The journey: the camera pulls out (ship about a third of the TV), a faint
  lane to a beacon tower, biome-tinted space with its own dust, haze, planets and suns, seeded
  scenery deep in parallax; everything outside is sunk under the hull so it never draws over it.
  Hazards per biome (lumpy rocks, debris with a lit gap, mines that wink then blink red, cracking
  ice), guide rings for pods, traders, comets and the whale's pacing band; the whale and Moth are
  huge; the Devourer's edge swells on its wind-up. HUD: a slim journey bar, a countdown dial, no
  words. The dream planet hangs over the lobby (the crew fall asleep), grows each fork and is on
  the win card. Checked at 1600x900 on seeds 3, 7 and 21 with crews of 2, 4 and 8.
- 18 Dec 2026: Rules v2, third pass: idle fix and run variety (`sim/`, `bots.ts`, `headless.ts`).
  Idle hands get real work from outside: drifts of loose pieces cross the ship's path, hatches
  grapple pieces further out and reel them in, ore/salvage/loot come aboard as cargo crates to
  carry to the Core (power, and fuel for the burn), passengers get hungry again, and bigger crews
  start with a hatch and a gun on each side. Busy is 88-94% at 2/4/6/8 Normal, longest idle
  median 2-6 s. Each run deals a flavour (biome order, common/rare places, conditions, set-pieces,
  starting gear); each system a condition (meteors, ion storm, graveyard, whale pod, convoy,
  pirate territory), a set-piece (derelict, canyon between giant rocks, island, leviathan) and a
  route shape. Hulls get tapered noses, sponsons, wings and stepped sterns; hazard fields expose
  their gap. 2 Normal wins 47%, 2 Easy 23%, 8 Normal 58% (`docs/sim-report.md`).
- 18 Dec 2026: TV picture v4 (`mockups/src/game/view/`, `ui/icons.ts`, `three/ink.ts`). Draws
  the rules v2 third pass: giant rocks (lumpy, low, darker than small rocks, in each biome's
  style), ion storm cells (dark thunderheads with forked lightning; the hull crackles and tints
  blue inside one), the derelict set-piece as a big cold wreck of its class (freighter, liner,
  miner, warship), broken in two, with blinking emergency lights, venting gas, its crates on deck,
  a slim gold ring when it's the goal and a tether from the salvaging hatch. Meteors have fiery
  tails and a red dashed warning streak ahead of them. Field gaps get a red and a green buoy.
  Canyon lanes narrow. Inside: cargo crates (ore, salvage, loot) on the floor and carried, a fuel
  tank at the stern (weak, coughing flames when dry), a sandwich thought before a passenger gets
  hungry, grapple lines out to reeled pieces. Each condition sets the sky's tint and adds far
  props (falling meteors, storm flashes, dead hulks, whale lights, convoy lights, pirate beacons).
  Fork lanes show biome, condition and set-piece badges. Decluttered: one slim guide ring at a
  time, slim goal ring, smaller whale song rings, at most two scenery bodies (dimmed), crew 1.4x
  with bright rings, lighter Devourer wash. Hull mesh follows a chamfered outline. Checked on
  screen at 1600x900: all four wreck classes, canyon, island, ion storm, meteors, graveyard,
  convoy, pirates, whales, fork, dock, crews 2/4/8. Built but not watched: the fed, hungry and
  derelictDone moments, a derelict being eaten.
- 18 Dec 2026: TV picture v4.1, critic v3 fixes (`view/`, `ui/icons.ts`, `pad.ts`, `game.html`,
  `main.ts`, controller icon). Camera pushes in when trouble is aboard (damage, a hungry
  passenger, the Core) or a threat closes, framing the whole ship, and eases back for open flight
  (ship never under about a third of the screen). New `Beckon` pulses (solid ring, dark edge,
  ripples, an inked arrow over urgent jobs). Lane is a soft glow (no edge lines); only the current
  field's gap buoys; fewer props; the ion storm is a dark lit-rim cloud mass with lightning.
  Ship: modules in hull paint with seams, engines only at the stern, hauler pods built in (no loose
  crates), walls with a rim and inner face, wings that survive side modules. Crew are drawn on the
  deck (off wall bands) and fanned apart when stacked. Pad: a step-off badge at stations
  (`action` "leave"; optional field, so it is backward compatible). Top bar: one nut per scrap in rows of ten. End
  cards: icons, not tallies. Dream planet at the end of the launch map; no warp streaks docked.
  `hs.play()` resumes after `hs.step`. Checked at 1600x900 on seeds 1, 3, 6, 7, 9, 21 at 2/4/8 crew.
- 18 Dec 2026: Rules v2, fourth pass: critic v3 rules fixes (`sim/`, `bots.ts`, `headless.ts`).
  A trouble budget (`director.trouble` / `troubleCap`: hits per minute lately vs the crew's share)
  holds raiders' fire, meteors, patrols, strays, larvae and mines and thins fields; hits per crew
  member per minute now 0.7-1.6 in every condition, pirate/meteor systems lose ~14 hull like the
  rest, system 1 is calm (nothing in its first minute). At most one raider per two crew chases,
  holding off 320 px from the hull, spread round it, never stacked. (Until 22 Dec) Cargo rode an overhead rail
  to the Core (no floor crates, no hauling); busy re-measured honestly: 93% at 2, 80-88% at 4-8.
  Moving places swing round giants/planets/derelicts/whales and never overlap the hull
  (clearOfHull fixed for long hulls). Modules: engines at the stern on the spine, rooms in mirrored
  pairs amidships; round hulls are eggs. Crew stand off walls, side-balanced stations. Gauge capped
  at 1.5x, full for 14 s means go; Moth fight 60-75 s. People take stations from any bot (`byBot`),
  `action` "leave" at a station. No condition twice running. Skips never lose. 2 Easy/Normal/Hard
  win 20/58/72%.
- 18 Dec 2026: Rules v2, fifth pass: critic v4 fixes (`sim/`, `bots.ts`, `headless.ts`, `pad.ts`,
  `net/`, `controller/`). The ship never stops: solid bodies turn it round their middle and up the
  route, progress only ever goes up (`onRouteNear`), and stopped time is reported (0-4% on Normal,
  6% for 2 Easy). The Moth's blows are smaller and more often (3-4 hull), told 2 s ahead with where
  they land (`attack.at`), and each leaves a mark (`moth.marks`). Every hand has work: drifts come
  from the side whose hatches are empty, two on a line reel 1.6x faster; busy 93-97%, longest idle
  1-3 s at every crew size. Rooms go on in pairs on every hull (guns and hatches in the way move
  out to the new wall), engines stop at two. Crew keep 50 px apart; scenery and solid bodies stay
  off the hull. Stepping off a station is its own small button (`Input.leave`, pad `#stepoff`,
  Q, Y/Triangle), never the big one. Wins: 2 Easy/Normal/Hard 33/78/74%, 8 Normal 67%; 4 Normal at
  84% is above the 55-75% aimed for, and the Moth still takes 67% of all losses.
- 18 Dec 2026: Rules v2, longer run: eight short stretches (`sim/map.ts`, `sim/`, `bots.ts`,
  `headless.ts`). Calm, fork, fork, port, fork, quiet stretch, fork, port, fork, then the Moth's
  (7 stretches of 84-107 s, her 69 s). A won run is 15.4 min with bots' quick build breaks, about
  20 with people's (45 s each). Trouble rises by stretch and is set by crew size (`T.danger`,
  `T.dangerCrew`); nothing repeats the condition or set-piece before it (`dealAhead`); pirate
  lanes pay more scrap (`MapNode.pay`). Rooms come at set breaks and add max hull, breaks mend the
  hull a little and sell a repair, scrap from catches and the Scrap Magnet is capped. Fixed: boxes
  left over sat under new ones on the pad, the ship could wedge between two bodies, in a hull
  notch or at a lane corner, two crew could block a doorway. Wins (100 runs each): 2 Easy 30%,
  Normal 73/68/60/64% at 2/4/6/8, Hard 71/81/65/76%; no stretch takes over 22% of losses; stopped
  0-2%. Open: the Moth's fight is 53-55 s at 4-8 crew (60-90 wanted); 6-8 Easy win only 12-14%.
