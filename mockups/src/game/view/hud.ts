// Everything drawn flat over the 3D picture (DOM, in the 1920x1080 stage):
// - in a system: the Hearth and the hull, and a slim journey bar up the left edge (the gate at the
//   top, the ship's marker, the dark rising from the bottom). A small edge chevron points at the
//   goal only while it's off screen, and at raiders and strays coming in;
// - in a build break: the scrap you have (nuts), the free picks left (gifts) and who's ready;
// - the sector map at launch, the join corner between systems;
// - the end cards (won: what the crew did; lost: what broke us, a tip, and what we saved).
// (The character select is select.ts.) Icons and pictures, not text.
import * as THREE from "three";
import type { Crew, GameState } from "../sim/types.ts";
import { MISC, MOTHLET, MOTHLET_BIG, SETPIECE_ICONS, PLACE_ICONS, SYSTEM_ICONS, BUTTON_ICONS } from "../ui/icons.ts";
import { giftFor } from "../sim/build.ts";
import type { Opened } from "../saved.ts";
import { LOCK_PIC, foundPic } from "./hangar.ts";
import { GIFT_WORDS } from "../ui/words.ts";
import { qrSvg } from "../ui/qr.ts";
import { portraitOf } from "./cast.ts";
import { nextStretch, sideReady, waveOn } from "../sim/waves.ts";
import { SHIP_CENTER, hullDistance } from "../sim/grid.ts";
import { TWIST_CSS, TWIST_ICONS, twistHtml, twistTick } from "./twist.ts";
import { clamp, hexStr } from "./common";
import { forkCardsHtml, forkCardsTick, mapHtml, mapStyles } from "./map";

const W = 1920, H = 1080;
const svg = (body: string, vb = "-50 -50 100 100") => `<svg viewBox="${vb}">${body}</svg>`;
const portrait = portraitOf;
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
  return k <= 0 ? "" : `<circle r="${r}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${c * clamp(k)} ${c}" transform="rotate(-90)"/>`;
};

/** The way to the next thing to find (null: everything's found), and what this run found. */
export interface Found { way: { n: number; was: number; now: number } | null; news: readonly Opened[] }

export interface HudCtx {
  /** Crew drawn as robots (filler bots). */
  robot: (c: Crew) => boolean;
  /** Join address for phones (shown big in the lobby, small between stops). */
  joinUrl: string;
  /** Can phones reach us (dev-server relay present)? */
  online: boolean;
  camera: THREE.Camera;
  /** The place worth going to now (its id), or -1. */
  goal: number;
  /** The 3D view's jump flash, 0..1. */
  flash: number;
  /** End card: how far someone has held the button to fly again (0..1). */
  again: number;
  found: Found;
  /** The fork: where the chosen lane's icon is and where the nose is (stage px). */
  fork: { icon: { x: number; y: number }; nose: { x: number; y: number } } | null;
  /** A WORLD FRAME point (px, h meters up) -> stage px. */
  toScreen: (x: number, y: number, h?: number) => { x: number; y: number; on: boolean };
}

export class Hud {
  el: HTMLDivElement;
  private plate: HTMLDivElement;
  private fill: HTMLDivElement;
  private hearthName: HTMLElement;
  private hullBar: HTMLDivElement;
  private hullLeft: HTMLDivElement;
  private hullLost: HTMLDivElement;
  /** The hull as drawn: what's left, and the pale part just knocked off (it drains away). */
  private hullK = 1;
  private hullGhost = 1;
  private hullHit = 0;
  private join: HTMLDivElement;
  private markers: HTMLDivElement;
  private jflash: HTMLDivElement;
  private build: HTMLDivElement;
  private jbar: HTMLDivElement;
  private map: HTMLDivElement;
  private end: HTMLDivElement;
  private fade: HTMLDivElement;
  private forkUi: HTMLDivElement;
  private twistUi: HTMLDivElement;
  private powerUi: HTMLDivElement;
  private lastKey = new Map<string, string>();
  private gauge = 0;
  private gaugeVel = 0;
  private leapK = 0;
  private trackLen = 400;
  private plateFor = -1;

