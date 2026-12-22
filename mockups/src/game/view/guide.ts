// The game explaining itself (docs/redesign.md, "Making sense of it"). DOM over the 3D picture:
// - the goal card (top right, always there in a stretch): feed the Hearth, reach the gate, pull
//   the lever, with the step you're on lit; under it the stretch's job and what it earns;
// - "why the Hearth got fed": a few words rising where good work was just done;
// - what the thing beside you is and what the button does there (each person's first few times);
// - in a build break: a card for the box or thing you're standing by or holding;
// - tips: one short line at the bottom, the first time something comes up;
// - the recap at the start of a break: how the last stretch went and why.
// Reads the state and its events, never changes them. Every word comes from ui/words.ts or here.
import type { Box, ButtonAction, Crew, GameEvent, GameState, MothAttack, PowerKind, Thing, ThingKind } from "../sim/types.ts";
import { MISC, PLACE_ICONS } from "../ui/icons.ts";
import { FED_WORDS, MISSION_HOW, REWARD_WORDS, THING_WORDS, actionWords, boxWords, missionWords } from "../ui/words.ts";
import { clamp, hexStr } from "./common";
import { SHIP_BOX } from "./ship";

export interface GuideCtx {
  /** Crew a person is playing (labels are for them). */
  person: (c: Crew) => boolean;
  /** A SHIP FRAME point, h meters up -> stage px. */
  shipPx: (x: number, y: number, h?: number) => { x: number; y: number };
}

