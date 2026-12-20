// What the app and the TV say to each other: a copy of mockups/src/game/net/protocol.ts (keep the
// two in step), sent as plain JSON over ws://<PC>:5173/hs-ws. The dev server (mockups/
// vite.config.ts) bridges that socket to the TV page, so the app is just another phone to it.
// Names the game may add later (icons, items, accessories) are plain strings here, so an older
// app never breaks on them; it falls back to a plain hand.

/** Phone -> TV. `in` goes out whenever a thumb moves (at most 60 a second) and as a keep-alive.
 *  `shout`, `ready` and `leave` are counters: each tap adds one, so a lost packet never loses a
 *  tap. `leave`: the small "step off" button, shown while `canLeave` (optional: older apps). */
export type PadMsg =
  | { k: "in"; id: string; seq: number; sx: number; sy: number; btn: boolean; shout: number; ready: number; leave?: number }
  | { k: "ping"; id: string; n: number; t0: number; rtt: number }
  | { k: "bye"; id: string };

export type Buzz = "tick" | "hit" | "big" | "buy" | "jump";

export interface PadState {
  /** Your crew member: their color (0xRRGGBB) and accessory. */
  color: number; acc: string;
  /** What the big button would do right now, and what you carry (null: nothing). */
  icon: string; carry: string | null; phase: string;
  /** Devourer time left and jump gauge, 0..1 (null outside stops). */
  timer: number | null; gauge: number | null; full: boolean;
  /** Between stops: whether you're marked ready (null when there's nothing to be ready for). */
  ready: boolean | null;
  /** A hold in progress (buying, launching, flying again), 0..1. */
  hold: number;
  /** What the button does right now, by name (newer TVs only). */
  action?: string;
  /** At a station (helm or gun): show the small "step off" button (its taps go in `leave`). The
   *  big button there always acts (steer/burn, fire). Newer TVs only. */
  canLeave?: boolean;
  /** Your character: their head and name. Newer TVs only. */
  head?: string; name?: string;
  /** The button in words ("Load the gun"), shown above it. "" = nothing to do here. */
  say?: string;
  /** Choosing a character: the stick's left/right changes who you are, up/down your color, and the
   *  button says you're ready. `ready` carries whether you are. */
  pick?: boolean;
}

/** TV -> phone. */
export type TvMsg =
  | { k: "pong"; to: string; n: number; t0: number }
  | ({ k: "state"; to: string } & PadState)
  | { k: "buzz"; to: string; kind: Buzz }
  | { k: "full"; to: string }
  | { k: "hello" };
