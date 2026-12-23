// The run's flow (redesign §1–2):
//   lobby -> launch -> build (the starter kit) -> system 1 -> jump -> build break -> fork ->
//   system 2 -> ... -> system 8 (the Moth) -> won/lost. (map.ts has the shape: after systems 3
//   and 6 the break is a port, with more on offer.)
// In a system: fill the jump gauge and pull the lever to jump (scrap for a full gauge, more the
// further the Devourer is); if the Devourer's front reaches the ship it takes a small bite and
// you jump anyway. In the last system she arrives; beat her before the front reaches you.

import { mothArrives, startBoss } from "./boss.ts";
import { finishBuild, startBuild } from "./build.ts";
import { releaseAll } from "./crew.ts";
import { hurt } from "./damage.ts";
import { startDirector } from "./director.ts";
import { clearFerry } from "./ferry.ts";
import { SHIP_CENTER, HULL_REACH, hullGap, toShip } from "./grid.ts";
import { dealAhead, stopIndexOf } from "./map.ts";
import { biteLands, sweepLeft } from "./flight.ts";
import { makeSystem, settlePlaces } from "./places.ts";
import { dealMissions, missionJump } from "./missions.ts";
import { resetPower } from "./power.ts";
import { planHappening } from "./happenings.ts";
import { startTwist, twistDue } from "./twists.ts";
import { planWaves } from "./waves.ts";
import { clearOutside } from "./threats.ts";
import { STOP_OF_SYSTEM, T, crewFactor } from "./tuning.ts";
import type { GameState, Input, Phase, PlaceKind, SystemLog } from "./types.ts";

export function setPhase(s: GameState, p: Phase) {
  s.phase = p;
  s.phaseTime = 0;
}

/** Lobby: anyone holding the button for 1.5 s starts the run. */
export function updateLobby(s: GameState, inputs: readonly Input[], dt: number) {
  const holding = s.crew.some((c) => inputs[c.id]?.btn);
  s.startHold = holding ? s.startHold + dt : 0;
  if (s.startHold >= 1.5 && s.crew.length > 0) startRun(s);
}

/** Leave the lobby: the engine coughs and catches. */
export function startRun(s: GameState) {
  if (s.phase !== "lobby") return;
  dealMissions(s); // (for the crew that's going)
  setPhase(s, "launch");
}

/** After the launch: the starter kit arrives on the pad. */
export function updateLaunch(s: GameState) {
  if (s.phaseTime < T.launchTime) return;
  startBuild(s, "kit");
  setPhase(s, "build");
}

/** The crew factor for jump targets: people count more than filler bots. */
export function targetFactor(s: GameState) {
  const humans = s.crew.filter((c) => c.control === "human").length;
  return crewFactor(humans, s.crew.length - humans);
}

/** A build break is over: on to the next system (straight in after the kit; else via the fork). */
export function endBuild(s: GameState) {
  const kind = s.build?.kind;
  finishBuild(s);
  if (kind === "kit") enterNode(s, s.map.nodes[0].id);
  else toFork(s);
}

