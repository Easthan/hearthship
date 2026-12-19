// Real game controllers plugged into (or paired with) the PC, through the browser's Gamepad API.
// Each one joins as a crew member exactly like a phone (it hands the Host the same intents), the
// first time someone presses a button or pushes the stick:
//   left stick (or the d-pad)  move / steer / aim
//   A / Cross                  the big button (grab, use, hold)
//   B / Circle or X / Square   Shout
//   Y / Triangle               step off a station (helm or gun)
//   Start / Options / Menu     Ready, between stops
// Buzzes from the game become a short rumble where the browser and controller support it.
import type { Host } from "./host.ts";
import type { Buzz, PadMsg, TvMsg } from "./protocol.ts";

/** Standard-mapping button indexes (https://w3c.github.io/gamepad/#remapping). */
const A = 0, B = 1, X = 2, Y = 3, START = 9, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
const DEAD = 0.2;

/** Rumble per buzz: [ms, strong motor, weak motor]. */
const RUMBLE: Record<Buzz, [number, number, number]> = {
  tick: [45, 0, 0.35],
  hit: [140, 0.55, 0.7],
  big: [380, 1, 0.8],
  buy: [90, 0.2, 0.5],
  jump: [450, 0.6, 0.4],
};

interface Pad {
  id: string;
  index: number;
  joined: boolean;
  seq: number;
  shout: number; ready: number; leave: number;
  wasShout: boolean; wasReady: boolean; wasLeave: boolean; wasAny: boolean;
}

export class Gamepads {
  private pads = new Map<number, Pad>();

  constructor(private host: Host) {
    addEventListener("gamepaddisconnected", (e) => this.leave((e as GamepadEvent).gamepad.index));
  }

  /** Read every controller and pass its thumbs to the Host. Call once per frame, before the ticks. */
  poll() {
    const list = navigator.getGamepads?.() ?? [];
    for (const gp of list) {
      if (!gp || !gp.connected) continue;
      let p = this.pads.get(gp.index);
      if (!p) {
        p = { id: `gamepad-${gp.index}`, index: gp.index, joined: false, seq: 0, shout: 0, ready: 0, leave: 0, wasShout: false, wasReady: false, wasLeave: false, wasAny: false };
        this.pads.set(gp.index, p);
      }
      const pressed = (i: number) => !!gp.buttons[i]?.pressed;
      // Left stick with a round dead zone, rescaled so a light push still starts slow.
      let sx = gp.axes[0] ?? 0, sy = gp.axes[1] ?? 0;
      const m = Math.hypot(sx, sy);
      if (m < DEAD) { sx = sy = 0; } else { const k = Math.min(1, (m - DEAD) / (1 - DEAD)) / m; sx *= k; sy *= k; }
      // The d-pad works too.
      const dx = (pressed(RIGHT) ? 1 : 0) - (pressed(LEFT) ? 1 : 0), dy = (pressed(DOWN) ? 1 : 0) - (pressed(UP) ? 1 : 0);
      if (dx || dy) { const l = Math.hypot(dx, dy); sx = dx / l; sy = dy / l; }
      const btn = pressed(A), shoutDown = pressed(B) || pressed(X), readyDown = pressed(START);
      if (shoutDown && !p.wasShout) p.shout++;
      if (readyDown && !p.wasReady) p.ready++;
      const leaveDown = pressed(Y);
      if (leaveDown && !p.wasLeave) p.leave++;
      p.wasShout = shoutDown; p.wasReady = readyDown; p.wasLeave = leaveDown;
      const any = btn || shoutDown || readyDown || Math.hypot(sx, sy) > 0.5, fresh = any && !p.wasAny;
      p.wasAny = any;

      if (!p.joined) {
        if (!fresh) continue; // join on a new press (not one held since before, or after "full")
        p.joined = true; // (the Host ignores taps counted before it first heard from us)
        this.host.attachLocal(p.id, (msg) => this.hear(gp.index, msg));
      }
      const msg: PadMsg = { k: "in", id: p.id, seq: ++p.seq, sx: +sx.toFixed(3), sy: +sy.toFixed(3), btn, shout: p.shout, ready: p.ready, leave: p.leave };
      this.host.fromLocal(msg);
    }
  }

  private leave(index: number) {
    const p = this.pads.get(index);
    if (!p?.joined) return;
    // A bot minds the crew member; the same controller slot gets them back when it returns.
    this.host.fromLocal({ k: "bye", id: p.id });
    p.joined = false;
  }

  private hear(index: number, m: TvMsg) {
    if (m.k === "buzz") this.rumble(index, RUMBLE[m.kind]);
    else if (m.k === "full") {
      // The ship's full: one long low rumble, and wait for a fresh press to try again.
      const p = this.pads.get(index);
      if (p?.joined) { p.joined = false; this.rumble(index, [300, 0.4, 0]); }
    }
  }

  private rumble(index: number, [ms, strong, weak]: [number, number, number]) {
    const gp = navigator.getGamepads?.()[index];
    gp?.vibrationActuator?.playEffect?.("dual-rumble", { duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch(() => undefined);
  }
}
