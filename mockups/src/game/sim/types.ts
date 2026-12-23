// Everything the game state holds, for the renderer (TV), the phones, the bots and the runner.
//
// ============================================================================================
// RULES v2 (redesign after the first family playtest, 17 Dec 2026). READ THIS FIRST.
// ============================================================================================
//
// TWO COORDINATE FRAMES. Both are layout pixels, 50 px = 1 m, x right, y DOWN, and the ship
// never turns (its nose always points up the screen), so the two frames differ only by a shift:
//
//   SHIP FRAME   the inside of the ship: the floor grid, placed things, crew, boxes, passengers,
//                damage, beads, the power line. The same frame as rules v1: the ship's middle is
//                SHIP_CENTER = (880, 540) (grid.ts), so the old 1920x1080 TV frame still holds
//                the whole ship.
//   WORLD FRAME  the star system around it: `system.places`, the ship's position `ship.pos`,
//                enemies, shots, flotsam (floating scrap), the Moth, the Devourer's front. A
//                system is `system.w` x `system.h` px: a tall strip (about 11000 x 9000) holding
//                one winding ROUTE up the screen (see THE JOURNEY below).
//
//   world = ship.pos + (shipFrame - SHIP_CENTER)        shipFrame = world - ship.pos + SHIP_CENTER
//   (grid.ts: toWorld / toShip). The camera follows ship.pos (renderer's job).
//
// Angles are screen angles everywhere: atan2(dy, dx), 0 = right, -PI/2 = up. Times are seconds of
// game time; fractions are 0..1. The state is plain data (no classes, maps or functions): it can
// be cloned, hashed, saved or sent as JSON. The sim mutates it in place each 60 Hz step.
//
// THE LOOP: lobby -> launch -> build (starter kit) -> system 1 -> jump -> build -> fork ->
//   system 2 -> ... -> system 8 (the Lantern Moth arrives) -> won/lost. EIGHT STRETCHES of about
//   1.5-2 minutes (18 Dec, map.ts): after stretches 3 and 6 the build break is at a port, and
//   stretch 5 is a quiet one (`MapNode.quiet`). `stop.index` = the stretch now, 1-based;
//   `map.stretches` = how many there are; `MapNode.stretch` / `pay` per node. Each break mends
//   the hull a little (event "mended") and each bolted-on room adds max hull (T.moduleHull).
//   `phase` says which. In a "system" the ship cruises up the route, the crew visit places beside
//   it and make power; at the jump beacon (route's far end) with the gauge full the lever opens
//   (`system.leverOpen`) and holding it jumps. The Devourer's dark front comes up from behind;
//   if it reaches the ship it bites a little hull and you jump anyway (the lever opens anywhere
//   once it's winding up, if the gauge is full). In the boss system the bite repeats every few
//   seconds instead, and the run is lost only when the hull is gone.
//
// THE JOURNEY: `system.route` {pts (WORLD polyline from the bottom entry up to the beacon),
//   width (the lane; soft walls), length}; `system.beacon` {x, y, r}; `system.progress` 0..1
//   along it; `system.ahead` (unit vector of the route at the ship); `system.atBeacon`. The ship
//   cruises forward on its own (T.cruiseSpeed); the Helm steers, burns or eases off. Places sit
//   beside the route as detours; `system.scenery` (planets, moons, belts, wrecks, a far star) is
//   parallax decoration with `depth`; `system.biome` + `system.look` + `Place.seed` seed the art.
//   `devourer.clock` / `clockTotal`: a countdown (only ever goes down) to the front reaching the
//   beacon. The star is far-off scenery now (no collision).
//
// THE SHIP is generated per run: `hull` {seed, style, width, length, rows (the merged plan, one
//   string per row of the GRID_W x GRID_H canvas), key (changes whenever the plan changes),
//   modules, attach}. The view calls grid.useHull(state) and rebuilds its ship mesh when
//   `hull.key` changes; GRID / tileKind / WALL_SPOTS / LINE_TILES / HULL_OUTLINE then describe
//   this ship. MODULES (bolt-on rooms) arrive as boxes (`box.module` = their kind; Thing kind
//   "module" only ever appears as a box): carry one to an attach point (`crew.placeAttach`, the
//   ghost; `hull.attach[i].ok` / `why` say whether it fits) and place it: the floor and walls
//   merge, new wall spots appear, +1 part slot. Boxes and things carry `look` (an art seed) and
//   sometimes a `trait` (guns: quick/long, cranks: smooth).
//
// WHAT TO DRAW, by phase (the renderer's checklist):
//   always   grid (GRID / tileKind in grid.ts: walls, floor, the pad, the power line),
//            `things` (placed stuff, ship frame), `crew` (+ carryBox, helper, placeTile),
//            `boxes` (ship frame), `items` (dropped shells/patches/snacks), `ship.hull`/`scrap`.
//   build    `build` (what kind of break, free picks left, who's ready), boxes on the pad with
//            prices (`box.price`, `box.state`), each crew's ghost tile (`crew.placeTile`).
//            `system` and `stop` are null here (the ship sits in the dark between systems).
//   system   `system` (places, star, the front), `ship.pos`/`vel` (camera), `enemies`, `shots`,
//            `flotsam`, `moth`, `passengers`, `damage`, `beads`/`core`/`surge`/`jump` (power),
//            `devourer.dist` (how far the front is from the ship, px and seconds), and the
//            journey's own things (EACH ADVENTURE IS UNIQUE, below): `system.setpiece` (the
//            derelict is drawn from it, not from places), `system.giants`, `system.storms`,
//            `system.fields` (hazard gaps), hazards of kind "meteor", `cargo` crates riding the
//            overhead cargo rail to the Core (ship frame), grapple lines (`flotsam.reel` = the
//            hatch thing id reeling it in), `ship.fuel` (the burn's tank) and `ship.inStorm`.
//   jump     the jump flash (phaseTime 0..T.jumpTime).
//   fork     `fork` (lanes and the nose, as v1) and `map`.
//   won/lost `log` for the logbook card.
//
// EXCITEMENT: `events` (one tick's worth) include "bigSurge", "jump", "bigHaul", "placeDone",
// "pirateDown", "whaleSong", "placed", "frontNear", "frontWarn", "beacon", "moduleOn",
// "salvage", "stray", "setpiece", "derelictDone", "meteor", "patrol", "storm", "drift", "reel",
// "cargoAboard", "fed", "hungry": celebrate them (camera push, sound, buzz). "frontWarn" is the bite's wind-up (>= 2 s before it can land: `devourer.warn`).
//
// CLARITY: ONE GOAL AT A TIME: `system.goal` / `goalFor` (and `Place.goal`, `Place.needsYou`)
// say where the crew should head now; the rules pick it (the bots' pilot follows it too), so
// the TV and the phones never guess. Every thing and damage has `needsYou` (pulse it); every
// crew member has `helper`, the most useful job for them right now (an optional arrow to it).
// Build breaks last at least `build.minLeft` more seconds and wait for every person's Ready.
//
// EACH ADVENTURE IS UNIQUE (variety.ts, map.ts, places.ts, conditions.ts):
//   RUN      `run.flavour` {kind, biomes (order), common/rare place kinds, conditions it draws
//            from, gear (starting gear: an extra in the starter kit), look}: frontier, boneyard,
//            wilds, tradelanes, raiderreach, squalls. Show it at launch ("The Boneyard run").
//   MAP      each `map.nodes[i]` has `condition`, `setpiece`, `shape` (route) and `biome`, so the
//            fork can show what each lane holds before you pick it.
//   SYSTEM   `system.condition` (one rule over the whole stretch: clear, meteors, ionStorm,
//            graveyard, whales, convoy, pirates; see ConditionKind), `system.setpiece` (its one
//            signature moment: derelict, canyon, island, leviathan, or the Moth; see Setpiece),
//            `system.route.shape` (winding, straight, sbend, zigzag) and `route.narrow` (lane
//            pinches, the canyon), `system.giants` (giant rocks the canyon/island are made of:
//            solid, fly round them), `system.storms` (ion storm cells drifting across).
//   WORK FROM OUTSIDE (the idle fix: real jobs, each visible on the TV, one person each):
//            drifts of loose pieces cross the route ahead (event "drift"); a hatch with nothing
//            in reach fires its grapple at a piece further out and reels it in while held
//            (`flotsam.reel`, event "reel"); ore, salvage and loot come aboard as CARGO crates
//            (`state.cargo`, ship frame; event "cargoAboard") that hook onto the overhead cargo
//            rail inside the hatch and ride it to the Core by themselves, dropping in there
//            (Delivery power + fuel for the burn, event "fed"): the catch is the work, nobody
//            hauls; seated passengers get hungry again (`passenger.hungryIn`, "hungry").
//   THE TROUBLE BUDGET (critic v3): `director.trouble` is the crew's hull hits per minute lately
//            and `director.troubleCap` their share; past it, raiders hold fire (keeping their
//            standoff), meteors, patrols, strays and the Moth's larvae wait, mines sleep, fields
//            come thinner. At most ceil(crew / 2) raiders chase at once, spread round the ship.
//   CRITIC V4 (rules v2, fifth pass; all new fields optional/additive):
//            NEVER STOPPED: solid bodies (planets, giants, the derelict, ore rocks mined out or
//            not) deflect the ship along their edge toward the lane's middle; `ship.contact` =
//            seconds pressed against one (0 when clear; the lane's wall gives a little then).
//            `log.systems[i].stopped` = seconds stopped (target < 3% of system time).
//            `system.progress` only ever goes up. Scenery sits far enough out that its parallax
//            never puts it under the hull.
//            THE MOTH'S BLOWS are smaller (3-4 hull) and more frequent. `moth.attack.at` (ship
//            frame) is where the coming blow will land, set when its tell starts (draw a warning
//            glow there); events "tell" and "mothAttack" carry x, y (ship frame; "mothAttack"
//            also `damage`, 0 = dodged). `moth.marks` = the blows' marks aboard: {id, kind
//            "scorch" (gust) | "claw" (lunge) | "bite" (a failed grab), x, y (ship frame), dmg,
//            dodged (a near miss: a brief flash only), age (s; fade over T.markFade)}; each
//            landed blow also starts a fire (gust) or breach (lunge, bite) at that spot. Her
//            middle keeps about 1.5x her size + a margin off the hull except in a grab.
//            STEP OFF: at a station the big button always acts ("steer"/"aim": a tap is a short
//            burn or one shot); `Input.leave` (the phone's small "step off" button, keyboard Q,
//            gamepad Y) steps off. The phone gets `canLeave`.
//            SHIP GROWTH: the cockpit stays in front; rooms go on as wings level with the back of the
//            base room and behind it (hull.ts); guns and hatches in their way move outward to a free
//            wall spot (event "thingMoved" {thing, kind, tx, ty}).
//   MAKING SENSE OF IT (20 Dec; docs/redesign.md has the why; all additive):
//            THE HEARTH = the Core. Work feeds it; it flies the ship (`ship.heat`: cold is slow)
//            and charges the jump. JOBS are `Mission` in code (`Job` is a crew member's task): `MapNode.mission` (offer),
//            `system.mission` (under way), events missionStep / missionDone / missionFailed; the reward is the only free thing at the next break
//            (`box.reward`, already owned); the rest costs scrap. `build.recap`: how the stretch
//            just left went (`recap.got`: what the reward became; event "reward" as it lands on the
//            pad). Event "hearthLow": the fire's burnt low. GUNS: `gunReaches`, `anyGunReaches` and
//            `gunArc(facing, trait, at)` from threats.ts (pass the wall tile as `at`: the hull's own
//            bulk can cut the swing, and from/to needn't be even about `facing`); raiders never
//            settle where no gun reaches. A repair past full thickens the hull ("repairBought"
//            `plated`). `crew.cast`: the character picked (looks only).
//   EIGHT STRETCHES (the longer run, 18 Dec; all additive):
//            `map.stretches` (8) and per node `stretch` (1-based; a port: the stretch after it),
//            `quiet` (a breather: gentle condition, thin hazards, no pirates) and `pay` (extra
//            scrap for a full jump: pirate lanes 2, nebula 1). The map is now 10 columns, two of
//            them ports, up to 3 lanes. Lanes ahead can be re-dealt on arriving in a system
//            (condition and set-piece only), so none repeats the system you're in: read the
//            nodes fresh at the fork. How hard trouble hits rises with the stretch (T.danger).
//            BREAKS: `ship.maxHull` grows with each room or engine (T.moduleHull), so draw the
//            hull bar from maxHull; every break starts with event "mended" {amount} and offers a
//            repair; one of the rooms with `from: "pick"` can be bolted on, free; "brokenUp" {scrap}: a room with no
//            place left went for scrap. Boxes left over go back on the pad with the new ones.
//            A canyon's lane is at least the ship's width + T.canyonRoom (`route.narrow`).
//
// DEPRECATED fields (marked @deprecated) are kept only so the v1 renderer still compiles; the
// sim keeps them roughly in sync but nothing new should read them.
// ============================================================================================

