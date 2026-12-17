// What the phone and the TV say to each other in the lag test. Kept tiny and free of 3D code so
// the phone page loads fast.
import type { Icon } from "../three/icons";

export type Who = "mia" | "dad" | "gran";
export const CREW: Record<Who, { name: string; color: number; acc: "scarf" | "antenna" | "beanie" }> = {
  mia: { name: "Mia", color: 0xff6fae, acc: "scarf" },
  dad: { name: "Dad", color: 0xc8303a, acc: "antenna" },
  gran: { name: "Grandma", color: 0x2f4fd8, acc: "beanie" },
};
export const JOIN_ORDER: Who[] = ["mia", "dad", "gran"];

/** Phone → TV. `in` goes out whenever a thumb moves (at most 60 a second), `ping` twice a second. */
export type PadMsg =
  | { k: "in"; id: string; seq: number; sx: number; sy: number; btn: boolean; shout: number }
  | { k: "ping"; id: string; n: number; t0: number; rtt: number }
  | { k: "bye"; id: string };

/** TV → phone. */
export type TvMsg =
  | { k: "pong"; to: string; n: number; t0: number }
  | { k: "state"; to: string; who: Who | null; icon: Icon; carry: Icon | null }
  | { k: "full"; to: string };