/** Fly into a map node: a star system, or the port (a build break). */
export function enterNode(s: GameState, node: number) {
  const n = s.map.nodes[node];
  s.map.current = node;
  s.map.visited.push(node);
  releaseAll(s);
  s.damage = [];
  for (const t of s.things) { t.shorted = false; t.progress = 0; }
  // The rooms' machines were wound in the break: some more than others, so they don't all stop at once.
  s.things.filter((t) => t.kind === "machine").forEach((t, i, all) => { t.load = 1 - (0.6 * i) / all.length; });
  s.events.push({ type: "arrive", kind: n.kind, system: n.system });
  if (n.system === "port") {
    s.stop = null;
    s.system = null;
    startBuild(s, "port");
    setPhase(s, "build");
    return;
  }
  const index = stopIndexOf(s.map, node);
  dealAhead(s, node);
  const sys = makeSystem(s, n, index);
  sys.mission = n.mission ? { ...n.mission, have: 0, state: "open" } : null;
  s.system = sys;
  sys.waves = index >= s.map.stretches ? [] : planWaves(s, index, !!n.quiet);
  sys.happening = planHappening(s, index);
  s.ship.heat = Math.max(s.ship.heat ?? 0, T.heatStart);
  s.stop = { node, kind: n.kind, system: n.system, index, t: 0, fumes: false };
  s.ship.pos = { ...sys.start };
  s.ship.vel = { x: 0, y: -T.cruiseSpeed };
  s.ship.needle = Math.min(s.ship.needle, 0.2);
  s.ship.needleHot = 0;
  s.ship.fuel = Math.max(s.ship.fuel, T.fuelStart);
  const boss = n.system === "boss";
  const proj = sys.start.x * sys.front.nx + sys.start.y * sys.front.ny;
  sys.front.speed = (boss ? T.bossFrontSpeed : T.frontSpeed[index]) * (s.twists.includes("hungry") ? T.hungry : 1);
  const lead = (boss ? T.bossFrontLead : T.frontLead[index]) * (s.opts.cozy ? 1.4 : 1);
  sys.front.edge = proj - lead * sys.front.speed;
  s.devourer = { dist: lead * sys.front.speed, timeLeft: lead, total: lead, warning: false, warn: 0, clock: 0, clockTotal: 0 };
  s.devourer.clock = s.devourer.clockTotal = sweepLeft(sys) + T.arrival;
  const factor = targetFactor(s);
  if (boss) {
    // Her HP grows gently with the crew (a big crew makes more power, but she shouldn't be a slog).
    const hp = Math.round(n.target * (1 + (factor - 1) * T.bossCrewScale) * T.bossCrewTrim(s.crew.length));
    resetPower(s, hp);
    startBoss(s, hp);
  } else {
    resetPower(s, Math.round(n.target * factor));
    s.moth = null;
  }
  startDirector(s);
  settlePlaces(s);
  s.log.systems.push({
    node, system: n.system, index, seconds: 0, flying: 0, exploring: 0, still: 0, done: {},
    places: sys.places.filter((p) => p.kind !== "planet").length, bitten: false,
    condition: sys.condition, setpiece: sys.setpiece.kind, setpieceDone: false, fed: 0, gaugeFull: false, fullAt: -1, hullLost: 0, scrap: 0,
    fullProgress: -1, fullWait: -1, hits: 0, crew: s.crew.length, stopped: 0,
    mission: sys.mission, clean: false, earnedIn: s.log.scrapEarned, heatSum: 0,
    quiet: !!n.quiet, hullIn: s.ship.hull, scrapIn: s.ship.scrap, maxHull: s.ship.maxHull, modules: s.hull.modules.length,
    present: sys.places.reduce<Partial<Record<PlaceKind, number>>>((o, p) => { if (p.kind !== "planet") o[p.kind] = (o[p.kind] ?? 0) + 1; return o; }, {}),
  });
  setPhase(s, "system");
}

const sysLog = (s: GameState): SystemLog | undefined => s.log.systems[s.log.systems.length - 1];