import type { PartId } from "./parts.ts";

// ------------------------------------------------------------------ small shared types

export interface Vec { x: number; y: number }

/** The seven kinds of power (design §6.1). Colors: hit gold, dodge sky blue, repair orange,
 *  delivery green, tune teal, catch white, clutch all colors (a heart). */
export type PowerKind = "hit" | "dodge" | "repair" | "delivery" | "tune" | "catch" | "clutch";
export const POWER_KINDS: readonly PowerKind[] = ["hit", "dodge", "repair", "delivery", "tune", "catch", "clutch"];

/**
 * Phases of a run, in order: lobby -> launch -> build -> system -> jump -> build -> fork ->
 * system ... -> won / lost. ("stop", "shop" and "port" are v1 names, never used now.)
 */
export type Phase = "lobby" | "launch" | "build" | "system" | "jump" | "twist" | "fork" | "won" | "lost"
  | /** @deprecated v1 */ "stop" | /** @deprecated v1 */ "shop" | /** @deprecated v1 */ "port";

/** What a star system holds (the map strip's icon and the places in it). */
export type SystemKind = "calm" | "pirate" | "nebula" | "port" | "boss";

/** @deprecated v1 map-node kinds; `MapNode.kind` still carries one (calm->ferry, pirate->combat,
 *  nebula->hazard). Use `MapNode.system`. */
export type StopKind = "combat" | "hazard" | "ferry" | "port" | "boss";

/** Station ids of v1 (`stations`). @deprecated: use `things`. */
export type StationId = "helm" | "gun" | "crank" | "core" | "lever" | "ammo" | "crates" | "hatch" | "patches" | "snacks"
  | "sockets" | "repairs";
export const STATION_IDS: readonly StationId[] =
  ["helm", "gun", "crank", "core", "lever", "ammo", "crates", "hatch", "patches", "snacks", "sockets", "repairs"];

/** The two kinds of station you take with a tap (your stick then drives them). */
export type StickStation = "helm" | "gun";

/** @deprecated v1 power-cell sockets. In v2 a "socket" is a placed thing (see Thing). */
export type SocketId = "guns" | "shields" | "engines" | "lamps";
export const SOCKET_IDS: readonly SocketId[] = ["guns", "shields", "engines", "lamps"];

/** Small things a crew member can carry in their hands (one at a time). Boxes are separate
 *  (`Crew.carryBox`). "cell" is v1 only. */
export type ItemKind = "shells" | "patch" | "snack" | "cell";

/** What the phone's big button shows (v1 icon set, unchanged so the phone still compiles).
 *  v2 adds `ButtonAction` (contextOf in crew.ts) for the finer meaning. */
export type ButtonIcon =
  | "hand" | "crate" | "gun" | "wheel" | "crank" | "bolt" | "lever" | "shells"
  | "patch" | "snack" | "cell" | "cart" | "ready" | "fire" | "weld" | "wrench" | "hatch" | "none";

/** What the button does right now, in words (for the phone app and the helper). */
export type ButtonAction =
  | "none" | "take-helm" | "take-gun" | "steer" | "aim" | "load" | "serve" | "return" | "drop" | "pick-item" | "grab"
  | "crank" | "wind" | "surge" | "lever" | "hatch" | "fire" | "weld" | "fix" | "prise"
  | "pick-box" | "buy" | "place" | "drop-box" | "pick-up-thing"
  /** Carrying cargo at the Core: feed it in. */
  | "feed"
  /** @deprecated (critic v4 §9) no longer the big button's action: at a station it's "steer" or
   *  "aim" (gun), and stepping off is the separate `Input.leave` (see `Crew.leave`). */
  | "leave";

export type BotLevel = "toddler" | "easy" | "normal" | "hard";

/** Exactly what a phone sends each tick for one crew member. Bots produce the same thing. */
export interface Input {
  /** Stick, -1..1 in screen directions (sx right, sy down). */
  sx: number; sy: number;
  /** The big button is held down. */
  btn: boolean;
  /** Shout is pressed (an edge: true on the tick it was pressed). */
  shout: boolean;
  /** The phone's Ready button (an edge: true on the tick it was tapped). Toggles this crew
   *  member's Ready in a build break. */
  ready?: boolean;
  /** Step off the station you're at (helm or gun): an edge, true on the tick the phone's small
   *  "step off" button was tapped (critic v4 §9: leaving is its own deliberate action; at a
   *  station the big button always acts: a tap fires a shot or gives a short burn). */
  leave?: boolean;
  /** Set by bots.ts on the input it makes (filler bots and ?bots= stand-ins): this crew member
   *  is driven by a bot this tick, so a person can take its station (it steps off). */
  bot?: boolean;
}
export const NO_INPUT: Input = { sx: 0, sy: 0, btn: false, shout: false };

// ------------------------------------------------------------------ the floor grid and placed things

/**
 * What each grid tile is (grid.ts GRID; fixed for the run in sector 1):
 * - "wall": the hull. Guns and hatches go on wall tiles that face space (`wallFacing` != null).
 * - "floor": walkable; floor things go here.
 * - "pad": the delivery pad (floor) where offered boxes appear; nothing can be placed on it.
 * - "line": the power line (floor) from the Core up to the helm; only parts go here, and a part
 *   on it blocks the tile. Surges pass the line tiles from the Core upward.
 * - "space": outside the ship.
 */
export type TileKind = "space" | "wall" | "floor" | "pad" | "line";

/** Things the crew place (and the three fixed ones the ship starts with). */
export type ThingKind =
  | "helm" | "core" | "lever" // fixed: the ship starts with these
  | "gun" | "hatch" // on wall tiles
  | "crank" | "ammo" | "snacks" | "patches" | "socket" | "lamp" | "bunk" | "arm" // on floor tiles
  /** The big one in the middle of every bolted-on room (machines.ts); it comes and stays with the room. */
  | "machine"
  /** Only ever a Box's item (a bolt-on room, `box.module`): placed at an attach point, never a Thing. */
  | "module"
  | "part"; // on power-line tiles
export const THING_KINDS: readonly ThingKind[] = ["helm", "core", "lever", "gun", "hatch", "crank", "ammo", "snacks", "patches", "socket", "lamp", "bunk", "arm", "machine", "part"];

/** A gun's state (on Thing.gun for guns). Angles are screen angles = world angles. */
export interface Gun {
  /** Barrel angle. */
  yaw: number;
  /** Shots left in the loaded shell box; 0 = dry, needs a shell box from an ammo crate. */
  ammo: number;
  maxAmmo: number;
  cooldown: number;
  /** Fired this tick (muzzle flash). */
  fired: boolean;
  /** The gunner's wanted barrel angle and trigger this tick. */
  want: number;
  trigger: boolean;
}

/**
 * Something placed in the ship (SHIP FRAME). Every floor thing blocks its tile (crew walk around
 * it and use it from a neighboring tile); wall things sit in the hull and are used from the floor
 * tile inside them (`ax, ay`). What each does:
 * - helm: take it (tap); the stick flies the ship, hold to burn. Fixed.
 * - core: power beads fly to it; hold to send the surge now. Fixed.
 * - lever: hold to jump once the gauge is full. Fixed, beside the Core.
 * - gun (wall): take it; the stick aims (outward half only), hold to fire. Needs shell boxes.
 * - hatch (wall): hold to catch floating scrap in reach outside, take a pod's passenger aboard,
 *   dock with a trader, or drop a passenger off at their planet.
 * - crank: hold to bring the reactor needle back into the green (Tune power).
 * - ammo: grab a shell box (carry it to a gun and tap to load).
 * - snacks: grab a snack (carry it to a passenger who wants one).
 * - patches: grab a patch plate (welds a breach 3x faster, double Repair power).
 * - socket: a power cell in a socket boosts the things on the 8 tiles around it (gun fires 1.5x,
 *   helm flies 1.25x, hatch reaches 1.5x, lamp shines further). Its cell goes dark when the
 *   reactor has been out of the green too long (`dark`).
 * - lamp: lights the tiles around it (work in the dark goes at full speed near a lamp), and
 *   lets you see further outside.
 * - arm: a helper arm: works whatever is on the 8 tiles round it by itself (arms.ts).
 * - bunk: a passenger seat (passengers on a bunk tip +1).
 * - part: a power-line part (`part`), acts on every surge passing it.
 */
export interface Thing {
  id: number;
  kind: ThingKind;
  /** Grid tile (column, row) it stands on. */
  tx: number; ty: number;
  /** Its tile's center (SHIP FRAME). */
  x: number; y: number;
  /** Wall things: which way they face out (screen angle). Others: -PI/2. */
  facing: number;
  /** Where crew stand to use it (SHIP FRAME): wall things: the floor tile just inside; the helm:
   *  the seat tile below it; others: (x, y) (use from any neighboring tile). */
  ax: number; ay: number;
  /** Fixed things (helm, core, lever) can't be picked up. */
  fixed: boolean;
  /** Parts: which part. */
  part: PartId | null;
  /** Parts: slot on the power line (0 = nearest the Core). */
  slot: number;
  /** Guns only. */
  gun: Gun | null;
  /** A socket's cell has gone dark (reactor too hot too long); sockets only. */
  dark: boolean;
  /** A lit socket is next to it (boosted). */
  powered: boolean;
  /** Crew using it this tick (the taker of a helm/gun, or whoever holds its job). */
  user: number | null;
  /** Progress of the job in hand, 0..1 (lever pull, hatch work, Core hold, crank toward a bead). */
  progress: number;
  /** A short has knocked it out: it does nothing until fixed. */
  shorted: boolean;
  /** How much it matters right now 0..1, and hot = heat >= 0.5. */
  heat: number;
  hot: boolean;
  /** Pulse it: it matters right now and nobody is on it. */
  needsYou: boolean;
  /** Procedural look seed (the view builds a unique-looking piece from parts with it; the same
   *  thing keeps it when moved). 0 for the fixed things. */
  look: number;
  /** One small named trait (guns and cranks only, sometimes): "quick" gun fires 20% faster,
   *  "long" gun's shots fly 25% further, "smooth" crank cools 20% faster. null = plain. */
  trait: ThingTrait | null;
  /** Guns: 1..T.gunLevels. A gun put onto a gun joins it (twin, then triple barrels). Not there = 1. */
  level?: number;
  /** The helper arm working it right now (its thing id), or null. */
  arm: number | null;
  /** Arms only: the thing it's working on (id), and how far it is with fetching shells or a snack, 0..1. */
  works: number | null;
  /** (Machines: how wound up it is, 1 = full, 0 = stopped.) */
  load: number;
  /** Machines only: the kind of room it's in, and a magazine's shell on its way up, 0..1. */
  room?: ModuleKind;
  feed?: number;
}

