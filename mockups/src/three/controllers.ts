// Three phone controllers, held sideways, PlateUp-style: everyone has the same stick (left thumb)
// and one big button (right thumb). Their state is read straight from the shared story, so they
// always match the TV picture above them. No 3D here: a controller is light and instant.
import { SHIP } from "../ship";
import {
  BEADS, CRACK, creatureAt, flashAt, gaugeAt, GNAW, granAt, JUMP, LOOP, MIA, miaAt, readyAt, STOOL, SURGES, timerAt,
} from "./story";
import { CREW_COLORS } from "./world";

export const CW = 876, CH = 404; // controller screen, landscape
const hex = (c: number) => `#${c.toString(16).padStart(6, "0")}`;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

type Icon = "hand" | "crate" | "gun" | "wheel" | "crank" | "bolt" | "lever" | "shells";
interface Ctl {
  stick: { x: number; y: number } | null; // -1..1, screen directions (matches the TV)
  icon: Icon;
  pressed: boolean;
  hold: number | null; // 0..1 hold progress ring
  buzz: number; // 0..1
  carry?: Icon; // what you're holding, shown under your character
}

const ICONS: Record<Icon, string> = {
  hand: `<path d="M-14 18 C-26 8 -26 -6 -20 -10 C-16 -13 -12 -10 -11 -6 L-11 -22 C-11 -28 -3 -28 -3 -22 L-3 -8 L-3 -26 C-3 -32 5 -32 5 -26 L5 -8 L5 -22 C5 -28 13 -28 13 -22 L13 4 C13 14 6 22 -4 22 Z"/>`,
  crate: `<rect x="-24" y="-20" width="48" height="40" rx="4"/><path d="M-24 -6 H24 M-8 -20 V-6 M8 -20 V-6"/>`,
  gun: `<circle r="22"/><circle r="5" class="f"/><path d="M0 -34 V-14 M0 14 V34 M-34 0 H-14 M14 0 H34"/>`,
  wheel: `<circle r="26"/><circle r="7"/><path d="M0 -26 V-7 M0 7 V26 M-26 0 H-7 M7 0 H26"/>`,
  crank: `<circle r="16"/><path d="M0 0 L22 -18"/><circle cx="24" cy="-20" r="6" class="f"/><path d="M-26 22 A30 30 0 0 1 -30 -6" /><path d="M-34 -2 L-30 -8 L-24 -3"/>`,
  bolt: `<path d="M6 -30 L-16 4 L0 4 L-6 30 L18 -6 L2 -6 Z" class="f"/>`,
  lever: `<path d="M-22 24 H22"/><path d="M0 22 L14 -20"/><circle cx="15" cy="-24" r="9" class="f"/>`,
  shells: `<rect x="-24" y="-6" width="48" height="26" rx="4"/><path d="M-14 -6 V-20 L-10 -26 L-6 -20 V-6 M-4 -6 V-20 L0 -26 L4 -20 V-6 M6 -6 V-20 L10 -26 L14 -20 V-6"/>`,
};

/** A gumdrop portrait in the player's color, with their accessory. */
function portrait(color: number, acc: "antenna" | "scarf" | "beanie") {
  const c = hex(color);
  const a = acc === "antenna"
    ? `<path d="M0 -44 V-62" stroke="#16120e" stroke-width="4"/><circle cy="-66" r="7" fill="#ffd27a" stroke="#16120e" stroke-width="3"/>`
    : acc === "beanie"
    ? `<path d="M-26 -30 C-24 -56 24 -56 26 -30 Z" fill="#f6ecd2" stroke="#16120e" stroke-width="3.5"/><circle cy="-52" r="7" fill="#f6ecd2" stroke="#16120e" stroke-width="3"/>`
    : `<path d="M-36 4 C-12 14 12 14 36 4 L36 14 C12 24 -12 24 -36 14 Z" fill="#f6ecd2" stroke="#16120e" stroke-width="3"/><path d="M18 14 L24 36 L12 36 Z" fill="#f6ecd2" stroke="#16120e" stroke-width="3"/>`;
  return `<svg viewBox="-60 -80 120 140"><ellipse cy="50" rx="38" ry="7" fill="rgba(0,0,0,.4)"/>
    <path d="M-40 44 C-46 10 -36 -40 0 -46 C36 -40 46 10 40 44 Z" fill="${c}" stroke="#16120e" stroke-width="4"/>
    <circle cx="-44" cy="16" r="9" fill="${c}" stroke="#16120e" stroke-width="3.5"/><circle cx="44" cy="16" r="9" fill="${c}" stroke="#16120e" stroke-width="3.5"/>
    <ellipse cx="-11" cy="-14" rx="5" ry="7" fill="#16120e"/><ellipse cx="11" cy="-14" rx="5" ry="7" fill="#16120e"/>
    <circle cx="-12.5" cy="-17" r="1.8" fill="#fff"/><circle cx="9.5" cy="-17" r="1.8" fill="#fff"/>${a}</svg>`;
}

