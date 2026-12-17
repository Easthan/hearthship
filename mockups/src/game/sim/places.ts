// Star systems and the places in them (redesign §2), WORLD FRAME. Each system is a stretch of the
// journey generated from the seed: a winding route up the screen to the jump beacon, places beside
// it (detours you take or skip), planets, scenery. Every place has simple mechanical rules, gives
// power and/or scrap, and has a clear "done" (see Place in types.ts). The Devourer's front sweeps
// up the route from behind at a steady pace and eats what it reaches.

import { onTraderSale, thingsOf } from "./build.ts";
import { spawnPiece } from "./ferry.ts";
import { addBead } from "./power.ts";
import { clearOfHull, toShip, toWorld } from "./grid.ts";
import { chance, int, pick, range, seedRng, shuffle } from "./rng.ts";
import { besideRoute, makeRoute, onRoute, routeAt } from "./route.ts";
import { salvageModule } from "./hull.ts";
import { spawnRaider } from "./threats.ts";
import { T } from "./tuning.ts";
import type { Biome, GameState, MapNode, ModuleKind, Place, PlaceKind, PowerKind, Scenery, StarSystem, SystemKind } from "./types.ts";

/**
 * Which places a system holds, by its kind and number (1-based): 4-5 places to visit, well
 * spread out, the first always an easy scrap cloud near where you arrive; plus 2-3 planets
 * (landmarks and passengers' stops). Pirates never in system 1.
 */
function placeList(s: GameState, kind: SystemKind, index: number): PlaceKind[] {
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
      L.push("whale", "pod", odd);
      break;
    case "port":
      break;
  }
  // System 2 always has one threat that comes at you: pirates who come out to meet you.
  if (index === 2 && !L.includes("pirates")) L.push("pirates");
  return index === 1 ? L.filter((k) => k !== "pirates") : L;
}

const SIZE: Record<PlaceKind, () => number> = {
  cloud: () => T.cloudR, rock: () => T.rockR, pod: () => T.podR, trader: () => T.traderR, comet: () => 55, whale: () => T.whaleR,
  pirates: () => 300, nebula: () => T.nebulaR, planet: () => 0,
};

export const BIOMES: readonly Biome[] = ["dustbelt", "icefield", "glowreef", "emberdrift"];

/**
 * Make the system for a map node: a STRETCH OF THE JOURNEY. A long route up the screen (you enter
 * at the bottom, the jump beacon is at the top), places to the left and right of it as detours
 * (the first an easy scrap cloud just ahead), planets (passengers' stops) further out, scenery
 * sliding past beyond, and the Devourer coming up from behind.
 */