export type ThingTrait = "quick" | "long" | "smooth" | "scatter" | "boom";

// ------------------------------------------------------------------ the hull (procedural, grows)

export type HullStyle = "dart" | "barge" | "round" | "hauler" | "winged";
/**
 * Bolt-on rooms found and earned during the run (hull.ts). Each adds floor, wall spots on its
 * outer wall and one part slot, and brings something: gunBay a gun box, hatchBay a hatch box,
 * hold an ammo crate, lounge a bunk, mast a lamp, deck a helper arm, engine +speed.
 */
export type ModuleKind = "deck" | "gunBay" | "hatchBay" | "hold" | "lounge" | "engine" | "mast";

/** Where a module can bolt on (SHIP FRAME tiles). Recomputed whenever the ship changes. */
export interface AttachPoint {
  /** Index in `hull.attach` (changes when the hull does). */
  id: number;
  side: "left" | "right" | "stern";
  /** The room's rectangle if it goes here: top-left tile and size (tiles, including the hull round it;
   *  where that meets the ship's floor it opens up). */
  tx: number; ty: number; w: number; h: number;
  /** Outward direction (rad, screen): right 0, stern PI/2, left PI. */
  rot: number;
  /** The hull tiles between it and the ship. */
  door: { tx: number; ty: number }[];
  /** The middle of those (SHIP FRAME px): carry a module here (within T.attachReach) to place it. */
  x: number; y: number;
  /** Free to use now. `why` when not: "wallThing" (a gun or hatch on that wall: move it first),
   *  "doorway" (something inside blocks the way in). */
  ok: boolean;
  why: "" | "wallThing" | "doorway";
}

/** A module bolted onto the hull. */
export interface ShipModule {
  id: number;
  kind: ModuleKind;
  /** Procedural look seed, and its layout variant 0..2 (where its part slot sits). */
  look: number;
  variant: number;
  side: AttachPoint["side"];
  /** Its rectangle (tiles, including walls), outward direction (rad), the hull tiles that opened up, floor tiles
   *  and its part slot (a line tile). */
  tx: number; ty: number; w: number; h: number;
  rot: number;
  door: { tx: number; ty: number }[];
  tiles: { tx: number; ty: number }[];
  slot: { tx: number; ty: number };
}

/**
 * The ship's floor plan: generated per run from `seed` (style, width, length; bigger for big
 * crews), then grown by modules. THE MERGED GRID is `rows` (GRID_H strings of GRID_W chars:
 * W wall, N the nose, . floor, P pad, | main power line, 1-9 module part slots (line tiles), H helm,
 * C Core, L lever, space). grid.ts's tileKind/GRID/WALL_SPOTS/LINE_TILES/HULL_OUTLINE follow it
 * (call grid.useHull(state) when a new state arrives; `key` changes whenever `rows` do, so the
 * view can rebuild the hull mesh then).
 */
export interface Hull {
  /** The ship's seed (its shape; the view can use it for the hull's look too). */
  seed: number;
  style: HullStyle;
  /** The starting ship's interior width (tiles) and rows. */
  width: number; length: number;
  rows: string[];
  key: string;
  modules: ShipModule[];
  attach: AttachPoint[];
  /** The ship's rooms: the cockpit and the base room it starts with, then one per module. There are no
   *  walls between them: a room is a patch of floor with its own colour. */
  rooms: Room[];
}

/** What a room is for. The first two come with the ship; the rest are modules. */
export type RoomKind = "cockpit" | "base" | ModuleKind;
export interface Room {
  id: number;
  kind: RoomKind;
  /** Its module's id, or -1 for the ship's own rooms. */
  module: number;
  tiles: { tx: number; ty: number }[];
}

/**
 * A box: something new for the ship, or a placed thing picked up to move it (SHIP FRAME).
 * - "offered": on the delivery pad (build break) or brought by a trader. Tap to take a free pick
 *   (`build.freeLeft` > 0), otherwise hold the button `T.buyHold` s on it to buy it for `price`
 *   scrap (`buy` is the ring, 0..1).
 * - "owned": yours: carry it (tap) and tap again facing a free tile to place it (crew.placeTile
 *   shows where), or it waits on the floor. Owned boxes left at the end of a build break are
 *   placed automatically on a sensible tile.
 */
export interface Box {
  id: number;
  /** What's inside. "repair" is a port/trader offer that mends the hull when bought (no placing). */
  item: ThingKind | "repair";
  part: PartId | null;
  price: number;
  state: "offered" | "owned";
  /** "pick": one of the rooms to choose from (carry any of them; bolting one on sends the rest away).
   *  Else where it came from: the starter kit, a build-break offer, a trader, or a thing picked up. */
  from: "kit" | "offer" | "trader" | "moved" | "pick";
  x: number; y: number;
  carriedBy: number | null;
  /** A thing picked up to move keeps its id here (so it's the same thing when put down). */
  thing: number | null;
  /** Hold-to-buy progress 0..1. */
  buy: number;
  /** Trader wares: the trader place's id. */
  trader: number;
  /** item "module": which room it is. null otherwise. */
  module: ModuleKind | null;
  /** Procedural look seed (the thing or module it becomes keeps it), and its trait (guns, cranks). */
  look: number;
  trait: ThingTrait | null;
  /** Guns: the level it is already (a gun picked up to move). */
  level?: number;
  /** The last stretch's job earned this: it's free and already yours. Say so on it. */
  reward?: boolean;
}

/** The current build break (between systems, untimed, like PlateUp's night). */
export interface Build {
  /** kit: before system 1 (the starter kit, all free); break: after a system; port: at the port
   *  (more offers, a hull repair offer). */
  kind: "kit" | "break" | "port";
  /** Free picks left (tap an offered box to take it free). */
  freeLeft: number;
  /** Per crew: ready (the phone's Ready button). Ends when every person is ready. */
  ready: boolean[];
  t: number;
  /** Seconds before the break may end (it lasts at least T.buildMin, T.buildMinKit for the kit);
   *  0 = it ends as soon as every person is Ready. Show it as a small countdown on the Ready faces. */
  minLeft: number;
  /** How the stretch just left went, for the recap card (absent in the starter kit's break). */
  recap?: Recap;
}

/** "You got away, because": the stretch just left, for the card at the start of a break. */
export interface Recap {
  stretch: number; of: number;
  /** Jumped with a full charge at the gate; false = the dark caught the ship and threw it clear. */
  clean: boolean;
  seconds: number; hullLost: number; scrap: number;
  mission: Mission | null;
  /** What the job's reward turned into (absent when nothing was earned): `box` = the owned box's id
   *  on the pad (-1 for "repair" and "scrap", which are paid on arrival), `amount` = hull mended or
   *  scrap paid. A room with nowhere left to bolt on is paid as "scrap". */
  got?: { reward: MissionReward; box: number; amount: number };
}

// ------------------------------------------------------------------ crew

export type JobKind = "crank" | "core" | "lever" | "crack" | "hatch" | "fire" | "breach" | "short" | "ready";
export interface Job {
  kind: JobKind;
  /** Damage id for fire/breach/short; enemy id when prising; box id for buy; the thing's id for station jobs. */
  id: number;
  /** Prising a latched larva off the hull from inside ("short" job on an enemy id). */
  prise?: true;
}

/** The most useful job for a crew member right now (an optional helper arrow from them to it). */
export type HelperKind = "helm" | "gun" | "hatch" | "crank" | "ammo" | "load" | "snack" | "serve" | "repair" | "patch"
  | "lever" | "core" | "prise" | "box" | "place" | "buy" | "ready"
  /** Cargo lying inside a hatch: pick it up (or, carrying it, take it to the Core). */
  | "cargo";
export interface Helper {
  kind: HelperKind;
  /** Where to go (SHIP FRAME): the thing, damage, box, passenger or tile. */
  x: number; y: number;
  thing: number | null;
}

export interface CrewStats {
  power: Record<PowerKind, number>;
  beads: number;
  activeTime: number;
  busyTime: number;
  idleNow: number;
  /** Seconds since this crew member last worked, carried something or held a station that needed
   *  them (walking doesn't count). Drives the idle-hands chores. */
  lull: number;
  longestIdle: number;
  kills: number;
  repairs: number;
  served: number;
  catches: number;
  clutches: number;
  /** Things placed in build breaks. */
  placed: number;
}

export interface Crew {
  id: number; // index in state.crew
  name: string;
  /** Suit color, 0xRRGGBB. */
  color: number;
  /** The character they picked (view/cast.ts). Looks only: the rules never read it. */
  cast?: number;
  /** A person on a phone, or a filler bot (a visible crew robot). The headless runner marks its
   *  bots "human" because they stand in for players. */
  control: "human" | "bot";
  botLevel: BotLevel | null;
  /** SHIP FRAME. */
  x: number; y: number;
  facing: number;
  walking: boolean;
  /** Seconds this one's been walking head-on into another (past T.jamAfter they squeeze by). */
  jam?: number;
  /** Small thing in hand (shells, patch, snack). */
  carrying: ItemKind | null;
  /** A box in hand (Box id), or null. Hands hold one thing: a box, an item or a cargo crate. */
  carryBox: number | null;
  /** @deprecated Always null (cargo rides the overhead rail to the Core now). */
  carryCargo: number | null;
  /** @deprecated v1 power cells. Always null. */
  carryCell: number | null;
  /** The kind of stick station taken, and which thing it is. */
  station: StickStation | null;
  stationThing: number | null;
  job: Job | null;
  /** The box (id) this crew member is buying by holding the button (its progress is `Box.buy`), or null. */
  buying: number | null;
  /** Made progress on something this tick. */
  working: boolean;
  hop: number; hopV: number;
  sinceShout: number;
  btnPrev: boolean; btnHeld: number; tookThisPress: boolean;
  /** Fork pointer (the stick pull), as v1. */
  pointer: Vec;
  /** Carrying a box: the tile a tap would place it on (the ghost), and whether that's allowed. */
  placeTile: { tx: number; ty: number; ok: boolean } | null;
  /** Carrying a module box: the attach point it would bolt onto (index in hull.attach; draw the
   *  module's ghost there, green if that point is ok), or null when no attach point is near. */
  placeAttach: number | null;
  /** What the button does right now (also on the phone). */
  action: ButtonAction;
  /** At a station (helm or gun): it can step off, with the phone's separate small "step off"
   *  button (`Input.leave`; critic v4 §9). The big button there always acts (`action` "steer" or
   *  "fire": a tap gives a short burn or one shot, holding burns / fires). A person tapping a
   *  station a bot holds takes it over (the bot steps off): any bot, a filler bot or a ?bots=
   *  stand-in (see `byBot`). */
  leave: boolean;
  /** Driven by a bot right now (its input this tick came from bots.ts: a filler bot, or a
   *  ?bots= stand-in whatever its `control`). A person can take a station from it. */
  byBot: boolean;
  /** The most useful job for them now (helper arrow), or null. */
  helper: Helper | null;
  stats: CrewStats;
}

