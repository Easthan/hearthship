// Everything the game state holds, for the renderer (TV), the phones, the bots and the runner.
//
// Conventions (see layout.ts):
// - Positions are layout pixels in the 1920x1080 TV frame, y DOWN the screen; 50 px = 1 m.
//   Everything outside the ship (enemies, rocks, shots, the moth) is in the same frame: the ship
//   never moves on screen, space moves past it. `ship.drift` is how far the ship has slid sideways
//   (for scrolling the stars) and `ship.cruise` is how fast space streams down past it.
// - Angles are screen angles, atan2(dy, dx): 0 = right, -PI/2 = up (the nose), PI/2 = down.
// - Times are seconds of game time. Fractions are 0..1.
// - The state is plain data (no classes, maps or functions), so it can be cloned, hashed,
//   saved or sent as JSON. The sim mutates it in place each step.
// - Ids are small integers, unique per kind for the whole run (from `state.nextId`).

import type { PartId } from "./parts.ts";

// ------------------------------------------------------------------ small shared types

export interface Vec { x: number; y: number }

/** The seven kinds of power (design §6.1). Colors: hit gold, dodge sky blue, repair orange,
 *  delivery green, tune teal, catch white, clutch all colors (a heart). */
export type PowerKind = "hit" | "dodge" | "repair" | "delivery" | "tune" | "catch" | "clutch";
export const POWER_KINDS: readonly PowerKind[] = ["hit", "dodge", "repair", "delivery", "tune", "catch", "clutch"];

/** Phases of a run, in order: lobby -> launch -> stop -> jump -> shop -> fork -> stop ... -> won/lost.
 *  A port is a `port` phase instead of a `stop`; the boss is a `stop` whose `stop.kind` is "boss". */
export type Phase = "lobby" | "launch" | "stop" | "jump" | "shop" | "fork" | "port" | "won" | "lost";

/** What a map node is. */
export type StopKind = "combat" | "hazard" | "ferry" | "port" | "boss";

/** Stations and work spots. `repairs` stands for all damage sites when counting heat. */
export type StationId = "helm" | "gun" | "crank" | "core" | "lever" | "ammo" | "crates" | "hatch" | "patches" | "snacks"
  | "sockets" | "repairs";
export const STATION_IDS: readonly StationId[] =
  ["helm", "gun", "crank", "core", "lever", "ammo", "crates", "hatch", "patches", "snacks", "sockets", "repairs"];

/** The two stations you take with a tap (your stick then drives them). */
export type StickStation = "helm" | "gun";

/** The four power-cell sockets. A cell in a socket powers that system (see `Ship`). */
export type SocketId = "guns" | "shields" | "engines" | "lamps";
export const SOCKET_IDS: readonly SocketId[] = ["guns", "shields", "engines", "lamps"];

/** Things a crew member can carry (one at a time, 20% slower). */
export type ItemKind = "shells" | "patch" | "snack" | "cell";

/** What the phone's big button shows right now (see `buttonIcon` in crew.ts). The first eight
 *  exist in src/three/icons.ts; the rest are new and need drawing. */
export type ButtonIcon =
  | "hand" | "crate" | "gun" | "wheel" | "crank" | "bolt" | "lever" | "shells"
  | "patch" | "snack" | "cell" | "cart" | "ready" | "fire" | "weld" | "wrench" | "hatch" | "none";

/** Bot skill. Toddler is for the runner (design §16); Easy/Normal/Hard are the lobby choices
 *  (roughly the design's Casual / Good / Expert). */
export type BotLevel = "toddler" | "easy" | "normal" | "hard";

/** Exactly what a phone sends each tick for one crew member. Bots produce the same thing. */
export interface Input {
  /** Stick, -1..1 in screen directions (sx right, sy down). */
  sx: number; sy: number;
  /** The big button is held down. */
  btn: boolean;
  /** Shout is pressed (an edge: true on the tick it was pressed). */
  shout: boolean;
  /** The phone's Ready button between stops (an edge: true on the tick it was tapped). Toggles
   *  this crew member's ready mark in the shop, the same as holding on the Ready item. */
  ready?: boolean;
}
export const NO_INPUT: Input = { sx: 0, sy: 0, btn: false, shout: false };

// ------------------------------------------------------------------ crew