/** Each tick in a system: the clock, the log, the Moth's arrival, and how it ends. */
export function updateSystem(s: GameState, dt: number) {
  const stop = s.stop!;
  stop.t += dt;
  s.log.actionTime += dt;
  if (Math.floor(s.log.actionTime) !== Math.floor(s.log.actionTime - dt)) s.log.hotSamples.push(s.director.hotNow);
  const sl = sysLog(s);
  if (sl) {
    sl.seconds += dt;
    sl.heatSum = (sl.heatSum ?? 0) + (s.ship.heat ?? 0) * dt;
    const sys = s.system!;
    const speed = Math.hypot(s.ship.vel.x, s.ship.vel.y);
    // (A planet counts while the ship's pulled up at it to set a passenger down; a rock from gun
    // range, which is where it's mined from. Alongside is measured from the hull, not the ship's
    // middle: the ship grows.)
    const beside = (x: number, y: number, r: number) => {
      if (Math.hypot(x - s.ship.pos.x, y - s.ship.pos.y) < r + 450) return true;
      const q = toShip(s, x, y);
      return Math.hypot(q.x - SHIP_CENTER.x, q.y - SHIP_CENTER.y) < r + HULL_REACH + 230 && hullGap(q.x, q.y).d < r + 230;
    };
    const at = sys.places.some((p) => (p.kind !== "planet" || (sys.goalFor === "dropoff" && sys.goal === p.id)) && p.state !== "eaten"
      && (p.kind === "nebula" || p.kind === "whale" || (p.kind === "rock" && sys.goal === p.id)
        ? Math.hypot(p.x - s.ship.pos.x, p.y - s.ship.pos.y) < p.r + (p.kind === "nebula" ? 0 : p.kind === "whale" ? 700 : 900)
        : beside(p.x, p.y, p.r)));
    const wreck = sys.setpiece.kind === "derelict" && sys.setpiece.goal && beside(sys.setpiece.x, sys.setpiece.y, sys.setpiece.r);
    if (at || wreck) sl.exploring += dt; else if (speed > 40) sl.flying += dt; else sl.still += dt;
    if (!at && !wreck && speed <= 40 && !s.crew.some((c) => c.working && c.job?.kind === "hatch")) sl.stopped = (sl.stopped ?? 0) + dt;
    if (s.jump.full && !sl.gaugeFull) { sl.gaugeFull = true; sl.fullAt = stop.t; sl.fullProgress = sys.progress; }
  }

  if (s.ship.hull <= 0) return end(s, "lost", "hull");
  if (stop.system === "boss") {
    if (s.moth && !s.moth.here && stop.t >= T.bossArrive) mothArrives(s);
    if (s.moth?.here && s.moth.hp <= 0) {
      s.ship.scrap += T.bossScrap; s.log.scrapEarned += T.bossScrap;
      return end(s, "won", "boss beaten");
    }
    // Caught by the dark in her system: it bites like anywhere else (no jump: the fight goes on),
    // and keeps biting every T.bossBiteEvery seconds while you stay in it.
    if (biteLands(s)) {
      const dmg = biteDamage(s);
      hurt(s, dmg, SHIP_CENTER.x, SHIP_CENTER.y + 300, "bite", true);
      s.log.bites++; s.log.biteDamage += dmg;
      if (sl) sl.bitten = true;
      s.events.push({ type: "bite", damage: dmg });
      s.devourer.warn = T.bossBiteEvery;
      if (s.ship.hull <= 0) return end(s, "lost", "devourer");
    }
    return;
  }
  const lever = s.things.find((t) => t.kind === "lever");
  if (lever && lever.progress >= 1) return jump(s, false);
  if (biteLands(s)) return jump(s, true);
}

/** A bite: a little, plus more the further short of the target you are. */
const biteDamage = (s: GameState) => Math.ceil(T.biteBase + T.biteShort * Math.max(0, 1 - s.jump.gauge / Math.max(1, s.jump.target)));

/** Jump away: scrap for a full gauge (more the further ahead of the Devourer), a bite if it caught you. */
export function jump(s: GameState, caught: boolean) {
  const j = s.jump, stop = s.stop!;
  const full = j.gauge >= j.target;
  const sl = sysLog(s);
  let scrap = 0;
  const over = j.gauge / j.target - 1;
  if (full) {
    s.log.overcharges.push(over);
    scrap += (T.clearScrap[stop.index] ?? 3) + (s.map.nodes[stop.node].pay ?? 0);
    scrap += Math.min(1, Math.floor(s.devourer.timeLeft / T.timeScrapEvery));
    scrap += Math.min(1, Math.floor(over / 0.3));
    if (s.parts.includes("furnace")) s.ship.furnace = Math.round((j.gauge - j.target) * 0.25);
  }
  if (sl && sl.fullAt >= 0) sl.fullWait = stop.t - sl.fullAt;
  missionJump(s, !caught && full);
  if (sl) { sl.clean = !caught && full; sl.mission = s.system?.mission ? { ...s.system.mission } : null; }
  if (caught) {
    const dmg = biteDamage(s);
    hurt(s, dmg, SHIP_CENTER.x, SHIP_CENTER.y + 300, "bite", true);
    s.log.bites++;
    s.log.biteDamage += dmg;
    if (sl) sl.bitten = true;
    s.events.push({ type: "bite", damage: dmg });
  }
  s.ship.scrap += scrap;
  s.log.scrapEarned += scrap;
  s.log.stopsCleared++;
  if (sl) sl.scrap += scrap;
  s.events.push({ type: "jump", overcharge: full ? over : -1, scrap });
  leaveSystem(s);
  if (s.ship.hull <= 0) return end(s, "lost", "bite");
  setPhase(s, "jump");
}

