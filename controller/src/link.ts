// The line to the ship: one WebSocket to the PC's dev server (bridged to the TV page). Sends the
// thumbs at up to 60 a second while they move and a keep-alive otherwise, pings twice a second
// to measure the round trip, reconnects by itself, and says whether the ship can be heard.
// Plain TypeScript (no React Native imports), so a Node script can drive it too.
import type { Buzz, PadMsg, PadState, TvMsg } from "./protocol";

export type LinkStatus =
  /** No socket yet, or it dropped: trying again. */
  | "connecting"
  /** The PC answers but no TV page has answered in a while (the game isn't open). */
  | "noship"
  /** Aboard: the TV is talking to us. */
  | "aboard"
  /** The ship turned us away (all eight spots taken). */
  | "full";

export interface LinkEvents {
  status(s: LinkStatus): void;
  state(s: PadState): void;
  buzz(kind: Buzz): void;
  /** Median round trip in ms (for the debug readout). */
  rtt(ms: number): void;
}

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

export class Link {
  private ws: WebSocket | null = null;
  private seq = Date.now();
  private sx = 0; private sy = 0; private btn = false;
  private shout = 0; private ready = 0; private leave = 0;
  private lastSend = -1e9; private pending: ReturnType<typeof setTimeout> | null = null;
  private lastHeard = -1e9; private openedAt = -1e9;
  private n = 0; private rtts: number[] = [];
  private timers: ReturnType<typeof setInterval>[] = [];
  private retry: ReturnType<typeof setTimeout> | null = null;
  private closed = false;
  private st: LinkStatus = "connecting";

  readonly url: string;
  readonly id: string;
  private on: LinkEvents;

  // (No parameter properties: Node runs this file as-is in scripts/probe.mjs.)
  constructor(url: string, id: string, on: LinkEvents) {
    this.url = url; this.id = id; this.on = on;
    this.open();
    // Keep-alive: often while a thumb is down, once a second otherwise.
    this.timers.push(setInterval(() => {
      const quiet = now() - this.lastSend;
      if (quiet > (this.sx || this.sy || this.btn ? 100 : 1000)) this.sendIn();
    }, 50));
    // Ping and the "can we hear the ship" check.
    this.timers.push(setInterval(() => {
      this.raw({ k: "ping", id: this.id, n: this.n++, t0: now(), rtt: this.median() });
      if (this.st === "full") return;
      const open = this.ws?.readyState === 1;
      if (open && now() - this.lastHeard > 3000 && now() - this.openedAt > 3000) this.set("noship");
    }, 500));
  }

  get status() { return this.st; }

  /** The stick (-1..1, screen directions) and the big button. Sends at most 60 times a second. */
  thumbs(sx: number, sy: number, btn: boolean) {
    const changedBtn = btn !== this.btn;
    this.sx = sx; this.sy = sy; this.btn = btn;
    if (changedBtn) this.flush(); else this.sendIn();
  }
  tapShout() { this.shout++; this.flush(); }
  tapReady() { this.ready++; this.flush(); }
  /** The small "step off" button (at a station). */
  tapLeave() { this.leave++; this.flush(); }

  close() {
    this.closed = true;
    this.raw({ k: "bye", id: this.id });
    for (const t of this.timers) clearInterval(t);
    if (this.retry) clearTimeout(this.retry);
    if (this.pending) clearTimeout(this.pending);
    this.ws?.close();
    this.ws = null;
  }

  // ---------------------------------------------------------------- the socket

  private open() {
    if (this.closed) return;
    let ws: WebSocket;
    try { ws = new WebSocket(this.url); } catch { this.again(); return; }
    this.ws = ws;
    ws.onopen = () => { this.openedAt = now(); this.flush(); };
    ws.onmessage = (e) => { if (typeof e.data === "string") this.hear(e.data); };
    ws.onerror = () => { /* onclose follows */ };
    ws.onclose = () => { if (this.ws === ws) { this.ws = null; this.set("connecting"); this.again(); } };
  }
  private again() {
    if (this.closed || this.retry) return;
    this.retry = setTimeout(() => { this.retry = null; this.open(); }, 1000);
  }
  private set(s: LinkStatus) { if (s !== this.st) { this.st = s; this.on.status(s); } }

  private raw(m: PadMsg) {
    if (this.ws?.readyState === 1) { try { this.ws.send(JSON.stringify(m)); } catch { /* reconnects */ } }
  }
  /** Send now (button changes, taps): never held back by the 60 Hz limit. */
  private flush() {
    if (this.pending) { clearTimeout(this.pending); this.pending = null; }
    this.lastSend = now();
    this.raw({ k: "in", id: this.id, seq: this.seq++, sx: +this.sx.toFixed(3), sy: +this.sy.toFixed(3), btn: this.btn, shout: this.shout, ready: this.ready, leave: this.leave });
  }
  private sendIn() {
    const wait = 16 - (now() - this.lastSend);
    if (wait > 0) { if (!this.pending) this.pending = setTimeout(() => { this.pending = null; this.flush(); }, wait); return; }
    this.flush();
  }

  private hear(text: string) {
    let m: TvMsg;
    try { m = JSON.parse(text) as TvMsg; } catch { return; }
    if (m.k === "hello") { this.flush(); return; } // the TV (re)started: say hi straight away
    if (m.to !== this.id) return;
    this.lastHeard = now();
    if (m.k === "pong") {
      this.rtts.push(now() - m.t0);
      if (this.rtts.length > 15) this.rtts.shift();
      this.on.rtt(this.median());
      if (this.st !== "full") this.set("aboard");
    } else if (m.k === "full") {
      this.set("full");
    } else if (m.k === "buzz") {
      this.on.buzz(m.kind);
    } else if (m.k === "state") {
      this.set("aboard");
      const { k: _k, to: _to, ...s } = m;
      this.on.state(s);
    }
  }
  private median() {
    const s = [...this.rtts].sort((a, b) => a - b);
    return s.length ? s[s.length >> 1] : 0;
  }
}