// ------------------------------------------------------------------ the ship

export interface Ship {
  hull: number;
  maxHull: number;
  scrap: number;
  /** WORLD FRAME: where the ship's middle (SHIP_CENTER) is in the system, and its velocity (px/s). */
  pos: Vec;
  vel: Vec;
  /** The helm's stick this tick (-1..1 each way; 0,0 when nobody's at the helm). */
  stick: Vec;
  /** The helm is holding the button (engines burning hard). */
  burning: boolean;
  /** Engines' effort this tick, 0..1 (for the exhaust glow; heats the reactor). */
  thrust: number;
  /** How hot the Hearth burns, 0..1: feeding it (power beads landing) warms it, time cools it. It
   *  flies the ship: cold = slow, hot = full speed. Draw the Core's fire from it. */
  heat?: number;
  /** The reactor needle: 0 = calm, 1 = pinned. Green below T.needleGreen, red from T.needleRed
   *  (engines sputter). */
  needle: number;
  /** Seconds out of the green (socket cells go dark at T.needleDarkAfter). */
  needleHot: number;
  /** How far outside the ship threats can be seen (px, world). */
  sight: number;
  /** Inside a nebula place right now (dim lamps, power x1.4). */
  inNebula: boolean;
  /** Inside an ion storm cell right now (crackle on the hull; reactor heats faster, power further). */
  inStorm: boolean;
  streak: number;
  furnace: number;
  /** @deprecated v1: use `things` (guns' `gun`). Copy of the first gun's state. */
  gun: Gun;
  /** Engine fuel: seconds of full-power burn stored (0..T.fuelMax). Cargo fed into the Core tops
   *  it up; the Helm's burn (button held) uses it up. With an empty tank the burn is weaker
   *  (T.burnDry). Show it as a little tank/flame gauge by the engines. */
  fuel: number;
  /** Seconds the hull has been pressed against a solid body (planet, giant rock, ore rock, the
   *  derelict) without a break; 0 when clear. While > 0 the ship slides along the body's edge
   *  (critic v4 §1): the view may scrape sparks along the hull's touching side. */
  contact?: number;
  /** Turning out of a pocket between two solid bodies: round the body at (x, y) (WORLD FRAME),
   *  `dir` 1 or -1, for `left` more seconds (`t` so far); null otherwise. */
  dodge?: { x: number; y: number; dir: number; left: number; t: number } | null;
  /** @deprecated v1: vel.x */ vx: number;
  /** @deprecated v1 */ drift: number;
  /** @deprecated v1: speed */ cruise: number;
  /** @deprecated v1: stick.x */ steer: number;
  /** @deprecated v1 */ crates: number;
  /** @deprecated v1 */ heavyCrates: number;
  /** @deprecated v1 */ shield: number;
}

/** @deprecated v1 station record (stations[id]); kept in sync from `things` for the old view. */
export interface Station {
  id: StationId;
  x: number; y: number;
  heat: number;
  hot: boolean;
  user: number | null;
  progress: number;
  shorted: boolean;
}
/** @deprecated v1 */
export interface Socket { id: SocketId; x: number; y: number; cell: number | null }
/** @deprecated v1 */
export interface Cell { id: number; socket: SocketId | null; carriedBy: number | null; x: number; y: number; dark: boolean }

/** Something small lying on the floor (dropped shells, patch, snack). SHIP FRAME. */
export interface FloorItem { id: number; kind: Exclude<ItemKind, "cell">; x: number; y: number }

/**
 * A cargo crate (ore off a rock or a meteor, salvage from wreckage, a derelict or a convoy's
 * spill, loot from a downed raider) caught through a hatch. It never lies on the floor: it hooks
 * onto the overhead CARGO RAIL at the hatch and rides it to the Core by itself (draw a slim rail
 * overhead from `fromX, fromY` to `toX, toY`, the crate hanging from it, above the crew), where
 * it drops in (event "fed": Delivery power for `by`, fuel for the burn). `x, y` (SHIP FRAME) is
 * where it is on the rail now; `ride` 0..1 how far along. Nobody carries cargo any more
 * (`carriedBy` is always null; `crew.carryCargo` always null).
 */
export interface Cargo {
  id: number; kind: "ore" | "salvage" | "loot"; x: number; y: number; carriedBy: number | null; look: number;
  /** 0..1 along the rail (0 at the hatch, 1 at the Core). */
  ride: number;
  /** The rail's ends (SHIP FRAME): just inside the hatch, and the Core. */
  fromX: number; fromY: number; toX: number; toY: number;
  /** Who caught it (gets the Delivery power when it drops into the Core), -1 none. */
  by: number;
}

// ------------------------------------------------------------------ power (as v1, SHIP FRAME)

/** A bead of power flying from where it was made (SHIP FRAME) to the Core. */
export interface Bead {
  id: number;
  kind: PowerKind;
  value: number;
  maker: number;
  fromX: number; fromY: number;
  t: number;
}
export interface Banked { kind: PowerKind; value: number; maker: number }
export interface Core {
  bank: Banked[];
  sinceSurge: number;
  autoAt: number;
  cap: number;
}
export interface SurgeStep { slot: number; part: PartId; power: number; boost: number; active: boolean }
/** A surge travelling up the power line from the Core (t 0) to the helm's jump drive (t 1). */
export interface Surge {
  id: number;
  t: number;
  dur: number;
  kinds: PowerKind[];
  counts: Record<PowerKind, number>;
  basePower: number;
  baseBoost: number;
  steps: SurgeStep[];
  reached: number;
  power: number;
  boost: number;
  total: number;
  /** In the boss system once she's here: the Lance fires into her when it lands. */
  lance: boolean;
}
export interface JumpDrive {
  /** Power landed this system. Boss system: damage dealt to her (the gauge is her HP, reversed).
   *  Never more than T.gaugeMax x target (the overflow past the target pays a little scrap at the jump). */
  gauge: number;
  target: number;
  full: boolean;
}

// ------------------------------------------------------------------ the star system (WORLD FRAME)

/** Places to visit in a system (redesign §2). Each has simple rules and a clear "done". */
export type PlaceKind = "cloud" | "rock" | "pod" | "trader" | "comet" | "whale" | "pirates" | "nebula" | "planet";
export const PLACE_KINDS: readonly PlaceKind[] = ["cloud", "rock", "pod", "trader", "comet", "whale", "pirates", "nebula", "planet"];

/**
 * A place in the system (WORLD FRAME). The TV shows each as an icon at the screen edge pointing
 * to it (and on a small system ring) until it's done or eaten. Rules by kind:
 * - cloud (scrap cloud): pieces of scrap (`flotsam` with this place id) hang in a ring of radius
 *   `r`. Fly through slowly with a hatch held open: pieces in reach are caught (Catch power, some
 *   scrap). Done when every piece is caught.
 * - rock (ore rock, radius `r`, `hp`): park beside it and shoot it (Hit power). Every few hits an
 *   ore chunk breaks off and drifts to the ship: catch it at the hatch. Done when it breaks apart.
 * - pod (distress pod): pull alongside (`T.boardReach` from a hatch, slow) and hold the hatch:
 *   its passenger comes aboard (`passenger`). Feed them a snack if you have a shelf, then fly to
 *   the planet they point at (`dest`) and hold the hatch there to drop them off (Delivery power,
 *   tips). Done when dropped off.
 * - trader: pull alongside and hold the hatch to dock: it mends some hull and its wares appear as
 *   boxes on the pad (`Box.trader`); hold on one to buy it. Done once you buy one or fly off.
 * - comet: flies a long loop (`vel`). Near the ship it sheds sparks (flotsam) along its tail:
 *   chase it with a hatch open to catch them. Done when it has shed all `count` sparks.
 * - whale (space whale): swims slowly (`vel`). Fly alongside it at its pace (`pacing`): it hums
 *   Tune power into the ship and its song fills (`progress`). Done when the song is full.
 * - pirates: `count` raiders (enemies with this place id) guard `home`. Come near and they chase
 *   and shoot; shoot them down (Hit power), dodge (Dodge power), or outrun them (they go home
 *   past `T.raiderLeash`). Done when all are shot down (they drop loot to catch).
 * - nebula (radius `r`): inside, lamps dim and power goes further (x1.4) but the reactor heats
 *   faster. Stay inside to soak it up (`progress`); done when full (a burst of power).
 * - planet: a landmark and a drop-off point for passengers. Never done.
 * A place can be a system's SET-PIECE (`StarSystem.setpiece.place`): the leviathan is a whale with
 * a much bigger `r` (pace it further out: `paceRange` in places.ts). (The derelict set-piece is
 * not a Place: it lives on `StarSystem.setpiece` itself.)
 */
export interface Place {
  id: number;
  kind: PlaceKind;
  x: number; y: number;
  /** Size (px): the body's radius (rock, planet, nebula, cloud spread, trader, whale...). */
  r: number;
  /** Moving places (comet, whale): velocity, px/s. */
  vel: Vec;
  /** waiting: not visited yet; active: something going on (in progress); done; eaten (the Devourer got it first). */
  state: "waiting" | "active" | "done" | "eaten";
  /** 0..1 how far along: cloud/comet catches, rock damage, whale song, nebula soak, pod 0/0.5/1. */
  progress: number;
  /** Rock HP left / at full; pirates: raiders left / at full; comet: sparks still to shed / total. */
  hp: number; maxHp: number;
  count: number;
  /** Pieces caught from it so far. */
  caught: number;
  /** Pod: the planet place its passenger wants to go to; -1 otherwise. */
  dest: number;
  /** Pod: the (first) passenger's id once aboard; -1 otherwise. A pod holds `count` passengers
   *  (more for bigger crews); it's done when the last of them is dropped off. */
  passenger: number;
  /** Pirates: where they guard. Comet/whale: the center of the loop they travel. */
  home: Vec;
  /** Comet/whale: angle along their loop (rad), and the loop's radii. */
  orbit: number; orbitRx: number; orbitRy: number;
  /** Whale: the ship is pacing alongside right now. Trader: docked. Pirates: chasing. (Pirates
   *  come out to meet you once you're within T.raiderSally of their patch.) */
  pacing: boolean;
  /** Seconds since something last happened here (for timers). */
  timer: number;
  /** Planets: a look number (palette/kind) for the renderer. */
  look: number;
  /** Every place: a procedural look seed (the view builds its unique look from it). */
  seed: number;
  /** THE GOAL: the one place the crew should head for now (at most one place in the system has
   *  this; it's `system.goal`). Draw its edge marker big, its pin, its halo. Planets are the goal
   *  while a passenger wants dropping off there. */
  goal: boolean;
  /** Pulse it: it's the goal and the ship isn't there yet (stops once you're at it and working). */
  needsYou: boolean;
  /** Moving places (whale, pod, trader): how far (px) it has swung out sideways to pass round a
   *  giant rock, the derelict, a planet or another whale (nothing outside ever overlaps). */
  swing?: number;
  /** ...and how far it's swinging out to (it eases toward this). */
  swingTo?: number;
}

