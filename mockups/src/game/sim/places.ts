// Star systems and the places in them (redesign §2), WORLD FRAME. Each system is a stretch of the
// journey generated from the seed: a winding route up the screen to the jump beacon, places beside
// it (detours you take or skip), planets, scenery. Every place has simple mechanical rules, gives
// power and/or scrap, and has a clear "done" (see Place in types.ts). The Devourer's front sweeps
// up the route from behind at a steady pace and eats what it reaches.

import { thingsOf } from "./build.ts";
import { spawnPiece } from "./ferry.ts";
import { addBead } from "./power.ts";
import { SHIP_CENTER, TILE, clearOfHull, hullGap, toShip, toWorld } from "./grid.ts";
import { chance, int, pick, range, shuffle } from "./rng.ts";
import { BIOMES } from "./variety.ts";
import { missionPlaces, missionStep, missionWorth, openMission, podHolds } from "./missions.ts";
import { besideRoute, makeRoute, onRoute, routeAt } from "./route.ts";
import { spawnRaider } from "./threats.ts";
import { T } from "./tuning.ts";
import type { ConditionKind, GameState, Giant, MapNode, Place, PlaceKind, PowerKind, Scenery, Setpiece, SetpieceKind, StarSystem, SystemKind, Thing } from "./types.ts";

/**
 * Which places a system holds, by its kind and number (1-based): 4-5 places to visit, well
 * spread out, the first always an easy scrap cloud near where you arrive; plus 2-3 planets
 * (landmarks and passengers' stops). Pirates never in system 1. The run's flavour makes some
 * kinds more common or rarer, and the system's condition adds its own (a whale pod, a convoy...).
 */
function placeList(s: GameState, kind: SystemKind, index: number, cond: ConditionKind, quiet = false): PlaceKind[] {
  const L: PlaceKind[] = ["planet", "planet"];
  if (chance(s, 0.4)) L.push("planet");
  const either = (a: PlaceKind, b: PlaceKind) => (chance(s, 0.5) ? a : b);
  const odd = either("rock", "comet");
  const other: PlaceKind = odd === "rock" ? "comet" : "rock";
  switch (kind) {
    case "calm":
      L.push("pod", "whale", odd);
      if (chance(s, 0.5)) L.push(index >= 2 && chance(s, 0.4) ? "nebula" : other);
      break;
    case "pirate":
      L.push("pod", "pirates", odd);
      if (chance(s, 0.6)) L.push("trader");
      break;
    case "nebula":
      L.push("nebula", "whale", "pod");
      if (chance(s, 0.5)) L.push(either("trader", odd));
      break;
    case "boss":
      // (Nothing else big and alive in Mother Moth's sky: she's the only thing to look at.)
      L.push("pod", odd);
      break;
    case "port":
      break;
  }
  const fl = s.run.flavour;
  if (kind !== "boss") {
    // The run's flavour: more of its common kinds, fewer of its rare ones.
    for (const k of fl.common) if (chance(s, 0.6) && !(k === "pirates" && index === 1)) L.push(k);
    for (const k of fl.rare) { const i = L.indexOf(k); if (i >= 0 && chance(s, 0.6) && !(k === "pirates" && index === 2)) L.splice(i, 1); }
  }
  // The condition's own.
  const n = (k: PlaceKind) => L.filter((x) => x === k).length;
  const boss = kind === "boss";
  switch (cond) {
    case "whales": while (!boss && n("whale") < 3) L.push("whale"); break;
    case "convoy": while (n("trader") < (boss ? 1 : 2)) L.push("trader"); break;
    case "pirates": if (!boss && index >= 2) L.push("pirates"); break;
    case "graveyard": L.push("cloud"); break;
    default: break;
  }
  // Most stretches have one threat that comes at you: pirates who come out to meet you. (Always
  // in system 2; never in system 1 or a quiet stretch.)
  if (quiet || index === 1) return L.filter((k) => k !== "pirates");
  if (!boss && !L.includes("pirates") && (index === 2 || chance(s, 0.6))) L.push("pirates");
  return L;
}

const SIZE: Record<PlaceKind, () => number> = {
  cloud: () => T.cloudR, rock: () => T.rockR, pod: () => T.podR, trader: () => T.traderR, comet: () => 55, whale: () => T.whaleR,
  pirates: () => 300, nebula: () => T.nebulaR, planet: () => 0,
};

export { BIOMES };

/**
 * Make the system for a map node: a STRETCH OF THE JOURNEY. A long route up the screen (you enter
 * at the bottom, the jump beacon is at the top), places to the left and right of it as detours
 * (the first an easy scrap cloud just ahead), planets (passengers' stops) further out, scenery
 * sliding past beyond, and the Devourer coming up from behind. The node says what it's like: its
 * condition, set-piece, route shape and biome (map.ts, variety.ts).
 */
