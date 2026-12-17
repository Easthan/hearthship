// Where each finger goes, the same rules as pad.html: a touch on the left half is the stick (it
// appears under the thumb and follows a thumb that wanders too far), on the right half it's the
// big button, and the small Shout and Ready buttons win where they sit. Every finger keeps the
// job it started with until it lifts, so sliding off the button doesn't let go of a hold.
// Plain TypeScript: the screen feeds it touches, it says what to draw and send.

export interface Layout {
  w: number; h: number;
  /** Safe-area insets (notch, home bar). */
  top: number; right: number; bottom: number; left: number;
}
export type Role = "stick" | "btn" | "shout" | "ready";

/** How far the knob travels from the stick's center, in points. */
export const STICK_RAD = 52;

export function geometry(l: Layout) {
  const btnSize = Math.min(l.h * 0.46, l.w * 0.3);
  return {
    stickRest: { x: l.w * 0.46 * 0.42, y: l.h * 0.62 },
    btn: { x: l.w - l.right - l.w * 0.06 - btnSize / 2, y: l.h / 2 + btnSize * 0.12, size: btnSize },
    shout: { x: l.w - l.right - 18 - 26, y: l.top + 14 + 26, r: 26 },
    ready: { x: l.w / 2, y: l.h - l.bottom - 18 - 28, w: 96, h: 56 },
  };
}
export type Geometry = ReturnType<typeof geometry>;

export interface ThumbsOut {
  /** The stick moved: its center and the knob's offset (points), and whether a thumb is on it. */
  stick(cx: number, cy: number, dx: number, dy: number, on: boolean): void;
  /** Stick vector (-1..1) and the big button, every time either changes. */
  thumbs(sx: number, sy: number, btn: boolean): void;
  btnDown(down: boolean): void;
  shout(down: boolean): void;
  ready(): void;
}

export class Thumbs {
  private roles = new Map<number, Role>();
  private g: Geometry;
  private ox = 0; private oy = 0;
  private sx = 0; private sy = 0;
  private stickId: number | null = null;
  private btnIds = new Set<number>();
  readyShown = false;

  constructor(private layout: Layout, private out: ThumbsOut) {
    this.g = geometry(layout);
    this.restStick();
  }

  setLayout(l: Layout) {
    this.layout = l;
    this.g = geometry(l);
    if (this.stickId === null) this.restStick();
  }

  private hit(x: number, y: number): Role {
    const { shout, ready } = this.g;
    if (Math.hypot(x - shout.x, y - shout.y) < shout.r + 22) return "shout";
    if (this.readyShown && Math.abs(x - ready.x) < ready.w / 2 + 16 && Math.abs(y - ready.y) < ready.h / 2 + 16) return "ready";
    return x < this.layout.w * 0.5 ? "stick" : "btn";
  }

  down(id: number, x: number, y: number) {
    if (this.roles.has(id)) return;
    const role = this.hit(x, y);
    // A second thumb on the left while the stick is busy does nothing (it's not a second stick).
    if (role === "stick" && this.stickId !== null) return;
    this.roles.set(id, role);
    if (role === "stick") {
      this.stickId = id; this.ox = x; this.oy = y;
      this.out.stick(x, y, 0, 0, true);
    } else if (role === "btn") {
      const was = this.btnIds.size > 0;
      this.btnIds.add(id);
      if (!was) { this.out.btnDown(true); this.out.thumbs(this.sx, this.sy, true); }
    } else if (role === "shout") {
      this.out.shout(true);
    } else if (role === "ready") {
      this.out.ready();
    }
  }

  move(id: number, x: number, y: number) {
    if (id !== this.stickId) return;
    let dx = x - this.ox, dy = y - this.oy;
    const len = Math.hypot(dx, dy);
    if (len > STICK_RAD) {
      // The stick follows a thumb that wanders too far, so it never "runs out".
      this.ox += (dx / len) * (len - STICK_RAD); this.oy += (dy / len) * (len - STICK_RAD);
      dx = (dx / len) * STICK_RAD; dy = (dy / len) * STICK_RAD;
    }
    this.sx = dx / STICK_RAD; this.sy = dy / STICK_RAD;
    this.out.stick(this.ox, this.oy, dx, dy, true);
    this.out.thumbs(this.sx, this.sy, this.btnIds.size > 0);
  }

  up(id: number) {
    const role = this.roles.get(id);
    if (!role) return;
    this.roles.delete(id);
    if (role === "stick") {
      this.stickId = null; this.sx = this.sy = 0;
      this.restStick();
      this.out.thumbs(0, 0, this.btnIds.size > 0);
    } else if (role === "btn") {
      this.btnIds.delete(id);
      if (!this.btnIds.size) { this.out.btnDown(false); this.out.thumbs(this.sx, this.sy, false); }
    } else if (role === "shout") {
      this.out.shout(false);
    }
  }

  /** Every finger left at once (the gesture was cancelled, the app went to the background). */
  cancelAll() { for (const id of [...this.roles.keys()]) this.up(id); }

  private restStick() {
    const r = this.g.stickRest;
    this.out.stick(r.x, r.y, 0, 0, false);
  }
}
