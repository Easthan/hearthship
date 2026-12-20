// The character select (replaces the old lobby): everyone joins, picks who they are, says ready.
// Stick left/right: who you are. Up/down: your color. The button (or Ready): you're ready; again:
// you're not. Shout: add a robot to fill a seat. When every person is ready, a short countdown.
// No two people are ever the same character or color; robots give way to people.
// Looks only: nothing here touches the rules beyond each crew member's cast, color and name.
import type { BotLevel, Crew, GameState, Input } from "../sim/types.ts";
import { MISC, portraitSvg } from "../ui/icons.ts";
import { qrSvg } from "../ui/qr.ts";
import { CAST, castOf } from "./cast.ts";
import { clamp, hexStr } from "./common";

/** Suit colors, most distinct first, kept clear of the power colors and the Devourer's purple. */
export const SUITS = [0xd8343c, 0x2f55e0, 0xc08a10, 0x2f7d34, 0xb0308a, 0x3a3c46, 0x7a4a28, 0x8c1d4a, 0xcfc3a6, 0x5f83a8, 0x7c7a24, 0x1f6a72];

const CSS = `
.pick { position: absolute; inset: 0; opacity: 0; pointer-events: none; transition: opacity .4s; color: #f6ecd2; font: 600 26px Fredoka, sans-serif;
  background: linear-gradient(90deg, rgba(12,9,22,.95), rgba(12,9,22,.86) 45%, rgba(12,9,22,.9)); }
body.manual .pick { transition: none; }
.pick.on { opacity: 1; pointer-events: auto; }
.pick h1 { position: absolute; left: 70px; top: 52px; margin: 0; font: 400 82px "IM Fell English SC", serif; text-shadow: 0 6px 0 rgba(0,0,0,.5); }
.pick h2 { position: absolute; left: 560px; right: 60px; top: 62px; margin: 0; font: 400 62px "IM Fell English SC", serif; }
.pick .join { position: absolute; left: 70px; top: 190px; width: 400px; box-sizing: border-box; padding: 24px; border-radius: 22px; text-align: center; opacity: 1;
  display: block; background: rgba(21,18,26,.92); border: 3px solid #e8dcc0; }
.pick .join .t { font-size: 30px; margin-bottom: 16px; }
.pick .join .qr { width: 300px; height: 300px; margin: 0 auto 14px; border-radius: 10px; overflow: hidden; }
.pick .join .qr svg { width: 100%; height: 100%; display: block; }
.pick .join .addr { font-size: 30px; color: #ffe2a0; line-height: 1.2; word-break: break-all; }
.pick .join .or { margin-top: 12px; font-size: 24px; opacity: .8; }
.pick .robots { position: absolute; left: 70px; top: 770px; width: 400px; box-sizing: border-box; padding: 16px 20px; border-radius: 18px; background: rgba(21,18,26,.85); border: 2.5px solid rgba(232,220,192,.35); }
.pick .robots .t { font-size: 25px; margin-bottom: 10px; }
.pick .robots .lv { display: flex; gap: 10px; }
.pick .lvl { flex: 1; width: auto; height: 56px; border-radius: 12px; display: grid; place-items: center; font-size: 24px; cursor: pointer; background: rgba(0,0,0,.35); border: 3px solid rgba(232,220,192,.3); box-sizing: border-box; }
.pick .lvl.on { border-color: #86f4ff; background: rgba(134,244,255,.16); }
.pick .grid { position: absolute; left: 560px; top: 158px; width: 1290px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 22px; }
.pc { position: relative; height: 368px; border-radius: 24px; box-sizing: border-box; border: 4px solid var(--pc); text-align: center; overflow: hidden;
  background: radial-gradient(ellipse at 50% 42%, color-mix(in srgb, var(--pc) 42%, #15121a), #15121a 78%); transition: transform .15s; }
.pc .face { position: absolute; left: 50%; top: 30px; width: 178px; height: 208px; margin-left: -89px; transform-origin: 50% 90%; filter: none; }
.pc .face svg { width: 100%; height: 100%; overflow: visible; }
.pc .nm { position: absolute; left: 0; right: 0; top: 244px; font: 400 46px "IM Fell English SC", serif; line-height: 1; }
.pc .ln { position: absolute; left: 0; right: 0; top: 294px; font-size: 21px; opacity: .78; }
.pc .dots { position: absolute; left: 0; right: 0; bottom: 16px; display: flex; justify-content: center; gap: 5px; }
.pc .dots i { width: 15px; height: 15px; border-radius: 50%; border: 2px solid rgba(0,0,0,.6); opacity: .5; box-sizing: border-box; }
.pc .dots i.me { opacity: 1; transform: scale(1.5); border-color: #f6ecd2; }
.pc .arr { position: absolute; top: 110px; width: 40px; height: 52px; opacity: .8; }
.pc .arr.l { left: 10px; } .pc .arr.r { right: 10px; transform: scaleX(-1); }
.pc .arr path { fill: none; stroke: #f6ecd2; stroke-width: 7; stroke-linecap: round; stroke-linejoin: round; }
.pc .arr.go path { stroke: #fff; stroke-width: 10; }
.pc.rdy { border-color: #8ff0a4; box-shadow: 0 0 34px rgba(99,217,122,.45); }
.pc .stamp { position: absolute; left: 0; right: 0; bottom: 0; height: 52px; line-height: 50px; font-size: 30px; background: #63d97a; color: #16120e; }
.pc.robot { border-style: dashed; border-color: rgba(232,220,192,.5); cursor: pointer; }
.pc .tag { position: absolute; left: 0; right: 0; bottom: 18px; font-size: 22px; opacity: .85; }
.pc.empty { --pc: rgba(232,220,192,.25); border: 4px dashed rgba(232,220,192,.28); background: rgba(21,18,26,.55); cursor: pointer; display: grid; place-items: center; }
.pc.empty .in { width: 220px; font-size: 25px; line-height: 1.3; opacity: .75; }
.pick .foot { position: absolute; left: 560px; right: 70px; bottom: 34px; height: 92px; display: flex; align-items: center; gap: 44px; font-size: 28px; }
.pick .foot b { display: inline-grid; place-items: center; min-width: 46px; height: 46px; padding: 0 8px; margin-right: 12px; border-radius: 12px; background: #f6ecd2; color: #16120e; font-size: 25px; vertical-align: middle; box-sizing: border-box; }
.pick .foot b.o { border-radius: 50%; background: #ff6fae; }
.pick .foot .go { margin-left: auto; font: 400 52px "IM Fell English SC", serif; color: #ffe2a0; white-space: nowrap; }`;