const CSS = `
.guide { position: absolute; inset: 0; pointer-events: none; color: #f6ecd2; font: 600 26px Fredoka, sans-serif; }
.guide svg { width: 100%; height: 100%; display: block; overflow: visible; }
.goal { position: absolute; right: 24px; top: 24px; width: 420px; box-sizing: border-box; padding: 16px 22px 18px; border-radius: 20px; background: rgba(21,18,26,.88); border: 3px solid rgba(232,220,192,.75);
  opacity: 0; transition: opacity .4s; }
.goal.on { opacity: 1; }
.goal .st { display: flex; align-items: center; gap: 16px; height: 50px; font-size: 29px; opacity: .5; }
.goal .st b { flex: none; width: 38px; height: 38px; border-radius: 50%; display: grid; place-items: center; background: rgba(232,220,192,.2); font-size: 23px; }
.goal .st.now { opacity: 1; color: #ffe2a0; }
.goal .st.now b { background: #ffd27a; color: #16120e; }
.goal .st.done { opacity: .75; }
.goal .st.done b { background: #63d97a; color: #16120e; }
.goal .more { margin: 2px 0 0 54px; font-size: 22px; line-height: 1.25; opacity: .85; }
.goal .job { margin-top: 12px; padding-top: 12px; border-top: 2.5px solid rgba(232,220,192,.28); }
.goal .job .do { display: flex; justify-content: space-between; gap: 12px; font-size: 27px; }
.goal .job .get { margin-top: 2px; font-size: 22px; color: #ffd27a; }
.goal .job.done { color: #8ff0a4; } .goal .job.failed { opacity: .5; }
.fed { position: absolute; transform: translate(-50%, -50%); white-space: nowrap; font-size: 30px; text-shadow: 0 3px 0 #16120e, 0 0 8px #16120e, 0 0 8px #16120e; }
.near { position: absolute; transform: translate(-50%, 0); white-space: nowrap; text-align: center; padding: 6px 16px 8px; border-radius: 14px; background: rgba(21,18,26,.9); border: 3px solid var(--pc); line-height: 1.15; }
.near small { display: block; font-size: 21px; opacity: .8; }
.near em { display: block; width: 270px; margin-top: 3px; font-style: normal; font-size: 20px; line-height: 1.2; white-space: normal; opacity: .85; }
.card2 { position: absolute; transform: translate(-50%, -50%); width: 330px; box-sizing: border-box; text-align: center; padding: 12px 18px 14px; border-radius: 18px; background: rgba(21,18,26,.95); border: 3px solid var(--pc); }
.card2 .n { font: 400 36px "IM Fell English SC", serif; line-height: 1; }
.card2 .w { margin-top: 6px; font-size: 23px; line-height: 1.2; }
.card2 .c { margin-top: 6px; font-size: 23px; color: #ffd27a; }
.tip { position: absolute; left: 50%; bottom: 112px; max-width: 1100px; transform: translateX(-50%); display: flex; align-items: center; gap: 20px; padding: 14px 30px 16px 22px; border-radius: 20px;
  background: rgba(246,236,210,.97); color: #16120e; font-size: 33px; line-height: 1.2; box-shadow: 0 6px 0 rgba(0,0,0,.35); opacity: 0; transition: opacity .3s; }
.tip.up { bottom: auto; top: 26px; left: 810px; max-width: 1180px; width: max-content; }
.tip.on { opacity: 1; }
.tip i { flex: none; width: 60px; height: 60px; }
.recap { position: absolute; left: 40px; top: 300px; width: 440px; box-sizing: border-box; padding: 24px 28px 26px; border-radius: 22px; background: rgba(21,18,26,.94); border: 3px solid #e8dcc0; opacity: 0; transition: opacity .4s; }
.recap.on { opacity: 1; }
.recap h3 { margin: 0 0 4px; font: 400 50px "IM Fell English SC", serif; line-height: 1; color: #ffe2a0; }
.recap p { margin: 0 0 14px; font-size: 25px; line-height: 1.25; }
.recap .r { display: flex; justify-content: space-between; font-size: 26px; padding: 5px 0; border-top: 2px solid rgba(232,220,192,.2); }
.choose { position: absolute; right: 40px; top: 300px; width: 440px; box-sizing: border-box; padding: 24px 28px 24px; border-radius: 22px; background: rgba(21,18,26,.94); border: 3px solid #e8dcc0; opacity: 0; transition: opacity .4s; }
.choose.on { opacity: 1; }
.choose h3 { margin: 0 0 12px; font: 400 50px "IM Fell English SC", serif; line-height: 1; color: #ffe2a0; }
.choose .o { padding: 12px 0; border-top: 2px solid rgba(232,220,192,.2); }
.choose .o b { display: block; font-size: 32px; font-weight: 600; color: #8ff0a4; }
.choose .o span { font-size: 25px; line-height: 1.25; }
.choose .o i { float: right; font-style: normal; font-size: 24px; color: #ffe2a0; padding-top: 6px; }
body.manual .choose { transition: none; }
body.manual .goal, body.manual .tip, body.manual .recap { transition: none; }`;

const FED_COLOR: Record<PowerKind, string> = { hit: "#ffc94d", dodge: "#7cc8ff", repair: "#ff9a52", delivery: "#63d97a", tune: "#3fe0c6", catch: "#f4f4f4", clutch: "#ff8fb2" };
const MOTH_TIPS: Partial<Record<MothAttack, string>> = {
  gust: "She's drawing back her wings. Steer away from the mark!",
  lunge: "She's about to charge. Steer out of her way!",
  grab: "She's grabbing us! Burn at the helm and cut at a hatch.",
  larvae: "Her young are coming. Shoot them before they land.",
  dust: "Her dust puts the lights out. Work near a lamp.",
};
/** Which kinds of thing a button action is about (the rest are about damage or what's in hand). */
const ABOUT: Partial<Record<ButtonAction, ThingKind[] | "any">> = {
  "take-helm": ["helm"], "take-gun": ["gun"], load: ["gun"], crank: ["crank"], surge: ["core"], feed: ["core"], lever: ["lever"], hatch: ["hatch"],
  grab: ["ammo", "snacks", "patches"], return: ["ammo", "snacks", "patches"], "pick-up-thing": "any",
};
/** How many times a person sees the label for one action before it stops showing. */
const LABEL_TIMES = 3;

interface Fed { el: HTMLDivElement; x: number; y: number; t: number; kind: PowerKind }

