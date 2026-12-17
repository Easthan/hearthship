// The sector map: a small branching graph read left to right (design §7.2, §9.2).
//
//   col 0      col 1         col 2   col 3        col 4
//   stop 1 ─┬─ stop 2 (a) ─┬─ port ─┬─ stop 3 (a) ─┬─ boss
//           ├─ stop 2 (b) ─┤        └─ stop 3 (b) ─┘
//           └─ stop 2 (c) ─┘   (c only sometimes)
//
// So every path has 3 stops, a port and the boss, with two forks (after stop 1 and after the port).

import { int, pickWeighted } from "./rng.ts";
import { STOP_WEIGHTS, T } from "./tuning.ts";
import type { GameState, MapNode, SectorMap, StopKind } from "./types.ts";

export function makeMap(s: GameState): SectorMap {
  for (let tries = 0; tries < 50; tries++) {
    const draw = (): StopKind => pickWeighted(s, STOP_WEIGHTS, ([, w]) => w)[0];
    const c0 = [draw()];
    const c1: StopKind[] = [];
    const n1 = int(s, 2, 3);
    while (c1.length < n1) { const k = draw(); if (!c1.includes(k)) c1.push(k); }
    const c3: StopKind[] = [];
    while (c3.length < 2) { const k = draw(); if (!c3.includes(k)) c3.push(k); }
    // Never the same stop type three times in a row along any path.
    const triple = c1.some((b) => b === c0[0] && c3.includes(b));
    // At least one combat and one ferry somewhere.
    const all = [...c0, ...c1, ...c3];
    if (triple || !all.includes("combat") || !all.includes("ferry")) continue;
    return build([c0, c1, ["port"], c3, ["boss"]]);
  }
  return build([["combat"], ["ferry", "hazard"], ["port"], ["combat", "ferry"], ["boss"]]);
}

function build(cols: StopKind[][]): SectorMap {
  const nodes: MapNode[] = [];
  let stopIndex = 0;
  cols.forEach((col, c) => {
    if (col[0] !== "port" && col[0] !== "boss") stopIndex++;
    col.forEach((kind, lane) => {
      nodes.push({
        id: nodes.length, col: c, lane, kind,
        target: kind === "boss" ? T.bossHp : kind === "port" ? 0 : Math.round(T.targets[stopIndex] * T.targetScale),
        time: kind === "boss" ? T.bossTime : kind === "port" ? 0 : T.stopTime[stopIndex],
        next: [],
      });
    });
  });
  for (const n of nodes) n.next = nodes.filter((m) => m.col === n.col + 1).map((m) => m.id);
  return { nodes, current: -1, visited: [] };
}

/** The 1-based stop number of a node (ports and the boss count as the stop before them). */
export function stopIndexOf(map: SectorMap, node: number) {
  const n = map.nodes[node];
  return Math.min(3, map.nodes.filter((m) => m.col < n.col && m.lane === 0 && m.kind !== "port" && m.kind !== "boss").length + 1);
}
