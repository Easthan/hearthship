// Everything drawn flat over the 3D picture (DOM, in the 1920x1080 stage):
// - in a system, only three readouts, no words or numbers: the Devourer's countdown dial (it only
//   ever goes down), the jump gauge, and a slim journey bar up the left edge (the beacon at the
//   top, the ship's marker, the Devourer's dark rising from the bottom). A small edge chevron
//   points at the goal only while it's off screen (on screen it has a halo in the world), and at
//   raiders and strays coming in;
// - in a build break: the scrap you have (nuts), the free picks left (gifts) and who's ready;
// - the sector map at launch, the join corner between systems;
// - the lobby (join address, QR, crew slots) and the end cards (wreck / win, a short logbook).
// Icons and pictures, not text.
import * as THREE from "three";
import { T } from "../sim/tuning.ts";
import type { BotLevel, Crew, GameState } from "../sim/types.ts";
import { MISC, SETPIECE_ICONS, PLACE_ICONS, SYSTEM_ICONS, BUTTON_ICONS, portraitSvg } from "../ui/icons.ts";
import { qrSvg } from "../ui/qr.ts";
import { ACCESSORIES } from "./crew";
import { clamp, hexStr } from "./common";

const W = 1920, H = 1080;
const svg = (body: string, vb = "-50 -50 100 100") => `<svg viewBox="${vb}">${body}</svg>`;
const portrait = (c: Crew, robot: boolean) => portraitSvg(hexStr(c.color), ACCESSORIES[c.id % 8], robot);
const div = (cls: string, html = "") => { const d = document.createElement("div"); d.className = cls; d.innerHTML = html; return d; };

/** Scrap as one nut per piece, in tidy rows of ten (a little gap after each five, so a glance
 *  reads it without counting). No big "five" nuts, no numbers. Many scrap: smaller nuts. */
export function nuts(n: number, max = 60) {
  n = Math.max(0, Math.min(max, Math.floor(n)));
  if (!n) return `<i class="nut none">${svg(MISC.nut)}</i>`;
  const size = n > 40 ? "xs" : n > 20 ? "sm" : "";
  let out = "";
  for (let r = 0; r * 10 < n; r++) {
    let row = "";
    for (let i = r * 10; i < Math.min(n, r * 10 + 10); i++) row += `<i class="nut${i % 5 === 4 ? " five" : ""}">${svg(MISC.nut)}</i>`;
    out += `<span class="nutrow">${row}</span>`;
  }
  return `<span class="nuts ${size}">${out}</span>`;
}
/** How many of a thing happened, as that many little pictures of it (a row of them, smaller as
 *  they pile up; past a dozen the rest show as a heap). No tally arithmetic. */
