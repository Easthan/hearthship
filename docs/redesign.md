# Redesign after the first playtest (17 Dec)

Ethan and his dad tried the first slice on a Mac. Verdict: "not near good enough". Too brutal (tons of
fires that needed two people), nothing very clear, no adventure, and a ship full of clutter nobody put
down. Ethan's direction: **look at PlateUp** (an empty kitchen you fill yourselves), **steering and
exploring should be part of it** (someone flies the ship), **events not stories** (mechanical, not
written or AI-sounding), and **a controller app** instead of a finicky web page. The new decisions are
at the top of [design.md](design.md); this file is the plan for the rebuild.

## The loop, version 2

**A run** is a string of many short star systems, about 2 minutes each, with a build break in between.
A whole run is about 15–20 minutes (Ethan, 18 Dec: more short stretches, not fewer long ones). The
Devourer is behind you the whole way.

### 1. Build break (between systems), like PlateUp's night
- Untimed, calm. Ends when everyone is Ready.
- The ship's interior is a **floor grid**. The ship starts nearly bare: walls, floor, the **Helm**
  (cockpit) and the **Core** with its jump lever. That's it.
- New things arrive as **boxes on the delivery pad**: pick one of a few offered (free choice of 1 each
  break, more if you buy with scrap). Carry the box and **place it** on any free floor tile (or a wall
  tile for guns and hatches). Anything can be picked up and moved again later.
- Placeable things: Gun (wall), Hatch (wall), Crank, Ammo crate, Snack shelf, Patch bin, Power socket,
  Bunk, Lamp, Parts on the power line, later Rooms that extend the floor.
- Layout matters the PlateUp way: short runs between the things that work together (ammo next to the
  gun, snacks next to the hatch).

### 2. A star system is a stretch of the journey (Ethan, 17 Dec: "like a journey, not like you are stuck in the same place in space")
- Each system is a long, gently winding route, not an arena. You enter at the bottom, the jump
  beacon is at the far end, and the Devourer comes from behind you along the route.
- The ship cruises forward on its own (slowly, even with nobody at the Helm). The Helm steers left
  and right, burns to go faster, or eases off to linger at a place.
- Places sit along the route as detours you choose to take or skip. Scenery (planets, moons, belts,
  stations) slides past so it feels like travel.
- Jump at the beacon once the gauge is full.

#### (earlier version of this section)
- The ship flies around a small system. **Whoever takes the Helm flies it**: the ship stays upright and
  drifts where the stick points, with weight. The camera follows the ship; the interior never turns.
- **Places to visit** show as icons at the screen edge (pointing to where they are) and on a small
  system ring in a corner. The crew decides where to go. Examples, all mechanical with clear rules:
  - **Scrap cloud**: fly through slowly; whoever is at the hatch catches pieces (Catch power, scrap).
  - **Ore rock**: park beside it; the gunner shoots it apart; chunks drift to the hatch (Hit, Catch).
  - **Distress pod**: pull alongside, open the hatch, a passenger comes aboard; carry them a snack; drop
    them at the planet they point to (Delivery, tips).
  - **Trader**: dock and buy one thing on the spot.
  - **Comet**: chase its tail for a shower of scrap.
  - **Space whale**: fly alongside it; it hums power into the ship while you keep pace (Tune).
  - **Pirates**: they chase and shoot; the gunner fights, the helm dodges, or you outrun them.
  - **Nebula**: inside, lamps go dim; power goes further (a gamble).
- **Power** still flows to the Core from every job, surges still run up the power line through the
  parts, and the jump gauge still fills. When it's full, pull the lever and jump.
- **The Devourer** is a visible dark front sweeping across the system from one side. It sets the pace
  you can see: explore the far side of the system and it gets close. If it reaches you, it bites some
  hull and you jump anyway.

### Procedural everything (Ethan, 17 Dec: "the environments and ship and addons were supposed to be procedural too")
- **The ship** is generated per run from the seed: hull shape, length, width, bulges and trim, always
  within rules so it plays well (a nose with the Helm, a hold with the Core, wall spots on both sides).
