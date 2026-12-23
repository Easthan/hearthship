// Hearthship icons: plain SVG strings in the inked-storybook style (flat toon colors, thick dark
// ink outlines, warm paper tones). No three.js and no DOM side effects: the phone loads this.
//
// - PART_ICONS, STOP_ICONS, SHOP_ICONS and MISC are full-color bodies for viewBox -50..50; wrap
//   one with `icon(body)` to get a whole <svg>. They fill about 80% of the box.
// - BUTTON_ICONS are line icons for the phone's big round button, in the convention of
//   src/three/icons.ts (viewBox -60..60, about +-34; the CSS sets fill:none, stroke and width,
//   and elements with class="f" are filled).
// - portraitSvg draws a crew member (head and shoulders, in their suit color), or as a robot.

import type { ButtonIcon, PowerKind, StopKind } from "../sim/types.ts";
import type { PartId } from "../sim/parts.ts";
import { ICONS } from "../../three/icons.ts";

export const INK = "#16120e";
export const PAPER = "#f6ecd2";

export const POWER_COLORS: Record<PowerKind, string> = {
  hit: "#ffc94d",
  dodge: "#7cc8ff",
  repair: "#ff8a3a",
  delivery: "#63d97a",
  tune: "#3fe0c6",
  catch: "#f4f4f4",
  clutch: "#ff6f9a",
};

/** Wraps an icon body (drawn for viewBox -50..50) in a whole <svg>. */
export function icon(body: string, size = "1em"): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100" width="${size}" height="${size}" overflow="visible" style="overflow:visible" aria-hidden="true">${body}</svg>`;
}

// ------------------------------------------------------------------ palette and helpers

const BRASS = "#eab24c";
const BRASS_D = "#b9822f";
const METAL = "#d3dbe4";
const METAL_D = "#8995a7";
const STEEL = "#7f93a8";
const RED = "#e2483c";
const RED_D = "#a8312b";
const GLASS = "#d4edf0";
const WOOD = "#a8693a";
const YEL = "#ffd84a";
const ORANGE = "#ff8a3a";
const GREEN = "#63d97a";
const TEAL = "#3fe0c6";
const PINK = "#ff6f9a";
const SKY = "#7cc8ff";
const GLOW = "#b8fbff";
const COCOA = "#b0703f";
const ALIEN = "#8edb6a";
const LILAC = "#b89af0";

const n = (v: number) => String(Math.round(v * 10) / 10);

/** The standard ink: everything inside gets a 4.5 dark outline with round joins and caps. */
const ink = (body: string) =>
  `<g stroke="${INK}" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round">${body}</g>`;

/** A stroked "rod": an ink stroke with a colored core, so lines stay visible on dark grounds. */
const tube = (d: string, color: string, w: number) =>
  `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w + 9}" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

/** Motion / sound lines: thin paper rods with ink edges. */
const motion = (d: string) => tube(d, PAPER, 3);

/** The one small highlight per object. */
const hl = (cx: number, cy: number, rx: number, ry: number, rot = 0) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#fff" fill-opacity=".6" stroke="none"${rot ? ` transform="rotate(${rot} ${cx} ${cy})"` : ""}/>`;

/** A four-point twinkle. */
const sparkle = (cx: number, cy: number, r: number, fill = YEL) => {
  const k = r * 0.28;
  return `<path d="M${n(cx)} ${n(cy - r)} L${n(cx + k)} ${n(cy - k)} L${n(cx + r)} ${n(cy)} L${n(cx + k)} ${n(cy + k)} L${n(cx)} ${n(cy + r)} L${n(cx - k)} ${n(cy + k)} L${n(cx - r)} ${n(cy)} L${n(cx - k)} ${n(cy - k)} Z" fill="${fill}" stroke-width="3.5"/>`;
};

/** A teardrop, point up. */
const drop = (cx: number, cy: number, r: number, fill: string, sw = 3.5) =>
  `<path d="M${n(cx)} ${n(cy - r * 1.9)} C${n(cx + r * 1.2)} ${n(cy - r * 0.5)} ${n(cx + r)} ${n(cy + r)} ${n(cx)} ${n(cy + r)} C${n(cx - r)} ${n(cy + r)} ${n(cx - r * 1.2)} ${n(cy - r * 0.5)} ${n(cx)} ${n(cy - r * 1.9)} Z" fill="${fill}" stroke-width="${sw}"/>`;

/** A hex nut (flat top), with its hole. */
const hexNut = (cx: number, cy: number, r: number, fill: string, sw = 4.5) => {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    pts.push(`${n(cx + r * Math.cos(a))},${n(cy + r * Math.sin(a))}`);
  }
  return `<polygon points="${pts.join(" ")}" fill="${fill}" stroke-width="${sw}"/>` +
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r * 0.38)}" fill="#4a3218" stroke-width="${sw * 0.8}"/>`;
};

/** Star polygon points: `count` tips, outer radius R, inner radius r, first tip straight up. */
const starPts = (count: number, R: number, r: number, cx = 0, cy = 0) => {
  const pts: string[] = [];
  for (let i = 0; i < count * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / count;
    const rad = i % 2 ? r : R;
    pts.push(`${n(cx + rad * Math.cos(a))},${n(cy + rad * Math.sin(a))}`);
  }
  return pts.join(" ");
};

/** A smooth lumpy blob through points at even angles with the given radii (asteroids, puffs). */
const blob = (cx: number, cy: number, radii: number[]) => {
  const k = radii.length;
  const p = radii.map((r, i) => {
    const a = (i / k) * Math.PI * 2 - Math.PI / 2;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const;
  });
  const at = (i: number) => p[(i + k) % k];
  let d = `M${n(p[0][0])} ${n(p[0][1])}`;
  for (let i = 0; i < k; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += ` C${n(p1[0] + (p2[0] - p0[0]) / 6)} ${n(p1[1] + (p2[1] - p0[1]) / 6)} ${n(p2[0] - (p3[0] - p1[0]) / 6)} ${n(p2[1] - (p3[1] - p1[1]) / 6)} ${n(p2[0])} ${n(p2[1])}`;
  }
  return d + " Z";
};

/** A soft radial glow (the only gradients in the set). Ids are unique per icon. */
const glow = (id: string, cx: number, cy: number, r: number, color: string, op: number) =>
  `<defs><radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="${op}"/>` +
  `<stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs>` +
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id})" stroke="none"/>`;

/** An open-end wrench, head up, centered on y = 0 (length -34..36). */
const WRENCH_D = "M-6 30 V-6.25 A15 15 0 0 1 -6 -33.75 V-24 H6 V-33.75 A15 15 0 0 1 6 -6.25 V30 A6 6 0 0 1 -6 30 Z";

/** The raiders' pirate flag on a pole: a ragged dark flag with a round cartoon skull and crossed
 *  bones. Nothing like our own ship, so the map never reads "ship, ship, ship". */
const pirateFlag = () =>
  tube("M-30 44 V-40", WOOD, 5) + `<circle cx="-30" cy="-42" r="6" fill="${BRASS}" stroke-width="3.5"/>` +
  `<path d="M-27 -38 C-10 -46 8 -30 26 -38 C32 -40 38 -42 44 -40 L38 -22 L46 -6 C30 -2 20 -10 6 -2 C-6 4 -16 0 -27 6 Z" fill="#2c2438"/>` +
  tube("M-4 -6 L22 -32", PAPER, 4) + tube("M-4 -32 L22 -6", PAPER, 4) +
  `<circle cx="9" cy="-23" r="11" fill="${PAPER}" stroke-width="3.5"/>` +
  `<rect x="3" y="-15" width="12" height="7" rx="2" fill="${PAPER}" stroke-width="3"/>` +
  `<circle cx="5" cy="-24" r="3" fill="${INK}" stroke="none"/><circle cx="13" cy="-24" r="3" fill="${INK}" stroke="none"/>` +
  hl(-14, -34, 5, 2, -15);

/** The green check badge. */
const checkBadge = () =>
  `<circle r="40" fill="${GREEN}"/>` + tube("M-19 1 L-6 15 L20 -14", PAPER, 10) + hl(-20, -22, 7, 4, -40);

/** A cute alien head (ferry stop, passenger). */
const alienHead = (color: string, two: boolean) =>
  (two
    ? tube("M-12 -20 C-14 -30 -18 -34 -20 -38", color, 4) + tube("M12 -20 C14 -30 18 -34 20 -38", color, 4) +
      `<circle cx="-21" cy="-40" r="6" fill="${PINK}"/><circle cx="21" cy="-40" r="6" fill="${PINK}"/>`
    : tube("M0 -24 C0 -34 6 -36 6 -40", color, 4) + `<circle cx="7" cy="-42" r="6.5" fill="${YEL}"/>`) +
  `<path d="M-35 6 C-35 -16 -20 -30 0 -30 C20 -30 35 -16 35 6 C35 28 20 40 0 40 C-20 40 -35 28 -35 6 Z" fill="${color}"/>` +
  `<ellipse cx="-12" cy="4" rx="7" ry="9.5" fill="${INK}" stroke="none"/><ellipse cx="12" cy="4" rx="7" ry="9.5" fill="${INK}" stroke="none"/>` +
  `<circle cx="-14.5" cy="0" r="2.8" fill="#fff" stroke="none"/><circle cx="9.5" cy="0" r="2.8" fill="#fff" stroke="none"/>` +
  `<ellipse cx="-23" cy="17" rx="5.5" ry="3.2" fill="${PINK}" fill-opacity=".8" stroke="none"/><ellipse cx="23" cy="17" rx="5.5" ry="3.2" fill="${PINK}" fill-opacity=".8" stroke="none"/>` +
  (two
    ? `<ellipse cx="0" cy="22" rx="4" ry="5" fill="${INK}" stroke-width="3"/>`
    : `<path d="M-7 19 Q0 26 7 19" fill="none" stroke-width="3.5"/>`) +
  hl(-20, -16, 6, 3.5, -35);

/** Two candles' worth of flame: an outer orange and an inner yellow. */
const flame = (s: number, dx: number, dy: number) =>
  `<g transform="translate(${dx} ${dy}) scale(${s})">` +
  `<path d="M0 42 C-24 42 -34 24 -28 6 C-22 -10 -14 -18 -10 -40 C2 -30 8 -20 6 -10 C14 -14 18 -22 18 -28 C30 -14 34 6 28 22 C24 34 14 42 0 42 Z" fill="${ORANGE}" stroke-width="${n(4.5 / s)}"/>` +
  `<path d="M0 38 C-12 38 -16 28 -12 18 C-9 10 -4 6 -2 -4 C6 6 12 12 12 22 C12 32 8 38 0 38 Z" fill="${YEL}" stroke-width="${n(3.5 / s)}"/></g>`;

// ------------------------------------------------------------------ parts