export class Guide {
  el: HTMLDivElement;
  /** Tips on/off (?tips=0). */
  tips = true;
  private goal: HTMLDivElement; private feds: HTMLDivElement; private nears: HTMLDivElement; private tip: HTMLDivElement; private recap: HTMLDivElement; private choose: HTMLElement;
  private last = new Map<HTMLElement, string>();
  private fed: Fed[] = [];
  /** How often the constant ones have been said, and when last (seconds of this screen's clock). */
  private often = { catch: { n: 0, last: -99 }, hit: { n: 0, last: -99 } };
  private clock = 0;
  /** Tips already given (kept for as long as the page is open) and the ones waiting. */
  private told = new Set<string>();
  private queue: { text: string; icon: string; key: string }[] = [];
  private showing = 0;
  private gap = 0;
  /** Labels seen: "crew:action" -> times, and what each crew member's label is now. */
  private seen = new Map<string, number>();
  private at = new Map<number, { key: string; t: number; show: boolean; what: boolean }>();
  private recapT = 0;
  private phase = "";

  constructor(stage: HTMLElement) {
    const st = document.createElement("style");
    st.textContent = CSS;
    document.head.appendChild(st);
    const el = this.el = document.createElement("div");
    el.className = "guide";
    el.innerHTML = `<div class="feds"></div><div class="nears"></div><div class="goal"></div><div class="recap"></div><div class="choose"></div><div class="tip"></div>`;
    stage.appendChild(el);
    const q = (c: string) => el.querySelector(c) as HTMLDivElement;
    this.goal = q(".goal"); this.feds = q(".feds"); this.nears = q(".nears"); this.tip = q(".tip"); this.recap = q(".recap"); this.choose = q(".choose");
  }

  /** A new run: the floating bits go; what people already know stays known. */
  reset() {
    for (const f of this.fed) f.el.remove();
    this.fed = []; this.queue = []; this.showing = 0; this.at.clear();
  }

  private set(el: HTMLElement, html: string) {
    if (this.last.get(el) === html) return;
    this.last.set(el, html);
    el.innerHTML = html;
  }

  private say(key: string, icon: string, text: string, urgent = false) {
    if (!this.tips || this.told.has(key)) return;
    this.told.add(key);
    const q = { key, icon, text };
    if (urgent) this.queue.unshift(q); else this.queue.push(q);
  }

  onEvents(s: GameState, events: readonly GameEvent[]) {
    for (const e of events) {
      if (e.type === "bead") {
        if (s.moth && e.kind === "dodge") continue; // (the Moth's own marks say "Dodged!")
        // One label per spot and kind at a time: steady work doesn't stutter.
        if (this.fed.some((f) => f.kind === e.kind && f.t < 1.1 && Math.hypot(f.x - e.x, f.y - e.y) < 90)) continue;
        // Catching and shooting never stop once a crew gets going: say so a few times, then only now
        // and then. The rarer things always get their word.
        if (e.kind === "catch" || e.kind === "hit") {
          const k = this.often[e.kind];
          if (k.n >= 4 && this.clock - k.last < 7) continue;
          k.n++; k.last = this.clock;
        }
        if (this.fed.length >= 6) this.fed.shift()!.el.remove();
        const el = document.createElement("div");
        el.className = "fed";
        el.style.color = FED_COLOR[e.kind];
        el.textContent = FED_WORDS[e.kind];
        this.feds.appendChild(el);
        this.fed.push({ el, x: e.x, y: e.y, t: 0, kind: e.kind });
        this.say("fed", MISC.flame, "Good work feeds the Hearth: shooting, fixing, dodging, catching.");
      } else if (e.type === "frontWarn") this.say("front", MISC.devourer, "The dark is right behind us. Hold the burn at the helm!", true);
      else if (e.type === "gaugeFull" && !s.moth) this.say("full", MISC.bolt, "The jump is charged. Fly to the gate!", true);
      else if (e.type === "hearthLow") this.say("low", MISC.flame, "The Hearth is low, so the ship is slow. Any good work feeds it.", true);
      else if (e.type === "tell" && MOTH_TIPS[e.attack]) this.say(`moth-${e.attack}`, MISC.hull, MOTH_TIPS[e.attack]!, true);
      else if (e.type === "board") this.say("board", MISC.passenger, "A passenger! Bring them a snack and they'll tip you.");
      else if (e.type === "reward" && e.box >= 0) this.say("reward", MISC.gift, "The box with the ribbon is yours, for doing the job.");
      else if (e.type === "cargoAboard") this.say("crate", MISC.flame, "Crates ride the rail to the Hearth and feed it.");
      else if (e.type === "missionFailed") this.say("missfail", MISC.heart, "That job's gone, but the next stretch has another.");
    }
  }

