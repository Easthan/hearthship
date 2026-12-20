// What's going on along the route besides the places, each tick in a system (WORLD FRAME):
//
// - DRIFTS: short streams of loose pieces drifting across the route ahead, from one side or the
//   other, more often with more hatches and more crew. Scrap (catch it), salvage (it comes aboard
//   as cargo to haul to the Core). Real work for the hatches between places, on both sides.
// - THE CONDITION (StarSystem.condition, from the run's flavour):
//     meteors    a meteor streaks across the route ahead every few seconds (shoot it: ore chunks)
//     ionStorm   storm cells drift across (inside: the reactor heats faster, power goes further,
//                charged sparks to catch)
//     graveyard  more of each drift is salvage
//     convoy     traders drop crates behind them as they sail; drifts carry spilled cargo
//     pirates    a raider on patrol comes after you now and then (systems 2+)
//     whales, clear: nothing at run time (the whales are places)
// - THE SET-PIECE: "setpiece" when the ship reaches it; the derelict eaten by the dark.
//
// Nothing here breaks anything on the ship by itself: trouble only comes from something you can
// see hit you (a meteor, a raider's shot).

import { hatchWork, spawnPiece } from "./ferry.ts";
import { openMission } from "./missions.ts";
import { onRoute, routeAt, laneHalf } from "./route.ts";
import { chance, int, range } from "./rng.ts";
import { troubleRoom } from "./damage.ts";
import { maxChasers, spawnPatrol } from "./threats.ts";
import { T } from "./tuning.ts";
import type { Flotsam, GameState, Hazard, StarSystem } from "./types.ts";

