// The four biomes of sector 1 (sim `system.biome`), as looks: the sky's colour and haze, the
// dust drifting past (sand, frost glints, glowing plankton, embers), the star types, the lane's
// tint, which planets grow there and in which palettes, and how hazards and rocks are painted.
// Everything else is picked from seeds (`system.look`, `Scenery.look`, `Hazard.look`).
import type { Biome } from "../sim/types.ts";

export type PlanetType = "gas" | "rocky" | "ice" | "ringed" | "lava" | "cozy" | "crystal";

export interface BiomeLook {
  id: number;
  /** Clear colour behind everything. */
  bg: number;
  /** Big soft haze clouds deep below (three colours) and how strong. */
  haze: [number, number, number];
  hazeAlpha: number;
  /** The painted sky's second colour, set against the haze (sky.ts). */
  sky: number;
  /** Stars: tint and how many (share of the pool). */
  stars: number;
  starDensity: number;
  /** The dust that streams past close by: colours, how many, size, and how it moves. */
  dust: number[];
  dustCount: number;
  dustSize: number;
  dustKind: "sand" | "frost" | "plankton" | "ember";
  /** The route lane's tint and the beacon's colour. */
  lane: number;
  beacon: number;
  /** Planet palettes (base, light, dark, accent) and the types that grow here. */
  palettes: number[][];
  planets: Partial<Record<PlanetType, number>>;
  /** Hazard paint: rocks, debris metal, mine shell, mine light, ice. */
  rock: number[];
  metal: number[];
  mine: number;
  mineLight: number;
  ice: number;
  /** Distant suns (scenery "star"). */
  suns: number[];
}

export const BIOME_LOOKS: Record<Biome, BiomeLook> = {
  dustbelt: {
    id: 0, bg: 0x120d09, haze: [0xc88a52, 0x9a5e34, 0xe0b878], hazeAlpha: 0.1, sky: 0x7a3a5a,
    stars: 0xffe6c0, starDensity: 0.6,
    dust: [0xd8b07a, 0xb88a5a, 0xf0d0a0], dustCount: 150, dustSize: 0.22, dustKind: "sand",
    lane: 0xffd29a, beacon: 0xffe2a0,
    palettes: [[0xc06a3a, 0xe0a070, 0x8a4a2a, 0xffd080], [0xa89070, 0xd8c098, 0x6a5a48, 0xffa050], [0xd08a40, 0xf0c070, 0x905a28, 0xfff0b0], [0x8a7a9a, 0xc8b8d0, 0x5a4a6a, 0xffd27a]],
    planets: { rocky: 3, gas: 3, ringed: 3, lava: 1 },
    rock: [0x9a7a5a, 0x8a6a4e, 0xa8885e], metal: [0x7a6a5a, 0x8a7a64, 0x6a6058], mine: 0x5a4e44, mineLight: 0xff7a3a, ice: 0xe8dcc8,
    suns: [0xffc070, 0xffe0a0],
  },
  icefield: {
    id: 1, bg: 0x09101a, haze: [0x7ab8e8, 0xb8d8ff, 0x5a7ac8], hazeAlpha: 0.1, sky: 0x3a4ab8,
    stars: 0xeaf6ff, starDensity: 1,
    dust: [0xffffff, 0xcfefff, 0xa8d8ff], dustCount: 120, dustSize: 0.2, dustKind: "frost",
    lane: 0xbff0ff, beacon: 0xd8f8ff,
    palettes: [[0xa8d8f0, 0xe8f8ff, 0x6a98c8, 0xffffff], [0xc8b8f0, 0xf0e8ff, 0x8a78c0, 0xb8fff8], [0x98e0d0, 0xe0fff8, 0x58a098, 0xfff0f8], [0xd8d8e8, 0xffffff, 0x9898b8, 0xa8e0ff]],
    planets: { ice: 4, crystal: 3, ringed: 2, gas: 1 },
    rock: [0x8aa0b8, 0x7a90a8, 0x9ab0c4], metal: [0x8a96a8, 0x7a8698, 0x9aa6b4], mine: 0x4a5668, mineLight: 0x7cc8ff, ice: 0xcff2ff,
    suns: [0xcfe8ff, 0xffffff],
  },
  glowreef: {
    id: 2, bg: 0x05111a, haze: [0x1f9aa8, 0x2a5ad0, 0xc04aa0], hazeAlpha: 0.12, sky: 0x6a2aa0,
    stars: 0xd8f4ff, starDensity: 0.7,
    dust: [0x6af8ff, 0xff7ad8, 0x9affb8], dustCount: 130, dustSize: 0.2, dustKind: "plankton",
    lane: 0x7ff6e0, beacon: 0x9ffff0,
    palettes: [[0x3ab8c8, 0x9af0e0, 0x1a6a90, 0xff8ac8], [0xe86aa8, 0xf8b8d0, 0x9a3a80, 0x8af8ff], [0x4a8ae8, 0x9ad0ff, 0x2a4aa0, 0xfff0a0], [0x58c890, 0xb8f0c8, 0x2a8a70, 0xff9a6a]],
    planets: { cozy: 4, gas: 2, ringed: 2, crystal: 1 },
    rock: [0x4a6a7a, 0x5a5a7a, 0x3a6a6a], metal: [0x5a6a7a, 0x6a5a7a, 0x4a6a6a], mine: 0x3a3450, mineLight: 0xff6fd8, ice: 0xb8fff0,
    suns: [0x9ffff0, 0xff9ae0],
  },
  emberdrift: {
    id: 3, bg: 0x140707, haze: [0xd8502a, 0x8a2a3a, 0xffa040], hazeAlpha: 0.1, sky: 0x7a1a4a,
    stars: 0xffd0a0, starDensity: 0.55,
    dust: [0xff8a3a, 0xffc060, 0xff5a2a], dustCount: 110, dustSize: 0.22, dustKind: "ember",
    lane: 0xffa868, beacon: 0xffd090,
    palettes: [[0xc06a3a, 0xe0a070, 0x8a4a2a, 0xffd080], [0x8a5a48, 0xc89878, 0x5a3a30, 0xff8a40], [0x6a3a4a, 0xa86a6a, 0x3a2030, 0xffb060], [0xd08a40, 0xf0c070, 0x905a28, 0xfff0b0]],
    planets: { lava: 4, rocky: 3, gas: 2, ringed: 1 },
    rock: [0x5a3a34, 0x4a3430, 0x6a4438], metal: [0x6a4a3a, 0x5a3e34, 0x7a5444], mine: 0x3a2a2a, mineLight: 0xffb040, ice: 0xffd8c0,
    suns: [0xff8a3a, 0xffc070],
  },
};

export const biomeLook = (b: Biome | undefined | null) => BIOME_LOOKS[b ?? "dustbelt"] ?? BIOME_LOOKS.dustbelt;

/** A stable 0..1 hash of a few integers (seeds, ids). */
export function hash01(...n: number[]) {
  let h = 2166136261 >>> 0;
  for (const v of n) {
    h ^= (v | 0) + 0x9e3779b9 + (h << 6) + (h >>> 2);
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
    h ^= h >>> 16;
  }
  return (h >>> 0) / 4294967296;
}

/** A tiny seeded generator (mulberry32) for building things from a seed. */
export function rng(seed: number) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickWeighted<T extends string>(w: Partial<Record<T, number>>, r: number): T {
  const entries = Object.entries(w) as [T, number][];
  let total = 0;
  for (const [, v] of entries) total += v;
  let x = r * total;
  for (const [k, v] of entries) { x -= v; if (x < 0) return k; }
  return entries[entries.length - 1][0];
}