interface Picker { ready: boolean; armed: boolean; btn: boolean; rep: number; dir: string; pop: number; lean: number }

export interface SelectCtx {
  robot: (c: Crew) => boolean;
  joinUrl: () => string;
  online: () => boolean;
  botLevel: () => BotLevel;
  /** A slot was clicked, or someone asked for a robot. */
  addRobot: () => void;
  cycleRobot: (slot: number) => void;
  removeRobot: () => void;
  setLevel: (l: BotLevel) => void;
  /** A change worth a sound and a buzz: someone changed, or said they're ready. */
  click: (crew: number, kind: "move" | "ready") => void;
}

const LEVELS: [BotLevel, string][] = [["easy", "Easy"], ["normal", "Good"], ["hard", "Great"]];
const ARROW = `<path d="M24 8 L10 26 L24 44"/>`;

export class Select {
  private el: HTMLDivElement;
  private who = new Map<number, Picker>();
  private last = "";
  private count = 0;
  constructor(stage: HTMLElement, private o: SelectCtx) {
    const st = document.createElement("style");
    st.textContent = CSS;
    document.head.appendChild(st);
    this.el = document.createElement("div");
    this.el.className = "pick";
    stage.appendChild(this.el);
    this.el.addEventListener("click", (e) => {
      const t = e.target as HTMLElement;
      const lv = t.closest<HTMLElement>("[data-level]");
      if (lv) { o.setLevel(lv.dataset.level as BotLevel); return; }
      const slot = t.closest<HTMLElement>("[data-slot]");
      if (slot?.dataset.act === "add") o.addRobot();
      else if (slot?.dataset.act === "cycle") o.cycleRobot(+slot.dataset.slot!);
    });
    this.el.addEventListener("contextmenu", (e) => { e.preventDefault(); if ((e.target as HTMLElement).closest('[data-act="cycle"]')) o.removeRobot(); });
  }

