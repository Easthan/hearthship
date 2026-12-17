// Everything drawn flat over the 3D picture (DOM, in the 1920x1080 stage):
// - in a system, only the Devourer timer and the jump gauge (tech.md §3 rule 7), plus a small
//   corner map (the ship, the places, the dark front) and markers at the screen edge for places
//   off screen: the one place worth going to now (the goal) big and pulsing, the rest small;
// - in a build break: the scrap you have (nuts), the free picks left (gifts) and who's ready;
// - the sector map flash on arrival, the join corner between systems;
// - the lobby (join address, QR, crew slots) and the end cards (wreck / win, a short logbook).
// Icons and pictures, not text.
import * as THREE from "three";
import { T } from "../sim/tuning.ts";
import type { BotLevel, Crew, GameState, Place } from "../sim/types.ts";
import { MISC, PLACE_ICONS, SYSTEM_ICONS, BUTTON_ICONS, portraitSvg } from "../ui/icons.ts";
import { qrSvg } from "../ui/qr.ts";
import { ACCESSORIES } from "./crew";
import { clamp, hexStr } from "./common";

const W = 1920, H = 1080;
const svg = (body: string, vb = "-50 -50 100 100") => `<svg viewBox="${vb}">${body}</svg>`;
const portrait = (c: Crew, robot: boolean) => portraitSvg(hexStr(c.color), ACCESSORIES[c.id % 8], robot);
const div = (cls: string, html = "") => { const d = document.createElement("div"); d.className = cls; d.innerHTML = html; return d; };

/** Scrap as pips: a big bright nut for every 5, a small nut for each one left. No numbers. */
export function nuts(n: number, max = 12) {
  const big = Math.floor(n / 5), small = n % 5;
  let out = "";
  for (let i = 0; i < Math.min(big, max); i++) out += `<i class="nut big">${svg(MISC.bignut)}</i>`;
  for (let i = 0; i < small; i++) out += `<i class="nut">${svg(MISC.nut)}</i>`;
  return out || `<i class="nut none">${svg(MISC.nut)}</i>`;
}
/** Tally marks in groups of five, drawn like a logbook. */
export function tally(n: number) {
  n = Math.min(n, 40);
  let out = "";
  for (let g = 0; g < Math.ceil(n / 5); g++) {
    const k = Math.min(5, n - g * 5);
    let p = "";
    for (let i = 0; i < Math.min(4, k); i++) p += `<path d="M${6 + i * 9} 6 L${4 + i * 9} 38"/>`;
    if (k === 5) p += `<path d="M0 30 L38 12"/>`;
    out += `<svg class="tally" viewBox="-4 0 46 44">${p}</svg>`;
  }
  return out;
}
const ring = (r: number, k: number, color: string, w = 9) => {
  const c = 2 * Math.PI * r;
  return `<circle r="${r}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${c * clamp(k)} ${c}" transform="rotate(-90)"/>`;
};

export interface HudCtx {
  /** Crew drawn as robots (filler bots). */
  robot: (c: Crew) => boolean;
  /** Join address for phones (shown big in the lobby, small between stops). */
  joinUrl: string;
  /** Can phones reach us (dev-server relay present)? */
  online: boolean;
  /** Lobby: the level new filler bots get. */
  botLevel: BotLevel;
  camera: THREE.Camera;
  /** The place worth going to now (its id), or -1. */
  goal: number;
  /** The 3D view's jump flash, 0..1. */
  flash: number;
  /** End card: how far someone has held the button to fly again (0..1). */
  again: number;
  /** The fork: where the chosen lane's icon is and where the nose is (stage px). */
  fork: { icon: { x: number; y: number }; nose: { x: number; y: number } } | null;
  /** A WORLD FRAME point (px, h meters up) -> stage px. */
  toScreen: (x: number, y: number, h?: number) => { x: number; y: number; on: boolean };
}