export function makeSystem(s: GameState, node: MapNode, index: number): StarSystem {
  const boss = node.system === "boss";
  const L = boss ? T.bossRoute : T.routeLen[index] ?? T.routeLen[2];
  const w = T.sysW, h = L + 2 * T.routeEnds;
  const cx = w / 2;
  const start = { x: cx, y: h - T.routeEnds };
  const cond: ConditionKind = node.condition ?? "clear";
  const spKind: SetpieceKind = boss ? "moth" : node.setpiece ?? "none";
  const route = makeRoute(s, start, L, cx, node.shape ?? "winding");
  const R = { route };
  const end = route.pts[route.pts.length - 1];
  const nx = 0, ny = -1; // the front sweeps up the route
  const side0 = chance(s, 0.5) ? 1 : -1;
  // The star: far off to one side (scenery you pass; never in the way).
  const star = { x: cx + side0 * (T.routeWidth / 2 + T.routeSway + T.starR + 1400), y: h * range(s, 0.35, 0.65), r: T.starR };
  const places: Place[] = [];
  const giants: Giant[] = [];
  const setpiece: Setpiece = {
    kind: spKind, place: -1, from: 0, to: 0, x: start.x, y: start.y, reached: spKind === "moth",
    r: 0, count: 0, caught: 0, progress: 0, state: "waiting", goal: false, needsYou: false, look: 0,
    wreck: "none", angle: 0, crate: "salvage", module: "deck",
  };
  /** Route stretches the other places keep out of (a canyon, an island). */
  const avoid: [number, number][] = [];
  const giant = (d: number, lat: number, r: number) => {
    const p = besideRoute(R, d, lat);
    giants.push({ id: s.nextId++, x: p.x, y: p.y, r, look: int(s, 0, 0x7fffffff) });
  };
  // The easy first place: a scrap cloud a short hop ahead, just off the route.
  {
    const p = besideRoute(R, range(s, T.firstPlace[0], T.firstPlace[1]), side0 * range(s, 250, 550));
    places.push(newPlace(s, "cloud", p.x, p.y, T.cloudR));
  }
  // THE SET-PIECE first (the other places keep clear of it).
  switch (spKind) {
    case "canyon": {
      const d0 = range(s, 0.36, 0.48) * L, d1 = d0 + T.canyonLen;
      // (Wide enough for the ship as it is now: it grows over a run.)
      const cols = s.hull.rows.flatMap((r) => [...r].flatMap((ch, tx) => (ch === " " ? [] : [tx])));
      const width = Math.max(T.canyonWidth, (Math.max(...cols) - Math.min(...cols) + 1) * TILE + T.canyonRoom);
      route.narrow.push({ from: d0, to: d1, width });
      for (let d = d0 - 250; d <= d1 + 250; d += range(s, 430, 560)) {
        for (const sd of [-1, 1]) {
          const r = range(s, T.giantR[0], T.giantR[1]);
          giant(d + range(s, -80, 80), sd * (width / 2 + r * 0.82), r);
        }
      }
      // (On a bend a rock can land across the lane further on, and wedge the ship between two:
      // each is moved out to its full distance from the whole lane.)
      for (const g of giants) for (let i = 0; i < 4; i++) {
        const at = onRoute(R, g.x, g.y), need = width / 2 + g.r * 0.82, dd = Math.hypot(g.x - at.x, g.y - at.y);
        if (dd >= need - 1 || dd < 1) break;
        g.x = at.x + ((g.x - at.x) / dd) * need; g.y = at.y + ((g.y - at.y) / dd) * need;
      }
      // Junk caught between the walls.
      for (let i = 0, n = int(s, 5, 8); i < n; i++) {
        const p = besideRoute(R, range(s, d0 + 200, d1 - 200), range(s, -1, 1) * T.canyonWidth * 0.3);
        spawnPiece(s, chance(s, 0.4) ? "salvage" : "scrap", p.x, p.y, range(s, -5, 5), range(s, -5, 5), -1);
      }
      setpiece.from = d0; setpiece.to = d1;
      avoid.push([d0 - 700, d1 + 700]);
      break;
    }
    case "island": {
      const d = range(s, 0.42, 0.6) * L, r = range(s, T.islandR[0], T.islandR[1]);
      giant(d, 0, r);
      // A scrap cloud tucked in behind it, on one side.
      const sd = chance(s, 0.5) ? 1 : -1;
      const p = besideRoute(R, d + r * 0.4, sd * (r + T.cloudR + 160));
      places.push(newPlace(s, "cloud", p.x, p.y, T.cloudR));
      setpiece.from = d - r; setpiece.to = d + r;
      avoid.push([d - r - 800, d + r + 800]);
      break;
    }
    case "derelict": {
      const d = range(s, 0.45, 0.65) * L, sd = chance(s, 0.5) ? 1 : -1;
      const p = besideRoute(R, d, sd * range(s, 1350, 1500));
      const w = pick(s, ["freighter", "liner", "miner", "warship"] as const);
      setpiece.wreck = w;
      setpiece.r = Math.round(T.derelictR * { freighter: 1.1, liner: 1, miner: 0.85, warship: 0.95 }[w]);
      setpiece.crate = w === "freighter" ? "salvage" : w === "miner" ? "ore" : "loot";
      setpiece.module = w === "freighter" ? "hold" : w === "liner" ? "lounge" : w === "miner" ? "hatchBay" : "gunBay";
      setpiece.angle = range(s, 0, Math.PI * 2);
      setpiece.count = T.derelictCrates + Math.min(5, s.crew.length); setpiece.look = int(s, 1, 0x7fffffff);
      setpiece.from = d - 600; setpiece.to = d + 600; setpiece.x = p.x; setpiece.y = p.y;
      avoid.push([d - 900, d + 900]);
      break;
    }
    case "leviathan": {
      const d = range(s, 0.3, 0.45) * L, sd = chance(s, 0.5) ? 1 : -1;
      const lat = sd * range(s, 950, 1150);
      const p = besideRoute(R, d, lat);
      const pl = newPlace(s, "whale", p.x, p.y, T.leviathanR);
      pl.orbit = d; pl.orbitRx = lat;
      places.push(pl);
      setpiece.place = pl.id; setpiece.from = d - 800; setpiece.to = d + 800;
      break;
    }
    default: break;
  }
  if (setpiece.to > 0 && spKind !== "derelict") { const m = routeAt(R, (setpiece.from + setpiece.to) / 2); setpiece.x = m.x; setpiece.y = m.y; }
  const pl0 = places.find((p) => p.id === setpiece.place);
  if (pl0) { setpiece.x = pl0.x; setpiece.y = pl0.y; }

  const kinds = placeList(s, node.system, index, cond, node.quiet);
  missionPlaces(s, node.mission, kinds);
  const others = shuffle(s, kinds.filter((k) => k !== "planet"));
  // The rest, spread along the route, alternating sides (out of the set-piece's stretch).
  const clearOf = (d: number) => {
    for (const [a, b] of avoid) if (d > a && d < b) return (d - a < b - d && a > 0.2 * L) || b > 0.93 * L ? a : b;
    return d;
  };
  others.forEach((kind, i) => {
    const r = SIZE[kind]();
    const frac0 = T.placeSpan[0] + (T.placeSpan[1] - T.placeSpan[0]) * (i + 0.5) / others.length + range(s, -0.03, 0.03);
    const side = (i % 2 === 0 ? -side0 : side0);
    // (Pirates wait further along, out of reach of the start.)
    const frac = kind === "pirates" ? Math.max(frac0, 0.5) : frac0;
    const lat = kind === "rock" && node.mission?.kind === "mine" ? range(s, T.mineOffset[0], T.mineOffset[1]) : kind === "nebula" ? range(s, 0, 500) : kind === "whale" ? range(s, T.whaleLane[0], T.whaleLane[1]) : kind === "comet" ? 0
      : kind === "pirates" ? range(s, 1200, 1500) : range(s, T.sideOffset[0], T.sideOffset[1]);
    const d = clearOf(frac * L);
    const p = besideRoute(R, d, side * lat);
    const pl = newPlace(s, kind, p.x, p.y, r);
    pl.orbit = d; pl.orbitRx = side * lat;
    places.push(pl);
  });
  // Conditions that gather places together: a whale pod swims side by side, a convoy in a line.
  const group = (k: PlaceKind, step: number, latStep: number) => {
    const g = places.filter((p) => p.kind === k && p.id !== setpiece.place);
    for (let i = 1; i < g.length; i++) {
      g[i].orbit = Math.max(300, g[0].orbit - step * i);
      g[i].orbitRx = g[0].orbitRx + Math.sign(g[0].orbitRx || 1) * latStep * (i % 2 ? 1 : -1) * Math.ceil(i / 2);
      const p = besideRoute(R, g[i].orbit, g[i].orbitRx);
      g[i].x = p.x; g[i].y = p.y;
    }
  };
  // (A whale's long body reaches 1.35 x its radius: they swim well apart, never overlapping.)
  if (cond === "whales") group("whale", Math.round(2 * T.whaleR * 1.35 + 160), 0);
  if (cond === "convoy") group("trader", 650, 0);
  // Planets (passengers' stops): out to the sides, clear of the places and the giants.
  for (let n = kinds.filter((k) => k === "planet").length; n > 0; n--) {
    const r = range(s, T.planetR[0], T.planetR[1]);
    let x = 0, y = 0;
    for (let tries = 0; tries < 80; tries++) {
      const p = besideRoute(R, range(s, 0.3, 0.97) * L, (chance(s, 0.5) ? 1 : -1) * range(s, T.planetLane[0], T.planetLane[1]));
      x = p.x; y = p.y;
      const room = 350 * Math.max(0.3, 1 - tries / 80);
      if (places.every((q) => Math.hypot(q.x - x, q.y - y) - q.r - r > (q.kind === "nebula" ? 0 : room)) && Math.hypot(x - start.x, y - start.y) > 1600
        && giants.every((g) => Math.hypot(g.x - x, g.y - y) > g.r + r + room)
        && (setpiece.kind !== "derelict" || Math.hypot(setpiece.x - x, setpiece.y - y) > setpiece.r + r + room)) break;
    }
    places.push(newPlace(s, "planet", x, y, r));
  }
  const sys: StarSystem = {
    w, h, kind: node.system, star, places, front: { nx, ny, edge: 0, speed: 0 }, start, nearSaid: false, goal: -1, goalFor: "none",
    route, beacon: { x: end.x, y: end.y, r: T.beaconR }, progress: 0, ahead: { x: 0, y: -1 }, atBeacon: false, leverOpen: false,
    biome: node.biome ?? s.run.flavour.biomes[(index - 1) % 4], look: int(s, 0, 0x7fffffff), scenery: makeScenery(s, R, L, cond === "graveyard"),
    hazards: [], fields: [], hazardNext: 0, waves: [], happening: null,
    condition: cond, setpiece, giants, storms: [], condIn: 4, driftIn: 3, driftSide: 0,
  };
  // Ion storms: cells drifting across the route.
  if (cond === "ionStorm") {
    for (const f of [0.28, 0.55, 0.8]) {
      const sd = chance(s, 0.5) ? 1 : -1;
      const p = besideRoute(R, f * L + range(s, -300, 300), sd * range(s, 900, 1700));
      const at = routeAt(R, f * L), sp = range(s, T.stormSpeed[0], T.stormSpeed[1]);
      // Across the route, toward the other side.
      sys.storms.push({ id: s.nextId++, x: p.x, y: p.y, r: range(s, T.stormR[0], T.stormR[1]), vx: at.ty * sd * sp, vy: -at.tx * sd * sp, look: int(s, 0, 0x7fffffff) });
    }
  }
  // Pods point at a planet further on (away from the Devourer).
  const planets = places.filter((p) => p.kind === "planet");
  const proj = (p: { x: number; y: number }) => p.x * nx + p.y * ny;
  for (const p of places) {
    if (p.kind !== "pod" || !planets.length) continue;
    const ahead = planets.filter((q) => proj(q) > proj(p) + 600);
    p.dest = (ahead.length ? pick(s, ahead) : planets.reduce((a, b) => (proj(a) > proj(b) ? a : b))).id;
  }
  // Moving places: the comet loops across the route; the whale swims up it.
  for (const p of places) {
    if (p.kind === "comet") {
      p.home = { x: p.x, y: p.y };
      p.orbitRx = T.cometLoop[0]; p.orbitRy = T.cometLoop[1];
      p.orbit = range(s, 0, Math.PI * 2);
      p.count = p.hp = p.maxHp = Math.round(T.cometPieces * T.placeScale(s.crew.length));
    }
    if (MOVERS.includes(p.kind)) movePlace(sys, p, 0);
  }
  // Scrap clouds' pieces, ore rocks' HP, pirates' raiders.
  for (const p of places) {
    p.seed = int(s, 0, 0x7fffffff);
    if (p.kind === "cloud") {
      p.count = Math.round(int(s, T.cloudPieces[0], T.cloudPieces[1]) * T.placeScale(s.crew.length));
      // (In a graveyard the clouds are wreckage: some of it is salvage, cargo to haul.)
      const salvage = cond === "graveyard" ? 0.5 : 0.15;
      for (let i = 0; i < p.count; i++) {
        const a = range(s, 0, Math.PI * 2), d = Math.sqrt(range(s, 0, 1)) * p.r;
        spawnPiece(s, chance(s, salvage) ? "salvage" : "scrap", p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, range(s, -6, 6), range(s, -6, 6), p.id);
      }
    }
    if (p.kind === "rock") { p.hp = p.maxHp = Math.round(T.rockHp(index) * T.placeScale(s.crew.length) * (node.mission?.kind === "mine" ? T.mineSoft : 1)); }
    if (p.kind === "pirates") {
      p.home = { x: p.x, y: p.y };
      p.count = p.hp = p.maxHp = Math.max((index >= 3 ? 2 : int(s, 1, 2)) + (s.crew.length >= 5 ? 1 : 0), node.mission?.kind === "hunt" ? 2 : 0);
      for (let i = 0; i < p.count; i++) spawnRaider(s, p, i);
    }
    if (p.kind === "planet") p.look = int(s, 0, 7);
    if (p.kind === "pod") p.count = podHolds(s, node.mission);
  }
  return sys;
}

