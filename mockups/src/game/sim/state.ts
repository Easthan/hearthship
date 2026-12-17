// Making a new game state: the lobby with the starting wreck, its crew and the sector map.

import { SOCKETS, USE, nearestWalkable } from "./layout.ts";
import { seedRng } from "./rng.ts";
import { T } from "./tuning.ts";
import { POWER_KINDS, SOCKET_IDS, STATION_IDS } from "./types.ts";
import type { Cell, Crew, CrewSpec, CrewStats, GameOptions, GameState, PowerKind, Socket, SocketId, Station, StationId } from "./types.ts";
import { makeMap } from "./map.ts";

/** Where each station is drawn (its heat glow goes here too). */
const STATION_AT: Record<StationId, { x: number; y: number }> = {
  helm: { x: 880, y: 334 }, gun: { x: 880, y: 178 }, crank: { x: 744, y: 802 }, core: { x: 880, y: 772 },
  lever: { x: 806, y: 742 }, ammo: { x: 1020, y: 580 }, crates: { x: 1020, y: 652 }, hatch: { x: 700, y: 652 },
  patches: { x: 729, y: 515 }, snacks: { x: 976, y: 430 }, sockets: { x: 849, y: 624 }, repairs: { x: 880, y: 600 },
};

/** Crew palette (kept clear of the power colors and the Devourer's purple). */
export const CREW_COLORS = [0xd8343c, 0x2f55e0, 0xc08a10, 0x2f7d34, 0xb0308a, 0x3a3c46, 0x7a4a28, 0x8c1d4a]; // (as main.ts CREW_PALETTE)
export const CREW_NAMES = ["Mia", "Dad", "Grandma", "Theo", "Ada", "Juno", "Pip", "Rook"];
/** Where crew stand in the lobby (in the hold). */
const LOBBY_SPOTS = [[760, 560], [940, 540], [960, 720], [760, 680], [840, 840], [940, 860], [1010, 700], [730, 600]];

export function emptyStats(): CrewStats {
  const power = {} as Record<PowerKind, number>;
  for (const k of POWER_KINDS) power[k] = 0;
  return { power, beads: 0, activeTime: 0, busyTime: 0, idleNow: 0, longestIdle: 0, kills: 0, repairs: 0, served: 0, catches: 0, clutches: 0 };
}

export function makeCrew(id: number, spec: CrewSpec): Crew {
  const [lx, ly] = LOBBY_SPOTS[id % LOBBY_SPOTS.length];
  const at = nearestWalkable(lx, ly);
  return {
    id, name: spec.name, color: spec.color, control: spec.control, botLevel: spec.botLevel ?? null,
    x: at.x, y: at.y, facing: -Math.PI / 2, walking: false, carrying: null, carryCell: null, station: null, job: null,
    working: false, hop: 0, hopV: 0, sinceShout: 99, btnPrev: false, btnHeld: 0, tookThisPress: false,
    pointer: { x: 0.5, y: 0.5 }, stats: emptyStats(),
  };
}

export interface NewGameOptions extends Partial<GameOptions> {
  seed: number;
  crew: CrewSpec[];
}

/** A fresh game in the lobby. Add crew with `addCrew` (lobby only) or pass them here. */
export function newGame(o: NewGameOptions): GameState {
  const stations = {} as Record<StationId, Station>;
  for (const id of STATION_IDS) {
    stations[id] = { id, ...STATION_AT[id], heat: 0, hot: false, user: null, progress: 0, shorted: false };
  }
  const sockets = {} as Record<SocketId, Socket>;
  for (const id of SOCKET_IDS) {
    const r = SOCKETS[id].rect;
    sockets[id] = { id, x: (r[0] + r[2]) / 2, y: (r[1] + r[3]) / 2, cell: null };
  }
  // Two cells on the wreck: one in Guns, one in Lamps.
  const cells: Cell[] = (["guns", "lamps"] as SocketId[]).map((s, i) => {
    sockets[s].cell = i;
    return { id: i, socket: s, carriedBy: null, x: sockets[s].x, y: sockets[s].y, dark: false };
  });

  const s: GameState = {
    version: 1, seed: o.seed, rng: seedRng(o.seed), tick: 0, time: 0, phase: "lobby", phaseTime: 0, nextId: 10,
    crew: [], stations, sockets, cells, items: [], parts: new Array(T.partSlots).fill(null),
    ship: {
      hull: T.startHull, maxHull: T.startHull, fuel: T.startFuel, scrap: T.startScrap, vx: 0, drift: 0, cruise: 0,
      steer: 0, burning: false, crates: 1, heavyCrates: 0,
      gun: { yaw: -Math.PI / 2, ammo: T.ammoPerBox, maxAmmo: T.ammoPerBox, cooldown: 0, fired: false, want: -Math.PI / 2, trigger: false },
      needle: 0.1, needleHot: 0, shield: 1, sight: T.sight, streak: 0, furnace: 0,
    },
    core: { bank: [], sinceSurge: 0, autoAt: T.autoSurge, cap: T.coreCap },
    beads: [], surge: null, jump: { gauge: 0, target: 1, full: false }, devourer: { timeLeft: 0, total: 0 },
    stop: null, enemies: [], shots: [], rocks: [], dock: null, flotsam: [], damage: [], passengers: [], moth: null,
    map: { nodes: [], current: -1, visited: [] }, shop: null, fork: null,
    director: { nextIn: 4, hotTarget: 3, hotNow: 0, passengersLeft: 0, rockIn: 1, flotsamIn: 5 },
    events: [],
    log: {
      stopsCleared: 0, biggestSurge: 0, surges: 0, surges3: 0, hitsTaken: 0, damageTaken: 0, damageBy: { shot: 0, rock: 0, gnaw: 0, moth: 0, fire: 0, breach: 0, bite: 0 }, bites: 0, biteDamage: 0,
      kills: 0, firesOut: 0, breachesWelded: 0, shortsFixed: 0, passengersServed: 0, catches: 0, clutches: 0, prised: 0, scrapEarned: 0, overcharges: [],
      bought: [], offered: [], hotSamples: [], endedAt: null, endReason: "", time: 0, actionTime: 0,
    },
    startHold: 0,
    opts: { legendaries: o.legendaries ?? false, cozy: o.cozy ?? false },
  };
  s.map = makeMap(s);
  for (const spec of o.crew) addCrew(s, spec);
  return s;
}

/** Add a crew member (lobby only; up to 8). Returns the new crew index, or -1. */
export function addCrew(s: GameState, spec: Partial<CrewSpec> = {}): number {
  if (s.phase !== "lobby" || s.crew.length >= 8) return -1;
  const id = s.crew.length;
  s.crew.push(makeCrew(id, {
    name: spec.name ?? CREW_NAMES[id], color: spec.color ?? CREW_COLORS[id],
    control: spec.control ?? "human", botLevel: spec.botLevel,
  }));
  return id;
}

/** Hand a crew member to a bot (phone dropped) or back to a person. Keeps character and color. */
export function setControl(s: GameState, crew: number, control: "human" | "bot", botLevel?: Crew["botLevel"]) {
  const c = s.crew[crew];
  if (!c) return;
  c.control = control;
  if (botLevel !== undefined) c.botLevel = botLevel;
}

/** A use area's stand spot, for bots and tests. */
export const spotOf = (id: keyof typeof USE) => USE[id].spot;