/** A hold job a crew member is working (button held, standing still). */
export type JobKind = "crank" | "core" | "lever" | "crack" | "hatch" | "fire" | "breach" | "short" | "ready";
export interface Job {
  kind: JobKind;
  /** Damage id for fire/breach/short (or the enemy's id when prising). */
  id: number;
  /** Prising a latched leech or larva off the hull from inside: then `kind` is "short" (a
   *  wrench job, so code that maps job kinds needs no new case) and `id` is the enemy's id. */
  prise?: true;
}

export interface CrewStats {
  /** Power made, by kind (base values of beads this crew member made). */
  power: Record<PowerKind, number>;
  beads: number;
  /** Seconds in action phases (stops and the boss), and seconds of those spent busy. */
  activeTime: number;
  busyTime: number;
  /** Current idle stretch and the longest one (action phases only). */
  idleNow: number;
  longestIdle: number;
  kills: number;
  repairs: number;
  served: number;
  /** Floating scrap caught at the hatch. */
  catches: number;
  /** Two-person jobs finished (each partner counts one). */
  clutches: number;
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
  x: number; y: number;
  /** Facing angle (screen angle). */
  facing: number;
  /** Moving this tick. */
  walking: boolean;
  carrying: ItemKind | null;
  /** When carrying a cell: which one. */
  carryCell: number | null;
  /** The stick station this crew member has taken, if any. */
  station: StickStation | null;
  /** The hold job being worked (button held), if any. */
  job: Job | null;
  /** Made progress on something this tick (a hold job, firing, steering against something). */
  working: boolean;
  /** Shout hop: height above the floor (px) and its vertical speed. */
  hop: number; hopV: number;
  /** Seconds since the last Shout (for a babble bubble); large when they haven't shouted. */
  sinceShout: number;
  /** Button bookkeeping for tap/hold. */
  btnPrev: boolean; btnHeld: number; tookThisPress: boolean;
  /** Shop and fork pointer, in shelf space (0..1 each way) or as the stick pull. */
  pointer: Vec;
  stats: CrewStats;
}

// ------------------------------------------------------------------ stations, cells, items

export interface Station {
  id: StationId;
  /** Where it is drawn / where its heat glow goes. */
  x: number; y: number;
  /** How much it matters right now, 0..1. `hot` = heat >= 0.5 (the director counts these). */
  heat: number;
  hot: boolean;
  /** Crew using it: the taker of a stick station, or whoever works its hold job this tick. */
  user: number | null;
  /** Progress of the job in hand, 0..1 (lever pull, hatch opening, crate cracking, Core hold). */
  progress: number;
  /** A short has knocked it out (crank, gun, helm, hatch, core): it does nothing until fixed. */
  shorted: boolean;
}

export interface Socket {
  id: SocketId;
  x: number; y: number;
  /** The cell sitting in it, or null. */
  cell: number | null;
}

export interface Cell {
  id: number;
  socket: SocketId | null;
  /** Crew carrying it, or null. */
  carriedBy: number | null;
  /** Position (socket, floor or carrier). */
  x: number; y: number;
  /** Gone dark because the reactor ran hot too long: powers nothing until the needle is green. */
  dark: boolean;
}

/** Something lying on the floor (dropped). Cells on the floor are in `cells` instead. */
export interface FloorItem { id: number; kind: Exclude<ItemKind, "cell">; x: number; y: number }

// ------------------------------------------------------------------ power

/** A bead of power flying from where it was made to the Core. */
export interface Bead {
  id: number;
  kind: PowerKind;
  /** Base value (design §6.1, after Close Shave doubling). */
  value: number;
  /** Crew index who made it, or -1 for automation / the ship. */
  maker: number;
  fromX: number; fromY: number;
  /** Flight progress 0..1; it joins the Core's bank at 1. */
  t: number;
}

/** Power waiting in the Core for the next surge. */
export interface Banked { kind: PowerKind; value: number; maker: number }

export interface Core {
  bank: Banked[];
  /** Seconds since the last surge left. */
  sinceSurge: number;
  /** It surges by itself when sinceSurge reaches this (15 s, 25 s if someone is minding it, or
   *  with Big Dumb Battery). */
  autoAt: number;
  /** How much base power the Core holds. When the bank's power (sum of `bank[].value`) reaches
   *  this, the Core is full and surges by itself. Draw fullness as bank power / cap. */
  cap: number;
}

