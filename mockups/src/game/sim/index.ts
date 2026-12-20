// Hearthship's rules engine (rules v2, after the first playtest). Pure TypeScript: no DOM, no
// Three.js, no clocks, no Math.random.
//
//   const s = newGame({ seed: 7, crew: [{ name: "Mia", color: 0xff6fae, control: "human" }] });
//   startRun(s);                       // or hold the button 1.5 s in the lobby
//   step(s, [{ sx, sy, btn, shout }]); // 60 times a second; read s.events for effects
//
// Where things are:
//   types.ts     the whole state (GameState), inputs and events: what a renderer draws (read its header)
//   grid.ts      the ship's floor grid, tiles, hull, and the ship <-> world frames
//   build.ts     placed things, boxes, the build break      tuning.ts  every number; parts.ts the parts
//   crew.ts      walking and the big button's context      power.ts   beads, the Core, surges, parts
//   flight.ts    the helm, the ship's motion, the Devourer's front
//   places.ts    star systems and their places              threats.ts guns, shots, pirates, larvae
//   ferry.ts     the hatch: catching, pods, passengers, trading
//   damage.ts    fires, breaches, shorts                    director.ts heat, chores, the helper arrow
//   boss.ts      the Lantern Moth                           flow.ts    phases, jumps, scrap, the fork
//   missions.ts  the stretch's job and its reward
//   map.ts       the sector graph                           nav.ts     walking routes (bots, passengers)
//   layout.ts, shop.ts, compat.ts: v1 leftovers kept so the old renderer compiles (deprecated)

export * from "./types.ts";
export { T, crewFactor } from "./tuning.ts";
export { PARTS, PART_IDS } from "./parts.ts";
export type { PartDef, PartId, Rarity } from "./parts.ts";
export * as layout from "./layout.ts";
export * as grid from "./grid.ts";
export { newGame, addCrew, setControl, CREW_COLORS, CREW_NAMES } from "./state.ts";
export type { NewGameOptions } from "./state.ts";
export { step, hash, cloneState } from "./step.ts";
export { startRun, enterNode, targetFactor, endBuild } from "./flow.ts";
export { buttonIcon, contextOf } from "./crew.ts";
export type { Act } from "./crew.ts";
export { canBuy, canBuyBox } from "./shop.ts";
export { slotT } from "./power.ts";
export { navStep, pathLength } from "./nav.ts";
export { SPECIES, hatchPoint } from "./ferry.ts";
export { anyGunReaches, gunArc, gunMuzzle, gunReaches } from "./threats.ts";
export { hearthSpeed } from "./power.ts";
export { MISSION_KINDS, MISSION_REWARDS } from "./missions.ts";