export class Hud {
  el: HTMLDivElement;
  private plate: HTMLDivElement;
  private ringEl: HTMLDivElement;
  private fill: HTMLDivElement;
  private join: HTMLDivElement;
  private markers: HTMLDivElement;
  private jflash: HTMLDivElement;
  private lobby: HTMLDivElement;
  private build: HTMLDivElement;
  private mini: HTMLDivElement;
  private map: HTMLDivElement;
  private end: HTMLDivElement;
  private fade: HTMLDivElement;
  private forkUi: HTMLDivElement;
  private lastKey = new Map<string, string>();
  private gauge = 0;
  private gaugeVel = 0;
  private leapK = 0;
  private trackLen = 400;
  private plateFor = -1;
  private mapUntil = -1;
  private mapShownFor = -1;
  /** Lobby clicks: add a bot / cycle a bot's level / remove it. */
  onSlot: (slot: number, action: "add" | "cycle" | "remove") => void = () => undefined;
  onLevel: (level: BotLevel) => void = () => undefined;

  constructor(parent: HTMLElement) {
    const el = this.el = div("hud");
    el.innerHTML = `
      <div class="plate"><div class="timer"><i></i></div><div class="track"><div class="fill"></div><div class="jump"></div></div></div>
      <div class="fade"></div><div class="markers"></div>
      <div class="join"><div class="qr"></div><div class="addr"></div></div>
      <div class="lobby"></div><div class="build"></div><div class="mini"></div><div class="map"></div><div class="end"></div>
      <div class="forkui"></div><div class="jflash"></div>`;
    parent.appendChild(el);
    const q = (s: string) => el.querySelector(s) as HTMLDivElement;
    this.plate = q(".plate"); this.ringEl = q(".timer"); this.fill = q(".fill");
    this.join = q(".join"); this.markers = q(".markers"); this.jflash = q(".jflash");
    this.lobby = q(".lobby"); this.build = q(".build"); this.mini = q(".mini"); this.map = q(".map"); this.end = q(".end"); this.fade = q(".fade"); this.forkUi = q(".forkui");
    this.lobby.addEventListener("click", (e) => this.lobbyClick(e));
    this.lobby.addEventListener("contextmenu", (e) => { e.preventDefault(); const s = (e.target as HTMLElement).closest("[data-slot]") as HTMLElement | null; if (s) this.onSlot(+s.dataset.slot!, "remove"); });
  }

  /** Only touch the DOM when something visible changed. */
  private set(key: string, el: HTMLElement, html: string) {
    if (this.lastKey.get(key) === html) return;
    this.lastKey.set(key, html);
    el.innerHTML = html;
  }

  /** A surge landed: the gauge leaps (a spring with a little overshoot, a flash and a bump). */
  leap(size: number) { this.leapK = Math.min(1, 0.45 + size * 2); this.gaugeVel += 1.2 + size * 6; }

  /** The sector map flashes up on arrival. */
  showMap(time: number, secs = 1.8) { this.mapUntil = time + secs; }

