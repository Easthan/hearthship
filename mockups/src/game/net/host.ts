// The TV side of the phones: phones join as crew, their thumbs become each tick's Input, and each
// phone hears back what it needs to draw (its color and accessory, its button icon, what it
// carries, the timer and gauge, buzzes). A phone that goes quiet for 4 s hands its crew member
// to a bot until it comes back (design §3.7); the same phone id gets the same crew member back.
import { buttonIcon } from "../sim/crew.ts";
import type { GameState, Input } from "../sim/types.ts";
import type { Accessory, Head } from "../ui/icons.ts";
import { PAD_CHANNEL, TV_CHANNEL } from "./protocol.ts";
import type { Buzz, PadMsg, TvMsg } from "./protocol.ts";

interface Phone {
  id: string;
  crew: number;
  sx: number; sy: number; btn: boolean;
  /** The button went down since the game last looked (a quick tap can be down and up again by then). */
  tapped: boolean;
  shout: number; shoutSeen: number;
  ready: number; readySeen: number;
  leave: number; leaveSeen: number;
  seq: number;
  last: number;
  rtt: number;
  sent: string; sentAt: number;
  gone: boolean;
}

export interface HostGame {
  state(): GameState;
  /** A new phone wants a crew member: return its crew index, or -1 if the ship is full. */
  join(id: string): number;
  /** A phone went quiet (true) or came back (false). */
  dropped(crew: number, gone: boolean): void;
  /** Their character, for the phone's portrait. */
  look(crew: number): { acc: Accessory; head: Head; name: string };
  /** What their button does right now, in words. */
  say(crew: number): string;
  /** In the character select: whether they've said they're ready (null: not in the select). */
  picking(crew: number): boolean | null;
  /** 0..1 hold progress to show on that phone (shop buy, lobby launch, end card). */
  hold(crew: number): number;
}

export class Host {
  phones = new Map<string, Phone>();
  private now = 0;
  private hot = import.meta.hot;
  online = !!this.hot;

  constructor(private game: HostGame) {
    this.hot?.on(PAD_CHANNEL, this.onMsg);
    this.send({ k: "hello" });
  }
  dispose() { this.hot?.off?.(PAD_CHANNEL, this.onMsg); }

  /** Controllers plugged into this PC (net/gamepads.ts): their messages skip the network. */
  private local = new Map<string, (m: TvMsg) => void>();
  /** A controller on this PC joins like a phone: `hear` gets the messages addressed to it. */
  attachLocal(id: string, hear: (m: TvMsg) => void) { this.local.set(id, hear); }
  /** A message from a controller on this PC (the same intents a phone sends). */
  fromLocal(m: PadMsg) { this.onMsg(m); }

  private send(m: TvMsg) {
    const local = "to" in m ? this.local.get(m.to) : undefined;
    if (local) local(m);
    else this.hot?.send(TV_CHANNEL, m);
  }

  private onMsg = (m: PadMsg) => {
    if (m.k === "ping") {
      this.send({ k: "pong", to: m.id, n: m.n, t0: m.t0 });
      const p = this.phones.get(m.id);
      if (p) { p.rtt = m.rtt; this.alive(p); }
      return;
    }
    if (m.k === "bye") { const p = this.phones.get(m.id); if (p) this.drop(p); return; }
    let p = this.phones.get(m.id);
    if (!p) {
      const crew = this.game.join(m.id);
      if (crew < 0) { this.send({ k: "full", to: m.id }); return; }
      // Taps already counted on the phone before it joined don't count.
      p = { id: m.id, crew, sx: 0, sy: 0, btn: false, tapped: false, shout: m.shout, shoutSeen: m.shout, ready: m.ready, readySeen: m.ready,
        leave: m.leave ?? 0, leaveSeen: m.leave ?? 0,
        seq: -1, last: this.now, rtt: 0, sent: "", sentAt: -9, gone: false };
      this.phones.set(m.id, p);
    }
    if (m.seq <= p.seq) return; // late and out of order: a newer one already arrived
    p.seq = m.seq;
    this.alive(p);
    if (m.btn && !p.btn) p.tapped = true;
    p.sx = m.sx; p.sy = m.sy; p.btn = m.btn; p.shout = m.shout; p.ready = m.ready;
    if (m.leave !== undefined) p.leave = m.leave;
  };