/** The system's star: a big bright body in the middle (bump into it like a planet). */
export interface Star { x: number; y: number; r: number }

/**
 * The Devourer as a dark front (WORLD FRAME): everything with x * nx + y * ny < edge is eaten.
 * It moves `speed` px/s along (nx, ny). Draw it as a dark wall on that side of the line.
 */
export interface Front { nx: number; ny: number; edge: number; speed: number }

export interface StarSystem {
  waves: Wave[];
  happening: Happening | null;
  /** World size (px): x 0..w, y 0..h. */
  w: number; h: number;
  kind: SystemKind;
  star: Star;
  places: Place[];
  front: Front;
  /** Where the ship arrived. */
  start: Vec;
  /** The "it's close" moment has been announced. */
  nearSaid: boolean;
  /**
   * THE GOAL, decided by the rules (so the TV, the phones and the bots agree). One at a time,
   * sticky (it changes only when the goal is done, gone, out of reach of the front, or something
   * clearly better turns up):
   *   goal     the place id to head for (its `Place.goal` is true), or -1.
   *   goalFor  why: "visit" a place; "dropoff" a passenger at this planet; "jump" (the gauge is
   *            full: fly to the jump beacon (`beacon`) and pull the lever there, goal -1);
   *            "run" (nothing left worth visiting and not full yet: on up the route, ahead of
   *            the dark, goal -1); "none".
   */
  goal: number;
  goalFor: "visit" | "dropoff" | "jump" | "run" | "none";
  /** This stretch's job (a copy of the map node's, counting). null: none here. */
  mission?: Mission | null;
  /** A hunt: seconds to the next raider coming for you (sim bookkeeping). */
  huntIn?: number;

  // ---- THE JOURNEY (Ethan 17 Dec: "like a journey, not stuck in the same place in space")
  /**
   * The route: a long, gently winding stretch "up" the screen (y decreasing). `pts` is its middle
   * line from where you enter (pts[0], at the bottom) to the jump beacon (last point, at the top);
   * `width` is how wide the flyable lane is (px, the ship is kept within width/2 of the middle
   * line); `length` is the middle line's length (px). Places sit to the left and right of it as
   * detours; scenery slides past further out.
   */
  route: {
    pts: Vec[]; width: number; length: number;
    /** Its shape (from the seed): "winding" gentle wander, "straight" nearly straight, "sbend" two
     *  big sweeping curves, "zigzag" sharp doglegs. */
    shape: RouteShape;
    /** Stretches where the lane is narrower than `width` (route distances, px): a canyon between
     *  giant rocks. The ship is kept within `width / 2` of the middle line there. Use laneHalf()
     *  in route.ts for the half-width at a distance. */
    narrow: { from: number; to: number; width: number }[];
  };
  /** The jump beacon at the far end (pull the lever within `r` of it once the gauge is full). */
  beacon: { x: number; y: number; r: number };
  /** How far along the route the ship is, 0 (entry) .. 1 (the beacon): the corner map's progress bar. */
  progress: number;
  /** The route's forward direction where the ship is (unit vector; the ship cruises along it). */
  ahead: Vec;
  /** The ship is at the beacon (within beacon.r). */
  atBeacon: boolean;
  /** The lever works now: the gauge is full and the ship is at the beacon, or the Devourer is
   *  about to catch it (its warning is on: jump anywhere, your call). */
  leverOpen: boolean;
  /** This system's biome (sector 1 has four: the view picks colors, dust, scenery sets). */
  biome: Biome;
  /** Procedural look seed for the whole system (backdrop, star colors). */
  look: number;
  /** Passing scenery along the route (not touchable): see Scenery. */
  scenery: Scenery[];
  /** Hazards laid across the route ahead (systems 1-2): see Hazard. */
  hazards: Hazard[];
  /** Each hazard field's intended way through (one per field still around): see HazardField. */
  fields: HazardField[];
  /** Route distance (px) where the next hazard field goes (sim bookkeeping). */
  hazardNext: number;

  // ---- RUN VARIETY (each system is different: see RunFlavour, ConditionKind, Setpiece)
  /** This system's condition (one rule that colors the whole stretch; the fork shows it too):
   *  see ConditionKind. */
  condition: ConditionKind;
  /** The system's one signature set-piece (see Setpiece). */
  setpiece: Setpiece;
  /** Giant rocks (WORLD FRAME, hard bodies: the ship bounces off, nothing else happens): the walls
   *  of a canyon, the island a split lane goes round. Much bigger than the ship. Draw them as
   *  landmarks (seeded by `look`). */
  giants: Giant[];
  /** Ion storm cells drifting across the route (condition "ionStorm"): see Storm. */
  storms: Storm[];
  /** Seconds to the condition's next event (meteor, salvage drift, patrol...; sim bookkeeping). */
  condIn: number;
  /** Seconds to the next drift of loose pieces across the route, and the side the last came from (sim bookkeeping). */
  driftIn: number;
  driftSide: number;
}

/** A giant rock (WORLD FRAME). */
export interface Giant { id: number; x: number; y: number; r: number; look: number }

/**
 * An ion storm cell (WORLD FRAME): a crackling cloud of radius `r` drifting at (vx, vy). While the
 * ship is inside one (`ship.inStorm`) the reactor heats T.stormNeedle x faster (crank work),
 * power goes T.stormPower x further and sight drops; it sheds charged sparks (flotsam "spark")
 * near the ship to catch at a hatch.
 */
export interface Storm { id: number; x: number; y: number; r: number; vx: number; vy: number; look: number }

/**
 * A system's CONDITION (chosen per map node from the run's flavour; shown at the fork):
 * - "clear": nothing special.
 * - "meteors": a meteor shower: meteors (hazards of kind "meteor") streak across the route ahead
 *   every few seconds, both ways: shoot them (they break into ore chunks to catch) or dodge.
 * - "ionStorm": storm cells drift across the route (`system.storms`).
 * - "graveyard": a derelict graveyard: wreck scenery close by the lane, salvage drifting off it
 *   (pieces "salvage": cargo), scrap clouds hold salvage.
 * - "whales": a migrating whale pod: two or three whales swim up the route together.
 * - "convoy": a trade convoy: traders sail up the route in a line, cargo floating behind them.
 * - "pirates": pirate territory: an extra pirate patch, and a raider on patrol comes after you
 *   now and then (never in system 1).
 */
export type ConditionKind = "clear" | "meteors" | "ionStorm" | "graveyard" | "whales" | "convoy" | "pirates";
export const CONDITION_KINDS: readonly ConditionKind[] = ["clear", "meteors", "ionStorm", "graveyard", "whales", "convoy", "pirates"];

/**
 * A system's SET-PIECE: its one signature moment, somewhere along the route (`from`..`to`, route
 * distances; `x, y` its middle, WORLD FRAME). Event "setpiece" fires when the ship reaches it.
 * - "derelict": a huge dead ship beside the route (radius `r`, bigger than yours, a hard body you
 *   bump off). Pull alongside, slow, with a hatch's outside within T.salvageReach of its hull, and
 *   hold the hatch: a cargo crate comes aboard every T.salvageHold s (`GameState.cargo`: it
 *   rides the cargo rail to the Core). `count` crates, `caught` so far, `progress` = caught /
 *   count; `state` "done" when emptied (a module box as salvage), "eaten" if the dark gets it.
 *   When it's the crew's goal, `goal` is true (system.goal is -1 then and goalFor "visit"):
 *   draw the goal pin and edge marker on it; `needsYou` pulses it until you're alongside.
 * - "canyon": the lane narrows between walls of giant rocks (`route.narrow`, `giants`), with
 *   junk caught between them.
 * - "island": a giant rock sits in the middle of the route; the lane splits round it (left or
 *   right: one side has a scrap cloud tucked in behind it).
 * - "leviathan": a whale bigger than any other (place kind "whale" with a big `r`: `place`);
 *   pacing it sings a long song for a lot of power and scrap.
 * - "moth": the Lantern Moth's system (she is the set-piece).
 * - "none".
 */
export type SetpieceKind = "derelict" | "canyon" | "island" | "leviathan" | "moth" | "none";
export interface Setpiece {
  kind: SetpieceKind;
  /** The place that is the set-piece (the leviathan), or -1. */
  place: number;
  from: number; to: number;
  /** Its middle (WORLD FRAME); the derelict's center. */
  x: number; y: number;
  /** The ship has reached it (event "setpiece" fired). */
  reached: boolean;
  /** The derelict only (else 0 / "waiting" / false): its size (px), crates in it and cut loose so
   *  far, progress 0..1, state, whether it's the goal and wants you, and its art seed. */
  r: number;
  count: number;
  caught: number;
  progress: number;
  state: "waiting" | "active" | "done" | "eaten";
  goal: boolean;
  needsYou: boolean;
  look: number;
  /** The derelict only: what it was (sets its silhouette and size: freighter long and boxy,
   *  liner rounded with rows of windows, miner squat with drill arms, warship sharp with dead gun
   *  turrets), its heading (rad, world), what its crates hold (the Cargo kind each comes aboard
   *  as: a freighter's salvage, a liner's or warship's loot, a miner's ore), and the ship's room
   *  you take whole when it's emptied (offered at the next build break). Else "none"/0/"salvage"/"deck". */
  wreck: WreckKind;
  angle: number;
  crate: Cargo["kind"];
  module: ModuleKind;
}

/** What a derelict was (see Setpiece.wreck). */
export type WreckKind = "none" | "freighter" | "liner" | "miner" | "warship";

/** Route shapes (see StarSystem.route.shape). */
export type RouteShape = "winding" | "straight" | "sbend" | "zigzag";

/** What a hazard field is made of. */
export type HazardKind = "rocks" | "debris" | "mines" | "ice"
  /** A meteor (condition "meteors"): a big rock streaking across the route fast (`vx, vy`), with a
   *  glowing tail behind it. Shot: it breaks into ore chunks (flotsam) to catch. */
  | "meteor";

/**
 * One hazard piece across the route (WORLD FRAME). Fields are laid ahead of the ship as it goes:
 * "rocks" (a loose cluster to weave through), "debris" (a line with one ship-wide gap, sliding
 * sideways), "mines" (wake up when you pass close, `armed`, and drift at you), "ice" (slabs that
 * crack into shards flying apart when you come near; shards have `cracked`). Touching the hull:
 * a small dent and maybe a fire/breach/short (event hazardHit). A close pass: Dodge power for
 * the Helm (event dodge). Guns can shoot them (hazardDown). Draw at x, y with radius r; `look`
 * seeds the art, `spin` is a slow spin direction.
 */
export interface Hazard {
  id: number;
  kind: HazardKind;
  /** Pieces laid together share a field id. */
  field: number;
  x: number; y: number;
  vx: number; vy: number;
  r: number;
  hp: number;
  look: number;
  spin: number;
  armed: boolean;
  cracked: boolean;
  /** Closest gap to the hull so far (px; -1 once a dodge was scored). */
  closest: number;
  gone: boolean;
}

