// Every number the rules use, in one place, so the headless runner's report can be read against
// it and tuning is a one-file job. Rules v2 (redesign after the first family playtest, 17 Dec):
// a free-flying ship in a star system, places to visit, a bare ship you fill in build breaks,
// gentle trouble. Values are first guesses tuned with `npm run sim`.

import type { PlaceKind, PowerKind, StopKind, SystemKind, ThingKind } from "./types.ts";

export const T = {
  dt: 1 / 60,

  // ---- crew and controls (design §3.5, §4)
  walkSpeed: 170, // px/s at full stick (3.4 m/s)
  carrySlow: 0.85, // carrying slows you a little
  crewSpacing: 44,
  passSpacing: 32,
  squeezeSpacing: 24,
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
  /** The reactor needle in the red: engines sputter to x this. */
  sputter: 0.6,
  /** Bumping into a planet, the star or an ore rock: no damage, the ship bounces with this much of its speed. */
  bounce: 0.35,
  /** Ship's world size for bumping into things (px radius around its center). */
  shipRadius: 300,

  // ---- the star system
  sysW: 9600,
  sysH: 6000,
  /** Where the ship arrives (x, from the side the Devourer comes from). */
  startX: 1300,
  /** Minimum gap between places (px between centers, plus their radii). */
  placeGap: 650,

  // ---- the Devourer: a dark front sweeping across the system (redesign §2)
  /** Seconds before the front would reach the ship's arrival point if it sat still, by system number (1-based). */
  frontLead: { 1: 40, 2: 35, 3: 32 } as Record<number, number>,
  /** Front speed (px/s) by system number. */
  frontSpeed: { 1: 48, 2: 52, 3: 55 } as Record<number, number>,
  /** The boss system: the front is the fight's clock. */
  bossFrontLead: 45,
  bossFrontSpeed: 36,
  /** "It's getting close" moment: seconds of distance. */
  frontNear: 30,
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
  ammoPerBox: 20,
  gunTurn: 6, // rad/s
  /** A wall gun covers the half facing out, plus this much (rad) either side. */
  gunArcSlack: 0.3,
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
  junkEvery: 9,
  junkLife: 25,
  catchScrap: { scrap: 0.35, salvage: 0.35, ore: 0.5, spark: 0.4, loot: 1 } as Record<string, number>,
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
  cloudR: 330,
  rockR: 110,
  rockHp: (sys: number) => 12 + 3 * sys,
  rockChunkEvery: 3,
  chunkSpeed: 70,
  podR: 26,
  podPatience: 45,
  tip: 2,
  traderR: 90,
  traderRepair: 12,
  traderWares: 3,
  cometSpeed: 125,
  cometEmit: 0.45,
  cometPieces: 26,
  cometPieceLife: 8,
  cometActiveRange: 1700,
  whaleSpeed: 85,
  whalePace: [170, 640] as [number, number],
  whalePaceSpeed: 85,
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
  placeScrap: { cloud: 2, rock: 2, pod: 0, trader: 0, comet: 2, whale: 3, pirates: 3, nebula: 2, planet: 0 } as Record<PlaceKind, number>,

  // ---- pirates (never in the first system)
  raiderHp: 5,
  raiderSpeed: 205,
  raiderAggro: 1050,
  raiderLeash: 2500,
  raiderOrbit: 470,
  raiderFire: 5.5,
  raiderAim: 1.5,
  raiderShotSpeed: 320,
  raiderShotDamage: 1,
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
  fireBurn: 0.05, // hull per second per fire
  breachLeak: 0.06,
  fireSpread: 25,
  fireSpreadChance: 0.2,
  /** Problems inside never go past this many (about one per player). */
  maxProblems: (crew: number) => Math.max(1, crew),
  /** Small jobs for idle hands: after someone has been idle this long, and at most this often. */
  /** Places hold more for bigger crews (cloud and comet pieces, rock HP): x this. */
  placeScale: (crew: number) => 1 + 0.15 * Math.max(0, Math.min(8, crew) - 2),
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
  startHull: 50,
  startScrap: 0,
  /** Jump targets by system number (before the crew factor). */
  targets: { 1: 450, 2: 620, 3: 800 } as Record<number, number>,
  targetScale: 1,
  bossHp: 2300,
  /** The Moth arrives this long after you reach the last system. */
  bossArrive: 20,
  clearScrap: { 1: 3, 2: 4, 3: 5 } as Record<number, number>,
  /** +1 scrap per this many seconds of front distance left when you jump. */
  timeScrapEvery: 15,
  bossScrap: 8,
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

  // ---- build breaks (redesign §1, like PlateUp's night)
  /** Boxes offered on the delivery pad, and free picks, by crew size. */
  offers: (crew: number) => (crew >= 5 ? 4 : 3),
  freePicks: (crew: number) => (crew >= 5 ? 2 : 1),
  portOffers: 5,
  portRepair: 20,
  price: { helm: 0, core: 0, lever: 0, gun: 7, hatch: 5, crank: 4, ammo: 3, snacks: 4, patches: 3, socket: 5, lamp: 3, bunk: 3, part: 0 } as Record<ThingKind, number>,

  // ---- director (§3.6, §3.7, redesign §3)
  hotTarget: (crew: number) => crew,

  // ---- the Lantern Moth (§8.3), adapted to the flying ship
  mothOrbit: 560,
  mothAttackEvery: 7,
  mothTell: 2,
  eyesWindow: 4,
  gustDamage: 4,
  lungeDamage: 5,
  grabTime: 16,
  grabCut: 4,
  grabSettle: 50,
  grabBite: 2,
  darkTime: 14,
  grabCutters: (crew: number) => (crew >= 6 ? 2 : 1),
  bossCrewTrim: (crew: number) => (crew >= 6 ? T.bossTrim8 : crew >= 4 ? T.bossTrim4 : 1),
  bossTrim4: 1,
  bossTrim8: 1,
};

/**
 * The crew factor on jump targets and boss HP: a table by effective crew size (a filler bot
 * counts as half a person), interpolated. Many hands make more power, but one helm limits
 * how many places you can visit, so it grows slower than crew size.
 */
export const CREW_FACTOR = [0.8, 0.8, 1.0, 1.45, 2.0, 2.3, 2.65, 3.0, 3.3];
export function crewFactor(humans: number, bots: number) {
  const n = Math.max(1, Math.min(8, humans + 0.5 * bots));
  const i = Math.floor(n), k = n - i;
  return CREW_FACTOR[i] + (CREW_FACTOR[Math.min(8, i + 1)] - CREW_FACTOR[i]) * k;
}

/** Map-node kinds of systems (the strip's icons) by what they hold. */
export const STOP_OF_SYSTEM: Record<SystemKind, StopKind> = { calm: "ferry", pirate: "combat", nebula: "hazard", port: "port", boss: "boss" };
