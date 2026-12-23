// Two screens between runs (saved.ts has what's open):
// - THE HANGAR: which ship, and how hard a trip. The real ship stands in the middle; along the foot
//   every ship there is, dark until it's found, with a flag on each that has got home (and from how
//   hard a trip). Anyone's stick picks and anyone's button goes. Skipped until there's a choice.
// - FOUND: one thing the last run opened, big, with a few words.
import { SHIP_ORDER, TRIPS, tripTwists } from "../sim/ships.ts";
import type { GameState, HullStyle, Input } from "../sim/types.ts";
import { shipsOpen } from "../saved.ts";
import type { Opened, Saved } from "../saved.ts";
import { MISC, THING_ICONS } from "../ui/icons.ts";
import { FOUND_WORDS, SHIP_WORDS, TWIST_WORDS } from "../ui/words.ts";
import { TWIST_ICONS } from "./twist.ts";

// ------------------------------------------------------------------ the ships from above, as pictures

const INK = "#16120e";
const pod = (x: number, y: number, w: number, h: number, fill: string) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(w, h) / 3}" fill="${fill}"/>`;
/** Its wings (behind), its body, and its two colors. */
const SHAPES: Record<HullStyle, { wings: string; body: string; hull: string; trim: string }> = {
  barge: { hull: "#9a9a72", trim: "#e9b43a", wings: pod(-46, -8, 92, 46, "#4a4a3a"), body: "M-16 -50 Q0 -56 16 -50 L18 -28 L36 -22 V46 Q36 52 30 52 H-30 Q-36 52 -36 46 V-22 L-18 -28 Z" },
  dart: { hull: "#e6e2d8", trim: "#d24b3a", wings: `<path d="M-26 -6 L-54 40 V56 L-26 42 Z M26 -6 L54 40 V56 L26 42 Z" fill="#d24b3a"/>`, body: "M0 -66 C12 -50 16 -36 18 -26 L30 -16 V42 Q30 50 22 50 H-22 Q-30 50 -30 42 V-16 L-18 -26 C-16 -36 -12 -50 0 -66 Z" },
  hauler: { hull: "#cf8240", trim: "#f0e0b8", wings: pod(-54, -20, 108, 66, "#a85f30"), body: "M-18 -48 Q0 -60 18 -48 L20 -28 L38 -22 V48 Q38 54 32 54 H-32 Q-38 54 -38 48 V-22 L-20 -28 Z" },
  round: { hull: "#e2d2b0", trim: "#e08a4a", wings: pod(-50, 0, 22, 48, "#2f8a8a") + pod(28, 0, 22, 48, "#2f8a8a"), body: "M0 -56 C16 -54 18 -40 19 -30 C34 -24 38 -8 38 12 C38 38 26 52 0 52 C-26 52 -38 38 -38 12 C-38 -8 -34 -24 -19 -30 C-18 -40 -16 -54 0 -56 Z" },
  winged: { hull: "#4c5ca4", trim: "#ffd27a", wings: `<path d="M-24 -18 L-58 30 L-58 52 L-24 34 Z M24 -18 L58 30 L58 52 L24 34 Z" fill="#e0b04a"/>`, body: "M0 -62 C14 -52 17 -38 18 -28 L32 -20 V42 Q32 50 24 50 H-24 Q-32 50 -32 42 V-20 L-18 -28 C-17 -38 -14 -52 0 -62 Z" },
};
export function shipPic(k: HullStyle, found = true) {
  const p = SHAPES[k];
  if (!found) return `<g fill="#0d0b13" stroke="rgba(232,220,192,.3)" stroke-width="4" class="dim">${p.wings.replace(/fill="[^"]*"/g, "")}<path d="${p.body}"/></g>`;
  return `<g stroke="${INK}" stroke-width="4" stroke-linejoin="round">${pod(-22, 44, 16, 18, "#ffb060") + pod(6, 44, 16, 18, "#ffb060")}${p.wings}<path d="${p.body}" fill="${p.hull}"/>
    <path d="M-10 -30 Q0 -44 10 -30 L8 -20 H-8 Z" fill="#86d4e8"/><rect x="-22" y="-6" width="44" height="42" rx="7" fill="#8d857b"/><circle cy="15" r="9" fill="#ffb84a"/></g><path d="M-26 45 H26" stroke="${p.trim}" stroke-width="5" stroke-linecap="round"/>`;
}
const GUN_PICS = {
  scatter: THING_ICONS.gun + `<g fill="#ffd27a" stroke="${INK}" stroke-width="3"><circle cx="30" cy="-52" r="6"/><circle cx="50" cy="-46" r="6"/><circle cx="56" cy="-26" r="6"/></g>`,
  boom: THING_ICONS.gun + `<g transform="translate(46 -44) scale(.5)">${MISC.flame}</g>`,
};
const LOCK = `<g stroke="${INK}" stroke-width="4"><path d="M-10 -2 V-10 A10 10 0 0 1 10 -10 V-2" fill="none" stroke="#e8dcc0" stroke-width="6"/><rect x="-17" y="-3" width="34" height="27" rx="6" fill="#e8dcc0"/></g>`;
/** What an opened thing looks like, and what's still to be found. */
export const foundPic = (o: Opened) => (o.kind === "ship" ? shipPic(o.ship) : o.kind === "gun" ? GUN_PICS[o.gun] : o.kind === "parts" ? MISC.star : flag(o.trip, 2.4));
export const LOCK_PIC = LOCK;
/** Home from trip n: a little flag with its number. */
const flag = (n: number, k = 1) => `<g transform="scale(${k})"><path d="M-12 22 V-20" stroke="#f6ecd2" stroke-width="5" stroke-linecap="round"/><path d="M-11 -20 H20 L13 -7 L20 6 H-11 Z" fill="#ffcf5a" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><text x="2" y="-1" text-anchor="middle" font-size="19" font-weight="700" fill="${INK}" stroke="none" font-family="Fredoka">${n}</text></g>`;
const svg = (b: string, box = "-64 -70 128 140") => `<svg viewBox="${box}">${b}</svg>`;