  update(s: GameState, dt: number, ctx: GuideCtx) {
    this.clock += dt;
    // A new phase: tips about the last one go (any nobody got to see can come back later).
    if (s.phase !== this.phase) {
      this.phase = s.phase;
      for (const q of this.queue) this.told.delete(q.key);
      this.queue = [];
      this.showing = 0; this.gap = 0.4;
      this.tip.classList.remove("on");
    }
    this.drawGoal(s);
    this.watch(s, dt);
    this.drawTip(dt);
    this.tip.classList.toggle("up", s.phase === "system"); // (the ship sits low on the screen there)
    this.drawNear(s, dt, ctx);
    this.drawRecap(s, dt);
    this.drawChoose(s);
    this.fed = this.fed.filter((f) => {
      f.t += dt;
      if (f.t > 1.7 || s.phase !== "system") { f.el.remove(); return false; }
      const p = ctx.shipPx(f.x, f.y, 1.6);
      f.el.style.left = `${p.x}px`;
      f.el.style.top = `${p.y - 20 - f.t * 42}px`;
      f.el.style.opacity = String(Math.min(1, f.t * 8, (1.7 - f.t) * 2.5));
      return true;
    });
  }

  // ------------------------------------------------------------------ the goal card

  private drawGoal(s: GameState) {
    const sys = s.phase === "system" ? s.system : null;
    this.goal.classList.toggle("on", !!sys);
    if (!sys) return;
    if (s.moth?.grab) {
      this.set(this.goal, `<div class="st now"><b>1</b>Hold the burn</div><div class="more">At the helm.</div><div class="st now"><b>2</b>Cut her off</div><div class="more">At a hatch, at the same time.</div>`);
      return;
    }
    if (s.moth) {
      this.set(this.goal, `<div class="st now"><b>1</b>Feed the Hearth</div><div class="more">Its beam burns the Moth.</div><div class="st now"><b>2</b>Dodge her blows</div><div class="more">Beat her and we're through.</div>`);
      return;
    }
    const full = s.jump.full, open = sys.leverOpen;
    const now = !full ? 0 : !open ? 1 : 2;
    const steps = ["Feed the Hearth", "Reach the gate", "Pull the lever"];
    const pct = Math.floor(clamp(s.jump.gauge / Math.max(1, s.jump.target)) * 20) * 5;
    const html = steps.map((t, i) => `<div class="st ${i < now ? "done" : i === now ? "now" : ""}"><b>${i < now ? "✓" : i + 1}</b>${t}${i === 0 && now === 0 ? `<span style="margin-left:auto">${pct}%</span>` : ""}</div>`).join("");
    const m = sys.mission;
    const job = !m ? "" : `<div class="job ${m.state}"><div class="do"><span>Job: ${missionWords(m)}</span><span>${m.state === "done" ? "✓" : m.state === "failed" ? "" : m.kind === "outrun" ? "" : `${m.have}/${m.need}`}</span></div>
      <div class="get">${m.state === "done" ? `Earned: ${REWARD_WORDS[m.reward].toLowerCase()}` : m.state === "failed" ? "Missed it" : `Earns: ${REWARD_WORDS[m.reward].toLowerCase()}`}</div></div>`;
    this.set(this.goal, html + job);
  }