  constructor(parent: HTMLElement) {
    mapStyles();
    { const st = document.createElement("style"); st.textContent = TWIST_CSS; document.head.appendChild(st); }
    const el = this.el = div("hud");
    el.innerHTML = `
      <div class="plate"><div class="bars">
        <div class="gauge"><b class="hearthname">Hearth</b><div class="track"><div class="fill"></div><div class="jump"></div></div></div>
        <div class="gauge"><b>Hull</b><div class="track hullbar"><div class="lost"></div><div class="left"></div></div></div></div><div class="waves"></div></div>
      <div class="fade"></div><div class="markers"></div>
      <div class="join"><div class="qr"></div><div class="addr"></div></div>
      <div class="build"></div><div class="jbar"><svg viewBox="0 0 60 800"></svg></div><div class="map"></div><div class="end"></div>
      <div class="forkui"></div><div class="twist"></div><div class="power"></div><div class="jflash"></div>`;
    parent.appendChild(el);
    const q = (s: string) => el.querySelector(s) as HTMLDivElement;
    this.plate = q(".plate"); this.fill = q(".fill");
    this.hearthName = q(".hearthname"); this.hullBar = q(".hullbar"); this.hullLeft = q(".hullbar .left"); this.hullLost = q(".hullbar .lost");
    this.join = q(".join"); this.markers = q(".markers"); this.jflash = q(".jflash");
    this.build = q(".build"); this.jbar = q(".jbar"); this.map = q(".map"); this.end = q(".end"); this.fade = q(".fade"); this.forkUi = q(".forkui");
    this.twistUi = q(".twist"); this.powerUi = q(".power");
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
      const want = clamp(s.jump.gauge / Math.max(1, s.jump.target), 0, 1.06);
      if (this.plateFor !== s.stop!.node) { this.plateFor = s.stop!.node; this.gauge = want; this.gaugeVel = 0; } // a new stop
      // The leap: a stiff spring toward the new value, so a surge visibly throws the fill forward.
      const acc = (want - this.gauge) * 170 - this.gaugeVel * 15;
      this.gaugeVel += acc * dt;
      this.gauge += this.gaugeVel * dt;
      if (Math.abs(want - this.gauge) < 0.0005 && Math.abs(this.gaugeVel) < 0.01) { this.gauge = want; this.gaugeVel = 0; }
      this.leapK = Math.max(0, this.leapK - dt * 2.2);
      // (The Moth's bar is what she has left: it runs down as we burn her.)
      const left = s.stop!.system === "boss" ? 1 - this.gauge : this.gauge;
      this.fill.style.width = `${clamp(left, 0, 1.06) * 100}%`;
      this.fill.style.filter = this.leapK > 0 ? `brightness(${1 + this.leapK * 1.4})` : "";
      this.plate.style.transform = this.leapK > 0 ? `scale(${1 + this.leapK * 0.07})` : "";
      // The gauge's length is how much power the stop needs (design §6.5): a short bar for an easy
      // stop, a long one for a hard one. The boss's bar (her life) is always the full length.
      const nodes = s.map.nodes.filter((n) => n.system !== "boss" && n.system !== "port" && n.target > 0);
      const most = Math.max(1, ...nodes.map((n) => n.target));
      const here = s.map.nodes[s.stop!.node];
      const boss = s.stop!.system === "boss";
      const len = boss ? 420 : 150 + 300 * clamp((here?.target ?? most) / most);
      this.trackLen += (len - this.trackLen) * Math.min(1, dt * 4);
      const waves = boss ? [] : s.system!.waves;
      this.set("waves", this.plate.querySelector(".waves")!, waves.map((w) => `<i class="${w.state === "warn" ? "on" : w.state === "done" && !w.bitten ? "done clean" : w.state}">${svg(MOTHLET)}${w.state !== "done" ? "" : `<b>${w.bitten ? `<svg viewBox="-60 -60 120 120"><circle r="46" fill="#d8402c" stroke="#16120e" stroke-width="8"/><path d="M-20 -20 L20 20 M20 -20 L-20 20" stroke="#fff" stroke-width="14" stroke-linecap="round"/></svg>` : svg(MISC.check)}</b>`}</i>`).join(""));
      const width = this.trackLen + 150 + waves.length * 62;
      this.plate.style.width = `${width}px`;
      const over = s.jump.gauge > s.jump.target;
      this.plate.classList.toggle("ready", s.jump.full && !boss);
      this.plate.classList.toggle("over", over && !boss);
      this.plate.classList.toggle("boss", boss);
      if (this.hearthName.textContent !== (boss ? "Moth" : "Hearth")) this.hearthName.textContent = boss ? "Moth" : "Hearth";
      // The hull: what's left of it, with the bit just lost showing pale before it drains away.
      const hull = clamp(s.ship.hull / Math.max(1, s.ship.maxHull));
      if (hull < this.hullK - 0.004) this.hullHit = 1;
      if (hull > this.hullGhost) this.hullGhost = hull;
      this.hullK = hull;
      this.hullHit = Math.max(0, this.hullHit - dt * 1.4);
      if (this.hullHit < 0.35) this.hullGhost += (hull - this.hullGhost) * (1 - Math.exp(-dt * 4));
      this.hullLeft.style.width = `${hull * 100}%`;
      this.hullLost.style.width = `${this.hullGhost * 100}%`;
      this.hullBar.style.transform = this.hullHit > 0.02 ? `translateX(${Math.sin(time * 70) * 5 * this.hullHit}px)` : "";
      this.hullBar.classList.toggle("worn", hull < 0.6 && hull >= 0.3);
      this.hullBar.classList.toggle("bad", hull < 0.3);
    }
    // ---- a twist to choose: two cards, and everyone's pull at the nose
    this.twistUi.classList.toggle("on", ph === "twist");
    if (ph === "twist" && s.twist) { this.set("twist", this.twistUi, twistHtml(s)); twistTick(this.twistUi, s); }
    // ---- in a break: the sides the next stretch's moths come from, and how ready we are on each
    this.powerUi.classList.toggle("on", ph === "build" && !!s.build && s.build.kind !== "kit");
    if (ph === "build") this.drawPower(s, ctx);
    // ---- the fork: a card for each lane (map.ts), the time left along the chosen one's foot, and
    // everyone's pull as their mitten tugging left or right at the nose (straight on wins a tie).
    if (((ph === "fork" && s.fork) || (ph === "twist" && s.twist)) && ctx.fork) {
      const f = ctx.fork;
      if (!this.forkUi.firstElementChild) this.forkUi.innerHTML = `<div class="lanecards"></div><div class="tugs"></div>`;
      const cards = this.forkUi.firstElementChild as HTMLElement;
      if (s.fork) { this.set("lanecards", cards, forkCardsHtml(s)); forkCardsTick(cards, s); } else this.set("lanecards", cards, "");
      const pullers = s.crew.filter((c) => c.control === "human");
      (this.forkUi.lastElementChild as HTMLElement).innerHTML = pullers.map((c, i) => {
        const pull = clamp(c.pointer.x, -1, 1);
        const x = f.nose.x + pull * 190, y = f.nose.y + 30 + (i % 4) * 34;
        const flip = pull < -0.05 ? -1 : 1;
        return `<i class="tug" style="left:${x}px;top:${y}px;--pc:${hexStr(c.color)};transform:translate(-50%,-50%) scaleX(${flip}) rotate(${Math.abs(pull) > 0.05 ? 90 : 0}deg)">${MITT}</i>`;
      }).join("");
    } else if (this.forkUi.firstElementChild) { this.forkUi.innerHTML = ""; this.lastKey.delete("lanecards"); }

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

