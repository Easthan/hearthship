// One 12-second story that the TV and every phone play from, so they always agree.
//   Dad flies the helm the whole time.
//   Mia loads ammo at the crates; when the gnawer bites the nose she runs to the gun, shoots it
//   off, and walks back.
//   Grandma works the Core station (crank, surges, jump lever): she keeps the needle green,
//   sends two surges, and pulls the lever when the jump gauge is full.
// Everything here is a pure function of the loop time tl, so any view can ask "where is X now?".

export const LOOP = 12;

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const smooth = (k: number) => { const x = clamp(k); return x * x * (3 - 2 * x); };

export type Kind = "tune" | "hit" | "delivery";
export interface Bead { at: number; kind: Kind; from: "crank" | "crates" | "creature" }

/** When each bead of power is made, and by what. */
export const BEADS: Bead[] = [
  { at: 1.0, kind: "tune", from: "crank" },
  { at: 1.6, kind: "delivery", from: "crates" },
  { at: 2.2, kind: "tune", from: "crank" },
  { at: 5.4, kind: "tune", from: "crank" },
  { at: 6.8, kind: "hit", from: "creature" },
  { at: 7.2, kind: "hit", from: "creature" },
  { at: 7.6, kind: "hit", from: "creature" },
  { at: 7.95, kind: "hit", from: "creature" },
];
export const BEAD_FLIGHT = 0.8;

/** Grandma taps the Core at these times; each surge carries every bead that has landed. */
export const SURGES = [3.0, 8.6];
export const SURGE_TIME = 1.2;

export const JUMP = { pullFrom: 10.1, pullTo: 10.7, flash: 10.8, emptied: 11.4 };

export function surgeFor(bead: Bead) {
  return SURGES.find((s) => bead.at + BEAD_FLIGHT <= s) ?? Infinity;
}

/** The jump gauge, 0..1. It leaps when a surge lands and drains after the jump. */
export function gaugeAt(tl: number) {
  const land1 = SURGES[0] + SURGE_TIME, land2 = SURGES[1] + SURGE_TIME;
  if (tl < land1) return 0;
  if (tl < land2) return 0.38;
  if (tl < JUMP.flash) return 1;
  return 1 - smooth((tl - JUMP.flash) / (JUMP.emptied - JUMP.flash));
}
export const readyAt = (tl: number) => tl >= SURGES[1] + SURGE_TIME && tl < JUMP.flash;
/** 0..1 jump flash strength. */
export function flashAt(tl: number) {
  const j = tl - JUMP.flash;
  return j < 0 || j > 0.9 ? 0 : j < 0.12 ? j / 0.12 : 1 - (j - 0.12) / 0.78;
}
/** The Devourer timer ring, 0..1 (how much of the time is used up). */
export const timerAt = (tl: number) => (tl < JUMP.flash ? 0.3 + (tl / JUMP.flash) * 0.5 : 0.3 * smooth((tl - JUMP.flash) / 1.2) + 0.8 * (1 - smooth((tl - JUMP.flash) / 1.2)));

// ------------------------------------------------------------------ the gnawer

/** Where the gnawer bites: just outside the cockpit's front-left slope, facing the hull. */
export const BITE = { x: 729, y: 237, yaw: Math.atan2(0.87, 0.49) };
const FAR = { x: 560, y: 70 }, NEAR = { x: 640, y: 170 }, GONE = { x: 520, y: 30 };
export const GNAW = { lunge: 4.3, bite: 5.0, shotFrom: 6.6, knocked: 8.0, gone: 9.8 };

export interface CreatureState { x: number; y: number; h: number; yaw: number; tumble: number; biting: number; hurtable: boolean }

