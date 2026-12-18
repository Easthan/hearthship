// EACH ADVENTURE IS UNIQUE (Ethan 17 Dec: "a lot of the point of this game was that things were
// going to be modular and procedural ... each adventure was unique"). The run's character is
// decided from the seed when the game is made:
//
// - a FLAVOUR (which stretch of the galaxy this is: the Boneyard full of wrecks, the Wilds full of
//   whales and storms, the Trade Lanes, Raider Reach, the Squalls, or the mixed Frontier), which
//   sets the biome order, which places are common or rare, and which CONDITIONS its systems have;
// - per system (on the map, so the fork can show it): a condition, a SET-PIECE (a derelict to
//   salvage, a canyon, an island splitting the lane, a leviathan), a route shape and a biome;
// - STARTING GEAR (what the starter kit has extra), on top of the hull's own seeded style.
//
// Uses its own generator (seeded from the run's seed), so the ship and the flavour depend only on
// the seed, not on anything that happens.

import { int, pick, seedRng, shuffle } from "./rng.ts";
import type { Biome, ConditionKind, FlavourKind, GearKind, PlaceKind, RouteShape, RunFlavour, SetpieceKind } from "./types.ts";
import { CONDITION_KINDS } from "./types.ts";

export const BIOMES: readonly Biome[] = ["dustbelt", "icefield", "glowreef", "emberdrift"];
export const FLAVOURS: readonly FlavourKind[] = ["frontier", "boneyard", "wilds", "tradelanes", "raiderreach", "squalls"];
export const GEARS: readonly GearKind[] = ["gunner", "hauler", "trader", "tinker", "cozy", "scout"];
export const SETPIECES: readonly SetpieceKind[] = ["derelict", "canyon", "island", "leviathan"];
export const SHAPES: readonly RouteShape[] = ["winding", "straight", "sbend", "zigzag"];

interface FlavourDef {
  common: PlaceKind[];
  rare: PlaceKind[];
  /** Conditions its systems draw from (repeats = more likely). */
  conditions: ConditionKind[];
  /** A biome it likes to start in (or null), and gear it tends to start with. */
  biome: Biome | null;
  gear: GearKind[];
  /** Set-pieces it favours (listed first when they're dealt out). */
  setpieces: SetpieceKind[];
}

const DEFS: Record<FlavourKind, FlavourDef> = {
  frontier: { common: [], rare: [], conditions: ["clear", "meteors", "whales", "convoy", "graveyard", "ionStorm", "pirates"], biome: null, gear: [...GEARS], setpieces: [] },
  boneyard: { common: ["cloud", "rock"], rare: ["whale"], conditions: ["graveyard", "graveyard", "meteors", "convoy", "pirates"], biome: "dustbelt", gear: ["hauler", "tinker"], setpieces: ["derelict", "canyon"] },
  wilds: { common: ["whale", "comet", "nebula"], rare: ["trader"], conditions: ["whales", "whales", "ionStorm", "meteors", "clear"], biome: "glowreef", gear: ["scout", "cozy"], setpieces: ["leviathan", "island"] },
  tradelanes: { common: ["trader", "pod"], rare: ["rock"], conditions: ["convoy", "convoy", "pirates", "whales", "clear"], biome: null, gear: ["trader", "cozy"], setpieces: ["derelict", "island"] },
  raiderreach: { common: ["pirates", "rock"], rare: ["pod"], conditions: ["pirates", "pirates", "meteors", "graveyard"], biome: "emberdrift", gear: ["gunner", "gunner", "tinker"], setpieces: ["canyon", "derelict"] },
  squalls: { common: ["nebula", "comet"], rare: ["cloud"], conditions: ["ionStorm", "ionStorm", "meteors", "whales"], biome: "icefield", gear: ["scout", "gunner"], setpieces: ["island", "canyon"] },
};

/** Conditions gentle enough for system 1 and the Moth's system (no extra attackers or meteors). */
export const GENTLE: readonly ConditionKind[] = ["clear", "whales", "convoy", "graveyard", "ionStorm"];

/** The run's flavour, from its seed. */
export function makeFlavour(seed: number): RunFlavour {
  const h = { rng: seedRng(seed ^ 0xf1a70e) };
  const kind = pick(h, FLAVOURS);
  const d = DEFS[kind];
  let biomes = shuffle(h, BIOMES);
  if (d.biome && h.rng % 3 !== 0) biomes = [d.biome, ...biomes.filter((b) => b !== d.biome)];
  return {
    kind, biomes, common: d.common.slice(), rare: d.rare.slice(), conditions: d.conditions.slice(),
    gear: pick(h, d.gear), look: int(h, 1, 0x7fffffff),
  };
}

/** The set-pieces for a run's systems, in the order they're dealt (its favourites first, then the rest shuffled). */
export function dealSetpieces(seed: number, flavour: RunFlavour): SetpieceKind[] {
  const h = { rng: seedRng(seed ^ 0x5e7e1ce) };
  const fav = shuffle(h, DEFS[flavour.kind].setpieces);
  return [...fav, ...shuffle(h, SETPIECES.filter((x) => !fav.includes(x)))];
}

/** Pick a condition for a system from the run's pool (gentle only for system 1 and the boss system). */
export function pickCondition(h: { rng: number }, flavour: RunFlavour, gentle: boolean, avoid: ConditionKind[] = []): ConditionKind {
  let pool = flavour.conditions.filter((c) => (!gentle || GENTLE.includes(c)) && !avoid.includes(c));
  if (!pool.length) pool = (gentle ? GENTLE : flavour.conditions).filter((c) => !avoid.includes(c));
  if (!pool.length) pool = (gentle ? GENTLE : CONDITION_KINDS).filter((c) => !avoid.includes(c));
  if (!pool.length) return "clear";
  return pick(h, pool);
}