const CSS = `
.hangar { position: absolute; inset: 0; opacity: 0; pointer-events: none; transition: opacity .4s; color: #f6ecd2; font: 600 34px/1.15 Fredoka, sans-serif; text-align: center;
  background: linear-gradient(rgba(12,9,22,.8) 0, rgba(12,9,22,0) 22%, rgba(12,9,22,0) 58%, rgba(12,9,22,.92) 78%, #0c0916 100%); }
.hangar.on { opacity: 1; } .hangar.dark { background: rgba(12,9,22,.9); }
body.manual .hangar { transition: none; }
.hangar h1 { margin: 0; padding-top: 40px; font: 400 84px/1 "IM Fell English SC", serif; text-shadow: 0 6px 0 rgba(0,0,0,.5); }
.hangar .row { position: absolute; left: 0; right: 0; bottom: 104px; display: flex; justify-content: center; gap: 24px; }
.hangar .s { position: relative; width: 190px; height: 206px; border-radius: 24px; border: 4px solid rgba(232,220,192,.3); background: rgba(21,18,26,.85); box-sizing: border-box; transition: transform .15s; }
.hangar .s svg { width: 100%; height: 100%; overflow: visible; }
.hangar .s > svg.ship { padding: 14px; box-sizing: border-box; }
.hangar .s.me { border-color: #ffe2a0; transform: translateY(-14px) scale(1.08); box-shadow: 0 0 50px rgba(255,210,122,.4); }
.hangar .s .fl { position: absolute; right: -8px; top: -22px; width: 64px; height: 64px; } .hangar .s .lk { position: absolute; left: 50%; top: 50%; width: 76px; height: 76px; margin: -34px 0 0 -38px; }
.hangar .info { position: absolute; top: 216px; width: 440px; text-align: left; }
.hangar .info h2 { margin: 0 0 18px; font: 400 76px/1 "IM Fell English SC", serif; color: #ffe2a0; }
.hangar .info p { margin: 0 0 16px; display: flex; align-items: center; gap: 16px; font-size: 32px; }
.hangar .info p i { flex: none; width: 46px; height: 46px; border-radius: 50%; display: grid; place-items: center; font: 700 40px/1 Fredoka, sans-serif; color: #16120e; background: #63d97a; } .hangar .info p i.no { background: #ff7a5a; }
.hangar .info p svg { flex: none; width: 58px; height: 58px; overflow: visible; }
.hangar .ship-side { right: 60px; } .hangar .trip-side { left: 70px; } .hangar .trip-side p { margin-bottom: 12px; white-space: nowrap; }
.hangar .pips { display: flex; justify-content: flex-start; gap: 12px; margin-bottom: 24px; }
.hangar .pips b { width: 58px; height: 58px; border-radius: 50%; display: grid; place-items: center; font-size: 32px; border: 4px solid rgba(232,220,192,.5); box-sizing: border-box; }
.hangar .pips b.me { background: #ffcf5a; border-color: #16120e; color: #16120e; transform: scale(1.16); } .hangar .pips b.shut { opacity: .28; }
.hangar .keys { position: absolute; left: 0; right: 0; bottom: 26px; display: flex; justify-content: center; gap: 60px; font-size: 28px; }
.hangar .keys b { display: inline-grid; place-items: center; min-width: 46px; height: 46px; padding: 0 8px; margin-right: 12px; border-radius: 12px; background: #f6ecd2; color: #16120e; font-size: 25px; vertical-align: middle; box-sizing: border-box; }
.hangar .keys b.o { border-radius: 50%; background: #ff6fae; }
.hangar .new { padding-top: 60px; font-size: 40px; color: #8ff0a4; } .hangar .new + h1 { padding-top: 8px; font-size: 130px; color: #ffe2a0; }
.hangar .hero { display: block; width: 440px; height: 440px; margin: 60px auto 30px; overflow: visible; animation: heroin .5s cubic-bezier(.2,1.6,.5,1) both; }
@keyframes heroin { from { transform: scale(.4); } }
.hangar .say { font-size: 44px; } .hangar .low { position: absolute; left: 0; right: 0; bottom: 130px; } .hangar .low p { display: inline-flex; align-items: center; gap: 16px; margin: 0 34px; font-size: 42px; }
.hangar .low p i { width: 54px; height: 54px; border-radius: 50%; display: grid; place-items: center; font: 700 46px/1 Fredoka, sans-serif; color: #16120e; background: #63d97a; } .hangar .low p i.no { background: #ff7a5a; }`;