  update(s: GameState, ctx: HudCtx, time: number, dt: number) {
    const ph = s.phase;
    const stop = ph === "system" && !!s.system;
    // ---- timer + gauge plate
    this.plate.classList.toggle("on", stop);
    if (stop) {
      const d = s.devourer;
      const frac = d.total ? d.timeLeft / d.total : 0;
      this.ringEl.style.background = `conic-gradient(#b07cff 0 ${frac * 360}deg, rgba(0,0,0,.45) 0)`;
      this.ringEl.classList.toggle("low", frac < 0.2);
      const want = clamp(s.jump.gauge / Math.max(1, s.jump.target), 0, 1.06);
      if (this.plateFor !== s.stop!.node) { this.plateFor = s.stop!.node; this.gauge = want; this.gaugeVel = 0; } // a new stop
      // The leap: a stiff spring toward the new value, so a surge visibly throws the fill forward.
      const acc = (want - this.gauge) * 170 - this.gaugeVel * 15;
      this.gaugeVel += acc * dt;
      this.gauge += this.gaugeVel * dt;
      if (Math.abs(want - this.gauge) < 0.0005 && Math.abs(this.gaugeVel) < 0.01) { this.gauge = want; this.gaugeVel = 0; }
      this.leapK = Math.max(0, this.leapK - dt * 2.2);
      this.fill.style.width = `${clamp(this.gauge, 0, 1.06) * 100}%`;
      this.fill.style.filter = this.leapK > 0 ? `brightness(${1 + this.leapK * 1.4})` : "";
      this.plate.style.transform = this.leapK > 0 ? `scale(${1 + this.leapK * 0.07})` : "";
      // The gauge's length is how much power the stop needs (design §6.5): a short bar for an easy
      // stop, a long one for a hard one. The boss's bar (her life) is always the full length.
      const nodes = s.map.nodes.filter((n) => n.system !== "boss" && n.system !== "port" && n.target > 0);
      const most = Math.max(1, ...nodes.map((n) => n.target));
      const here = s.map.nodes[s.stop!.node];
      const boss = s.stop!.system === "boss";
      const len = boss ? 640 : 150 + 450 * clamp((here?.target ?? most) / most);
      this.trackLen += (len - this.trackLen) * Math.min(1, dt * 4);
      const width = this.trackLen + 160;
      this.plate.style.width = `${width}px`;
      this.plate.style.left = `${960 - width / 2}px`;
      const over = s.jump.gauge > s.jump.target;
      this.plate.classList.toggle("ready", s.jump.full && !boss);
      this.plate.classList.toggle("over", over && !boss);
      this.plate.classList.toggle("boss", boss);
    }
    // ---- the fork: the timer rings the lane the nose points at, and everyone's pull shows as
    // their mitten tugging left or right at the nose (so a tie reads as a tie, and straight on wins).
    if (ph === "fork" && s.fork && ctx.fork) {
      const f = ctx.fork, k = clamp(s.fork.timeLeft / T.forkTime);
      const pullers = s.crew.filter((c) => c.control === "human");
      const mitts = pullers.map((c, i) => {
        const pull = clamp(c.pointer.x, -1, 1);
        const x = f.nose.x + pull * 190, y = f.nose.y + 30 + (i % 4) * 34 - Math.floor(i / 4) * 0;
        const flip = pull < -0.05 ? -1 : 1;
        return `<i class="tug" style="left:${x}px;top:${y}px;--pc:${hexStr(c.color)};transform:translate(-50%,-50%) scaleX(${flip}) rotate(${Math.abs(pull) > 0.05 ? 90 : 0}deg)">${MITT}</i>`;
      }).join("");
      this.forkUi.innerHTML = `<svg class="fring" style="left:${f.icon.x}px;top:${f.icon.y}px" viewBox="-120 -120 240 240">
        <circle r="104" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="16"/>${ring(104, k, "#86f4ff", 12)}</svg>${mitts}`;
    } else if (this.forkUi.innerHTML) this.forkUi.innerHTML = "";

    // ---- markers at the screen edge: places off screen (the goal big), raiders and larvae coming
    this.markers.innerHTML = stop ? this.drawMarkers(s, ctx, time) : "";
    // ---- the corner map
    this.mini.classList.toggle("on", stop && s.stop?.system !== "boss");
    if (stop && s.stop?.system !== "boss") this.drawMini(s, ctx, time);

    // ---- join corner (between stops, while there's room aboard)
    const between = ph === "build" || ph === "fork";
    this.join.classList.toggle("on", between && ctx.online && s.crew.length < 8);
    this.set("joinqr", this.join, `<div class="qr">${ctx.online ? qrSvg(ctx.joinUrl) : ""}</div><div class="addr">${addrLines(ctx.joinUrl)}</div>`);

    this.jflash.style.opacity = String(ctx.flash * 0.85);

    // ---- lobby
    this.lobby.classList.toggle("on", ph === "lobby");
    if (ph === "lobby") this.drawLobby(s, ctx);

    // ---- build break: scrap, free picks, who's ready
    const building = ph === "build" && !!s.build;
    this.build.classList.toggle("on", building);
    if (building) this.drawBuild(s, ctx);

    // ---- sector map flash
    const showMap = (time < this.mapUntil && ph === "system") || ph === "launch";
    this.map.classList.toggle("on", showMap);
    this.map.classList.toggle("mini", ph !== "launch");
    if (showMap && this.mapShownFor !== s.map.current + 100 * s.map.visited.length) { this.mapShownFor = s.map.current + 100 * s.map.visited.length; this.drawMap(s); }
    if (showMap) this.drawMap(s);

    // ---- end cards
    const over = ph === "won" || ph === "lost";
    // The card waits for the ending to play out (the ship breaking up, or the Moth spiralling away).
    this.end.classList.toggle("on", over && s.phaseTime > (ph === "lost" ? 4.2 : 3.0));
    this.end.classList.toggle("won", ph === "won");
    if (over) this.drawEnd(s, ctx);
    this.fade.style.opacity = ph === "lost" ? String(clamp((s.phaseTime - 2.6) / 1.6) * 0.55) : "0";
    void dt;
  }