  // ------------------------------------------------------------------ tips

  /** Things worth a word the first time they come up. */
  private watch(s: GameState, dt: number) {
    void dt;
    const b = s.phase === "build" ? s.build : null;
    if (b) {
      if (b.kind === "kit" && b.t > 1) this.say("kit", MISC.gift, "These boxes are yours. Pick one up and put it where you want it.");
      if (s.crew.some((c) => this.holds(s, c, "gun") || this.holds(s, c, "hatch"))) this.say("wall", MISC.hull, "Guns and hatches go on an outside wall.", true);
      if (b.t > 1.5 && s.boxes.some((x) => x.from === "pick")) this.say("pick", MISC.hull, "Loose rooms! Carry one to an outside wall. We can only keep one.", true);
      if (b.kind !== "kit" && b.t > 8) this.say("shop", MISC.nut, "Boxes cost scrap. Stand by one and hold the button to buy it.");
      if (b.minLeft <= 0 && b.t > 16) this.say("ready", MISC.check, "All set? Press Ready.");
      return;
    }
    const sys = s.phase === "system" ? s.system : null;
    if (!sys) return;
    const t = s.phaseTime;
    if (s.moth) { if (t > 1.5) this.say("moth", MISC.flame, "The Moth guards the way. Feed the Hearth and its beam burns her."); return; }
    if (t > 1.5) this.say("goal", MISC.flame, "Feed the Hearth to charge the jump. The dark is coming!");
    const m = sys.mission;
    if (m && m.state === "open" && t > 9) this.say(`job-${m.kind}`, MISC.star, `${missionWords(m)}. ${MISSION_HOW[m.kind]}`);
    if (sys.leverOpen) this.say("lever", MISC.bolt, "We're at the gate. Hold the jump lever!", true);
    for (const d of s.damage) {
      if (d.kind === "fire") this.say("fire", MISC.flame, "Fire! Stand by it and hold the button.", true);
      else if (d.kind === "breach") this.say("breach", MISC.hull, "A hole in the hull! Hold the button to close it.", true);
      else this.say("short", MISC.bolt, "Something's broken. Hold the button beside it to fix it.", true);
    }
    if (s.ship.needleHot > 1) this.say("crank", MISC.hourglass, "The engine's running hot. Hold the cooling crank.");
    if (t > 5 && s.things.some((x) => x.gun && x.gun.ammo <= 0)) this.say("ammo", MISC.kill, "That gun is empty. Carry shells to it from the crate.");
    if (s.enemies.some((e) => e.mode === "chase" && e.hp > 0)) this.say("raider", PLACE_ICONS.pirates ?? MISC.kill, "Raiders! Take a gun on the side they're on.");
    if (s.phase === "system" && s.ship.hull < s.ship.maxHull * 0.55) this.say("hull", MISC.hull, "The hull is wearing thin. At nothing the ship breaks up. Close holes fast, and stops mend it.", true);
    if (s.enemies.some((e) => e.mode === "latched" && e.hp > 0)) this.say("latched", MISC.kill, "Something's chewing the hull. Pull it off from inside.", true);
  }
  private holds(s: GameState, c: Crew, item: Box["item"]) {
    return c.carryBox !== null && s.boxes.find((b) => b.id === c.carryBox)?.item === item;
  }

  private drawTip(dt: number) {
    if (this.showing > 0) {
      this.showing -= dt;
      if (this.showing <= 0) { this.tip.classList.remove("on"); this.gap = 1.2; }
      return;
    }
    this.gap -= dt;
    if (this.gap > 0 || !this.queue.length) return;
    const q = this.queue.shift()!;
    // Long enough to read twice, short enough not to linger.
    this.showing = 3.2 + q.text.length * 0.045;
    this.set(this.tip, `<i><svg viewBox="-60 -60 120 120">${q.icon}</svg></i><span>${q.text}</span>`);
    this.tip.classList.add("on");
  }