// ------------------------------------------------------------------ what each thumb is doing

const pulse = (tl: number, at: number, len: number) => (tl >= at && tl < at + len ? 1 - (tl - at) / len : 0);
const hitBuzz = (tl: number) => Math.max(pulse(tl, GNAW.bite, 0.45), pulse(tl, JUMP.flash, 0.5));

function miaCtl(tl: number, t: number): Ctl {
  const a = miaAt(tl - 0.04), b = miaAt(tl + 0.04);
  const dx = b.x - a.x, dy = b.y - a.y, sp = Math.hypot(dx, dy);
  const walk = sp > 0.2 ? { x: (dx / sp) * 0.9, y: (dy / sp) * 0.9 } : null;
  const buzz = Math.max(hitBuzz(tl), pulse(tl, 1.6, 0.15) * 0.6);
  // Holding the button cracks a crate open (Delivery power).
  const cracking = tl > CRACK.from && tl < CRACK.to;
  if (tl < MIA.tap - 0.25) return { stick: null, icon: "crate", pressed: cracking, hold: cracking ? (tl - CRACK.from) / (CRACK.to - CRACK.from) : null, buzz };
  // The leech shows up: she grabs a shell box for the gun (a tap).
  if (tl < MIA.run) return { stick: null, icon: "hand", pressed: tl > MIA.tap - 0.06 && tl < MIA.tap + 0.08, hold: null, buzz: Math.max(buzz, pulse(tl, MIA.tap, 0.1) * 0.5), carry: tl > MIA.tap ? "shells" : undefined };
  if (tl < MIA.sit) {
    // Carries it to the gun; at the gun the button loads it and takes the gun.
    const near = Math.hypot(b.x - STOOL.x, b.y - STOOL.y) < 70;
    return { stick: walk, icon: near ? "gun" : "hand", pressed: tl > MIA.sit - 0.12, hold: null, buzz, carry: "shells" };
  }
  if (tl < MIA.seated) return { stick: null, icon: "gun", pressed: tl < MIA.sit + 0.1, hold: null, buzz };
  if (tl < MIA.leave) {
    // At the gun: the stick aims, holding the button fires.
    const c = creatureAt(tl, t);
    const ax = c.x - SHIP.gun.x, ay = c.y - SHIP.gun.y, al = Math.hypot(ax, ay) || 1;
    const aim = tl < GNAW.knocked + 0.3 ? { x: (ax / al) * 0.75, y: (ay / al) * 0.75 } : null;
    const firing = tl > MIA.fireFrom && tl < MIA.fireTo;
    return { stick: aim, icon: "gun", pressed: firing, hold: firing ? 1 : null, buzz: Math.max(buzz, firing ? 0.12 : 0) };
  }
  // Walks away from the gun (that lets go of it), then heads back to the crates.
  if (tl < MIA.stand) return { stick: null, icon: "gun", pressed: false, hold: null, buzz };
  if (tl < MIA.back) return { stick: { x: 0.5, y: 0.75 }, icon: "hand", pressed: false, hold: null, buzz };
  if (tl < MIA.home) return { stick: walk, icon: "hand", pressed: false, hold: null, buzz };
  return { stick: null, icon: "crate", pressed: false, hold: null, buzz };
}