  // ------------------------------------------------------------------ lobby

  private drawLobby(s: GameState, ctx: HudCtx) {
    const slots: string[] = [];
    for (let i = 0; i < 8; i++) {
      const c = s.crew[i];
      if (!c) {
        slots.push(`<div class="slot empty" data-slot="${i}" data-act="add"><div class="plus">${svg(MISC.bot)}<b>+</b></div></div>`);
        continue;
      }
      const robot = ctx.robot(c);
      const lvl = c.botLevel === "hard" ? 3 : c.botLevel === "easy" ? 1 : 2;
      slots.push(`<div class="slot${robot ? " bot" : ""}" data-slot="${i}" data-act="${robot ? "cycle" : ""}" style="--pc:${hexStr(c.color)}">
        ${portrait(c, robot)}${robot ? `<div class="pips">${"<i></i>".repeat(lvl)}${"<i class=off></i>".repeat(3 - lvl)}</div>` : ""}</div>`);
    }
    const hold = clamp(s.startHold / 1.5);
    const html = `
      <div class="title">Hearthship</div>
      <div class="joinbig">${ctx.online ? `<div class="qr">${qrSvg(ctx.joinUrl)}</div>` : ""}<div class="addr">${ctx.online ? addrLines(ctx.joinUrl) : "npm run dev"}</div></div>
      <div class="slots">${slots.join("")}</div>
      <div class="levels">${(["easy", "normal", "hard"] as BotLevel[]).map((l, i) => `<div class="lvl${ctx.botLevel === l ? " on" : ""}" data-level="${l}">${svg(MISC.bot)}<div class="pips">${"<i></i>".repeat(i + 1)}</div></div>`).join("")}</div>
      <div class="start${s.crew.length ? " on" : ""}"><svg viewBox="-60 -60 120 120"><circle r="50" class="bg"/>${ring(50, hold, "#f6ecd2", 10)}<g class="cicon" transform="scale(.9)">${BUTTON_ICONS.ready}</g></svg></div>`;
    this.set("lobby", this.lobby, html);
  }

  private lobbyClick(e: MouseEvent) {
    const t = e.target as HTMLElement;
    const lv = t.closest("[data-level]") as HTMLElement | null;
    if (lv) { this.onLevel(lv.dataset.level as BotLevel); return; }
    const slot = t.closest("[data-slot]") as HTMLElement | null;
    if (!slot) return;
    const act = slot.dataset.act;
    if (act === "add" || act === "cycle") this.onSlot(+slot.dataset.slot!, act);
  }

  // ------------------------------------------------------------------ edge markers

