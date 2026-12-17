// Controller icons and the player portrait: plain SVG, shared by the mockup and the real phone page
// (so the phone never has to load any 3D code).
const hex = (c: number) => `#${c.toString(16).padStart(6, "0")}`;

export type Icon = "hand" | "crate" | "gun" | "wheel" | "crank" | "bolt" | "lever" | "shells";
export const ICONS: Record<Icon, string> = {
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
export function portrait(color: number, acc: "antenna" | "scarf" | "beanie") {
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