/** Each tick in a system (after arrival). */
export function updateConditions(s: GameState, dt: number) {
  const sys = s.system;
  if (!sys || !s.stop) return;
  const ship = s.ship.pos;
  const me = onRoute(sys, ship.x, ship.y);
  // The set-piece: reached.
  const sp = sys.setpiece;
  if (!sp.reached && sp.kind !== "none" && me.d >= sp.from - 400) {
    sp.reached = true;
    s.events.push({ type: "setpiece", kind: sp.kind, x: sp.x, y: sp.y });
  }
  if (sp.kind === "derelict" && sp.state !== "eaten" && sp.state !== "done"
    && sp.x * sys.front.nx + sp.y * sys.front.ny < sys.front.edge) { sp.state = "eaten"; sp.goal = false; sp.needsYou = false; }
  if ((sp.kind === "canyon" || sp.kind === "island") && me.d > sp.to + 200) {
    const sl = s.log.systems[s.log.systems.length - 1];
    if (sl) sl.setpieceDone = true;
  }
  // Storms move whether or not you're there yet.
  updateStorms(s, sys, dt);
  if (s.stop.t < T.arrival) return;

  // Drifts of loose pieces across the route ahead (fewer in the Moth's fight: she's most of it).
  const hatches = s.things.filter((t) => t.kind === "hatch").length;
  if (hatches) {
    // (Sooner while a hatch has nothing in front of it, and from that side: drift() below.)
    const hungry = s.things.some((t) => t.kind === "hatch" && !t.shorted && hatchWork(s, t) === null);
    sys.driftIn -= dt * T.driftScale(s.crew.length, hatches) * (s.moth?.here ? T.driftMoth : 1) * (hungry ? T.driftHungry : 1);
    // (Not in the last stretch to the beacon, unless the ship's waiting there for the gauge: then
    // in front of it, so the crew have work while they wait (critic v4 §3); in the Moth's fight,
    // wherever she has you.)
    if (sys.driftIn <= 0 && (me.d < sys.route.length - 600 || s.moth?.here || (sys.atBeacon && !s.jump.full))) {
      sys.driftIn = T.driftEvery * range(s, 0.75, 1.25);
      drift(s, sys, me.d, me.lat);
    }
  }

  // The condition's own events.
  sys.condIn -= dt;
  if (sys.condIn > 0) return;
  switch (sys.condition) {
    case "meteors": {
      // (The trouble budget: while the crew have had their share of hits, the next one waits.)
      if (!troubleRoom(s)) { sys.condIn = 1.5; break; }
      sys.condIn = range(s, T.meteorEvery[0], T.meteorEvery[1]) / (1 + 0.08 * Math.max(0, s.crew.length - 2));
      if (!s.moth && me.d < sys.route.length - 900) meteor(s, sys, me.d);
      break;
    }
    case "convoy": {
      sys.condIn = T.convoyDrop;
      // Each trader under way near the ship drops a crate behind it.
      for (const p of sys.places) {
        if (p.kind !== "trader" || p.state === "done" || p.state === "eaten") continue;
        if (Math.hypot(p.x - ship.x, p.y - ship.y) > 2600) continue;
        const v = Math.hypot(p.vel.x, p.vel.y) || 1;
        spawnPiece(s, "salvage", p.x - (p.vel.x / v) * (p.r + 60), p.y - (p.vel.y / v) * (p.r + 60), p.vel.x * 0.3 + range(s, -15, 15), p.vel.y * 0.3 + range(s, -15, 15), -1, T.junkLife);
      }
      break;
    }
    case "pirates": {
      // (Less often where there's a pirate nest already: they're busy at home.)
      const nest = sys.places.some((p) => p.kind === "pirates" && p.state !== "done" && p.state !== "eaten");
      sys.condIn = T.patrolEvery * T.patrolSmall(s.crew.length) * (nest ? T.patrolNest : 1) * range(s, 0.8, 1.2);
      const patrolling = s.enemies.some((e) => e.kind === "raider" && e.place < 0);
      const chasing = s.enemies.filter((e) => e.kind === "raider" && e.mode === "chase").length;
      if (!troubleRoom(s) || chasing >= maxChasers(s)) { sys.condIn = 6; break; }
      if (s.stop.index >= 2 && !s.moth && !patrolling && !openMission(s, "hunt") && s.ship.hull > s.ship.maxHull * 0.4 && me.d < sys.route.length - 1500) {
        const e = spawnPatrol(s, sys);
        s.events.push({ type: "patrol", id: e.id, x: e.x, y: e.y });
      }
      break;
    }
    default: sys.condIn = 5; break;
  }
}

/** A short stream of pieces drifting across the ship's path ahead, from one side (alternating). */
function drift(s: GameState, sys: StarSystem, d: number, shipLat: number) {
  const ahead = range(s, 800, 1200);
  const end = d + ahead > sys.route.length - 100;
  const da = Math.min(d + ahead, sys.route.length - 100);
  let at = routeAt(sys, da), half = laneHalf(sys, da);
  if (end) {
    // Past the route's end (the Moth's fight): in front of the ship, wherever it's pointing.
    const v = Math.hypot(s.ship.vel.x, s.ship.vel.y), tx = v > 30 ? s.ship.vel.x / v : at.tx, ty = v > 30 ? s.ship.vel.y / v : at.ty;
    const k = ahead * 0.7;
    at = { ...at, x: s.ship.pos.x + tx * k, y: s.ship.pos.y + ty * k, tx, ty };
    half = 99999; shipLat = 0;
  }
  const nx = -at.ty, ny = at.tx; // right of travel
  // From the side whose hatches have nothing to do; else from each side in turn.
  let lack = 0;
  for (const t of s.things) if (t.kind === "hatch" && !t.shorted && hatchWork(s, t) === null) lack += Math.cos(t.facing) * nx + Math.sin(t.facing) * ny;
  const turn = -(sys.driftSide || (chance(s, 0.5) ? 1 : -1));
  const side = (sys.driftSide = Math.abs(lack) > 0.3 ? Math.sign(lack) : turn);
  // Starting off to one side of where the ship is heading, drifting across in front of it.
  const lat = Math.max(-half + 100, Math.min(half - 100, shipLat + side * range(s, 450, 800)));
  const speed = range(s, T.driftSpeed[0], T.driftSpeed[1]);
  const salvage = openMission(s, "salvage") ? T.graveSalvage : sys.condition === "graveyard" ? T.graveSalvage : sys.condition === "convoy" ? T.convoySalvage : T.driftSalvage;
  const n = int(s, T.driftCount[0], T.driftCount[1]) + Math.floor(s.crew.length / 4);
  let kind: Flotsam["kind"] = "scrap";
  for (let i = 0; i < n; i++) {
    kind = chance(s, salvage) ? "salvage" : "scrap";
    // Strung out along the route, all drifting across it toward the other side.
    const along = (i - (n - 1) / 2) * range(s, 110, 170), off = range(s, -60, 60);
    const x = at.x + nx * (lat + off) + at.tx * along, y = at.y + ny * (lat + off) + at.ty * along;
    spawnPiece(s, kind, x, y, -nx * side * speed + range(s, -6, 6), -ny * side * speed + range(s, -6, 6), -1, T.junkLife + 10);
  }
  s.events.push({ type: "drift", kind, x: at.x + nx * lat, y: at.y + ny * lat, count: n });
}

