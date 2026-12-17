# Hearthship: game design document

*Draft 1, 16 Dec 2026. Nothing here is built yet.*

> **Get home before the Devourer eats the galaxy.**
> A couch co-op roguelite for 2–8 players. Your phones are the controllers: everyone runs around one rickety spaceship, PlateUp-style, and the TV shows it all. Every job you do makes power. The parts bolted along the ship's power line boost it. Fill the jump drive and jump before the dark catches you.

---

## Decisions so far

**Rethink after the first family playtest (Ethan and his dad, 17 Dec).** The first slice "wasn't near good enough": too brutal (fires needing two people, tons of them), nothing very clear, no sense of adventure, and the ship full of clutter nobody put down. These new decisions outrank older ones below where they disagree:

- **Fun and exciting first, then hard.** Still a roguelite, but forgiving: problems scale to the crew (about one at a time per player), every fire is a one-person job, damage is light, and the first stop of a run is calm so you learn by doing. Difficulty comes from choices and the Devourer, not from a pile-up of chores.
- **A bare ship you fill yourselves, like PlateUp.** The ship starts nearly empty: floor, walls, the Core and the helm. Everything else (guns, crank, crates, sockets, beds) is bought and **placed by the crew**, and can be carried and moved. Nothing on board that you didn't put there; no decorative clutter.
- **Steering and exploring are the adventure.** Each stop is a small star system you fly around. Someone takes the helm and flies the ship (it stays upright and drifts in the stick's direction, so the interior never turns), while the camera follows. Places to visit show up in the system, and the crew decides where to go before the Devourer arrives.
- **Events, not stories.** Things you meet are mechanical encounters with clear rules (a distress pod to tow in, a comet trail to catch scrap from, pirates who chase you, a space whale that gives power if you fly alongside), not written scenes or AI-written text.
- **An iPhone controller app.** Phones join through a real app (first through Expo Go, no install of our own), for solid touch and real haptics instead of a finicky web page. The web controller stays as a fallback, and real game controllers plugged into the PC work too.

- **Name: Hearthship.** Your tiny ship is your hearth, your little home in the dark. (Chosen 16 Dec 2026, earlier placeholder "Hullabaloo". A quick search found no game with this name; a proper trademark check comes before launch.)
- **Format:** a PC (or laptop) plugged into the TV runs the game, and phones are the controllers. Join with a room code or QR. (Now through a controller app; see the rethink above.) 2–8 players, and bots can fill empty spots in the crew.
- **Genre:** a roguelite first and a party game second. Runs last about 35 minutes over 4 sectors and can really fail.
- **Hard on purpose.** A family's first runs end early. Blueprints carried home make each run go further, and the first win comes after several runs (§13).
- **Tone:** cozy and funny in the light, truly spooky in the dark. A slow, suspenseful start (§1).
- **Great at 2 players.** Only 2–3 stations matter at any moment. The rest run themselves or can be automated, and anyone can run to anything.
- **Controller play, PlateUp-style (Ethan, 16 Dec):** there are no seats. Every phone is the same two-thumb controller, held sideways: a stick to move and one big button to grab, use and hold. Anyone can use any station, and stations need things carried to them (shells, power cells, patches, snacks), so a crew splits the work by itself the way PlateUp's cooks do. This replaces the earlier "no joystick, tap a room" plan and the per-station phone screens.
- **Runs locally:** the game runs on the PC at the TV, and phones talk to it straight over the home Wi-Fi. No game server sits between your thumb and the screen ([tech.md §5](tech.md)).
- **Power you can see (Ethan, 16 Dec):** every job sends power to the Core. The Core sends it up the ship's power line in **surges**, and the parts bolted on the line boost each surge in order (Balatro underneath). The TV shows the surge swelling and the jump gauge leaping, **never math or point pop-ups**. One currency (scrap), one goal (fill the jump drive), one threat (the Devourer).
- **No slow votes.** Shopping is simultaneous: anyone points at an item and holds to buy (Ethan, 16 Dec), with an optional one-phone "Quartermaster" family setting. Route choice is a 10-second tug-of-war.
- **Missing a jump target costs hull (Ethan, 16 Dec):** the Devourer takes a bite out of the hull and you jump anyway. The run ends only when the hull hits 0 or a boss beats you (§6.5).
- **Solo is allowed (Ethan, 16 Dec):** 1 player plus bots works, but the game is tuned for 2 or more, so solo is a little less fair.
- **Run length (Ethan, 16 Dec):** about 32–38 minutes over 4 sectors, with a 2-sector short trip (about 18 minutes) from day one.
- **Built from parts:** planets, galaxies, aliens, bosses and NPC lines are all generated. The humor comes from systems colliding, not hand-written jokes.
- **One dispatcher voice**, sparse and recorded. Everyone else babbles in generated gibberish.
- **Bosses** are built from parts, use every role, have readable tells, never use mash buttons, and must pass a "nobody idle" simulation check.
- **Tuned by simulation:** a deterministic, seeded sim runs both the game and thousands of headless bot runs.
- **Look:** really polished, fairly detailed and stylized, **far above Yap Trap**, and chosen above all for how well it fits procedural parts, darkness and lamp light. There is a testable visual bar ([tech.md §3](tech.md)). Of the 3 mocked-up directions, Ethan picked the **inked storybook** look **in top-down 3D** (16 Dec): an angled camera like PlateUp, cel shading, ink outlines, paper grain. **Clean over busy:** rooms hold only what you use, and the detail comes from light, shadow and line, not from props.
- **Clean screens:** no subheadings, labels or explanatory text on the TV. During play the TV shows only two readouts, the Devourer timer and the jump gauge, plus the room code in a corner while people can still join. **No numbers during play:** icons and the world itself do the talking.
- **View:** close and top-down, like PlateUp. The whole ship fills the TV with its roof off, always facing up, and the action comes to the ship. The galaxy map is only a quick overview (§3.1).
- **The ship grows** during a run. It starts as a janky two-room wreck, and the point of a run is to keep it alive and keep expanding it: new rooms, engines, lamps, armor and weapons (§3.3–3.4). The variety lives in the planets, the terrain, the events, the ship and the crew (§3.2).
- **Your journey.** You name your ship and make your own characters (saved on your phone). Everything else is generated under strict no-jank rules, so no two journeys are the same, and each one is kept in the Logbook (§9.7–9.8, §13).
- **Engine (Ethan: "try it for now"):** TypeScript in the browser, the same codebase for phones, one shared deterministic simulation. The TV renders in 3D with Three.js (the early 2D mockups used PixiJS). Godot stays the fallback ([tech.md §1–2](tech.md)).
- **Host hardware:** the game targets a PC or laptop driving the TV (HDMI or casting). It is **not** held back to fit Fire Stick-class devices.
- **Checked against PlateUp, Balatro and Jackbox** ([benchmarks.md](benchmarks.md)). Every feature must feed power, scrap, the Devourer or the crew.
- **Order of work:** concept approval, then art mockups, then voice samples, then a grey-box prototype, then the full build.
- **Separate from Yap Trap.** Nothing is based on it: no code, art, look, names, tech choices or hosting. Never hosted on ethanstirnemann.com.

---

## 1. The goal and the feel

The galaxy map is a long strip: **your ship on the left, Home on the right, and the Devourer's darkness creeping in from the left edge.** It's only an overview, flashed up for a few seconds after each jump. You play in the close-up ship view (§3.1). Each node on the map is a star system. At each one you must fill the jump drive before the Devourer arrives, then jump. Targets rise every stop, like Balatro's blinds. Four sectors, each ending in a boss. Beat the final run to Home and you win.

- **You lose** when the hull hits 0 (a dramatic wreck) or when you fail a boss.
- **You win** when you reach Home. Endless mode carries on past it.

**Cozy and funny in the light, truly scary in the dark.**
- **The light** is the crew's little ship, babbling passengers, warm ports and systems colliding in funny ways.
- **The dark** is the Devourer, and it isn't cute. You hear it before you see it: the music thins, stars go out one by one at the edge of the screen, the hull creaks. The fear comes from darkness, sound and what you can't quite see, never from gore.
- **The slow start is the suspense.** A run begins in a sputtering wreck with one lamp. The first stops are quiet and lonely: a drifting pod, a dead moon, a tapping on the hull from somewhere outside the light. The galaxy gets louder as the ship grows.
- **Light is a resource.** Outside the lamps' reach, things are only shapes. Carrying a power cell to the Lamps socket lets you see further, lights fail when the ship is hit, and rooms that go dark show only what someone's head lamp reaches.
- **Real dread at the top:** derelicts with no crew, signals that sound wrong, bosses that show up as a shape in the dark long before the light reaches them.
- A **Less spooky** setting softens sounds and darkness for small children.

**It's hard, on purpose.** A family's first runs end in the first or second sector. Every run brings something home (§13), and reaching Home for the first time should feel earned, typically after 6–10 runs.

---

## 2. The first five minutes

### 2-player run: Mia (9) and her dad, their first run

| Time | TV | Phones |
|---|---|---|
| 0:00 | Title, a big room code and QR. | Both scan. Mia makes her character: a pink suit, a long scarf, a high little babble. Dad taps the dice. |
| 0:40 | **The Junkyard.** Two characters climb out of a scrap heap next to a wreck: two rooms, mismatched panels, tape, one lamp. The radio crackles with the dispatcher's only line: "…anyone out there? Something's eating the stars. Come home." | Mia joined first, so hers is the Captain phone. She names the ship *Biscuit*. |
| 1:00 | The engine coughs three times and catches. *Biscuit* lurches into the dark. The galaxy map flashes for 3 s: the darkness at its left edge is already close. | — |
| 1:10 | **Stop 1: a dead moon.** Quiet. One cargo pod drifts at the edge of the lamp's light. The jump gauge's length shows how much power this stop needs, and the Devourer timer begins its sweep. | Dad runs to the wheel and steers toward the pod. Mia heads for the Hold. |
| 1:25 | Mia opens the hatch and hauls the crate in, and a green cube of power flies to the Core. The reactor needle slips with a clunk. | Mia leans on the crank (holds the button), the needle swings back into the green, and a teal bead joins the cube. |
| 1:30 | **Surge 1.** Power races up the line past two empty sockets. The jump gauge barely moves. | — |
| 1:45 | The lamp flickers. *Tap. Tap.* Something on the hull, outside the light. | Both phones buzz once. "What was that?" |
| 1:50 | A hull-leech, a fat legless space eel, swims into the light and clamps its round sucker mouth onto the cockpit wall. | Mia runs to the nose gun in the Cockpit and takes it: her stick aims, holding the button fires, and every hit knocks a gold diamond of power loose. A breach opens and Dad welds it: an orange bead. |
| 2:10 | Four colors of power now, and the jump gauge fills. The lever's knob starts to glow. At the left edge of the screen, stars go out one by one, and the music thins to a single note. | — |
| 2:20 | They jump. Scrap clinks into the Hold. | — |
| 2:30 | **Hyperspace.** A shelf of 3 items. | The shelf is on the TV. Mia steers her pointer to *Gun Oil* and holds the button to buy it. It bolts into the first socket. |
| 2:50 | **Fork.** Two lanes open ahead: a port, and a distress signal. | Tug-of-war: Dad pulls toward the port, Mia pulls harder toward the signal. The signal wins. |
| 3:00 | **The signal:** a dark derelict ferry. Its only light is one window, where a small alien waves. Something large drifts behind the wreck, just a shape. | Dad holds the ship alongside. Mia holds the hatch open and the alien waddles in. It sits on a crate in the Hold, trembling (*Fire-Shy*). |
| 3:40 | The shape moves. A long, low sound. For a moment the lamp catches one huge eye. | The Core fills. "Go, go, go!" |
| 4:00 | They jump as it lunges, and its jaws close on empty space. A dent stays on the hull for the rest of the run. The passenger babbles with relief. | — |
| 4:20 | **A port:** warm, noisy and untimed. They drop off the passenger (she tips) and get their first Refit, a new room. | Mia wants a **Gun Room**, Dad wants a **Cargo Bay**. The Gun Room wins, and Mia steers it onto the left socket. *Biscuit* grows, and the camera eases back a little. |
| 5:00 | Ready-up, and on into the dark. | — |

### 6-player run: a family of six on their fifth run (Grandma, two parents, kids aged 6, 9 and 12)

| Time | What happens |
|---|---|
| 0:00–0:40 | Six phones join. Four already have saved characters, and the 6-year-old changes the color of her frog hat. Junkyard upgrades from earlier runs show: the wreck starts with 3 rooms (a bigger crew starts bigger) and the brighter lamp they brought home last time. Grandma names the ship *Pudding*. |
| 0:50 | Six characters in three tiny rooms: they bump and squeeze past each other. An asteroid field. Mom takes the helm, the 12-year-old the nose gun, the 9-year-old the Gun Room. Grandma takes the Core, Dad the cargo, and the 6-year-old is "Fire Chief". |
| 1:00 | Grandma carries a power cell to the lamps, so the rocks show up earlier. When a swarm comes into view she runs it over to the guns. Her Tune power adds a fifth color, and she sends the surge early: five strands braid up the line and the gauge leaps past halfway. |
| 1:30 | They stay greedy for overkill. Grandma: "Leave!" A rock hits, and the Hold's lights die. The 6-year-old runs in with her head lamp, finds the fire and puts it out. They leave. |
| 1:50 | Hyperspace: four faces on two items. The 12-year-old hold-buys *Busy Bee* (a big boost when everyone made power), and suddenly the whole family makes sure the 6-year-old always has a job. |
| 2:10 | Tug-of-war with six fingers. The ship's nose swings back and forth and lands on the *derelict* lane. |
| 2:30 | **Derelict.** Mom holds the ship alongside. Dad and the 9-year-old board, in the dark except for their head lamps. The TV shows the wreck's inside in a corner, lit only by their head lamps. Every door needs one of them on the lever while the other goes through. They have to talk. Behind the scratched door: a **blueprint** to keep forever, and something that follows them back. |
| 3:40 | The something is in the vents. It pops out in a different room each time, and the crew chases it with a lamp while the guns fend off scavengers. |
| 4:20 | A two-person job: the 12-year-old harpoons a whole room off the wreck and the 6-year-old reels it in by holding the winch. A salvaged **Lounge**, bolted on in the middle of a stop. |
| 5:00 | The Logbook will remember: *Pudding found a Lounge in a wreck.* |

## 3. The ship and its stations

### 3.1 What the TV shows: close, top-down, the whole ship

The ship view is how you play, so it has to feel close, not like a zoomed-out space map.

- **Top-down, roof off.** It's like looking into a dollhouse from above: the whole interior is visible, characters stand upright, and they're big enough to read from the couch (about 1/15 of the screen's height on the starting wreck). The scale is PlateUp's, not a strategy map's.
- **The ship always faces up the screen,** and space streams down past it. Rooms never move, so players learn the layout over runs, and the stick's directions always match the TV.
- **The ship fills the screen.** The ring of space around it is where things arrive: pirates pull alongside, creatures latch onto the hull, asteroids slam into walls, passenger shuttles dock at the airlock.
- **The action comes to the ship.** Everything that matters happens within about one ship-length of the hull. A far-off threat shows first as a marker at the screen edge, then closes in. **Bosses are bigger than the screen:** a tentacle reaching across the ship, an eye filling a corner, the harbor's cranes reaching in from off-screen.
- **One shared camera, gently dynamic.** No split screen. It frames the crew and the active threats:
  - With 2 players in neighboring rooms, it pushes in close.
  - When the crew spreads out or a boss arrives, it eases out, but never further than the whole ship plus its ring of space.
  - The ship grows during a run (§3.4), so early stops feel very close and the camera eases out as the ship gets bigger.
  - It never cuts a player off the screen, moves slowly, and has a "fixed camera" setting.
- **You can always find yourself:** a floor ring in your color, and a quick tap of the small Shout button makes your character hop and babble. The TV is the only view; phones are controllers.
- **Camera beats** for big moments only: a push-in of 1.5 s or less on a huge surge, a boss entrance or the wreck. Never during a tell.
- **Choosing a route happens in this view:** 2–3 glowing jump lanes open ahead of the ship, each with its stop icon, and the tug-of-war steers the ship into one (§7.2).

### 3.2 Where the variety shows

The camera stays put, so the variety comes from everything around and inside it:

- **Each stop is a place.** The stop's planet slides past below or beside the ship, huge and slowly turning: rings crossing the screen, moons, storms, city lights on its night side. The planet also shapes the stop: a lava world means more fires, an ocean world means wet passengers (§9.1).
- **Terrain to fly through:** asteroid belts, ring debris, nebula banks that hide threats until they're close, the glowing edge of an atmosphere, station docks, megastructures, herds of space whales. All built from parts and shaped by the stop type.
- **Arrivals:** every stop opens with a 2-second arrival: the planet rises into view, then the first threat or dock comes in.
- **The ship** grows and changes all run (§3.4) and carries its scars (§9.6).
- **The crew** are each player's own character (§9.7).

### 3.3 The starting wreck

```
              ▲ always faces up
         ┌────────────┐
    [+]  │  COCKPIT   │  [+]      helm · nose gun
         ├────────────┤
    [+]  │    HOLD    │  [+]      core · engine crank · cargo · hatch
         └────────────┘
               [+]
   [+] = sockets where new rooms bolt on
```

- **Every run starts in a wreck from the Junkyard:** two rooms, mismatched panels, tape, one lamp, 60 hull, 2 power cells and 2 part sockets.
- **Old-ship trouble:** the engine stalls, pipes burst, the hatch sticks, the lamp flickers. Each is a quick fix and a little power, and part of the creepy quiet of the early stops.
- **Cramped on purpose.** With 2 players it feels close. With 6 it's a comedy of bumping.
- **Stations live in rooms.** On the wreck, the Cockpit holds the helm and the nose gun, and the Hold holds the Core (with its crank and the jump lever), the crates, the power-cell sockets and the hatch. New rooms give a station its own space and a better version: a Gun Room with a real turret, an Engine Room with a reactor instead of a crank (no drift).
- **The power line** runs down the middle of the ship from the Core to the jump drive in the Cockpit. Every room you add makes it longer: +1 part socket per room, up to 8. Parts sit on the line where everyone can see them, and during a surge they light up one after another. The only bar on the TV is the jump gauge.
- **Bigger crews start a little bigger** (§3.7), and every extra starting room is just as janky.
- **Jank in the story, never in the rendering.** The wreck looks old and patched, but it's drawn with the same polish as everything else.

### 3.4 The ship grows during a run

The point of a run is to keep the wreck alive and keep it growing. You start in two rooms and, if you get far, finish in a big, fast, armored, well-lit ship that shows the story of the journey.

| Growth | Where you get it | Effect | How it looks |
|---|---|---|---|
| **Rooms** | A Refit at ports, a free pick of 3 after each boss, or **salvaged from a derelict** (harpoon a room and reel it in) | **Gun Room** (a real turret) · **Engine Room** (a reactor: +2 power cells) · **Cargo Bay** · **Airlock** (away team, faster boarding) · **Bridge** (better helm, sees further) · **Lounge** (passenger seats: +50% patience) · **Med Bay** · **Workshop** (3 scrap → a Gadget, once per stop) · **Observatory** (shows the next 2 stops and hidden lanes) | The hull grows outward and the camera eases back |
| **Engines** | Refit, up to 3 levels | Faster: +5 s of Devourer time at every stop per level | Bigger engines, longer exhaust trails |
| **Lamps** | Refit or shop | See further into the dark: threats show up earlier | A wider, warmer light |
| **Armor** | Refit or shop | +25 max hull per plate | Plates bolted on the outside |
| **Weapons** | Shop | The nose gun, then one turret per Gun Room, upgraded I → III | New guns on the hull |
| **Parts** | Shop | Jump-drive power (§6) | Gadgets and lights along the power line |

- **You choose where rooms go.** When a room arrives, the crew drags it onto an open socket: the Lounge next to the Airlock, the Cargo Bay next to the gun that eats ammo. At ports two rooms can be swapped. It's PlateUp's layout puzzle, in small doses.
- **It always looks like one ship.** The hull outline is rebuilt around the rooms each time, with matching trims and paint (§9.6). Never a pile of boxes.
- **Limits:** about 12 rooms. At its widest, the camera still shows characters at a readable size.
- **Small can win.** More rooms means more to cover, so a 2-player crew might stay compact on purpose and lean on automation.

### 3.5 Stations and jobs

**Anyone can use anything.** Walk up to a station and tap the button to take it: your stick and button now drive it. Tap again or walk away to let go. Stations need things carried to them, so work flows around the ship like food through PlateUp's kitchen, and a crew splits it up without anyone assigning seats.

| Station | Take it, then… | Needs carried to it | Unattended (no one there) | Automation part | Hot during |
|---|---|---|---|---|---|
| **Helm** (the wheel) | Stick steers the ship (it has weight). Hold the button to burn and dodge. | — | Holds course, doesn't dodge. | *Autopilot*: dodges big, obvious hazards about half the time. | Combat, hazards, docking, bosses |
| **Guns** (the nose gun, a Gun Room turret) | Stick aims, hold the button to fire. | Shell boxes from the ammo crate when the gun runs dry. | Silent. | *Auto-Turret*: fires at the nearest target at 40% rate and makes no power. | Combat, bosses |
| **Crank** (next to the Core) | Hold the button to crank: the reactor needle swings back into the green and makes Tune power. | — | The needle drifts; after 40 s a power cell goes dark. | *Governor*: no drift. | Always a little, more in ion storms |
| **Core** | Hold the button to send the surge now, or leave it to bank (up to 25 s). It surges by itself every 15 s. | Beads of power fly to it by themselves. | Auto-surges every 15 s. | none; the auto-surge is the baseline | Bosses (weak-point windows), big builds |
| **Jump lever** | Hold the button to pull. Only lights up once the gauge is full. | — | Waits. The helm can pull it too. | — | The end of every stop |
| **Power sockets** (Guns, Shields, Engines, Lamps) | Grab a glowing **power cell** from one socket and carry it to another. 2 cells on the wreck. | Power cells. | Keeps the last layout. | — | Power shifts, ion storms, bosses |
| **Crates** | Hold the button to crack one open: salvage becomes Delivery power. Or grab a shell box for a gun. | New crates through the hatch. | — | *Conveyor*: slowly carries shells to the guns. | Ammo weapons, derelicts |
| **Hatch / Airlock** | Hold the button to open it while docked; passengers and floating scrap come in. | — | Closed. | *Grab-Arm*: catches scrap that drifts close. | Ferries, derelicts, comets |
| **Lounge** (bolt-on) | Grab a snack, blanket or record from the shelf and carry it to the passenger who wants it. | Snacks, blankets, records. | Patience drains. | *Snack-Bot*: serves one need every 10 s. | Ferry runs |
| **Anywhere: repairs** | Fire: hold the button and sweep the stick across the flames. Breach: carry a patch plate from the patch bin, then hold the button and follow the weld line with the stick. Short: hold the button. | Patch plates. | Fires spread every 8 s. Breaches leak 1 hull per second. | *Patch Drone*: fixes at half speed, and its repairs make half power. | Whenever something gets hit |

- **No mashing anywhere.** Jobs are holds, holds with a sweep, or carrying something somewhere.
- **Carrying slows you a little** (by 20%), and you can only carry one thing. That's what makes crews hand things off.

### 3.6 The heat rule (why 2 players works)

- **Heat** is how much a station matters right now. Hot rooms glow on the TV.
- The **director** keeps hot stations at about *humans + 1*: never 6 crises for 2 people, never 1 crisis for 6.
- **Automation keeps you alive, but only people make full power.** Unattended or automated stations make little or none. Two players with good automation survive. Two players who keep moving to whatever's hot jump sooner.
- Automation parts take sockets on the power line, so each one replaces a power part. With a small crew that trade is the interesting part of the build.

### 3.7 Scaling from 2 to 8, and bots

| Crew | Ship changes | Director |
|---|---|---|
| 2–3 | The two-room wreck. Fewer, tougher enemies. | 2–3 hot stations, events every ~8 s |
| 4–5 | Starts with a third junk room (a Gun Room). | 3–4 hot, ~6 s |
| 6–8 | Starts with a Gun Room and a junk Lounge. More passengers per ferry, more frequent two-person jobs, larger boss attack sets. | 4–8 hot, ~4–5 s |

- **Bots** are visible crew robots, set per slot (Easy / Normal / Hard). They act only through the same intents a phone sends, so they can't cheat.
- By default bots **don't take part** in route tug-of-war or shopping. Humans steer the run.
- If a phone disconnects, a bot takes over that character until the player rejoins, with their character and color kept.
- **Crew size** in the lobby sets humans plus bots, up to 8. There is no minimum number of bots.

---

## 4. The phone controller

**Held sideways, two thumbs, the same for everyone.**

```
 ┌───────────────────────────────────────────────┐
 │  (timer)━━━━━━ jump gauge ━━━━━◇      [shout] │
 │                                               │
 │     ╭───╮          ( you )          ╭─────╮   │
 │     │ ● │  stick   holding: ▣       │  ✋  │   │
 │     ╰───╯                           ╰─────╯   │
 └───────────────────────────────────────────────┘
   left thumb: move, or steer/aim     right thumb: grab · use · hold
```

- **Landscape only.** On Android, tapping Join goes fullscreen and locks the screen sideways. iPhone browsers can't lock orientation, so while the phone is upright the page shows only a picture of a phone turning (and a hint about rotation lock), and the controls appear once it's turned.
- **Left thumb: a floating stick.** It appears wherever your thumb lands on the left half, so there is no small target to find. It moves your character; at a station it steers, aims or sweeps.
- **Right thumb: one big button.** Tap to grab, drop or take a station; hold to work. Its icon always shows what it will do right now (a hand, a crate, a crosshair, a wheel, a crank, a lightning bolt, the lever), so nobody reads anything.
- **Shout:** a small button in the corner. Your character hops and babbles on the TV. It's how you find yourself and how you call for help without words.
- **The screen in the middle** shows only your character in its color, what you're holding, and the Devourer timer and jump gauge. You never need to look down during play.
- **Instant feel:** the button presses in and the phone buzzes the moment you touch it, before the TV catches up. (iPhone browsers don't allow vibration, so on iPhones the press, a flash and a click sound carry it, and the desktop host app may add buzzing later.) Long buzz when the ship is hit, a tick when you pick something up.
- **Between stops** the same controller drives the TV: a pointer for the shop (hold to buy), the stick for the route tug-of-war, the character maker in the lobby.
- **Lag-proof:** phones send *intents* only: the stick vector 60 times a second and button down/up, never positions. Characters accelerate a little, aim assist helps, and jobs are holds, so 50–100 ms from thumb to TV feels fine. A lobby check warns about bad Wi-Fi.

**Two-person jobs** (always telegraphed with a "2" badge): docking (the helm holds steady while someone opens the hatch), harpoon towing (one fires, one holds the winch), big breaches (one holds the plate while the other welds), boss weak points (one opens it, one fires into it), and grabs on the hull (the helm burns the engines while the crew cuts free).

---

## 5. Weapons

Weapons mount on hardpoints (Left, Right, and later Nose). Each one changes the ship's silhouette. Each weapon upgrades I → II → III by buying it again.

| Weapon | Feel | Power pattern |
|---|---|---|
| **Peashooter** (start) | Fast, weak, unlimited ammo | Lots of small Hits |
| **Harpoon** | Skillshot, then tow or reel | Hits plus Deliveries (whatever it tows in) |
| **Mines** | Area denial, needs ammo | Bursts of Hits, needs Cargo |
| **Chain Lightning** | Charge and release, chains between targets | One Hit per target it jumps to |
| **Flak Bloom** | Short range, a wide cone | Hits; also clears debris |
| **Tractor Beam** | Pull and hold targets | Deliveries from captured salvage |
| **Saw Prow** (nose) | The helm rams | Turns the helm into a Hit source |
| **Mirror Lance** | A slow beam that bounces off shields | Big single Hits, rewards angles |

---

## 6. Powering the jump drive

The goal at every stop is simple: **fill the jump drive before the Devourer arrives, then jump.** Everything the crew does makes power, and the parts bolted onto the ship decide how much of it reaches the drive. Underneath it works like Balatro (a hand of different things, run through jokers in order), but **the TV never shows math.** You see power moving through your ship.

### 6.1 Power

Every useful job sends a bead of **power** into the Core. Its color and its shape say what made it (Hit a gold diamond, Tune a teal sphere, Delivery a green cube, Repair an orange star, Dodge a sky-blue ring, Catch a white shard, Clutch a striped heart), so a glance at the Core shows who's been busy, even for colorblind players.

| Power | Made by | Color | Base value (internal) |
|---|---|---|---|
| **Hit** | A weapon hitting an enemy | Gold | 2 (a kill gives +8) |
| **Dodge** | The helm narrowly missing a shot or rock | Sky blue | 6 |
| **Repair** | A fire out, a breach welded, a short fixed | Orange | 10 |
| **Delivery** | Ammo loaded, a passenger served, salvage brought aboard | Green | 8 (a happy drop-off gives 20) |
| **Tune** | The reactor needle brought back into the green | Teal | 6 |
| **Catch** | Floating scrap grabbed at the airlock | White | 5 |
| **Clutch** | Finishing a two-person job | All colors, as a heart | 15 |

### 6.2 Surges

The Core fills up and glows brighter. Every **15 s**, or whenever the Core operator chooses (from right away up to 25 s), it sends a **surge** up the **power line** to the jump drive in the cockpit.

1. **Mixed power surges harder.** The more kinds of power in a surge, the bigger its boost. You see the colors braid together as it leaves the Core. Crews that spread out across stations jump sooner.
2. **Parts act in order.** The surge passes each part on the line from the Core to the cockpit. Some add power, some add boost, and some multiply the boost. Each part lights up and does its little animation as the surge goes by, and the surge visibly swells: wider, brighter, louder.
3. **The jump gauge leaps** by the size of the surge, with a sound that climbs in pitch the bigger it is. This is the "Balatro moment". It plays over the action and never pauses the game.

The order on the line matters: parts that add boost should sit before parts that multiply it, and *Echo Chamber* repeats the part before it.

**Numbers stay off the TV.** Internally a surge is still `power × boost`, which the simulation tunes (§16). The TV only shows the surge and the gauge. In the shop, the TV shows what a part does as an icon and a short line when someone's pointer rests on it, and a **Details** toggle in the pause menu shows exact numbers for players who want them.

### 6.3 Example parts

Parts are real things bolted onto the power line, each with its own look and animation. Sockets: 2 on the wreck, +1 for every room you add, up to 8. (The one-sector prototype starts with 3, so the shop has room.) Selling returns half the price.

| # | Part | Rarity | Price | On the ship | Effect |
|---|---|---|---|---|---|
| 1 | **Spark Plug** | Common | 4 | A big ceramic plug that crackles | Adds power to every surge |
| 2 | **Lucky Rivet** | Common | 4 | A brass rivet that spins | Adds boost |
| 3 | **Fire Bucket** | Common | 4 | A dented red bucket | Repair power is worth more |
| 4 | **Gun Oil** | Common | 4 | An oil can that squirts | Hit power is worth more |
| 5 | **Cupholder** | Common | 4 | A cup that sloshes | Each Delivery adds boost |
| 6 | **Swerve Bell** | Common | 4 | A bell that dings | Dodge power is worth more |
| 7 | **Busy Bee** | Common | 5 | A wind-up bee | Big boost if every crew member made power this surge |
| 8 | **Pen Pal Antenna** | Common | 5 | A twitching antenna | Boost for every different alien species aboard |
| 9 | **Scrap Magnet** | Common | 5 | A horseshoe magnet | +1 scrap for every busy surge |
| 10 | **Autopilot** | Common | 5 | A little robot arm on the yoke | Automation: the helm dodges obvious hazards when unattended |
| 11 | **Patch Drone** | Common | 5 | A buzzing drone dock | Automation: fixes unattended damage at half speed (half power) |
| 12 | **Echo Chamber** | Rare | 7 | A brass horn | Repeats the part before it |
| 13 | **Tuning Fork** | Rare | 7 | A humming fork | Multiplies boost when a surge has exactly 3 kinds of power |
| 14 | **Hat Trick** | Rare | 7 | Three tiny hats | Doubles boost when a surge has Hit, Repair and Delivery |
| 15 | **Hot Streak** | Rare | 8 | A flame in a jar | Grows with every surge in a row without hull damage. Resets when hit. |
| 16 | **Hoarder's Pride** | Rare | 7 | A jar of scrap | More boost the more scrap you're holding |
| 17 | **Fire Drill** | Rare | 7 | A siren | Fires start more often, but Repair power is worth much more |
| 18 | **Close Shave** | Rare | 8 | A razor on a spring | Very close dodges count twice |
| 19 | **Big Dumb Battery** | Legendary | 14 | A huge, humming battery | Triples boost, but auto-surges every 25 s instead of 15 |
| 20 | **Mirror Line** | Legendary | 15 | A mirrored coil | Copies the last part on the line |
| 21 | **Full House Lounge** | Legendary | 14 | A tiny chandelier | Multiplies boost by the number of occupied rooms |
| 22 | **Overcharge Furnace** | Legendary | 15 | A glowing stove | Half of a stop's overcharge carries into the next stop's first surge |

Around 120 parts ship in the full game: 30 unlocked at the start, the rest earned (§13).

### 6.4 Rarities

| Rarity | Shop weight | Price | Where |
|---|---|---|---|
| Common | 70% | 4–5 | Everywhere |
| Rare | 25% | 7–8 | Everywhere |
| Legendary | 5%, only from sector 2 on | 14–15 | Shops, boss rewards, legendary passengers, derelicts |

A **Golden** variant (+50% effect, shimmering) only comes from rare events (§12).

### 6.5 How much the drive needs

Each stop's jump target is shown before you arrive as the length of the jump gauge. Internal values, tuned by the sim:

| Sector | Stop 1 | Stop 2 | Stop 3 | Boss (its HP) |
|---|---|---|---|---|
| 1 | 150 | 300 | 450 | 800 |
| 2 | 1,000 | 1,500 | 2,000 | 3,500 |
| 3 | 3,000 | 4,500 | 6,000 | 10,000 |
| 4 | 8,000 | 12,000 | 16,000 | 28,000 |
| Final run Home | — | — | — | 50,000 |

- **Crew factor:** target × (1 + 0.15 × (humans − 2) + 0.08 × bots). Starting values; the simulation sets the real ones.
- **Endless:** ×1.6 per sector after Home.
- **Prototype values (Sector 1 sim, 17 Dec 2026; see docs/sim-report.md):** stop targets ×1.5, so 225 / 450 / 675. The Lantern Moth has **2,200 HP** (not 800). Both are multiplied by a crew-factor table: 1.2 at 2 crew, 2.6 at 4, 3.6 at 8. The boss's HP gets an extra ×1.15 at 4–5 crew and ×0.85 at 6+. The formula above stays as the design intent.
- **Not full in time** (the Devourer arrives first): a **bite**. You lose hull for how far short you fell (up to 40), and jump anyway with no clear reward. Failing to beat a **boss** ends the run.

### 6.6 Scrap, the only currency

| Source | Amount |
|---|---|
| Clearing a stop | 3 / 4 / 5 for stops 1–3, 8 for a boss |
| Time left when you jump | +1 per 10 s left before the Devourer arrives |
| Overcharge | +1 per 25% over the target (max +4) |
| Interest | +1 per 5 held at each jump (max +3) |
| Tips, derelicts, scrap catches | Varies |

The tension, Balatro-style: **leave early** for time scrap, or **stay** to overcharge while taking damage.

| Spend | Cost |
|---|---|
| Parts | 4–15 |
| Weapons | 6 / 9 / 12 (I / II / III) |
| Reroll the shelf | 2, +1 for each reroll |
| Repair at a port | 1 per 10 hull |
| Fuel at a port | 2 per unit |
| Tune-up | 3 |
| Gadget | 2–4 |
| Crate | 4–8 |
| Refit (ports only) | 8–12 |

**Shopping without votes.** The shelf shows on the TV, and everyone steers their own pointer with the stick.
- **Tap** an item: your face appears on it (a wish, no vote).
- **Hold 1.5 s** to buy with the shared scrap. Everyone sees the ring fill and can shout "no!"
- Anyone can **grab** a part and carry it to another spot on the power line. A part being carried glows in that player's color.
- *Family setting:* "Quartermaster" makes buying need one chosen phone, for crews with small kids who press everything.
- **Ready-up, not a timer.** Ports are untimed: they end when everyone taps Ready. The hyperspace shelf starts a 10 s countdown once half the crew is ready. Planning stays calm, like a prep phase; the pressure belongs to the stops.

### 6.7 Tune-ups, Gadgets, Crates and Refits

These give the build depth without adding a second system.

| Item | What it is | Examples |
|---|---|---|
| **Tune-up** | Levels up one kind of power for the rest of the run: it's worth more, and adds boost whenever it's in a surge. It gives a run a plan ("we're a Repair ship"). | *Repair Lv 2*: Repair power is worth more, and every surge with Repair in it gets extra boost. |
| **Gadget** | A one-shot item. 2 shared slots, and anyone can use one with a hold of the Shout button. | *Foam Bomb*: puts out every fire. *Overclock*: doubles the next surge. *Scrap Magnet*: pulls in all floating scrap. *Shield Bubble*: blocks the next 3 hits. |
| **Crate** | Opened in the shop. The buyer picks 1 of 3 inside. | *Part Crate*, *Tune-up Crate*, *Gadget Crate*, *Weapon Crate* |
| **Refit** | A permanent upgrade for the run, and the main way the ship grows (§3.4). One per port visit, plus a free pick of 3 after each boss. | *A bolt-on room* (Right Gun, Lounge, Med Bay, Workshop, Observatory). *Turbo Engines*: +5 s at every stop. *Armor Plating*: +25 max hull. *Extra Reactor*: +1 power cell. *Big Core*: hold surges up to 35 s. *Nose Hardpoint*: a third weapon. *Wide Shelf*: +1 shop item. *Boss Scanner*: reroll a boss twist once. |

---

## 7. Run structure

### 7.1 A run

- **4 sectors**, each with its own biome: for example *Nursery Nebula, Rust Belt, Coral Drift, Glass Expanse*.
- Each sector is about **3 stops, then a boss.** A port is guaranteed somewhere in each sector.
- **Sector start:** pick a **Contract** with the tug-of-war (§7.2).
- **Between stops** (about 25 s): a hyperspace shop shelf (3 items) with ready-up, then a fork.
- **Length:** normal stops are 60–90 s of Devourer time. Bosses take about 4 minutes. Total about 32–38 minutes. A short trip of 2 sectors (about 18 minutes) is an option for a school night.
- **Saving:** park the ship between any two stops and continue later.

### 7.2 The star map and the tug-of-war

- A **branching graph** read left to right, 2–4 lanes wide. Each node shows its type icon and a short bar for how much power its jump needs (no numbers).
- The Devourer's darkness advances one column for each stop. Nodes behind it are gone.
- **The fork** happens in the ship view: 2–3 jump lanes open ahead of the ship. It's a 10-second tug-of-war. Everyone pushes their stick, and the ship's nose turns toward the *sum* of all sticks, with weight. Wherever the nose points when the time is up wins.
- It's quick, physical and funny. Parents can visibly let a kid win. Bots abstain.
- **Shortcut lanes** skip a stop: no clear scrap, but a **tag** (a free crate, double interest at the next jump, a free reroll, a Tune-up). They're risk against reward, since your build doesn't grow from the skipped stop and the next target still rises.
- **Contracts:** at each sector start, the same tug-of-war picks 1 of 2 contracts. Each makes the sector harder for a reward, for example *Pirate Season* (+50% combat stops, +2 scrap per clear) or *Rush Hour* (ferries carry 2 extra passengers, tips ×1.5). There's always a "no contract" lane.

### 7.3 Stop types

| Stop | How it plays | Hot stations | Signature power |
|---|---|---|---|
| **Combat** | Enemy craft built from parts (hull, weapon, movement). Waves until the Devourer arrives. | Guns, Helm, repairs | Hit, Dodge, Repair |
| **Ferry run** | Dock, board aliens. Each has a drop-off point in this system and needs. Fly between moons, serve needs, drop off for tips. A PlateUp-style rush. | Airlock, Lounge, Helm | Delivery, Clutch |
| **Hazard** | An asteroid field, a solar flare (stay in a planet's shadow), an ion storm (systems flicker, so reroute power) or a comet tail (catch scrap). | Helm, Core, repairs | Dodge, Tune, Catch |
| **Derelict** | The helm holds alongside a wreck while 2 crew board. **Head lamps only:** the TV shows the wreck's inside in a corner, lit only by the boarders' lamps, and every door needs one of them on its lever while the other goes through. They must talk. Loot: parts, scrap, fuel, rare stowaways. | Airlock + away team, Helm, Guns (scavengers) | Delivery, Clutch |
| **Port** | Calm, untimed, no Devourer timer: the port's beacon charges you for free. A big shelf (6 items), a Refit (often a new room), repairs, fuel, selling. **Room swap:** drag two rooms to swap them (for example Cargo next to the gun that uses ammo), which changes running distances. Sometimes a ferry contract (bonus passengers next stop). | — | — |
| **Mystery signal** | One of about 30 events built from parts: a space whale that wants a call-and-response song, a rival crew race, a shady trader selling cursed parts, a lost probe, a hidden lane. | Varies | Varies |
| **Boss** | §8 | All | All |

### 7.4 Hull, fuel and failure

- **Hull:** 60 on the wreck, more with armor and some rooms. It carries over between stops. Repaired at ports, with some parts, and by events.
- **Fuel:** a normal jump costs 1. Long lanes and hidden lanes cost 2. If you run out you still jump, but **on fumes**: the next stop's Devourer time is halved. Fuel never ends the run by itself.
- **Failure** is real: hull at 0, or failing a boss. The wreck plays in slow motion. The ship breaks along the power line and its parts spin off in order. The crew's escape pods tumble while the dark closes in. Then a **logbook card**: distance flown, biggest surge, aliens met, who did what. It's quick to restart.

---

## 8. Bosses

### 8.1 Bosses are built from parts

A boss = **body plan × 3–4 attacks × 1–2 weak points × 1 twist × 3 phases.**

| Part | Pool (examples) |
|---|---|
| **Body plan** | Leviathan (long, wraps around the arena), Fortress (huge, stationary, armored), Swarm (many small linked units), Twin (two bodies sharing a weakness), Moth-like flyer, Colossus face (fills the background) |
| **Attacks**, each with a tell and a counter role | *Ram* (glows and rumbles for 2 s; helm dodges) · *Barrage* (red dotted lines; helm dodges or a power cell goes to Shields) · *Boarders* (pods latch on; crew repel them at the airlock) · *Spit* (fires inside; repairs) · *EMP* (a blue flicker, then systems switch off; carry the cells to what still works) · *Grab* (a two-person job: helm burns, crew cut free) · *Gravity Well* (a swirl, then a pull; a cell goes to Engines and the helm burns out) · *Searchlight* (a sweeping beam; stay out of it or be shelled) |
| **Weak points** | An eye that opens after an attack, a core behind armor plates (gunners strip them), a soft back (the helm must swing around behind it), a tail (harpoon it and reel it in), a singing crystal |
| **Twist rule**, aimed at your build | Chosen by reading your power line: *a Hit-heavy build*: "Hits are worth 0 while armor is up" · *a multiplier build*: "the first multiplier part jams every other surge" · *a Delivery build*: "Deliveries only count during weak-point windows" · *a fast-surge build*: "surges come every 20 s" |
| **Phase changes** | At 66% and 33% HP the arena changes: a tunnel, darkness, a debris field, gravity pulling sideways, half of the ship's rooms dark |

**How damage works:** a boss's HP is how much power it takes to beat it. **Every surge fires the jump drive's Lance into the boss.** If the weak point is open at that moment, the damage is ×2. So the gunners open the weak point, the Core operator times the surge into the window, and the helm keeps everyone alive. The power system *is* the boss fight.

**The twist is shown one stop ahead** on the map, so you can buy around it.

**Rules every boss follows:**
- Every attack has a tell: something to see *and* something to hear, at least 1.5 s ahead (2.5 s on Cadet).
- No mash buttons, ever.
- No instant failure from one mistake.
- Each phase *changes what you do*, not just how fast.

### 8.2 The "nobody idle" rule

The boss generator only accepts a combination of parts if, in **simulation with crews of 2, 4 and 8**:
- every role has an active job in every phase;
- every human player is busy **at least 70%** of the fight;
- no player is idle for more than **6 s** in a row;
- with 2 players, **no more than 3** things are hot at once, 90% of the time.

A combination that fails is thrown away and generated again. Hand-made bosses go through the same check.

### 8.3 Worked boss 1: **The Lantern Moth** (Sector 1, 800 HP; 2,200 in the prototype, see §6.5)

A huge moth-like flyer drawn to light. Its weak point is its **eyes**, which open wide when it lunges toward your engine glow. Twist (for a Dodge-heavy build): *"Dodges near her wings make no power."*

| Phase | Arena | Attacks and tells | Helm | Guns | Power (Core and cells) | Crew inside |
|---|---|---|---|---|---|---|
| **1. Circling** (100–66%) | Open space | *Wing Gust*: the wings fold back for 2 s with a rising whoosh, then she pushes the ship. *Lunge*: she dives at the engine glow and her eyes open. | Counter-thrust the gust. Bait a lunge, then slip it. | Shoot the eyes during a lunge. | Shift power to Engines before a gust. Surge right after a slipped lunge (eyes open). | Repair dents. |
| **2. Dust** (66–33%) | She sheds dust, so the TV dims and some rooms go dark. | *Dust Cloud*: a grey shimmer, then 2 rooms go dark (only head lamps show what's inside). *Larvae*: pods latch onto the hull. | Fly into clear pockets. | Shoot the larvae off the hull. | Light the dark rooms (power to Lamps). Bank surges, release on lunges. | Carry the lamps' power cell to the dark rooms. Repel larvae at the airlock. |
| **3. Embrace** (33–0%) | She grabs the ship. The arena spins slowly. | *Grab* (two-person: helm burns while crew cut her legs at the airlock). Her eyes stay open while she's holding on. | Burn against the spin. | Point-blank shots at the eyes. | All power to Engines, then quickly back to Guns. Surge constantly: the eyes are open. | Cut free (two people hold the cutter on each grip). |

### 8.4 Worked boss 2: **Old Harbor** (Sector 2, 3,500 HP)

A Fortress: a rusty space harbor with cranes for arms. Its weak point is a **reactor hatch** that opens only when its big cannon fires. Twist (for a Hit-heavy build): *"Hits are worth 0 while armor plates are up."*

| Phase | Arena | Attacks and tells | Helm | Guns | Power (Core and cells) | Crew inside |
|---|---|---|---|---|---|---|
| **1. Approach** (100–66%) | The harbor fills the right side of the screen. | *Searchlight*: a slow sweeping beam; if it catches you, shells follow 1 s later. *Tug Drones*: tethers latch on and tow you in. | Dodge the beam. | Strip the armor plates, cut the tethers. | Shields up when caught in the light. Surge when the plates are off. | Fight the fires from the shells. |
| **2. Inside** (66–33%) | The harbor opens and the ship flies *into* it: a scrolling tunnel of gates. | *Crane Grab* (a two-person job). *Gate Slam*: gates flash red for 2 s, then close. | Thread the gates. | Shoot the gate locks to hold them open. | Engines up for speed, Guns up for the locks. Surge at the hatch whenever the cannon fires (a siren gives 2.5 s warning). | Two-person: break free of the crane. |
| **3. Meltdown** (33–0%) | The reactor is exposed and the harbor collapses behind you (the screen scrolls). | *Big Cannon*: a siren, a glow, a beam (2.5 s tell). *Debris*: falling shapes with shadows. | Outrun the collapse, dodge the beam. | Clear debris for the helm. | A juggling act: Engines to run, Shields for the debris. Every cannon shot is a window: surge into the hatch. | Breaches everywhere. Carry the Golden Wrench (a one-off pickup) to the Core for a ×2 surge. |

### 8.5 Worked boss 3: **The Hollow Choir** (Sector 4, 28,000 HP)

A Swarm: a ring of 5 singing crystals. Each crystal glows a color and sings a note. They heal each other unless they're shattered **in the right order**. Twist (for any build): *"Your most-used kind of power is silenced for the first surge of each phase."*

| Phase | Arena | Attacks and tells | Helm | Guns | Power (Core and cells) | Crew inside |
|---|---|---|---|---|---|---|
| **1. Tuning** (100–66%) | The ring rotates around the ship. | *Resonance*: a rising note, then the ship shakes and loose fires start. *Shard Rain*: glints along the top edge, then shards fall. | Dodge the shards and keep the right crystal in front of the guns. | Crack the crystals in order. | **Call it out:** the Core hums the chord order, and its lamp flashes it on the TV. Surge into a cracked crystal: shatter it, ×2. | Put out the shaking fires. |
| **2. Mirror** (66–33%) | The crystals grow mirrored faces. | *Mirror*: shooting the wrong crystal reflects the shot back (a shimmer warns). *Silence*: all babble stops and the HUD dims (comedy and dread). | Steer the bounce angles for the guns. | Only shoot the crystals that aren't mirrored. | Shields against reflections. Bank surges, release them on order-correct shatters. | Two-person: re-tune the hull resonator (one holds, one turns the dial). |
| **3. Last Note** (33–0%) | The ring collapses into one huge crystal. A sixth note appears. | *Chord Blast*: all 5 tells in sequence, then a full-screen beam with a safe lane. | Find the safe lane. | Shoot the flaws that light up. | Rapid rerouting to keep up with the notes. The final surge needs **all 7 kinds of power** for the *Full Chord* bonus (×3). | Make every kind of power you can: carry, repair, catch. |

### 8.6 The final run Home: **the Devourer itself**

You don't kill the Devourer, you **outrun** it. One last, enormous jump while the darkness eats the arena from the left. The ship flies flat out through the wreckage of earlier sectors (your own path, seeded from the run). Every surge pushes the ship further from the edge. Every hit pulls it back. The dispatcher's last line plays only if you make it.

---

## 9. Procedural generation

Everything is generated from a **seed** with a deterministic random generator, so any run can be replayed.

### 9.1 Planets
- **Parts:** shape (sphere, ringed, twin, hollow, cubed moon), palette (from the sector's biome), rings, surface (bands, craters, oceans, city lights, crystal), weather (storm bands, auroras, ash), inhabitants (which species live there).
- **Planets change play:** a lava world means more fires; an ocean world means wet passengers who need towels; a city world means more passengers who tip better; a dead world means derelicts.

### 9.2 Galaxies
- 4 sectors, each **5 columns × 2–4 lanes**. Nodes are weighted by biome, for example *Rust Belt*: more derelicts and combat; *Coral Drift*: more ferries.
- **Rules:** a port in every sector; never the same stop type 3 times in a row; at least one lane mixing combat and ferry stops; 0–2 hidden nodes, revealed by mystery signals or parts.

### 9.3 Aliens
- **Parts:** body (blob, biped, noodle, crab, jelly, box), head, eyes (1–7), mouth, limbs, pattern, 2 colors, size.
- **Name:** syllables from a set picked by mouth type, for example "Plobbit", "Zirra-Vu", "Mmkt".
- **One trait that changes play:**

| Trait | Effect |
|---|---|
| Impatient | Patience runs 40% faster, and its babble speeds up as patience drops |
| Big Tipper | Double tips |
| Fire-Shy | Panics near fire: runs to the airlock and refuses to sit down |
| Sleepy | Only needs a blanket, but snores (which wakes the next passenger) |
| Stowaway | Hides in Cargo. Found: bonus scrap, or it steals a snack |
| Chatty | Talks to crew walking past, slowing them by 0.5 s |
| Heavy | Needs two crew to help it through the airlock |
| Sticky | Leaves goo that slows runners until it's cleaned up (Repair power) |
| Picky | Will only accept one specific need |
| VIP | Huge tip if delivered without a single need going unmet |

Traits collide on purpose: a Fire-Shy passenger on a ship with *Fire Drill*, or a Chatty one in a corridor during a breach. That's where the stories come from.

### 9.4 Boss parts
The library in §8.1. It is generated per sector, then checked by the "nobody idle" sim (§8.2). The twist is chosen by reading the crew's power line one stop ahead.

### 9.5 The Field Guide
- A collection log kept on the TV device: species, planets, bosses, parts, rare events.
- Each species page fills in over time: its parts, the traits you've seen, home-world types, and a **memorable stat** ("Tipped 12 scrap once", "Caused 3 fires").
- It shows completion progress. Some unlocks need Field Guide pages (§13).


### 9.6 The ship's look
- Each ship type has a designed base hull. Rooms, armor, engines, weapons and parts attach to sockets, and the outline, trims and paint are rebuilt around them every time it grows.
- **Scars stay.** Welded breaches stay as patches, fires leave scorch marks, a boss's claw leaves a dent. By the end the ship tells the story of the run.
- **You name your ship** at the start of every run: the Captain phone types a name or picks a generated one. The crew picks a paint scheme in the Junkyard.

### 9.7 Your crew character (player customization)
- **Made on your phone** in the Junkyard or at ports (never mid-stop), in under 30 seconds. **Saved on the phone,** so your character comes with you to any TV.
- **One simple body for everyone,** as simple as PlateUp's but our own: a soft gumdrop with two dot eyes, mitten hands and little round feet. No visor and no backpack, so it's never mistaken for an Among Us crewmate. You're told apart by **suit color** (from a player palette kept clear of the power colors and the Devourer's purple, with a matching floor ring) and **accessories** (hats, scarves, antennas, bows, headphones, goggles, sprouts and more), plus **your own babble voice** (pitch and style) for the little noises your character makes. Keeping the body simple means every combination looks good.
- A **dice button** gives a random, good-looking start. More parts unlock with crew XP (§13).
- **Always readable:** every part is designed to fit every other part, and your player color always shows as a clear band on your suit and a ring under your feet.
- **Name:** pick from generated names, or type one (filtered in Family mode).

### 9.8 Procedural, but never janky
Generation combines **hand-made parts under hand-made rules**. It never invents shapes from nothing.

| Rule | What it means |
|---|---|
| **Curated parts** | Every part is designed to fit its slot: anchor points, size classes, matching line weight and lighting. |
| **Grammar, not dice** | Parts carry tags that say what they can combine with (a noodle body takes noodle-friendly limbs). Palettes come from harmonized sets per biome. |
| **Validators** | Every generated thing is checked before it's used: silhouette readable at TV size, enough contrast, nothing clipping or floating, and different enough from everything else at the same stop. If it fails, it's generated again. |
| **Contact sheets** | The gallery tool renders thousands of seeds side by side. Anything that looks wrong gets flagged and becomes a new rule or a banned combination. |
| **Weighted toward the good** | Parts that look best in review come up more often. |
| **Hand-made anchors** | Ship base hulls, boss signature parts, legendary passengers and the dispatcher are designed by hand. Generation adds variety around them, never instead of them. |
| **Clean names** | Generated names are checked against real words and rude words. |

---

## 10. NPC speech

### 10.1 Babble voices
- Each alien's voice is **synthesized from its parts** in the browser, never recorded.
  - Size sets the pitch. Mouth type sets the vowel color and the syllable set. Trait sets tempo and mood (impatient is fast and clipped, sleepy is slow and slurred).
  - A question rises at the end. A shout gets louder and slightly distorted.
- It's short: 0.5–1.5 s of babble per bubble.

### 10.2 How lines are assembled
- A bubble is **2–6 words plus an icon**. The icon carries the meaning, so non-readers miss nothing.
- **Built from parts:** `event` (fire, docked, served, scared, tipped, boss tell…) × `trait` (how they react) × `subject` (a crew member's color or name, a room, another passenger) × `history` (what happened earlier in this run).
  - Fire + Fire-Shy + Lounge → "HOT. Hot hot. NO."
  - Served + Picky + the wrong item → "…a *blanket*?"
  - Tipped + Big Tipper + a crew member who put out a fire earlier → "Fire friend! For you."
- Every phrase fragment is tiny and reusable. No line is a hand-written joke that has to be funny on its own.

### 10.3 No repeats
- Each delivered line is hashed (template + filled slots) and stored on the TV device **across runs**.
- The picker prefers combinations it has never used and falls back to the least recently used.
- No more than **2 bubbles** on screen at once. Bubbles never cover tells, threats or the power line.

### 10.4 Where the humor comes from
- **Systems colliding:** traits meeting other traits, rooms and parts.
- **Visible consequence:** the Sticky passenger's goo slows Dad right as the breach opens.
- **Memory:** aliens remember things within a run ("You again. Fire ship.").
- **Comic timing from the engine:** bubbles react to big surges, near-misses and bites.

---

## 11. The intercom: one voice

One dispatcher character speaks from Home. They are the only recorded voice in the game.

| Rule | Value |
|---|---|
| When | Run start, sector start, boss reveal, rare events, final run Home, win, wreck |
| Never | During a tell, during a surge, or for routine events |
| Frequency | At most 1 line every 20 s; typically 15–25 lines in a whole run |
| Length | 4 s or less per line |
| Repeats | A line isn't repeated within 5 runs |
| Size of the script | About 120 lines, recorded once |
| Sound priority | Tells > sound effects > voice (the voice ducks, never the tells) |
| Subtitles | Off by default (a setting) |

Ethan picks the voice from samples (made on his PC with the Soundly voice designer) **before anything is recorded**.

---

## 12. Rare moments

| Moment | What happens | How often |
|---|---|---|
| **Golden Comet** | It crosses one stop. Catching its tail (helm plus airlock) turns one part Golden. | ~1 in 6 runs |
| **Black Hole** | A secret lane: risky, time runs strange (surges every 8 s), with a legendary reward. | ~1 in 10 runs |
| **Legendary Passenger** | A royal alien with 3 needs. Deliver them happy for a legendary part. | ~1 in 8 runs |
| **Secret Destination** | A hidden node: a junk-moon market, a lighthouse that pushes the Devourer back one column. | ~1 in 8 runs |
| **Space Whale** | A call-and-response song. Win: it carries you one free stop. | ~1 in 12 runs |
| **Rival Crew** | A rival ship races you through a system, and both crews' power counts. | ~1 in 10 runs |

- **Bad-luck protection:** each rare moment's chance rises every run it doesn't appear, so each one is near-certain within 15 runs.
- At least one rare moment shows up in **80% of runs**.

---

## 13. Meta-progression

| System | How it works |
|---|---|
| **The Junkyard** | Between runs you're back in the Junkyard. The crew's escape pods bring home whatever **blueprints** they found (in derelicts, from bosses, from rare passengers). Blueprints are kept forever. Most add new rooms, weapons, parts and events to future runs. A few are **Junkyard upgrades** that improve the starting wreck: a brighter lamp, +10 hull, a third room, an extra part socket. Capped at about 12, so they help you get further without making runs easy. |
| **Unlocks** | About 90 more parts, weapons and stop events, from blueprints and from doing things ("put out 50 fires", "deliver a VIP", "win with 2 players") and Field Guide pages. |
| **The Logbook** | Every run is kept as a journey: the ship's name and final shape, the crew, the route, the scars, the blueprint brought home and what ended it. |
| **Starting wrecks** (like Balatro decks) | *The Bucket* (balanced) · *Long Haul* (starts with a Cargo Bay, slow helm) · *Hot Rod* (fast, 1 fewer part socket, Dodges ×2) · *The Bus* (starts with a Lounge, no nose gun) · *Hedgehog* (two nose guns, 40 hull) · *Kit Ship* (4 part sockets, nothing else). |
| **Captains** (one rule twist per run) | *Captain Pell*: surges every 12 s, jump targets +10% · *Nana Vosk*: fires never spread, but there's 1 fewer part socket · *Captain Zip*: each Dodge boosts the next surge a little, −20 hull · *Quartermaster Oon*: the shop shelf has +1 item, interest maxes at 5. |
| **Stakes** (difficulty, 8 levels) | Each adds one rule: the Devourer is 10% faster · bites eat a random part · less clear scrap · bosses get 2 twists · fuel costs double · and so on. Beating a stake with a ship unlocks the next one for that ship. |
| **Daily galaxy** | Everyone gets the same seed each day. The result card shows distance, best surge and an emoji strip to share with family. No online accounts at first. |
| **Endless** | After Home: "Home is safe. The Devourer isn't." Targets ×1.6 per sector, new biomes, and score is the distance flown. |
| **Crew XP** | Every run, won or lost, fills a shared XP bar that unlocks cosmetics in a fixed order. |
| **Cosmetics** | More character parts, suits, hats, badges and ship paint, unlocked by XP. They never change the game. Each player's look is saved on their phone (§9.7). |
| **Challenges** | Hand-made rule sets, for example *No Guns* (win with the Saw Prow and ferries only), *Bus Company* (ferries only), *Two Hands* (every job needs two people). |
| **Crew awards** | The logbook card gives everyone an award: *Fire Chief*, *Smooth Pilot*, *Big Surge*, *Best Host* (happiest passengers), *Lifesaver*. |
| **Ship log, quick restart** | Any phone can open the ship log in a pause (power levels, parts, the odds). After a run, *Same crew, new run* restarts with one tap. |

---

## 14. Accessibility for kids and grandparents

- **No reading required.** Icons for every need, alert and part effect. Colors always come with a shape (colorblind-safe).
- **Personal assist level,** set on each phone and invisible to everyone else: *Cadet* (strong aim assist, longer tells, slower patience drain near you), *Crew*, *Ace*. Power is worth the same at every level.
- **Kid-friendly jobs:** repairs, cargo, lounge and catching are carries and holds, not reflexes.
- **Grandparent-friendly jobs:** the crank, the Core and the jump lever are slow and thoughtful, all within one step of each other. Big icons everywhere; a large-icon mode is available.
- **Follow mode:** hold Shout to walk with the nearest teammate and help them.
- **Nobody is out.** Characters get dizzy for 2 s at worst, never die or wait out of play.
- **Drop in and out:** join mid-run (a bot hands over its character) and leave anytime.
- **Pause** from any phone. There's a "Park the ship" save between stops.
- **Every sound tell has a visual tell,** and the reverse. Screen shake and flashing can be reduced.
- **Phone falls asleep:** it reconnects to the same character with one tap, and a bot covers in the meantime.

---

## 15. Hosting a game night

| Feature | How it works |
|---|---|
| **Junkyard lobby** | The TV shows the Junkyard and the wreck. Each player's character climbs out of the junk as their phone joins. Running around the Junkyard and poking at the wreck teaches the controls with no tutorial screens. |
| **Practice heap** | Any player can try any station on a junk pile with practice targets while the others join. |
| **Captain phone** | The first phone to join is the Captain: start, pause, settings, crew size and bots, removing a player. It can pass the role to another phone. Every other phone can pause. |
| **Room code always visible** | A small code and QR sit in a corner of the TV while people can still join (the lobby, and between stops), so late joiners can drop in at the next stop. They hide during a stop. |
| **Mission Control** (audience) | Watchers beyond 8, or anyone who just wants to watch, join as Mission Control. They tap to send cheers, which fill a meter. When it's full, a care package drops one Gadget. They add a light combined pull in the tug-of-war (20% weight). |
| **Family mode** (on by default) | Names are chosen from generated ones. Typed names are filtered. |
| **Cozy setting** | More Devourer time for everyone (+40%), for very young or new crews. Separate from each player's Cadet assist. |
| **Hide room code** | For streaming. |

---

## 16. Simulation and testing plan

A headless runner plays thousands of whole runs with bot crews at 4 skill profiles:

| Profile | Reaction | Aim error | Decision quality |
|---|---|---|---|
| Toddler | 1.5 s | High | Picks randomly, ignores what's hot |
| Casual | 0.8 s | Medium | Goes to what's hot, buys randomly |
| Good | 0.45 s | Low | Prioritizes, builds synergies |
| Expert | 0.3 s | Very low | Plans the part order, times surges |

**Targets** (Stake 1, after the sim checks out):

| Measure | Target |
|---|---|
| First run, 2 Casual: reach the sector 1 boss | 40–60% |
| First run, 2 Casual: win | < 3% |
| Runs until the first win, 2 Casual | Median 6–10 |
| Runs that bring home a blueprint | ≥ 90%, even early losses |
| Win rate with all Junkyard upgrades: 2 Casual | 35–50% |
| Win rate with all Junkyard upgrades: 2 Good | 60–75% |
| Win rate with all Junkyard upgrades: 2 Expert | ≥ 85% |
| Win rate with all Junkyard upgrades: 1 Casual + 1 Toddler | ≥ 20% |
| Win rate at 8 crew vs at 2 crew (same skill) | Within ±8 points |
| Losses by sector | No sector causes more than 45% of all losses |
| Losses at bosses | 40–60% of all losses |
| Run length | Median 32–38 min, 90th percentile ≤ 45 min |
| Part pick rate (when offered) | Every part between 15% and 70% |
| Win rate effect of owning a part | Within ±10 points for every part |
| Surges with 3+ kinds of power | 40–70% |
| Median overkill | 10–40% |
| Rare moments | ≥ 1 in 80% of runs; each one within 15 runs at least 95% of the time |
| Busy time per player in action phases | ≥ 70%, no idle stretch > 8 s |
| Boss phases | Every role active in every phase (§8.2) |
| Hot stations with 2 players | ≤ 3 at once, 90% of the time |
| 150 ms simulated phone lag | Changes the win rate by < 3 points |

**Other tests:**
- **Determinism:** the same seed and inputs give the same state hash every tick, across Chrome, Safari and Firefox.
- **Replays:** any bug report includes the seed and the input log, and replays exactly.
- **Real families:** a playtest with a 2-player parent and child, and with a 6+ player family, at each milestone. Watch for confusion, idle time and arguments.

---

## 17. Tech approach

The full reasoning is in **[tech.md](tech.md)**. In short:

- **TV host:** TypeScript + Three.js (WebGL 2, WebGPU later) in any modern browser. It is **authoritative**: it runs the simulation and renders the game.
- **Phones:** the same codebase, as a light two-thumb controller held sideways (§4). They send **intents only**: the stick 60 times a second, and button down/up.
- **Connection, local first:** phones talk straight to the PC at the TV over the home Wi-Fi. The internet only helps with the first handshake ([tech.md §5](tech.md)). Phones rejoin their character with a secret token.
- **Simulation:** pure TypeScript with no DOM. A fixed 60 Hz step, a seeded generator, no clocks inside, and a state hash every tick. **The same code** runs the game, the bots and the headless runner for thousands of test runs (§16).
- **Bots** send the same intents as phones: a utility-based task picker plus skill noise.
- **Rendering** reads the simulation's state and never changes it. The visual bar and art pipeline are in [tech.md §3–4](tech.md).
- **Audio:** Web Audio for sound effects and the babble synth, adaptive music stems, Opus files for the dispatcher.
- **Storage:** on the TV device (unlocks, Field Guide, line history, cosmetics). An export/import code moves a save between devices.
- **Hosting:** the source repo (Easthan/hearthship) stays private. Built files go to the public repo **hearthship/hearthship.github.io** (created 16 Dec 2026, empty until there's something to show), served at hearthship.github.io. Never on ethanstirnemann.com.
- **Godot** is possible but not chosen. Revisit if we go Steam/console-first, or if the mockups can't hit the bar because of the technology.

---

## 18. Open questions for Ethan

**Soon:**

1. **References (optional):** any games, shows or picture books whose look you love or hate?

**Needed before the prototype:**

2. **Test phones:** iPhone, Android or both? (iPhone browsers can't lock to landscape or vibrate.)

*Answered 16 Dec, now in Decisions: missing a target costs hull, anyone can hold-to-buy, solo is allowed, and the run length stays at about 35 minutes with a short trip.*

**Later:**

3. **Daily galaxy:** OK with no online leaderboard at first (no server or accounts)?
4. **Dispatcher:** who are they (age, warmth, humor)? This shapes the voice samples.
5. **Artist:** is there budget to commission an illustrator after the mockups, if Claude-made 3D models don't reach the bar ([tech.md §4](tech.md))?

---

## 19. Milestones

| # | Milestone | Output | Ethan's decision |
|---|---|---|---|
| **M0** | Concept approval | This document | Approve, or send back notes |
| **M1** | Art direction | **3 mockups, built as live scenes in the real renderer** (so they prove the tech too). Claude picks 3 polished, detailed, stylized looks, chosen for how well they survive procedural recombination and how good they look in darkness and lamp light. Likely candidates: a lit painted diorama, cut paper and felt under real light, and an inked storybook. Each shows a TV frame (the close top-down ship mid-ferry run, with the camera easing in and out, a surge up the power line, a planet, aliens) plus a phone controller screen and the map | Pick one direction, or a mix |
| **M2** | Voice | 3–4 dispatcher voice candidates (Soundly voice designer, the same 5 test lines each), plus a babble-synth demo of 6 aliens | Pick the voice, approve the babble |
| **M3** | Grey-box prototype | One star system with combat and ferry, 2–8 players with bots, the power system, 10 parts, the shop and tug-of-war, the headless sim runner with a report | Is it fun with 2? Is it fun with 6? |
| **M4** | Full build | Sector 1 vertical slice (final art and audio), then sectors 2–4 and bosses, then meta-progression, then tuning by simulation, then polish and launch | Playtest sign-off at each step |

Each milestone ends with something Ethan can try with his phone, and nothing moves on without his yes.