  private drawMarkers(s: GameState, ctx: HudCtx, time: number) {
    const sys = s.system!;
    let out = "";
    const edge = (p: { x: number; y: number }) => {
      let x = clamp(p.x, 76, W - 76), y = clamp(p.y, 76, H - 150);
      // Keep clear of the corner map.
      if (x > W - 480 && y > H - 360) { if (p.x - x > p.y - y) y = H - 370; else x = W - 490; }
      return { x, y, a: Math.atan2(p.y - y, p.x - x) * 180 / Math.PI };
    };
    for (const p of sys.places) {
      if (p.state === "done" || p.state === "eaten") continue;
      const goal = p.id === ctx.goal;
      // Planets are only worth a marker when someone wants to go there; nebulae are big enough to see.
      if (p.kind === "planet" && !goal && !this.wanted(s, p)) continue;
      const sp = ctx.toScreen(p.x, p.y, 0.5);
      if (sp.on) {
        // On screen: the goal gets a bouncing pin above it.
        if (goal) {
          const bob = Math.abs(Math.sin(time * 4)) * 18;
          const above = sp.y > 260;
          out += `<i class="pin${above ? "" : " up"}" style="left:${sp.x}px;top:${above ? sp.y - 170 - bob : sp.y + 100 + bob}px">${svg(PIN)}</i>`;
        }
        continue;
      }
      const e = edge(sp);
      out += `<i class="pm${goal ? " goal" : ""}" style="left:${e.x}px;top:${e.y}px"><b style="transform:rotate(${e.a}deg) translateX(${goal ? 62 : 40}px)"></b><span>${svg(PLACE_ICONS[p.kind])}</span></i>`;
    }
    for (const en of s.enemies) {
      if (!(en.kind === "raider" && en.mode === "chase") && !(en.kind === "larva" && en.mode === "approach")) continue;
      const sp = ctx.toScreen(en.x, en.y, 0.4);
      if (sp.on) continue;
      const e = edge(sp);
      out += `<i class="mk ${en.kind}" style="left:${e.x}px;top:${e.y}px;transform:translate(-50%,-50%) rotate(${e.a}deg)"></i>`;
    }
    return out;
  }

  private wanted(s: GameState, p: Place) {
    return s.passengers.some((x) => x.mode !== "gone" && x.want === "dropoff" && x.dest === p.id);
  }

  // ------------------------------------------------------------------ the corner map