/** A meteor streaking across the route ahead, from one side to the other. */
function meteor(s: GameState, sys: StarSystem, d: number) {
  const ahead = range(s, 1100, 1700);
  const at = routeAt(sys, d + ahead), half = laneHalf(sys, d + ahead);
  const side = chance(s, 0.5) ? 1 : -1;
  const nx = -at.ty, ny = at.tx;
  const x = at.x + nx * side * (half + 350), y = at.y + ny * side * (half + 350);
  const sp = range(s, T.meteorSpeed[0], T.meteorSpeed[1]);
  // Across, and a little back toward the ship (so it crosses the ship's path).
  const vx = -nx * side * sp - at.tx * sp * 0.25, vy = -ny * side * sp - at.ty * sp * 0.25;
  const h: Hazard = {
    id: s.nextId++, kind: "meteor", field: -1, x, y, vx, vy, r: range(s, T.meteorR[0], T.meteorR[1]), hp: 2, look: int(s, 0, 0x7fffffff),
    spin: range(s, -1, 1), armed: false, cracked: false, closest: 9999, gone: false,
  };
  sys.hazards.push(h);
  s.events.push({ type: "meteor", id: h.id, x, y });
}

/** Ion storm cells drift; inside one: the ship's in the storm (flight.ts, power.ts), and sparks to catch. */
function updateStorms(s: GameState, sys: StarSystem, dt: number) {
  const ship = s.ship.pos;
  const was = s.ship.inStorm;
  s.ship.inStorm = false;
  for (const st of sys.storms) {
    st.x += st.vx * dt; st.y += st.vy * dt;
    // Keep within the route's reach: bounce back across when it drifts too far out.
    const r = onRoute(sys, st.x, st.y);
    if (Math.abs(r.lat) > sys.route.width / 2 + 600 && (st.vx * -r.ty + st.vy * r.tx) * r.lat > 0) { st.vx = -st.vx; st.vy = -st.vy; }
    const dist = Math.hypot(st.x - ship.x, st.y - ship.y);
    if (dist < st.r) {
      if (!was && !s.ship.inStorm) s.events.push({ type: "storm", id: st.id });
      s.ship.inStorm = true;
    }
    // Charged sparks crackle off it near the ship.
    if (s.stop && s.stop.t >= T.arrival && dist < st.r + 700 && chance(s, dt / T.stormSpark)) {
      const a = range(s, 0, Math.PI * 2), k = Math.sqrt(range(s, 0, 1)) * st.r;
      spawnPiece(s, "spark", st.x + Math.cos(a) * k, st.y + Math.sin(a) * k, st.vx + range(s, -20, 20), st.vy + range(s, -20, 20), -1, 12);
    }
  }
}
