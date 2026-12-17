// The one entry point that moves the game on: step(state, inputs, dt) at a fixed 60 Hz.
// Deterministic: the same seed and the same inputs give the same state, tick for tick
// (check with hash()).

import { updateBoss } from "./boss.ts";
import { updateCrew } from "./crew.ts";
import { updateDamage } from "./damage.ts";
import { updateDirector, updateHeat } from "./director.ts";
import { updateFerry } from "./ferry.ts";
import { enterNode, leavePort, toFork, updateFork, updateJump, updateLobby, updateStop } from "./flow.ts";
import { updatePower } from "./power.ts";
import { updateShop } from "./shop.ts";
import { updateEnemies, updateGun, updateHelm, updateRocks, updateShots, updateSystems } from "./threats.ts";
import { T } from "./tuning.ts";
import type { GameState, Input } from "./types.ts";

/**
 * Advance the game by one tick. `inputs[i]` is crew member i's phone (or bot) input this tick;
 * missing entries count as no input. Mutates `s`; this tick's events are in `s.events`.
 */
export function step(s: GameState, inputs: readonly Input[], dt: number = T.dt) {
  s.events = [];
  s.tick++;
  s.time += dt;
  s.phaseTime += dt;
  if (s.phase !== "won" && s.phase !== "lost") s.log.time += dt;

  switch (s.phase) {
    case "lobby":
      updateCrew(s, inputs, dt);
      updateLobby(s, inputs, dt);
      return;
    case "launch":
      updateCrew(s, inputs, dt);
      if (s.phaseTime >= T.launchTime) enterNode(s, s.map.nodes[0].id);
      return;
    case "stop":
      updateCrew(s, inputs, dt);
      updateHelm(s, dt);
      updateGun(s, dt);
      updateShots(s, dt);
      updateEnemies(s, dt);
      updateRocks(s, dt);
      updateFerry(s, dt);
      updateBoss(s, dt);
      updateDamage(s, dt);
      updateSystems(s, dt);
      updatePower(s, dt);
      updateHeat(s);
      updateDirector(s, dt);
      updateStop(s, dt);
      return;
    case "jump":
      updateCrew(s, inputs, dt);
      updateJump(s);
      return;
    case "shop":
      if (updateShop(s, inputs, dt)) toFork(s);
      return;
    case "port":
      if (updateShop(s, inputs, dt)) leavePort(s);
      return;
    case "fork":
      updateFork(s, inputs, dt);
      return;
    case "won": case "lost":
      return;
  }
}

/** A 32-bit FNV-1a hash of the whole state, as hex. Equal hashes = equal states. */
export function hash(s: GameState): string {
  const str = JSON.stringify(s);
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** A deep copy (the state is plain data). */
export const cloneState = (s: GameState): GameState => JSON.parse(JSON.stringify(s));