/** One part's moment as a surge passes it. */
export interface SurgeStep {
  slot: number;
  part: PartId;
  /** Power and boost right after this part acted (the surge swells by these). */
  power: number;
  boost: number;
  /** False if the part had nothing to do this time (it still lights, dimly). */
  active: boolean;
}

/** A surge travelling up the power line from the Core to the jump drive. */
export interface Surge {
  id: number;
  /** 0 at the Core, 1 at the jump drive; part i fires when t passes its slot's place on the line. */
  t: number;
  /** Seconds the whole trip takes. */
  dur: number;
  kinds: PowerKind[];
  /** Bead counts and base power per kind. */
  counts: Record<PowerKind, number>;
  basePower: number;
  /** Boost from mixing kinds, before parts. */
  baseBoost: number;
  steps: SurgeStep[];
  /** How many steps the surge has passed so far (the TV lights parts 0..reached-1). */
  reached: number;
  power: number;
  boost: number;
  /** power x boost: what lands in the jump gauge (or the Lance). */
  total: number;
  /** In a boss fight: the Lance fires into her when it lands, x2 if her eyes are open then. */
  lance: boolean;
}

export interface JumpDrive {
  /** Power landed this stop. In the boss fight: damage dealt (so the gauge is her HP, reversed). */
  gauge: number;
  /** Power the jump needs (boss: her max HP). */
  target: number;
  /** gauge >= target: the lever glows. */
  full: boolean;
}

// ------------------------------------------------------------------ the ship

export interface Gun {
  /** Barrel angle (screen angle). */
  yaw: number;
  /** Shots left in the loaded shell box; 0 = dry, needs a shell box from the ammo crate. */
  ammo: number;
  maxAmmo: number;
  /** Seconds until it can fire again. */
  cooldown: number;
  /** Fired this tick (muzzle flash). */
  fired: boolean;
  /** The gunner's wanted barrel angle and trigger this tick (set from the gunner's input). */
  want: number;
  trigger: boolean;
}

export interface Ship {
  hull: number;
  maxHull: number;
  fuel: number;
  scrap: number;
  /** Sideways speed (px/s, + = right) and total sideways slide (px). */
  vx: number;
  drift: number;
  /** How fast space streams down past the ship (px/s). */
  cruise: number;
  /** This tick's helm stick (-1..1 sideways; 0 when no one is at the helm). */
  steer: number;
  /** The helm is holding the button (engines burning hard). */
  burning: boolean;
  /** Salvage crates in the pile, ready to crack open (each makes Delivery power). */
  crates: number;
  /** Heavy crates in the pile (bigger crews; brought by pods): a two-person job. Two crew must
   *  hold at the crates together to crack one; both make Delivery and Clutch power. They're
   *  cracked after the ordinary crates. Draw them as bigger, banded crates beside the pile. */
  heavyCrates: number;
  gun: Gun;
  /** The reactor needle: 0 = calm, 1 = pinned. Green below `T.needleGreen`. */
  needle: number;
  /** Seconds the needle has been out of the green (a cell goes dark at 40 s). */
  needleHot: number;
  /** Shield charge 0..1; with a cell in Shields, a full charge blocks one hit. */
  shield: number;
  /** How far from the ship center threats can be seen (px). Wider with a cell in Lamps. */
  sight: number;
  /** Surges in a row without hull damage (Hot Streak). */
  streak: number;
  /** Power carried over by Overcharge Furnace into the next stop's first surge. */
  furnace: number;
}

// ------------------------------------------------------------------ outside the ship

export type EnemyKind = "raider" | "leech" | "larva";
export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number; y: number;
  vx: number; vy: number;
  facing: number;
  hp: number; maxHp: number;
  /** approach: flying in from the ring; orbit: circling and shooting (raiders); latched: stuck
   *  on the hull and gnawing (leeches, larvae). */
  mode: "approach" | "orbit" | "latched";
  /** Where on the hull it latches / is latched. */
  latchX: number; latchY: number;
  /** Raiders: seconds to the next shot; `aiming` is the tell before it (the barrel glows). */
  fireIn: number;
  aiming: boolean;
  /** Latched: seconds to the next gnaw (makes a breach). */
  gnawIn: number;
  /** Inside the lamps' reach (bots and aim assist only know about seen things). */
  seen: boolean;
  /** Seconds since it was last hit (for a flash). */
  hurt: number;
  /** Where crew stand inside the ship to prise it off once it's latched (most of the hull is
   *  outside the nose gun's arc), and how far that's got, 0..1 (draw it wobbling loose). */
  insideX: number; insideY: number;
  prise: number;
}

