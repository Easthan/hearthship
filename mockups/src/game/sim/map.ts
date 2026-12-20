// The sector map (redesign §2; Ethan 18 Dec: more stretches of about two minutes, not fewer long
// ones): a small graph read left to right. A won run is eight stretches, with a build break
// between each and two ports:
//
//   1 calm -< 2 >-< 3 >- PORT -< 4 >-< 5 quiet >-< 6 >- PORT -< 7 >- 8: the Lantern Moth's
//
// The shape is STRETCHES below: trouble rises (T.danger), with breathers at the ports and the
// quiet fifth stretch. "-<" is a fork: two lanes, sometimes three, never two alike, always one
// through pirate territory (more trouble, more scrap: MapNode.pay).
//
// Each system node also carries what it will be like (variety.ts): its condition, set-piece, route
// shape and biome, so the fork can show the choice ("an ion storm with a derelict" or "a whale
// pod in a canyon"). No condition or set-piece comes twice running: dealAhead() makes sure of it
// for the lanes ahead of whichever one the crew took.

import { fitMissions } from "./missions.ts";
import { int, pick, seedRng, shuffle } from "./rng.ts";
import { SETPIECES, SHAPES, dealSetpieces, pickCondition } from "./variety.ts";
import { STOP_OF_SYSTEM, T } from "./tuning.ts";
import type { ConditionKind, GameState, MapNode, SectorMap, SetpieceKind, SystemKind } from "./types.ts";

/** The run's columns: a single calm system, a fork (how many lanes), a quiet fork, a port, the finale. */
type Column = "calm" | "fork2" | "fork3" | "quiet" | "port" | "boss";
const STRETCHES: readonly Column[] = ["calm", "fork3", "fork2", "port", "fork3", "quiet", "fork3", "port", "fork2", "boss"];

export function makeMap(s: GameState): SectorMap {
  const map = build(STRETCHES.map((c): SystemKind[] => {
    if (c === "calm" || c === "port" || c === "boss") return [c];
    if (c === "quiet") return shuffle(s, ["calm", "nebula"] as SystemKind[]);
    const lanes = shuffle(s, ["pirate", "nebula", "calm"] as SystemKind[]).slice(0, c === "fork3" ? int(s, 2, 3) : 2);
    if (!lanes.includes("pirate")) lanes[lanes.length - 1] = "pirate";
    return lanes;
  }));
  // What each system will be like.
  const fl = s.run.flavour;
  const deal = dealSetpieces(s.seed, fl);
  let k = 0;
  let before: ConditionKind[] = [], used: ConditionKind[] = [], col = 0;
  for (const n of map.nodes) {
    const index = stopIndexOf(map, n.id);
    n.stretch = index;
    if (n.system === "port") { n.condition = "clear"; n.setpiece = "none"; n.shape = "straight"; n.biome = fl.biomes[(index - 1) % fl.biomes.length]; continue; }
    if (n.col !== col) { before = used; used = []; col = n.col; }
    n.quiet = STRETCHES[n.col] === "quiet";
    n.biome = fl.biomes[(index - 1) % fl.biomes.length];
    n.shape = pick(s, SHAPES);
    // System 1, the quiet stretch and the Moth's are gentle; a pirate system leans to pirate territory.
    const gentle = index === 1 || n.quiet || n.system === "boss";
    const avoid: ConditionKind[] = [...before, ...used, ...(n.system === "boss" ? ["ionStorm" as const] : [])];
    n.condition = !gentle && n.system === "pirate" && fl.conditions.includes("pirates") && !avoid.includes("pirates") ? "pirates"
      : pickCondition(s, fl, gentle, avoid);
    used.push(n.condition);
    n.setpiece = n.system === "boss" ? "moth" : deal[k++ % deal.length];
    n.pay = n.quiet || n.system === "boss" ? 0 : T.lanePay[n.system] ?? 0;
  }
  return map;
}

/**
 * The lanes ahead of a system you've just flown into (past the port, if that's next): any that
 * would repeat its condition or set-piece, or match another lane, is dealt again. Own generator
 * (seed and node), so it changes nothing else.
 */
export function dealAhead(s: GameState, node: number) {
  const here = s.map.nodes[node];
  if (here.system === "port" || here.system === "boss") return;
  let next = here.next.map((id) => s.map.nodes[id]);
  if (next.length === 1 && next[0].system === "port") next = next[0].next.map((id) => s.map.nodes[id]);
  const h = { rng: seedRng((s.seed ^ 0x2d0a1) + node * 7919) };
  const conds: ConditionKind[] = [here.condition], pieces: SetpieceKind[] = [here.setpiece];
  for (const n of next) {
    if (conds.includes(n.condition)) {
      n.condition = pickCondition(h, s.run.flavour, !!n.quiet || n.system === "boss", [...conds, ...(n.system === "boss" ? ["ionStorm" as const] : [])]);
    }
    conds.push(n.condition);
    if (n.system === "boss") continue;
    if (pieces.includes(n.setpiece)) n.setpiece = pick(h, SETPIECES.filter((p) => !pieces.includes(p)));
    pieces.push(n.setpiece);
  }
  // (Their missions still have to suit what they hold now.)
  fitMissions(s, next, here.mission?.kind ?? null);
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
  return { nodes, current: -1, visited: [], stretches: index };
}

/** The 1-based stretch number of a node (a port counts as the stretch after it). */
export function stopIndexOf(map: SectorMap, node: number) {
  const n = map.nodes[node];
  return map.nodes.filter((m) => m.col < n.col && m.lane === 0 && m.system !== "port").length + 1;
}
