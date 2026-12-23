// Every number the rules use, in one place, so the headless runner's report can be read against
// it and tuning is a one-file job. Rules v2 (redesign after the first family playtest, 17 Dec):
// a free-flying ship in a star system, places to visit, a bare ship you fill in build breaks,
// gentle trouble. Values are first guesses tuned with `npm run sim`.

import type { Rarity } from "./parts.ts";
import type { PlaceKind, PowerKind, StopKind, SystemKind, ThingKind } from "./types.ts";

export const T = {
  dt: 1 / 60,

  // ---- crew and controls (design §3.5, §4)
  walkSpeed: 170, // px/s at full stick (3.4 m/s)
  carrySlow: 0.85, // carrying slows you a little
  crewSpacing: 50,
  /** A gun or hatch on a wall facing up the screen: its user stands this far back from the
   *  inside tile's middle (px), or this far when the tile behind is blocked (critic v4 §5). */
  standBackUp: 22,
  standBackUpBlocked: 8,
  passSpacing: 32,
  squeezeSpacing: 24,
  /** Two walking head-on into each other for this long (s) squeeze past one another. */
  jamAfter: 0.6,
  deadZone: 0.15,
  /** A press shorter than this on a taken stick station lets go of it. */
  tapMax: 0.22,
  /** Fires: the stick must be swept at least this hard for the hold to count. */
  sweepMin: 0.35,
  /** How near (px from a thing's tile edge to your center) you must stand to use it: the
   *  orthogonal and diagonal neighbor tiles both count. */
  useReach: 42,
  /** Serving a snack / working a fire or breach: px from your center to theirs. */
  serveReach: 60,
  repairReach: 52,

  // ---- power (design §6.1, §6.2)
  value: { hit: 2, dodge: 6, repair: 10, delivery: 8, tune: 6, catch: 8, clutch: 15 } as Record<PowerKind, number>,
  killBonus: 8,
  happyDropoff: 20,
  beadFlight: 0.8,
  autoSurge: 15,
  bankMax: 25,
  bigBatteryAuto: 25,
  coreHold: 0.5,
  surgeDur: 1.4,
  kindBoost: [1, 1, 1.5, 2, 2.6, 3.2, 3.8, 4.5],
  coreCap: 90,
  kindShare: 0.09,
  /** A surge this share of the jump target (or more) is a "big surge" moment. */
  bigSurge: 0.2,

  // ---- the ship flying in a star system (redesign §2)
  /** Top speed at full stick (px/s, world) and with the button held (burn). */
  shipSpeed: 270,
  burnMult: 1.6,
  /** How fast the ship gets up to the wanted velocity (px/s²): it has weight. */
  shipAccel: 230,
  burnAccel: 380,
  /** With nobody steering it coasts and slowly stops (share of speed lost per second). */
  coastDrag: 0.35,
  /** A power socket next to the helm: engines x this. */
  engineBoost: 1.25,
  /** Each engine module: top and cruise speed x (1 + this). */
  engineModule: 0.1,
  /** The reactor needle in the red: engines sputter to x this. */
  sputter: 0.6,
  /** Bumping into a planet, the star or an ore rock: no damage, the ship bounces with this much of its speed. */
  bounce: 0.35,
  /** Ship's world size for bumping into things (px radius around its center). */
  shipRadius: 300,
  /** Solid bodies (critic v4 §1): pressed against one, the ship slides along its edge at least
   *  this fast (px/s, getting there at `slideAccel`), pushed off it at `slideOff` px/s², and the
   *  lane's wall gives this much (px) so a body across the lane's edge can't wedge it. A solid
   *  body's edge stays this far (px) outside the hull. */
  slideSpeed: 130,
  slideAccel: 600,
  slideOff: 60,
  /** Pressed on a body this long (s), the ship backs straight off it. In a pocket between two bodies the ship is turned out round one of them: how fast, how long
   *  (s) it keeps to that after touching it, and for how long at most. */
  notchAfter: 1.5,
  pocketSpeed: 200,
  pocketHold: 2,
  pocketMax: 14,
  laneGive: 500,
  bodyClear: 12,
  /** Bot pilots: stalled this long (s) they give up on the goal for botSkipGoal s and fly on round for botDetour s. */
  botStall: 3,
  botDetour: 3,
  botSkipGoal: 10,
  /** Route progress is measured within this far (px along the route) of where it last was. */
  progressWindow: 700,
  /** Scenery (parallax) keeps this far (px, apparent) plus its size outside the ship's reach at the lane's edge. */
  sceneryClear: 700,

  // ---- the Hearth (the Core's fire) flies the ship ("Making sense of it", 20 Dec)
  /** Each bead landing in the Core warms it by this share of what's missing per point of power (per
   *  crew factor, so a pair and a crew of eight keep it equally warm)... */
  heatGain: 0.042,
  /** ...and it cools to a third of its heat in this many seconds with nobody feeding it. */
  heatCool: 15,
  /** The ship's speed at a stone cold Hearth (x), rising to full speed at `heatFull`. */
  heatCold: 0.68,
  heatFull: 0.8,
  /** Each stretch starts at least this warm; under `heatLow` the crew are told (event "hearthLow"). */
  heatStart: 0.7,
  heatLow: 0.25,

  // ---- missions (missions.ts; "jobs" to the players)
  /** How many each kind asks for, by crew size 1..8. */
  missionNeed: {
    rescue: [2, 3, 4, 5, 5, 6, 6, 7], hunt: [1, 2, 3, 4, 5, 6, 6, 7], mine: [1, 1, 2, 2, 2, 2, 3, 3],
    salvage: [10, 18, 28, 46, 60, 80, 92, 105], catch: [18, 28, 44, 70, 95, 125, 145, 165], outrun: [90, 90, 90, 90, 90, 90, 90, 90],
  } as Record<"rescue" | "hunt" | "salvage" | "mine" | "outrun" | "catch", number[]>,
  /** Outrun: the seconds to jump in, by stretch. */
  outrunTime: { 2: 95, 3: 95, 4: 100, 5: 95, 6: 105, 7: 110 } as Record<number, number>,
  /** Mining: the rocks sit this far (px) to the side of the route (nearer than places usually do). */
  mineOffset: [550, 950] as [number, number],
  /** ...and break open with this much of their usual hits (x). */
  mineSoft: 0.5,
  /** A place the mission needs is worth this much more as the goal. */
  missionGoal: 4,
  /** Full, with the mission still open and time in hand, the crew stay for it up to this long (s). */
  missionLinger: 32,
  /** A hunt: the first raider comes for you this long after arriving, then one every this often (per chaser). */
  huntFirst: 8,
  huntEvery: 14,
  /** What "repair" mends (hull) and "scrap" pays. */
  rewardRepair: 14,
  rewardScrap: 9,

  // ---- the star system: a stretch of the journey (route.ts)
  /** World width (px; the route runs up the middle, scenery out to the sides). */
  sysW: 11000,
  /** @deprecated (the old arena's height; a system is now its route's length plus both ends). */
  sysH: 6000,
  /** The route's length (px) by system number; the boss system's is shorter. */
  routeLen: { 1: 7800, 2: 9000, 3: 9700, 4: 10200, 5: 10000, 6: 10800, 7: 11400 } as Record<number, number>,
  bossRoute: 4200,
  /** Room (px) before the entry and past the beacon. */
  routeEnds: 1400,
  /** The route's bends: a point every `routeStep` px, wandering by up to `routeWind` each, at most `routeSway` from the middle. */
  routeStep: 900,
  routeWind: 280,
  routeSway: 900,
  /** The flyable lane's width (px): the ship stays within half of it from the route's middle line. */
  routeWidth: 3600,
  /** How far (px) the ship may back up behind the entry, or fly on past the beacon. */
  routeBehind: 500,
  routePast: 300,
  /** The ship cruises along the route on its own (px/s; nobody at the helm: it keeps going), and
   *  picks up or drops to that speed this quickly (px/s²). */
  cruiseSpeed: 95,
  cruiseAccel: 110,
  /** The jump beacon at the route's end: pull the lever within this (px) of it. */
  beaconR: 650,
  /** Waiting at the beacon for the gauge: a holding circle this far (px) out, this fast (px/s). */
  holdR: 300,
  holdSpeed: 110,
  /** Places sit between these shares of the route, this far (px) to the side of it. */
  placeSpan: [0.26, 0.9] as [number, number],
  sideOffset: [700, 1400] as [number, number],
  /** The whale swims up the route this far to one side; planets sit this far out; scenery every ~this far. */
  whaleLane: [350, 700] as [number, number],
  planetLane: [1100, 1550] as [number, number],
  sceneryEvery: 650,
  /** The comet's loop across the route (px radii). */
  cometLoop: [1300, 500] as [number, number],
  /** Where the ship arrives (x, from the side the Devourer comes from). */
  startX: 1300,
  /** Minimum gap between places (px between their edges): spread out, so each one is a trip. */
  placeGap: 1100,
  /** The easy first place (a scrap cloud) sits this far ahead of where the ship arrives (px). */
  firstPlace: [1500, 2100] as [number, number],
  /** Moving places and bodies keep this far (px) from the ship's hull; the ship is nudged off
   *  pods and traders (and bounces off planets, the star and rocks) by its real hull shape. */
  hullClear: 30,

  // ---- the Devourer: a dark front sweeping across the system (redesign §2)
  /** Seconds before the front would reach the ship's arrival point if it sat still, by system number (1-based). */
  frontLead: { 1: 40, 2: 35, 3: 34, 4: 34, 5: 40, 6: 33, 7: 32 } as Record<number, number>,
  /** Front speed (px/s) by system number. */
  frontSpeed: { 1: 48, 2: 52, 3: 53, 4: 53, 5: 50, 6: 54, 7: 55 } as Record<number, number>,

  // ---- eight stretches (map.ts, Ethan 18 Dec): the run's rise and its breathers
  /** Hazards' and raiders' hits take this x their hull, by stretch (a quiet one: dangerQuiet). */
  danger: { 1: 0.7, 2: 0.7, 3: 0.78, 4: 0.95, 5: 1.1, 6: 1.35, 7: 1.55, 8: 1.7 } as Record<number, number>,
  dangerQuiet: 0.6,
  /** ...and x this by crew size (a bigger crew flies a hotter lane; a pair has fewer to hit). */
  dangerCrew: { 1: 1.9, 2: 2.6, 3: 2.25, 4: 1.95, 5: 1.6, 6: 1.5, 7: 1.4, 8: 1.32 } as Record<number, number>,
  /** A quiet stretch: hazard fields this much further apart. */
  quietGap: 1.5,
  /** Extra scrap for a full jump out of a lane, by what it holds (trouble pays). */
  lanePay: { pirate: 2, nebula: 1, calm: 0 } as Partial<Record<SystemKind, number>>,
  /** Hull mended free at the start of every build break, and a repair box's worth there (not the port's). */
  breakMend: 4,
  /** ...or this share of what's missing, if that's more (a battered crew gets back on its feet). */
  breakMendShare: 0.5,
  /** Hits land this much softer once the hull is under `mercyAt` of full. */
  mercy: 0.48,
  mercyAt: 0.47,
  breakRepair: 10,
  /** Max hull (and hull) each bolted-on room or engine adds. */
  moduleHull: 2,
  /** The boss system: the front is the fight's clock. */
  bossFrontLead: 40,
  bossFrontSpeed: 38,
  /** "It's getting close" moment: seconds of distance. */
  frontNear: 30,
  /** The bite's wind-up: the warning starts this many seconds before the front reaches the ship
   *  (event "frontWarn"), and the bite can't land until it has run out (at least 2 s). */
  frontWarn: 2.5,
  /** ...and is called off once the ship gets this many seconds clear again. */
  frontWarnClear: 4,
  /** A bite when it reaches you: base + up to `biteShort` more for how far short the gauge was. */
  biteBase: 4,
  biteShort: 8,

  // ---- reactor and crank
  needleDrift: 0.012, // per second, always
  /** ...plus this per second at full thrust (flying hard heats the reactor). */
  needleThrust: 0.022,
  needleCrank: 0.28, // per second of cranking
  needleGreen: 0.35,
  needleRed: 0.85,
  needleDarkAfter: 30, // seconds out of the green before sockets' cells go dark
  tuneEvery: 1.4, // seconds of useful cranking per Tune bead

  // ---- guns (aimed from inside at world targets)
  fireInterval: 0.32,
  socketFireRate: 1.5,
  shotSpeed: 950,
  shotLife: 1.25,
  ammoPerBox: 30,
  gunTurn: 6, // rad/s
  /** A gun swings this far (rad) either side of straight out... */
  gunSwing: 2.18,
  /** ...but not so far that its shots cross more than this much (px) of the ship's own hull (they
   *  may clip a corner), though always at least `gunSwingMin`. */
  gunSkim: 220,
  gunSwingMin: 1.87,
  /** @deprecated the swing past a quarter turn (threats.ts gunArc gives the real arc). */
  gunArcSlack: 2.18 - Math.PI / 2,
  aimAssist: 0.25, // rad
  shotRadius: 6,

  // ---- the hatch: catch, board, dock, drop off (redesign §2)
  catchReach: 140,
  /** A socket next to the hatch: reach x this. */
  hatchSocketReach: 1.5,
  /** Pieces this many reaches away drift toward a held-open hatch. */
  catchPull: 1.9,
  catchPullSpeed: 90,
  catchHold: 0.3,
  /** Pieces can't be caught going past faster than this (px/s, relative). */
  catchSpeed: 300,
  /** Loose junk drifting about the system: one piece appears ahead of the ship every this many
   *  seconds per hatch (so there's catching to do while flying between places). */
  junkEvery: 5,
  /** Loose pieces' size (px radius): they never overlap the hull. Raiders' too. */
  pieceR: 28,
  /** A piece the hull bumps rolls along it at this speed (px/s, toward an open hatch). */
  hullRoll: 160,
  raiderR: 45,
  junkLife: 25,
  catchScrap: { scrap: 0.04, salvage: 0.04, ore: 0.06, spark: 0.04, loot: 0.2 } as Record<string, number>,
  /** ...and at most this much from catches in a stretch (a big crew catches hundreds of pieces). */
  catchScrapMax: 2,
  hatchHold: 1.0,
  boardReach: 190,
  dockReach: 230,
  /** Drop-off: the hatch's outside point within the planet's radius plus this. */
  dropReach: 280,
  /** Two-person moment: the helm holds the ship this steady (px/s) while the hatch works. */
  steadySpeed: 90,
  /** Catching this many pieces from one place is a "big haul". */
  bigHaul: 6,

  // ---- places (redesign §2): sizes, counts, rules
  cloudPieces: [9, 12] as [number, number],
  /** A scrap cloud is done once this share of its pieces is caught. */
  cloudDone: 0.75,
  /** Hazard fields across the route (systems 1-2): route distance between fields by system, the
   *  first one's distance, laid this far ahead of the ship, none in the last stretch. */
  hazardGap: { 1: [850, 1200], 2: [720, 1020] } as Record<1 | 2, [number, number]>,
  /** A hazard passing this close to the hull (px) without touching is a dodge (half Dodge power). */
  hazardDodge: 110,
  hazardFirst: 1500,
  hazardAhead: 2200,
  hazardEnd: 900,
  hazardBehind: 1600,
  /** Bigger crews meet hazard fields more often (more guns to shoot them): the gap / this. */
  hazardCrew: (crew: number) => 1 + 0.18 * Math.max(0, crew - 2),
  /** Hull lost to a hazard hit (mines +1), so losses are spread, not all in the Moth's system (critic v4 §2). */
  hazardHit: 1.15,
  /** Hazards alone never take the hull below this share of max (0: they can end a run). */
  hazardFloor: 0,
  /** Share of a field's pieces laid: a + b x crew (capped at 1). */
  hazardKeep: [0.25, 0.17] as [number, number],
  /** Debris lines leave a gap this wide; mines wake this close and drift this fast; ice cracks this close. */
  debrisGap: 820,
  mineWake: 380,
  mineSpeed: 70,
  iceCrack: 520,
  /** Pods drift across the route at this speed, swinging out this far either side; traders sail on up it at this speed. */
  podDrift: 38,
  podSwing: 1500,
  traderSpeed: 62,
  cloudR: 380,
  rockR: 150,
  rockHp: (sys: number) => 12 + 3 * Math.min(4, sys),
  rockChunkEvery: 3,
  chunkSpeed: 70,
  podR: 38,
  podPatience: 45,
  tip: 1,
  traderR: 120,
  traderRepair: 12,
  traderWares: 3,
  cometSpeed: 125,
  cometEmit: 0.45,
  cometPieces: 26,
  cometPieceLife: 8,
  cometActiveRange: 1700,
  whaleSpeed: 78,
  /** The whale's size (radius px; its body is drawn ~1.35x this long: bigger than the ship). */
  whaleR: 420,
  /** @deprecated (whales swim up the route now). */
  whaleLoop: [1500, 950] as [number, number],
  /** Pacing the whale: center to center (px; its body and the hull never overlap), and how close in speed. */
  whalePace: [1080, 1750] as [number, number],
  whalePaceSpeed: 170,
  whaleSong: 18,
  whaleTuneEvery: 2.2,
  nebulaR: 1000,
  nebulaSoak: 22,
  nebulaPower: 1.4,
  nebulaNeedle: 1.8,
  planetR: [240, 380] as [number, number],
  starR: 420,
  /** Scrap for finishing a place, by kind. */
  /** Finishing a place: a burst of power of its kind (cloud/comet catch, rock/pirates hit, pod/trader delivery, whale/nebula tune). */
  placePower: 25,
  placeScrap: { cloud: 1, rock: 1, pod: 0, trader: 0, comet: 1, whale: 2, pirates: 2, nebula: 1, planet: 0 } as Record<PlaceKind, number>,

  // ---- pirates (never in the first system)
  raiderHp: 5,
  raiderSpeed: 205,
  raiderAggro: 1050,
  /** Pirates come out to meet the ship once it's this close to their patch (px). */
  raiderSally: 2600,
  raiderLeash: 3600,
  raiderOrbit: 470,
  raiderFire: 5.5,
  raiderAim: 1.5,
  raiderShotSpeed: 320,
  raiderShotDamage: 2,
  nearMiss: 46,
  closeShave: 16,

  // ---- hold jobs (seconds of holding)
  leverHold: 0.9,
  fireHold: 1.6,
  weldHold: 2.4,
  /** Welding with a patch plate in hand is this many times faster (and makes double Repair power). */
  plateSpeed: 3,
  shortHold: 1.2,
  priseHold: 2.0,
  priseReach: 46,
  darkWorkMult: 0.55, // working in the dark (the Moth's dust, a nebula) with no lamp near
  lampReach: 150,

  // ---- trouble: gentle (redesign §3)
  /** Chance a hull hit that gets through makes one small thing to fix. */
  hitProblem: 0.45,
  /** Fixing something (or a patched hole) mends this share of the whole hull: a crew that keeps up with
   *  its repairs can climb back out of trouble. (Little chores don't count.) */
  fixMend: 0.03,
  /** What a lost ship leaves the next: scrap at least; a helper arm from this stretch, and both from that one. */
  giftAt: [4, 7],
  giftScrap: 6,
  fireBurn: 0.05, // hull per second per fire
  breachLeak: 0.06,
  fireSpread: 25,
  fireSpreadChance: 0.2,
  /** Problems inside never go past this many (about one per player). */
  maxProblems: (crew: number) => Math.max(1, crew),
  /** Small jobs for idle hands: after someone has been idle this long, and at most this often. */
  /** Places hold more for bigger crews (cloud and comet pieces, rock HP): x this. */
  placeScale: (crew: number) => 1 + 0.22 * Math.max(0, Math.min(8, crew) - 2),
  /** Idle hands: after this many seconds with nothing to do, a chore may turn up beside you (chance per second). */
  choreIdle: 2.5,
  choreChance: 0.8,
  /** Repair power for fixing a chore (small: places are where power comes from). */
  choreRepair: 2,

  // ---- sight
  sight: 1100,
  lampSight: 250,
  nebulaSight: 0.45,

  // ---- run and systems (§6.5, §6.6, §7)
  startHull: 26,
  startScrap: 0,
  /** Jump targets by system number (before the crew factor). */
  targets: { 1: 400, 2: 560, 3: 720, 4: 860, 5: 880, 6: 1050, 7: 1150 } as Record<number, number>,
  targetScale: 1.9,
  bossHp: 1950,
  /** The Moth arrives this long after you reach the last system. */
  bossArrive: 12,
  /** Her HP: the node's target x (1 + (crew factor - 1) x this): gentle growth with the crew. */
  bossCrewScale: 0.7,
  /** In her system the dark bites (no jump) and bites again every this many seconds you stay in it. */
  bossBiteEvery: 6,
  clearScrap: { 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 3, 7: 3 } as Record<number, number>,
  /** +1 scrap per this many seconds of front distance left when you jump. */
  timeScrapEvery: 20,
  bossScrap: 5,
  jumpTime: 2.5,
  launchTime: 3,
  arrival: 2,
  forkTime: 10,
  forkPull: 2,
  forkSpring: 2.5,
  forkDamp: 2.4,
  /** @deprecated v1 shelf countdown (no shelf in v2). */
  shelfCountdown: 10,
  readyHold: 0.5,
  buyHold: 1.5,
  repairPrice: 1,
  rerollBase: 2,
  pointerSpeed: 0.75,
  /** Build breaks with no people (bots only) end once the bots are ready, or after this long. */
  buildBotMax: 40,
  /** A build break lasts at least this long (the starter kit's longer), even if everyone's Ready. */
  buildMin: 8,
  buildMinKit: 14,

  // ---- WAVES of little moths (waves.ts; Ethan, 22 Dec: like a tower defence, all round the ship)
  /** Waves in each stretch, and how many hits the first one takes to clear for four people. */
  waveCount: { 1: 1, 2: 2, 3: 2, 4: 3, 5: 3, 6: 3, 7: 3 } as Record<number, number>,
  waveHits: { 1: 5, 2: 8, 3: 14, 4: 21, 5: 31, 6: 43, 7: 56, 8: 20 } as Record<number, number>,
  waveCrew: { 1: 0.4, 2: 0.55, 3: 0.78, 4: 1, 5: 1.03, 6: 1.07, 7: 1.22, 8: 1.38 } as Record<number, number>,
  /** The first comes this long into a stretch (stretch 1: after the calm minute), then one every so
   *  often; the warning runs this long before it; they set out this far off (px), over this long (s). */
  waveFirst: 21, waveFirst1: 66, waveEvery: 23, waveWarn: 7, waveFrom: 1250, waveSpread: 5,
  /** Their bites, x, by stretch. */
  waveBite: { 1: 0.7, 2: 0.8, 3: 0.9, 4: 1.05, 5: 1.1, 6: 1.2, 7: 1.3 } as Record<number, number>,
  /** Seconds of steady, on-target fire a wave gives you (waves.ts sideReady: set from bot games). */
  waveReach: 1.9,
  /** Guns join up to this level (twin, then triple barrels). */
  gunLevels: 3,

  // ---- little things that happen on the way (happenings.ts)
  happenAt: [40, 62] as [number, number],
  tailwind: 1.55, slide: 95, parcels: 6, starShower: 8,

  // ---- twists (twists.ts): after these stretches; seconds to choose; what each does
  twistAfter: [2, 4, 6] as number[],
  twistTime: 11,
  /** Harder trips (ships.ts): this much more moth in every wave, for each trip past the first. */
  tripMoths: 0.12,
  hungry: 1.12, hotEngines: 1.45, rocky: 0.72, twistScrap: 10, twistPlate: 8,

  // ---- build breaks (redesign §1, like PlateUp's night)
  /** Boxes for sale on the delivery pad, by crew size (nothing is free but the mission's reward). */
  offers: (crew: number) => (crew >= 5 ? 5 : 4),
  portOffers: 6,
  portRepair: 20,
  /** Prices are small whole numbers (the TV shows one nut per scrap: no sums for kids). */
  price: { helm: 0, core: 0, lever: 0, gun: 6, hatch: 5, crank: 3, ammo: 3, snacks: 3, patches: 3, socket: 5, lamp: 3, bunk: 2, arm: 6, part: 0, module: 8 } as Record<ThingKind, number>,
  partPrice: { common: 4, rare: 6, legendary: 9 } as Record<Rarity, number>,
  repairBoxPrice: 4,
  portRepairPrice: 6,
  /** Rooms drifting by at every break (and at a port): the crew bolt on ONE of them, free. */
  roomChoices: 2,
  roomChoicesPort: 3,
  /** A repair past full isn't wasted: the hull gets thicker by this much of what's over (max hull). */
  plating: 0.2,
  /** Room perks: a magazine adds this many shells to every gun, a bunk room this much scrap for
   *  each person dropped off, a workshop this much hull mended in every break. */
  magazineShells: 3, bunkTip: 1, workshopMend: 3,
  /** Beaten pirates and an emptied derelict pay this; a room with nowhere to go is broken up for it too. */
  salvageScrap: 3,
  /** The Scrap Magnet pulls at most this much scrap in a stretch. */
  magnetMax: 3,
  /** A new gun or crank has a small trait this often ("quick"/"long" gun, "smooth" crank). */
  traitChance: 0.35,
  gunTraitChance: 0.6,
  attachReach: 110,
  /** At most this many engine rooms. */
  maxEngines: 2,

  // ---- helper arms (arms.ts)
  /** How fast an arm works against a person (a socket beside it: full speed), and what its work is worth. */
  armSpeed: 0.5,
  /** The rooms' machines (machines.ts): seconds to wind one right up, and how long it then
   *  runs, by crew size (few hands: fewer trips). */
  machineWind: 2.4,
  machineRun: { 1: 50, 2: 45, 3: 38, 4: 32, 5: 29, 6: 26, 7: 26, 8: 26 } as Record<number, number>,
  /** What each does while it runs: speed added by an engine and by a stove, the moths' pace x in a
   *  searchlight, shells a second up a hoist, and how fast a mender fixes (x a person). */
  engineRun: 0.08, stove: 0.2, searchlight: 0.87, hoist: 2, mender: 0.3,
  armPower: 0.5,
  /** Seconds (at full speed) to fetch shells or a snack, and how far (px) it can hand a snack over. */
  armLoad: 1.6,
  armServe: 170,
  /** There's always one for sale from this stop on, until you have one. */
  armFrom: 2,

  // ---- the goal (one at a time, picked by the rules: places.ts updateGoal)
  /** How much each place kind is worth heading for (before travel time). */
  goalWorth: { cloud: 6.5, rock: 5.5, pod: 6.2, trader: 5, comet: 5, whale: 6.5, pirates: 4.5, nebula: 5, planet: 0 } as Record<PlaceKind, number>,
  /** A place is skipped if the front reaches it within the trip plus this many seconds. */
  goalSpare: 15,
  /** Every this many seconds of flying there costs a point of worth (near places come first). */
  goalTravel: 6,
  /** The current goal keeps this bonus (so it doesn't flip-flop); a started place gets `goalActive`. */
  goalStick: 1.5,
  goalActive: 2,
  /** A docked trader stays the goal this long (time to buy), then the crew move on. */
  traderBrowse: 12,
  /** At a place: within its radius plus this (px). */
  goalAt: 700,
  /** A passenger's planet is worth this much as a goal (it competes with the places on the way). */
  dropWorth: 7,
  /** A place behind the ship (back toward the dark) is worth this much less. */
  goalBehind: 1.5,
  /** Full: make for the beacon once the front would reach it less than this many seconds after you could. */
  beaconSpare: 25,

  // ---- work that comes from outside and from the ship's own parts (idle fix, 17 Dec)
  /** The hatch's grapple: holding a hatch with nothing in catch reach fires a line at the nearest
   *  piece within this (px, in front of the hatch) and reels it in at this speed (px/s, relative). */
  reelReach: 1400,
  reelSpeed: 150,
  /** Two people holding the same hatch's line haul it in this much faster (work for big crews). */
  reelTwo: 1.6,
  /** Loose pieces drift across the route in short streams: one stream every this many seconds
   *  (divided by driftScale), of driftCount pieces, crossing at driftSpeed px/s. */
  driftEvery: 6.5,
  /** ...and this much sooner while some hatch has nothing in front of it (the stream then comes from its side). */
  driftHungry: 2.5,
  driftCount: [3, 5] as [number, number],
  driftSpeed: [30, 55] as [number, number],
  /** Streams come more often with more hatches and more crew: every driftEvery / this. */
  driftScale: (crew: number, hatches: number) => 0.55 + 0.3 * Math.min(4, hatches) + 0.32 * Math.max(0, crew - 2),
  /** Share of drifting pieces that are salvage (cargo), by condition (default `driftSalvage`). */
  driftSalvage: 0.4,
  /** Drifts in the Moth's fight, × the usual rate. */
  driftMoth: 0.6,
  /** Catch power for a loose piece (scrap cloud pieces and comet sparks keep T.value.catch). */
  looseCatch: 7,
  /** Pieces that come aboard as cargo (ore, salvage, loot) make this much Catch power when caught
   *  (the rest comes when the cargo is fed to the Core). */
  cargoCatch: 4,
  /** A cargo crate dropping into the Core off the rail: Delivery power, and seconds of engine fuel. */
  cargoPower: 7,
  cargoFuel: 6,
  /** @deprecated (cargo rides the rail to the Core now; nothing lies inside). */
  cargoCap: (crew: number) => crew + 1,
  /** Engine fuel: the tank (seconds of full burn), what it starts at, and the burn without fuel. */
  fuelMax: 30,
  fuelStart: 12,
  burnDry: 1.25,
  /** Passengers get hungry again this long after a snack (while aboard, if there's a shelf). */
  hungerEvery: 32,

  // ---- run variety: conditions and set-pieces (variety.ts, conditions.ts)
  /** Meteor shower: one meteor every this many seconds (x 1 / (1 + 0.08 x (crew - 2))), this fast (px/s), this big. */
  meteorEvery: [5, 8] as [number, number],
  meteorSpeed: [130, 180] as [number, number],
  meteorR: [42, 60] as [number, number],
  /** Ion storms: cells of this radius drifting across at this speed; inside: reactor heat x, power x, sight x; a spark every this often. */
  stormR: [650, 850] as [number, number],
  stormSpeed: [25, 45] as [number, number],
  stormNeedle: 2.2,
  stormPower: 1.25,
  stormSight: 0.6,
  stormSpark: 1.3,
  /** Graveyard and convoy: drifting salvage share; convoy traders drop a crate behind every this often. */
  graveSalvage: 0.7,
  convoySalvage: 0.55,
  convoyDrop: 6,
  /** Pirate territory: a raider on patrol every this many seconds (systems 2+, while the hull is above 40%;
   *  less often, and a weaker raider, for small crews: fewer hands for the gun and the fires). */
  patrolEvery: 55,
  /** ...× this where there's a pirate nest in the system already. */
  patrolNest: 1.6,
  patrolSmall: (crew: number) => (crew <= 2 ? 2.4 : crew <= 3 ? 1.5 : 1),
  /** Derelict set-piece: size, how close a hatch must be to its hull to cut crates loose, how long each takes, how many (+ crew). */
  derelictR: 430,
  salvageReach: 260,
  salvageHold: 1.4,
  derelictCrates: 5,
  /** The derelict as a goal (like T.goalWorth), and the scrap for emptying it. */
  derelictWorth: 7,
  derelictScrap: 2,
  /** Leviathan set-piece: its size and song length (x the whale's). */
  leviathanR: 680,
  leviathanSong: 0.7,
  leviathanScrap: 3,
  /** Canyon set-piece: its length (px of route), the lane's width inside, the giant rocks' sizes. */
  canyonLen: 2000,
  canyonWidth: 1500,
  /** ...and at least the ship's own width (it grows over a run) plus this. */
  canyonRoom: 700,
  giantR: [420, 640] as [number, number],
  /** Island set-piece: the giant rock in the middle of the route. */
  islandR: [560, 700] as [number, number],

  // ---- THE TROUBLE BUDGET (critic v3, Ethan: "constant effort, never brutal or unfair")
  /** Hull hits per minute (a running average over `troubleWindow` s) the crew take at most, by
   *  crew size: past it, raiders hold their fire, meteors, patrols and strays wait. So trouble
   *  comes at one steady pace whatever the system's condition. */
  troubleCap: (crew: number) => 0.4 + 1.0 * Math.max(1, Math.min(8, crew)),
  troubleWindow: 30,
  /** System 1 is calm: no hazard field reaches the ship (and no stray) in its first this many seconds. */
  calmFirst: 60,
  /** Raiders: at most one chasing per this many crew (rounded up); they hold off this far (px)
   *  from the hull's edge, spread round it (never stacked); a patrol gives up after this long. */
  raiderPerCrew: 2,
  raiderStandoff: 320,
  /** Coming in from further off than `raiderNear` (px from the hull) they race in this fast (px/s);
   *  out of every gun's reach they swing round to where one reaches at `raiderSwing`. (Both on top
   *  of the ship's own speed.) With no gun aboard they lose interest after `raiderBored` s. */
  raiderNear: 620,
  raiderRush: 620,
  /** (Still off the screen: closing in fast, so they're never a threat no one can see or reach.) */
  raiderClose: 2600,
  raiderSwing: 400,
  raiderBored: 25,
  /** A raider skiff's drawn size (px from its middle): its body never comes nearer the hull. */
  raiderBody: 140,
  patrolStay: 40,
  /** How far (px) a distress pod's capsule reaches from its middle (drawn bigger than T.podR). */
  podBody: 100,
  /** Cargo rides the overhead rail from the hatch to the Core at this speed (px/s). */
  railSpeed: 150,
  // ---- the jump gauge's tension (critic v3 §7)
  /** The gauge holds at most this x its target (overflow past it is lost). */
  gaugeMax: 1.5,
  /** Full this long and the goal is the beacon, whatever else is about. */
  fullLinger: 14,
  /** The Moth: Lance damage room builds at this share of her HP per second (and starts at
   *  `mothLanceStart`); power stored before she arrives hits her for at most `mothPreMax` of it. */
  mothLanceRate: 1 / 73,
  mothLanceStart: 0.08,
  mothPreMax: 0.12,

  // ---- director (§3.6, §3.7, redesign §3)
  hotTarget: (crew: number) => crew,

  // ---- the Lantern Moth (§8.3), adapted to the flying ship
  mothOrbit: 560,
  /** Her size (wings' reach from her middle, px; the ship is 500-700 px across): bigger than the ship. */
  mothR: 520,
  /** Lunging or holding on she folds her wings: her middle stays this share of her size off the hull. */
  mothFold: 0.45,
  /** Shots hit her body within this of her middle. */
  mothBody: 200,
  /** Her middle's gap to the hull's edge, x her size: circling, and lunging (the grab uses mothFold). */
  mothRestGap: 1.75,
  mothLungeGap: 1.58,
  /** Seconds between her attacks (after the last one ends; each has its tell first). Critic v4
   *  §2: small, frequent blows (constant pressure, not a coin flip). */
  mothAttackEvery: 3.9,
  /** ...x this for crews of 2-3, and of 6-8 (4-5 halfway). */
  mothSmallCrew: 0.55,
  mothBigCrew: 0.55,
  /** Her blows x this while the crew are past their trouble budget. */
  mothSoft: 1,
  mothTell: 2,
  eyesWindow: 4,
  gustDamage: 5,
  lungeDamage: 6,
  /** A grab she held on through. */
  grabDamage: 6,
  /** Her blows' marks aboard (Moth.marks): at most this many, each gone after markFade s. */
  mothMarks: 8,
  markFade: 25,
  grabTime: 16,
  grabCut: 4,
  grabSettle: 50,
  grabBite: 2,
  darkTime: 14,
  grabCutters: (crew: number) => (crew >= 6 ? 2 : 1),
  bossCrewTrim: (crew: number) => (crew >= 7 ? T.bossTrim8 : crew >= 6 ? (1 + T.bossTrim8) / 2 : crew >= 4 ? T.bossTrim4 : crew >= 3 ? (1 + T.bossTrim2) / 2 : T.bossTrim2),
  bossTrim2: 0.95,
  bossTrim4: 1,
  bossTrim8: 1.2,
};

/**
 * The crew factor on jump targets and boss HP: a table by effective crew size (a filler bot
 * counts as half a person), interpolated. Many hands make more power, but one helm limits
 * how many places you can visit, so it grows slower than crew size.
 */
export const CREW_FACTOR = [0.8, 0.8, 0.85, 1.6, 2.3, 2.8, 3.25, 4.0, 4.7];
export function crewFactor(humans: number, bots: number) {
  const n = Math.max(1, Math.min(8, humans + 0.5 * bots));
  const i = Math.floor(n), k = n - i;
  return CREW_FACTOR[i] + (CREW_FACTOR[Math.min(8, i + 1)] - CREW_FACTOR[i]) * k;
}

/** Map-node kinds of systems (the strip's icons) by what they hold. */
export const STOP_OF_SYSTEM: Record<SystemKind, StopKind> = { calm: "ferry", pirate: "combat", nebula: "hazard", port: "port", boss: "boss" };
