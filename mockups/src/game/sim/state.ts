// Making a new game state: the lobby with the bare ship, its crew and the sector map.

import { bareShip } from "./build.ts";
import { syncCompat } from "./compat.ts";
import { PAD_TILES, nearestWalkable, tileCenter, useHull } from "./grid.ts";
import { makeHull, refreshAttach } from "./hull.ts";
import { fitShip, tripTwists } from "./ships.ts";
import { seedRng } from "./rng.ts";
import { T } from "./tuning.ts";
import { POWER_KINDS, SOCKET_IDS, STATION_IDS } from "./types.ts";
import type { Crew, CrewSpec, CrewStats, GameOptions, GameState, HullStyle, PowerKind, Socket, SocketId, Station, StationId } from "./types.ts";
import { makeMap } from "./map.ts";
import { dealMissions } from "./missions.ts";
import { makeFlavour } from "./variety.ts";

/** Crew palette (kept clear of the power colors and the Devourer's purple). */
export const CREW_COLORS = [0xd8343c, 0x2f55e0, 0xc08a10, 0x2f7d34, 0xb0308a, 0x3a3c46, 0x7a4a28, 0x8c1d4a];
export const CREW_NAMES = ["Mia", "Dad", "Grandma", "Theo", "Ada", "Juno", "Pip", "Rook"];
/** Where crew stand in the lobby: around the hold (tiles from the pad's middle). */
const LOBBY_TILES = [[-2, -2], [2, -2], [-2, -1], [2, -1], [-1, -4], [1, -4], [-2, 0], [2, 0]];

export function emptyStats(): CrewStats {
  const power = {} as Record<PowerKind, number>;
  for (const k of POWER_KINDS) power[k] = 0;
  return { power, beads: 0, activeTime: 0, busyTime: 0, idleNow: 0, lull: 0, longestIdle: 0, kills: 0, repairs: 0, served: 0, catches: 0, clutches: 0, placed: 0 };
}

export function makeCrew(s: GameState, id: number, spec: CrewSpec): Crew {
  const [dx, dy] = LOBBY_TILES[id % LOBBY_TILES.length];
  const c = tileCenter(PAD_TILES[1].tx + dx, PAD_TILES[1].ty + dy);
  const at = nearestWalkable(s, c.x, c.y);
  return {
    id, name: spec.name, color: spec.color, cast: spec.cast ?? -1, control: spec.control, botLevel: spec.botLevel ?? null,
    x: at.x, y: at.y, facing: -Math.PI / 2, walking: false, carrying: null, carryBox: null, carryCargo: null, carryCell: null, buying: null,
    station: null, stationThing: null, job: null, working: false, hop: 0, hopV: 0, sinceShout: 99,
    btnPrev: false, btnHeld: 0, tookThisPress: false, pointer: { x: 0.5, y: 0.5 },
    placeTile: null, placeAttach: null, action: "none", leave: false, byBot: false, helper: null, stats: emptyStats(),
  };
}

export interface NewGameOptions extends Partial<GameOptions> {
  seed: number;
  crew: CrewSpec[];
}