  /** Back to choosing (a new game): nobody's ready; everyone keeps who they were. */
  open() { this.who.clear(); this.count = 0; this.last = ""; this.el.classList.add("on"); }
  close() { this.el.classList.remove("on"); }
  isReady(crew: number) { return this.who.get(crew)?.ready ?? false; }

  /** A newcomer gets a character and color nobody else has (their seat's, if it's free). */
  seat(s: GameState, id: number) {
    const c = s.crew[id], others = s.crew.filter((x) => x.id !== id);
    const castFree = (k: number) => others.every((x) => castOf(x) !== CAST[k]);
    let k = id % CAST.length;
    for (let i = 0; i < CAST.length && !castFree(k); i++) k = (k + 1) % CAST.length;
    c.cast = k; c.name = CAST[k].name;
    c.color = [SUITS[id % SUITS.length], ...SUITS].find((x) => others.every((y) => y.color !== x)) ?? c.color;
  }

  /** One tick. True when everyone's ready and the countdown has run out. */
  tick(s: GameState, inputs: readonly Input[], dt: number): boolean {
    const people = s.crew.filter((c) => !this.o.robot(c));
    for (const c of people) {
      const inp = inputs[c.id];
      let p = this.who.get(c.id);
      // (The press that joined doesn't also say "ready": it has to come up first.)
      if (!p) { p = { ready: false, armed: !inp?.btn, btn: !!inp?.btn, rep: 0, dir: "", pop: 1, lean: 0 }; this.who.set(c.id, p); }
      p.pop = Math.max(0, p.pop - dt * 4);
      if (!inp) continue;
      const pressed = inp.btn && !p.btn && p.armed;
      if (!inp.btn) p.armed = true;
      p.btn = inp.btn;
      if (pressed || inp.ready) { p.ready = !p.ready; p.pop = 1; this.o.click(c.id, "ready"); }
      if (inp.shout && s.crew.length < 8) this.o.addRobot();
      const big = Math.max(Math.abs(inp.sx), Math.abs(inp.sy)) > 0.55;
      const dir = !big ? "" : Math.abs(inp.sx) >= Math.abs(inp.sy) ? (inp.sx > 0 ? "r" : "l") : inp.sy > 0 ? "d" : "u";
      p.lean = dir === "l" ? -1 : dir === "r" ? 1 : 0;
      p.rep -= dt;
      if (dir !== p.dir) { p.dir = dir; p.rep = 0; }
      if (dir && !p.ready && p.rep <= 0) {
        p.rep = 0.32;
        if (dir === "l" || dir === "r") this.turnCast(s, c, dir === "r" ? 1 : -1); else this.turnColor(s, c, dir === "d" ? 1 : -1);
        p.pop = 1;
        this.o.click(c.id, "move");
      }
    }
    const all = people.length > 0 && people.every((c) => this.who.get(c.id)?.ready);
    this.count = all ? this.count + dt : 0;
    return this.count >= 2.2;
  }

  private turnCast(s: GameState, c: Crew, d: number) {
    const n = CAST.length, mine = CAST.indexOf(castOf(c));
    for (let i = 1; i < n; i++) {
      const k = (mine + d * i + n * i) % n;
      const other = s.crew.find((x) => x.id !== c.id && castOf(x) === CAST[k]);
      if (other && !this.o.robot(other)) continue;
      if (other) { other.cast = mine; other.name = CAST[mine].name; } // a robot swaps with you
      c.cast = k; c.name = CAST[k].name;
      return;
    }
  }
  private turnColor(s: GameState, c: Crew, d: number) {
    const n = SUITS.length, mine = Math.max(0, SUITS.indexOf(c.color));
    for (let i = 1; i < n; i++) {
      const k = (mine + d * i + n * i) % n;
      const other = s.crew.find((x) => x.id !== c.id && x.color === SUITS[k]);
      if (other && !this.o.robot(other)) continue;
      if (other) other.color = SUITS[mine];
      c.color = SUITS[k];
      return;
    }
  }