export const PART_ICONS: Record<PartId, string> = {
  // A big ceramic plug that crackles.
  sparkPlug: ink(
    tube("M20 -40 L30 -34 L23 -28 L34 -20", YEL, 4) + tube("M-20 -40 L-30 -34 L-23 -28 L-34 -20", YEL, 4) +
    `<rect x="-7" y="-46" width="14" height="11" rx="3" fill="${METAL}"/>` +
    `<path d="M-11 -36 H11 L15 -4 H-15 Z" fill="${PAPER}"/>` +
    `<path d="M-12 -26 H12 M-13 -16 H13" fill="none" stroke-width="3.5"/>` +
    `<rect x="-11" y="12" width="22" height="18" fill="${METAL_D}"/>` +
    `<path d="M-11 19 L11 16 M-11 26 L11 23" fill="none" stroke-width="3"/>` +
    `<path d="M-22 -4 H22 L25 5 L22 14 H-22 L-25 5 Z" fill="${METAL}"/>` +
    `<path d="M-8 -4 V14 M8 -4 V14" fill="none" stroke-width="3.5"/>` +
    `<path d="M-5 30 V38 H6" fill="none" stroke-width="5"/>` +
    sparkle(17, 36, 9) + hl(-5, -22, 2.5, 7)),

  // A brass rivet that spins.
  luckyRivet: ink(
    motion("M-44 -2 C-46 -18 -38 -30 -26 -36") + motion("M44 18 C46 2 42 -8 34 -16") +
    `<g transform="rotate(-24 0 2)">` +
    `<path d="M-9 0 V34 L-5 40 H5 L9 34 V0 Z" fill="${BRASS}"/>` +
    `<path d="M-9 14 H9 M-9 24 H9" fill="none" stroke-width="3"/>` +
    `<ellipse cx="0" cy="2" rx="34" ry="8" fill="${BRASS_D}"/>` +
    `<path d="M-30 0 C-30 -26 30 -26 30 0 C30 5 -30 5 -30 0 Z" fill="${BRASS}"/>` +
    hl(-12, -10, 7, 3.5, -15) + `</g>` + sparkle(30, -34, 9)),

  // A dented red bucket (full of water).
  fireBucket: ink(
    tube("M-28 -18 C-28 -50 28 -50 28 -18", METAL_D, 4) +
    `<path d="M-30 -18 L30 -18 L26 6 L19 11 L24 17 L22 38 L-22 38 Z" fill="${RED}"/>` +
    `<path d="M-23.4 28 H22.8" fill="none" stroke-width="3.5"/>` +
    `<ellipse cx="0" cy="-18" rx="31" ry="8" fill="${RED_D}"/>` +
    `<ellipse cx="0" cy="-16.5" rx="24" ry="4.5" fill="${SKY}" stroke="none"/>` +
    hl(-17, 6, 3, 11, -8)),

  // An oil can that squirts.
  gunOil: ink(
    `<path d="M-12 -12 L30 -38 L34 -32 L-6 -8 Z" fill="${METAL}"/>` +
    tube("M-30 10 C-46 10 -46 32 -30 32", METAL_D, 5) +
    `<rect x="-32" y="4" width="46" height="34" rx="5" fill="#5f9f55"/>` +
    `<rect x="-32" y="14" width="46" height="10" fill="${BRASS}" stroke-width="3.5"/>` +
    `<path d="M-30 4 L-14 -14 H-4 L12 4 Z" fill="#5f9f55"/>` +
    drop(41, -30, 4.5, POWER_COLORS.hit) + drop(45, -16, 3.5, POWER_COLORS.hit) + drop(38, -44, 3, POWER_COLORS.hit, 3) +
    hl(-12, -4, 3, 6, 40)),

  // A cup that sloshes (hot cocoa).
  cupholder: ink(
    `<g transform="rotate(-8)">` +
    `<path d="M-24 -14 C-22 -28 -10 -24 -6 -34 C-2 -24 6 -26 8 -38 C12 -24 20 -28 24 -14 Z" fill="${COCOA}"/>` +
    tube("M22 -4 C38 -4 38 22 20 22", PAPER, 6) +
    `<path d="M-26 -16 L26 -16 L21 36 L-21 36 Z" fill="${PAPER}"/>` +
    `<path d="M-24.6 -2 L24.6 -2 L23.6 8 L-23.6 8 Z" fill="${RED}" stroke-width="3.5"/>` +
    `<ellipse cx="0" cy="-16" rx="26" ry="6" fill="${COCOA}"/>` +
    hl(-15, 20, 3, 8) + `</g>` +
    drop(-33, -30, 4, COCOA) + drop(31, -38, 3.5, COCOA) + drop(-18, -44, 3, COCOA, 3)),

  // A bell that dings.
  swerveBell: ink(
    motion("M-42 -18 Q-48 -4 -42 10") + motion("M42 -18 Q48 -4 42 10") +
    `<g transform="rotate(-14)">` +
    `<circle cx="0" cy="-36" r="6" fill="${BRASS_D}"/>` +
    `<circle cx="0" cy="34" r="8" fill="${BRASS_D}"/>` +
    `<path d="M-28 22 C-28 0 -26 -30 0 -32 C26 -30 28 0 28 22 C32 24 36 26 36 30 H-36 C-36 26 -32 24 -28 22 Z" fill="${BRASS}"/>` +
    `<path d="M-28 14 H28" fill="none" stroke-width="3.5"/>` +
    hl(-13, -10, 4, 10, 10) + `</g>`),

  // A wind-up bee (key on its back).
  busyBee: ink(
    tube("M-20 -4 L-32 -24", BRASS_D, 4) +
    `<ellipse cx="-4" cy="10" rx="28" ry="21" fill="${POWER_COLORS.hit}"/>` +
    `<path d="M-16 -9 L-8 -10.8 L-8 30.8 L-16 29 Z M0 -10.8 L8 -9 L8 29 L0 30.8 Z" fill="${INK}" stroke="none"/>` +
    `<ellipse cx="-4" cy="10" rx="28" ry="21" fill="none"/>` +
    tube("M24 -8 Q24 -18 18 -22", INK, 1) + tube("M31 -8 Q36 -18 42 -18", INK, 1) +
    `<circle cx="28" cy="4" r="14" fill="${POWER_COLORS.hit}"/>` +
    `<circle cx="33" cy="1" r="4.2" fill="${INK}" stroke="none"/><circle cx="34.5" cy="-0.6" r="1.5" fill="#fff" stroke="none"/>` +
    `<ellipse cx="-4" cy="-20" rx="9" ry="15" fill="#e8f4ff" transform="rotate(-25 -4 -20)"/>` +
    `<ellipse cx="11" cy="-20" rx="9" ry="15" fill="#e8f4ff" transform="rotate(22 11 -20)"/>` +
    `<circle cx="-27.4" cy="-34.8" r="7" fill="${BRASS}"/><circle cx="-42.6" cy="-25.2" r="7" fill="${BRASS}"/>` +
    `<circle cx="-35" cy="-30" r="4.5" fill="${BRASS_D}"/>` +
    hl(-16, 22, 6, 3, -10)),

  // A twitching antenna.
  penPal: ink(
    tube("M20 -38 Q26 -28 20 -18", TEAL, 4) + tube("M-8 -38 Q-14 -28 -8 -18", TEAL, 4) +
    tube("M28 -44 Q38 -28 28 -12", TEAL, 4) + tube("M-16 -44 Q-26 -28 -16 -12", TEAL, 4) +
    tube("M0 26 C-8 8 12 -6 6 -22", METAL_D, 5) +
    `<path d="M-26 36 C-26 14 26 14 26 36 Z" fill="${RED}"/>` +
    `<rect x="-34" y="34" width="68" height="9" rx="4" fill="${WOOD}"/>` +
    `<circle cx="6" cy="-28" r="9" fill="${YEL}"/>` +
    hl(3, -31, 3, 2) + hl(-12, 26, 5, 3, -30)),

  // A horseshoe magnet pulling a scrap nut.
  scrapMagnet: ink(
    `<g transform="rotate(-15) translate(0 -8)">` +
    `<path d="M-32 26 V-4 A32 32 0 0 1 32 -4 V26 H14 V-4 A14 14 0 0 0 -14 -4 V26 Z" fill="${RED}"/>` +
    `<path d="M-32 12 H-14 V26 H-32 Z M14 12 H32 V26 H14 Z" fill="${METAL}"/>` +
    hl(-20, -20, 4, 8, 40) + `</g>` +
    motion("M-6 26 L-8 32") + motion("M20 22 L24 28") +
    hexNut(10, 38, 9, BRASS)),

  // A little robot arm holding the yoke.
  autopilot: ink(
    `<g transform="translate(4 -2)">` +
    `<rect x="-2" y="34" width="28" height="9" rx="3" fill="${WOOD}"/>` +
    `<rect x="7" y="4" width="10" height="32" fill="${METAL_D}"/>` +
    `<path d="M-16 -24 H-4 V-8 H28 V-24 H40 V0 C40 6 36 10 30 10 H-6 C-12 10 -16 6 -16 0 Z" fill="${RED}"/>` +
    tube("M-34 34 L-40 8 L-12 -14", METAL, 9) +
    `<circle cx="-40" cy="8" r="6" fill="${METAL_D}"/>` +
    `<path d="M-46 43 C-46 26 -22 26 -22 43 Z" fill="${BRASS}"/>` +
    `<circle cx="-34" cy="36" r="3.5" fill="${GLOW}" stroke-width="3"/>` +
    `<circle cx="-10" cy="-16" r="9.5" fill="${METAL}"/>` +
    hl(30, -2, 5, 3) + `</g>`),

  // A small repair drone carrying a patch.
  patchDrone: ink(
    tube("M-34 -14 L-10 -4", METAL_D, 6) + tube("M34 -14 L10 -4", METAL_D, 6) +
    tube("M-34 -16 V-24", METAL_D, 3) + tube("M34 -16 V-24", METAL_D, 3) +
    `<ellipse cx="-34" cy="-27" rx="15" ry="4.5" fill="${METAL}"/><ellipse cx="34" cy="-27" rx="15" ry="4.5" fill="${METAL}"/>` +
    tube("M0 22 V30", METAL_D, 3) +
    `<rect x="-13" y="30" width="26" height="14" rx="3" fill="#d7b98a"/>` +
    `<circle cx="-7" cy="37" r="2.2" fill="${INK}" stroke="none"/><circle cx="7" cy="37" r="2.2" fill="${INK}" stroke="none"/>` +
    `<circle cx="0" cy="4" r="20" fill="${ORANGE}"/>` +
    `<circle cx="0" cy="6" r="9" fill="${GLOW}"/>` +
    `<circle cx="-2.5" cy="3.5" r="2.4" fill="#fff" stroke="none"/>` +
    hl(-11, -6, 5, 3, -40)),

  // A brass horn.
  echoChamber: ink(
    motion("M32 -14 Q38 -6 32 2") + motion("M40 -24 Q46 -6 40 12") +
    `<circle cx="-38" cy="8" r="6.5" fill="${BRASS_D}"/>` +
    `<path d="M-32 4 C-4 4 10 -8 20 -36 L20 24 C10 4 -4 12 -32 12 Z" fill="${BRASS}"/>` +
    `<ellipse cx="20" cy="-6" rx="9" ry="30" fill="#7a4f1c"/>` +
    `<ellipse cx="20" cy="-6" rx="9" ry="30" fill="none" stroke="${BRASS_D}" stroke-width="3"/>` +
    `<ellipse cx="20" cy="-6" rx="11" ry="32" fill="none"/>` +
    hl(-6, 5, 7, 2, -12)),

  // A humming fork.
  tuningFork: ink(
    `<g transform="rotate(18)">` +
    tube("M0 14 V34", METAL, 8) +
    `<circle cx="0" cy="40" r="7.5" fill="${METAL}"/>` +
    tube("M-12 -40 V2 A12 12 0 0 0 12 2 V-40", METAL, 10) +
    `<path d="M-14 -34 V-8" stroke="#fff" stroke-opacity=".7" stroke-width="3"/>` +
    motion("M-28 -36 Q-33 -24 -28 -12") + motion("M28 -36 Q33 -24 28 -12") + `</g>` +
    sparkle(-28, -36, 8, TEAL)),

  // Three tiny stacked hats.
  hatTrick: ink(
    `<ellipse cx="0" cy="36" rx="38" ry="7" fill="#7a5bb0"/>` +
    `<path d="M-22 4 H22 L20 34 C8 38 -8 38 -20 34 Z" fill="#7a5bb0"/>` +
    `<path d="M-21.2 22 H21.2 L20.8 29 C8 32 -8 32 -20.8 29 Z" fill="${RED}" stroke-width="3.5"/>` +
    `<ellipse cx="0" cy="4" rx="26" ry="5" fill="#5fae6e"/>` +
    `<path d="M-17 3 C-17 -22 17 -22 17 3 Z" fill="#5fae6e"/>` +
    `<path d="M-16.6 -5 H16.6 L16.9 0 H-16.9 Z" fill="${BRASS}" stroke-width="3.5"/>` +
    `<g transform="rotate(-12 0 -16)">` +
    `<ellipse cx="0" cy="-16" rx="15" ry="4" fill="${RED}"/>` +
    `<path d="M-9 -17 L-8 -40 H8 L9 -17 Z" fill="${RED}"/>` +
    `<path d="M-8.7 -25 H8.7 L8.8 -21 H-8.8 Z" fill="${PAPER}" stroke-width="3"/>` + `</g>` +
    hl(-14, 14, 3, 6) + sparkle(30, -30, 9) + sparkle(-30, -14, 7)),

  // A flame in a jar.
  hotStreak: ink(
    `<rect x="-24" y="-38" width="48" height="15" rx="4" fill="${BRASS}"/>` +
    `<path d="M-12 -38 V-23 M0 -38 V-23 M12 -38 V-23" fill="none" stroke-width="3.5"/>` +
    `<rect x="-30" y="-24" width="60" height="64" rx="14" fill="${GLASS}"/>` +
    glow("hc-glow-hotstreak", 0, 18, 28, "#ffb84a", 0.75) +
    `<g transform="translate(0 15) scale(.48)">` +
    `<path d="M0 42 C-24 42 -34 24 -28 6 C-22 -10 -14 -18 -10 -40 C2 -30 8 -20 6 -10 C14 -14 18 -22 18 -28 C30 -14 34 6 28 22 C24 34 14 42 0 42 Z" fill="${ORANGE}" stroke-width="8"/>` +
    `<path d="M0 38 C-12 38 -16 28 -12 18 C-9 10 -4 6 -2 -4 C6 6 12 12 12 22 C12 32 8 38 0 38 Z" fill="${YEL}" stroke-width="6"/></g>` +
    `<rect x="-24" y="-16" width="6" height="30" rx="3" fill="#fff" fill-opacity=".7" stroke="none"/>`),

  // A jar of scrap.
  hoarder: ink(
    `<rect x="-32" y="-22" width="64" height="62" rx="14" fill="${GLASS}"/>` +
    hexNut(-20, 4, 8, METAL, 3.5) + hexNut(-3, 10, 10, BRASS_D, 3.5) + hexNut(19, 13, 9, BRASS, 3.5) +
    hexNut(-15, 26, 11, BRASS, 3.5) + hexNut(9, 29, 10, METAL, 3.5) +
    `<rect x="-32" y="-22" width="64" height="62" rx="14" fill="none"/>` +
    `<rect x="-20" y="-38" width="40" height="17" rx="5" fill="${WOOD}"/>` +
    `<rect x="-26" y="-14" width="6" height="16" rx="3" fill="#fff" fill-opacity=".7" stroke="none"/>` +
    sparkle(32, -34, 9)),

  // A siren.
  fireDrill: ink(
    glow("hc-glow-firedrill", 0, -4, 46, "#ff5a3a", 0.45) +
    `<path d="M-20 -8 L-46 -24 L-46 6 Z" fill="${YEL}"/><path d="M20 -8 L46 -24 L46 6 Z" fill="${YEL}"/>` +
    `<circle cx="0" cy="-24" r="5" fill="${RED_D}"/>` +
    `<path d="M-24 12 C-24 -30 24 -30 24 12 Z" fill="${RED}"/>` +
    `<path d="M-10 10 C-10 -8 10 -8 10 10 Z" fill="${YEL}" stroke-width="3.5"/>` +
    `<rect x="-32" y="10" width="64" height="14" rx="4" fill="${METAL_D}"/>` +
    `<rect x="-24" y="24" width="48" height="10" rx="3" fill="${METAL}"/>` +
    hl(-13, -4, 3.5, 7, 25)),

  // A razor on a spring.
  closeShave: ink(
    motion("M-28 6 Q-33 16 -28 26") + motion("M28 6 Q33 16 28 26") +
    `<rect x="-24" y="34" width="48" height="9" rx="4" fill="${WOOD}"/>` +
    tube("M0 34 L-14 28 L14 20 L-14 12 L14 4 L-14 -4 L0 -10", METAL_D, 4) +
    `<rect x="-38" y="-28" width="76" height="18" rx="4" fill="${METAL}"/>` +
    `<path d="M-18 -19 H18" stroke-width="5"/>` +
    `<path d="M-31 -24 H31" stroke="#fff" stroke-opacity=".85" stroke-width="2.5"/>` +
    sparkle(36, -34, 9, PAPER)),

  // A huge, humming battery.
  bigBattery: ink(
    motion("M-37 -10 Q-43 4 -37 18") + motion("M37 -10 Q43 4 37 18") +
    `<rect x="-10" y="-43" width="20" height="11" rx="3" fill="${METAL}"/>` +
    `<rect x="-28" y="-34" width="56" height="76" rx="10" fill="#4f7de0"/>` +
    `<path d="M-28 -18 V-24 C-28 -30 -24 -34 -18 -34 H18 C24 -34 28 -30 28 -24 V-18 Z" fill="${METAL}"/>` +
    `<path d="M6 -10 L-14 14 L-2 14 L-8 34 L14 8 L2 8 Z" fill="${YEL}"/>` +
    `<rect x="-22" y="-10" width="5" height="40" rx="2.5" fill="#fff" fill-opacity=".55" stroke="none"/>`),

  // A mirrored coil: copper on one side of the mirror, chrome on the other.
  mirrorLine: ink(
    `<rect x="-44" y="-7" width="40" height="14" rx="5" fill="${METAL_D}"/>` +
    `<rect x="4" y="-7" width="40" height="14" rx="5" fill="${METAL_D}"/>` +
    [-35, -26, -17].map((x) =>
      `<ellipse cx="${x}" cy="0" rx="6" ry="20" fill="none" stroke-width="11" transform="rotate(15 ${x} 0)"/>` +
      `<ellipse cx="${x}" cy="0" rx="6" ry="20" fill="none" stroke="#e08a4a" stroke-width="4" transform="rotate(15 ${x} 0)"/>`).join("") +
    [17, 26, 35].map((x) =>
      `<ellipse cx="${x}" cy="0" rx="6" ry="20" fill="none" stroke-width="11" transform="rotate(-15 ${x} 0)"/>` +
      `<ellipse cx="${x}" cy="0" rx="6" ry="20" fill="none" stroke="#dff1fb" stroke-width="4" transform="rotate(-15 ${x} 0)"/>`).join("") +
    `<rect x="-7" y="-40" width="14" height="80" rx="5" fill="#bfe6f5"/>` +
    `<path d="M-2 -32 V-10" stroke="#fff" stroke-width="3" stroke-opacity=".9"/>` +
    sparkle(12, -38, 8, PAPER)),

  // A tiny chandelier.
  fullHouse: ink(
    glow("hc-glow-fullhouse", 0, -6, 48, "#ffd27a", 0.5) +
    tube("M0 -48 V-30", METAL_D, 3) +
    tube("M-6 2 C-16 18 -34 16 -34 -2", BRASS, 5) + tube("M6 2 C16 18 34 16 34 -2", BRASS, 5) +
    tube("M-4 4 C-10 10 -17 8 -17 0", BRASS, 5) + tube("M4 4 C10 10 17 8 17 0", BRASS, 5) +
    `<rect x="-38" y="-18" width="8" height="16" rx="2" fill="${PAPER}" stroke-width="3.5"/>` +
    `<rect x="30" y="-18" width="8" height="16" rx="2" fill="${PAPER}" stroke-width="3.5"/>` +
    `<rect x="-21" y="-16" width="8" height="16" rx="2" fill="${PAPER}" stroke-width="3.5"/>` +
    `<rect x="13" y="-16" width="8" height="16" rx="2" fill="${PAPER}" stroke-width="3.5"/>` +
    drop(-34, -23, 4, YEL) + drop(34, -23, 4, YEL) + drop(-17, -21, 4, YEL) + drop(17, -21, 4, YEL) +
    `<path d="M-5 -30 H5 L3 -10 C10 -8 11 4 0 8 C-11 4 -10 -8 -3 -10 Z" fill="${BRASS}"/>` +
    drop(0, 20, 5, "#bfe6f5") +
    hl(-4, -2, 2, 3)),

  // A glowing stove.
  furnace: ink(
    glow("hc-glow-furnace", 0, 10, 48, "#ff9a3a", 0.55) +
    `<rect x="-7" y="-44" width="14" height="20" fill="${METAL_D}"/>` +
    `<rect x="-11" y="-48" width="22" height="7" rx="2" fill="${METAL_D}"/>` +
    `<rect x="-26" y="30" width="10" height="11" rx="2" fill="${METAL_D}"/><rect x="16" y="30" width="10" height="11" rx="2" fill="${METAL_D}"/>` +
    `<rect x="-20" y="-28" width="40" height="10" rx="3" fill="${METAL_D}"/>` +
    `<ellipse cx="0" cy="6" rx="32" ry="28" fill="#4e6d8c"/>` +
    `<ellipse cx="0" cy="10" rx="16" ry="14" fill="#ffb03a"/>` +
    `<ellipse cx="0" cy="13" rx="10" ry="8" fill="#ffe27a" stroke="none"/>` +
    `<path d="M-6 -3 V23 M6 -3 V23" fill="none" stroke-width="4"/>` +
    `<ellipse cx="0" cy="10" rx="16" ry="14" fill="none"/>` +
    `<circle cx="-24" cy="-36" r="3" fill="${YEL}" stroke-width="2.5"/><circle cx="20" cy="-40" r="2.5" fill="${YEL}" stroke-width="2.5"/>` +
    hl(-19, -6, 4, 7, 30)),
};

