// What the phones and the TV say to each other in the game (channels "hs:gpad" and "hs:gtv",
// passed on by the dev server's relay in vite.config.ts). Phones send intents only: the stick,
// the big button, Shout, Ready and Step off. The TV runs the game and tells each phone what it needs to
// draw: its color and accessory, its button icon, what it carries, the two readouts and buzzes.
// Kept free of 3D code so the phone page stays light.
// The controller app (controller/) speaks the same messages as plain JSON over a WebSocket at
// ws://<PC>:5173/hs-ws (bridged by vite.config.ts), and its copy of these types lives in
// controller/src/protocol.ts: change both together. Game controllers on the PC (gamepads.ts)
// hand the Host the same PadMsg without any network.
import type { ButtonIcon, ItemKind, Phase } from "../sim/types.ts";
import type { Accessory, Head } from "../ui/icons.ts";

export const PAD_CHANNEL = "hs:gpad";
export const TV_CHANNEL = "hs:gtv";

/** Phone -> TV. `in` goes out whenever a thumb moves (at most 60 a second) and as a keep-alive.
 *  `shout`, `ready` and `leave` are counters: each tap adds one, so a lost packet never loses a
 *  tap. `leave`: the small "step off" button, shown while `canLeave` (optional: older phones). */
export type PadMsg =
  | { k: "in"; id: string; seq: number; sx: number; sy: number; btn: boolean; shout: number; ready: number; leave?: number }
  | { k: "ping"; id: string; n: number; t0: number; rtt: number }
  | { k: "bye"; id: string };

export type Buzz = "tick" | "hit" | "big" | "buy" | "jump";

/** TV -> phone. */
export type TvMsg =
  | { k: "pong"; to: string; n: number; t0: number }
  | {
    k: "state"; to: string;
    /** Your crew member: their color (0xRRGGBB) and accessory. */
    color: number; acc: Accessory;
    icon: ButtonIcon; carry: ItemKind | null; phase: Phase;
    /** Devourer time left and jump gauge, 0..1 (null outside stops). */
    timer: number | null; gauge: number | null; full: boolean;
    /** Between stops: whether you're marked ready (null when there's nothing to be ready for). */
    ready: boolean | null;
    /** What the button does right now, by name (rules v2; optional, newer TVs only). */
    action?: string;
    /** At a station (helm or gun): show the small "step off" button (its taps go in `leave`).
     *  The big button there always acts (steer/burn, fire). Optional: newer TVs only. */
    canLeave?: boolean;
    /** Your character (view/cast.ts): their head and name. Optional: newer TVs only. */
    head?: Head; name?: string;
    /** The button in words ("Load the gun"), shown under it. "" = nothing to do here. */
    say?: string;
    /** Choosing a character: the stick's left/right changes who you are, up/down your color, and
     *  the button says you're ready. `ready` carries whether you are. */
    pick?: boolean;
    /** A hold in progress (buying, launching, flying again), 0..1. */
    hold: number;
  }
  | { k: "buzz"; to: string; kind: Buzz }
  | { k: "full"; to: string }
  | { k: "hello" };