  draw(s: GameState, t: number) {
    const o = this.o;
    const cards: string[] = [];
    let offered = false;
    for (let i = 0; i < 8; i++) {
      const c = s.crew[i];
      if (!c) {
        cards.push(`<div class="pc empty" data-slot="${i}" data-act="add"><div class="in">${offered ? "" : "Join with a phone or controller<br><br>or click to add a robot"}</div></div>`);
        offered = true;
        continue;
      }
      const k = castOf(c), robot = o.robot(c), p = this.who.get(i);
      const face = `<div class="face" data-face="${i}">${portraitSvg(hexStr(c.color), k.acc, robot, k.head)}</div>`;
      if (robot) {
        const lv = LEVELS.find(([l]) => l === (c.botLevel ?? "normal"))?.[1] ?? "Good";
        cards.push(`<div class="pc robot" style="--pc:${hexStr(c.color)}" data-slot="${i}" data-act="cycle">${face}<div class="nm">${k.name}</div><div class="tag">Robot: ${lv}</div></div>`);
        continue;
      }
      const dots = SUITS.map((x) => `<i class="${x === c.color ? "me" : ""}" style="background:${hexStr(x)}"></i>`).join("");
      cards.push(`<div class="pc${p?.ready ? " rdy" : ""}" style="--pc:${hexStr(c.color)}">${face}
        ${p?.ready ? "" : `<svg class="arr l${p && p.lean < 0 ? " go" : ""}" viewBox="0 0 34 52">${ARROW}</svg><svg class="arr r${p && p.lean > 0 ? " go" : ""}" viewBox="0 0 34 52">${ARROW}</svg>`}
        <div class="nm">${k.name}</div>${p?.ready ? `<div class="stamp">Ready</div>` : `<div class="ln">${k.line}</div><div class="dots">${dots}</div>`}</div>`);
    }
    const people = s.crew.filter((c) => !o.robot(c));
    const waiting = people.filter((c) => !this.isReady(c.id)).length;
    const go = !people.length ? "" : waiting === 0 ? "Here we go…" : waiting === people.length ? "" : `Waiting for ${waiting}`;
    const u = o.joinUrl().replace(/^https?:\/\//, "");
    const html = `<h1>Hearthship</h1><h2>Who's coming aboard?</h2>
      <div class="join"><div class="t">Scan to play</div>${o.online() ? `<div class="qr">${qrSvg(o.joinUrl())}</div>` : ""}<div class="addr">${o.online() ? u : "Start it with npm run dev"}</div><div class="or">or press any button on a controller</div></div>
      <div class="robots"><div class="t">New robots play</div><div class="lv">${LEVELS.map(([l, n]) => `<div class="lvl${o.botLevel() === l ? " on" : ""}" data-level="${l}">${n}</div>`).join("")}</div></div>
      <div class="grid">${cards.join("")}</div>
      <div class="foot"><span><b>◄ ►</b>Who</span><span><b>▲ ▼</b>Color</span><span><b class="o"></b>Ready</span><span><b><svg viewBox="-50 -50 100 100" width="34" height="34">${MISC.bot}</svg></b>Shout adds a robot</span><span class="go">${go}</span></div>`;
    if (html !== this.last) { this.last = html; this.el.innerHTML = html; }
    // Little moves, every frame: a bounce on a change, a hop when ready.
    for (const f of this.el.querySelectorAll<HTMLElement>("[data-face]")) {
      const i = +f.dataset.face!, p = this.who.get(i);
      const pop = p?.pop ?? 0, hop = p?.ready ? Math.abs(Math.sin(t * 5 + i)) * 12 : 0;
      const sq = 1 + Math.sin(pop * Math.PI) * 0.12;
      f.style.transform = `translateY(${-hop}px) rotate(${clamp(p?.lean ?? 0, -1, 1) * 5}deg) scale(${sq}, ${2 - sq})`;
    }
  }
}
