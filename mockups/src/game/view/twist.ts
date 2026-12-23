// The twist cards (sim/twists.ts), over the picture: two big cards, each saying what gets harder (red,
// on top) and what it pays (gold, below), a picture and a few words each. Everyone leans toward one;
// the card that's winning is lit, with the time running out along its foot.
import { T } from "../sim/tuning.ts";
import type { GameState, TwistKind, TwistReward } from "../sim/types.ts";
import { CONDITION_ICONS, MISC, MOTHLET, THING_ICONS } from "../ui/icons.ts";
import { TWIST_PAY, TWIST_WORDS } from "../ui/words.ts";
import { ROOM } from "./map.ts";
import { clamp } from "./common";

const at = (body: string, x: number, y: number, k: number, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k})">${body}</g>`;
const dash = (d: string) => `<path d="${d}" fill="none" stroke="#f6ecd2" stroke-width="5" stroke-linecap="round"/>`;
export const TWIST_ICONS: Record<TwistKind, string> = {
  swarm: at(MOTHLET, -24, 14, 0.5, -14) + at(MOTHLET, 24, 16, 0.5, 14) + at(MOTHLET, 0, -20, 0.62),
  swift: at(MOTHLET, 14, 0, 0.72, 90) + dash("M-46 -18 H-26 M-50 0 H-28 M-46 18 H-26"),
  sides: at(MOTHLET, 0, -34, 0.34, 180) + at(MOTHLET, 34, 0, 0.34, 270) + at(MOTHLET, 0, 34, 0.34) + at(MOTHLET, -34, 0, 0.34, 90) + `<path d="M0 -15 C8 -7 9 3 8 13 L0 9 L-8 13 C-9 3 -8 -7 0 -15 Z" fill="#f6ecd2" stroke="#16120e" stroke-width="4"/>`,
  hungry: MISC.devourer, hot: MISC.flame, rocky: CONDITION_ICONS.meteors, dear: at(MISC.nut, -8, 0, 0.82) + `<path d="M34 -36 V-10 M21 -23 H47" stroke="#ff7a5a" stroke-width="9" stroke-linecap="round"/>`,
};
const PAY_ICONS: Record<TwistReward, string> = { gun: THING_ICONS.gun, arm: THING_ICONS.arm, scrap: MISC.bignut, room: ROOM, part: MISC.star, plate: MISC.hull };
const pic = (b: string) => `<svg viewBox="-54 -54 108 108">${b}</svg>`;

export function twistHtml(s: GameState) {
  return `<h2>Pick one</h2><p>Lean your stick</p><div class="two">${s.twist!.cards.map((c) => `<div class="tw"><div class="bad">${pic(TWIST_ICONS[c.harder])}<span>${TWIST_WORDS[c.harder]}</span></div>
    <div class="good">${pic(PAY_ICONS[c.reward])}<span>${TWIST_PAY[c.reward]}</span></div><div class="clock"><b></b></div></div>`).join("")}</div>`;
}
export function twistTick(el: HTMLElement, s: GameState) {
  const f = s.twist!, on = f.nose > 0 ? 1 : 0, k = clamp(f.timeLeft / T.twistTime);
  el.querySelectorAll<HTMLElement>(".tw").forEach((c, i) => {
    c.classList.toggle("on", i === on);
    (c.querySelector(".clock b") as HTMLElement).style.width = `${i === on ? k * 100 : 0}%`;
  });
}
export const TWIST_CSS = `
.hud .twist { position: absolute; left: 0; right: 0; top: 56px; text-align: center; opacity: 0; transition: opacity .35s; }
.hud .twist.on { opacity: 1; }
.twist p { margin: 0 0 18px; font: 600 34px/1 Fredoka, sans-serif; color: #f6ecd2; }
.twist h2 { margin: 0 0 8px; font: 400 76px/1 "IM Fell English SC", serif; color: #ffe2a0; text-shadow: 0 5px 0 #16120e; }
.twist .two { display: flex; justify-content: center; gap: 90px; }
.tw { position: relative; width: 520px; border-radius: 28px; overflow: hidden; border: 5px solid rgba(232,220,192,.45); background: #1c1822; font: 600 36px/1.1 Fredoka, sans-serif; color: #f6ecd2; transform: scale(.93); opacity: .72; transition: transform .18s, opacity .18s; }
.tw.on { transform: none; opacity: 1; border-color: #ffe2a0; box-shadow: 0 0 60px rgba(255,210,122,.4); }
.tw .bad { padding: 26px 20px 24px; background: #5c2430; }
.tw .good { display: flex; align-items: center; justify-content: center; gap: 22px; padding: 18px 20px 40px; color: #ffe2a0; }
.tw .bad svg { display: block; width: 210px; height: 210px; margin: 0 auto 12px; overflow: visible; }
.tw .good svg { width: 104px; height: 104px; overflow: visible; }
.tw .clock { position: absolute; left: 24px; right: 24px; bottom: 14px; height: 12px; border-radius: 6px; background: rgba(0,0,0,.45); overflow: hidden; }
.tw .clock b { display: block; height: 100%; border-radius: 6px; background: #ffd27a; }
`;