/** Scenery along the route: planets, moons, belts, stations and wrecks sliding past, out of reach. */
function makeScenery(s: GameState, R: Pick<StarSystem, "route">, L: number, graveyard = false): Scenery[] {
  const out: Scenery[] = [];
  // A derelict graveyard: dead ships just outside the lane, the whole way along.
  if (graveyard) for (let d = 300; d < L; d += range(s, 500, 800)) {
    // (Beyond where the ship's hull can reach from the lane's edge: never under it.)
    const r = range(s, 140, 320);
    const p = besideRoute(R, d, (chance(s, 0.5) ? 1 : -1) * (T.routeWidth / 2 + 850 + r + range(s, 0, 600)));
    out.push({ id: s.nextId++, kind: "wreck", x: p.x, y: p.y, r, angle: range(s, 0, Math.PI * 2), depth: range(s, 0, 0.06), look: int(s, 0, 0x7fffffff) });
  }
  const kinds: Scenery["kind"][] = ["planet", "moon", "moon", "belt", "station", "wreck", "planet"];
  for (let d = -800; d < L + 1200; d += T.sceneryEvery * range(s, 0.6, 1.4)) {
    const kind = pick(s, kinds);
    const side = chance(s, 0.5) ? 1 : -1;
    const r = kind === "planet" ? range(s, 300, 800) : kind === "moon" ? range(s, 70, 200) : kind === "belt" ? range(s, 1400, 2600)
      : kind === "station" ? range(s, 120, 240) : range(s, 80, 180);
    const depth = kind === "belt" ? range(s, 0.5, 0.8) : kind === "planet" ? range(s, 0.6, 0.95) : range(s, 0.25, 0.7);
    // Far enough out that, slid in by parallax (the view draws it at ship + (it - ship) x (1 -
    // 0.4 x depth)), it never shows under the hull wherever the ship is in the lane (critic v4 §6).
    const k = 1 - 0.4 * depth;
    const minLat = T.routeWidth / 2 + T.laneGive + (r + T.sceneryClear) / k;
    const lat = side * (minLat + range(s, 0, 1200));
    const p = besideRoute(R, d, kind === "belt" ? side * range(s, 0, 1500) : lat);
    out.push({
      id: s.nextId++, kind, x: p.x, y: p.y, r, angle: kind === "belt" ? range(s, -0.35, 0.35) : range(s, 0, Math.PI * 2),
      depth, look: int(s, 0, 0x7fffffff),
    });
  }
  return out;
}


