// Hazards across the route: fields of loose rocks, lines of debris, drifting mines and ice
// slabs that crack apart, laid across the ship's path as it goes up the route (systems 1-2;
// the Moth's system has her). The Helm steers through them (a close pass = Dodge power), the
// guns can shoot them (Hit power), and a hit is a small dent with a chance of a fire, breach
// or short inside: repair work, never brutal. WORLD FRAME throughout.

import { addBead } from "./power.ts";
import { danger, hullHit, troubleRoom } from "./damage.ts";
import { HULL_REACH, hullDistance, toShip } from "./grid.ts";
import { laneHalf, onRoute, routeAt } from "./route.ts";
import { spawnPiece } from "./ferry.ts";
import { chance, int, range } from "./rng.ts";
import { T } from "./tuning.ts";
import type { Biome, GameState, Hazard, HazardKind, StarSystem } from "./types.ts";

/** What each biome lays across the route (weights). */
const BIOME_HAZARDS: Record<Biome, [HazardKind, number][]> = {
  dustbelt: [["rocks", 3], ["debris", 2], ["mines", 1]],
  icefield: [["ice", 3], ["rocks", 2], ["debris", 1]],
  glowreef: [["mines", 2], ["debris", 2], ["ice", 1]],
  emberdrift: [["debris", 3], ["rocks", 2], ["mines", 2]],
};

function weighted<K>(s: GameState, list: [K, number][]): K {
  let r = range(s, 0, list.reduce((a, [, w]) => a + w, 0));
  for (const [k, w] of list) if ((r -= w) < 0) return k;
  return list[0][0];
}

function piece(s: GameState, kind: HazardKind, field: number, x: number, y: number, r: number, vx = 0, vy = 0): Hazard {
  return { id: s.nextId++, kind, field, x, y, vx, vy, r, hp: kind === "ice" ? 3 : kind === "mines" ? 1 : 2, look: int(s, 0, 0x7fffffff),
    spin: range(s, -1, 1), armed: false, cracked: false, closest: 9999, gone: false };
}

/** Lay one field across the route at distance `d` along it, aimed near where the ship will pass. */
function layField(s: GameState, sys: StarSystem, d: number, shipLat: number) {
  const at = routeAt(sys, d);
  const tx = at.tx, ty = at.ty, nx = -ty, ny = tx; // along, and across (+ = right)
  // System 1 is calm: gentle fields only (loose rocks, debris lines with a wide gap).
  const calm = s.stop?.index === 1;
  const mix = calm ? BIOME_HAZARDS[sys.biome].filter(([k]) => k === "rocks" || k === "debris") : BIOME_HAZARDS[sys.biome].slice();
  if (!mix.length) mix.push(["rocks", 1]);
  if (sys.kind === "pirate") mix.push(["mines", 3]);
  const kind = weighted(s, mix);
  const field = s.nextId++;
  const half = laneHalf(sys, d);
  const lat0 = Math.max(-half + Math.min(600, half * 0.4), Math.min(half - Math.min(600, half * 0.4), shipLat + range(s, -250, 250)));
  const put = (lat: number, along: number) => ({ x: at.x + nx * lat + tx * along, y: at.y + ny * lat + ty * along });
  const clearOfPlaces = (x: number, y: number, r: number) => sys.places.every((p) => Math.hypot(p.x - x, p.y - y) > p.r + r + 260)
    && sys.giants.every((g) => Math.hypot(g.x - x, g.y - y) > g.r + r + 120)
    && (sys.setpiece.kind !== "derelict" || Math.hypot(sys.setpiece.x - x, sys.setpiece.y - y) > sys.setpiece.r + r + 200);
  const out: Hazard[] = [];
  let gapLat = NaN, gapW = 0, gv = { x: 0, y: 0 };
  switch (kind) {
    case "rocks": {
      // A loose cluster with room to weave through.
      const n = int(s, 5, 7);
      for (let i = 0; i < n; i++) {
        const p = put(lat0 + range(s, -800, 800), range(s, -300, 300));
        const r = range(s, 34, 58);
        if (out.every((h) => Math.hypot(h.x - p.x, h.y - p.y) > h.r + r + 380)) out.push(piece(s, "rocks", field, p.x, p.y, r, range(s, -12, 12), range(s, -12, 12)));
      }
      break;
    }
    case "debris": {
      // A line across the path with one gap wide enough for the ship, sliding sideways.
      const gap = range(s, -350, 350), drift = (chance(s, 0.5) ? 1 : -1) * range(s, 18, 34);
      gapLat = lat0 + gap; gapW = T.debrisGap; gv = { x: nx * drift, y: ny * drift };
      for (let lat = -900; lat <= 900; lat += 130) {
        if (Math.abs(lat - gap) < T.debrisGap / 2) continue;
        const p = put(lat0 + lat, range(s, -40, 40));
        out.push(piece(s, "debris", field, p.x, p.y, range(s, 20, 30), nx * drift, ny * drift));
      }
      break;
    }
    case "mines": {
      // A few mines that wake up and drift at you when you pass close.
      const n = int(s, 3, 4);
      for (let i = 0; i < n; i++) {
        const p = put(lat0 + (i - (n - 1) / 2) * range(s, 420, 560), range(s, -250, 250));
        out.push(piece(s, "mines", field, p.x, p.y, 26));
      }
      break;
    }
    case "ice": {
      // Slabs that crack into shards when the ship comes near.
      const n = int(s, 2, 3);
      for (let i = 0; i < n; i++) {
        const p = put(lat0 + (i - (n - 1) / 2) * range(s, 650, 800), range(s, -200, 200));
        out.push(piece(s, "ice", field, p.x, p.y, range(s, 70, 90)));
      }
      break;
    }
  }
  // Small crews get thinner fields (fewer hands for the guns and the fires); thinner still in
  // calm system 1, or while the crew have had their share of hits lately (the trouble budget).
  const keep = Math.min(1, T.hazardKeep[0] + T.hazardKeep[1] * s.crew.length) * (calm ? 0.7 : 1) * troubleKeep(s);
  const kept = out.filter((h) => clearOfPlaces(h.x, h.y, h.r) && (keep >= 1 || chance(s, keep)));
  sys.hazards.push(...kept);
  if (!kept.length) return;
  if (Number.isNaN(gapLat)) {
    // The way through: the widest space between the pieces across the lane near the ship's line.
    const edges = kept.map((h) => ({ lat: (h.x - at.x) * nx + (h.y - at.y) * ny, r: h.r })).sort((a, b) => a.lat - b.lat);
    const lo = Math.max(-half, lat0 - 1100), hi = Math.min(half, lat0 + 1100);
    let prev = lo, best = -1;
    for (const e of [...edges, { lat: hi, r: 0 }]) {
      const a = prev, b = Math.min(hi, e.lat - e.r);
      const w = b - a;
      // (Prefer the gap nearest the ship's line when two are close in width.)
      const score = w - Math.abs((a + b) / 2 - shipLat) * 0.3;
      if (w > 0 && score > best) { best = score; gapLat = (a + b) / 2; gapW = Math.min(w, 900); }
      prev = Math.max(prev, e.lat + e.r);
    }
    if (Number.isNaN(gapLat)) { gapLat = lat0; gapW = 300; }
  }
  const g = put(gapLat, 0);
  sys.fields.push({ id: field, kind, gx: g.x, gy: g.y, width: gapW, nx, ny, vx: gv.x, vy: gv.y });
  s.events.push({ type: "hazardField", kind, x: at.x + nx * lat0, y: at.y + ny * lat0, field, gx: g.x, gy: g.y });
}

