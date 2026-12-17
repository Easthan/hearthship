// The TV side of the lag test: phones drive crew members around the real 3D ship.
// The story is held at one calm moment (Grandma cranks, Dad flies, the leech hangs back), so the
// only thing moving on purpose is you.
import { COCKPIT_FLOOR } from "../ship";
import type { Icon } from "../three/icons";
import type { Bean } from "../three/kit";
import type { Pose } from "../three/story";
import { CRANK, GAUGE, LEVER, offsetPoly } from "../three/wreck";
import type { World } from "../three/world";
import { CREW, JOIN_ORDER, PadMsg, TvMsg, Who } from "./protocol";

const R = 16; // a crew member's radius on the floor, in layout pixels (50 px = 1 m)
const SPEED = 170; // px per second at full stick (3.4 m/s)
const DEAD = 0.15;
const STOOL = { x: 814, y: 446 };
const CRATES = [988, 548, 1052, 684] as const;

// ------------------------------------------------------------------ where you can walk

const cockpit = offsetPoly(COCKPIT_FLOOR, -R);
function inPoly(p: number[], x: number, y: number) {
  let inside = false;
  for (let i = 0, j = p.length / 2 - 1; i < p.length / 2; j = i++) {
    const xi = p[i * 2], yi = p[i * 2 + 1], xj = p[j * 2], yj = p[j * 2 + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const BLOCK_RECTS: [number, number, number, number][] = [
  [824, 256, 936, 304], // helm dash
  [852, 366, 908, 382], // helm seat back
  [790, 382, 834, 410], // gun console
  [858, 572, 902, 616], [858, 632, 902, 676], // power sockets
  [708, 768, 770, 836], // crank
  [LEVER.x - 17, LEVER.y - 15, LEVER.x + 17, LEVER.y + 15],
  [CRATES[0], CRATES[1], CRATES[2], CRATES[3]],
  [996, 740, 1056, 860], // bunk
];
const BLOCK_CIRCLES: [number, number, number][] = [[880, 772, 53], [GAUGE.x, GAUGE.y, 6]];

export function walkable(x: number, y: number, others: { x: number; y: number }[]) {
  const floor = inPoly(cockpit, x, y)
    || (x > 700 + R && x < 1060 - R && y > 496 + R && y < 866 - R)
    || (x > 838 + R && x < 922 - R && y > 460 && y < 520);
  if (!floor) return false;
  for (const [x0, y0, x1, y1] of BLOCK_RECTS) if (x > x0 - R && x < x1 + R && y > y0 - R && y < y1 + R) return false;
  for (const [cx, cy, r] of BLOCK_CIRCLES) if (Math.hypot(x - cx, y - cy) < r + R) return false;
  for (const o of others) if (Math.hypot(x - o.x, y - o.y) < R * 2) return false;
  return true;
}
const distToRect = (x: number, y: number, [x0, y0, x1, y1]: readonly number[]) =>
  Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1));

// ------------------------------------------------------------------ players

interface Player {
  id: string; who: Who; bean: Bean;
  x: number; y: number; sx: number; sy: number;
  btn: boolean; shout: number; seq: number; hopV: number;
  carry: boolean; icon: Icon; last: number; rtt: number; sent: string; sentAt: number;
}

export class Live {
  players = new Map<string, Player>();
  private el: HTMLDivElement;
  private list: HTMLDivElement;
  private now = 0;
  private hot = import.meta.hot;

  constructor(private world: World, stage: HTMLElement) {
    const css = document.createElement("style");
    css.textContent = `
      .live { position: absolute; left: 40px; top: 36px; width: 520px; padding: 22px 26px; box-sizing: border-box; border-radius: 16px;
        background: rgba(21,18,26,.88); border: 3px solid #e8dcc0; color: #f6ecd2; font: 600 24px Fredoka, system-ui, sans-serif; pointer-events: none; }
      .live h1 { margin: 0 0 6px; font: 400 40px "IM Fell English SC", serif; }
      .live .url { font-size: 26px; color: #ffe2a0; word-break: break-all; margin: 2px 0; }
      .live .note { font-size: 19px; opacity: .7; margin-top: 8px; }
      .live .p { display: flex; align-items: center; gap: 12px; margin-top: 12px; font-size: 28px; }
      .live .p i { width: 22px; height: 22px; border-radius: 50%; border: 3px solid #16120e; }
      .live .p b { margin-left: auto; font-weight: 600; }`;
    this.el = document.createElement("div");
    this.el.className = "live";
    this.el.innerHTML = `<h1>Lag test</h1><div>On your phone, open:</div><div class="urls"><div class="url">…</div></div>
      <div class="note">Up to 3 phones. Stick walks, hold the big button to work, tap it at the crates to grab ammo, Shout hops.</div><div class="players"></div>`;
    this.el.prepend(css);
    stage.appendChild(this.el);
    this.list = this.el.querySelector(".players")!;
    (window as unknown as { hsLive: Live }).hsLive = this; // for poking at it from the console
    fetch("/hs-addr").then((r) => r.json()).then((urls: string[]) => {
      const pad = (u: string) => `${u.replace(/\/$/, "")}/pad.html?lag=1`; // pad.html alone joins the game
      const tail = urls.filter((u) => u.includes("//100.")); // Tailscale
      const lan = urls.filter((u) => !u.includes("//100."));
      this.el.querySelector(".urls")!.innerHTML = [...lan.map((u) => `<div class="url">${pad(u)}</div>`),
        ...tail.map((u) => `<div class="url">${pad(u)} <span style="opacity:.6">(Tailscale)</span></div>`)].join("") || `<div class="url">${pad(location.origin)}</div>`;
    }).catch(() => {
      this.el.querySelector(".urls")!.innerHTML = `<div class="url">Start the dev server (npm run dev) to play.</div>`;
    });
    if (!this.hot) return;
    this.hot.on("hs:pad", this.onMsg);
  }

  dispose() {
    this.hot?.off?.("hs:pad", this.onMsg);
    for (const p of this.players.values()) this.world.driven.delete(p.bean);
    this.el.remove();
  }

  private send(m: TvMsg) { this.hot?.send("hs:tv", m); }

  private onMsg = (m: PadMsg) => {
    if (m.k === "ping") {
      this.send({ k: "pong", to: m.id, n: m.n, t0: m.t0 });
      const p = this.players.get(m.id);
      if (p) { p.rtt = m.rtt; p.last = this.now; }
      return;
    }
    if (m.k === "bye") { this.drop(m.id); return; }
    let p = this.players.get(m.id);
    if (!p) {
      const taken = new Set([...this.players.values()].map((q) => q.who));
      const who = JOIN_ORDER.find((w) => !taken.has(w));
      if (!who) { this.send({ k: "full", to: m.id }); return; }
      const bean = this.world[who];
      const at = { x: bean.root.position.x * 50 + 880, y: bean.root.position.z * 50 + 520 };
      p = { id: m.id, who, bean, ...this.freeSpot(at, bean), sx: 0, sy: 0, btn: false, shout: m.shout, seq: -1, hopV: 0,
        carry: false, icon: "hand", last: this.now, rtt: 0, sent: "", sentAt: -9 };
      this.players.set(m.id, p);
    }
    if (m.seq <= p.seq) return; // late and out of order: a newer one already arrived
    p.seq = m.seq;
    p.last = this.now;
    const pressed = m.btn && !p.btn;
    p.sx = m.sx; p.sy = m.sy; p.btn = m.btn;
    if (m.shout > p.shout) { p.shout = m.shout; if (p.bean.hop < 0.05) p.hopV = 3.4; }
    if (pressed) this.tap(p);
  };

  private others(me: Bean) {
    return (["mia", "dad", "gran"] as Who[]).map((w) => this.world[w]).filter((b) => b !== me)
      .map((b) => ({ x: b.root.position.x * 50 + 880, y: b.root.position.z * 50 + 520 }));
  }

  /** Nearest walkable spot to where this crew member was standing. */
  private freeSpot(at: { x: number; y: number }, bean: Bean) {
    const others = this.others(bean);
    for (let r = 0; r < 200; r += 6) for (let a = 0; a < 16; a++) {
      const x = at.x + Math.cos((a / 16) * Math.PI * 2) * r, y = at.y + Math.sin((a / 16) * Math.PI * 2) * r;
      if (walkable(x, y, others)) return { x, y };
    }
    return { x: 880, y: 600 };
  }

  /** One press of the big button: grab or hand back ammo, load the gun. */
  private tap(p: Player) {
    const nearCrates = distToRect(p.x, p.y, CRATES) < 30;
    const carrier = [...this.players.values()].find((q) => q.carry);
    if (nearCrates && !carrier) p.carry = true;
    else if (nearCrates && p.carry) p.carry = false;
    else if (p.carry && Math.hypot(p.x - STOOL.x, p.y - STOOL.y) < 50) p.carry = false; // loaded into the gun
  }

  private drop(id: string) {
    const p = this.players.get(id);
    if (!p) return;
    this.world.driven.delete(p.bean);
    p.bean.hop = 0;
    this.players.delete(id);
  }

  /** Call before the world updates. */
  frame(dt: number) {
    this.now += dt;
    for (const p of [...this.players.values()]) {
      if (this.now - p.last > 5) { this.drop(p.id); continue; }
      let sx = p.sx, sy = p.sy;
      const m = Math.hypot(sx, sy);
      if (m < DEAD) { sx = 0; sy = 0; } else { const k = Math.min(1, (m - DEAD) / (1 - DEAD)) / m; sx *= k; sy *= k; }
      const others = this.others(p.bean);
      const nx = p.x + sx * SPEED * dt, ny = p.y + sy * SPEED * dt;
      if (walkable(nx, ny, others)) { p.x = nx; p.y = ny; }
      else if (walkable(nx, p.y, others)) p.x = nx;
      else if (walkable(p.x, ny, others)) p.y = ny;
      const walking = Math.hypot(sx, sy) > 0.05;
      // Shout: a little hop.
      if (p.hopV || p.bean.hop) {
        p.bean.hop += p.hopV * dt; p.hopV -= 22 * dt;
        if (p.bean.hop <= 0) { p.bean.hop = 0; p.hopV = 0; }
      }
      const pose: Pose = { x: p.x, y: p.y, h: 0.06, yaw: null, walking, working: p.btn && !walking ? 1 : 0, carry: p.carry };
      this.world.driven.set(p.bean, pose);

      // What the big button would do here.
      p.icon = distToRect(p.x, p.y, CRATES) < 30 ? "crate"
        : p.carry && Math.hypot(p.x - STOOL.x, p.y - STOOL.y) < 50 ? "shells"
        : Math.hypot(p.x - CRANK.x, p.y - CRANK.y) < 70 ? "crank" : "hand";
      const key = `${p.who}|${p.icon}|${p.carry}`;
      if (key !== p.sent || this.now - p.sentAt > 1) {
        p.sent = key; p.sentAt = this.now;
        this.send({ k: "state", to: p.id, who: p.who, icon: p.icon, carry: p.carry ? "shells" : null });
      }
    }
    this.list.innerHTML = [...this.players.values()].map((p) =>
      `<div class="p"><i style="background:#${CREW[p.who].color.toString(16).padStart(6, "0")}"></i>${CREW[p.who].name}<b>${p.rtt ? `${Math.round(p.rtt)} ms` : "…"}</b></div>`).join("");
  }
}