export function pictures(icon: string, n: number) {
  const k = Math.min(n, 12);
  let out = "";
  for (let i = 0; i < k; i++) out += `<i class="pic" style="--i:${i}">${svg(icon)}</i>`;
  return `<span class="pics${n > 6 ? " many" : ""}">${out}${n > 12 ? `<i class="pic more">${svg(icon)}</i>` : ""}</span>`;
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
  private jbar: HTMLDivElement;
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
      <div class="lobby"></div><div class="build"></div><div class="jbar"><svg viewBox="0 0 60 800"></svg></div><div class="map"></div><div class="end"></div>
      <div class="forkui"></div><div class="jflash"></div>`;
    parent.appendChild(el);
    const q = (s: string) => el.querySelector(s) as HTMLDivElement;
    this.plate = q(".plate"); this.ringEl = q(".timer"); this.fill = q(".fill");
    this.join = q(".join"); this.markers = q(".markers"); this.jflash = q(".jflash");
    this.lobby = q(".lobby"); this.build = q(".build"); this.jbar = q(".jbar"); this.map = q(".map"); this.end = q(".end"); this.fade = q(".fade"); this.forkUi = q(".forkui");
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

  update(s: GameState, ctx: HudCtx, time: number, dt: number) {
    const ph = s.phase;
    const stop = ph === "system" && !!s.system;
    // ---- timer + gauge plate
    this.plate.classList.toggle("on", stop);
    if (stop) {
      const d = s.devourer;
      // The countdown: what's left of the Devourer's sweep of this system. It only goes down.
      const frac = d.clockTotal ? clamp(d.clock / d.clockTotal) : 0;
      this.ringEl.style.background = `conic-gradient(#b07cff 0 ${frac * 360}deg, rgba(0,0,0,.45) 0)`;
      this.ringEl.classList.toggle("low", frac < 0.2 || d.warning);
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
    // ---- the journey bar
    this.jbar.classList.toggle("on", stop && s.stop?.system !== "boss");
    if (stop && s.stop?.system !== "boss") this.drawJourney(s, time, dt);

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

    // ---- the sector map (at launch only; it no longer flashes up on arrival)
    const showMap = ph === "launch";
    this.map.classList.toggle("on", showMap);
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
      const x = clamp(p.x, 190, W - 70), y = clamp(p.y, 70, H - 150);
      return { x, y, a: Math.atan2(p.y - y, p.x - x) * 180 / Math.PI };
    };
    for (const p of sys.places) {
      if (p.state === "done" || p.state === "eaten") continue;
      // Only the goal gets a marker, and only while it's off screen (on screen: its halo).
      if (p.id !== ctx.goal) continue;
      const sp = ctx.toScreen(p.x, p.y, 0.5);
      if (sp.on) continue;
      const e = edge(sp);
      const icon = (PLACE_ICONS as Record<string, string>)[p.kind] ?? MISC.star;
      out += `<i class="pm goal" style="left:${e.x}px;top:${e.y}px"><b style="transform:rotate(${e.a}deg) translateX(48px)"></b><span>${svg(icon)}</span></i>`;
    }
    // The derelict set-piece as the goal (it isn't a place).
    const sp = sys.setpiece;
    if (sp.kind === "derelict" && sp.goal && sp.state !== "done" && sp.state !== "eaten") {
      const p = ctx.toScreen(sp.x, sp.y, 0.5);
      if (!p.on) {
        const e = edge(p);
        out += `<i class="pm goal" style="left:${e.x}px;top:${e.y}px"><b style="transform:rotate(${e.a}deg) translateX(48px)"></b><span>${svg(SETPIECE_ICONS.derelict)}</span></i>`;
      }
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


  // ------------------------------------------------------------------ the journey bar

  /**
   * A slim rail up the left edge: the beacon at the top, the ship's marker at how far along the
   * route it is, and the Devourer's dark rising from the bottom to where the front is now.
   */
  /** The ship's marker as drawn (critic v4 #7: route progress can jump back when the ship strays
   *  sideways): it eases forward, and only ever creeps back a tiny amount, slowly. */
  private jMe = { sys: null as object | null, k: 0, floor: 0 };
  private drawJourney(s: GameState, time: number, dt: number) {
    const sys = s.system!;
    const pts = sys.route.pts, f = sys.front;
    // How much of the route the front has eaten (by arc length).
    let run = 0, eaten = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.y - a.y);
      const da = a.x * f.nx + a.y * f.ny - f.edge, db = b.x * f.nx + b.y * f.ny - f.edge;
      if (da < 0 && db < 0) eaten = run + l;
      else if (da < 0 !== db < 0) eaten = run + l * (da < 0 ? da / (da - db) : 0);
      run += l;
    }
    const dark = clamp(eaten / Math.max(1, run));
    const jm = this.jMe, real = clamp(sys.progress);
    if (jm.sys !== sys) { jm.sys = sys; jm.k = real; jm.floor = real; }
    // The best it's shown so far, less at most 2% of the route; forward it eases quickly, back slowly.
    jm.floor = Math.max(jm.floor, jm.k);
    const goal = Math.max(real, jm.floor - 0.02);
    jm.k += (goal - jm.k) * (1 - Math.exp(-(goal > jm.k ? 4 : 0.5) * Math.max(0, dt)));
    const me = clamp(jm.k);
    const y0 = 760, y1 = 60, Y = (k: number) => y0 + (y1 - y0) * k;
    const warn = s.devourer.warning, pulse = 0.5 + Math.sin(time * 9) * 0.5;
    const ready = sys.leverOpen || sys.goalFor === "jump";
    const html = `
      <defs><linearGradient id="jdark" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#050309"/><stop offset=".85" stop-color="#2a1444"/><stop offset="1" stop-color="#b07cff"/></linearGradient>
      <radialGradient id="jbeacon"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset=".4" stop-color="#bff6ff" stop-opacity=".8"/><stop offset="1" stop-color="#86f4ff" stop-opacity="0"/></radialGradient></defs>
      <rect x="22" y="${y1}" width="16" height="${y0 - y1}" rx="8" class="rail"/>
      <rect x="22" y="${Y(me)}" width="16" height="${Math.max(0, Y(0) - Y(me))}" rx="8" class="done"/>
      <rect x="20" y="${Y(dark)}" width="20" height="${Math.max(0, y0 + 10 - Y(dark))}" rx="10" fill="url(#jdark)"/>
      <rect x="16" y="${Y(dark) - 4}" width="28" height="8" rx="4" class="edge" style="opacity:${warn ? 0.5 + pulse * 0.5 : 0.85}"/>
      <circle cx="30" cy="${y1 - 10}" r="${ready ? 34 + pulse * 6 : 26}" fill="url(#jbeacon)"/>
      <path d="M30 ${y1 - 30} L40 ${y1 - 10} L30 ${y1 + 10} L20 ${y1 - 10} Z" class="beacon${ready ? " ready" : ""}"/>
      <g transform="translate(30 ${Y(me)})"><circle r="17" class="me"/><path class="ship" d="M0 -13 C7 -7 8 2 7 10 L0 7 L-7 10 C-8 2 -7 -7 0 -13 Z"/></g>`;
    (this.jbar.firstElementChild as SVGElement).innerHTML = html;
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
    // The dream planet glows at the far end, past the last system: where all this is going (a
    // little clearer the further along you are).
    const last = nodes.filter((n) => n.col === cols - 1)[0];
    const dx = cx(cols - 1) + 230, dy = last ? cy(last) : 130;
    const near = clamp(0.55 + (curCol + 1) / cols * 0.45);
    lines += last ? `<path d="M${cx(cols - 1) + 50} ${dy} L${dx - 70} ${dy}" class="dreamway"/>` : "";
    dots += `<g transform="translate(${dx} ${dy}) scale(1.45)" class="dream" opacity="${near.toFixed(2)}">${DREAM_PLANET}</g>`;
    const html = `<svg viewBox="0 0 ${110 * 2 + (cols - 1) * 250 + 230} 260">
      <defs><linearGradient id="dev" x1="0" x2="1"><stop offset="0" stop-color="#030205" stop-opacity=".85"/><stop offset=".8" stop-color="#030205" stop-opacity=".7"/><stop offset="1" stop-color="#2a1640" stop-opacity="0"/></linearGradient></defs>
      <g class="lines">${lines}</g>${dots}<rect x="-10" y="0" width="${Math.max(0, dark + 10)}" height="260" fill="url(#dev)"/></svg>`;
    this.set("map", this.map, html);
  }

  // ------------------------------------------------------------------ end cards

  private drawEnd(s: GameState, ctx: HudCtx) {
    const L = s.log, won = s.phase === "won";
    const path = s.map.visited.map((id) => `<i class="pnode">${svg(SYSTEM_ICONS[s.map.nodes[id].system])}</i>`).join(`<i class="dash"></i>`);
    const row = (icon: string, n: number) => n > 0 ? `<div class="row">${pictures(icon, n)}</div>` : "";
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
      ? `<div class="hero won">${svg(DREAM_PLANET)}</div>`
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

/** The win card's hero: the dream planet, glowing, with the little ship landing on it. */
export const DREAM_PLANET = `<defs><radialGradient id="dpglow"><stop offset="0" stop-color="#ffe2c8" stop-opacity=".7"/><stop offset="1" stop-color="#f2a8c0" stop-opacity="0"/></radialGradient>
  <radialGradient id="dpbody" cx=".38" cy=".32"><stop offset="0" stop-color="#fff0d8"/><stop offset=".55" stop-color="#f2a8c0"/><stop offset="1" stop-color="#8a5aa8"/></radialGradient>
  <clipPath id="dpclip"><circle cx="0" cy="12" r="30"/></clipPath></defs>
  <circle cx="0" cy="12" r="48" fill="url(#dpglow)"/>
  <ellipse cx="0" cy="14" rx="46" ry="9" fill="none" stroke="#ffe2a0" stroke-width="3" opacity=".8"/>
  <circle cx="0" cy="12" r="30" fill="url(#dpbody)" stroke="#16120e" stroke-width="3"/>
  <g clip-path="url(#dpclip)" fill="#9ad8b8" opacity=".85"><path d="M-30 8 C-18 2 -10 12 0 6 C8 2 14 10 30 4 L30 40 L-30 40 Z"/><circle cx="-12" cy="-4" r="4" fill="#fff6e0"/><circle cx="10" cy="-8" r="2.5" fill="#fff6e0"/></g>
  <path d="M-46 14 A46 9 0 0 0 46 14" fill="none" stroke="#ffe2a0" stroke-width="3"/>
  <g transform="translate(0 -24)"><path d="M0 -12 C6 -6 7 2 6 9 L0 6 L-6 9 C-7 2 -6 -6 0 -12 Z" fill="#f6ecd2" stroke="#16120e" stroke-width="2.5"/><path d="M-3 10 L0 18 L3 10 Z" fill="#ffb060"/></g>
  <g fill="#fff6e0"><circle cx="-38" cy="-30" r="1.6"/><circle cx="34" cy="-36" r="2"/><circle cx="40" cy="-14" r="1.3"/><circle cx="-42" cy="-6" r="1.2"/></g>`;
