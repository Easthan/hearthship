// The sector map (redesign §2): a small graph read left to right.
//
//   col 0        col 1                 col 2   col 3
//   system 1 ─┬─ system 2 (a) ─┬─ port ─── system 3: the Lantern Moth's
//   (calm)    ├─ system 2 (b) ─┤           (she arrives a little after you do)
//             └─ system 2 (c) ─┘   (c only sometimes)
//
// System 1 is always calm (no pirates). The port is a build break with more on offer and a repair.

import { int, shuffle } from "./rng.ts";
import { STOP_OF_SYSTEM, T } from "./tuning.ts";
import type { GameState, MapNode, SectorMap, SystemKind } from "./types.ts";

export function makeMap(s: GameState): SectorMap {
  const choices = shuffle(s, ["pirate", "nebula", "calm"] as SystemKind[]);
  const n1 = int(s, 2, 3);
  const c1 = choices.slice(0, n1);
  if (!c1.includes("pirate")) c1[c1.length - 1] = "pirate";
  return build([["calm"], c1, ["port"], ["boss"]]);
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
        time: 0, next: [],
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