function newPlace(s: GameState, kind: PlaceKind, x: number, y: number, r: number): Place {
  return {
    id: s.nextId++, kind, x, y, r, vel: { x: 0, y: 0 }, state: "waiting", progress: 0, hp: 0, maxHp: 0, count: 0, caught: 0,
    dest: -1, passenger: -1, home: { x, y }, orbit: 0, orbitRx: 0, orbitRy: 0, pacing: false, timer: 0, look: 0,
    goal: false, needsYou: false, seed: 0,
  };
}

/** How far a place's body reaches from its center (px): the whale's long body and the comet's
 *  head and coma are drawn bigger than `r`. Used to keep bodies off the ship's hull. */
export const bodyReach = (p: Place) => (p.kind === "whale" ? p.r * 1.35 : p.kind === "comet" ? p.r * 1.5 : p.kind === "pod" ? T.podBody : p.r);

/** Solid things a moving place must pass round (WORLD FRAME): giant rocks, the derelict, planets,
 *  ore rocks, the pirates' hideout, and (for whales) the other whales. */
function obstaclesFor(sys: StarSystem, p: Place): { x: number; y: number; r: number }[] {
  const out: { x: number; y: number; r: number }[] = sys.giants.map((g) => ({ x: g.x, y: g.y, r: g.r }));
  const sp = sys.setpiece;
  if (sp.kind === "derelict" && sp.state !== "eaten") out.push({ x: sp.x, y: sp.y, r: sp.r * 1.15 });
  for (const q of sys.places) {
    if (q === p || q.state === "eaten") continue;
    if (q.kind === "planet" || q.kind === "rock" || (q.kind === "pirates" && q.state !== "done")) out.push({ x: q.x, y: q.y, r: q.kind === "pirates" ? 260 : q.r });
    else if (p.kind === "whale" && q.kind === "whale") out.push({ x: q.x, y: q.y, r: bodyReach(q), id: q.id } as { x: number; y: number; r: number });
  }
  return out;
}

const SWING_GAP = 90;

/** Moving places swing out round solid things (eased, looking a little ahead: the swing nearest
 *  the one it has that clears them all), and as a last resort are pushed clear: nothing outside
 *  is ever drawn overlapping anything else. */
function steerClear(s: GameState, sys: StarSystem, p: Place, dt: number) {
  const reach = bodyReach(p);
  // (Whales keep clear of whales that came before them; the first ones swim on.)
  const obs = obstaclesFor(sys, p).filter((o) => !("id" in o) || (o as { id: number }).id < p.id);
  const near = obs.filter((o) => Math.hypot(o.x - p.x, o.y - p.y) < o.r + reach + 2600);
  if (p.kind === "whale" || p.kind === "pod" || p.kind === "trader") {
    if (s.tick % 6 === p.id % 6 || p.swingTo === undefined) {
      const cur = p.swing ?? 0;
      let want = 0;
      if (near.length) {
        // Where it'll be over the next few seconds (along the route, or across it for a pod).
        const dir = p.kind === "whale" ? (p.orbitRy || 1) : 1;
        const samples: [number, number][] = p.kind === "pod"
          ? [0, 1, 2, 3].map((k) => [p.orbit, p.orbitRx + (p.orbitRy || 1) * T.podDrift * k * 1.5])
          : [0, 1, 2, 3, 4, 5].map((k) => [p.orbit + dir * k * 220, p.orbitRx]);
        const clearAt = (w: number) => samples.every(([d, lat]) => {
          const q = besideRoute(sys, d, lat + w);
          return near.every((o) => Math.hypot(o.x - q.x, o.y - q.y) > o.r + reach + SWING_GAP);
        });
        // The swing nearest the current one (and then nearest none) that clears every sample.
        const base = Math.round(cur / 120) * 120;
        want = cur;
        if (!clearAt(cur)) {
          want = base;
          for (let k = 0; k <= 50; k++) {
            const a = base + k * 120, b = base - k * 120;
            const ok = (w: number) => Math.abs(w) <= 5000 && clearAt(w);
            if (ok(a) && ok(b)) { want = Math.abs(a) <= Math.abs(b) ? a : b; break; }
            if (ok(a)) { want = a; break; }
            if (ok(b)) { want = b; break; }
          }
        } else if (cur !== 0 && clearAt(0)) want = 0;
        else if (cur !== 0) {
          // Ease back toward the lane when it can.
          const back = cur - Math.sign(cur) * Math.min(Math.abs(cur), 120);
          if (clearAt(back)) want = back;
        }
      }
      p.swingTo = want;
      if (p.swing === undefined) p.swing = want;
    }
    const cur = p.swing ?? 0, to = p.swingTo ?? 0, stepMax = 420 * dt;
    p.swing = cur + Math.max(-stepMax, Math.min(stepMax, to - cur));
  }
  // Last resort: pushed clear (a few passes, for clusters).
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const o of near) {
      const dx = p.x - o.x, dy = p.y - o.y, dd = Math.hypot(dx, dy) || 1, need = o.r + reach + 20;
      if (dd < need) { p.x = o.x + (dx / dd) * need; p.y = o.y + (dy / dd) * need; moved = true; }
    }
    if (!moved) break;
  }
}