/**
 * A hazard field's intended way through (WORLD FRAME), for the view to mark the path: the gap
 * centre (gx, gy), its width across the route, and the across-the-route direction (nx, ny) so
 * the gap runs from (gx - nx*width/2, gy - ny*width/2) to (gx + nx*width/2, gy + ny*width/2).
 * A debris line's gap slides with the line (vx, vy); other fields' gaps stay put (the widest
 * space between their pieces when laid). Dropped once all its pieces are gone.
 */
export interface HazardField {
  id: number;
  kind: HazardKind;
  gx: number; gy: number;
  width: number;
  nx: number; ny: number;
  vx: number; vy: number;
}

/** Sector 1's biomes. */
export type Biome = "dustbelt" | "icefield" | "glowreef" | "emberdrift";

/**
 * Scenery along the route (WORLD FRAME), drawn behind the play plane so it slides past as you
 * travel: `depth` 0..1 (0 = level with the ship, 1 = far back: scroll it slower). Never touched,
 * never in the way. `look` is its procedural seed.
 */
export interface Scenery {
  id: number;
  kind: "planet" | "moon" | "belt" | "station" | "wreck" | "star";
  x: number; y: number;
  /** Size (px at depth 0). Belts: half-length (they lie across the route at `angle`). */
  r: number;
  angle: number;
  depth: number;
  look: number;
}

// ------------------------------------------------------------------ outside the ship (WORLD FRAME)

export type EnemyKind = "raider" | "leech" | "larva" | SwarmKind;
/** The little moths that come in waves (waves.ts): quick and small, middling, and big and slow. */
export type SwarmKind = "mite" | "flit" | "hulk";
/** One wave of a stretch: when (stop.t), which sides (screen angles, picked at the warning), who's
 *  still to come (the last goes first), how many there were and how many got a bite in. */
export interface Wave {
  id: number; at: number; dirs: number[]; units: SwarmKind[]; total: number; bitten: number;
  state: "waiting" | "warn" | "on" | "done"; next: number;
}
/** A little thing that happens on the way (happenings.ts). `t` < 0: not yet. */
export type HappeningKind = "shadow" | "parcels" | "stars" | "gravity" | "tailwind" | "hiccup";
export interface Happening { kind: HappeningKind; at: number; t: number; lasts: number }
/** Twists (twists.ts): what gets harder for good, and what it pays on the spot. */
export type TwistKind = "swarm" | "swift" | "sides" | "hungry" | "hot" | "rocky" | "dear";
export type TwistReward = "gun" | "arm" | "scrap" | "room" | "part" | "plate";
export interface TwistCard { harder: TwistKind; reward: TwistReward }
export interface TwistChoice { cards: TwistCard[]; nose: number; noseVel: number; timeLeft: number }
export interface Enemy {
  id: number;
  kind: EnemyKind;
  /** WORLD FRAME (latched larvae: their spot on the hull, moving with the ship). */
  x: number; y: number;
  vx: number; vy: number;
  facing: number;
  hp: number; maxHp: number;
  /** Raiders: guard (at home), chase (after the ship), home (giving up). Larvae: approach, latched.
   *  "orbit" is v1. */
  mode: "approach" | "orbit" | "latched" | "guard" | "chase" | "home";
  /** Latched larvae: where on the hull (SHIP FRAME). */
  latchX: number; latchY: number;
  fireIn: number;
  /** The tell before a shot (the barrel glows). */
  aiming: boolean;
  gnawIn: number;
  seen: boolean;
  hurt: number;
  /** Latched larvae: where crew stand inside to prise it off (SHIP FRAME), and progress 0..1. */
  insideX: number; insideY: number;
  prise: number;
  /** The place it belongs to (pirates), or -1. */
  place: number;
  /** Raiders: seconds spent chasing (a patrol gives up after T.patrolStay and flies off). */
  chased?: number;
  /** A patrol giving up: where it flies off to (WORLD FRAME); it's gone once well out of sight. */
  leaveTo?: Vec;
  /** Little moths: the wave they came with. */
  wave?: number;
}

export interface Shot {
  id: number;
  from: "ship" | "enemy";
  /** WORLD FRAME. */
  x: number; y: number;
  vx: number; vy: number;
  life: number;
  damage: number;
  closest: number;
  /** Ship shots that burst: hits everything this near (px). */
  splash?: number;
  /** Ship shots: the crew member who fired it (-1 none, -2 a helper arm), and the gun. */
  by?: number;
  gun?: number;
}

/** @deprecated v1 hazard rocks. Always empty. */
export interface Rock { id: number; x: number; y: number; vx: number; vy: number; r: number; hp: number; spin: number; seen: boolean; closest: number }

/**
 * Floating stuff to catch at a hatch (WORLD FRAME): scrap (scrap clouds), ore (chunks off an
 * ore rock), spark (a comet's tail), loot (a downed pirate's). A held-open hatch pulls pieces
 * near it in; pieces within reach are caught one at a time (Catch power, sometimes scrap).
 */
export interface Flotsam {
  id: number;
  kind: "scrap" | "salvage" | "ore" | "spark" | "loot";
  x: number; y: number;
  vx: number; vy: number;
  spin: number;
  /** Within reach of a hatch right now (catchable). */
  inReach: boolean;
  seen: boolean;
  /** The place it came from (-1 none). */
  place: number;
  /** Seconds left before it fades (sparks, loot); Infinity-like 9999 for cloud scrap. */
  life: number;
  /** Being reeled in on a hatch's grapple line: that hatch thing's id (draw a line from the
   *  hatch's outside point to the piece), or -1. */
  reel: number;
}

/** @deprecated v1 docking shuttles/pods. Always null. */
export interface Dock { kind: "pod" | "shuttle"; arrive: number; passengers: number; pickup: boolean; waitLeft: number }

export type DamageKind = "fire" | "breach" | "short";
/** A problem inside (SHIP FRAME). Every one is a one-person job. */
export interface Damage {
  id: number;
  kind: DamageKind;
  x: number; y: number;
  /** @deprecated v1 rooms ("cockpit" above the hold). */
  room: "cockpit" | "hold";
  progress: number;
  /** @deprecated v1 (patch plates now speed a weld instead). */
  plated: boolean;
  /** Shorts: the thing it knocked out (`thing`), and v1's station id. */
  thing: number;
  station: StationId | null;
  spreadIn: number;
  age: number;
  /** Always 1 now (every problem is a one-person job). */
  hands: 1 | 2;
  /** A chore for idle hands (makes only a little Repair power when fixed: T.choreRepair). */
  chore?: boolean;
  holders: number;
  /** Pulse it (nobody is on it yet). */
  needsYou: boolean;
}

/** A passenger from a distress pod (SHIP FRAME inside). */
export interface Passenger {
  id: number;
  species: number;
  name: string;
  x: number; y: number;
  /** Where they sit or stand (SHIP FRAME), and the bunk thing id if on one (-1 otherwise). */
  seatX: number; seatY: number; bunk: number;
  /** @deprecated v1 seat index. */
  seat: number;
  /** boarding: walking in from the hatch; seated; leaving (being dropped off); gone. */
  mode: "boarding" | "seated" | "leaving" | "gone";
  /** What they want right now (an icon over their head): a snack, or to be dropped off at `dest`. */
  want: "snack" | "dropoff" | null;
  /** The planet place they want to go to (it shows where to fly). */
  dest: number;
  /** The pod place they came from. */
  pod: number;
  patience: number;
  happy: boolean;
  fed: boolean;
  /** Seconds since boarding. */
  aboard: number;
  /** @deprecated v1 */ rideLeft: number;
  /** Seconds until they're hungry again (want "snack" again) while aboard; -1 = not counting
   *  (no snack shelf, or they already want one). A passenger fed recently tips more. */
  hungryIn: number;
}

// ------------------------------------------------------------------ the boss (WORLD FRAME)

export type MothAttack = "gust" | "lunge" | "dust" | "larvae" | "grab";
export interface Moth {
  /** WORLD FRAME. She stays around the ship. */
  x: number; y: number;
  facing: number;
  orbit: number;
  hp: number; maxHp: number;
  phase: 1 | 2 | 3;
  /** Her attack under way. `at` (SHIP FRAME, gust and lunge only): where on the hull the blow
   *  will land, fixed when the tell starts: draw a warning glow / target ring there for the whole
   *  tell and active stages (critic v4 §2), so every blow is telegraphed where it lands. */
  attack: { kind: MothAttack; stage: "tell" | "active"; t: number; dur: number; dir: number; slip: number; at?: Vec } | null;
  /** The marks her blows left aboard (critic v4 §2), newest last, at most T.mothMarks: SHIP FRAME
   *  points on the hull. `kind` "scorch" (a wing gust's burn), "claw" (a lunge's gouge), "bite"
   *  (a grab she held on through); `dmg` the hull it took (0 when slipped: then `dodged`); `age`
   *  seconds since. Draw each as a scorch/gouge decal on the hull at (x, y), fading over T.markFade
   *  s (a dodged one as a brief near-miss flash). Every landed blow also leaves a small job there
   *  (a fire for a gust, a breach for a lunge) when there's room for one. */
  marks?: { id: number; kind: "scorch" | "claw" | "bite"; x: number; y: number; dmg: number; dodged: boolean; age: number }[];
  nextAttackIn: number;
  eyesOpen: number;
  grab: { progress: number; t: number } | null;
  /** Seconds her dust darkens the ship (work is slow away from lamps). */
  dust: number;
  /** @deprecated v1 rooms; both equal `dust`. */
  dark: { cockpit: number; hold: number };
  /** She's arrived (before that she's off in the dark). */
  here: boolean;
  /** How much Lance damage she can take right now (HP): it builds up at T.mothLanceRate x her
   *  HP per second, so no crew can burn her down in a few huge lances (the fight lasts about
   *  60-90 s at any crew size). A lance bigger than this only does this much. */
  lanceRoom?: number;
  /** Seconds since she arrived. */
  foughtFor?: number;
  /** Her size (px): her wings reach this far from her middle (bigger than the ship: scale her
   *  model by it). She always stays at least this far plus a margin outside the hull. Shots hit
   *  her body (within T.mothBody of her middle). */
  r: number;
}

// ------------------------------------------------------------------ map and fork

export interface MapNode {
  id: number;
  col: number; lane: number;
  /** What the system holds. */
  system: SystemKind;
  /** @deprecated v1 kind (calm->ferry, pirate->combat, nebula->hazard). */
  kind: StopKind;
  /** Jump target (boss: her HP; port: 0), before the crew factor. */
  target: number;
  /** @deprecated v1 */ time: number;
  next: number[];
  /** What this system will be like (decided with the map, so the fork can show it): its
   *  condition, set-piece, route shape and biome. The port's are "clear" / "none". */
  condition: ConditionKind;
  setpiece: SetpieceKind;
  shape: RouteShape;
  biome: Biome;
  /** Which stretch of the run it is, 1-based (a port: the stretch after it). */
  stretch?: number;
  /** A breather: gentle condition, thin hazards, no pirates coming for you. */
  quiet?: boolean;
  /** Extra scrap for jumping out of it with a full gauge (pirate lanes pay more): show it on the
   *  fork's lane, so the choice is trouble against pay. */
  pay?: number;
  /** The job on offer in this stretch (20 Dec, "Making sense of it"): show it on the fork's lane
   *  with its reward. Absent: stretch 1, ports and the Moth's. */
  mission?: MissionOffer;
}