// ------------------------------------------------------------------ map stops

export const STOP_ICONS: Record<StopKind, string> = {
  // Raiders: a pirate flag (never a ship: our own ship is a ship).
  combat: ink(pirateFlag()),

  // A cluster of asteroids.
  hazard: ink(
    motion("M30 6 L44 2") + motion("M-40 -20 L-46 -26") +
    `<path d="${blob(-8, 6, [27, 30, 25, 29, 26, 31, 24, 28])}" fill="#a88f7a"/>` +
    `<ellipse cx="-17" cy="-2" rx="7" ry="6" fill="#7a6556" stroke="none"/>` +
    `<ellipse cx="2" cy="17" rx="5" ry="4.5" fill="#7a6556" stroke="none"/>` +
    `<ellipse cx="5" cy="-9" rx="4" ry="3.5" fill="#7a6556" stroke="none"/>` +
    `<path d="${blob(26, -24, [15, 17, 13, 16, 14, 13])}" fill="#9a8271"/>` +
    `<ellipse cx="23" cy="-25" rx="4" ry="3.5" fill="#7a6556" stroke="none"/>` +
    `<path d="${blob(27, 28, [10, 11, 9, 11, 9])}" fill="#9a8271"/>` +
    `<path d="${blob(-33, -32, [7, 8, 6, 7, 6])}" fill="#9a8271"/>` +
    hl(-22, -14, 6, 3, -30) + hl(20, -32, 3.5, 2, -30)),

  // A cute round alien face with one antenna.
  ferry: ink(alienHead(ALIEN, false)),

  // A space station / dock ring with a lit window.
  port: ink(
    tube("M0 -30 V30 M-30 0 H30", METAL_D, 4) +
    `<circle r="30" fill="none" stroke-width="17"/><circle r="30" fill="none" stroke="${METAL}" stroke-width="8"/>` +
    [[21.2, 21.2], [-21.2, 21.2], [21.2, -21.2], [-21.2, -21.2]].map(([x, y]) =>
      `<circle cx="${x}" cy="${y}" r="3.5" fill="${YEL}" stroke-width="2.5"/>`).join("") +
    tube("M0 -38 V-42", METAL_D, 3) + `<circle cx="0" cy="-44" r="5" fill="${RED}" stroke-width="3.5"/>` +
    glow("hc-glow-port", 0, 0, 24, "#ffd27a", 0.7) +
    `<circle r="13" fill="${STEEL}"/>` +
    `<circle r="7" fill="${YEL}" stroke-width="3.5"/>` +
    hl(-3, -3, 2, 1.5) + hl(-20, -16, 2, 4, 50)),

  // The boss: the Lantern Moth, in her own colors (cream fur, tan and pink wings, gold eyespots,
  // soft feather antennae, glowing eyes and the lantern at her tail).
  boss: ink(
    `<g>` +
    `<path d="M-4 -12 C-14 -36 -38 -46 -46 -32 C-52 -18 -32 -2 -6 2 Z" fill="#e6d2ac"/>` +
    `<path d="M-6 2 C-26 4 -42 20 -34 34 C-28 44 -10 36 -4 16 Z" fill="#e8b4cc"/>` +
    `<circle cx="-30" cy="-20" r="9" fill="${YEL}"/><circle cx="-30" cy="-20" r="4.5" fill="#5a3a6a" stroke="none"/><circle cx="-30" cy="-20" r="1.8" fill="${PAPER}" stroke="none"/>` +
    `<circle cx="-22" cy="24" r="6" fill="${YEL}" stroke-width="3.5"/><circle cx="-22" cy="24" r="2.6" fill="#5a3a6a" stroke="none"/>` +
    `<path d="M-40 -32 C-34 -28 -28 -28 -22 -34" fill="none" stroke="#b89a70" stroke-width="2.5"/>` +
    `<path d="M-4 -29 C-8 -40 -18 -48 -28 -46 C-22 -40 -12 -34 -4 -29 Z" fill="#f6ead0" stroke-width="3.5"/>` +
    `</g><g transform="scale(-1 1)">` +
    `<path d="M-4 -12 C-14 -36 -38 -46 -46 -32 C-52 -18 -32 -2 -6 2 Z" fill="#e6d2ac"/>` +
    `<path d="M-6 2 C-26 4 -42 20 -34 34 C-28 44 -10 36 -4 16 Z" fill="#e8b4cc"/>` +
    `<circle cx="-30" cy="-20" r="9" fill="${YEL}"/><circle cx="-30" cy="-20" r="4.5" fill="#5a3a6a" stroke="none"/><circle cx="-30" cy="-20" r="1.8" fill="${PAPER}" stroke="none"/>` +
    `<circle cx="-22" cy="24" r="6" fill="${YEL}" stroke-width="3.5"/><circle cx="-22" cy="24" r="2.6" fill="#5a3a6a" stroke="none"/>` +
    `<path d="M-40 -32 C-34 -28 -28 -28 -22 -34" fill="none" stroke="#b89a70" stroke-width="2.5"/>` +
    `<path d="M-4 -29 C-8 -40 -18 -48 -28 -46 C-22 -40 -12 -34 -4 -29 Z" fill="#f6ead0" stroke-width="3.5"/>` +
    `</g>` +
    glow("hc-glow-lantern", 0, 30, 16, "#ffc870", 0.9) +
    `<ellipse cx="0" cy="8" rx="9" ry="25" fill="#f0e2c4"/>` +
    `<path d="M-8 8 H8 M-7 18 H7" fill="none" stroke="#b89a70" stroke-width="3"/>` +
    `<circle cx="0" cy="29" r="5" fill="#ffe2a0" stroke-width="3"/>` +
    `<circle cx="0" cy="-20" r="11" fill="#f0e2c4"/>` +
    glow("hc-glow-moth", 0, -21, 20, "#ffb030", 0.65) +
    `<circle cx="-5" cy="-21" r="4.8" fill="#ffc040" stroke-width="3"/><circle cx="5" cy="-21" r="4.8" fill="#ffc040" stroke-width="3"/>` +
    `<circle cx="-5" cy="-21" r="1.8" fill="${INK}" stroke="none"/><circle cx="5" cy="-21" r="1.8" fill="${INK}" stroke="none"/>`),
};