/** A moving place's path bends round the ship: it never swims through the hull. */
function keepOffHull(s: GameState, p: Place) {
  const q = toShip(s, p.x, p.y);
  const need = bodyReach(p) + T.hullClear;
  const c = clearOfHull(q.x, q.y, need);
  if (c.x === q.x && c.y === q.y) return;
  let w = toWorld(s, c.x, c.y);
  // (Squeezed between the ship and something solid: round the ship to the nearest spot clear of both.)
  const sys = s.system;
  if (sys) {
    const obs = obstaclesFor(sys, p);
    const free = (x: number, y: number) => obs.every((o) => Math.hypot(o.x - x, o.y - y) > o.r + bodyReach(p) + 20);
    if (!free(w.x, w.y)) {
      const dx = c.x - SHIP_CENTER.x, dy = c.y - SHIP_CENTER.y, r0 = Math.hypot(dx, dy) || 1, a0 = Math.atan2(dy, dx);
      search: for (let k = 0; k <= 12; k++) for (let j = 0; j <= 20; j++) for (const sg of j ? [1, -1] : [1]) {
        const a = a0 + sg * j * 0.16, r = r0 + k * 90;
        const x = SHIP_CENTER.x + Math.cos(a) * r, y = SHIP_CENTER.y + Math.sin(a) * r;
        if (hullGap(x, y).d < need) continue;
        const ww = toWorld(s, x, y);
        if (free(ww.x, ww.y)) { w = ww; break search; }
      }
    }
  }
  p.x = w.x; p.y = w.y;
}

const MOVERS: PlaceKind[] = ["comet", "whale", "pod", "trader"];

/** Pacing a whale: how far from its middle the ship's middle must be (px), min and max (bigger whales, further out). */
export const paceRange = (p: Place): [number, number] => {
  const k = Math.max(1, p.r / T.whaleR);
  return [T.whalePace[0] * k, T.whalePace[1] * k];
};
/** Is this place the system's set-piece? */
export const isSetpiece = (s: GameState, p: Place) => s.system?.setpiece.place === p.id;

/**
 * Comets loop across the route; whales swim up it (at their speed, keeping to their lane); pods
 * drift slowly across it (side to side); traders sail on up it, a little slower than you cruise,
 * so you catch them up and match their speed to dock.
 */
function movePlace(sys: Pick<StarSystem, "route">, p: Place, dt: number) {
  if (p.kind === "pod" || p.kind === "trader") {
    if (p.state === "done") { p.vel = { x: 0, y: 0 }; return; }
    if (p.kind === "pod") {
      if (p.orbitRy === 0) p.orbitRy = p.orbitRx > 0 ? -1 : 1;
      p.orbitRx += T.podDrift * dt * p.orbitRy;
      if (Math.abs(p.orbitRx) > T.podSwing) { p.orbitRx = Math.sign(p.orbitRx) * T.podSwing; p.orbitRy = -p.orbitRy; }
    } else p.orbit = Math.min(sys.route.length - 500, p.orbit + T.traderSpeed * dt);
    const at = besideRoute(sys, p.orbit, p.orbitRx + (p.swing ?? 0)), r = routeAt(sys, p.orbit);
    p.vel = p.kind === "pod" ? { x: -r.ty * T.podDrift * p.orbitRy, y: r.tx * T.podDrift * p.orbitRy }
      : { x: r.tx * T.traderSpeed, y: r.ty * T.traderSpeed };
    if (dt > 0) { p.x = at.x; p.y = at.y; }
    return;
  }
  if (p.kind === "whale") {
    // Up the route; at its end it turns and swims back down (orbitRy: +1 up, -1 down).
    if (p.orbitRy === 0) p.orbitRy = 1;
    p.orbit += T.whaleSpeed * dt * p.orbitRy;
    if (p.orbit >= sys.route.length - 200) { p.orbit = sys.route.length - 200; p.orbitRy = -1; }
    if (p.orbit <= 0) { p.orbit = 0; p.orbitRy = 1; }
    const at = besideRoute(sys, p.orbit, p.orbitRx + (p.swing ?? 0));
    const r = routeAt(sys, p.orbit);
    p.vel = { x: r.tx * T.whaleSpeed * p.orbitRy, y: r.ty * T.whaleSpeed * p.orbitRy };
    p.x = at.x; p.y = at.y;
    return;
  }
  const speed = T.cometSpeed;
  const rAvg = (p.orbitRx + p.orbitRy) / 2;
  p.orbit += (speed / rAvg) * dt;
  const x = p.home.x + Math.cos(p.orbit) * p.orbitRx, y = p.home.y + Math.sin(p.orbit) * p.orbitRy;
  p.vel = { x: -Math.sin(p.orbit) * p.orbitRx * (speed / rAvg), y: Math.cos(p.orbit) * p.orbitRy * (speed / rAvg) };
  p.x = x; p.y = y;
}

/** The kind of power finishing a place makes. */
const PLACE_POWER: Partial<Record<PlaceKind, PowerKind>> = {
  cloud: "catch", comet: "catch", rock: "hit", pirates: "hit", pod: "delivery", trader: "delivery", whale: "tune", nebula: "tune",
};

/** Something started at a place (for the TV and sound). */
export function markActive(s: GameState, p: Place) {
  if (p.state === "waiting") p.state = "active";
  s.events.push({ type: "placeActive", place: p.id, kind: p.kind });
}