  // ------------------------------------------------------------------ what's beside you

  private drawNear(s: GameState, dt: number, ctx: GuideCtx) {
    const build = s.phase === "build";
    let html = "";
    const free = [0, 0];
    const tags: { x: number; y: number; w: number; h: number; html: (y: number) => string }[] = [];
    if (build || s.phase === "system") for (const c of s.crew) {
      if (!ctx.person(c)) continue;
      const head = ctx.shipPx(c.x, c.y, 3.1), feet = ctx.shipPx(c.x, c.y, 0);
      const pc = hexStr(c.color);
      if (build) {
        const held = c.carryBox !== null ? s.boxes.find((b) => b.id === c.carryBox) : undefined;
        if (held) {
          html += `<div class="near" style="--pc:${pc};left:${feet.x}px;top:${feet.y + 22}px"><small>${boxWords(held).name}</small>${c.placeTile?.ok ? "Put it here" : "Doesn't fit here"}</div>`;
          continue;
        }
        const card = this.buildCard(s, c);
        if (!card) continue;
        // Beside the ship, level with them, so the deck stays in view; several stack down the side.
        // (The left side is the recap's while it's up.)
        const left = head.x < 960 && !this.recap.classList.contains("on");
        const B = SHIP_BOX, edge = ctx.shipPx(left ? B.x0 : B.x1, B.cy, 0).x;
        const x = left ? clamp(edge - 250, 190, 1730) : clamp(edge + 250, 190, 1730), side = left ? 0 : 1;
        const y = Math.max(clamp(head.y + 40, 340, 900), free[side]);
        free[side] = y + 170;
        html += `<div class="card2" style="--pc:${pc};left:${x}px;top:${y}px">${card}</div>`;
        continue;
      }
      // In a stretch: the name and the button, the first few times this person comes to each kind.
      const words = actionWords(c.action, { item: c.carrying, grab: !!s.moth?.grab });
      const thing = this.thingBy(s, c);
      const key = words ? `${c.id}:${c.action}:${thing?.kind ?? ""}${s.moth?.grab ? ":grab" : ""}` : "";
      let a = this.at.get(c.id);
      if (!a || a.key !== key) {
        if (a?.show && a.t > 0.8) this.seen.set(a.key, (this.seen.get(a.key) ?? 0) + 1); // (walking past doesn't count)
        // (One "what it's for" line at a time: a crew that all arrives together doesn't get a wall of words.)
        const busy = [...this.at.values()].some((o) => o !== a && o.show && o.what && o.t < 6);
        a = { key, t: 0, show: !!key && (this.seen.get(key) ?? 0) < LABEL_TIMES, what: !!thing && !this.seen.get(key) && !busy };
        this.at.set(c.id, a);
      }
      a.t += dt;
      if (!a.show || a.t < 0.15 || a.t > 6) continue;
      const name = thing ? THING_WORDS[thing.kind].name : "", what = thing && a.what ? THING_WORDS[thing.kind].what : "";
      const op = Math.min(1, (a.t - 0.15) * 6, (6 - a.t) * 2).toFixed(2);
      tags.push({
        x: feet.x, y: feet.y + 26, w: what ? 308 : 40 + Math.max(name.length * 11, (words ?? "").length * 14), h: (what ? 60 : 8) + (name ? 70 : 44),
        html: (y) => `<div class="near" style="--pc:${pc};left:${feet.x}px;top:${y}px;opacity:${op}">${name ? `<small>${name}</small>` : ""}${words}${what ? `<em>${what}</em>` : ""}</div>`,
      });
    }
    // Labels of people standing close together stack instead of covering each other.
    const put: typeof tags = [];
    for (const t of tags.sort((p, q) => p.y - q.y)) {
      for (const o of put) if (Math.abs(o.x - t.x) < (o.w + t.w) / 2 && t.y < o.y + o.h && t.y + t.h > o.y) t.y = o.y + o.h;
      put.push(t);
      html += t.html(t.y);
    }
    this.set(this.nears, html);
  }