- **Add-ons** (guns, hatches, cranks, crates, shelves, lamps, parts) are each built from parts with
  their own look, so no two runs' ships look alike.
- **Environments**: each system's route has its own biome, planets, moons, belts and stations,
  generated from parts under the no-jank rules (design §9.8).

### 3. Gentle, clear trouble
- About **one problem at a time per player**, never a pile-up. Every fire is a one-person job and
  spreads slowly. A hull hit makes one small thing to fix.
- The first system of a run is calm: no pirates, just places to visit.
- One clear goal at a time: the jump gauge and the edge icons say where power is. The station or thing
  that needs you pulses; an optional helper arrow points from each player to the most useful job.
- Hull carries over; ports/traders repair. A run still ends at hull 0 or a lost boss.

### 4. Excitement
- Celebrate: big surges and jumps get a cheer moment (camera push, sound, everyone's phone buzzes).
- Moments that need two people are fun, not chores: the helm lines up a pod while someone opens the
  hatch; the helm chases a comet while the hatch catches.
- Bosses stay: they arrive in the last system of a sector.

## Controllers
- **iPhone/Android app via Expo Go** (`controller/`): native touch, real haptics (Taptic Engine), no
  text selection or highlighting. Talks to the PC over the home Wi-Fi with a plain WebSocket.
- **Real game controllers** (Xbox, PlayStation, Switch) on the PC through the browser's Gamepad API.
- **The web controller** (`pad.html`) stays as the no-install fallback, with the highlighting fixed.

## Build order
1. Controller app (independent of the rules).
2. Rules v2: free-flying ship in a system, places to visit, placing things in the build break, gentle
   trouble, bots that fly and place.
3. TV picture v2: the bare ship, placed things, the flying camera, the places, the Devourer front.
4. Critic as a playtester, then fixes, then the earlier full-vision list (sectors, bosses, rooms...).

## Ethan's answers to the overview questions (17 Dec)
- **The goal (decided):** find a new home. The crew found this old spaceship and are trying to reach
  the end of the galaxy, where a safe planet waits: the one they've seen in their dreams. Told without
  words: the dream planet glows faintly at the far end of the galaxy map and in the lobby/loading
  dream, and gets a little clearer each sector. Winning = landing on it. The Devourer is what's
  chasing everyone out of the old galaxy.
- **The pilot:** dodges hazards and gets close to alien ships and things as they come, like a real
  chase. The pilot always has something to do; flying is never just cruising.
- **Leaving the ship:** maybe, for some things (to explore later, not core yet).
- **One more run:** comes from every run being different. But the moment-to-moment play has to be
  fun first; variety doesn't rescue dull mechanics.
- **Difficulty:** not easy. It should take constant effort, or it gets boring. Never brutal or unfair.
- **Ship growth:** free-form (for now).
- **Run length (decided 18 Dec):** more 2-minute stretches, not fewer 6–8 minute ones.

## Making sense of it (Ethan, 20 Dec)
Ethan: "everything was just handed to you, nothing was explained, and none of the objects made much
sense. What kept the ship going and what caused me to beat a stage didn't make sense at all." Also:
guns could be placed where they couldn't reach enemies. He wants an intro cutscene, a character select
for everyone, a very short story, and more ideas of objectives.

**The wordless rule is dropped.** Icons stay, but every thing has a name, every goal is written out, and
every reward says what it was for. Words are short and plain. No lore, no jokes, no paragraphs.

### One rule that explains the ship
**The Hearth is the fire in the middle of the ship (the Core). Work feeds it. It does two things:**
1. **It flies the ship.** Fed, she runs at full speed; left to go cold, she slows (`ship.heat`).
2. **It charges the jump.** Charge full + at the gate + pull the lever = you got away.

The same three steps win every stretch: **feed the Hearth, reach the gate, pull the lever**. The dark
(the Devourer) is why you can't stay. The hull is why you must fix things. The last stretch swaps the
gate for the Moth: the Hearth's beam is what hurts her.

### Jobs (objectives)
Each stretch after the first also has one **job**, shown at the fork before you choose, with its reward:
| Job | What you do |
|---|---|
| rescue | bring drifting people aboard |
| hunt | shoot down raiders |
| salvage | haul cargo aboard |
| mine | break open ore rocks |
| outrun | jump before the dark gets close (a short clock) |
| catch | hook loose scrap with the hatch |

Jobs are never needed to jump. They are how the ship grows: **the job's reward is the only free thing at
the next break** (a room, gun, hatch, part, repair or scrap). Everything else on the pad costs scrap.
Nothing is just handed over any more.

### Guns
- Guns swing wider, and the arc is drawn while you place one, so a bad spot looks bad.
- Raiders don't park where no gun can reach them.

### The opening
Title scene -> **pick your character** (everyone, on their own phone or controller) -> a short story with
the crew you picked (the dream, the dark, the old ship, the fire) -> the ship, with one-time tips as each
thing first matters. Holding the button skips any of it.

## 22 December: one room, then pick one at every stop

Ethan: start "in a single room, kind of crappy spaceship", grow it with whole rooms, and debate which
one to take; no strange little corners. So the starting hull is one plain rectangle (5 or 7 tiles wide,
9 or 11 long, by crew size), rooms bolt on one at a time on a fixed grid, and every break offers two of
them (three at a port), free, of which one can be kept. Rooms are no longer sold or added in mirrored
pairs. The story and its scenes are in [story.md](story.md).

## 22 December, later: a calmer picture, a fairer loss, helper arms

Ethan: too much on screen; every ship should be a cockpit plus a base room that grows back from there; the
floor is distracting and doesn't say where things go; inside walls look ugly beside things; losing should
feel like "time to try again"; and some of the automation got lost.

- **Shape.** Cockpit at the front, base room behind it, rooms at the sides and back (`sim/hull.ts`). No inside
  walls. This replaces the one plain rectangle above.
- **Floor.** Flat, two close shades, a quiet tint per room. While someone carries a thing, every square it fits
  on is green.
- **Nothing on board that you didn't put there.** Gone: cargo rail, extra rings and badges, hull clutter, the
  dark's dial (the route bar shows it), the recap card. Far-off junk isn't drawn until it's near.
- **Faces** are flat paint: light never changes the eyes.
- **Helper arms** (`sim/arms.ts`): sold from the second break. One works whatever touches its square
  (loads and fires a gun, works a hatch, turns the crank, hands out snacks), one job at a time, at half a person's
  speed and power. A power socket beside it brings it up to full speed. Like PlateUp's grabbers, where you put
  it is the whole trick.
- **Losing.** Fixing damage mends a little hull, so a crew that keeps up can recover. A rock about to hit wears a
  red ring. The end card names what broke us, says one thing to try, and leaves the next ship a gift: scrap, a
  helper arm further in, both near the end.

**Still missing next to PlateUp:** nothing makes a run harder by the crew's own choice, and nothing is unlocked
for good.

## 22 December, latest: defend the fire (waves, twists, random events, a closer camera)

- **Why Mother Moth is the last fight.** The Hearth is the brightest thing in the dark, and moths go
  to light. Little moths come for it in waves all run long. Her shadow passes over in stretch 2 and
  again near the end. She's their mother, and she's been following the fire the whole way.
- **Waves (from Bloons).** One in stretch 1, two or three after that. A warning shows which side
  they're coming from. Pale ones are small, orange ones tougher, big dark ones burst into small ones.
  A moth that reaches the hull bites once and is gone; tougher ones bite harder. Stop them all for
  extra scrap. (`sim/waves.ts`)
- **Firepower you can see.** Put a gun on a gun and it grows: one barrel, two, three. In a break a
  badge sits on each side the next moths will come from, and its ring fills as the guns covering that
  side get strong enough (`sideReady`). So before every stretch there's a real question: move the
  guns, join them, or buy another? In bot games a bare side lets about 43% of its moths through and
  a well covered one about 15%.
- **Mother Moth calls her young twice** in her fight, so what you learned on the way still counts.
- **Twists (from PlateUp's cards).** After stretches 2, 4 and 6 the crew leans toward one of two
  cards: something gets harder for the rest of the run, and it pays a gun, an arm, a room, a part,
  scrap or a thicker hull. (`sim/twists.ts`)
- **Random events.** At most one a stretch: lost post to hook, shooting stars, a tailwind, tipping
  gravity, a Hearth hiccup, the great shadow. (`sim/happenings.ts`)
- **Camera.** The ship fills most of the screen. What's further off is a mark at the screen's edge,
  and the crew are drawn a little bigger as the ship grows.
- **The end.** No card and no sad face: the wreck itself with whatever broke it still circling, the crew
  safe in their pods, how far we got, one thing to
  do next time, and what's saved for the next ship.
- **Rocks** come less often and hit softer, so the waves are the main danger.

## 22 December: things to find between runs

- **Every run counts, won or lost.** Each stretch flown is a step; getting home is worth two more.
  The end screen shows the steps to the next find. In order: the Dart (4 steps), scatter guns (10),
  the Hauler (17), rare parts (25), the Tinker (33), mortars (42), the Gunship (51). A run is 8
  stretches, so the first few runs each open about one thing. (`src/game/saved.ts`)
- **Five ships, each good at one thing and bad at one.** Dart: faster, thinner hull. Hauler: much
  thicker hull, slower. Tinker: starts with a helper arm, guns hold fewer shells. Gunship: starts with
  a gun room, bigger swarms. (`src/game/sim/ships.ts`)
- **Winning opens a harder trip**, up to trip 5: each starts with one more twist already on, and
  12% more moths. In 24 bot games each (four aboard, the Barge, basic guns) trips 2 to 5 were won 83%,
  63%, 71% and 42% of the time; the five ships on trip 1, 81 to 94% (16 games each). A flag on each ship shows the hardest trip it has come home from.
- **Which ship?** After everyone's ready, if there's a choice, the crew pick the ship and the trip
  with the real ship in the middle of the screen. Nobody sees it before there's something to choose.
- Saved in the browser on the computer that runs the game, and only for runs with real people in them.
  For reviews, `&open=60&trips=3` pretends without saving.

## 23 December: a machine in every room

Ethan: "Fill the back rooms." By the end of a run a grown ship was mostly empty floor and everyone stood
round the fire.

- **One big machine per room, one rule** (`src/game/sim/machines.ts`): hold the button beside it to wind it
  up, and it does its room's job by itself until it runs down. Gun room: its guns fire themselves.
  Magazine: fills the emptiest gun. Airlock: its hatches work themselves. Workshop: fixes damage anywhere.
  Engine room: a faster ship. Bunk room: everyone's quicker. Lookout: moths come slower.
- **A ring of light shows what's left.** Once it's empty the handle hangs down and flashes; an arrow comes
  only when there's a job waiting for it. Every stretch starts with them wound, some more than
  others, so they don't all stop at once.
- **Helper arms** beside a machine keep it wound, so a well laid out ship runs itself.
- **Upkeep fits the crew:** about 2.5 seconds of winding lasts 45 seconds with two aboard, 32 with four and
  26 with six or more.
- **The moths got heavier** from stretch 3 on (a third more by stretch 7), since a grown ship can do more.
- In bot games, 84% of 128 first trips were won (79% before), and 79%, 92%, 58% and 38% of trips 2 to 5
  (24 each, four aboard).
- Empty part slots only show in breaks now; in flight there's nothing to do with them.

## 23 December, later: spread out

Ethan: "Spread them out." A big crew's starting boxes held every gun and hatch they'd need, so all of them
went into the first room and people stayed there all run.

- **The first room starts emptier.** The starting boxes hold one gun and one hatch, up to three of each kind
  for eight aboard. The rest come inside the rooms you add, free, until a crew has its full set
  (`stillToCome` in `sim/build.ts`).
- **Spare ones can move.** At a stop, any placed thing can be picked up and moved; once there's a bare room
  and the front is crowded, a tip says so (once).
- In bot games, in the later stretches, crews of six to eight spend 35 to 43% of their time in the added
  rooms (15 to 23% before). For two it hardly changes: one flies, one does the rest.
- 82% of 128 first trips were won (84% before; within luck). Clumsy bots won 70% (80% before), so watch that
  one with real players. Trips 1 to 5: 75%, 83%, 67%, 67%, 25% (12 each, four aboard).