export function makeSystem(s: GameState, node: MapNode, index: number): StarSystem {
  const boss = node.system === "boss";
  const L = boss ? T.bossRoute : T.routeLen[index] ?? T.routeLen[2];
  const w = T.sysW, h = L + 2 * T.routeEnds;
  const cx = w / 2;
  const start = { x: cx, y: h - T.routeEnds };
  const route = makeRoute(s, start, L, cx);
  const R = { route };
  const end = route.pts[route.pts.length - 1];
  const nx = 0, ny = -1; // the front sweeps up the route
  const side0 = chance(s, 0.5) ? 1 : -1;
  // The star: far off to one side (scenery you pass; never in the way).
  const star = { x: cx + side0 * (T.routeWidth / 2 + T.routeSway + T.starR + 1400), y: h * range(s, 0.35, 0.65), r: T.starR };
  const places: Place[] = [];
  // The easy first place: a scrap cloud a short hop ahead, just off the route.
  {
    const p = besideRoute(R, range(s, T.firstPlace[0], T.firstPlace[1]), side0 * range(s, 250, 550));
    places.push(newPlace(s, "cloud", p.x, p.y, T.cloudR));
  }
  const kinds = placeList(s, node.system, index);
  const others = shuffle(s, kinds.filter((k) => k !== "planet"));
  // The rest, spread along the route, alternating sides.
  others.forEach((kind, i) => {
    const r = SIZE[kind]();
    const frac0 = T.placeSpan[0] + (T.placeSpan[1] - T.placeSpan[0]) * (i + 0.5) / others.length + range(s, -0.03, 0.03);
    const side = (i % 2 === 0 ? -side0 : side0);
    // (Pirates wait further along, out of reach of the start.)
    const frac = kind === "pirates" ? Math.max(frac0, 0.5) : frac0;
    const lat = kind === "nebula" ? range(s, 0, 500) : kind === "whale" ? range(s, T.whaleLane[0], T.whaleLane[1]) : kind === "comet" ? 0
      : kind === "pirates" ? range(s, 1200, 1500) : range(s, T.sideOffset[0], T.sideOffset[1]);
    const p = besideRoute(R, frac * L, side * lat);
    const pl = newPlace(s, kind, p.x, p.y, r);
    pl.orbit = frac * L; pl.orbitRx = side * lat;
    places.push(pl);
  });
  // Planets (passengers' stops): out to the sides, clear of the places.
  for (let n = kinds.filter((k) => k === "planet").length; n > 0; n--) {
    const r = range(s, T.planetR[0], T.planetR[1]);
    let x = 0, y = 0;
    for (let tries = 0; tries < 80; tries++) {
      const p = besideRoute(R, range(s, 0.3, 0.97) * L, (chance(s, 0.5) ? 1 : -1) * range(s, T.planetLane[0], T.planetLane[1]));
      x = p.x; y = p.y;
      const room = 350 * Math.max(0.3, 1 - tries / 80);
      if (places.every((q) => Math.hypot(q.x - x, q.y - y) - q.r - r > (q.kind === "nebula" ? 0 : room)) && Math.hypot(x - start.x, y - start.y) > 1600) break;
    }
    places.push(newPlace(s, "planet", x, y, r));
  }
  const runBiome = seedRng(s.seed ^ 0xb10e) % BIOMES.length;
  const sys: StarSystem = {
    w, h, kind: node.system, star, places, front: { nx, ny, edge: 0, speed: 0 }, start, nearSaid: false, goal: -1, goalFor: "none",
    route, beacon: { x: end.x, y: end.y, r: T.beaconR }, progress: 0, ahead: { x: 0, y: -1 }, atBeacon: false, leverOpen: false,
    biome: BIOMES[(runBiome + index - 1) % BIOMES.length], look: int(s, 0, 0x7fffffff), scenery: makeScenery(s, R, L),
    hazards: [], hazardNext: 0,
  };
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
      for (let i = 0; i < p.count; i++) {
        const a = range(s, 0, Math.PI * 2), d = Math.sqrt(range(s, 0, 1)) * p.r;
        spawnPiece(s, "scrap", p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, range(s, -6, 6), range(s, -6, 6), p.id);
      }
    }
    if (p.kind === "rock") { p.hp = p.maxHp = Math.round(T.rockHp(index) * T.placeScale(s.crew.length)); }
    if (p.kind === "pirates") {
      p.home = { x: p.x, y: p.y };
      p.count = p.hp = p.maxHp = (index >= 3 ? 2 : int(s, 1, 2)) + (s.crew.length >= 5 ? 1 : 0);
      for (let i = 0; i < p.count; i++) spawnRaider(s, p, i);
    }
    if (p.kind === "planet") p.look = int(s, 0, 7);
    if (p.kind === "pod") p.count = 1 + Math.floor((s.crew.length - 1) / 3);
  }
  return sys;
}

