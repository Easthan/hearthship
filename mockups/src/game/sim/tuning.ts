// Every number the rules use, in one place, so the headless runner's report can be read against
// it and tuning is a one-file job. Values from design.md where it gives them (section noted),
// otherwise first guesses tuned with `npm run sim`.

import type { PowerKind, StopKind } from "./types.ts";

export const T = {
  dt: 1 / 60,

  // ---- crew and controls (§3.5, §4)
  walkSpeed: 170, // px/s at full stick (3.4 m/s)
  carrySlow: 0.8, // carrying slows you 20%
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
  raiderFire: 4.2,
  raiderAim: 1.5, // tell before a shot (the barrel glows; design: tells 1.5 s or more)
  raiderShotSpeed: 330,
  raiderShotDamage: 2,
  leechHp: 4,
  leechGnaw: 7,
  larvaHp: 3,
  rockSpeed: 180,
  rockDamage: [2, 4] as [number, number],

  // ---- ferry
  passengerPatience: 30,
  ride: [14, 20] as [number, number],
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
  bossHp: 2000,
  /** Stop targets x this (design values are starting points). */
  targetScale: 1.3,
  clearScrap: { 1: 3, 2: 4, 3: 5 } as Record<number, number>,
  bossScrap: 8,
  biteMax: 40,
  jumpTime: 2.5,
  launchTime: 3,
  forkTime: 10,
  shelfCountdown: 10,
  buyHold: 1.5,
  readyHold: 0.5,
  repairPrice: 1, // per 10 hull
  fuelPrice: 2,
  rerollBase: 2,
  pointerSpeed: 0.75, // shelf widths per second

  // ---- director (§3.6, §3.7)
  /** Seconds between events by crew size. */
  eventEvery: (crew: number) => (crew <= 3 ? 6.5 : crew <= 5 ? 5 : 4),
  /** Hot things the director aims for: crew + 1 for small crews (§3.6), tapering for big ones (§3.7: 4-8 at 6-8). */
  hotTarget: (crew: number) => (crew <= 3 ? crew + 1 : crew <= 5 ? crew : crew - 1),
  /** Enemy and passenger scale by crew size (fewer, tougher with 2). */
  crewScale: (crew: number) => 0.75 + 0.25 * crew / 2,
  /** Hull damage from outside (shots, rocks, teeth, the moth) by crew size: a small crew can't
   *  cover every station, so hits land softer (§3.7 "fewer, tougher enemies" in spirit). */
  threatDamage: (crew: number) => 0.7 + 0.075 * crew,

  // ---- the Lantern Moth (§8.3)
  mothOrbit: 560,
  mothAttackEvery: 9.5,
  mothTell: 2,
  eyesWindow: 4,
  gustDamage: 4,
  lungeDamage: 6,
  grabTime: 12,
  grabCut: 3, // seconds of both holding to cut free
  grabBite: 1.5, // seconds per hull point while she holds on
  darkTime: 15,
};

/**
 * The crew factor on jump targets and boss HP. Design §6.5 starts at 1 + 0.15 (humans - 2) + 0.08
 * bots; the sim found bigger crews make far more power than that (more hands on more stations),
 * so it's a table by effective crew size (a filler bot counts as half a person), interpolated.
 */
export const CREW_FACTOR = [0.75, 0.75, 1, 1.5, 2.05, 2.2, 2.35, 2.5, 2.65];
export function crewFactor(humans: number, bots: number) {
  const n = Math.max(1, Math.min(8, humans + 0.5 * bots));
  const i = Math.floor(n), k = n - i;
  return CREW_FACTOR[i] + (CREW_FACTOR[Math.min(8, i + 1)] - CREW_FACTOR[i]) * k;
}

/** Which stop kinds can be drawn for normal nodes, with weights. */
export const STOP_WEIGHTS: [StopKind, number][] = [["combat", 4], ["hazard", 3], ["ferry", 3]];