// ------------------------------------------------------------------ places in a star system (rules v2)

/** A ringed planet, tilted. */
const ringedPlanet = (body: string, band: string, ring: string) =>
  `<path d="M-46 14 C-40 26 40 6 46 -14" fill="none" stroke-width="13"/>` +
  `<circle r="27" fill="${body}"/>` +
  `<path d="M-25 -8 C-10 -2 12 -4 26 -10" fill="none" stroke="${band}" stroke-width="6" stroke-linecap="round"/>` +
  `<path d="M-22 12 C-8 16 10 14 22 8" fill="none" stroke="${band}" stroke-width="4" stroke-linecap="round"/>` +
  `<circle r="27" fill="none"/>` +
  `<path d="M-46 14 C-40 26 40 6 46 -14" fill="none" stroke="${ring}" stroke-width="5" stroke-linecap="round"/>` +
  `<path d="M-27 4 C-46 10 -48 18 -46 14" fill="none" stroke-width="4.5"/>` +
  hl(-11, -14, 6, 3.5, -30);

/** A soft nebula swirl in two colors. */
const nebula = () =>
  `<path d="${blob(0, 2, [30, 36, 28, 38, 30, 34, 27, 36])}" fill="#7a4fb8" stroke-width="4"/>` +
  `<path d="${blob(4, 0, [20, 24, 18, 25, 19, 23])}" fill="#3fbfb0" stroke="none" fill-opacity=".9"/>` +
  `<path d="M-14 6 C-14 -10 12 -12 12 2 C12 12 -2 12 -2 4" fill="none" stroke="${PAPER}" stroke-width="4" stroke-linecap="round"/>` +
  sparkle(26, -26, 8, PAPER) + sparkle(-30, 22, 6, "#ffd8ff");

/** Icons for the places you can visit (edge markers, the system ring). Same style as the rest. */
export const PLACE_ICONS: Record<"cloud" | "rock" | "pod" | "trader" | "comet" | "whale" | "pirates" | "nebula" | "planet", string> = {
  // A scrap cloud: nuts and a bent plate tumbling, with glints.
  cloud: ink(
    `<path d="M-38 -2 L-14 -14 L-6 4 L-28 18 Z" fill="${STEEL}"/>` +
    `<circle cx="-22" cy="4" r="3" fill="${METAL}" stroke-width="2.5"/>` +
    hexNut(16, -16, 17, BRASS, 4) + hexNut(18, 24, 12, BRASS, 3.5) + hexNut(-16, 32, 9, "#ffcf5a", 3) +
    sparkle(-34, -32, 9, PAPER) + sparkle(40, 2, 7, YEL)),
  // An ore rock with gold crystals.
  rock: ink(
    `<path d="${blob(-2, 4, [34, 38, 31, 36, 33, 39, 30, 35])}" fill="#a88f7a"/>` +
    `<ellipse cx="-16" cy="16" rx="7" ry="6" fill="#7a6556" stroke="none"/>` +
    `<ellipse cx="14" cy="22" rx="5" ry="4" fill="#7a6556" stroke="none"/>` +
    `<polygon points="-4,-30 6,-14 -2,-2 -12,-14" fill="${YEL}" stroke-width="3.5"/>` +
    `<polygon points="14,-12 26,-6 22,8 10,2" fill="#ffcf5a" stroke-width="3.5"/>` +
    `<polygon points="-26,-8 -18,-2 -22,8 -32,2" fill="${YEL}" stroke-width="3"/>` +
    hl(-22, -16, 5, 2.5, -30)),
  // A distress pod: a capsule with a lit window, a little alien inside, and a beacon calling.
  pod: ink(
    motion("M-26 -40 C-34 -32 -36 -24 -36 -18") + motion("M26 -40 C34 -32 36 -24 36 -18") +
    `<rect x="-26" y="-20" width="52" height="58" rx="24" fill="#e8dcc0"/>` +
    `<path d="M-26 22 H26" fill="none" stroke-width="3.5"/>` +
    `<circle cx="0" cy="2" r="14" fill="${GLASS}"/>` +
    `<circle cx="-4" cy="2" r="3" fill="${INK}" stroke="none"/><circle cx="5" cy="2" r="3" fill="${INK}" stroke="none"/>` +
    `<rect x="-5" y="-34" width="10" height="14" rx="3" fill="${METAL_D}"/>` +
    `<circle cx="0" cy="-38" r="8" fill="${RED}"/>` + hl(-2, -41, 2.5, 1.5) + hl(-16, -4, 3, 7)),
  // A trader: a little round shop with a striped awning and a lit nut sign.
  trader: ink(
    `<ellipse cx="0" cy="30" rx="42" ry="11" fill="${METAL_D}"/>` +
    `<path d="M-30 28 V-2 H30 V28 Z" fill="#c98a4e"/>` +
    `<rect x="-10" y="6" width="20" height="22" rx="3" fill="#ffd27a"/>` +
    `<rect x="-26" y="4" width="11" height="11" rx="2" fill="#ffd27a"/><rect x="15" y="4" width="11" height="11" rx="2" fill="#ffd27a"/>` +
    `<path d="M-36 -2 L-30 -16 H30 L36 -2 Z" fill="${RED}"/>` +
    `<path d="M-18 -16 L-22 -2 M-6 -16 L-7 -2 M6 -16 L7 -2 M18 -16 L22 -2" stroke="${PAPER}" stroke-width="5"/>` +
    `<path d="M-36 -2 L-30 -16 H30 L36 -2 Z" fill="none"/>` +
    glow("hc-glow-trader", 0, -34, 18, "#ffd27a", 0.8) +
    hexNut(0, -34, 12, "#ffcf5a", 3.5)),
  // A comet: a bright head and a sweeping tail.
  comet: ink(
    `<path d="M-44 40 C-24 14 -4 -4 14 -14 C2 -2 -10 14 -20 26 C-12 20 0 10 20 -6 C4 12 -18 32 -44 40 Z" fill="${SKY}"/>` +
    `<path d="M-30 34 C-14 16 2 4 16 -8" fill="none" stroke="${PAPER}" stroke-width="3.5"/>` +
    glow("hc-glow-comet", 22, -20, 26, "#e8fbff", 0.9) +
    `<circle cx="22" cy="-20" r="14" fill="#eafcff"/>` + hl(17, -25, 4, 2.5, -30) +
    sparkle(-8, 30, 6, PAPER) + sparkle(-30, 6, 5, PAPER)),
  // A space whale: big, round and gentle, with glowing spots and a song.
  whale: ink(
    motion("M30 -36 C36 -42 42 -40 44 -34") + motion("M18 -42 C22 -48 28 -48 30 -44") +
    `<path d="M-44 -6 C-50 -18 -40 -28 -34 -14 C-32 -24 -24 -26 -26 -12 C-10 -30 34 -26 40 2 C44 22 20 34 -6 30 C-26 26 -34 14 -36 2 Z" fill="#4f7fd0"/>` +
    `<path d="M-6 30 C10 32 28 26 36 14 C26 18 8 20 -12 18 Z" fill="#a8d4ff" stroke-width="3.5"/>` +
    `<path d="M2 20 C4 30 -2 36 -10 38 C-8 30 -6 24 2 20 Z" fill="#3f68b0" stroke-width="3.5"/>` +
    `<circle cx="22" cy="0" r="4" fill="${INK}" stroke="none"/><circle cx="21" cy="-1.5" r="1.4" fill="#fff" stroke="none"/>` +
    `<circle cx="-4" cy="-10" r="3.5" fill="${TEAL}" stroke-width="2.5"/><circle cx="8" cy="-16" r="3" fill="${TEAL}" stroke-width="2.5"/><circle cx="-16" cy="-4" r="2.6" fill="${TEAL}" stroke-width="2.5"/>` +
    hl(4, -20, 8, 3, -10)),
  // Pirates: the flag.
  pirates: ink(pirateFlag()),
  // A nebula: a soft colored swirl.
  nebula: ink(nebula()),
  // A planet (a drop-off point).
  planet: ink(ringedPlanet("#7cc0a8", "#4f9a84", "#e8dcc0")),
};

