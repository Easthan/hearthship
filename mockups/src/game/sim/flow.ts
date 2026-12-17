// The run's flow (design §7): lobby -> launch -> stop -> jump -> shop shelf -> fork -> stop ...
// port ... boss -> won / lost. Also the reactor needle, jump scrap and bites.

import { startBoss } from "./boss.ts";
import { releaseAll } from "./crew.ts";
import { hurt } from "./damage.ts";
import { startDirector } from "./director.ts";
import { clearFerry } from "./ferry.ts";
import { stopIndexOf } from "./map.ts";
import { resetPower } from "./power.ts";
import { makeShop } from "./shop.ts";
import { clearOutside } from "./threats.ts";
import { T, crewFactor } from "./tuning.ts";
import type { GameState, Input, Phase } from "./types.ts";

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
  setPhase(s, "launch");
  s.ship.cruise = 60;
}

/** The crew factor for jump targets: people count more than filler bots (§6.5). */
export function targetFactor(s: GameState) {
  const humans = s.crew.filter((c) => c.control === "human").length;
  return crewFactor(humans, s.crew.length - humans);
}

/** Fly into a map node. The first stop is free; every later jump burns 1 fuel (fumes if none). */
export function enterNode(s: GameState, node: number) {
  const n = s.map.nodes[node];
  const first = s.map.current < 0;
  s.map.current = node;
  s.map.visited.push(node);
  let fumes = false;
  if (!first) { if (s.ship.fuel > 0) s.ship.fuel--; else fumes = true; }
  releaseAll(s);
  s.damage = [];
  for (const st of Object.values(s.stations)) { st.shorted = false; st.progress = 0; }
  s.ship.vx = 0;
  s.events.push({ type: "arrive", kind: n.kind });
  if (n.kind === "port") {
    s.stop = null;
    s.shop = makeShop(s, "port");
    setPhase(s, "port");
    return;
  }
  const factor = targetFactor(s);
  const index = stopIndexOf(s.map, node);
  s.stop = { node, kind: n.kind, index, t: 0, fumes };
  const time = n.time * (fumes ? 0.5 : 1) * (s.opts.cozy ? 1.4 : 1);
  s.devourer = { timeLeft: time, total: time };
  s.ship.cruise = 120;
  if (n.kind === "boss") {
    const hp = Math.round(n.target * factor * T.bossCrewTrim(s.crew.length));
    resetPower(s, hp);
    startBoss(s, hp);
  } else {
    resetPower(s, Math.round(n.target * factor));
    s.moth = null;
  }
  startDirector(s);
  setPhase(s, "stop");
}

/** Each tick of a stop: the clock, the needle, and how it ends. */
export function updateStop(s: GameState, dt: number) {
  const stop = s.stop!;
  stop.t += dt;
  s.log.actionTime += dt;
  if (stop.t >= T.arrival) s.devourer.timeLeft = Math.max(0, s.devourer.timeLeft - dt);
  updateReactor(s, dt);
  if (Math.floor(s.log.actionTime) !== Math.floor(s.log.actionTime - dt)) s.log.hotSamples.push(s.director.hotNow);

  if (s.ship.hull <= 0) return end(s, "lost", "hull");
  if (stop.kind === "boss") {
    if (s.moth && s.moth.hp <= 0) {
      s.ship.scrap += T.bossScrap; s.log.scrapEarned += T.bossScrap;
      return end(s, "won", "boss beaten");
    }
    if (s.devourer.timeLeft <= 0) return end(s, "lost", "devourer");
    return;
  }
  if (s.stations.lever.progress >= 1) return jump(s);
  if (s.devourer.timeLeft <= 0) return jump(s);
}

/** The reactor needle drifts out of the green; 40 s out of it and a power cell goes dark. */
function updateReactor(s: GameState, dt: number) {
  const ship = s.ship;
  if (s.stop!.t < T.arrival) return;
  ship.needle = Math.min(1, ship.needle + T.needleDrift * dt);
  if (ship.needle >= T.needleGreen) {
    ship.needleHot += dt;
    if (ship.needleHot >= T.needleDarkAfter) {
      ship.needleHot = 0;
      const cell = s.cells.find((c) => c.socket !== null && !c.dark);
      if (cell) { cell.dark = true; s.events.push({ type: "cellDark", cell: cell.id }); }
    }
  } else {
    ship.needleHot = 0;
    for (const c of s.cells) c.dark = false;
  }
}

/** Jump away from a normal stop: scrap if the gauge was full, a bite if not. */
export function jump(s: GameState) {
  const j = s.jump, stop = s.stop!;
  const full = j.gauge >= j.target;
  let scrap = 0;
  const over = j.gauge / j.target - 1;
  if (full) {
    s.log.overcharges.push(over);
    scrap += T.clearScrap[stop.index] ?? 3;
    scrap += Math.floor(s.devourer.timeLeft / 10);
    scrap += Math.min(4, Math.floor(over / 0.25));
    if (s.parts.includes("furnace")) s.ship.furnace = Math.round((j.gauge - j.target) * 0.25);
  } else {
    const dmg = Math.ceil(T.biteMax * (1 - j.gauge / j.target));
    hurt(s, dmg, 880, 860, "bite", true);
    s.log.bites++;
    s.log.biteDamage += dmg;
    s.events.push({ type: "bite", damage: dmg });
  }
  scrap += Math.min(3, Math.floor(s.ship.scrap / 5)); // interest
  s.ship.scrap += scrap;
  s.log.scrapEarned += scrap;
  s.log.stopsCleared++;
  s.events.push({ type: "jump", overcharge: full ? over : -1, scrap });
  leaveStop(s);
  if (s.ship.hull <= 0) return end(s, "lost", "bite");
  setPhase(s, "jump");
}

function leaveStop(s: GameState) {
  releaseAll(s);
  clearOutside(s);
  clearFerry(s);
  s.damage = [];
  s.items = [];
  s.ship.vx = 0;
  s.ship.needle = Math.min(s.ship.needle, 0.2);
  for (const st of Object.values(s.stations)) { st.shorted = false; st.progress = 0; }
}

/** After the jump flash: the shelf (unless a port is next), then the fork. */
export function updateJump(s: GameState) {
  if (s.phaseTime < T.jumpTime) return;
  const here = s.map.nodes[s.map.current];
  const next = here.next.map((id) => s.map.nodes[id]);
  if (here.kind !== "port" && !next.every((n) => n.kind === "port")) {
    s.shop = makeShop(s, "shelf");
    setPhase(s, "shop");
  } else toFork(s);
}

/** The route fork: a 10 s tug-of-war, or straight on if there's only one lane. */
export function toFork(s: GameState) {
  s.shop = null;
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
  for (const c of s.crew) {
    const inp = inputs[c.id];
    if (!inp || c.control !== "human") continue;
    c.pointer = { x: inp.sx, y: inp.sy };
    pull += inp.sx;
  }
  // A spring back to straight ahead: pulls that cancel out leave the nose at 0 (the middle lane),
  // and one stick held hard settles it at 0.8 (past the side lanes at ±0.5).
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

/** The port is done (everyone ready): jump out to the fork. */
export function leavePort(s: GameState) {
  s.log.stopsCleared++;
  s.shop = null;
  s.events.push({ type: "jump", overcharge: -1, scrap: 0 });
  setPhase(s, "jump");
}

export function end(s: GameState, how: "won" | "lost", reason: string) {
  s.log.endedAt = s.stop?.kind ?? s.map.nodes[s.map.current]?.kind ?? null;
  s.log.endReason = reason;
  releaseAll(s);
  setPhase(s, how);
  s.events.push({ type: how, reason });
}
