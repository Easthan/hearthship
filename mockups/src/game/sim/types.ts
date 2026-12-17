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
//   system 2 -> jump -> build at the port -> fork -> system 3 (the Lantern Moth arrives) -> won/lost.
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
//            `devourer.dist` (how far the front is from the ship, px and seconds).
//   jump     the jump flash (phaseTime 0..T.jumpTime).
//   fork     `fork` (lanes and the nose, as v1) and `map`.
//   won/lost `log` for the logbook card.
//
// EXCITEMENT: `events` (one tick's worth) include "bigSurge", "jump", "bigHaul", "placeDone",
// "pirateDown", "whaleSong", "placed", "frontNear", "frontWarn", "beacon", "moduleOn",
// "salvage", "stray": celebrate them (camera push,
// sound, buzz). "frontWarn" is the bite's wind-up (>= 2 s before it can land: `devourer.warn`).
//
// CLARITY: ONE GOAL AT A TIME: `system.goal` / `goalFor` (and `Place.goal`, `Place.needsYou`)
// say where the crew should head now; the rules pick it (the bots' pilot follows it too), so
// the TV and the phones never guess. Every thing and damage has `needsYou` (pulse it); every
// crew member has `helper`, the most useful job for them right now (an optional arrow to it).
// Build breaks last at least `build.minLeft` more seconds and wait for every person's Ready.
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
export type Phase = "lobby" | "launch" | "build" | "system" | "jump" | "fork" | "won" | "lost"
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
  | "crank" | "surge" | "lever" | "hatch" | "fire" | "weld" | "fix" | "prise"
  | "pick-box" | "buy" | "place" | "drop-box" | "pick-up-thing";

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
  | "crank" | "ammo" | "snacks" | "patches" | "socket" | "lamp" | "bunk" // on floor tiles
  /** Only ever a Box's item (a bolt-on room, `box.module`): placed at an attach point, never a Thing. */
  | "module"
  | "part"; // on power-line tiles
export const THING_KINDS: readonly ThingKind[] = ["helm", "core", "lever", "gun", "hatch", "crank", "ammo", "snacks", "patches", "socket", "lamp", "bunk", "part"];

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
}

export type ThingTrait = "quick" | "long" | "smooth";

// ------------------------------------------------------------------ the hull (procedural, grows)

export type HullStyle = "dart" | "barge" | "round" | "hauler" | "winged";
/**
 * Bolt-on rooms found and earned during the run (hull.ts). Each adds floor, wall spots on its
 * outer wall and one part slot, and brings something: gunBay a gun box, hatchBay a hatch box,
 * hold an ammo crate, lounge a bunk, mast a lamp, engine +speed, deck just room.
 */
export type ModuleKind = "deck" | "gunBay" | "hatchBay" | "hold" | "lounge" | "engine" | "mast";

/** Where a module can bolt on (SHIP FRAME tiles). Recomputed whenever the ship changes. */
export interface AttachPoint {
  /** Index in `hull.attach` (changes when the hull does). */
  id: number;
  side: "left" | "right" | "stern";
  /** The module's rectangle if it goes here: top-left tile and size (tiles, including its walls;
   *  it shares the hull's wall column/row, which opens up as the doorway). */
  tx: number; ty: number; w: number; h: number;
  /** Outward direction (rad, screen): right 0, stern PI/2, left PI. */
  rot: number;
  /** The hull wall tiles that become the doorway. */
  door: { tx: number; ty: number }[];
  /** The doorway's middle (SHIP FRAME px): carry a module here (within T.attachReach) to place it. */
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
  /** Its rectangle (tiles, including walls), outward direction (rad), doorway tiles, floor tiles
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
 * W wall, . floor, P pad, | main power line, 1-9 module part slots (line tiles), H helm,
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
  /** Where it came from: the starter kit, a build-break offer, a trader, or a thing picked up. */
  from: "kit" | "offer" | "trader" | "moved";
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
  | "lever" | "core" | "prise" | "box" | "place" | "buy" | "ready";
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
  /** A person on a phone, or a filler bot (a visible crew robot). The headless runner marks its
   *  bots "human" because they stand in for players. */
  control: "human" | "bot";
  botLevel: BotLevel | null;
  /** SHIP FRAME. */
  x: number; y: number;
  facing: number;
  walking: boolean;
  /** Small thing in hand (shells, patch, snack). */
  carrying: ItemKind | null;
  /** A box in hand (Box id), or null. Hands hold one thing: a box or an item. */
  carryBox: number | null;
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
  /** At a station (helm or gun): a quick tap of the button steps off it (show a "step off"
   *  badge on the phone's button; holding still burns / fires). A person tapping a station a
   *  filler bot holds takes it over (the bot steps off). */
  leave: boolean;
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
  /** The reactor needle: 0 = calm, 1 = pinned. Green below T.needleGreen, red from T.needleRed
   *  (engines sputter). */
  needle: number;
  /** Seconds out of the green (socket cells go dark at T.needleDarkAfter). */
  needleHot: number;
  /** How far outside the ship threats can be seen (px, world). */
  sight: number;
  /** Inside a nebula place right now (dim lamps, power x1.4). */
  inNebula: boolean;
  streak: number;
  furnace: number;
  /** @deprecated v1: use `things` (guns' `gun`). Copy of the first gun's state. */
  gun: Gun;
  /** @deprecated v1 */ fuel: number;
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
  /** Power landed this system. Boss system: damage dealt to her (the gauge is her HP, reversed). */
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
}

