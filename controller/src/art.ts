// SVG documents for react-native-svg's SvgXml, built from the game's own pictures (art.gen.ts).
// pad.html styles its line icons with CSS classes, which SvgXml doesn't read, so the same look is
// spelled out as attributes here.
import { BUTTON_ICONS, PORTRAITS, PORTRAIT_COLOR } from "./art.gen";

export const INK = "#16120e";
export const PAPER = "#f6ecd2";
export const NIGHT = "#15121a";

export const hex = (c: number) => `#${(c >>> 0 & 0xffffff).toString(16).padStart(6, "0")}`;

/** Mixes two #rrggbb colors (k = 0: a, 1: b), like CSS color-mix. */
export function mix(a: string, b: string, k: number): string {
  const p = (s: string, i: number) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16);
  const c = [0, 1, 2].map((i) => Math.round(p(a, i) * (1 - k) + p(b, i) * k));
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/** A line icon (the big button's, or what you hold) in one color, for viewBox -60..60. */
export function lineIcon(name: string, color: string, width: number, scale = 1): string {
  const body = (BUTTON_ICONS[name] ?? (name === "none" ? "" : BUTTON_ICONS.hand)).replace(/class="f"/g, `fill="${color}"`);
  return `<svg viewBox="-60 -60 120 120"><g fill="none" stroke="${color}" stroke-width="${width}" ` +
    `stroke-linecap="round" stroke-linejoin="round" transform="scale(${scale})">${body}</g></svg>`;
}

/** The big button at a station (action "leave"): the station's icon, smaller and up-left, with a
 *  step-off badge down-right. Matches stationIcon in mockups/src/game/ui/icons.ts. */
export function stationIcon(name: string, color: string, width: number, scale = 1): string {
  const fill = (b: string) => b.replace(/class="f"/g, `fill="${color}"`);
  const body = fill(BUTTON_ICONS[name] ?? BUTTON_ICONS.hand);
  const leave = fill(BUTTON_ICONS.leave ?? `<path d="M-4 -28 H-26 V28 H-4"/><path d="M-12 0 H26 M12 -14 L26 0 L12 14"/>`);
  return `<svg viewBox="-60 -60 120 120"><g fill="none" stroke="${color}" stroke-width="${width}" ` +
    `stroke-linecap="round" stroke-linejoin="round" transform="scale(${scale})">` +
    `<g transform="translate(-11 -11) scale(.74)">${body}</g><g transform="translate(22 22) scale(.5)">${leave}</g></g></svg>`;
}

/** Your crew member: their head and accessory, in your color. */
export function portrait(color: number, acc: string, head = "round"): string {
  const svg = PORTRAITS[`${head}/${acc}`] ?? PORTRAITS[acc] ?? PORTRAITS.antenna;
  return svg.split(PORTRAIT_COLOR).join(hex(color));
}

// Small pictures of our own (the same ones pad.html draws inline).
export const SHOUT = `<svg viewBox="-20 -20 40 40"><path d="M-14 -10 H14 A4 4 0 0 1 18 -6 V6 A4 4 0 0 1 14 10 H-2 L-10 17 V10 H-14 A4 4 0 0 1 -18 6 V-6 A4 4 0 0 1 -14 -10 Z" fill="none" stroke="${PAPER}" stroke-width="3" stroke-linejoin="round"/></svg>`;
export const check = (color: string) => `<svg viewBox="-60 -60 120 120"><path d="M-34 2 L-10 26 L36 -24" fill="none" stroke="${color}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
/** Wi-Fi with a red slash: we can't hear the ship. */
export const NO_SIGNAL = `<svg viewBox="-20 -20 40 40"><path d="M-14 -2 A20 20 0 0 1 14 -2 M-8 5 A11 11 0 0 1 8 5" fill="none" stroke="${PAPER}" stroke-width="3.5" stroke-linecap="round"/><circle cy="12" r="3" fill="${PAPER}"/><path d="M-16 -16 L16 16" stroke="#e2483c" stroke-width="4" stroke-linecap="round"/></svg>`;
/** A QR code being scanned. */
export const SCAN = `<svg viewBox="-30 -30 60 60"><g fill="none" stroke="${INK}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"><path d="M-24 -12 V-24 H-12 M12 -24 H24 V-12 M24 12 V24 H12 M-12 24 H-24 V12"/></g><g fill="${INK}"><rect x="-14" y="-14" width="10" height="10" rx="1.5"/><rect x="4" y="-14" width="10" height="10" rx="1.5"/><rect x="-14" y="4" width="10" height="10" rx="1.5"/><rect x="6" y="6" width="5" height="5" rx="1"/></g></svg>`;
/** "The ship's full": eight crew in a row and a crossed-out ninth. */
export const FULL = `<svg viewBox="-130 -40 260 80">${Array.from({ length: 8 }, (_, i) =>
  `<g transform="translate(${-112 + i * 26} 6)"><path d="M-9 14 V-4 A9 10 0 0 1 9 -4 V14 Z" fill="${PAPER}" opacity=".85"/></g>`).join("")}` +
  `<g transform="translate(112 6)"><path d="M-9 14 V-4 A9 10 0 0 1 9 -4 V14 Z" fill="none" stroke="${PAPER}" stroke-width="3" stroke-dasharray="4 3"/>` +
  `<path d="M-15 -14 L15 20 M15 -14 L-15 20" stroke="#e2483c" stroke-width="5" stroke-linecap="round"/></g></svg>`;
/** A little ship sweeping the dark with its headlamp (the "can't find the ship" card). */
const twinkle = (x: number, y: number, r: number, o: number) =>
  `<path d="M${x} ${y - r} L${x + r * 0.28} ${y - r * 0.28} L${x + r} ${y} L${x + r * 0.28} ${y + r * 0.28} L${x} ${y + r} L${x - r * 0.28} ${y + r * 0.28} L${x - r} ${y} L${x - r * 0.28} ${y - r * 0.28} Z" fill="${PAPER}" opacity="${o}"/>`;
export const LOST_SHIP = `<svg viewBox="-80 -50 160 100"><defs><linearGradient id="beam" x1="0" y1="0" x2="1" y2="0">` +
  `<stop offset="0" stop-color="#ffe9a8" stop-opacity=".55"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></linearGradient></defs>` +
  `<path d="M30 -2 L80 -30 L80 26 Z" fill="url(#beam)"/>` +
  twinkle(-62, -32, 5, 0.8) + twinkle(-34, 34, 3.5, 0.5) + twinkle(56, 38, 4, 0.6) + twinkle(10, -40, 3, 0.45) +
  `<g stroke="${INK}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">` +
  `<path d="M-30 -10 L-40 -24 L-24 -24 L-14 -12 Z" fill="#7f93a8"/>` +
  `<path d="M-30 10 L-40 22 L-24 22 L-14 12 Z" fill="#7f93a8"/>` +
  `<path d="M-38 0 C-38 -14 -22 -18 0 -18 C18 -18 32 -10 34 0 C32 10 18 18 0 18 C-22 18 -38 14 -38 0 Z" fill="#8fb0c8"/>` +
  `<rect x="-46" y="-7" width="9" height="14" rx="3" fill="#5a5f6e"/>` +
  `<circle cx="6" cy="0" r="8" fill="#d4edf0"/><circle cx="30" cy="-1" r="4" fill="#ffe9a8"/></g>` +
  `<ellipse cx="-14" cy="-10" rx="8" ry="2.5" fill="#fff" opacity=".5"/></svg>`;