  private drawMini(s: GameState, ctx: HudCtx, time: number) {
    const sys = s.system!;
    const MW = 340, MH = Math.min(230, Math.round(MW * sys.h / sys.w));
    const k = MW / sys.w;
    const mx = (x: number) => x * k, my = (y: number) => y * (MH / sys.h);
    // The dark: the rectangle clipped to the eaten side of the front.
    const f = sys.front;
    const corners = [[0, 0], [sys.w, 0], [sys.w, sys.h], [0, sys.h]];
    const side = (c: number[]) => c[0] * f.nx + c[1] * f.ny - f.edge;
    const poly: number[][] = [];
    for (let i = 0; i < 4; i++) {
      const a = corners[i], b = corners[(i + 1) % 4], da = side(a), db = side(b);
      if (da < 0) poly.push(a);
      if ((da < 0) !== (db < 0)) { const t = da / (da - db); poly.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    const dark = poly.length ? `<path class="dark" d="M${poly.map((c) => `${mx(c[0]).toFixed(1)} ${my(c[1]).toFixed(1)}`).join(" L")} Z"/>` : "";
    // The front's edge line (a violet rim).
    let rim = "";
    if (poly.length) {
      const pts = poly.filter((c) => Math.abs(side(c)) < 1);
      if (pts.length >= 2) rim = `<path class="rim" d="M${mx(pts[0][0])} ${my(pts[0][1])} L${mx(pts[1][0])} ${my(pts[1][1])}"/>`;
    }
    const st = sys.star;
    let body = `<circle class="star" cx="${mx(st.x)}" cy="${my(st.y)}" r="${Math.max(7, st.r * k)}"/>`;
    for (const p of sys.places) {
      if (p.state === "eaten") continue;
      const x = mx(p.x), y = my(p.y), goal = p.id === ctx.goal;
      if (p.kind === "nebula") { body += `<circle class="neb" cx="${x}" cy="${y}" r="${Math.max(10, p.r * k)}"/>`; continue; }
      const sz = goal ? 46 : p.kind === "planet" ? 26 : 32;
      const cls = `pl${p.state === "done" ? " done" : ""}${goal ? " goal" : ""}${p.kind === "planet" && this.wanted(s, p) ? " want" : ""}`;
      body += `<g class="${cls}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">${goal ? `<circle r="${sz * 0.62 + Math.sin(time * 5) * 3}" class="halo"/>` : ""}<svg x="${-sz / 2}" y="${-sz / 2}" width="${sz}" height="${sz}" viewBox="-50 -50 100 100">${PLACE_ICONS[p.kind]}</svg>${p.state === "done" ? `<svg x="2" y="-${sz / 2 + 2}" width="18" height="18" viewBox="-50 -50 100 100">${MISC.check}</svg>` : ""}</g>`;
    }
    const sh = s.ship;
    const ship = `<g transform="translate(${mx(sh.pos.x).toFixed(1)} ${my(sh.pos.y).toFixed(1)})"><circle r="15" class="me"/><path class="ship" d="M0 -11 C6 -6 7 2 6 9 L0 6 L-6 9 C-7 2 -6 -6 0 -11 Z"/></g>`;
    this.mini.innerHTML = `<svg viewBox="0 0 ${MW} ${MH}" width="${MW}" height="${MH}"><defs><clipPath id="mclip"><rect width="${MW}" height="${MH}" rx="14"/></clipPath></defs>
      <g clip-path="url(#mclip)"><rect class="sky" width="${MW}" height="${MH}"/>${body}${dark}${rim}${ship}</g><rect class="frame" width="${MW}" height="${MH}" rx="14"/></svg>`;
  }

  // ------------------------------------------------------------------ build break

  private drawBuild(s: GameState, ctx: HudCtx) {
    const b = s.build!;
    const people = s.crew.filter((c) => c.control === "human" && !ctx.robot(c));
    const who = (people.length ? people : s.crew).map((c) =>
      `<i class="who${b.ready[c.id] ? " ok" : ""}" style="--pc:${hexStr(c.color)}">${portrait(c, ctx.robot(c))}${b.ready[c.id] ? `<b>${svg(MISC.check)}</b>` : ""}</i>`).join("");
    const gifts = b.freeLeft > 0 ? `<div class="gifts">${Array.from({ length: Math.min(8, b.freeLeft) }, () => `<i class="gift">${svg(MISC.gift)}</i>`).join("")}</div>` : "";
    const port = b.kind === "port" ? `<i class="porticon">${svg(SYSTEM_ICONS.port)}</i>` : "";
    const html = `<div class="bar">${port}<div class="scrap">${nuts(s.ship.scrap)}</div>${gifts}<div class="readyrow">${who}</div></div>`;
    this.set("build", this.build, html);
  }

  // ------------------------------------------------------------------ the sector map

  private drawMap(s: GameState) {
    const nodes = s.map.nodes;
    const cols = Math.max(...nodes.map((n) => n.col)) + 1;
    const cx = (c: number) => 110 + c * 250, cy = (n: { col: number; lane: number }) => {
      const k = nodes.filter((m) => m.col === n.col).length;
      return 130 + (n.lane - (k - 1) / 2) * 92;
    };
    const cur = s.map.current;
    const visited = new Set(s.map.visited);
    const curCol = cur >= 0 ? nodes[cur].col : -1;
    let lines = "", dots = "";
    for (const n of nodes) for (const m of n.next.map((i) => nodes[i])) {
      const on = visited.has(n.id) && visited.has(m.id);
      const avail = n.id === cur && m.col === curCol + 1;
      lines += `<path d="M${cx(n.col)} ${cy(n)} C${cx(n.col) + 120} ${cy(n)} ${cx(m.col) - 120} ${cy(m)} ${cx(m.col)} ${cy(m)}" class="${on ? "on" : avail ? "next" : ""}"/>`;
    }
    for (const n of nodes) {
      const here = n.id === cur, been = visited.has(n.id);
      const gone = n.col < curCol && !been;
      dots += `<g transform="translate(${cx(n.col)} ${cy(n)})" class="node${here ? " here" : ""}${been ? " been" : ""}${gone ? " gone" : ""}">
        <circle r="${n.system === "boss" ? 46 : 38}" class="plate"/><g transform="scale(${n.system === "boss" ? 0.8 : 0.62})">${SYSTEM_ICONS[n.system]}</g></g>`;
    }
    const dark = curCol >= 1 ? cx(curCol - 1) - 40 : 0; // the Devourer has eaten all but the last hop
    const html = `<svg viewBox="0 0 ${110 * 2 + (cols - 1) * 250} 260">
      <defs><linearGradient id="dev" x1="0" x2="1"><stop offset="0" stop-color="#030205" stop-opacity=".85"/><stop offset=".8" stop-color="#030205" stop-opacity=".7"/><stop offset="1" stop-color="#2a1640" stop-opacity="0"/></linearGradient></defs>
      <g class="lines">${lines}</g>${dots}<rect x="-10" y="0" width="${Math.max(0, dark + 10)}" height="260" fill="url(#dev)"/></svg>`;
    this.set("map", this.map, html);
  }

  // ------------------------------------------------------------------ end cards

  private drawEnd(s: GameState, ctx: HudCtx) {
    const L = s.log, won = s.phase === "won";
    const path = s.map.visited.map((id) => `<i class="pnode">${svg(SYSTEM_ICONS[s.map.nodes[id].system])}</i>`).join(`<i class="dash"></i>`);
    const row = (icon: string, n: number) => n > 0 ? `<div class="row"><i class="ic">${svg(icon)}</i>${tally(n)}</div>` : "";
    const rows = [
      row(MISC.kill, L.kills), row(MISC.flame, L.firesOut), row(MISC.hull, L.breachesWelded), row(MISC.passenger, L.passengersServed),
      row(MISC.bolt, L.surges3), row(MISC.star, s.log.bought.length),
    ].join("");
    const crew = s.crew.map((c) => `<i class="who" style="--pc:${hexStr(c.color)}">${portrait(c, ctx.robot(c))}</i>`).join("");
    const hold = ctx.again;
    // No words: one big pictogram. Won: the Moth with a gold star. Lost: the wreck, and why (the hull
    // at zero, or the Devourer's maw when its time ran out).
    const why = L.endReason === "devourer" ? MISC.devourer : MISC.hullZero;
    const hero = won
      ? `<div class="hero won">${svg(`<defs><radialGradient id="wonglow"><stop offset="0" stop-color="#ffd27a" stop-opacity=".55"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient></defs><circle r="50" fill="url(#wonglow)"/>` + SYSTEM_ICONS.boss)}</div>`
      : `<div class="hero">${svg(MISC.wreck)}<i class="why">${svg(why)}</i></div>`;
    const html = `<div class="card">
      ${hero}
      <div class="path">${path}</div>
      <div class="rows">${rows}</div>
      <div class="crew">${crew}</div>
      <div class="again"><svg viewBox="-60 -60 120 120"><circle r="50" class="bg"/>${ring(50, hold, "#f6ecd2", 10)}<g class="cicon" transform="scale(.9)">${BUTTON_ICONS.ready}</g></svg></div></div>`;
    this.set("end", this.end, html);
  }
}

const MITT = `<svg viewBox="-40 -40 80 80"><path d="M-14 26 C-30 14 -30 -4 -22 -9 C-17 -12 -12 -9 -11 -5 L-11 -24 C-11 -31 -2 -31 -2 -24 L-2 -10 L-2 -28 C-2 -35 7 -35 7 -28 L7 -10 L7 -24 C7 -31 16 -31 16 -24 L16 6 C16 18 8 28 -3 28 Z" fill="var(--pc)" stroke="#16120e" stroke-width="5" stroke-linejoin="round"/></svg>`;

/** The join address as whole pieces that never break mid-word: the host, then the page. */
function addrLines(url: string) {
  const u = url.replace(/^https?:\/\//, "");
  const cut = u.indexOf("/");
  const host = cut < 0 ? u : u.slice(0, cut), path = cut < 0 ? "" : u.slice(cut);
  return `<span>${host}</span>${path ? `<span>${path}</span>` : ""}`;
}

/** The goal pin over a place on screen: a warm downward arrow. */
const PIN = `<path d="M-22 -40 H22 V0 H38 L0 40 L-38 0 H-22 Z" fill="#ffd27a" stroke="#16120e" stroke-width="7" stroke-linejoin="round"/>`;