/** The system's star: a big bright body in the middle (bump into it like a planet). */
export interface Star { x: number; y: number; r: number }

/**
 * The Devourer as a dark front (WORLD FRAME): everything with x * nx + y * ny < edge is eaten.
 * It moves `speed` px/s along (nx, ny). Draw it as a dark wall on that side of the line.
 */
export interface Front { nx: number; ny: number; edge: number; speed: number }

export interface StarSystem {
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

  // ---- THE JOURNEY (Ethan 17 Dec: "like a journey, not stuck in the same place in space")
  /**
   * The route: a long, gently winding stretch "up" the screen (y decreasing). `pts` is its middle
   * line from where you enter (pts[0], at the bottom) to the jump beacon (last point, at the top);
   * `width` is how wide the flyable lane is (px, the ship is kept within width/2 of the middle
   * line); `length` is the middle line's length (px). Places sit to the left and right of it as
   * detours; scenery slides past further out.
   */
  route: { pts: Vec[]; width: number; length: number };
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
  /** Route distance (px) where the next hazard field goes (sim bookkeeping). */
  hazardNext: number;
}

/** What a hazard field is made of. */
export type HazardKind = "rocks" | "debris" | "mines" | "ice";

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

export type EnemyKind = "raider" | "leech" | "larva";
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
  /** Ship shots: the crew member who fired it (-1 none). */
  by?: number;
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
  /** @deprecated v1 */ hungryIn: number;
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
  attack: { kind: MothAttack; stage: "tell" | "active"; t: number; dur: number; dir: number; slip: number } | null;
  nextAttackIn: number;
  eyesOpen: number;
  grab: { progress: number; t: number } | null;
  /** Seconds her dust darkens the ship (work is slow away from lamps). */
  dust: number;
  /** @deprecated v1 rooms; both equal `dust`. */
  dark: { cockpit: number; hold: number };
  /** She's arrived (before that she's off in the dark). */
  here: boolean;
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
}
export interface SectorMap { nodes: MapNode[]; current: number; visited: number[] }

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
  /** 1-based system number in the sector (1..3). */
  index: number;
  /** Seconds since arrival. */
  t: number;
  /** @deprecated v1 */ fumes: boolean;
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
  | { type: "tell"; attack: MothAttack }
  | { type: "mothAttack"; attack: MothAttack; countered: boolean }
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
  | { type: "goal"; place: number; why: StarSystem["goalFor"] }
  /** A module bolted on (the hull grows: rebuild its mesh; hull.key changed). */
  | { type: "moduleOn"; module: number; kind: ModuleKind; side: AttachPoint["side"] }
  /** A module box salvaged (it lands on the delivery pad, to place in the next build break). */
  | { type: "salvage"; kind: ModuleKind }
  /** The ship reached the jump beacon at the end of the route. */
  | { type: "beacon" }
  /** A stray larva shed by the Devourer, coming up from behind (WORLD FRAME). */
  | { type: "stray"; x: number; y: number }
  /** A hazard field laid across the route ahead (WORLD FRAME middle). */
  | { type: "hazardField"; kind: HazardKind; x: number; y: number }
  | { type: "hazardHit"; id: number; kind: HazardKind; x: number; y: number }
  | { type: "hazardDown"; id: number; kind: HazardKind; x: number; y: number; by: number }
  | { type: "mineArmed"; id: number; x: number; y: number }
  | { type: "iceCrack"; id: number; x: number; y: number }
  /** Bumped into a planet, the star or a rock (no damage). x, y WORLD FRAME. */
  | { type: "bump"; x: number; y: number }
  /** Build: a box opened onto a tile, a thing picked up to move, a box bought, all ready. */
  | { type: "placed"; crew: number; thing: number; kind: ThingKind; tx: number; ty: number }
  | { type: "pickedUp"; crew: number; thing: number; kind: ThingKind }
  | { type: "boxTaken"; crew: number; box: number; item: Box["item"]; price: number; free: boolean }
  | { type: "repairBought"; amount: number }
  | { type: "buildDone" };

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
  director: Director;

  events: GameEvent[];
  log: Logbook;

  startHold: number;
  opts: GameOptions;

  /** @deprecated v1 */ stations: Record<StationId, Station>;
  /** @deprecated v1 */ sockets: Record<SocketId, Socket>;
  /** @deprecated v1 */ cells: Cell[];
  /** @deprecated v1 */ rocks: Rock[];
  /** @deprecated v1 */ dock: Dock | null;
  /** @deprecated v1 */ shop: Shop | null;
}

export interface GameOptions {
  legendaries: boolean;
  /** Cozy setting: the Devourer comes 40% slower. */
  cozy: boolean;
}

export interface CrewSpec {
  name: string;
  color: number;
  control: "human" | "bot";
  botLevel?: BotLevel;
}