export interface HangarCtx {
  /** Whose sticks and buttons count. */
  people: ReadonlySet<number>;
  saved: () => Saved;
  /** Another ship or trip is picked. */
  pick: (ship: HullStyle, trip: number) => void;
  click: (kind: "move" | "ready") => void;
}

const goodBad = (k: HullStyle) => `<p><i>+</i>${SHIP_WORDS[k].good}</p>${SHIP_WORDS[k].bad ? `<p><i class="no">−</i>${SHIP_WORDS[k].bad}</p>` : ""}`;

export class Hangar {
  private el: HTMLDivElement;
  private last = "";
  private mode: "pick" | "found" | null = null;
  private news: Opened | null = null;
  private armed = false;
  private dir = "";
  private rep = 0;
  private t = 0;
  constructor(stage: HTMLElement, private o: HangarCtx) {
    const st = document.createElement("style");
    st.textContent = CSS;
    document.head.appendChild(st);
    this.el = document.createElement("div");
    this.el.className = "hangar";
    stage.appendChild(this.el);
  }

  /** Is there anything to choose yet? */
  static needed(v: Saved) { return v.trip > 1 || shipsOpen(v).length > 1; }

  open(news: Opened | null = null) {
    this.mode = news ? "found" : "pick"; this.news = news; this.armed = false; this.dir = ""; this.rep = 0; this.t = 0; this.last = "";
    this.el.classList.add("on");
    this.el.classList.toggle("dark", !!news && news.kind !== "ship");
  }
  close() { this.mode = null; this.el.classList.remove("on"); }
  /** The ship itself is on show (the camera makes room for the words). */
  get showing() { return this.mode === "found" && this.news?.kind !== "ship" ? null : this.mode; }