function dadCtl(tl: number, t: number): Ctl {
  // At the wheel the whole time: small steering corrections, a hard swerve when the leech lunges.
  const swerve = tl > GNAW.lunge && tl < GNAW.bite ? Math.sin(((tl - GNAW.lunge) / (GNAW.bite - GNAW.lunge)) * Math.PI) : 0;
  return { stick: { x: Math.sin(t * 0.9) * 0.35 + swerve * 0.6, y: -0.25 - Math.cos(t * 0.7) * 0.15 }, icon: "wheel", pressed: false, hold: null, buzz: hitBuzz(tl) };
}

function granCtl(tl: number): Ctl {
  const yawNow = granAt(tl).yaw, yawBefore = granAt(tl - 0.25).yaw;
  const station: Icon = yawNow === 0 ? "lever" : yawNow === Math.PI / 2 ? "bolt" : "crank";
  // Turning to a new station: a quick push of the stick toward it.
  const toward = { crank: { x: -0.8, y: 0 }, bolt: { x: 0.8, y: -0.2 }, lever: { x: 0.1, y: -0.85 } }[station];
  const turning = yawNow !== yawBefore;
  let pressed = false, hold: number | null = null;
  for (const bd of BEADS) if (bd.kind === "tune" && tl > bd.at - 0.45 && tl < bd.at) { pressed = true; hold = (tl - (bd.at - 0.45)) / 0.45; }
  for (const s of SURGES) if (tl > s - 0.3 && tl < s) { pressed = true; hold = (tl - (s - 0.3)) / 0.3; }
  if (tl > JUMP.pullFrom && tl < JUMP.pullTo) { pressed = true; hold = (tl - JUMP.pullFrom) / (JUMP.pullTo - JUMP.pullFrom); }
  let buzz = hitBuzz(tl);
  for (const bd of BEADS) if (bd.kind === "tune") buzz = Math.max(buzz, pulse(tl, bd.at, 0.12) * 0.5);
  for (const s of SURGES) buzz = Math.max(buzz, pulse(tl, s, 0.2) * 0.8);
  return { stick: turning ? toward : null, icon: station, pressed, hold, buzz };
}

// ------------------------------------------------------------------ one controller

class Controller {
  el: HTMLDivElement;
  private ui: HTMLDivElement;
  private base: HTMLDivElement;
  private knob: HTMLDivElement;
  private lthumb: HTMLDivElement;
  private rthumb: HTMLDivElement;
  private btn: HTMLDivElement;
  private icon: SVGGElement;
  private ring: SVGCircleElement;
  private fill: HTMLDivElement;
  private timer: HTMLDivElement;
  private flash: HTMLDivElement;
  private body: HTMLDivElement;
  private lastIcon: Icon | null = null;
  private holding!: HTMLDivElement;
  private hicon!: SVGGElement;
  private lastCarry: Icon | undefined | null = null;
  private stickAt = { x: 210, y: 262 };

  constructor(parent: HTMLElement, x: number, y: number, scale: number, color: number, acc: "antenna" | "scarf" | "beanie", private ctl: (tl: number, t: number) => Ctl) {
    const c = hex(color);
    this.el = document.createElement("div");
    this.el.className = "ctl";
    this.el.style.left = `${x}px`; this.el.style.top = `${y}px`;
    this.el.style.transform = `scale(${scale})`;
    this.el.innerHTML = `<div class="cbody"><div class="cscreen" style="--pc:${c}">
      <div class="cstat"><div class="ptimer"><i></i></div><div class="ptrack"><div class="pfill"></div><div class="pjump"></div></div></div>
      <div class="shout"><svg viewBox="-20 -20 40 40"><path d="M-12 -8 Q-12 -14 -6 -14 H8 Q14 -14 14 -8 V2 Q14 8 8 8 H0 L-8 14 V8 Q-12 8 -12 2 Z" fill="none" stroke="#f6ecd2" stroke-width="3" stroke-linejoin="round"/><path d="M-6 -3 Q-3 -7 0 -3 T6 -3" fill="none" stroke="#f6ecd2" stroke-width="2.5" stroke-linecap="round"/></svg></div>
      <div class="me">${portrait(color, acc)}</div>
      <div class="holding"><svg viewBox="-40 -40 80 80"><g class="hicon"></g></svg></div>
      <div class="sbase"></div><div class="sknob"></div>
      <div class="cbtn"><svg viewBox="-110 -110 220 220"><circle class="cring" r="102" transform="rotate(-90)"/><g class="cicon"></g></svg></div>
      <div class="thumb l"></div><div class="thumb r"></div>
      <div class="pflash"></div></div></div>`;
    parent.appendChild(this.el);
    const q = <T extends Element>(s: string) => this.el.querySelector(s) as unknown as T;
    this.ui = q(".cscreen"); this.body = q(".cbody");
    this.base = q(".sbase"); this.knob = q(".sknob");
    this.lthumb = q(".thumb.l"); this.rthumb = q(".thumb.r");
    this.btn = q(".cbtn"); this.icon = q(".cicon"); this.ring = q(".cring");
    this.holding = q(".holding"); this.hicon = q(".hicon");
    this.fill = q(".pfill"); this.timer = q(".ptimer"); this.flash = q(".pflash");
  }

