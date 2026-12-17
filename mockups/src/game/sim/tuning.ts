// Every number the rules use, in one place, so the headless runner's report can be read against
// it and tuning is a one-file job. Values from design.md where it gives them (section noted),
// otherwise first guesses tuned with `npm run sim`.

import type { PowerKind, StopKind } from "./types.ts";

export const T = {
  dt: 1 / 60,

  // ---- crew and controls (§3.5, §4)
  walkSpeed: 170, // px/s at full stick (3.4 m/s)
  carrySlow: 0.8, // carrying slows you 20%
  /** Crew (and walking passengers) never stand closer than this, center to center (they're drawn about this wide). */
  crewSpacing: 48,
  /** ...and this close while one of them is walking past (the aisles are about 54 px wide). */
  passSpacing: 34,
  squeezeSpacing: 24,
  deadZone: 0.15,
  /** A press shorter than this on a taken stick station lets go of it. */
  tapMax: 0.22,
  /** Fires: the stick must be swept at least this hard for the hold to count. */
  sweepMin: 0.35,

  // ---- power (§6.1, §6.2)
  value: { hit: 2, dodge: 6, repair: 10, delivery: 8, tune: 6, catch: 5, clutch: 15 } as Record<PowerKind, number>,
  killBonus: 8,
  happyDropoff: 20,
  beadFlight: 0.8,
  autoSurge: 15,
  /** With someone minding the Core it banks longer before going by itself. */
  bankMax: 25,
  bigBatteryAuto: 25,
  coreHold: 0.5, // hold this long at the Core to send the surge now
  surgeDur: 1.4,
  /** Boost by number of different kinds in the surge (index = kinds). */
  kindBoost: [1, 1, 1.5, 2, 2.6, 3.2, 3.8, 4.5],
  /** The Core holds this much base power; full, it surges by itself (big crews fill it fast, so
   *  their surges come quicker and smaller instead of always carrying every kind). */
  coreCap: 80,
  /** A kind counts toward the boost only with at least this share of the surge's base power. */
  kindShare: 0.09,

  // ---- catch: floating scrap at the hatch (§3.5 Hatch, §6.1 Catch)
  /** Seconds between pieces drifting past, by crew size (more hands, more junk worth catching). */
  flotsamEvery: (crew: number) => 10 / (0.6 + 0.2 * crew),
  flotsamSpeed: [85, 120] as [number, number],
  /** How near the hatch's outside point a piece must be to pull it in (px). */
  catchReach: 120,
  /** Seconds of holding the hatch to pull a piece in. */
  catchHold: 0.5,
  /** Chance a piece is salvage (lands a crate on the pile), and that plain scrap carries 1 scrap. */
  salvageChance: 0.3,
  catchScrap: 0.35,

  // ---- two-person jobs (§3.7: more of them for bigger crews); finishing one makes Clutch power
  /** Chance a new breach is a big one that needs two welders, by crew size. */
  bigBreach: (crew: number) => (crew < 4 ? 0 : crew < 6 ? 0.35 : 0.6),
  /** Chance a salvage pod brings a heavy crate (two to crack), by crew size. */
  heavyCrate: (crew: number) => (crew < 4 ? 0 : crew < 6 ? 0.5 : 0.8),
  heavyCrackHold: 2.5,

  // ---- reactor and crank
  needleDrift: 0.03, // per second
  needleCrank: 0.25, // per second of cranking
  needleGreen: 0.35,
  needleDarkAfter: 40, // seconds out of the green before a cell goes dark
  tuneEvery: 1.4, // seconds of useful cranking per Tune bead

  // ---- gun (Peashooter on the nose)
  fireInterval: 0.4,
  gunsCellRate: 1.5,
  shotSpeed: 900,
  shotLife: 1.3,
  ammoPerBox: 24,
  gunTurn: 6, // rad/s
  /** The nose gun's arc: the forward half, plus this much below level on each side (rad). */
  gunArcSlack: 0.33, // below that, shots would cross the hull (0.35 rad either side)
  aimAssist: 0.22, // rad: the barrel snaps to a seen target this close to the stick
  shotRadius: 6,

  // ---- helm
  helmSpeed: 220, // px/s sideways at full stick
  burnMult: 1.5,
  enginesMult: 1.35,
  helmAccel: 900,
  /** Near misses closer than this to the hull make Dodge power (Close Shave: under closeShave). */
  nearMiss: 46,
  closeShave: 16,

  // ---- hold jobs (seconds of holding)
  leverHold: 0.9,
  hatchHold: 1.2,
  crackHold: 2.0,
  fireHold: 1.8,
  weldHold: 2.0,
  shortHold: 1.4,
  darkWorkMult: 0.45, // working in a room the moth has darkened (unless Lamps has a cell)

  // ---- damage (§3.5)
  breachLeak: 0.2, // hull per second per open breach (design says 1: far too lethal at 60 hull, see report)
  fireBurn: 0.12, // hull per second per fire
  fireSpread: 10, // design: 8
  fireSpreadChance: 0.6,
  maxFires: 7,
  shieldRecharge: 9, // seconds to recharge one block

  // ---- sight
  sight: 650,
  sightLamps: 900,

  // ---- enemies
  raiderHp: 6,
  raiderOrbit: 430,
  /** Raiders patrol the ring's front arc: from this angle (rad) above dead right round to the same above dead left. */
  raiderArc: 0.6,
  raiderFire: 4.2,
  raiderAim: 1.5, // tell before a shot (the barrel glows; design: tells 1.5 s or more)
  raiderShotSpeed: 330,
  raiderShotDamage: 2,
  leechHp: 4,
  leechGnaw: 7,
  /** Seconds of holding to prise a latched leech or larva off from inside, and how near its inside spot to stand. */
  priseHold: 2.2,
  priseReach: 44,
  larvaHp: 3,
  rockSpeed: 180,
  rockDamage: [2, 4] as [number, number],

  // ---- ferry
  passengerPatience: 30,
  ride: [14, 20] as [number, number],
  /** After a snack: the chance they'll want another, and how long until they do. */
  secondSnack: (crew: number) => (crew <= 3 ? 0.25 : crew <= 5 ? 0.5 : 0.7),
  hungryAgain: [6, 10] as [number, number],
  tip: 2,
  dockWait: 25,

  // ---- run and stops (§6.5, §6.6, §7)
  startHull: 60,
  startFuel: 3,
  startScrap: 0,
  partSlots: 3,
  arrival: 2,
  stopTime: { 1: 95, 2: 105, 3: 115 } as Record<number, number>,
  bossTime: 240,
  targets: { 1: 150, 2: 300, 3: 450 } as Record<number, number>,
  /** Design §6.5 says 800; at that a crew beats her in about a minute, and bosses should take about 4. */
  bossHp: 2200,
  /** Stop targets x this (design values are starting points). */
  targetScale: 1.5,
  clearScrap: { 1: 3, 2: 4, 3: 5 } as Record<number, number>,
  bossScrap: 8,
  biteMax: 40,
  jumpTime: 2.5,
  launchTime: 3,
  forkTime: 10,
  forkPull: 2, // the nose's push per full stick
  forkSpring: 2.5, // its pull back to straight ahead
  forkDamp: 2.4,
  shelfCountdown: 10,
  buyHold: 1.5,
  readyHold: 0.5,
  repairPrice: 1, // per 10 hull
  fuelPrice: 2,
  rerollBase: 2,
  pointerSpeed: 0.75, // shelf widths per second

  // ---- director (§3.6, §3.7)
  /** Seconds between events by crew size. */
  eventEvery: (crew: number) => (crew <= 3 ? 5.5 : crew <= 5 ? 4 : 3),
  /** Hot things the director aims for: crew + 1 for small crews (§3.6), tapering for big ones (§3.7: 4-8 at 6-8). */
  hotTarget: (crew: number) => (crew <= 5 ? crew + 1 : crew),
  /** Events the director starts at once when well under its hot target (big crews: several jobs
   *  for different hands at the same moment), and how far under it must be. */
  burst: (crew: number) => (crew <= 3 ? 1 : crew <= 5 ? 2 : 3),
  burstGap: 2,
  /** Fires are this much less likely in a burst (bursts are about work, not hull loss). */
  burstFire: 0.3,
  /** The director starts no new short while this many are already sparking. */
  maxShorts: (crew: number) => (crew <= 3 ? 1 : crew <= 5 ? 2 : T.maxShorts8),
  maxShorts8: 4,
  /** Big crews: every this many seconds, if few things are hot, a short at a station nobody's using (0 = never). */
  choreEvery: (crew: number) => (crew <= 3 ? 0 : crew <= 5 ? T.chore4 : T.chore8),
  chore4: 4,
  chore8: 2,
  /** Seconds between rocks in a hazard stop (less 0.25 per stop number), before jitter. */
  rockEvery: 3.4,
  /** Small crews: the director waits until hot things are this far under its target (threats
   *  and passengers make their own trouble too, so it leaves room for them). */
  hotSlack: (crew: number) => (crew <= 3 ? 1 : 0),
  /** Raiders flying at once: one nose gun has to deal with them all, whatever the crew size. */
  maxRaiders: (crew: number) => (crew >= 6 ? 3 : 2),
  /** The crank turns hot (not just warm) once the needle has been out of the green this share of
   *  the time it takes a cell to go dark (or the needle is near the red). */
  crankHotAt: 0.4,
  /** Enemy and passenger scale by crew size (fewer, tougher with 2). */
  crewScale: (crew: number) => 0.75 + 0.25 * crew / 2,
  /** Hull damage from outside (shots, rocks, teeth, the moth) by crew size: a small crew can't
   *  cover every station, so hits land softer (§3.7 "fewer, tougher enemies" in spirit). */
  threatDamage: (crew: number) => T.threatBase + T.threatPerCrew * crew,
  threatBase: 0.66,
  threatPerCrew: 0.14,

  // ---- the Lantern Moth (§8.3)
  mothOrbit: 560,
  mothAttackEvery: 9.5,
  mothTell: 2,
  eyesWindow: 4,
  gustDamage: 4,
  lungeDamage: 6,
  grabTime: 16,
  grabCut: 5, // seconds of pilot and cutter(s) holding together to cut free
  grabSettle: 40, // she must be this near her hold on the nose before cutting counts
  grabBite: 1.5, // seconds per hull point while she holds on
  darkTime: 15,
  /** Crew needed at the cutter to cut free of her grab (big crews: two). */
  grabCutters: (crew: number) => (crew >= 6 ? 2 : 1),
  /** The director's events come this much slower during the boss (she makes her own trouble);
   *  less so for big crews, who need more to do (§8.2: nobody idle). */
  bossEventSlow: (crew: number) => (crew >= 6 ? T.bossSlow8 : crew >= 4 ? T.bossSlow4 : T.bossSlow2),
  /** The boss's HP scales with the crew factor, trimmed for big crews (one gun, one helm). */
  bossCrewTrim: (crew: number) => (crew >= 6 ? T.bossTrim8 : crew >= 4 ? T.bossTrim4 : 1),
  bossTrim4: 1.15,
  bossTrim8: 0.85,
  bossSlow2: 2.2,
  bossSlow4: 1.8,
  bossSlow8: 1.8,
};

/**
 * The crew factor on jump targets and boss HP. Design §6.5 starts at 1 + 0.15 (humans - 2) + 0.08
 * bots; the sim found bigger crews make far more power than that (more hands on more stations),
 * so it's a table by effective crew size (a filler bot counts as half a person), interpolated.
 */
export const CREW_FACTOR = [0.75, 0.75, 1.2, 1.7, 2.6, 2.85, 3.2, 3.4, 3.6];
export function crewFactor(humans: number, bots: number) {
  const n = Math.max(1, Math.min(8, humans + 0.5 * bots));
  const i = Math.floor(n), k = n - i;
  return CREW_FACTOR[i] + (CREW_FACTOR[Math.min(8, i + 1)] - CREW_FACTOR[i]) * k;
}

/** Which stop kinds can be drawn for normal nodes, with weights. */
export const STOP_WEIGHTS: [StopKind, number][] = [["combat", 4], ["hazard", 3], ["ferry", 3]];