export interface Shot {
  id: number;
  /** "ship" shots hurt enemies; "enemy" shots hurt the ship. */
  from: "ship" | "enemy";
  x: number; y: number;
  vx: number; vy: number;
  /** Seconds left before it fizzles. */
  life: number;
  damage: number;
  /** Closest it has come to the hull so far (px), for near-miss Dodge power. */
  closest: number;
}

export interface Rock {
  id: number;
  x: number; y: number;
  vx: number; vy: number;
  r: number;
  hp: number;
  spin: number;
  seen: boolean;
  closest: number;
}

/**
 * Floating scrap drifting past the hatch side of the ship (design §3.5 Hatch, §6.1 Catch). It
 * streams down the screen like rocks (and slides with the helm). While a piece is within
 * `T.catchReach` of the hatch's outside point, holding the hatch button pulls it in: Catch power
 * (a white shard), sometimes a scrap; a "salvage" piece also lands a crate on the pile.
 * Pieces nobody catches drift away harmlessly.
 */
export interface Flotsam {
  id: number;
  /** scrap: a twist of metal; salvage: a small crate with a tag (adds a crate when caught). */
  kind: "scrap" | "salvage";
  x: number; y: number;
  vx: number; vy: number;
  /** Tumble angle (radians) for drawing. */
  spin: number;
  /** Within reach of the hatch right now (the hatch glows a little; catchable). */
  inReach: boolean;
  seen: boolean;
}

/** Something docked or docking at the hatch. */
export interface Dock {
  kind: "pod" | "shuttle";
  /** 0..1 how far it has come in; 1 = docked and waiting for someone to open the hatch. */
  arrive: number;
  /** Shuttles: passengers aboard waiting to board us. */
  passengers: number;
  /** Shuttles that come back for drop-offs. */
  pickup: boolean;
  /** Seconds it waits before giving up and leaving. */
  waitLeft: number;
}

export type DamageKind = "fire" | "breach" | "short";
export interface Damage {
  id: number;
  kind: DamageKind;
  x: number; y: number;
  room: "cockpit" | "hold";
  /** Repair progress 0..1. */
  progress: number;
  /** Breaches: a patch plate has been put on it (now hold to weld). */
  plated: boolean;
  /** Shorts: the station it knocked out. */
  station: StationId | null;
  /** Fires: seconds until it spreads. */
  spreadIn: number;
  age: number;
  /** Hands it takes: 1, or 2 for a big breach (bigger crews): after the patch plate goes on,
   *  two crew must hold the weld at the same time; both make Clutch power. Draw it bigger, with
   *  two weld marks. */
  hands: 1 | 2;
  /** Crew holding the button on it this tick (so a two-hand job can show "one more!"). */
  holders: number;
}

export interface Passenger {
  id: number;
  /** Species index (for Pen Pal Antenna and the look) and a generated name. */
  species: number;
  name: string;
  x: number; y: number;
  seat: number;
  /** boarding: walking in from the hatch; seated: in a seat; leaving: walking out. */
  mode: "boarding" | "seated" | "leaving" | "gone";
  /** What they want right now (an icon over their head). */
  want: "snack" | "dropoff" | null;
  /** 0..1 patience left for the current want; at 0 they turn grumpy. */
  patience: number;
  happy: boolean;
  /** Seconds of riding left before they want to be dropped off. */
  rideLeft: number;
  /** Seconds until they get peckish again and want another snack (-1: they won't). */
  hungryIn: number;
}

// ------------------------------------------------------------------ the boss

