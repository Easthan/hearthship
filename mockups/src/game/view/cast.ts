// The cast: the eight characters you can pick in the character select (view/select.ts). Looks only;
// the rules never read them. No 3D code here, so anything can import it.
import { portraitSvg } from "../ui/icons.ts";
import type { Accessory, Head } from "../ui/icons.ts";
import type { Crew } from "../sim/types.ts";

export interface CastMember {
  name: string;
  head: Head;
  acc: Accessory;
  /** Accessory color in 3D (0: their own suit color). Matches the portraits (ui/icons.ts). */
  accColor: number;
  /** Build: width and height against the usual crew body. */
  wide: number; tall: number;
  /** One short line about them, for the select screen. */
  line: string;
}

/** In seat order: seat i gets CAST[i] until they pick someone else. */
export const CAST: readonly CastMember[] = [
  { name: "Pip", head: "round", acc: "scarf", accColor: 0xf6ecd2, wide: 1, tall: 1, line: "Always cold" },
  { name: "Dot", head: "mouse", acc: "antenna", accColor: 0xffd27a, wide: 0.94, tall: 0.92, line: "Hears everything" },
  { name: "Bramble", head: "horns", acc: "beanie", accColor: 0xf6ecd2, wide: 1.12, tall: 0.98, line: "Opens doors headfirst" },
  { name: "Tock", head: "bear", acc: "propeller", accColor: 0xe2483c, wide: 1.16, tall: 1.06, line: "Fixes it twice" },
  { name: "Moss", head: "frog", acc: "sprout", accColor: 0, wide: 1.1, tall: 0.88, line: "Never in a hurry" },
  { name: "Clover", head: "bunny", acc: "bow", accColor: 0xff6f9a, wide: 0.94, tall: 1, line: "First one there" },
  { name: "Finn", head: "fin", acc: "headphones", accColor: 0xff6f9a, wide: 0.96, tall: 1.12, line: "Flies by ear" },
  { name: "Juno", head: "cat", acc: "goggles", accColor: 0xeab24c, wide: 1, tall: 1.04, line: "Lands on their feet" },
];

/** The character a crew member is: the one they picked, or their seat's. */
export const castOf = (c: Pick<Crew, "id" | "cast">): CastMember =>
  CAST[c.cast !== undefined && c.cast >= 0 ? c.cast % CAST.length : c.id % CAST.length];

const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
/** A crew member's flat picture. */
export const portraitOf = (c: Pick<Crew, "id" | "cast" | "color">, robot = false) => {
  const k = castOf(c);
  return portraitSvg(hex(c.color), k.acc, robot, k.head);
};