/** A fresh game in the lobby. Add crew with `addCrew` (lobby only) or pass them here. */
export function newGame(o: NewGameOptions): GameState {
  const stations = {} as Record<StationId, Station>;
  for (const id of STATION_IDS) stations[id] = { id, x: -999, y: -999, heat: 0, hot: false, user: null, progress: 0, shorted: false };
  const sockets = {} as Record<SocketId, Socket>;
  for (const id of SOCKET_IDS) sockets[id] = { id, x: -999, y: -999, cell: null };
  const s: GameState = {
    version: 2, seed: o.seed, rng: seedRng(o.seed), tick: 0, time: 0, phase: "lobby", phaseTime: 0, nextId: 10,
    crew: [], hull: makeHull(seedRng(o.seed ^ 0x5eed5), Math.max(1, o.crew.length), o.ship), things: [], boxes: [], blocked: [], items: [], cargo: [], parts: [],
    ship: {
      hull: T.startHull, maxHull: T.startHull, scrap: T.startScrap, pos: { x: T.startX, y: T.sysH / 2 }, vel: { x: 0, y: 0 },
      stick: { x: 0, y: 0 }, burning: false, thrust: 0, heat: T.heatStart, needle: 0.1, needleHot: 0, sight: T.sight, inNebula: false, inStorm: false, streak: 0, furnace: 0,
      gun: { yaw: -Math.PI / 2, ammo: 0, maxAmmo: T.ammoPerBox, cooldown: 0, fired: false, want: -Math.PI / 2, trigger: false },
      fuel: T.fuelStart, vx: 0, drift: 0, cruise: 0, steer: 0, crates: 0, heavyCrates: 0, shield: 0,
    },
    core: { bank: [], sinceSurge: 0, autoAt: T.autoSurge, cap: T.coreCap },
    beads: [], surge: null, jump: { gauge: 0, target: 1, full: false }, devourer: { dist: 0, timeLeft: 0, total: 0, warning: false, warn: 0, clock: 0, clockTotal: 0 },
    stop: null, system: null, build: null, twists: tripTwists(o.seed, o.trip ?? 1), twist: null, twistPay: null, enemies: [], shots: [], flotsam: [], damage: [], passengers: [], moth: null,
    map: { nodes: [], current: -1, visited: [], stretches: 0 }, fork: null,
    director: { hotNow: 0, hotTarget: 2, trouble: 0, troubleCap: T.troubleCap(Math.max(1, o.crew.length)), choreIn: 4, nextIn: 0, passengersLeft: 0, rockIn: 0, flotsamIn: 0 },
    events: [],
    log: {
      stopsCleared: 0, biggestSurge: 0, surges: 0, surges3: 0, hitsTaken: 0, damageTaken: 0,
      damageBy: { shot: 0, rock: 0, gnaw: 0, moth: 0, fire: 0, breach: 0, bite: 0 }, bites: 0, biteDamage: 0,
      kills: 0, firesOut: 0, breachesWelded: 0, shortsFixed: 0, passengersServed: 0, catches: 0, clutches: 0, prised: 0,
      scrapEarned: 0, overcharges: [], bought: [], offered: [], hotSamples: [], endedAt: null, endReason: "", time: 0, actionTime: 0,
      systems: [], placesDone: 0, placed: 0, boxesBought: 0, buildTime: 0, raiderChase: 0, raiderOut: 0,
    },
    startHold: 0,
    opts: { legendaries: o.legendaries ?? false, cozy: o.cozy ?? false, gift: o.gift ?? 0, ship: o.ship ?? null, trip: o.trip ?? 1, guns: o.guns ?? ["quick", "long", "scatter", "boom"] },
    run: { flavour: makeFlavour(o.seed) },
    stations, sockets, cells: [], rocks: [], dock: null, shop: null,
  };
  useHull(s);
  bareShip(s);
  refreshAttach(s);
  fitShip(s);
  s.map = makeMap(s);
  for (const spec of o.crew) addCrew(s, spec, false);
  dealMissions(s);
  syncCompat(s);
  return s;
}

/**
 * (Re)make the starting ship for the crew size (lobby only: the floor plan depends on how many
 * are aboard; it's fixed once the run starts). Crew go back to their lobby spots.
 */
export function remakeShip(s: GameState, afresh = false) {
  if (s.phase !== "lobby") return;
  const h = makeHull(s.hull.seed, Math.max(1, s.crew.length), s.opts.ship);
  if (!afresh && h.key === s.hull.key) return;
  s.hull = h;
  useHull(s);
  bareShip(s);
  refreshAttach(s);
  fitShip(s);
  for (const c of s.crew) {
    const [dx, dy] = LOBBY_TILES[c.id % LOBBY_TILES.length];
    const at = nearestWalkable(s, tileCenter(PAD_TILES[1].tx + dx, PAD_TILES[1].ty + dy).x, tileCenter(PAD_TILES[1].tx + dx, PAD_TILES[1].ty + dy).y);
    c.x = at.x; c.y = at.y;
  }
}

/** Pick another ship, or a harder or easier trip (lobby only). */
export function chooseShip(s: GameState, ship: HullStyle, trip: number) {
  if (s.phase !== "lobby") return;
  s.opts.ship = ship;
  s.opts.trip = trip;
  s.twists = tripTwists(s.seed, trip);
  remakeShip(s, true);
}

/** Add a crew member (lobby only; up to 8). Returns the new crew index, or -1. */
export function addCrew(s: GameState, spec: Partial<CrewSpec> = {}, remake = true): number {
  if (s.phase !== "lobby" || s.crew.length >= 8) return -1;
  const id = s.crew.length;
  s.crew.push(makeCrew(s, id, {
    name: spec.name ?? CREW_NAMES[id], color: spec.color ?? CREW_COLORS[id],
    control: spec.control ?? "human", botLevel: spec.botLevel, cast: spec.cast,
  }));
  if (remake) remakeShip(s);
  return id;
}

/** Hand a crew member to a bot (phone dropped) or back to a person. Keeps character and color. */
export function setControl(s: GameState, crew: number, control: "human" | "bot", botLevel?: Crew["botLevel"]) {
  const c = s.crew[crew];
  if (!c) return;
  c.control = control;
  if (botLevel !== undefined) c.botLevel = botLevel;
}
