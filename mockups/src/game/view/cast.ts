// The cast: the eight characters you can pick in the character select (view/select.ts). Looks only;
// the rules never read them. No 3D code here, so anything can import it.
import { ACC_COLOR, HAIR_LOOK, portraitSvg } from "../ui/icons.ts";
import type { Accessory, Hair } from "../ui/icons.ts";
import type { Crew } from "../sim/types.ts";
import type { Looks } from "./person.ts";

export interface CastMember {
  name: string;
  /** Their hair (which also gives its color and their skin: ui/icons.ts HAIR_LOOK). Sent to the
   *  phones as `head`. */
  head: Hair;
  /** The one thing they wear. */
  acc: Accessory;
  /** Build: shoulders and height against the usual. */
  wide: number; tall: number;
  /** One short line about them, for the select screen. */
  line: string;
}

/** In seat order: seat i gets CAST[i] until they pick someone else. */
export const CAST: readonly CastMember[] = [
  { name: "Pip", head: "crop", acc: "scarf", wide: 0.96, tall: 0.95, line: "Always cold" },
  { name: "Dot", head: "buns", acc: "headphones", wide: 0.92, tall: 0.92, line: "Hears everything" },
  { name: "Bramble", head: "curls", acc: "none", wide: 1.04, tall: 1.03, line: "Knows the old songs" },
  { name: "Tock", head: "beard", acc: "goggles", wide: 1.12, tall: 1.04, line: "Fixes it twice" },
  { name: "Moss", head: "bob", acc: "glasses", wide: 0.94, tall: 0.97, line: "Never in a hurry" },
  { name: "Clover", head: "tail", acc: "band", wide: 0.95, tall: 1, line: "First one there" },
  { name: "Finn", head: "swoop", acc: "cap", wide: 1.02, tall: 1.07, line: "Flies by ear" },
  { name: "Juno", head: "braid", acc: "beanie", wide: 0.98, tall: 1.02, line: "Lands on their feet" },
];

/** The character a crew member is: the one they picked, or their seat's. */
export const castOf = (c: Pick<Crew, "id" | "cast">): CastMember =>
  CAST[c.cast !== undefined && c.cast >= 0 ? c.cast % CAST.length : c.id % CAST.length];

const num = (h: string) => parseInt(h.slice(1), 16);
/** What their 3D figure looks like (view/person.ts). */
export const looksOf = (c: Pick<Crew, "id" | "cast">): Looks => {
  const k = castOf(c), h = HAIR_LOOK[k.head];
  return { hair: k.head, hairColor: num(h.hair), skin: num(h.skin), acc: k.acc, accColor: num(ACC_COLOR[k.acc]), wide: k.wide, tall: k.tall };
};

const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
/** A crew member's flat picture. */
export const portraitOf = (c: Pick<Crew, "id" | "cast" | "color">, robot = false) => {
  const k = castOf(c);
  return portraitSvg(hex(c.color), k.acc, robot, k.head);
};
