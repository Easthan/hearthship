// The one entry point that moves the game on: step(state, inputs, dt) at a fixed 60 Hz.
// Deterministic: the same seed and the same inputs give the same state, tick for tick
// (check with hash()).

import { updateArms } from "./arms.ts";
import { updateBoss } from "./boss.ts";
import { updateBuild } from "./build.ts";
import { syncCompat } from "./compat.ts";
import { updateCrew } from "./crew.ts";
import { updateDamage } from "./damage.ts";
import { updateDirector, updateHeat, updateHelpers } from "./director.ts";
import { updateCargo, updateFlotsam, updatePassengers } from "./ferry.ts";
import { updateFlight, updateFront } from "./flight.ts";
import { endBuild, endTwist, updateFork, updateJump, updateLaunch, updateLobby, updateSystem } from "./flow.ts";
import { useHull } from "./grid.ts";
import { updateGoal, updatePlaces } from "./places.ts";
import { updateMachines } from "./machines.ts";
import { updateMission } from "./missions.ts";
import { updatePower } from "./power.ts";
import { updateWaves } from "./waves.ts";
import { updateHappening } from "./happenings.ts";
import { updateEnemies, updateGuns, updateShots } from "./threats.ts";
import { updateTwist } from "./twists.ts";
import { updateHazards } from "./hazards.ts";
import { updateConditions } from "./conditions.ts";
import { T } from "./tuning.ts";
import type { GameState, Input } from "./types.ts";

/**
 * Advance the game by one tick. `inputs[i]` is crew member i's phone (or bot) input this tick;
 * missing entries count as no input. Mutates `s`; this tick's events are in `s.events`.
 */
export function step(s: GameState, inputs: readonly Input[], dt: number = T.dt) {
  s.events = [];
  useHull(s); // this game's floor plan (grid.ts is shared by every game in the process)
  s.tick++;
  s.time += dt;
  s.phaseTime += dt;
  if (s.phase !== "won" && s.phase !== "lost") s.log.time += dt;

  switch (s.phase) {
    case "lobby":
      updateCrew(s, inputs, dt);
      updateLobby(s, inputs, dt);
      break;
    case "launch":
      updateCrew(s, inputs, dt);
      updateLaunch(s);
      break;
    case "build":
      updateCrew(s, inputs, dt);
      if (s.tick % 15 === 0) updateHelpers(s);
      if (updateBuild(s, inputs, dt)) endBuild(s);
      break;
    case "system":
      updateCrew(s, inputs, dt);
      updateFlight(s, dt);
      updateFront(s, dt);
      updatePlaces(s, dt);
      updateConditions(s, dt);
      updateGoal(s);
      updateArms(s, dt);
      updateMachines(s, dt);
      updateGuns(s, dt);
      updateShots(s, dt);
      updateWaves(s, dt);
      updateEnemies(s, dt);
      updateHappening(s, dt);
      updateHazards(s, dt);
      updateFlotsam(s, dt);
      updatePassengers(s, dt);
      updateCargo(s, dt);
      updateMission(s, dt);
      updateBoss(s, dt);
      updateDamage(s, dt);
      updatePower(s, dt);
      updateHeat(s);
      updateDirector(s, dt);
      if (s.tick % 15 === 0) updateHelpers(s);
      updateSystem(s, dt);
      break;
    case "jump":
      updateCrew(s, inputs, dt);
      updateJump(s);
      break;
    case "twist":
      if (updateTwist(s, inputs, dt)) endTwist(s);
      break;
    case "fork":
      updateFork(s, inputs, dt);
      break;
    case "stop": case "shop": case "port": // v1 phases: never entered in rules v2
    case "won": case "lost":
      break;
  }
  syncCompat(s);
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