/** What a stretch's job asks for (docs/redesign.md, "Jobs"). Optional to do; never needed to jump. */
export type MissionKind = "rescue" | "hunt" | "salvage" | "mine" | "outrun" | "catch";
/** What doing it earns: the only free thing at the next break. */
export type MissionReward = "room" | "gun" | "hatch" | "part" | "repair" | "scrap";
/** `need`: how many (rescue: people, hunt: raiders, salvage: crates, mine: rocks, catch: pieces;
 *  outrun: the seconds you have to jump in). */
export interface MissionOffer { kind: MissionKind; need: number; reward: MissionReward }
/** The job under way (`StarSystem.mission`). `have` counts up to `need` (outrun: seconds used so far,
 *  and `state` turns "done" only on the jump). "failed": it can't be done any more this stretch. */
export interface Mission extends MissionOffer { have: number; state: "open" | "done" | "failed" }
/** `stretches`: how many star systems a whole run has (the Moth's included, ports not). */
export interface SectorMap { nodes: MapNode[]; current: number; visited: number[]; stretches: number }

/** @deprecated v1 shop shelf; always null in v2 (boxes on the pad replace it). */
export type ShopItem =
  | { kind: "part"; part: PartId; price: number; sold: boolean; x: number; y: number }
  | { kind: "repair"; price: number; amount: number; sold: boolean; x: number; y: number }
  | { kind: "fuel"; price: number; sold: boolean; x: number; y: number }
  | { kind: "reroll"; price: number; sold: boolean; x: number; y: number }
  | { kind: "ready"; price: 0; sold: boolean; x: number; y: number };
/** @deprecated v1 */
export interface Shop {
  kind: "shelf" | "port";
  items: ShopItem[];
  over: number[];
  hold: number[];
  ready: boolean[];
  countdown: number | null;
  rerolls: number;
  t: number;
}

export interface Fork {
  lanes: { node: number; angle: number }[];
  nose: number;
  noseVel: number;
  timeLeft: number;
}

// ------------------------------------------------------------------ the system visit in progress

export interface Stop {
  node: number;
  /** @deprecated v1 kind; use `system`. */
  kind: StopKind;
  system: SystemKind;
  /** 1-based stretch number in the sector (1..map.stretches). */
  index: number;
  /** Seconds since arrival. */
  t: number;
  /** @deprecated v1 */ fumes: boolean;
  /** Scrap the Scrap Magnet has pulled this stretch (T.magnetMax at most). */
  magnet?: number;
  /** Scrap caught at the hatches this stretch (T.catchScrapMax at most). */
  catchScrap?: number;
}

/** The Devourer, from the ship's point of view. */
export interface Devourer {
  /** Distance (px) from the ship's middle to the front (negative = inside the dark). */
  dist: number;
  /** Seconds until the front reaches the ship if it sat still (dist / speed, >= 0). */
  timeLeft: number;
  /** Seconds the front needed to reach the arrival point (for a gauge: timeLeft / total). */
  total: number;
  /** The bite's wind-up: the front is about to reach the ship (event "frontWarn"). While
   *  `warning`, `warn` counts down the seconds (from T.frontWarn, at least 2) until the bite can
   *  land; it lands once warn is 0 and the ship is in the dark. Flying clear calls it off. */
  warning: boolean;
  warn: number;
  /** THE TIMER for the HUD: seconds until the front has swept the whole system (it moves at a
   *  steady speed whatever you do, so this only ever counts down, 1 per second once you've
   *  arrived). `clockTotal` is its value on arrival (dial = clock / clockTotal). `timeLeft`
   *  above is the distance to the front, which does change as you fly. */
  clock: number;
  clockTotal: number;
}

export interface Director {
  /** How many hot things there are now (things needing someone + problems + passengers waiting). */
  hotNow: number;
  hotTarget: number;
  /** Seconds to the next idle-hands chore check. */
  choreIn: number;
  /** THE TROUBLE BUDGET (redesign §3, "constant effort, never brutal"): hull hits per minute
   *  lately (a running average), and the most the crew should take (`troubleCap`, by crew size).
   *  While `trouble` is at the cap, raiders hold their fire, meteors and patrols wait, strays
   *  hang back: trouble comes at the same steady pace whatever the condition. */
  trouble: number;
  troubleCap: number;
  /** @deprecated v1 */ nextIn: number;
  /** @deprecated v1 */ passengersLeft: number;
  /** @deprecated v1 */ rockIn: number;
  /** @deprecated v1 */ flotsamIn: number;
}

// ------------------------------------------------------------------ events (one tick's worth)

export type GameEvent =
  | { type: "bead"; kind: PowerKind; value: number; maker: number; x: number; y: number }
  | { type: "surge"; id: number; total: number; kinds: number; power: number; boost: number; auto: boolean }
  /** A surge at least T.bigSurge of the jump target: cheer (camera push, sound, phones buzz). */
  | { type: "bigSurge"; id: number; total: number; share: number }
  | { type: "partFired"; surge: number; slot: number; part: PartId }
  | { type: "surgeLanded"; id: number; total: number; lance: boolean; eyes: boolean }
  | { type: "gaugeFull" }
  /** x, y WORLD FRAME. */
  | { type: "shot"; x: number; y: number; angle: number }
  | { type: "enemyShot"; x: number; y: number; angle: number }
  /** x, y SHIP FRAME (where it hit the hull). */
  | { type: "hit"; x: number; y: number; damage: number; source: DamageSource }
  | { type: "shieldBlock"; x: number; y: number }
  | { type: "enemyHit"; id: number; x: number; y: number }
  | { type: "kill"; id: number; kind: EnemyKind | "rock"; x: number; y: number; by: number }
  | { type: "latch"; id: number; x: number; y: number }
  | { type: "dodge"; x: number; y: number; close: boolean }
  | { type: "fireStarted" | "breachOpened" | "shortStarted"; id: number; x: number; y: number }
  | { type: "fireSpread"; id: number; x: number; y: number }
  | { type: "repaired"; kind: DamageKind; id: number; by: number }
  | { type: "plated"; id: number; by: number }
  | { type: "pickup" | "drop"; crew: number; item: ItemKind }
  | { type: "loaded"; crew: number }
  | { type: "take" | "leave"; crew: number; station: StickStation }
  | { type: "cellMoved"; cell: number; socket: SocketId | null }
  | { type: "cellDark"; cell: number }
  | { type: "docked"; kind: "pod" | "shuttle" }
  | { type: "hatchOpened"; by: number }
  | { type: "board" | "served" | "dropoff" | "grumpy"; passenger: number; tip?: number }
  | { type: "crateCracked"; by: number; scrap: number; heavy?: boolean }
  /** A piece caught at a hatch (x, y WORLD FRAME, where it was). */
  | { type: "caught"; id: number; kind: Flotsam["kind"]; by: number; x: number; y: number; scrap: number }
  | { type: "clutch"; job: "breach" | "crate" | "grab" | "board" | "dropoff" | "comet"; by: number[]; x: number; y: number }
  | { type: "shout"; crew: number }
  | { type: "tell"; attack: MothAttack; x?: number; y?: number }
  /** A blow lands (or is slipped): x, y (SHIP FRAME) where, for gust/lunge/grab (see Moth.marks). */
  | { type: "mothAttack"; attack: MothAttack; countered: boolean; x?: number; y?: number; damage?: number }
  | { type: "mothPhase"; phase: 2 | 3 }
  | { type: "mothArrives" }
  | { type: "eyesOpen" }
  | { type: "lance"; damage: number; eyes: boolean }
  | { type: "grabFree"; by: number[] }
  | { type: "bite"; damage: number }
  | { type: "jump"; overcharge: number; scrap: number }
  | { type: "arrive"; kind: StopKind; system?: SystemKind }
  | { type: "buy"; crew: number; item: ShopItem["kind"]; part?: PartId; price: number }
  | { type: "sold"; part: PartId; refund: number }
  | { type: "ready"; crew: number }
  | { type: "lane"; node: number }
  | { type: "won" | "lost"; reason: string }
  // ---- v2
  /** A place finished (x, y WORLD FRAME). Cheer. */
  | { type: "placeDone"; place: number; kind: PlaceKind; x: number; y: number; scrap: number }
  /** Something started at a place: docked with the trader, began pacing the whale, pirates gave chase... */
  | { type: "placeActive"; place: number; kind: PlaceKind }
  /** The Devourer's front swallowed a place. */
  | { type: "placeEaten"; place: number; kind: PlaceKind }
  /** Lots caught from one place (a whole scrap cloud, a comet chase, a rock's chunks). */
  | { type: "bigHaul"; place: number; kind: PlaceKind; count: number; x: number; y: number }
  | { type: "pirateDown"; id: number; place: number; x: number; y: number; by: number }
  | { type: "whaleSong"; place: number; x: number; y: number }
  | { type: "frontNear"; seconds: number }
  /** The front is about to reach the ship: the bite lands in `seconds` (>= 2) unless you get clear.
   *  Wind-up on the TV (the dark's edge rears up, a rumble, phones buzz). */
  | { type: "frontWarn"; seconds: number }
  /** The goal changed (system.goal / goalFor). */
  /** Waves: one's coming (from `dirs`, screen angles), one little moth got a bite in (SHIP FRAME), it's over. */
  | { type: "waveWarn"; wave: number; dirs: number[]; count: number }
  | { type: "swarmBite"; id: number; kind: SwarmKind; x: number; y: number }
  | { type: "waveDone"; wave: number; bitten: number; scrap: number }
  /** A shell that bursts (WORLD FRAME). */
  | { type: "boom"; x: number; y: number; r: number }
  /** A gun joined onto another: its new level. */
  | { type: "gunUp"; thing: number; level: number; crew: number }
  | { type: "happening"; kind: HappeningKind }
  | { type: "twist"; harder: TwistKind; reward: TwistReward }
  | { type: "goal"; place: number; why: StarSystem["goalFor"] }
  /** A module bolted on (the hull grows: rebuild its mesh; hull.key changed). */
  | { type: "moduleOn"; module: number; kind: ModuleKind; side: AttachPoint["side"] }
  /** A module box salvaged (it lands on the delivery pad, to place in the next build break). */
  | { type: "salvage"; kind: ModuleKind }
  /** A room's machine is fully wound (crew -1: an arm did it), or has run down. */
  | { type: "wound"; thing: number; crew: number }
  | { type: "stopped"; thing: number }
  /** The ship reached the jump beacon at the end of the route. */
  | { type: "beacon" }
  /** A stray larva shed by the Devourer, coming up from behind (WORLD FRAME). */
  | { type: "stray"; x: number; y: number }
  /** A hazard field laid across the route ahead (WORLD FRAME middle). */
  | { type: "hazardField"; kind: HazardKind; x: number; y: number; field?: number; gx?: number; gy?: number }
  | { type: "hazardHit"; id: number; kind: HazardKind; x: number; y: number }
  | { type: "hazardDown"; id: number; kind: HazardKind; x: number; y: number; by: number }
  | { type: "mineArmed"; id: number; x: number; y: number }
  | { type: "iceCrack"; id: number; x: number; y: number }
  /** Bumped into a planet, the star or a rock (no damage). x, y WORLD FRAME. */
  | { type: "bump"; x: number; y: number }
  /** Build: a box opened onto a tile, a thing picked up to move, a box bought, all ready. */
  | { type: "placed"; crew: number; thing: number; kind: ThingKind; tx: number; ty: number }
  /** A gun or hatch moved out onto a new room's wall as the room bolted on (critic v4 §4). */
  | { type: "thingMoved"; thing: number; kind: ThingKind; tx: number; ty: number }
  | { type: "pickedUp"; crew: number; thing: number; kind: ThingKind }
  | { type: "boxTaken"; crew: number; box: number; item: Box["item"]; price: number; free: boolean }
  | { type: "repairBought"; amount: number; /** Max hull gained: a repair past full thickens the hull. */ plated?: number }
  | { type: "buildDone" }
  /** A build break began and the hull was patched up by `amount` (the crew's own quick repairs). */
  | { type: "mended"; amount: number }
  /** The stretch's job moved on (at WORLD x, y), was finished, or can't be done any more. */
  | { type: "missionStep"; kind: MissionKind; have: number; need: number; x: number; y: number }
  | { type: "missionDone"; kind: MissionKind; reward: MissionReward }
  | { type: "missionFailed"; kind: MissionKind }
  /** A build break begins and the job's reward is here: `box` is on the pad, already yours (-1:
   *  "repair" mended `amount` hull, "scrap" paid `amount`). Also kept in `build.recap.got`. */
  | { type: "reward"; kind: MissionKind; reward: MissionReward; box: number; amount: number }
  /** The Hearth has burned low (`ship.heat` under T.heatLow): the ship is crawling. Feed it. */
  | { type: "hearthLow" }
  /** A salvaged room with nowhere to bolt on was broken up for `scrap`. */
  | { type: "brokenUp"; scrap: number }
  // ---- v2, run variety and work
  /** A cargo crate came in through a hatch (x, y SHIP FRAME, where it landed inside). */
  | { type: "cargoAboard"; cargo: number; kind: Cargo["kind"]; x: number; y: number }
  /** The derelict is emptied (x, y WORLD FRAME). Cheer. */
  | { type: "derelictDone"; x: number; y: number; scrap: number }
  /** Cargo fed into the Core (power, engine fuel). x, y SHIP FRAME. */
  | { type: "fed"; crew: number; x: number; y: number }
  /** A passenger is hungry again (a snack icon pops up over them). */
  | { type: "hungry"; passenger: number }
  /** A hatch's grapple line shot out at a piece (WORLD FRAME piece position). */
  | { type: "reel"; hatch: number; piece: number; x: number; y: number }
  /** A meteor streaks in across the route (WORLD FRAME). */
  | { type: "meteor"; id: number; x: number; y: number }
  /** A drift of loose pieces starts across the route (WORLD FRAME, where it comes from). */
  | { type: "drift"; kind: Flotsam["kind"]; x: number; y: number; count: number }
  /** A raider on patrol (condition "pirates") comes after the ship (WORLD FRAME). */
  | { type: "patrol"; id: number; x: number; y: number }
  /** The ship reached the system's set-piece (see Setpiece). */
  | { type: "setpiece"; kind: SetpieceKind; x: number; y: number }
  /** The ship entered an ion storm cell. */
  | { type: "storm"; id: number };