  private alive(p: Phone) {
    p.last = this.now;
    if (p.gone) { p.gone = false; this.game.dropped(p.crew, false); }
  }
  private drop(p: Phone) {
    if (!p.gone) { p.gone = true; p.btn = p.tapped = false; p.sx = p.sy = 0; this.game.dropped(p.crew, true); }
  }

  /** This tick's input for a crew member driven by a phone (null if none or it dropped). */
  input(crew: number): Input | null {
    for (const p of this.phones.values()) {
      if (p.crew !== crew || p.gone) continue;
      const shout = p.shout > p.shoutSeen, ready = p.ready > p.readySeen, leave = p.leave > p.leaveSeen;
      p.shoutSeen = p.shout; p.readySeen = p.ready; p.leaveSeen = p.leave;
      const btn = p.btn || p.tapped;
      p.tapped = false;
      return { sx: p.sx, sy: p.sy, btn, shout, ready, leave };
    }
    return null;
  }
  hasPhone(crew: number) { for (const p of this.phones.values()) if (p.crew === crew && !p.gone) return true; return false; }
  /** A new game: forget phones' crew links that no longer exist. */
  remap(fn: (crew: number) => number) { for (const p of this.phones.values()) p.crew = fn(p.crew); }

  buzz(crew: number, kind: Buzz) {
    for (const p of this.phones.values()) if (p.crew === crew && !p.gone) this.send({ k: "buzz", to: p.id, kind });
  }
  buzzAll(kind: Buzz) { for (const p of this.phones.values()) if (!p.gone) this.send({ k: "buzz", to: p.id, kind }); }

  /** Once per rendered frame: time out quiet phones, send each phone its state when it changes. */
  frame(dt: number) {
    this.now += dt;
    // Say hello now and then, so the relay knows where the TV is (also after a dev-server restart).
    if (Math.floor(this.now / 2) !== Math.floor((this.now - dt) / 2)) this.send({ k: "hello" });
    const s = this.game.state();
    for (const p of this.phones.values()) {
      if (!p.gone && this.now - p.last > 4) this.drop(p);
      if (p.gone) continue;
      const c = s.crew[p.crew];
      if (!c) continue;
      const stop = s.phase === "system";
      const look = this.game.look(p.crew), picking = this.game.picking(p.crew);
      const msg: TvMsg = {
        k: "state", to: p.id, color: c.color, acc: look.acc, head: look.head, name: look.name, icon: buttonIcon(s, p.crew), carry: c.carrying, phase: s.phase,
        timer: stop && s.devourer.total ? +(s.devourer.timeLeft / s.devourer.total).toFixed(3) : null,
        gauge: stop ? +Math.min(1, s.jump.gauge / Math.max(1, s.jump.target)).toFixed(3) : null,
        full: stop && s.jump.full && s.stop?.system !== "boss",
        say: this.game.say(p.crew),
        pick: picking !== null,
        ready: picking !== null ? picking : s.phase === "build" && s.build ? s.build.ready[p.crew] ?? false : null,
        action: c.action,
        canLeave: c.leave,
        hold: +this.game.hold(p.crew).toFixed(2),
      };
      const key = JSON.stringify({ ...msg, timer: msg.timer === null ? null : Math.round(msg.timer * 60), gauge: msg.gauge === null ? null : Math.round(msg.gauge * 60) });
      if (key !== p.sent || this.now - p.sentAt > 1) { p.sent = key; p.sentAt = this.now; this.send(msg); }
    }
  }
}
