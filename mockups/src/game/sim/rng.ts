// Seeded random numbers (mulberry32). The generator's whole state is one number kept inside the
// game state (`state.rng`), so a saved state or a hash covers it and replays stay exact.
// Nothing in the sim may call Math.random.

/** Anything that carries a generator state. */
export interface RngHolder { rng: number }

/** Turns any seed number into a well-mixed starting state. */
export function seedRng(seed: number): number {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** A float in [0, 1). Advances the holder's generator. */
export function rand(h: RngHolder): number {
  let t = (h.rng = (h.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** A float in [a, b). */
export const range = (h: RngHolder, a: number, b: number) => a + (b - a) * rand(h);

/** An integer in [a, b] (both inclusive). */
export const int = (h: RngHolder, a: number, b: number) => a + Math.floor(rand(h) * (b - a + 1));

/** True with probability p. */
export const chance = (h: RngHolder, p: number) => rand(h) < p;

/** One element of a non-empty list. */
export function pick<T>(h: RngHolder, list: readonly T[]): T {
  return list[Math.floor(rand(h) * list.length)];
}

/** One element of a list by weight. */
export function pickWeighted<T>(h: RngHolder, list: readonly T[], weight: (t: T) => number): T {
  let total = 0;
  for (const t of list) total += Math.max(0, weight(t));
  let r = rand(h) * total;
  for (const t of list) { r -= Math.max(0, weight(t)); if (r < 0) return t; }
  return list[list.length - 1];
}

/** Roughly normal noise with mean 0 and standard deviation 1 (sum of uniforms). */
export function gauss(h: RngHolder): number {
  return (rand(h) + rand(h) + rand(h) + rand(h) - 2) * 1.732;
}

/** A shuffled copy of a list. */
export function shuffle<T>(h: RngHolder, list: readonly T[]): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand(h) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