/** A place is done: its scrap, a cheer, and the logbook. */
export function finishPlace(s: GameState, p: Place) {
  if (p.state === "done" || p.state === "eaten") return;
  p.state = "done";
  p.progress = 1;
  p.pacing = false;
  const scrap = T.placeScrap[p.kind] + (p.kind === "whale" && isSetpiece(s, p) ? T.leviathanScrap : 0);
  s.ship.scrap += scrap;
  s.log.scrapEarned += scrap;
  s.log.placesDone++;
  const sl = s.log.systems[s.log.systems.length - 1];
  if (sl) { sl.done[p.kind] = (sl.done[p.kind] ?? 0) + 1; sl.scrap += scrap; if (isSetpiece(s, p)) sl.setpieceDone = true; }
  const kind = PLACE_POWER[p.kind];
  const helm = s.things.find((t) => t.kind === "helm");
  if (kind) addBead(s, kind, helm?.user ?? -1, helm?.x ?? 880, helm?.y ?? 300, T.placePower);
  s.events.push({ type: "placeDone", place: p.id, kind: p.kind, x: p.x, y: p.y, scrap });
  if (p.caught >= T.bigHaul) s.events.push({ type: "bigHaul", place: p.id, kind: p.kind, count: p.caught, x: p.x, y: p.y });
  if (p.kind === "trader") s.boxes = s.boxes.filter((b) => b.trader !== p.id || b.state === "owned");
  // Pirates beaten: salvage from their ship.
  if (p.kind === "pirates") { s.ship.scrap += T.salvageScrap; s.log.scrapEarned += T.salvageScrap; }
}


/** Behind the Devourer's front? (WORLD FRAME point.) */
export const eaten = (sys: StarSystem, x: number, y: number) => x * sys.front.nx + y * sys.front.ny < sys.front.edge;

/** A new system: its moving places settle clear of everything solid (and the hull) before the
 *  first frame is drawn. */
export function settlePlaces(s: GameState) {
  const sys = s.system;
  if (!sys) return;
  for (const p of sys.places) {
    if (!MOVERS.includes(p.kind)) continue;
    movePlace(sys, p, 0); steerClear(s, sys, p, 0);
    if (p.kind === "whale") movePlace(sys, p, 0);
    steerClear(s, sys, p, 0); keepOffHull(s, p);
  }
}

/** Each tick in a system: moving places, the front eating what it reaches, and the places' rules. */
export function updatePlaces(s: GameState, dt: number) {
  const sys = s.system;
  if (!sys) return;
  const ship = s.ship;
  ship.inNebula = false;
  const helm = s.things.find((t) => t.kind === "helm");
  const pilot = helm?.user ?? -1;
  // Wreck scenery near the lane drifts aside as the ship comes by (where it's drawn, with its
  // parallax, never overlaps the hull).
  for (const w of sys.scenery) {
    if (w.kind !== "wreck") continue;
    const k = 1 - w.depth;
    const ax = ship.pos.x + (w.x - ship.pos.x) * k, ay = ship.pos.y + (w.y - ship.pos.y) * k;
    if (Math.hypot(ax - ship.pos.x, ay - ship.pos.y) > 3000) continue;
    const q = toShip(s, ax, ay), c = clearOfHull(q.x, q.y, w.r + T.hullClear);
    if (c.x === q.x && c.y === q.y) continue;
    const a = toWorld(s, c.x, c.y);
    w.x = ship.pos.x + (a.x - ship.pos.x) / Math.max(0.05, k); w.y = ship.pos.y + (a.y - ship.pos.y) / Math.max(0.05, k);
  }
  for (const p of sys.places) {
    if (MOVERS.includes(p.kind) && p.state !== "eaten") { movePlace(sys, p, dt); steerClear(s, sys, p, dt); keepOffHull(s, p); }
    if (p.state === "done" || p.state === "eaten") {
      if (p.kind === "nebula" && Math.hypot(p.x - ship.pos.x, p.y - ship.pos.y) < p.r) ship.inNebula = true;
      continue;
    }
    // (A pod whose passengers are aboard is empty: it's finished by dropping them off, not eaten.)
    if (eaten(sys, p.x, p.y) && !(p.kind === "pod" && p.state === "active")) {
      p.state = "eaten";
      p.pacing = false;
      s.flotsam = s.flotsam.filter((f) => f.place !== p.id);
      s.enemies = s.enemies.filter((e) => e.place !== p.id);
      if (p.kind === "trader") s.boxes = s.boxes.filter((b) => b.trader !== p.id || b.state === "owned");
      s.events.push({ type: "placeEaten", place: p.id, kind: p.kind });
      continue;
    }
    const d = Math.hypot(p.x - ship.pos.x, p.y - ship.pos.y);
    p.timer += dt;
    switch (p.kind) {
      case "cloud": {
        // Half caught and the rest scattered away from it: done (stragglers drift on as junk).
        if (p.progress >= 0.5 && !s.flotsam.some((f) => f.place === p.id && Math.hypot(f.x - p.x, f.y - p.y) < p.r + 450)) {
          for (const f of s.flotsam) if (f.place === p.id) { f.place = -1; f.life = Math.min(f.life, T.junkLife); }
          finishPlace(s, p);
        }
        break;
      }
      case "comet": {
        // Near the ship it sheds sparks along its tail (they drift on with some of its speed).
        if (p.count > 0 && d < T.cometActiveRange && p.timer >= T.cometEmit) {
          p.timer = 0;
          p.count--; p.hp = p.count;
          const sp = Math.hypot(p.vel.x, p.vel.y) || 1;
          const bx = -p.vel.x / sp, by = -p.vel.y / sp;
          spawnPiece(s, "spark", p.x + bx * 60 + range(s, -30, 30), p.y + by * 60 + range(s, -30, 30),
            p.vel.x * 0.55 + range(s, -20, 20), p.vel.y * 0.55 + range(s, -20, 20), p.id, T.cometPieceLife);
          if (p.state === "waiting") markActive(s, p);
        }
        p.progress = 1 - p.count / Math.max(1, p.maxHp);
        if (p.count <= 0 && !s.flotsam.some((f) => f.place === p.id)) finishPlace(s, p);
        break;
      }
      case "whale": {
        const rel = Math.hypot(ship.vel.x - p.vel.x, ship.vel.y - p.vel.y);
        // Alongside, keeping pace: near its speed (and actually moving with it, not parked).
        const [pace0, pace1] = paceRange(p);
        const pacing = d >= pace0 && d <= pace1 && rel < T.whalePaceSpeed
          && Math.hypot(ship.vel.x, ship.vel.y) >= Math.hypot(p.vel.x, p.vel.y) * 0.5;
        if (pacing && !p.pacing && p.state === "waiting") markActive(s, p);
        if (pacing !== p.pacing) p.timer = 0;
        p.pacing = pacing;
        if (pacing) {
          p.progress = Math.min(1, p.progress + dt / (T.whaleSong * (isSetpiece(s, p) ? T.leviathanSong : 1)));
          if (p.timer >= T.whaleTuneEvery) { p.timer = 0; addBead(s, "tune", pilot, helm?.x ?? 880, helm?.y ?? 300); }
          if (p.progress >= 1) {
            for (let i = 0; i < (isSetpiece(s, p) ? 6 : 3); i++) addBead(s, "tune", pilot, helm?.x ?? 880, helm?.y ?? 300);
            s.events.push({ type: "whaleSong", place: p.id, x: p.x, y: p.y });
            finishPlace(s, p);
          }
        } else p.progress = Math.max(0, p.progress - dt / 60);
        break;
      }
      case "nebula": {
        if (d < p.r) {
          ship.inNebula = true;
          if (p.state === "waiting") markActive(s, p);
          p.progress = Math.min(1, p.progress + dt / T.nebulaSoak);
          if (p.progress >= 1) {
            for (const k of ["tune", "catch", "tune"] as const) addBead(s, k, pilot, helm?.x ?? 880, helm?.y ?? 300);
            finishPlace(s, p);
          }
        }
        break;
      }
      case "trader": {
        // Docked and then flown off: the trader closes up.
        if (p.pacing && d > p.r + T.dockReach + 500) finishPlace(s, p);
        break;
      }
      case "pirates": {
        p.pacing = s.enemies.some((e) => e.place === p.id && e.mode === "chase");
        break;
      }
      default: break;
    }
  }
  // Sight: lamps let you see further, a nebula less far.
  ship.sight = (T.sight + T.lampSight * thingsOf(s, "lamp").filter((l) => l.powered).length + T.lampSight * 0.5 * thingsOf(s, "lamp").length)
    * (ship.inNebula ? T.nebulaSight : 1) * (ship.inStorm ? T.stormSight : 1);
}