export type MothAttack = "gust" | "lunge" | "dust" | "larvae" | "grab";
export interface Moth {
  x: number; y: number;
  facing: number;
  /** Angle of her circling around the ship. */
  orbit: number;
  hp: number; maxHp: number;
  phase: 1 | 2 | 3;
  /** The attack in progress: `tell` (wings fold, shimmer...), then `active`. */
  attack: { kind: MothAttack; stage: "tell" | "active"; t: number; dur: number; dir: number; slip: number } | null;
  nextAttackIn: number;
  /** Seconds her eyes stay open: the x2 window for the Lance. */
  eyesOpen: number;
  /** Grab in progress: progress 0..1 of cutting free (helm burning + someone at the hatch). */
  grab: { progress: number; t: number } | null;
  /** Seconds each room stays dark from her dust. */
  dark: { cockpit: number; hold: number };
}

// ------------------------------------------------------------------ map, shop, fork

export interface MapNode {
  id: number;
  /** Column (0 = first stop, last = boss) and lane (row) for drawing the strip. */
  col: number; lane: number;
  kind: StopKind;
  /** Jump target for stops; boss HP for the boss; 0 for ports. */
  target: number;
  /** Devourer time at this stop (s). 0 for ports. */
  time: number;
  /** Nodes in the next column this connects to. */
  next: number[];
}
export interface SectorMap { nodes: MapNode[]; current: number; visited: number[] }

export type ShopItem =
  | { kind: "part"; part: PartId; price: number; sold: boolean; x: number; y: number }
  | { kind: "repair"; price: number; amount: number; sold: boolean; x: number; y: number }
  | { kind: "fuel"; price: number; sold: boolean; x: number; y: number }
  | { kind: "reroll"; price: number; sold: boolean; x: number; y: number }
  | { kind: "ready"; price: 0; sold: boolean; x: number; y: number };

export interface Shop {
  /** shelf: the hyperspace shelf (3 parts). port: 6 parts plus repair and fuel, untimed. */
  kind: "shelf" | "port";
  items: ShopItem[];
  /** Per crew: the item the pointer rests on (-1 none) and how long they've held on it (s).
   *  Pointers themselves are crew[i].pointer. */
  over: number[];
  hold: number[];
  ready: boolean[];
  /** Shelf only: seconds left once half the crew is ready (null before that). */
  countdown: number | null;
  rerolls: number;
  /** Seconds since the shop opened. */
  t: number;
}

export interface Fork {
  /** The lanes ahead: which node each leads to and its angle from straight ahead (radians,
   *  negative = left). */
  lanes: { node: number; angle: number }[];
  /** Where the ship's nose points (same measure) and how fast it's turning. */
  nose: number;
  noseVel: number;
  timeLeft: number;
}

// ------------------------------------------------------------------ the stop in progress

export interface Stop {
  node: number;
  kind: StopKind;
  /** 1-based stop number in the sector (ports and the boss don't count). */
  index: number;
  /** Seconds since arrival; the first 2 s are the arrival (planet rising, nothing attacks). */
  t: number;
  /** On fumes: Devourer time was halved. */
  fumes: boolean;
}

export interface Devourer { timeLeft: number; total: number }

export interface Director {
  /** Seconds until the next event. */
  nextIn: number;
  /** How many hot stations it aims for (about crew + 1). */
  hotTarget: number;
  hotNow: number;
  /** Ferry: passengers still to come this stop. */
  passengersLeft: number;
  /** Hazard: seconds until the next rock. */
  rockIn: number;
  /** Seconds until the next piece of floating scrap drifts past the hatch. */
  flotsamIn: number;
  /** Seconds to the next spare-hands chore check (a short at an unused station) for big crews. */
  choreIn?: number;
}

// ------------------------------------------------------------------ events (one tick's worth)