function leaveSystem(s: GameState) {
  releaseAll(s);
  clearOutside(s);
  clearFerry(s);
  s.damage = [];
  s.items = [];
  // (Crates still on the rail drop in with the jump: just the fuel.)
  s.ship.fuel = Math.min(T.fuelMax, s.ship.fuel + T.cargoFuel * s.cargo.length);
  s.cargo = [];
  for (const c of s.crew) c.carryCargo = null;
  s.ship.inStorm = false;
  s.ship.vel = { x: 0, y: 0 };
  s.ship.stick = { x: 0, y: 0 };
  s.ship.burning = false;
  s.ship.thrust = 0;
  s.ship.inNebula = false;
  s.ship.needle = Math.min(s.ship.needle, 0.2);
  // Unbought trader wares go; boxes you own stay for the build break.
  s.boxes = s.boxes.filter((b) => b.state === "owned");
  for (const t of s.things) { t.shorted = false; t.progress = 0; t.user = null; if (t.kind === "socket") t.dark = false; }
}

/** After the jump flash: a build break (or the port, if it's next). */
export function updateJump(s: GameState) {
  if (s.phaseTime < T.jumpTime) return;
  if (twistDue(s)) { s.system = null; s.stop = null; startTwist(s); setPhase(s, "twist"); return; }
  endTwist(s);
}

/** The jump's over (and any twist chosen): on to the break or the port. */
export function endTwist(s: GameState) {
  const here = s.map.nodes[s.map.current];
  const next = here.next.map((id) => s.map.nodes[id]);
  if (next.length === 1 && next[0].system === "port") { enterNode(s, next[0].id); return; }
  s.system = null;
  s.stop = null;
  startBuild(s, "break");
  setPhase(s, "build");
}

/** The route fork: a 10 s tug-of-war, or straight on if there's only one lane. */
export function toFork(s: GameState) {
  const next = s.map.nodes[s.map.current].next;
  if (next.length <= 1) { enterNode(s, next[0]); return; }
  const spread = 0.5;
  s.fork = {
    lanes: next.map((node, i) => ({ node, angle: (i - (next.length - 1) / 2) * spread })),
    nose: 0, noseVel: 0, timeLeft: T.forkTime,
  };
  for (const c of s.crew) c.pointer = { x: 0, y: 0 };
  setPhase(s, "fork");
}

/** The nose follows the sum of everyone's sticks, with weight. Filler bots abstain. */
export function updateFork(s: GameState, inputs: readonly Input[], dt: number) {
  const f = s.fork!;
  let pull = 0;
  const people = s.crew.some((c) => c.control === "human");
  for (const c of s.crew) {
    const inp = inputs[c.id];
    if (!inp || (people && c.control !== "human")) continue;
    c.pointer = { x: inp.sx, y: inp.sy };
    pull += inp.sx;
  }
  f.noseVel += (pull * T.forkPull - f.nose * T.forkSpring - f.noseVel * T.forkDamp) * dt;
  f.nose = Math.max(-0.9, Math.min(0.9, f.nose + f.noseVel * dt));
  f.timeLeft -= dt;
  if (f.timeLeft > 0) return;
  let best = f.lanes[0];
  for (const l of f.lanes) if (Math.abs(l.angle - f.nose) < Math.abs(best.angle - f.nose)) best = l;
  s.events.push({ type: "lane", node: best.node });
  s.fork = null;
  enterNode(s, best.node);
}

export function end(s: GameState, how: "won" | "lost", reason: string) {
  const sys = s.stop?.system ?? s.map.nodes[s.map.current]?.system;
  s.log.endedAt = sys ? STOP_OF_SYSTEM[sys] : null;
  s.log.endReason = reason;
  releaseAll(s);
  setPhase(s, how);
  s.events.push({ type: how, reason });
}

/** Places done in the current system, by kind (for the TV's summary). */
export function doneHere(s: GameState): Partial<Record<PlaceKind, number>> {
  return sysLog(s)?.done ?? {};
}