  /** One tick. True once someone's pressed on. */
  tick(s: GameState, inputs: readonly Input[], dt: number): boolean {
    this.t += dt;
    const mine = inputs.filter((_, i) => this.o.people.has(i)), btn = mine.some((i) => i.btn || i.ready);
    // (The press that got us here has to come up first.)
    if (!btn) this.armed = true;
    else if (this.armed && this.t > 0.5) { this.o.click("ready"); return true; }
    if (this.mode !== "pick") return false;
    const lead = mine.find((i) => Math.max(Math.abs(i.sx), Math.abs(i.sy)) > 0.55);
    const dir = !lead ? "" : Math.abs(lead.sx) >= Math.abs(lead.sy) ? (lead.sx > 0 ? "r" : "l") : lead.sy > 0 ? "d" : "u";
    this.rep -= dt;
    if (dir !== this.dir) { this.dir = dir; this.rep = 0; }
    if (!dir || this.rep > 0) return false;
    this.rep = 0.32;
    const v = this.o.saved(), ships = shipsOpen(v);
    let ship = s.opts.ship ?? "barge", trip = s.opts.trip;
    if (dir === "l" || dir === "r") ship = ships[(ships.indexOf(ship) + (dir === "r" ? 1 : ships.length - 1)) % ships.length];
    else trip = Math.max(1, Math.min(v.trip, trip + (dir === "u" ? 1 : -1)));
    if (ship !== s.opts.ship || trip !== s.opts.trip) { this.o.pick(ship, trip); this.o.click("move"); }
    return false;
  }

  draw(s: GameState) {
    if (!this.mode) return;
    const html = this.news ? this.foundHtml(this.news) : this.pickHtml(s);
    if (html !== this.last) { this.last = html; this.el.innerHTML = html; }
  }

  private pickHtml(s: GameState) {
    const v = this.o.saved(), open = shipsOpen(v), ship = s.opts.ship ?? "barge", trip = s.opts.trip;
    const cards = SHIP_ORDER.map((k) => {
      const got = open.includes(k), home = v.home[k];
      return `<div class="s${k === ship ? " me" : ""}"><svg class="ship" viewBox="-64 -70 128 140">${shipPic(k, got)}</svg>${got ? "" : `<div class="lk">${svg(LOCK, "-30 -30 60 60")}</div>`}${home ? `<div class="fl">${svg(flag(home), "-26 -30 52 56")}</div>` : ""}</div>`;
    }).join("");
    const twists = tripTwists(s.seed, trip).map((k) => `<p>${svg(TWIST_ICONS[k], "-54 -54 108 108")}${TWIST_WORDS[k]}</p>`).join("");
    const pips = Array.from({ length: TRIPS }, (_, i) => `<b class="${i + 1 === trip ? "me" : i + 1 > v.trip ? "shut" : ""}">${i + 1}</b>`).join("");
    return `<h1>Which ship?</h1>
      ${v.trip > 1 ? `<div class="info trip-side"><h2>Trip ${trip}</h2><div class="pips">${pips}</div>${twists}</div>` : ""}
      <div class="info ship-side"><h2>${SHIP_WORDS[ship].name}</h2>${goodBad(ship)}</div>
      <div class="row">${cards}</div>
      <div class="keys"><span><b>◄ ►</b>Ship</span>${v.trip > 1 ? `<span><b>▲ ▼</b>Trip</span>` : ""}<span><b class="o"></b>Go</span></div>`;
  }

  private foundHtml(o: Opened) {
    const key = `<div class="keys"><span><b class="o"></b>Carry on</span></div>`;
    if (o.kind === "ship") return `<div class="new">We found a new ship</div><h1>${SHIP_WORDS[o.ship].name}</h1><div class="low">${goodBad(o.ship)}</div>${key}`;
    const w = o.kind === "gun" ? FOUND_WORDS[o.gun] : FOUND_WORDS[o.kind];
    return `<div class="new">${w.new}</div><h1>${o.kind === "trip" ? `Trip ${o.trip}` : w.name}</h1><svg class="hero" viewBox="-64 -64 128 128">${foundPic(o)}</svg><div class="say">${w.what}</div>${key}`;
  }
}