export function creatureAt(tl: number, t: number): CreatureState {
  const bob = 0.4 + Math.sin(t * 1.1) * 0.12;
  const toward = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.atan2(b.x - a.x, b.y - a.y);
  if (tl < 3.2) {
    const k = smooth(tl / 3.2);
    return { x: lerp(FAR.x, NEAR.x, k), y: lerp(FAR.y, NEAR.y, k), h: bob, yaw: toward(FAR, NEAR), tumble: 0, biting: 0, hurtable: false };
  }
  if (tl < GNAW.lunge) return { x: NEAR.x + Math.sin(t * 0.8) * 4, y: NEAR.y, h: bob, yaw: toward(NEAR, BITE), tumble: 0, biting: 0, hurtable: false };
  if (tl < GNAW.bite) {
    const k = smooth((tl - GNAW.lunge) / (GNAW.bite - GNAW.lunge));
    return { x: lerp(NEAR.x, BITE.x, k), y: lerp(NEAR.y, BITE.y, k), h: lerp(bob, 0.25, k), yaw: lerp(toward(NEAR, BITE), BITE.yaw, k), tumble: 0, biting: k, hurtable: false };
  }
  if (tl < GNAW.knocked) {
    // Chewing: the body rocks into the hull and back.
    const chew = Math.max(0, Math.sin(t * 9)) * 2;
    return { x: BITE.x + 0.87 * chew, y: BITE.y + 0.49 * chew, h: 0.25, yaw: BITE.yaw, tumble: 0, biting: 1, hurtable: tl > GNAW.shotFrom };
  }
  if (tl < GNAW.gone) {
    const k = (tl - GNAW.knocked) / (GNAW.gone - GNAW.knocked);
    return { x: lerp(BITE.x, GONE.x, smooth(k)), y: lerp(BITE.y, GONE.y, smooth(k)), h: lerp(0.25, 0.7, k), yaw: BITE.yaw + k * 2, tumble: k * 7 * (1 - k * 0.5), biting: 0, hurtable: false };
  }
  const k = smooth((tl - GNAW.gone) / (LOOP - GNAW.gone));
  return { x: lerp(GONE.x, FAR.x, k), y: lerp(GONE.y, FAR.y, k), h: bob, yaw: toward(GONE, FAR), tumble: 0, biting: 0, hurtable: false };
}

// ------------------------------------------------------------------ the crew

export interface Pose { x: number; y: number; h: number; yaw: number | null; walking: boolean; working: number; carry?: boolean }

export const CRATES_SPOT = { x: 950, y: 616 };
export const STOOL = { x: 814, y: 446 };
export const GRAN_SPOT = { x: 800, y: 802 };
export const HELM_SEAT = { x: 880, y: 334 };
/** Mia's route from the crates through the (widened) bulkhead door to the gun stool. */
export const MIA_ROUTE = [CRATES_SPOT, { x: 936, y: 548 }, { x: 880, y: 520 }, { x: 880, y: 462 }, { x: 852, y: 446 }, { x: 826, y: 444 }];
/** Mia cracks a crate open (Delivery power) while holding the button. */
export const CRACK = { from: 0.8, to: 1.6 };
export const MIA = { tap: 4.6, run: 4.8, sit: 6.2, seated: 6.4, fireFrom: 6.6, fireTo: 8.0, leave: 8.4, stand: 8.6, back: 8.8, home: 10.4 };

export function along(route: { x: number; y: number }[], k: number) {
  const n = route.length - 1, f = clamp(k) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i;
  return { x: lerp(route[i].x, route[i + 1].x, u), y: lerp(route[i].y, route[i + 1].y, u) };
}

