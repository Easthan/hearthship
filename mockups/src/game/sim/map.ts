// The sector map (redesign §2): a small graph read left to right.
//
//   col 0        col 1                 col 2   col 3
//   system 1 ─┬─ system 2 (a) ─┬─ port ─── system 3: the Lantern Moth's
//   (calm)    ├─ system 2 (b) ─┤           (she arrives a little after you do)
//             └─ system 2 (c) ─┘   (c only sometimes)
//
// System 1 is always calm (no pirates). The port is a build break with more on offer and a repair.
// Each system node also carries what it will be like (variety.ts): its condition, set-piece, route
// shape and biome, so the fork can show the choice ("an ion storm with a derelict" or "a whale
// pod in a canyon"). Lanes at the fork never share a condition.

import { int, pick, shuffle } from "./rng.ts";
import { SHAPES, dealSetpieces, pickCondition } from "./variety.ts";
import { STOP_OF_SYSTEM, T } from "./tuning.ts";
import type { ConditionKind, GameState, MapNode, SectorMap, SystemKind } from "./types.ts";

export function makeMap(s: GameState): SectorMap {
  const choices = shuffle(s, ["pirate", "nebula", "calm"] as SystemKind[]);
  const n1 = int(s, 2, 3);
  const c1 = choices.slice(0, n1);
  if (!c1.includes("pirate")) c1[c1.length - 1] = "pirate";
  const map = build([["calm"], c1, ["port"], ["boss"]]);
  // What each system will be like.
  const fl = s.run.flavour;
  const deal = dealSetpieces(s.seed, fl);
  let k = 0;
  // Never the same condition twice running: the fork's lanes each differ from system 1 and from
  // each other, and the Moth's system from every lane (whichever one the crew took).
  const used: ConditionKind[] = [];
  let first = null as ConditionKind | null;
  for (const n of map.nodes) {
    const index = stopIndexOf(map, n.id);
    if (n.system === "port") { n.condition = "clear"; n.setpiece = "none"; n.shape = "straight"; n.biome = fl.biomes[1]; continue; }
    if (n.system === "boss") { n.condition = pickCondition(s, fl, true, ["ionStorm", ...used]); n.setpiece = "moth"; n.shape = pick(s, SHAPES); n.biome = fl.biomes[2]; continue; }
    // System 1 gentle; the fork's lanes each different (a pirate system leans to pirate territory).
    const gentle = index === 1;
    const avoid: ConditionKind[] = gentle ? [] : first ? [...used, first] : used;
    n.condition = !gentle && n.system === "pirate" && fl.conditions.includes("pirates") && !avoid.includes("pirates") ? "pirates"
      : pickCondition(s, fl, gentle, avoid);
    if (gentle) first = n.condition;
    else used.push(n.condition);
    n.setpiece = deal[k++ % deal.length];
    n.shape = pick(s, SHAPES);
    n.biome = fl.biomes[(index - 1) % fl.biomes.length];
  }
  return map;
}

function build(cols: SystemKind[][]): SectorMap {
  const nodes: MapNode[] = [];
  let index = 0;
  cols.forEach((col, c) => {
    if (col[0] !== "port") index++;
    col.forEach((system, lane) => {
      nodes.push({
        id: nodes.length, col: c, lane, system, kind: STOP_OF_SYSTEM[system],
        target: system === "boss" ? T.bossHp : system === "port" ? 0 : Math.round(T.targets[index] * T.targetScale),
        time: 0, next: [], condition: "clear", setpiece: "none", shape: "winding", biome: "dustbelt",
      });
    });
  });
  for (const n of nodes) n.next = nodes.filter((m) => m.col === n.col + 1).map((m) => m.id);
  return { nodes, current: -1, visited: [] };
}

/** The 1-based system number of a node (the port counts as the system before it). */
export function stopIndexOf(map: SectorMap, node: number) {
  const n = map.nodes[node];
  return Math.min(3, map.nodes.filter((m) => m.col < n.col && m.lane === 0 && m.system !== "port").length + 1);
}