/** Fields laid while the crew are near their share of hits (the trouble budget) come thinner. */
function troubleKeep(s: GameState) {
  const d = s.director, k = d.trouble / Math.max(0.1, d.troubleCap);
  return k < 0.6 ? 1 : Math.max(0.3, 1 - (k - 0.6) * 1.2);
}

/** Each tick in a system: lay fields ahead, move pieces, hits, near misses, clean-up. */
export function updateHazards(s: GameState, dt: number) {
  const sys = s.system;
  if (!sys || s.moth || !s.stop) return;
  const ship = s.ship.pos;
  const me = onRoute(sys, ship.x, ship.y);
  const gaps = T.hazardGap[Math.min(2, s.stop.index) as 1 | 2] ?? T.hazardGap[2];
  const quiet = s.map.nodes[s.stop.node]?.quiet ? T.quietGap : 1;
  if (sys.hazardNext <= 0) sys.hazardNext = T.hazardFirst;
  // (Calm system 1: nothing reaches the ship in its first minute.)
  const calm1 = s.stop.index === 1, calmWait = calm1 && s.stop.t < T.calmFirst - 5;
  while (!calmWait && sys.hazardNext < me.d + T.hazardAhead && sys.hazardNext < sys.route.length - T.hazardEnd) {
    if (sys.hazardNext > me.d + (calm1 ? 1200 : 700)) layField(s, sys, sys.hazardNext, me.lat);
    sys.hazardNext += range(s, gaps[0], gaps[1]) * quiet * (s.twists.includes("rocky") ? T.rocky : 1) / T.hazardCrew(s.crew.length);
  }
  const helm = s.things.find((t) => t.kind === "helm");
  for (const h of sys.hazards) {
    if (h.gone) continue;
    const dx = h.x - ship.x, dy = h.y - ship.y, dist = Math.hypot(dx, dy);
    // (A mine only wakes while the crew have room for trouble: past their share it sleeps on.)
    if (h.kind === "mines" && !h.armed && dist < HULL_REACH + T.mineWake && troubleRoom(s)) { h.armed = true; s.events.push({ type: "mineArmed", id: h.id, x: h.x, y: h.y }); }
    if (h.armed) {
      // Drifting at the ship (slower than it can fly away).
      const k = Math.min(1, dt * 1.5);
      h.vx += ((-dx / (dist || 1)) * T.mineSpeed + s.ship.vel.x * 0.4 - h.vx) * k;
      h.vy += ((-dy / (dist || 1)) * T.mineSpeed + s.ship.vel.y * 0.4 - h.vy) * k;
    }
    if (h.kind === "ice" && !h.cracked && dist < HULL_REACH + T.iceCrack) {
      // The slab breaks up: shards fly apart, across the path.
      h.cracked = true; h.gone = true;
      const n = 3;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + range(s, -0.4, 0.4);
        const sp = range(s, 50, 90);
        sys.hazards.push(piece(s, "ice", h.field, h.x + Math.cos(a) * h.r * 0.5, h.y + Math.sin(a) * h.r * 0.5, h.r * 0.42, Math.cos(a) * sp, Math.sin(a) * sp));
        sys.hazards[sys.hazards.length - 1].cracked = true;
        sys.hazards[sys.hazards.length - 1].hp = 1;
      }
      s.events.push({ type: "iceCrack", id: h.id, x: h.x, y: h.y });
      continue;
    }
    h.x += h.vx * dt; h.y += h.vy * dt;
    if (dist > HULL_REACH + h.r + 200) {
      // Passed by: a close one is Dodge power for the Helm.
      if (h.closest < T.hazardDodge && h.closest >= 0 && (dx * sys.ahead.x + dy * sys.ahead.y) < 0) {
        if (helm && helm.user !== null) {
          addBead(s, "dodge", helm.user, helm.x, helm.y, T.value.dodge * 0.5);
          s.events.push({ type: "dodge", x: h.x, y: h.y, close: h.closest <= T.closeShave });
        }
        h.closest = -1;
      }
      continue;
    }
    const q = toShip(s, h.x, h.y);
    const gap = hullDistance(q.x, q.y) - h.r;
    if (h.closest >= 0) h.closest = Math.min(h.closest, Math.max(0, gap));
    if (gap <= 0) {
      // A hit: a dent, and maybe a fire, breach or short inside.
      h.gone = true;
      // (Never brutal: hazards alone can't dent the hull below a floor.)
      const dmg = Math.max(0, Math.min((h.kind === "mines" ? T.hazardHit + 1 : T.hazardHit) * danger(s), s.ship.hull - s.ship.maxHull * T.hazardFloor));
      hullHit(s, q.x, q.y, dmg, "rock", h.kind === "mines" ? { fire: 1, short: 0.6, breach: 0.4 } : h.kind === "ice" ? { breach: 1, short: 0.3 }
        : h.kind === "meteor" ? { fire: 0.7, breach: 0.6 } : { breach: 0.6, fire: 0.4, short: 0.4 });
      s.events.push({ type: "hazardHit", id: h.id, kind: h.kind, x: h.x, y: h.y });
    }
  }
  // Fields' gaps move with their lines.
  for (const f of sys.fields) { f.gx += f.vx * dt; f.gy += f.vy * dt; }
  // Meteors that have crossed the route and gone off the other side.
  for (const h of sys.hazards) {
    if (h.kind !== "meteor" || h.gone) continue;
    const r = onRoute(sys, h.x, h.y);
    if (Math.abs(r.lat) > laneHalf(sys, r.d) + 900 && (h.vx * -r.ty + h.vy * r.tx) * r.lat > 0) h.gone = true;
  }
  // Clean up: shot, hit, far behind, or eaten by the front.
  sys.hazards = sys.hazards.filter((h) => !h.gone && h.hp > 0
    && ((h.x - ship.x) * sys.ahead.x + (h.y - ship.y) * sys.ahead.y) > -T.hazardBehind
    && h.x * sys.front.nx + h.y * sys.front.ny >= sys.front.edge);
  if (sys.fields.length) sys.fields = sys.fields.filter((f) => sys.hazards.some((h) => h.field === f.id));
}

/** A ship's shot hit a hazard piece. */
export function shootHazard(s: GameState, h: Hazard, by: number, x: number, y: number) {
  h.hp--;
  s.events.push({ type: "enemyHit", id: h.id, x, y });
  if (h.hp > 0) return;
  h.gone = true;
  const g = s.things.find((t) => t.user === by && t.kind === "gun");
  addBead(s, "hit", by, g?.ax ?? 880, g?.ay ?? 300, T.value.hit * (h.kind === "mines" || h.kind === "meteor" ? 2 : 1));
  // Meteors (and some rocks) break into ore chunks to catch: cargo.
  const chunks = h.kind === "meteor" ? 2 : h.kind === "rocks" && chance(s, 0.4) ? 1 : 0;
  for (let i = 0; i < chunks; i++) {
    const a = range(s, 0, Math.PI * 2);
    spawnPiece(s, "ore", h.x + Math.cos(a) * h.r * 0.5, h.y + Math.sin(a) * h.r * 0.5, h.vx * 0.15 + Math.cos(a) * 25, h.vy * 0.15 + Math.sin(a) * 25, -1, T.junkLife);
  }
  s.events.push({ type: "hazardDown", id: h.id, kind: h.kind, x: h.x, y: h.y, by });
}