export function miaAt(tl: number): Pose {
  const end = MIA_ROUTE[MIA_ROUTE.length - 1];
  // At the crates: cracks one open, then grabs a shell box for the gun when the leech shows up.
  if (tl < MIA.run) return { ...CRATES_SPOT, h: 0.06, yaw: Math.PI / 2, walking: false, working: tl > CRACK.from && tl < CRACK.to ? 1 : 0, carry: tl > MIA.tap };
  if (tl < MIA.sit) { const p = along(MIA_ROUTE, smooth((tl - MIA.run) / (MIA.sit - MIA.run))); return { ...p, h: 0.06, yaw: null, walking: true, working: 0, carry: true }; }
  if (tl < MIA.seated) {
    const k = (tl - MIA.sit) / (MIA.seated - MIA.sit);
    return { x: lerp(end.x, STOOL.x, smooth(k)), y: lerp(end.y, STOOL.y, smooth(k)), h: 0.06 + smooth(k) * 0.38 + Math.sin(k * Math.PI) * 0.25, yaw: Math.PI, walking: false, working: 0 };
  }
  if (tl < MIA.stand) return { ...STOOL, h: 0.44, yaw: Math.PI, walking: false, working: tl > MIA.fireFrom && tl < MIA.fireTo ? 1 : 0 };
  if (tl < MIA.back) {
    const k = (tl - MIA.stand) / (MIA.back - MIA.stand);
    return { x: lerp(STOOL.x, end.x, smooth(k)), y: lerp(STOOL.y, end.y, smooth(k)), h: 0.44 - smooth(k) * 0.38 + Math.sin(k * Math.PI) * 0.25, yaw: 0, walking: false, working: 0 };
  }
  if (tl < MIA.home) { const p = along(MIA_ROUTE, 1 - smooth((tl - MIA.back) / (MIA.home - MIA.back))); return { ...p, h: 0.06, yaw: null, walking: true, working: 0 }; }
  return { ...CRATES_SPOT, h: 0.06, yaw: Math.PI / 2, walking: false, working: 0 };
}

/** Grandma at the Core station: crank, a turn to tap the Core, a turn to pull the lever. */
export function granAt(tl: number): Pose {
  // Her hands only move while her thumb is on the button (crank, surge, lever).
  const base = { ...GRAN_SPOT, h: 0.06, walking: false };
  for (const s of SURGES) if (tl > s - 0.35 && tl < s + 0.35) return { ...base, yaw: Math.PI / 2, working: tl > s - 0.3 && tl < s ? 1 : 0 };
  if (tl > JUMP.pullFrom - 0.3 && tl < JUMP.pullTo + 0.2) return { ...base, yaw: Math.atan2(LEVER_AT.x - GRAN_SPOT.x, LEVER_AT.y - GRAN_SPOT.y), working: tl > JUMP.pullFrom && tl < JUMP.pullTo ? 1 : 0 };
  return { ...base, yaw: -Math.PI / 2, working: crankingAt(tl) ? 1 : 0 };
}

/** The jump lever (kept in step with wreck.ts). */
export const LEVER_AT = { x: 806, y: 742 };

/** Grandma leans on the crank just before each Tune bead. */
export function crankingAt(tl: number) {
  return BEADS.some((b) => b.kind === "tune" && tl > b.at - 0.45 && tl < b.at);
}

/** How far the jump lever is pulled, 0..1. */
export const leverAt = (tl: number) => (tl < JUMP.pullFrom ? 0 : tl < JUMP.pullTo ? smooth((tl - JUMP.pullFrom) / (JUMP.pullTo - JUMP.pullFrom)) : tl < 11.4 ? 1 : 1 - smooth((tl - 11.4) / 0.5));

/** The engine needle drifts out of the green; Grandma drags it back each time she makes Tune power. */
export function needleAt(tl: number, t: number) {
  const tunes = BEADS.filter((b) => b.kind === "tune").map((b) => b.at);
  let last = -2;
  for (const a of tunes) if (tl >= a - 0.4) last = a;
  const since = tl - last;
  const drift = since < 0 ? 0 : since < 0.4 ? 1 - since / 0.4 : clamp((since - 0.4) / 2.5);
  return drift * 0.9 + Math.sin(t * 5) * 0.04; // radians away from the green
}

/** Is Mia's turret aiming at the gnawer right now? */
export const aimingAt = (tl: number) => tl > MIA.seated && tl < GNAW.knocked + 0.3;
export const firingAt = (tl: number) => tl > MIA.fireFrom && tl < MIA.fireTo;