  /** The thing the button is about (none for damage, boxes and what's in hand). */
  private thingBy(s: GameState, c: Crew): Thing | null {
    if (c.station) return s.things.find((t) => t.id === c.stationThing) ?? null;
    const kind = ABOUT[c.action];
    if (!kind) return null;
    let best: Thing | null = null, bd = 90;
    for (const t of s.things) {
      if (kind !== "any" && !kind.includes(t.kind)) continue;
      const d = Math.hypot(t.ax - c.x, t.ay - c.y);
      if (d < bd) { bd = d; best = t; }
    }
    return best;
  }

  private buildCard(s: GameState, c: Crew): string {
    let box: Box | null = null, bd = 54;
    for (const b of s.boxes) {
      if (b.carriedBy !== null) continue;
      const d = Math.hypot(b.x - c.x, b.y - c.y);
      if (d < bd) { bd = d; box = b; }
    }
    if (box) {
      const w = boxWords(box);
      const free = box.state === "owned" || (box.from !== "trader" && (s.build?.freeLeft ?? 0) > 0);
      const cost = box.from === "pick" ? "Pick one room: bolt it on and it's ours" : box.reward ? "Earned by your job" : free ? "Yours to take" : s.ship.scrap >= box.price ? `Hold to buy: ${box.price} scrap` : `Costs ${box.price} scrap, we have ${s.ship.scrap}`;
      return `<div class="n">${w.name}</div><div class="w">${w.what}</div><div class="c">${cost}</div>`;
    }
    if (c.action === "pick-up-thing") {
      const t = this.thingBy(s, c);
      if (t) return `<div class="n">${THING_WORDS[t.kind].name}</div><div class="w">${THING_WORDS[t.kind].what}</div><div class="c">Press to move it</div>`;
    }
    return "";
  }

  // ------------------------------------------------------------------ the recap

  /** The rooms on offer, side by side, until one is bolted on. */
  private drawChoose(s: GameState) {
    const picks = s.phase === "build" && (s.build?.t ?? 0) > 0.8 ? s.boxes.filter((b) => b.from === "pick").sort((a, b) => a.id - b.id) : [];
    this.choose.classList.toggle("on", picks.length > 0);
    if (!picks.length) return;
    this.set(this.choose, `<h3>Pick one room</h3>${picks.map((b) => {
      const w = boxWords(b), n = s.hull.modules.filter((m) => m.kind === b.module).length, who = b.carriedBy !== null ? s.crew[b.carriedBy]?.name : "";
      return `<div class="o"><i>${who ? `${who} has it` : n ? `We have ${n}` : ""}</i><b>${w.name}</b><span>${w.what}</span></div>`;
    }).join("")}`);
  }

  private drawRecap(s: GameState, dt: number) {
    const r = s.phase === "build" ? s.build?.recap : undefined;
    this.recapT = r ? this.recapT + dt : 0;
    const on = !!r && this.recapT > 0.6 && this.recapT < 12;
    this.recap.classList.toggle("on", on);
    if (!r || !on) return;
    const mm = `${Math.floor(r.seconds / 60)}:${String(Math.round(r.seconds) % 60).padStart(2, "0")}`;
    const m = r.mission;
    const rows = [
      m ? [missionWords(m), m.state === "done" ? `✓ ${REWARD_WORDS[m.reward]}` : "Missed"] : null,
      ["Time", mm], ["Scrap", `+${Math.round(r.scrap)}`], ["Hull lost", String(Math.round(r.hullLost))],
    ].filter((x): x is string[] => !!x);
    this.set(this.recap, `<h3>${r.clean ? "We got away" : "The dark caught us"}</h3><p>${r.clean ? "The Hearth was full, and we pulled the lever at the gate." : "It bit the hull and threw us clear. Fill the Hearth sooner next time."}</p>
      ${rows.map(([a, b]) => `<div class="r"><span>${a}</span><span>${b}</span></div>`).join("")}`);
  }
}