/** The ore rock was hit by a shot from the ship: Hit power, chunks to catch, done when it breaks. */
export function hitRock(s: GameState, p: Place, by: number, wx: number, wy: number) {
  p.hp = Math.max(0, p.hp - 1);
  p.progress = 1 - p.hp / Math.max(1, p.maxHp);
  if (p.state === "waiting") markActive(s, p);
  const helmLike = s.things.find((t) => t.kind === "gun" && t.user === by) ?? s.things.find((t) => t.kind === "gun");
  addBead(s, "hit", by, helmLike?.ax ?? 880, helmLike?.ay ?? 300);
  s.events.push({ type: "enemyHit", id: p.id, x: wx, y: wy });
  const chunk = () => {
    const dx = s.ship.pos.x - p.x, dy = s.ship.pos.y - p.y, l = Math.hypot(dx, dy) || 1;
    const a = Math.atan2(dy, dx) + range(s, -0.5, 0.5);
    spawnPiece(s, "ore", p.x + Math.cos(a) * p.r, p.y + Math.sin(a) * p.r, (dx / l) * T.chunkSpeed + range(s, -15, 15), (dy / l) * T.chunkSpeed + range(s, -15, 15), p.id, 40);
  };
  if (p.hp > 0 && (p.maxHp - p.hp) % T.rockChunkEvery === 0) chunk();
  if (p.hp <= 0) {
    for (let i = 0; i < 3; i++) chunk();
    addBead(s, "hit", by, helmLike?.ax ?? 880, helmLike?.ay ?? 300, T.killBonus);
    s.events.push({ type: "kill", id: p.id, kind: "rock", x: p.x, y: p.y, by });
    missionStep(s, "mine", p.x, p.y);
    finishPlace(s, p);
  }
}

// ------------------------------------------------------------------ the goal (one at a time)

/** Seconds until the Devourer's front reaches a world point (negative: already dark). */
export function frontTime(sys: StarSystem, x: number, y: number) {
  return (x * sys.front.nx + y * sys.front.ny - sys.front.edge) / Math.max(1, sys.front.speed);
}

/** How much a place is worth heading for right now (0 = not worth it, or nothing to do there). */
export function placeWorth(s: GameState, p: Place): number {
  if (p.state === "done" || p.state === "eaten" || p.kind === "planet") return 0;
  const has = (k: string) => s.things.some((t) => t.kind === k);
  const v = T.goalWorth[p.kind];
  switch (p.kind) {
    case "cloud": return has("hatch") ? v : 0;
    case "comet": return has("hatch") && (p.count > 3 || s.flotsam.some((f) => f.place === p.id)) ? v : 0;
    // A pod whose passengers are aboard is finished by dropping them off (that goal comes first).
    case "pod": return has("hatch") && p.state === "waiting" && s.passengers.length < Math.max(2, s.crew.length) + (openMission(s, "rescue") ? 3 : 0) ? v : 0;
    case "rock": return has("gun") ? v : 0;
    case "pirates": return has("gun") && s.ship.hull > s.ship.maxHull * 0.35 ? v : 0;
    case "trader": {
      if (!has("hatch")) return 0;
      if (p.state === "waiting") return s.ship.scrap >= 3 || s.ship.hull < s.ship.maxHull * 0.8 ? v : 0;
      // Docked: worth staying a little while there's something you can afford.
      return p.timer < T.traderBrowse && s.boxes.some((b) => b.trader === p.id && b.state === "offered" && s.ship.scrap >= b.price) ? v + 2 : 0;
    }
    default: return v;
  }
}

/** A hatch that faces the derelict's side of the lane (it sits off the lane's edge: the ship can
 *  only come at it from inside the lane, so a hatch on the far wall can't reach it), or null. */
export function derelictHatch(s: GameState): Thing | null {
  const sys = s.system;
  if (!sys) return null;
  const sp = sys.setpiece, r = onRoute(sys, sp.x, sp.y), side = Math.sign(r.lat) || 1;
  let best: Thing | null = null, bv = 0.35;
  for (const h of s.things) {
    if (h.kind !== "hatch" || h.shorted) continue;
    const v = (Math.cos(h.facing) * -r.ty + Math.sin(h.facing) * r.tx) * side;
    if (v > bv) { bv = v; best = h; }
  }
  return best;
}

/** Is the ship at a place (inside its zone)? */
export const atPlace = (s: GameState, p: Place) => Math.hypot(p.x - s.ship.pos.x, p.y - s.ship.pos.y) < p.r + T.goalAt;

/**
 * Each tick in a system: the one goal (system.goal / goalFor, Place.goal / needsYou). In order:
 * a passenger who wants dropping off (their planet; if the dark is about to swallow it they'll
 * settle for the planet furthest ahead); the jump once the gauge is full (unless you're in the
 * middle of a place and it's not much over); pirates on your tail; else the best place you can
 * reach well before the front does (its worth, minus travel time, plus a bonus for the current
 * goal and for one already started, so it doesn't flip-flop). Nothing left and the dark close: run.
 */