  frame(t: number) {
    const tl = t % LOOP;
    const s = this.ctl(tl, t);
    this.fill.style.width = `${gaugeAt(tl) * 100}%`;
    this.ui.classList.toggle("ready", readyAt(tl));
    this.timer.style.background = `conic-gradient(#b07cff 0 ${timerAt(tl) * 360}deg, rgba(0,0,0,.45) 0)`;
    this.flash.style.opacity = String(flashAt(tl) * 0.9);
    // Buzz: the whole phone shivers.
    this.body.style.transform = s.buzz > 0 ? `translate(${Math.sin(t * 95) * 4 * s.buzz}px, ${Math.cos(t * 83) * 2 * s.buzz}px)` : "";
    // Stick: appears where the thumb lands; a faint hint where it usually sits.
    const on = !!s.stick;
    this.base.classList.toggle("on", on);
    const kx = this.stickAt.x + (s.stick?.x ?? 0) * 62, ky = this.stickAt.y + (s.stick?.y ?? 0) * 62;
    this.base.style.transform = `translate(${this.stickAt.x}px, ${this.stickAt.y}px)`;
    this.knob.style.transform = `translate(${kx}px, ${ky}px)`;
    this.knob.classList.toggle("on", on);
    this.lthumb.style.opacity = on ? "1" : "0";
    this.lthumb.style.transform = `translate(${kx}px, ${ky + 8}px) rotate(18deg)`;
    // Button: icon for what it will do right now, press, hold ring.
    if (s.icon !== this.lastIcon) { this.icon.innerHTML = ICONS[s.icon]; this.lastIcon = s.icon; }
    this.btn.classList.toggle("down", s.pressed);
    this.ring.style.strokeDasharray = `${clamp(s.hold ?? 0) * 641} 999`;
    this.ring.style.opacity = s.hold === null ? "0" : "1";
    this.rthumb.style.opacity = s.pressed ? "1" : "0";
    // What you're carrying sits under your character.
    if (s.carry !== this.lastCarry) { this.hicon.innerHTML = s.carry ? ICONS[s.carry] : ""; this.lastCarry = s.carry; }
    this.holding.classList.toggle("on", !!s.carry);
  }
}

export class ControllersView {
  el: HTMLDivElement;
  private list: Controller[];

  constructor(stage: HTMLElement) {
    this.el = document.createElement("div");
    this.el.className = "ctls";
    stage.appendChild(this.el);
    const sc = 0.68, w = (CW + 28) * sc, gap = 22, x0 = (1920 - (3 * w + 2 * gap)) / 2, y = 684;
    this.list = [
      new Controller(this.el, x0, y, sc, CREW_COLORS.mia, "scarf", miaCtl),
      new Controller(this.el, x0 + w + gap, y, sc, CREW_COLORS.dad, "antenna", dadCtl),
      new Controller(this.el, x0 + 2 * (w + gap), y, sc, CREW_COLORS.gran, "beanie", (tl) => granCtl(tl)),
    ];
  }

  frame(t: number) { for (const c of this.list) c.frame(t); }

  dispose() { this.el.remove(); }
}