/** Scenery along the route: planets, moons, belts, stations and wrecks sliding past, out of reach. */
function makeScenery(s: GameState, R: Pick<StarSystem, "route">, L: number): Scenery[] {
  const out: Scenery[] = [];
  const kinds: Scenery["kind"][] = ["planet", "moon", "moon", "belt", "station", "wreck", "planet"];
  for (let d = -800; d < L + 1200; d += T.sceneryEvery * range(s, 0.6, 1.4)) {
    const kind = pick(s, kinds);
    const side = chance(s, 0.5) ? 1 : -1;
    const lat = side * range(s, T.routeWidth / 2 + 700, T.routeWidth / 2 + 3000);
    const p = besideRoute(R, d, kind === "belt" ? side * range(s, 0, 1500) : lat);
    const r = kind === "planet" ? range(s, 300, 800) : kind === "moon" ? range(s, 70, 200) : kind === "belt" ? range(s, 1400, 2600)
      : kind === "station" ? range(s, 120, 240) : range(s, 80, 180);
    out.push({
      id: s.nextId++, kind, x: p.x, y: p.y, r, angle: kind === "belt" ? range(s, -0.35, 0.35) : range(s, 0, Math.PI * 2),
      depth: kind === "belt" ? range(s, 0.5, 0.8) : kind === "planet" ? range(s, 0.6, 0.95) : range(s, 0.25, 0.7), look: int(s, 0, 0x7fffffff),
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
export const bodyReach = (p: Place) => (p.kind === "whale" ? p.r * 1.35 : p.kind === "comet" ? p.r * 1.5 : p.r);

/** A moving place's path bends round the ship: it never swims through the hull. */
function keepOffHull(s: GameState, p: Place) {
  const q = toShip(s, p.x, p.y);
  const c = clearOfHull(q.x, q.y, bodyReach(p) + T.hullClear);
  if (c.x === q.x && c.y === q.y) return;
  const w = toWorld(s, c.x, c.y);
  p.x = w.x; p.y = w.y;
}

const MOVERS: PlaceKind[] = ["comet", "whale", "pod", "trader"];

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
    const at = besideRoute(sys, p.orbit, p.orbitRx), r = routeAt(sys, p.orbit);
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
    const at = besideRoute(sys, p.orbit, p.orbitRx);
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
  const scrap = T.placeScrap[p.kind];
  s.ship.scrap += scrap;
  s.log.scrapEarned += scrap;
  s.log.placesDone++;
  const sl = s.log.systems[s.log.systems.length - 1];
  if (sl) { sl.done[p.kind] = (sl.done[p.kind] ?? 0) + 1; sl.scrap += scrap; }
  const kind = PLACE_POWER[p.kind];
  const helm = s.things.find((t) => t.kind === "helm");
  if (kind) addBead(s, kind, helm?.user ?? -1, helm?.x ?? 880, helm?.y ?? 300, T.placePower);
  s.events.push({ type: "placeDone", place: p.id, kind: p.kind, x: p.x, y: p.y, scrap });
  if (p.caught >= T.bigHaul) s.events.push({ type: "bigHaul", place: p.id, kind: p.kind, count: p.caught, x: p.x, y: p.y });
  if (p.kind === "trader") s.boxes = s.boxes.filter((b) => b.trader !== p.id || b.state === "owned");
  // Pirates beaten: salvage from their ship, a module to bolt on at the next build break.
  if (p.kind === "pirates") salvageModule(s, pick(s, ["gunBay", "engine", "deck", "hold"] as ModuleKind[]), int(s, 1, 0x7fffffff));
}
onTraderSale((s, id) => { const p = s.system?.places.find((x) => x.id === id); if (p) finishPlace(s, p); });

/** Behind the Devourer's front? (WORLD FRAME point.) */
export const eaten = (sys: StarSystem, x: number, y: number) => x * sys.front.nx + y * sys.front.ny < sys.front.edge;

/** Each tick in a system: moving places, the front eating what it reaches, and the places' rules. */
export function updatePlaces(s: GameState, dt: number) {
  const sys = s.system;
  if (!sys) return;
  const ship = s.ship;
  ship.inNebula = false;
  const helm = s.things.find((t) => t.kind === "helm");
  const pilot = helm?.user ?? -1;
  for (const p of sys.places) {
    if (MOVERS.includes(p.kind) && p.state !== "eaten") { movePlace(sys, p, dt); keepOffHull(s, p); }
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
        const pacing = d >= T.whalePace[0] && d <= T.whalePace[1] && rel < T.whalePaceSpeed
          && Math.hypot(ship.vel.x, ship.vel.y) >= Math.hypot(p.vel.x, p.vel.y) * 0.5;
        if (pacing && !p.pacing && p.state === "waiting") markActive(s, p);
        if (pacing !== p.pacing) p.timer = 0;
        p.pacing = pacing;
        if (pacing) {
          p.progress = Math.min(1, p.progress + dt / T.whaleSong);
          if (p.timer >= T.whaleTuneEvery) { p.timer = 0; addBead(s, "tune", pilot, helm?.x ?? 880, helm?.y ?? 300); }
          if (p.progress >= 1) {
            for (let i = 0; i < 3; i++) addBead(s, "tune", pilot, helm?.x ?? 880, helm?.y ?? 300);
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
    * (ship.inNebula ? T.nebulaSight : 1);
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
    case "pod": return has("hatch") && p.state === "waiting" && s.passengers.length < Math.max(2, s.crew.length) ? v : 0;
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
  const cur = sys.places.find((p) => p.id === prev) ?? null;
  let goal = -1, why: StarSystem["goalFor"] = "none";
  const drops = new Set(s.passengers.filter((p) => p.want === "dropoff" && p.mode === "seated")
    .map((p) => sys.places.find((x) => x.id === p.dest)).filter((x): x is Place => !!x && x.state !== "eaten"));
  const boss = s.stop?.system === "boss";
  const over = s.jump.gauge / Math.max(1, s.jump.target) - 1;
  // In the middle of something: at a place you've started, or a passenger's planet close by.
  const busyHere = !!cur && ((prevFor === "visit" && atPlace(s, cur) && cur.state === "active" && placeWorth(s, cur) > 0)
    || (prevFor === "dropoff" && cur.state !== "eaten" && travel(cur) < 10));
  // The jump: full, and either well over, or time to make for the beacon, or nothing more ahead.
  const myD = onRoute(sys, ship.x, ship.y).d;
  const ahead = (p: Place) => onRoute(sys, p.x, p.y).d >= myD - 300;
  const beaconSlack = frontTime(sys, sys.beacon.x, sys.beacon.y) - Math.hypot(sys.beacon.x - ship.x, sys.beacon.y - ship.y) / (T.shipSpeed * 0.7);
  const more = sys.places.some((p) => placeWorth(s, p) > 0 && ahead(p) && frontTime(sys, p.x, p.y) > travel(p) + T.goalSpare);
  if (s.jump.full && !boss && (over >= 0.3 || beaconSlack < T.beaconSpare || (!busyHere && !more))) why = "jump";
  if (why === "none" && goal < 0) {
    let bv = 0, isDrop = false;
    for (const p of sys.places) {
      // A passenger's planet competes with the places (taken in order along the route).
      const drop = drops.has(p);
      const v0 = drop ? T.dropWorth : placeWorth(s, p);
      if (v0 <= 0) continue;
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
    // Passengers aboard and nothing else worth it: their planet anyway.
    if (goal < 0 && drops.size) { const d = [...drops].sort((a, b) => travel(a) - travel(b) || a.id - b.id)[0]; goal = d.id; isDrop = true; }
    if (goal >= 0) why = isDrop ? "dropoff" : "visit";
    else if (s.jump.full && !boss) why = "jump";
    else why = "run"; // nothing left to visit: on along the route, ahead of the dark
  }
  sys.goal = goal; sys.goalFor = why;
  for (const p of sys.places) {
    p.goal = p.id === goal;
    p.needsYou = p.goal && !(why === "visit" ? atPlace(s, p) : Math.hypot(p.x - ship.x, p.y - ship.y) < p.r + T.dropReach + 300);
  }
  if (goal !== prev || why !== prevFor) s.events.push({ type: "goal", place: goal, why });
}
