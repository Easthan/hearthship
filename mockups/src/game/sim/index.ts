// Hearthship's rules engine. Pure TypeScript: no DOM, no Three.js, no clocks, no Math.random.
//
//   const s = newGame({ seed: 7, crew: [{ name: "Mia", color: 0xff6fae, control: "human" }] });
//   startRun(s);                     // or hold the button 1.5 s in the lobby
//   step(s, [{ sx, sy, btn, shout }]); // 60 times a second; read s.events for effects
//
// Where things are:
//   types.ts     the whole state (GameState), inputs and events: what a renderer draws
//   layout.ts    the wreck's floor, stations, sockets, part slots and hull, in TV-frame pixels
//   tuning.ts    every number; parts.ts the part list
//   crew.ts      walking and the big button's context (buttonIcon for the phone)
//   power.ts     beads, the Core, surges, parts      threats.ts  helm, gun, enemies, rocks
//   damage.ts    fires, breaches, shorts             ferry.ts    hatch, pods, passengers
//   boss.ts      the Lantern Moth                    director.ts heat and events
//   flow.ts      phases, jumps, scrap, the fork      shop.ts     the shelf and the port
//   map.ts       the sector graph                    nav.ts      walking routes (bots, passengers)

export * from "./types.ts";
export { T, crewFactor } from "./tuning.ts";
export { PARTS, PART_IDS } from "./parts.ts";
export type { PartDef, PartId, Rarity } from "./parts.ts";
export * as layout from "./layout.ts";
export { newGame, addCrew, setControl, CREW_COLORS, CREW_NAMES } from "./state.ts";
export type { NewGameOptions } from "./state.ts";
export { step, hash, cloneState } from "./step.ts";
export { startRun, enterNode, targetFactor } from "./flow.ts";
export { buttonIcon, contextOf } from "./crew.ts";
export type { Act } from "./crew.ts";
export { canBuy } from "./shop.ts";
export { slotT } from "./power.ts";
export { navStep, pathLength } from "./nav.ts";
export { SPECIES } from "./ferry.ts";