/** Things that happened this tick, for effects and sound. Cleared at the start of every step. */
export type GameEvent =
  | { type: "bead"; kind: PowerKind; value: number; maker: number; x: number; y: number }
  | { type: "surge"; id: number; total: number; kinds: number; power: number; boost: number; auto: boolean }
  | { type: "partFired"; surge: number; slot: number; part: PartId }
  | { type: "surgeLanded"; id: number; total: number; lance: boolean; eyes: boolean }
  | { type: "gaugeFull" }
  | { type: "shot"; x: number; y: number; angle: number }
  | { type: "enemyShot"; x: number; y: number; angle: number }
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
  /** Floating scrap pulled in at the hatch (it flies from (x, y) into the hatch). */
  | { type: "caught"; id: number; kind: Flotsam["kind"]; by: number; x: number; y: number; scrap: number }
  /** A two-person job finished together (both get a Clutch heart). */
  | { type: "clutch"; job: "breach" | "crate" | "grab"; by: number[]; x: number; y: number }
  | { type: "shout"; crew: number }
  | { type: "tell"; attack: MothAttack }
  | { type: "mothAttack"; attack: MothAttack; countered: boolean }
  | { type: "mothPhase"; phase: 2 | 3 }
  | { type: "eyesOpen" }
  | { type: "lance"; damage: number; eyes: boolean }
  | { type: "grabFree"; by: number[] }
  | { type: "bite"; damage: number }
  | { type: "jump"; overcharge: number; scrap: number }
  | { type: "arrive"; kind: StopKind }
  | { type: "buy"; crew: number; item: ShopItem["kind"]; part?: PartId; price: number }
  | { type: "sold"; part: PartId; refund: number }
  | { type: "ready"; crew: number }
  | { type: "lane"; node: number }
  | { type: "won" | "lost"; reason: string };

// ------------------------------------------------------------------ the logbook

/** What took the hull. */
export type DamageSource = "shot" | "rock" | "gnaw" | "moth" | "fire" | "breach" | "bite";

export interface Logbook {
  /** Stops cleared (jumped away from), ports included, boss not. */
  stopsCleared: number;
  biggestSurge: number;
  surges: number;
  /** Surges with 3 or more kinds of power. */
  surges3: number;
  hitsTaken: number;
  damageTaken: number;
  /** Hull lost by cause. */
  damageBy: Record<DamageSource, number>;
  bites: number;
  biteDamage: number;
  kills: number;
  firesOut: number;
  breachesWelded: number;
  shortsFixed: number;
  passengersServed: number;
  /** Floating scrap caught, and two-person jobs finished. */
  catches: number;
  clutches: number;
  /** Leeches and larvae prised off the hull from inside. */
  prised: number;
  scrapEarned: number;
  /** Per jump from a normal stop: gauge / target - 1. */
  overcharges: number[];
  /** Parts bought, in order. */
  bought: PartId[];
  /** Parts offered (each time one shows on a shelf). */
  offered: PartId[];
  /** Hot-station counts sampled each second of action time (for the "<= 3 hot with 2" check). */
  hotSamples: number[];
  /** Where the run ended, and why. */
  endedAt: StopKind | null;
  endReason: string;
  /** Total game time (s) and action time (s, stops + boss). */
  time: number;
  actionTime: number;
}

// ------------------------------------------------------------------ the whole state

export interface GameState {
  /** Bumped when the shape of this state changes, so saved states can be checked. */
  version: 1;
  seed: number;
  /** The generator (see rng.ts). */
  rng: number;
  /** Ticks stepped so far, and game time (s). */
  tick: number;
  time: number;
  phase: Phase;
  /** Seconds since this phase began. */
  phaseTime: number;
  nextId: number;

  crew: Crew[];
  stations: Record<StationId, Station>;
  sockets: Record<SocketId, Socket>;
  cells: Cell[];
  items: FloorItem[];
  /** Parts on the power line, from the Core up (index = slot). null = empty slot. */
  parts: (PartId | null)[];

  ship: Ship;
  core: Core;
  beads: Bead[];
  surge: Surge | null;
  jump: JumpDrive;
  devourer: Devourer;

  stop: Stop | null;
  enemies: Enemy[];
  shots: Shot[];
  rocks: Rock[];
  dock: Dock | null;
  /** Floating scrap outside, drifting past the hatch. */
  flotsam: Flotsam[];
  damage: Damage[];
  passengers: Passenger[];
  moth: Moth | null;

  map: SectorMap;
  shop: Shop | null;
  fork: Fork | null;
  director: Director;

  /** This tick's events. */
  events: GameEvent[];
  log: Logbook;

  /** Lobby: seconds anyone has held the button to start. */
  startHold: number;
  /** Options fixed at the start. */
  opts: GameOptions;
}

export interface GameOptions {
  /** Shops may offer legendary parts (the design keeps them for sector 2+). */
  legendaries: boolean;
  /** Cozy setting: +40% Devourer time. */
  cozy: boolean;
}

export interface CrewSpec {
  name: string;
  color: number;
  control: "human" | "bot";
  botLevel?: BotLevel;
}