export function updateGoal(s: GameState) {
  const sys = s.system;
  if (!sys) return;
  const ship = s.ship.pos;
  const travel = (p: { x: number; y: number }) => Math.hypot(p.x - ship.x, p.y - ship.y) / T.shipSpeed;
  const planets = sys.places.filter((p) => p.kind === "planet");
  // Passengers whose planet is (nearly) swallowed pick another.
  for (const ps of s.passengers) {
    const dest = sys.places.find((x) => x.id === ps.dest);
    if (dest && frontTime(sys, dest.x, dest.y) > travel(dest) + 5) continue;
    const ahead = planets.reduce<Place | null>((a, b) => (!a || frontTime(sys, b.x, b.y) > frontTime(sys, a.x, a.y) ? b : a), null);
    if (ahead && ahead.id !== ps.dest) { ps.dest = ahead.id; const pod = sys.places.find((x) => x.id === ps.pod); if (pod) pod.dest = ahead.id; }
  }
  const prev = sys.goal, prevFor = sys.goalFor;
  const sp = sys.setpiece, prevDer = sp.goal;
  // The derelict set-piece is a goal too (not a Place: it lives on the set-piece).
  const job = openMission(s);
  const derLive = sp.kind === "derelict" && (sp.state === "waiting" || sp.state === "active") && sp.caught < sp.count
    && derelictHatch(s) !== null;
  const atDer = derLive && Math.hypot(sp.x - ship.x, sp.y - ship.y) < sp.r + T.goalAt;
  const cur = sys.places.find((p) => p.id === prev) ?? null;
  let goal = -1, why: StarSystem["goalFor"] = "none";
  const drops = new Set(s.passengers.filter((p) => p.want !== null && p.mode === "seated")
    .map((p) => sys.places.find((x) => x.id === p.dest)).filter((x): x is Place => !!x && x.state !== "eaten"));
  const boss = s.stop?.system === "boss";
  const over = s.jump.gauge / Math.max(1, s.jump.target) - 1;
  // In the middle of something: at a place you've started, or a passenger's planet close by.
  const busyHere = (!!cur && ((prevFor === "visit" && atPlace(s, cur) && cur.state === "active" && placeWorth(s, cur) > 0)
    || (prevFor === "dropoff" && cur.state !== "eaten" && travel(cur) < 10))) || (prevDer && atDer && sp.state === "active");
  // The jump: full, and either well over, or time to make for the beacon, or nothing more ahead.
  const myD = onRoute(sys, ship.x, ship.y).d;
  const ahead = (p: { x: number; y: number }) => onRoute(sys, p.x, p.y).d >= myD - 300;
  const beaconSlack = frontTime(sys, sys.beacon.x, sys.beacon.y) - Math.hypot(sys.beacon.x - ship.x, sys.beacon.y - ship.y) / (T.shipSpeed * 0.7);
  const more = sys.places.some((p) => placeWorth(s, p) > 0 && ahead(p) && frontTime(sys, p.x, p.y) > travel(p) + T.goalSpare)
    || (derLive && ahead(sp) && frontTime(sys, sp.x, sp.y) > travel(sp) + T.goalSpare);
  let derGoal = false;
  // (Full for a while: off to the beacon, whatever else is about. No sitting about full.)
  const sl = s.log.systems[s.log.systems.length - 1];
  const fullFor = sl && sl.fullAt >= 0 && s.stop ? s.stop.t - sl.fullAt : 0;
  // (The mission still open: stay for it a while if there's time. On an outrun: go, as soon as it's full.)
  const stay = !!job && job.kind !== "outrun" && fullFor < T.missionLinger;
  if (s.jump.full && !boss && (job?.kind === "outrun" || beaconSlack < T.beaconSpare || (!busyHere && !more)
    || (!stay && (over >= 0.3 || fullFor >= T.fullLinger)))) why = "jump";
  if (why === "none" && goal < 0) {
    let bv = 0, isDrop = false;
    for (const p of sys.places) {
      // A passenger's planet competes with the places (taken in order along the route).
      const drop = drops.has(p);
      const v1 = drop ? T.dropWorth : placeWorth(s, p);
      if (v1 <= 0) continue;
      const v0 = v1 + (drop ? 0 : missionWorth(s, p));
      // (Against the clock: only what's on the way.)
      if (job?.kind === "outrun" && (!ahead(p) || travel(p) > 6)) continue;
      // Full already: only places on the way (extra charge, more scrap at the jump).
      if (s.jump.full && !boss && !ahead(p)) continue;
      const t = travel(p);
      const here = atPlace(s, p);
      if (frontTime(sys, p.x, p.y) < (here ? 0 : t) + T.goalSpare) continue;
      let v = v0 - t / T.goalTravel - (ahead(p) ? 0 : T.goalBehind);
      if (p.id === prev) v += T.goalStick;
      if (p.state === "active" && p.progress >= 0.15) v += T.goalActive; // well started (not just brushed past)
      if (v > bv || (v === bv && goal >= 0 && p.id < goal)) { bv = v; goal = p.id; isDrop = drop; }
    }
    if (derLive && !(s.jump.full && !boss && !ahead(sp)) && frontTime(sys, sp.x, sp.y) >= (atDer ? 0 : travel(sp)) + T.goalSpare) {
      let v = T.derelictWorth + (job?.kind === "salvage" ? T.missionGoal : 0) - travel(sp) / T.goalTravel - (ahead(sp) ? 0 : T.goalBehind);
      if (prevDer) v += T.goalStick;
      if (sp.state === "active" && sp.progress >= 0.15) v += T.goalActive;
      if (v > bv) { bv = v; goal = -1; isDrop = false; derGoal = true; }
    }
    // Passengers aboard and nothing else worth it: their planet anyway.
    if (goal < 0 && !derGoal && drops.size) { const d = [...drops].sort((a, b) => travel(a) - travel(b) || a.id - b.id)[0]; goal = d.id; isDrop = true; }
    if (goal >= 0 || derGoal) why = isDrop ? "dropoff" : "visit";
    else if (s.jump.full && !boss) why = "jump";
    else why = "run"; // nothing left to visit: on along the route, ahead of the dark
  }
  sys.goal = goal; sys.goalFor = why;
  sp.goal = derGoal; sp.needsYou = derGoal && !atDer;
  for (const p of sys.places) {
    p.goal = p.id === goal;
    p.needsYou = p.goal && !(why === "visit" ? atPlace(s, p) : Math.hypot(p.x - ship.x, p.y - ship.y) < p.r + T.dropReach + 300);
  }
  if (goal !== prev || why !== prevFor || derGoal !== prevDer) s.events.push({ type: "goal", place: goal, why });
}