// ------------------------------------------------------------------ the logbook

export type DamageSource = "shot" | "rock" | "gnaw" | "moth" | "fire" | "breach" | "bite";

/** One system visit's record (for the logbook and the runner). */
export interface SystemLog {
  node: number;
  system: SystemKind;
  index: number;
  seconds: number;
  /** Seconds the ship was flying between places / at a place (inside a place's zone) / sitting still. */
  flying: number;
  exploring: number;
  still: number;
  /** Seconds the ship sat STOPPED (critic v4 §1): under 40 px/s, not at a place, and nobody
   *  working the hatch (catching, a drop-off, the derelict): pinned, or waiting about (at the
   *  beacon for the gauge too). Target: under 3% of a system. */
  stopped?: number;
  /** Places finished, by kind, and places there were (and by kind). */
  done: Partial<Record<PlaceKind, number>>;
  places: number;
  present: Partial<Record<PlaceKind, number>>;
  /** The Devourer caught the ship (a bite). */
  bitten: boolean;
  gaugeFull: boolean;
  /** Seconds from arrival to the gauge filling (-1 never). */
  fullAt: number;
  hullLost: number;
  scrap: number;
  /** Its condition and set-piece, and whether the set-piece was done (derelict emptied,
   *  leviathan's song sung; canyon/island: flown through). */
  condition: ConditionKind;
  setpiece: SetpieceKind;
  setpieceDone: boolean;
  /** Cargo crates fed to the Core, pieces reeled in on the grapple. */
  fed: number;
  /** Route progress (0..1) when the gauge filled (-1 never), and seconds from full to the jump. */
  fullProgress?: number;
  fullWait?: number;
  /** Hull hits taken (hit events) and the crew size, for the trouble budget's report. */
  hits?: number;
  /** It was a quiet stretch (MapNode.quiet). */
  quiet?: boolean;
  /** Hull and max hull on arrival, and how many modules the ship had. */
  hullIn?: number;
  scrapIn?: number;
  maxHull?: number;
  modules?: number;
  /** ...of them in its first minute. */
  early?: number;
  /** Its job and how it went, and whether the crew jumped clear with a full charge. */
  mission?: Mission | null;
  clean?: boolean;
  /** `log.scrapEarned` on arrival (the recap's scrap is what's been earned since). */
  earnedIn?: number;
  /** The Hearth's heat summed over the stretch's seconds (divide by `seconds` for the mean). */
  heatSum?: number;
  crew?: number;
}

export interface Logbook {
  stopsCleared: number;
  biggestSurge: number;
  surges: number;
  surges3: number;
  hitsTaken: number;
  damageTaken: number;
  damageBy: Record<DamageSource, number>;
  bites: number;
  biteDamage: number;
  kills: number;
  firesOut: number;
  breachesWelded: number;
  shortsFixed: number;
  passengersServed: number;
  catches: number;
  clutches: number;
  prised: number;
  scrapEarned: number;
  overcharges: number[];
  bought: PartId[];
  offered: PartId[];
  /** Hot-thing counts sampled each second of system time. */
  hotSamples: number[];
  endedAt: StopKind | null;
  endReason: string;
  time: number;
  actionTime: number;
  // ---- v2
  systems: SystemLog[];
  placesDone: number;
  /** Things placed in build breaks, and boxes bought. */
  placed: number;
  boxesBought: number;
  /** Seconds spent in build breaks. */
  buildTime: number;
  /** Raider-seconds spent chasing the ship, and of them out of every gun's reach. */
  raiderChase?: number;
  /** Waves seen off, those with not one bite taken, and what happened on the way. */
  waves?: number;
  wavesClean?: number;
  happened?: HappeningKind[];
  raiderOut?: number;
}

// ------------------------------------------------------------------ the whole state

export interface GameState {
  /** 2 = rules v2. */
  version: 2;
  seed: number;
  rng: number;
  tick: number;
  time: number;
  phase: Phase;
  phaseTime: number;
  nextId: number;

  crew: Crew[];
  /** The ship's floor plan (generated per run, grows with modules): see Hull. */
  hull: Hull;
  /** Placed things (SHIP FRAME). The source of truth for the ship's insides. */
  things: Thing[];
  /** Boxes (SHIP FRAME): offered on the pad, owned and waiting, or carried. */
  boxes: Box[];
  /** Per grid tile (index ty * GRID_W + tx): 1 if a thing blocks it. Kept by build.ts. */
  blocked: number[];
  items: FloorItem[];
  /** Cargo crates aboard, riding the overhead rail to the Core: see Cargo. */
  cargo: Cargo[];
  /** Parts on the power line by slot (0 = nearest the Core), derived from `things`. */
  parts: (PartId | null)[];

  ship: Ship;
  core: Core;
  beads: Bead[];
  surge: Surge | null;
  jump: JumpDrive;
  devourer: Devourer;

  /** The system visit in progress (null outside systems). */
  stop: Stop | null;
  system: StarSystem | null;
  build: Build | null;
  enemies: Enemy[];
  shots: Shot[];
  flotsam: Flotsam[];
  damage: Damage[];
  passengers: Passenger[];
  moth: Moth | null;

  map: SectorMap;
  fork: Fork | null;
  /** The twists taken so far (they last the whole run), the choice on now, and a reward still to land on the pad. */
  twists: TwistKind[];
  twist: TwistChoice | null;
  twistPay: TwistReward | null;
  director: Director;

  events: GameEvent[];
  log: Logbook;

  startHold: number;
  opts: GameOptions;
  /** The run's character, decided from the seed at the start: see Run. */
  run: Run;

  /** @deprecated v1 */ stations: Record<StationId, Station>;
  /** @deprecated v1 */ sockets: Record<SocketId, Socket>;
  /** @deprecated v1 */ cells: Cell[];
  /** @deprecated v1 */ rocks: Rock[];
  /** @deprecated v1 */ dock: Dock | null;
  /** @deprecated v1 */ shop: Shop | null;
}

// ------------------------------------------------------------------ the run's character (variety)

/** The run's flavour: what kind of stretch of the galaxy this run crosses (see RunFlavour). */
export type FlavourKind = "frontier" | "boneyard" | "wilds" | "tradelanes" | "raiderreach" | "squalls";
/** Starting gear (what the starter kit has extra; see RunFlavour.gear). */
export type GearKind = "gunner" | "hauler" | "trader" | "tinker" | "cozy" | "scout";

/**
 * EACH ADVENTURE IS UNIQUE (Ethan 17 Dec). Decided from the seed when the game is made, shown on
 * the sector map and the lobby/loading card:
 * - kind: the flavour. frontier (a bit of everything), boneyard (wrecks and salvage: derelicts,
 *   scrap, rocks), wilds (whales, comets, nebulas, ion storms), tradelanes (traders, convoys,
 *   pods), raiderreach (pirates, meteors, mines), squalls (storms, ice, comets).
 * - biomes: which biome each system has, in order (index = system number - 1).
 * - common / rare: place kinds this run has more / fewer of than usual.
 * - conditions: the conditions its systems draw from (MapNode.condition says which system has which).
 * - gear: the starting gear: gunner (a quick gun and a spare ammo crate), hauler (a spare hatch),
 *   trader (4 scrap to start), tinker (a part in the kit), cozy (a bunk and a snack shelf),
 *   scout (a lamp and a power socket).
 * - look: an art seed for the run's map/backdrop.
 */
export interface RunFlavour {
  kind: FlavourKind;
  biomes: Biome[];
  common: PlaceKind[];
  rare: PlaceKind[];
  conditions: ConditionKind[];
  gear: GearKind;
  look: number;
}
export interface Run { flavour: RunFlavour }

export interface GameOptions {
  legendaries: boolean;
  /** Cozy setting: the Devourer comes 40% slower. */
  cozy: boolean;
  /** What the last crew's lost ship left for this one (0 nothing, 1 scrap, 2 a helper arm, 3 both):
   *  the further they got, the better (`giftFor`). */
  gift: number;
  /** The ship they picked (ships.ts); null: any old one, plain, its looks from the seed. */
  ship: HullStyle | null;
  /** How hard a trip, 1..TRIPS: each past the first sets off with one more twist on, and more moths. */
  trip: number;
  /** The special kinds of gun that can turn up. */
  guns: ThingTrait[];
}

export interface CrewSpec {
  name: string;
  color: number;
  control: "human" | "bot";
  botLevel?: BotLevel;
  /** Which character they picked (view/cast.ts); -1 or absent: the usual one for their seat. Looks only. */
  cast?: number;
}