/** What a whole system holds (the sector map's nodes). */
export const SYSTEM_ICONS: Record<"calm" | "pirate" | "nebula" | "port" | "boss", string> = {
  calm: ink(ringedPlanet("#e0b070", "#b8844a", "#f6ecd2")),
  pirate: ink(pirateFlag()),
  nebula: ink(nebula()),
  port: STOP_ICONS.port,
  boss: STOP_ICONS.boss,
};

/** What's in a box (the delivery pad, the HUD): one pictogram per placeable thing. */
export const THING_ICONS: Record<"gun" | "hatch" | "crank" | "ammo" | "snacks" | "patches" | "socket" | "lamp" | "bunk" | "arm", string> = {
  arm: ink(
    `<rect x="-34" y="26" width="44" height="16" rx="6" fill="${METAL_D}"/>` + tube("M-12 26 L-22 -14", "#f0a63c", 14) + tube("M-22 -14 L18 -32", "#f0a63c", 12) +
    `<circle cx="-22" cy="-14" r="9" fill="${METAL_D}"/><path d="M18 -32 L36 -26 M18 -32 L26 -14" stroke="${INK}" stroke-width="9" stroke-linecap="round"/><circle cx="18" cy="-32" r="8" fill="${METAL_D}"/>`),
  gun: ink(
    `<circle cx="-6" cy="10" r="24" fill="${STEEL}"/>` +
    tube("M2 2 L36 -32", METAL_D, 10) + `<circle cx="-6" cy="10" r="11" fill="${METAL_D}"/>` +
    `<rect x="-40" y="30" width="68" height="12" rx="4" fill="${METAL_D}"/>` + hl(-16, 0, 6, 3, -30)),
  hatch: ink(
    `<rect x="-36" y="-40" width="72" height="80" rx="10" fill="${YEL}"/>` +
    `<path d="M-36 -24 L-20 -40 M-36 0 L4 -40 M-36 24 L28 -40" stroke="${INK}" stroke-width="6"/>` +
    `<circle r="24" fill="${STEEL}"/><circle r="15" fill="${GLASS}"/>` +
    `<path d="M-15 0 H15 M0 -15 V15" stroke="${METAL_D}" stroke-width="4"/>` + hl(-6, -7, 4, 2.5, -30)),
  crank: ink(
    `<rect x="-14" y="10" width="28" height="32" rx="4" fill="${METAL_D}"/>` +
    `<circle cy="-6" r="28" fill="none" stroke-width="15"/><circle cy="-6" r="28" fill="none" stroke="${METAL}" stroke-width="7"/>` +
    tube("M0 -6 L20 -26", METAL, 5) + tube("M0 -6 L-20 14", METAL, 5) + tube("M-20 -26 L20 14", METAL, 5) +
    `<circle cx="20" cy="-26" r="7" fill="${RED}"/><circle cy="-6" r="6" fill="${METAL_D}"/>`),
  ammo: ink(
    `<rect x="-38" y="-6" width="76" height="40" rx="5" fill="#6d7d42"/>` +
    `<path d="M-38 8 H38" stroke-width="3.5"/>` +
    [-22, -8, 6, 20].map((x) => `<path d="M${x - 6} -6 V-26 C${x - 6} -36 ${x + 6} -36 ${x + 6} -26 V-6 Z" fill="${BRASS}" stroke-width="3.5"/>`).join("") +
    hl(-26, 16, 6, 3)),
  snacks: ink(
    `<rect x="-36" y="-36" width="72" height="76" rx="6" fill="${WOOD}"/>` +
    `<path d="M-36 0 H36" stroke-width="4"/>` +
    `<rect x="-26" y="-24" width="24" height="16" rx="5" fill="#e8b86a"/><rect x="-26" y="-14" width="24" height="5" fill="#7ec850" stroke="none"/>` +
    `<rect x="4" y="-26" width="20" height="18" rx="4" fill="${PINK}"/>` +
    `<rect x="-22" y="10" width="26" height="18" rx="5" fill="#e8b86a"/><rect x="-22" y="19" width="26" height="5" fill="#c8503a" stroke="none"/>` +
    `<circle cx="18" cy="20" r="9" fill="${ORANGE}"/>`),
  patches: ink(
    `<g transform="rotate(-14)"><rect x="-24" y="-38" width="48" height="44" rx="5" fill="${METAL}"/>` +
    [[-15, -29], [15, -29], [-15, -3], [15, -3]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.5" fill="${METAL_D}" stroke-width="2.5"/>`).join("") + `</g>` +
    `<rect x="-36" y="2" width="72" height="38" rx="6" fill="#4f6a7a"/>` + hl(-24, 12, 6, 3)),
  socket: ink(
    `<rect x="-30" y="12" width="60" height="28" rx="6" fill="${METAL_D}"/>` +
    glow("hc-glow-socket", 0, -10, 34, "#86f4ff", 0.7) +
    `<rect x="-16" y="-38" width="32" height="54" rx="14" fill="#3d424b"/>` +
    `<rect x="-17" y="-18" width="34" height="14" fill="#86f4ff"/>` +
    `<path d="M4 -32 L-6 -14 L2 -14 L-4 2" fill="none" stroke="${PAPER}" stroke-width="3.5"/>`),
  lamp: ink(
    glow("hc-glow-lamp", 0, -18, 36, "#ffd27a", 0.75) +
    tube("M0 -4 V34", METAL_D, 5) + `<ellipse cx="0" cy="38" rx="20" ry="6" fill="${METAL_D}"/>` +
    `<path d="M-22 -8 L-12 -36 H12 L22 -8 Z" fill="#e8a04a"/>` +
    `<circle cx="0" cy="-4" r="7" fill="#fff4c8" stroke-width="3"/>`),
  bunk: ink(
    `<rect x="-40" y="-26" width="80" height="58" rx="8" fill="${METAL_D}"/>` +
    `<rect x="-34" y="-20" width="68" height="46" rx="6" fill="#d24b62"/>` +
    `<rect x="-34" y="-20" width="24" height="18" rx="6" fill="${PAPER}"/>` +
    `<path d="M-6 -20 V26" stroke="#a8314a" stroke-width="4"/>` + hl(10, -10, 8, 3)),
};

// ------------------------------------------------------------------ shop

export const SHOP_ICONS: Record<"repair" | "fuel" | "reroll" | "ready", string> = {
  // A wrench crossed over a hull plate.
  repair: ink(
    `<g transform="rotate(-8)">` +
    `<rect x="-34" y="-30" width="68" height="60" rx="8" fill="${STEEL}"/>` +
    [[-24, -20], [24, -20], [-24, 20], [24, 20]].map(([x, y]) =>
      `<circle cx="${x}" cy="${y}" r="4.5" fill="${METAL}" stroke-width="3.5"/>`).join("") + `</g>` +
    `<g transform="rotate(45) scale(1.12)"><path d="${WRENCH_D}" fill="${ORANGE}" stroke-width="4"/>` +
    `<circle cx="0" cy="22" r="3" fill="${INK}" stroke="none"/></g>` +
    hl(10, -15, 2.5, 6, 45)),

  // A fuel canister.
  fuel: ink(
    tube("M-18 -26 V-38 H6 V-26", RED_D, 6) +
    tube("M14 -26 L26 -40", METAL, 7) +
    `<rect x="-28" y="-26" width="54" height="68" rx="8" fill="${RED}"/>` +
    `<path d="M-17 -14 L15 30 M15 -14 L-17 30" fill="none" stroke="${RED_D}" stroke-width="6"/>` +
    `<rect x="-22" y="-20" width="42" height="56" rx="4" fill="none" stroke="${RED_D}" stroke-width="3"/>` +
    drop(36, -24, 4.5, YEL) +
    hl(-17, -8, 3, 8)),

  // Two circular arrows.
  reroll: ink(
    tube("M-27.6 -4.9 A28 28 0 0 1 24.2 -14", POWER_COLORS.hit, 7) +
    `<polygon points="31.2,-1.9 33.3,-19.8 14.8,-8.2" fill="${POWER_COLORS.hit}"/>` +
    tube("M27.6 4.9 A28 28 0 0 1 -24.2 14", POWER_COLORS.hit, 7) +
    `<polygon points="-31.2,1.9 -33.3,19.8 -14.8,8.2" fill="${POWER_COLORS.hit}"/>`),

  // A big check mark in a green circle.
  ready: ink(checkBadge()),
};

// ------------------------------------------------------------------ the phone's big button (line icons)

/** "Step off": an arrow walking out through a doorway (a tap at a station leaves it). Used as a
 *  badge on the station's own icon (holding still burns / fires), see `stationIcon`. */
export const LEAVE_ICON = `<path d="M-4 -28 H-26 V28 H-4"/><path d="M-12 0 H26 M12 -14 L26 0 L12 14"/>`;
/** The big button at a station: the station's icon, a little smaller and up-left, with the step-off
 *  badge down-right (button action "leave"). */
export const stationIcon = (body: string) =>
  `<g transform="translate(-11 -11) scale(.74)">${body}</g><g transform="translate(22 22) scale(.5)">${LEAVE_ICON}</g>`;

export const BUTTON_ICONS: Record<ButtonIcon, string> & { leave: string } = {
  ...ICONS,
  leave: LEAVE_ICON,
  patch: `<g transform="rotate(-12)"><rect x="-28" y="-26" width="56" height="52" rx="6"/>` +
    `<circle cx="-18" cy="-16" r="3.5" class="f"/><circle cx="18" cy="-16" r="3.5" class="f"/>` +
    `<circle cx="-18" cy="16" r="3.5" class="f"/><circle cx="18" cy="16" r="3.5" class="f"/></g>`,
  snack: `<path d="M9.6 -26.3 A28 28 0 1 0 26.3 -9.6 A8 8 0 0 1 17 -16 A8 8 0 0 1 9.6 -26.3 Z"/>` +
    `<circle cx="-10" cy="-8" r="4" class="f"/><circle cx="6" cy="8" r="4" class="f"/>` +
    `<circle cx="-8" cy="14" r="4" class="f"/><circle cx="-16" cy="4" r="3" class="f"/><circle cx="14" cy="-2" r="3" class="f"/>`,
  cell: `<rect x="-17" y="-28" width="34" height="60" rx="14"/><path d="M-7 -34 H7"/>` +
    `<path d="M4 -16 L-9 4 L0 4 L-4 20 L9 0 L0 0 Z" class="f"/>`,
  cart: `<path d="M-32 -6 H32 L23 26 H-23 Z"/><path d="M-18 -6 C-18 -34 18 -34 18 -6"/>` +
    `<path d="M-10 4 V16 M0 4 V16 M10 4 V16"/>`,
  ready: `<path d="M-26 2 L-8 20 L26 -18"/>`,
  fire: `<path d="M0 32 C-18 32 -26 20 -22 6 C-18 -6 -10 -12 -7 -32 C5 -22 10 -12 8 -3 C14 -7 16 -13 16 -17 C25 -7 27 6 23 17 C19 27 10 32 0 32 Z"/>` +
    `<path d="M0 25 C-7 25 -10 19 -8 13 C-6 9 -2 6 0 0 C4 6 8 10 7 16 C6 22 4 25 0 25 Z" class="f"/>`,
  weld: `<g transform="translate(-8 8) rotate(45)"><rect x="-8" y="-4" width="16" height="36" rx="4"/>` +
    `<path d="M-4 -4 L-3 -20 H3 L4 -4"/></g>` +
    `<path d="M20 -20 L30 -30 M24 -10 L34 -10 M10 -24 L10 -34"/><circle cx="12" cy="-12" r="4" class="f"/>`,
  wrench: `<g transform="rotate(45)"><path d="${WRENCH_D}"/></g>`,
  hatch: `<circle r="30"/><circle r="19"/><rect x="-40" y="-12" width="9" height="24" rx="2"/>` +
    `<path d="M0 0 L22 -22"/><circle r="5" class="f"/><circle cx="24" cy="-24" r="6" class="f"/>`,
  none: "",
};

// ------------------------------------------------------------------ misc bits

/** A little moth, seen from above: pale (the small ones), orange, or dark and red-eyed. */
const mothlet = (w: string, w2: string, body: string, eye: string) => {
  const wing = `<path d="M4 -2 C12 -34 46 -36 46 -14 C46 4 24 8 5 5 Z" fill="${w}"/><path d="M4 5 C22 8 36 16 29 30 C22 40 8 26 4 12 Z" fill="${w2}"/>`;
  return `<g stroke="#16120e" stroke-width="5" stroke-linejoin="round">${wing}<g transform="scale(-1 1)">${wing}</g>
    <path d="M-5 -18 C-8 -28 -14 -32 -18 -32 M5 -18 C8 -28 14 -32 18 -32" fill="none" stroke-linecap="round"/><ellipse cy="4" rx="10" ry="25" fill="${body}"/></g>
    <circle cx="-6" cy="-13" r="5.5" fill="${eye}"/><circle cx="6" cy="-13" r="5.5" fill="${eye}"/>`;
};
export const MOTHLET = mothlet("#d8c8f6", "#b9a4e6", "#f3ead8", "#ff8a2a");
export const MOTHLET_BIG = mothlet("#8a5696", "#6a4078", "#3a2c48", "#ff4a2a");
/** Mother Moth's shadow: nothing but the shape. */
export const SHADOW_MOTH = `<svg viewBox="-50 -50 100 100"><g fill="#07040c"><path d="M2 -6 C10 -36 48 -44 49 -18 C49 2 24 8 4 6 Z"/><path d="M2 4 C24 8 40 20 32 36 C24 48 8 30 2 12 Z"/>
  <path d="M-2 -6 C-10 -36 -48 -44 -49 -18 C-49 2 -24 8 -4 6 Z"/><path d="M-2 4 C-24 8 -40 20 -32 36 C-24 48 -8 30 -2 12 Z"/><ellipse cy="2" rx="6" ry="24"/></g>
  <path d="M-3 -20 C-6 -32 -12 -36 -18 -36 M3 -20 C6 -32 12 -36 18 -36" fill="none" stroke="#07040c" stroke-width="2.5" stroke-linecap="round"/></svg>`;

export const MISC: Record<string, string> = {
  // A hex scrap nut (currency pip).
  nut: ink(hexNut(0, 0, 36, BRASS, 5) + hl(-14, -18, 6, 3.5, -30)),
  // A big bright nut (= 5).
  bignut: ink(hexNut(0, 2, 42, "#ffcf5a", 5) + hl(-17, -20, 7, 4, -30) + sparkle(34, -34, 11, PAPER)),
  // A tiny robot head badge.
  bot: ink(
    tube("M0 -22 V-34", METAL_D, 3) + `<circle cx="0" cy="-38" r="7" fill="#ff4a4a"/>` +
    `<rect x="-38" y="-6" width="8" height="18" rx="3" fill="${METAL_D}"/><rect x="30" y="-6" width="8" height="18" rx="3" fill="${METAL_D}"/>` +
    `<rect x="-31" y="-24" width="62" height="54" rx="11" fill="#b9c6d4"/>` +
    `<rect x="-20" y="-10" width="13" height="13" rx="3.5" fill="${GLOW}"/><rect x="7" y="-10" width="13" height="13" rx="3.5" fill="${GLOW}"/>` +
    `<path d="M-12 17 H12" fill="none" stroke-width="4.5"/>` +
    hl(-20, -17, 6, 3) + hl(-2, -40, 2, 1.5)),
  // A green check badge.
  check: ink(checkBadge()),
  // A ship hull plate with rivets.
  hull: ink(
    `<rect x="-38" y="-30" width="76" height="60" rx="8" fill="${STEEL}"/>` +
    `<path d="M-38 0 H38" fill="none" stroke-width="3.5"/>` +
    [[-27, -19], [27, -19], [-27, 19], [27, 19], [0, -19], [0, 19]].map(([x, y]) =>
      `<circle cx="${x}" cy="${y}" r="4.5" fill="${METAL}" stroke-width="3.5"/>`).join("") +
    hl(-22, -8, 8, 3)),
  // A broken ship half, sad.
  wreck: ink(
    `<path d="${blob(22, -32, [8, 9, 7, 9, 8, 7])}" fill="#9a93a3"/>` +
    `<path d="${blob(34, -42, [5, 6, 5, 6, 5])}" fill="#9a93a3"/>` +
    `<g transform="rotate(14) translate(-2 2) scale(1.08)">` +
    `<path d="M-30 -14 L-40 -34 L-24 -34 L-12 -18 Z" fill="${STEEL}"/>` +
    `<path d="M-42 2 C-42 -16 -26 -24 -4 -24 L8 -24 L2 -14 L12 -6 L4 2 L14 10 L6 22 C-20 26 -42 20 -42 2 Z" fill="#8fb0c8"/>` +
    `<circle cx="-26" cy="-4" r="3.5" fill="${INK}" stroke="none"/><circle cx="-10" cy="-4" r="3.5" fill="${INK}" stroke="none"/>` +
    `<path d="M-31 -13 L-23 -11 M-5 -13 L-13 -11" fill="none" stroke-width="3"/>` +
    `<path d="M-23 10 Q-18 5 -13 10" fill="none" stroke-width="3.5"/>` +
    drop(-4, 8, 2.5, SKY, 2.5) +
    hl(-30, -14, 5, 2.5, -10) + `</g>` +
    `<path d="M24 14 L36 6 L42 20 L34 30 L24 26 Z" fill="#8fb0c8"/>`),
  // Why the run ended: the hull at zero (a plate with an empty, red-rimmed meter under it).
  hullZero: ink(
    `<rect x="-34" y="-40" width="68" height="46" rx="8" fill="${STEEL}"/>` +
    `<path d="M-34 -17 H34" fill="none" stroke-width="3.5"/>` +
    [[-24, -31], [24, -31], [-24, -3], [24, -3]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="${METAL}" stroke-width="3"/>`).join("") +
    `<path d="M-6 -40 L2 -26 L-4 -18 L4 -6" fill="none" stroke-width="3.5"/>` +
    `<rect x="-44" y="16" width="88" height="22" rx="6" fill="#1d1924" stroke="${RED}" stroke-width="5"/>` +
    [-33, -22, -11, 0, 11, 22, 33].map((x) => `<rect x="${x - 4}" y="21" width="8" height="12" rx="2" fill="#3a3440" stroke="none"/>`).join("")),
  // The Devourer: a purple maw with teeth closing in.
  devourer: ink(
    `<path d="M-44 -6 C-40 -40 40 -40 44 -6 C30 -16 -30 -16 -44 -6 Z" fill="#6a3aa8"/>` +
    `<path d="M-44 6 C-40 40 40 40 44 6 C30 16 -30 16 -44 6 Z" fill="#6a3aa8"/>` +
    [-30, -15, 0, 15, 30].map((x) => `<path d="M${x - 6} -12 L${x} 0 L${x + 6} -12 Z" fill="${PAPER}" stroke-width="2.5"/>`).join("") +
    [-22, -8, 8, 22].map((x) => `<path d="M${x - 6} 12 L${x} 2 L${x + 6} 12 Z" fill="${PAPER}" stroke-width="2.5"/>`).join("") +
    `<circle cx="-22" cy="-26" r="4" fill="#d8b0ff" stroke="none"/><circle cx="22" cy="-26" r="4" fill="#d8b0ff" stroke="none"/>`),
  // A free pick: a gift box with a pink ribbon and a sparkle.
  gift: ink(
    `<rect x="-34" y="-12" width="68" height="48" rx="6" fill="#7cc8ff"/>` +
    `<rect x="-40" y="-26" width="80" height="18" rx="5" fill="#9ad8ff"/>` +
    `<rect x="-8" y="-26" width="16" height="62" fill="${PINK}" stroke-width="4"/>` +
    `<path d="M0 -26 C-10 -46 -34 -44 -28 -32 C-24 -26 -10 -26 0 -26 Z" fill="${PINK}"/>` +
    `<path d="M0 -26 C10 -46 34 -44 28 -32 C24 -26 10 -26 0 -26 Z" fill="${PINK}"/>` +
    hl(-26, -2, 4, 8) + sparkle(36, -38, 10, PAPER)),
  // A gold star.
  star: ink(`<polygon points="${starPts(5, 44, 20, 0, 3)}" fill="${POWER_COLORS.hit}" stroke-width="5"/>` + hl(-8, -10, 4, 7, 30)),
  // A heart.
  heart: ink(
    `<path d="M0 38 C-20 24 -42 8 -42 -12 C-42 -28 -30 -38 -18 -38 C-8 -38 -2 -32 0 -24 C2 -32 8 -38 18 -38 C30 -38 42 -28 42 -12 C42 8 20 24 0 38 Z" fill="${PINK}" stroke-width="5"/>` +
    hl(-24, -20, 7, 4.5, -40)),
  // A flame.
  flame: ink(flame(1, 0, -1) + hl(-14, 14, 3, 7, 15)),
  // A cute alien passenger.
  passenger: ink(alienHead(LILAC, true)),
  // A raider kill: a little raider with a star burst.
  kill: ink(
    `<polygon points="${starPts(10, 47, 30)}" fill="${YEL}"/>` +
    `<polygon points="${starPts(10, 34, 22)}" fill="${ORANGE}" stroke="none" transform="rotate(18)"/>` +
    `<g transform="rotate(-8) scale(.8)" stroke-width="5.6">${pirateFlag()}</g>`),
  // A lightning bolt (power).
  bolt: ink(`<path d="M10 -44 L-26 6 L-4 6 L-12 44 L26 -8 L4 -8 Z" fill="${POWER_COLORS.hit}" stroke-width="5"/>` + hl(-2, -16, 2.5, 8, 35)),
  // An hourglass.
  hourglass: ink(
    tube("M-25 -34 V34", WOOD, 4) + tube("M25 -34 V34", WOOD, 4) +
    `<path d="M-19 -32 C-19 -12 -6 -6 -6 0 C-6 6 -19 12 -19 32 H19 C19 12 6 6 6 0 C6 -6 19 -12 19 -32 Z" fill="${GLASS}"/>` +
    `<path d="M-14 -16 C-10 -9 -4 -6 0 -4 C4 -6 10 -9 14 -16 Z" fill="#f0c060" stroke="none"/>` +
    `<path d="M0 -4 V14" stroke="#f0c060" stroke-width="3"/>` +
    `<path d="M-17 30 C-14 19 -4 15 0 13 C4 15 14 19 17 30 Z" fill="#f0c060" stroke="none"/>` +
    `<path d="M-19 -32 C-19 -12 -6 -6 -6 0 C-6 6 -19 12 -19 32 H19 C19 12 6 6 6 0 C6 -6 19 -12 19 -32 Z" fill="none"/>` +
    `<rect x="-32" y="-44" width="64" height="11" rx="4" fill="${WOOD}"/>` +
    `<rect x="-32" y="33" width="64" height="11" rx="4" fill="${WOOD}"/>` +
    hl(-12, -22, 2.5, 6, -20)),
};

// ------------------------------------------------------------------ what a system is like (the fork's badges)

/** A system's condition (ConditionKind), as a badge. "clear" has none. */
export const CONDITION_ICONS: Record<"meteors" | "ionStorm" | "graveyard" | "whales" | "convoy" | "pirates", string> = {
  // A meteor: a dark rock with a fiery tail.
  meteors: ink(
    `<path d="M-44 -40 C-20 -20 -4 -6 10 4 C0 -6 -14 -26 -30 -44 Z" fill="${ORANGE}"/>` +
    `<path d="M-40 -20 C-20 -6 -6 2 6 10 C-2 2 -18 -12 -34 -26 Z" fill="${YEL}" stroke-width="3.5"/>` +
    `<path d="${blob(16, 16, [22, 25, 20, 24, 21, 26])}" fill="#6a5248"/>` +
    `<path d="M6 10 L16 18 L26 12 M14 26 L20 18" fill="none" stroke="${ORANGE}" stroke-width="3.5"/>` + hl(8, 6, 5, 2.5, -30)),
  // An ion storm: a dark cloud with a bolt.
  ionStorm: ink(
    `<path d="M-38 10 C-48 10 -48 -8 -34 -10 C-34 -28 -12 -32 -4 -20 C2 -34 28 -32 28 -14 C44 -14 44 10 30 10 Z" fill="#4a4a8a"/>` +
    `<path d="M4 2 L-10 26 L2 26 L-6 46 L16 18 L4 18 L12 2 Z" fill="${GLOW}" stroke-width="3.5"/>` + hl(-18, -14, 7, 3, -10)),
  // A graveyard: a broken hull half, cold green light.
  graveyard: ink(
    `<path d="M-42 18 L-30 -14 L6 -14 L0 -4 L10 4 L2 12 L8 18 Z" fill="#7a8088"/>` +
    `<path d="M14 -6 L40 -6 L44 18 L18 18 L24 10 L14 4 L20 -2 Z" fill="#6a7078"/>` +
    `<circle cx="-20" cy="2" r="4" fill="#8affc8" stroke-width="2.5"/><circle cx="-6" cy="2" r="4" fill="#2a3038" stroke-width="2.5"/>` +
    `<path d="M-44 28 H44" fill="none" stroke-width="3.5"/>` + sparkle(32, -28, 7, "#8affc8")),
  // A whale pod: two whales, one behind the other.
  whales: ink(
    `<path d="M-6 -22 C-2 -34 24 -36 32 -24 C38 -14 30 -4 14 -4 C2 -4 -6 -10 -6 -22 Z" fill="#3f68b0"/>` +
    `<path d="M-6 -22 C-14 -28 -18 -20 -12 -16 Z" fill="#3f68b0" stroke-width="3"/>` +
    `<path d="M-40 12 C-46 0 -36 -8 -30 4 C-28 -6 -20 -8 -22 6 C-6 -12 34 -8 38 16 C40 32 18 40 -6 36 C-24 32 -32 22 -34 14 Z" fill="#4f7fd0"/>` +
    `<circle cx="22" cy="14" r="3.5" fill="${INK}" stroke="none"/><circle cx="-4" cy="6" r="3" fill="${TEAL}" stroke-width="2.5"/><circle cx="8" cy="2" r="2.6" fill="${TEAL}" stroke-width="2.5"/>`),
  // A convoy: three cargo boxes in a line, with running lights.
  convoy: ink(
    `<rect x="-44" y="-8" width="24" height="20" rx="3" fill="${RED}"/><rect x="-12" y="-8" width="24" height="20" rx="3" fill="#3a7ab8"/><rect x="20" y="-8" width="24" height="20" rx="3" fill="#e9b43a"/>` +
    `<path d="M-20 2 H-12 M12 2 H20" fill="none" stroke-width="4"/>` +
    `<circle cx="-32" cy="-20" r="5" fill="#ffd27a" stroke-width="2.5"/><circle cx="0" cy="-20" r="5" fill="#ffd27a" stroke-width="2.5"/><circle cx="32" cy="-20" r="5" fill="#ffd27a" stroke-width="2.5"/>` +
    motion("M-40 28 H40")),
  // Pirate territory: the flag.
  pirates: ink(pirateFlag()),
};

/** A system's set-piece (SetpieceKind), as a badge. "none" has none. */
export const SETPIECE_ICONS: Record<"derelict" | "canyon" | "island" | "leviathan" | "moth", string> = {
  // A derelict: a long dead ship, broken in the middle, one cold light on.
  derelict: ink(
    `<path d="M-46 -4 L-30 -16 L-4 -16 L-8 -6 L0 2 L-6 14 L-34 14 Z" fill="#7a8088"/>` +
    `<path d="M8 -18 L40 -14 L48 0 L38 14 L6 14 L12 4 L4 -6 Z" fill="#6a7078" transform="rotate(8)"/>` +
    `<rect x="-36" y="-10" width="10" height="8" rx="2" fill="#8a5a3a" stroke-width="3"/><rect x="18" y="-8" width="10" height="8" rx="2" fill="#8a5a3a" stroke-width="3"/>` +
    `<circle cx="-18" cy="2" r="4" fill="#8affc8" stroke-width="2.5"/>` + sparkle(28, -32, 7, "#8affc8")),
  // A canyon: two rock walls and the lane between them.
  canyon: ink(
    `<path d="${blob(-30, 0, [18, 24, 20, 26, 18, 22])}" fill="#a88f7a"/>` +
    `<path d="${blob(30, 0, [20, 22, 26, 18, 24, 20])}" fill="#9a8270"/>` +
    `<path d="M0 40 V-40" fill="none" stroke="${GLOW}" stroke-width="5" stroke-dasharray="8 8"/>`),
  // An island: one big rock, the lane splitting round it.
  island: ink(
    `<path d="M0 44 C0 30 -30 24 -34 0 C-30 -24 0 -30 0 -44 M0 44 C0 30 30 24 34 0 C30 -24 0 -30 0 -44" fill="none" stroke="${GLOW}" stroke-width="5" stroke-dasharray="8 8"/>` +
    `<path d="${blob(0, 0, [20, 23, 19, 24, 21, 22])}" fill="#a88f7a"/>` + hl(-6, -8, 6, 3, -20)),
  // A leviathan: one huge whale filling the badge.
  leviathan: ink(
    `<path d="M-48 -8 C-56 -24 -42 -34 -36 -16 C-34 -30 -22 -32 -26 -14 C-6 -38 46 -32 48 4 C50 30 20 42 -8 36 C-30 32 -40 16 -42 4 Z" fill="#3a5fa8"/>` +
    `<path d="M-8 36 C12 38 34 30 44 14 C30 20 8 22 -14 20 Z" fill="#a8d4ff" stroke-width="3.5"/>` +
    `<circle cx="28" cy="2" r="4.5" fill="${INK}" stroke="none"/><circle cx="27" cy="0.5" r="1.6" fill="#fff" stroke="none"/>` +
    `<circle cx="-6" cy="-14" r="4" fill="${TEAL}" stroke-width="2.5"/><circle cx="10" cy="-20" r="3.5" fill="${TEAL}" stroke-width="2.5"/><circle cx="-20" cy="-6" r="3" fill="${TEAL}" stroke-width="2.5"/>`),
  // The Moth's system.
  moth: STOP_ICONS.boss,
};

/** A biome (sector 1's four), as a small badge. */
export const BIOME_ICONS: Record<"dustbelt" | "icefield" | "glowreef" | "emberdrift", string> = {
  dustbelt: ink(`<path d="${blob(0, 4, [30, 34, 28, 33, 30, 35, 29, 32])}" fill="#d8a86a"/>` + `<path d="M-24 0 C-8 -6 8 6 24 0 M-20 14 C-6 10 8 18 20 12" fill="none" stroke="#a8784a" stroke-width="4"/>` + hl(-12, -14, 6, 3, -20)),
  icefield: ink(`<polygon points="0,-44 14,-8 0,44 -14,-8" fill="#cff2ff"/><polygon points="-30,-20 -18,0 -30,24 -40,0" fill="#a8d8ff" stroke-width="3.5"/><polygon points="30,-20 40,0 30,24 18,0" fill="#a8d8ff" stroke-width="3.5"/>` + hl(-4, -18, 3, 8, 10)),
  glowreef: ink(`<path d="M-6 40 C-6 20 -26 10 -26 -10 C-26 -22 -16 -22 -14 -12 C-12 -4 -6 0 -4 -6 C-6 -24 2 -40 12 -34 C20 -30 12 -14 8 -4 C14 -10 26 -14 26 -2 C26 14 6 20 6 40 Z" fill="#3ab8c8"/>` + sparkle(-30, -34, 7, "#ff8ac8") + sparkle(32, -30, 6, "#9affb8")),
  emberdrift: ink(flame(1, 0, -1)),
};

// ------------------------------------------------------------------ crew portraits

const S = `stroke="${INK}"`;
/** One small thing each crew member wears, and nothing more. (Three of them are part of the helmet.) */
export type Accessory = "scarf" | "goggles" | "headphones" | "beanie" | "cap" | "glasses" | "band" | "none";
/** Their hair. Each character has their own, so it also says who they are (view/cast.ts). */
export type Hair = "crop" | "buns" | "curls" | "beard" | "bob" | "tail" | "swoop" | "braid";
/** Hair and skin colors, by hair. Shared by the 3D figures and the flat portraits. */
export const HAIR_LOOK: Record<Hair, { hair: string; skin: string }> = {
  crop: { hair: "#6a3a22", skin: "#f0c09a" },
  buns: { hair: "#40324c", skin: "#e2a878" },
  curls: { hair: "#54342a", skin: "#7a4a30" },
  beard: { hair: "#a8512a", skin: "#eab08c" },
  bob: { hair: "#3c4360", skin: "#f0caa0" },
  tail: { hair: "#e2b050", skin: "#f4c8a4" },
  swoop: { hair: "#3a2620", skin: "#b07848" },
  braid: { hair: "#4a2430", skin: "#8e5a38" },
};
export const ACC_COLOR: Record<Accessory, string> = {
  scarf: "#f6ecd2", goggles: "#e0a040", headphones: "#ff7a5c", beanie: "#e9c25a", cap: "#f0e6d0", glasses: "#b5472f", band: "#f2f0e4", none: "#f6ecd2",
};

/** A character's flat picture: head and shoulders in the spacesuit they made themselves, kept very
 *  simple (a round head, two dot eyes, one shape of hair, one idea for the helmet), the same as the 3D
 *  figure (view/person.ts). Robots get a grey helmet with a pale face plate and the same eyes as everyone. */
export function portraitSvg(color: string, acc: Accessory, robot = false, head: Hair = "crop"): string {
  const L = HAIR_LOOK[head] ?? HAIR_LOOK.crop, H = L.hair, K = L.skin, A = ACC_COLOR[acc] ?? PAPER;
  const METAL = "#c9ccc6", CLOTH = "#efe6d2";
  const p = (d: string, fill: string, w = 3.5) => `<path d="${d}" fill="${fill}" ${S} stroke-width="${w}" stroke-linejoin="round"/>`;
  const c = (x: number, y: number, r: number, fill: string, w = 3.5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${S} stroke-width="${w}"/>`;
  const line = (d: string, col: string, w: number, o = 1) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity="${o}"/>`;
  const two = (f: (s: number) => string) => f(-1) + f(1);
  const svg = (inner: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-60 -80 120 140">${inner}</svg>`;
  // The air pack behind the shoulders, the suit, the seal the helmet locks onto.
  const pack = two((s) => p(`M${s * 20} 16 H${s * 36} C${s * 44} 16 ${s * 46} 21 ${s * 46} 29 V60 H${s * 20} Z`, robot ? "#8f99a6" : CLOTH));
  const suit = p("M-45 60 C-46 38 -34 25 -14 21 H14 C34 25 46 38 45 60 Z", color, 4);
  const seal = p("M-27 19 C-18 27 18 27 27 19 L29 27 C18 37 -18 37 -29 27 Z", METAL);
  const scarf = p("M8 32 L15 57 L2 57 L0 34 Z", A) + p("M-31 16 C-18 26 18 26 31 16 C36 21 36 28 32 32 C18 41 -18 41 -32 32 C-36 28 -36 21 -31 16 Z", A);
  const neck = acc === "scarf" ? scarf : seal;
  if (robot) {
    return svg(pack + p("M-8 0 H8 V24 H-8 Z", "#7d8794", 3) + suit + neck +
      p("M-31 -20 C-31 -58 31 -58 31 -20 C31 2 18 10 0 10 C-18 10 -31 2 -31 -20 Z", "#a9b2bd", 4) +
      p("M-28 -34 C-20 -56 20 -56 28 -34 C12 -41 -12 -41 -28 -34 Z", color, 3) +
      p("M-26 -24 C-12 -30 12 -30 26 -24 C27 -10 20 -4 0 -4 C-20 -4 -27 -10 -26 -24 Z", "#e9edf0", 3) +
      two((s) => `<ellipse cx="${s * 11}" cy="-16" rx="3.8" ry="6" fill="${INK}"/>`));
  }
  // The head is a circle of 27 round (0, -18); the glass one of 41 round (0, -19).
  const cap = p("M-28 -16 C-31 -38 -17 -48 0 -48 C17 -48 31 -38 28 -16 C22 -29 12 -33 0 -33 C-12 -33 -22 -29 -28 -16 Z", H);
  const HAIR: Record<Hair, { behind?: string; front?: string }> = {
    crop: { front: p("M-28 -16 C-31 -38 -17 -48 -4 -48 L6 -54 L9 -47 C24 -45 30 -34 28 -16 C22 -29 12 -33 0 -33 C-12 -33 -22 -29 -28 -16 Z", H) },
    buns: { behind: two((s) => c(s * 20, -42, 9, H)), front: cap },
    curls: { behind: c(0, -22, 32, H) },
    beard: { front: p("M-27 -14 C-20 -5 -10 -3 0 -3 C10 -3 20 -5 27 -14 C29 3 16 12 0 12 C-16 12 -29 3 -27 -14 Z", H) },
    bob: { behind: p("M-31 -20 C-31 -58 31 -58 31 -20 V4 C31 8 28 9 25 9 H-25 C-28 9 -31 8 -31 4 Z", H), front: p("M-28 -20 C-30 -40 -16 -48 0 -48 C16 -48 30 -40 28 -20 L26 -27 C10 -31 -10 -31 -26 -27 Z", H) },
    tail: { behind: p("M14 -44 C32 -46 38 -30 34 -10 C32 -4 26 -6 26 -12 Z", H), front: cap },
    swoop: { front: p("M-28 -16 C-32 -36 -22 -44 -12 -46 C4 -58 24 -52 28 -38 C30 -32 30 -24 28 -16 C24 -28 18 -32 8 -32 C-6 -30 -20 -32 -28 -16 Z", H) },
    braid: { behind: c(27, 1, 9, H), front: cap },
  };
  const BOWL = "M0 -60 A41 41 0 1 1 0 22 A41 41 0 1 1 0 -60 Z", JAR = "M-22 -53 H22 C34 -52 38 -46 38 -37 V8 C38 18 33 22 22 22 H-22 C-33 22 -38 18 -38 8 V-37 C-38 -46 -34 -52 -22 -53 Z";
  /** What goes over the glass: each one's own idea. */
  const OVER: Record<Hair, string> = {
    crop: "",
    buns: two((s) => p(`M${s * 38} -33 C${s * 46} -33 ${s * 52} -27 ${s * 52} -18 C${s * 52} -9 ${s * 46} -3 ${s * 38} -3 C${s * 42} -13 ${s * 42} -23 ${s * 38} -33 Z`, A)),
    curls: `<circle cx="0" cy="-19" r="40" fill="none" stroke="${INK}" stroke-width="11"/><circle cx="0" cy="-19" r="40" fill="none" stroke="#c27a45" stroke-width="6"/>`,
    beard: p("M-42 -29 C-41 -72 41 -72 42 -29 C24 -38 -24 -38 -42 -29 Z", color, 4) + c(0, -51, 6.5, "#ffeaa8"),
    bob: p("M-22 -64 H22 L19 -51 H-19 Z", "#c99a62"),
    tail: two((s) => p(`M${s * 38} -14 C${s * 42} -28 ${s * 48} -38 ${s * 57} -42 C${s * 58} -26 ${s * 53} -12 ${s * 41} -8 Z`, A)),
    swoop: p("M-41 -28 C-37 -70 37 -70 41 -28 C32 -40 20 -43 0 -43 C-20 -43 -32 -40 -41 -28 Z", "#e8ad3c", 4),
    braid: c(0, -63, 7, CLOTH) + p("M-41 -34 C-38 -70 38 -70 41 -34 Z", A, 4) + p("M-43 -39 C-18 -46 18 -46 43 -39 V-28 C18 -35 -18 -35 -43 -28 Z", "#c99f3c"),
  };
  const glass = head === "bob" ? JAR : BOWL, h = HAIR[head] ?? HAIR.crop;
  const sprout = head === "bob" ? p("M44 24 C36 12 40 0 48 -4 C55 6 53 17 44 24 Z", "#6cc06a") + p("M45 28 C44 17 50 10 58 10 C59 20 54 28 45 28 Z", "#6cc06a") : "";
  const wool = p("M-32 17 C-18 26 18 26 32 17 C41 20 40 34 31 35 C18 42 -18 42 -31 35 C-40 34 -41 20 -32 17 Z", "#f3e4c2");
  return svg(pack + sprout + suit + `<path d="${glass}" fill="#a9dbe2" opacity=".3"/>` + (h.behind ?? "") + c(0, -18, 27, K, 4) + (h.front ?? "") +
    two((s) => `<ellipse cx="${s * 9.5}" cy="-17" rx="3.8" ry="6" fill="${INK}"/>`) +
    `<path d="${glass}" fill="none" stroke="#d6f1f2" stroke-width="8" opacity=".5"/><path d="${glass}" fill="none" ${S} stroke-width="4"/>` + line("M-32 -25 C-31 -35 -27 -42 -21 -47", "#ffffff", 4.5, 0.85) +
    (OVER[head] ?? "") + (head === "swoop" ? wool : neck));
}
