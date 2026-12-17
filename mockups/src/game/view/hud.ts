// Everything drawn flat over the 3D picture (DOM, in the 1920x1080 stage):
// - during a stop, only the Devourer timer and the jump gauge (tech.md §3 rule 7);
// - edge markers for threats still off screen;
// - between stops: the hyperspace shelf and the port (pointers, hold rings, wishes, ready marks),
//   the sector map flash, the join corner;
// - the lobby (join address, QR, crew slots) and the end cards (wreck / win, a short logbook).
// Icons and pictures, not text; a few big words only on cards between stops.
import * as THREE from "three";
import { PARTS } from "../sim/parts.ts";
import { T } from "../sim/tuning.ts";
import type { BotLevel, Crew, GameState, ShopItem } from "../sim/types.ts";
import { canBuy } from "../sim/shop.ts";
import { MISC, PART_ICONS, SHOP_ICONS, STOP_ICONS, BUTTON_ICONS, portraitSvg } from "../ui/icons.ts";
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
  incoming: { x: number; y: number; kind: string }[];
  /** The 3D view's jump flash, 0..1. */
  flash: number;
  /** End card: how far someone has held the button to fly again (0..1). */
  again: number;
  /** The fork: where the chosen lane's icon is and where the nose is (stage px). */
  fork: { icon: { x: number; y: number }; nose: { x: number; y: number } } | null;
  /** World -> stage px. */
  toScreen: (x: number, y: number) => { x: number; y: number; on: boolean };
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
  private shop: HTMLDivElement;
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
      <div class="lobby"></div><div class="shop"></div><div class="map"></div><div class="end"></div>
      <div class="forkui"></div><div class="jflash"></div>`;
    parent.appendChild(el);
    const q = (s: string) => el.querySelector(s) as HTMLDivElement;
    this.plate = q(".plate"); this.ringEl = q(".timer"); this.fill = q(".fill");
    this.join = q(".join"); this.markers = q(".markers"); this.jflash = q(".jflash");
    this.lobby = q(".lobby"); this.shop = q(".shop"); this.map = q(".map"); this.end = q(".end"); this.fade = q(".fade"); this.forkUi = q(".forkui");
    this.lobby.addEventListener("click", (e) => this.lobbyClick(e));
    this.lobby.addEventListener("contextmenu", (e) => { e.preventDefault(); const s = (e.target as HTMLElement).closest("[data-slot]") as HTMLElement | null; if (s) this.onSlot(+s.dataset.slot!, "remove"); });
  }

  /** Only touch the DOM when something visible changed. */
  private set(key: string, el: HTMLElement, html: string) {
    if (this.lastKey.get(key) === html) return;
    this.lastKey.set(key, html);
    el.innerHTML = html;
  }

  /** Where shop item k is drawn, in stage px (for the bought part's flight), or null. */
  itemScreen(k: number) {
    const el = this.shop.querySelectorAll(".item")[k] as HTMLElement | undefined;
    if (!el) return null;
    const st = this.el.getBoundingClientRect(), r = el.getBoundingClientRect();
    const sc = st.width / W;
    return { x: (r.left + r.width / 2 - st.left) / sc, y: (r.top + r.height / 2 - st.top) / sc };
  }

  /** A surge landed: the gauge leaps (a spring with a little overshoot, a flash and a bump). */
  leap(size: number) { this.leapK = Math.min(1, 0.45 + size * 2); this.gaugeVel += 1.2 + size * 6; }

  /** The sector map flashes up on arrival. */
  showMap(time: number, secs = 1.8) { this.mapUntil = time + secs; }

  update(s: GameState, ctx: HudCtx, time: number, dt: number) {
    const ph = s.phase;
    const stop = ph === "stop";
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
      const nodes = s.map.nodes.filter((n) => n.kind !== "boss" && n.kind !== "port" && n.target > 0);
      const most = Math.max(1, ...nodes.map((n) => n.target));
      const here = s.map.nodes[s.stop!.node];
      const len = s.stop!.kind === "boss" ? 640 : 150 + 450 * clamp((here?.target ?? most) / most);
      this.trackLen += (len - this.trackLen) * Math.min(1, dt * 4);
      const width = this.trackLen + 160;
      this.plate.style.width = `${width}px`;
      this.plate.style.left = `${960 - width / 2}px`;
      const over = s.jump.gauge > s.jump.target;
      this.plate.classList.toggle("ready", s.jump.full && s.stop?.kind !== "boss");
      this.plate.classList.toggle("over", over && s.stop?.kind !== "boss");
      this.plate.classList.toggle("boss", s.stop?.kind === "boss");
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

    // ---- markers for threats on their way, at the screen edge
    let mk = "";
    if (stop) for (const it of ctx.incoming) {
      const p = ctx.toScreen(it.x, it.y);
      if (p.on) continue;
      const x = clamp(p.x, 46, W - 46), y = clamp(p.y, 46, H - 46);
      const a = Math.atan2(p.y - y, p.x - x) * 180 / Math.PI;
      mk += `<i class="mk ${it.kind}" style="left:${x}px;top:${y}px;transform:translate(-50%,-50%) rotate(${a}deg)"></i>`;
    }
    this.markers.innerHTML = mk;

    // ---- join corner (between stops, while there's room aboard)
    const between = ph === "shop" || ph === "fork" || ph === "port";
    this.join.classList.toggle("on", between && ctx.online && s.crew.length < 8);
    this.set("joinqr", this.join, `<div class="qr">${ctx.online ? qrSvg(ctx.joinUrl) : ""}</div><div class="addr">${addrLines(ctx.joinUrl)}</div>`);

    this.jflash.style.opacity = String(ctx.flash * 0.85);

    // ---- lobby
    this.lobby.classList.toggle("on", ph === "lobby");
    if (ph === "lobby") this.drawLobby(s, ctx);

    // ---- shop / port
    const shopping = (ph === "shop" || ph === "port") && !!s.shop;
    this.shop.classList.toggle("on", shopping);
    this.shop.classList.toggle("port", ph === "port");
    if (shopping) this.drawShop(s, ctx);

    // ---- sector map flash
    const showMap = (time < this.mapUntil && ph === "stop") || ph === "launch";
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

  // ------------------------------------------------------------------ shop

  private itemIcon(it: ShopItem) {
    if (it.kind === "part") return PART_ICONS[it.part];
    return SHOP_ICONS[it.kind];
  }

  private drawShop(s: GameState, ctx: HudCtx) {
    const shop = s.shop!;
    const port = shop.kind === "port";
    // Items.
    const items = shop.items.map((it, k) => {
      const ready = it.kind === "ready";
      const afford = ready || canBuy(s, it);
      const big = it.kind === "part";
      const overs = s.crew.filter((c) => shop.over[c.id] === k);
      const faces = overs.map((c) => `<i class="face" style="--pc:${hexStr(c.color)}">${portrait(c, ctx.robot(c))}</i>`).join("");
      // Hold rings: one per crew holding on it, in their color.
      const rings = overs.filter((c) => shop.hold[c.id] > 0).map((c, j) =>
        ring(94 + j * 12, shop.hold[c.id] / (ready ? T.readyHold : T.buyHold), hexStr(c.color), 10)).join("");
      const count = ready && shop.countdown !== null ? ring(108, shop.countdown / T.shelfCountdown, "#86f4ff", 6) : "";
      const extra = it.kind === "repair" ? `<div class="meter">${hullBar(s.ship.hull, s.ship.maxHull)}</div>`
        : it.kind === "fuel" ? `<div class="meter fuel">${Array.from({ length: 6 }, (_, i) => `<i class="${i < s.ship.fuel ? "on" : ""}"></i>`).join("")}</div>` : "";
      return `<div class="item${big ? " big" : ""}${it.sold ? " sold" : ""}${afford ? "" : " poor"}${ready ? " ready" : ""}${overs.length ? " over" : ""}" style="left:${it.x * 100}%;top:${it.y * 100}%">
        <svg class="rings" viewBox="-130 -130 260 260">${count}${rings}</svg>
        <div class="disc">${svg(this.itemIcon(it))}</div>
        ${ready ? "" : `<div class="price">${it.sold ? "" : nuts(it.price)}</div>`}${extra}
        <div class="faces">${faces}</div>${it.sold ? `<div class="stamp">${svg(MISC.check)}</div>` : ""}</div>`;
    }).join("");
    // Pointers.
    const ptrs = s.crew.filter((c) => c.control === "human").map((c) =>
      `<i class="ptr" style="left:${c.pointer.x * 100}%;top:${c.pointer.y * 100}%;--pc:${hexStr(c.color)}">${MITT}</i>`).join("");
    // Who's ready.
    const readyRow = s.crew.filter((c) => c.control === "human").map((c) =>
      `<i class="who${shop.ready[c.id] ? " ok" : ""}" style="--pc:${hexStr(c.color)}">${portrait(c, ctx.robot(c))}${shop.ready[c.id] ? `<b>${svg(MISC.check)}</b>` : ""}</i>`).join("");
    // The part someone is pointing at: its name and its one line.
    const hov = s.crew.map((c) => shop.items[shop.over[c.id] ?? -1]).find((it) => it?.kind === "part");
    const info = hov && hov.kind === "part" ? `<div class="pname">${PARTS[hov.part].name}</div><div class="pline">${PARTS[hov.part].line}</div>` : "";
    const html = `<div class="shelf${port ? " port" : ""}">
      <div class="head">${port ? svg(STOP_ICONS.port) : ""}<div class="scrap">${nuts(s.ship.scrap)}</div></div>
      <div class="area">${items}${ptrs}</div><div class="info">${info}</div><div class="readyrow">${readyRow}</div></div>`;
    this.set("shop", this.shop, html);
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
        <circle r="${n.kind === "boss" ? 46 : 38}" class="plate"/><g transform="scale(${n.kind === "boss" ? 0.8 : 0.62})">${STOP_ICONS[n.kind]}</g></g>`;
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
    const path = s.map.visited.map((id) => `<i class="pnode">${svg(STOP_ICONS[s.map.nodes[id].kind])}</i>`).join(`<i class="dash"></i>`);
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
      ? `<div class="hero won">${svg(`<defs><radialGradient id="wonglow"><stop offset="0" stop-color="#ffd27a" stop-opacity=".55"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient></defs><circle r="50" fill="url(#wonglow)"/>` + STOP_ICONS.boss)}</div>`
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

function hullBar(hull: number, max: number) {
  const n = 10, k = Math.round((hull / max) * n);
  return Array.from({ length: n }, (_, i) => `<i class="${i < k ? "on" : ""}"></i>`).join("");
}