    // ---- build break: scrap, free picks, who's ready
    const building = ph === "build" && !!s.build;
    this.build.classList.toggle("on", building);
    if (building) this.drawBuild(s, ctx);

    // ---- the sector map (at launch, and as a slim strip over the fork's cards)
    const showMap = ph === "launch" || ph === "fork";
    this.map.classList.toggle("on", showMap);
    if (showMap) this.map.classList.toggle("strip", ph === "fork");
    if (showMap) this.drawMap(s);

    // ---- end cards
    const over = ph === "won" || ph === "lost";
    // The card waits for the ending to play out (the ship breaking up, or the Moth spiralling away).
    this.end.classList.toggle("on", over && s.phaseTime > (ph === "lost" ? 4.2 : 3.8));
    this.end.classList.toggle("won", ph === "won");
    if (over) this.drawEnd(s, ctx);
    this.fade.style.opacity = ph === "lost" ? String(clamp((s.phaseTime - 2.6) / 1.6) * 0.12) : "0";
    void dt;
  }

  // ------------------------------------------------------------------ edge markers

  private drawMarkers(s: GameState, ctx: HudCtx, time: number) {
    const sys = s.system!;
    let out = "";
    const edge = (p: { x: number; y: number }) => {
      const x = clamp(p.x, 190, W - 70);
      let y = clamp(p.y, 70, H - 150);
      // Clear of the checklist (top right) and the gauges (bottom left).
      if (x > W - 520) y = Math.max(y, sys.mission ? 370 : 285);
      if (x < 330 + this.trackLen) y = Math.min(y, 880);
      return { x, y, a: Math.atan2(p.y - y, p.x - x) * 180 / Math.PI };
    };
    for (const p of sys.places) {
      if (p.state === "done" || p.state === "eaten") continue;
      // Only the goal gets a marker, and only while it's off screen (on screen: its halo).
      // (And not while a wave's on: that's the one thing to look at.)
      if (p.id !== ctx.goal || waveOn(s)) continue;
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
    // A wave: which sides it's coming from, pulsing while it's on its way and as long as any on that side are out of sight.
    for (const w of sys.waves) {
      if (w.state !== "warn" && w.state !== "on") continue;
      const mine = w.state === "on" ? s.enemies.filter((e) => e.wave === w.id && e.hp > 0) : [];
      for (const d of w.dirs) {
        if (w.state === "on" && !w.units.length && !mine.some((e) => { const a = Math.atan2(e.y - s.ship.pos.y, e.x - s.ship.pos.x); return Math.cos(a - d) > 0.7 && !ctx.toScreen(e.x, e.y, 0.6).on; })) continue;
        const p = this.besideHull(s, ctx, d, 170);
        out += `<i class="wv" style="left:${p.x.toFixed(0)}px;top:${p.y.toFixed(0)}px"><b style="transform:rotate(${(Math.atan2(p.uy, p.ux) * 180 / Math.PI).toFixed(0)}deg) translateX(64px)"></b><span>${svg(w.units.includes("hulk") ? MOTHLET_BIG : MOTHLET)}</span></i>`;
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
    const html = `<div class="bar">${port}<div class="scrap">${nuts(s.ship.scrap)}</div>${gifts}${s.twists.length ? `<div class="twisted">${s.twists.map((k) => `<i>${svg(TWIST_ICONS[k])}</i>`).join("")}</div>` : ""}<div class="readyrow">${who}</div></div>`;
    this.set("build", this.build, html);
  }

  /** A break: the sides the next stretch's moths come from, each a badge just off the hull whose ring
   *  fills as the guns there get strong enough for it (green and ticked: we're set on that side). */
  private drawPower(s: GameState, ctx: HudCtx) {
    const n = nextStretch(s), pic = n >= 5 && n < s.map.stretches ? MOTHLET_BIG : MOTHLET;
    this.set("power", this.powerUi, sideReady(s, n).map(({ a, ready }) => {
      const p = this.besideHull(s, ctx, a, 150), k = Math.min(1, ready), c = k >= 1 ? "#7be08e" : k >= 0.5 ? "#ffc94d" : "#ff6a4a";
      return `<i class="side${k >= 1 ? " ok" : ""}" style="left:${p.x.toFixed(0)}px;top:${p.y.toFixed(0)}px"><svg viewBox="-60 -60 120 120"><circle r="50" fill="#4a3c5c" stroke="rgba(246,236,210,.25)" stroke-width="9"/>${k > 0.03 ? ring(50, k, c, 10) : ""}<g transform="scale(.74)">${pic}</g></svg>
        <b style="transform:rotate(${(Math.atan2(p.uy, p.ux) * 180 / Math.PI + 180).toFixed(0)}deg) translateX(58px);border-left-color:${c}"></b>${k >= 1 ? `<u>${svg(MISC.check)}</u>` : ""}</i>`;
    }).join(""));
  }

  /** A stage point just off the hull on that side (a screen angle), always on the screen and clear of
   *  the cards in its corners. */
  private besideHull(s: GameState, ctx: HudCtx, a: number, off: number) {
    const cx = Math.cos(a), cy = Math.sin(a);
    let r = 1500;
    while (r > 60 && hullDistance(SHIP_CENTER.x + cx * r, SHIP_CENTER.y + cy * r) > off) r -= 30;
    const p = ctx.toScreen(s.ship.pos.x + cx * r, s.ship.pos.y + cy * r, 0), o = ctx.toScreen(s.ship.pos.x, s.ship.pos.y, 0);
    const l = Math.hypot(p.x - o.x, p.y - o.y) || 1;
    let x = clamp(p.x, 130, 1790), y = clamp(p.y, 215, 1000);
    if (x > 1420 && y < 290) y = 290;
    if (x < 700 && y > 870) { if (x < 420) y = 870; else x = 760; }
    return { x, y, ux: (p.x - o.x) / l, uy: (p.y - o.y) / l };
  }

  // ------------------------------------------------------------------ the sector map

  private drawMap(s: GameState) { this.set("map", this.map, mapHtml(s, s.phase !== "fork", DREAM_PLANET)); }

  // ------------------------------------------------------------------ end cards

  /**
   * The end, laid over the picture itself (no card): lost, the wreck drifts in the middle of the
   * screen with a headline over it, how far we got, and one thing to do better; won, the dream planet.
   */
  private drawEnd(s: GameState, ctx: HudCtx) {
    const L = s.log, won = s.phase === "won", took = lossOf(s)[0];
    const dark = L.endReason === "devourer" || L.endReason === "bite";
    const again = `<div class="again"><span>Hold to fly again</span><svg viewBox="-60 -60 120 120"><circle r="50" class="bg"/>${ring(50, ctx.again, "#f6ecd2", 10)}<g class="cicon" transform="scale(.9)">${BUTTON_ICONS.ready}</g></svg></div>`;
    // The way to the next thing: a pip for each stretch, this run's in gold; a find shows what it is.
    const w = ctx.found.way, news = ctx.found.news[0];
    const find = w || news ? `<div class="find">${w && !(news && !won) ? `<div class="pips">${Array.from({ length: w.n }, (_, i) => `<b class="${i < w.was ? "on" : i < w.now ? "on new" : ""}"></b>`).join("")}</div>` : ""}
      <svg class="${news ? "got" : ""}" viewBox="${news ? "-64 -70 128 140" : "-26 -28 52 58"}">${news ? foundPic(news) : LOCK_PIC}</svg>${news ? "<span>We found something!</span>" : ""}</div>` : "";
    if (won) {
      const stat = (icon: string, n: number, what: string) => n > 0 ? `<div class="stat">${svg(icon)}<b>${n}</b><span>${what}</span></div>` : "";
      const crew = s.crew.map((c) => `<i class="who" style="--pc:${hexStr(c.color)}">${portrait(c, ctx.robot(c))}</i>`).join("");
      const beat = s.twists.map((k) => `<i>${svg(TWIST_ICONS[k])}</i>`).join("");
      this.set("end", this.end, `<div class="title">We made it</div><div class="line">The world from the dream is real.</div>${find}
        <div class="foot"><div class="crew">${crew}</div><div class="stats">${stat(MOTHLET, L.kills, "shot down")}${stat(MISC.flame, L.firesOut, "fires out")}</div>${beat ? `<div class="twisted">${beat}</div>` : ""}${again}</div>`);
      return;
    }
    const cause = dark ? { title: "The dark caught us", icon: MISC.devourer, tip: "Feed the Hearth faster." }
      : took ? { title: took.title, icon: took.icon, tip: took.tip } : { title: "The ship broke up", icon: MISC.hullZero, tip: "Fix holes fast." };
    // How far we got: a stop for each stretch, lit up to here, and the dream at the far end.
    const n = s.map.stretches, at = clamp(s.map.nodes[s.map.current]?.stretch ?? 1, 1, n), STEP = 118, x = (i: number) => 60 + (i - 1) * STEP, end = x(n) + STEP * 1.15;
    const way = `<svg class="way" viewBox="0 0 ${end + 70} 130"><path d="M${x(1)} 70 H${x(at)}" class="on"/><path d="M${x(at)} 70 H${end - 46}" class="off"/>
      ${Array.from({ length: n }, (_, i) => `<circle cx="${x(i + 1)}" cy="70" r="${i + 1 === at ? 30 : 13}" class="${i + 1 < at ? "on" : i + 1 === at ? "here" : ""}"/>`).join("")}
      <g transform="translate(${x(at)} 70) scale(.44)">${cause.icon}</g><g transform="translate(${end} 66) scale(1.15)">${DREAM_PLANET}</g></svg>`;
    const left = giftFor(s);
    this.set("end", this.end, `<div class="title">${cause.title}</div>${way}
      <div class="foot"><div class="next">${svg(cause.icon)}<span><small>Next time</small>${cause.tip}</span></div>
      ${left ? `<div class="next left">${svg(MISC.gift)}<span><small>Saved for our next ship</small>${GIFT_WORDS[left][0].toUpperCase()}${GIFT_WORDS[left].slice(1)}</span></div>` : ""}${find}${again}</div>`);
  }
}

/** What took the hull this run, worst first: how to say it, its picture, and what to do about it. */
function lossOf(s: GameState) {
  const d = s.log.damageBy;
  return [
    { n: d.rock, title: "Rocks broke us", icon: PLACE_ICONS.rock, tip: "Steer round the ones ringed in red." },
    { n: d.shot, title: "Raiders broke us", icon: PLACE_ICONS.pirates, tip: "Shoot the one that's glowing first." },
    { n: d.gnaw, title: "The moths got in", icon: MOTHLET, tip: "Put guns where the moths come from." },
    { n: d.fire + d.breach, title: "She burned out", icon: MISC.flame, tip: "Fix fires and holes first." },
    { n: d.bite, title: "The dark caught us", icon: MISC.devourer, tip: "Feed the Hearth faster." },
    // (Beaten in her own system, it's Mother Moth, whatever else wore us down.)
    { n: s.moth ? 9999 : d.moth, title: "Mother Moth got us", icon: SETPIECE_ICONS.moth, tip: "Do what her red marks say." },
  ].filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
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
