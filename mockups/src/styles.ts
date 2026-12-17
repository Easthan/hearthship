// Three art directions that draw the SAME parts. A part is a list of polygons tagged with a material;
// each style decides how a material looks and how an edge, a shadow and a shade are drawn.
// That's the point of the mockups: the look comes from rules, so generated things get it for free.
import { BlurFilter, Container, FillGradient, Graphics } from "pixi.js";
import { darken, hatch, jitter, lighten, Poly, xform } from "./geom";

export type Mat =
  | "hull" | "hullAlt" | "hullDark" | "trim" | "tape" | "scorch"
  | "floor" | "floorAlt" | "floorGap" | "wall" | "rug" | "rugAlt"
  | "crate" | "crateDark" | "metal" | "metalDark" | "glass" | "screen" | "screenWarm" | "core"
  | "seat" | "pipe" | "hazard" | "cable"
  | "suitA" | "suitB" | "helmet" | "visor" | "scarf" | "boot" | "eyeWhite"
  | "creature" | "creatureDark" | "moon" | "moonDark" | "moonLight" | "mug" | "plant" | "pod";

export interface Shape {
  poly: Poly;
  mat: Mat;
  /** Height above what's under it: scales the drop shadow. 0 = no shadow. */
  lift?: number;
  /** Draw as an open line (cables, pipes) with this width. */
  line?: number;
  flat?: boolean;
  alpha?: number;
  noEdge?: boolean;
}

export type StyleId = "diorama" | "paper" | "ink";

export interface Style {
  id: StyleId;
  name: string;
  pal: Record<Mat, number>;
  space: { top: number; bottom: number; nebula: number; nebulaAlpha: number; star: number };
  ambient: number;
  devourer: number;
  font: string;
  fontWeight: "400" | "600" | "800";
  num: { fill: number; stroke: number; glow: number; strokeWidth: number };
  ui: { plate: number; plateAlpha: number; edge: number; dim: number; accent: number; warn: number };
  ink: number;
  limb: number;
  grain: number;
  shadow: { dx: number; dy: number; blur: number; alpha: number; color: number };
}

const basePal: Record<Mat, number> = {
  hull: 0x8a909b, hullAlt: 0x9c7656, hullDark: 0x474c57, trim: 0xd3cbb9, tape: 0xdccb98, scorch: 0x2a2624,
  floor: 0x60636c, floorAlt: 0x6e6158, floorGap: 0x34363d, wall: 0x7a7f89, rug: 0xa2483a, rugAlt: 0xe0b45c,
  crate: 0xb88247, crateDark: 0x7d5530, metal: 0xaab1ba, metalDark: 0x3d424b, glass: 0x7fb6c9, screen: 0x66f2d8,
  screenWarm: 0xffb85c, core: 0x86f4ff, seat: 0x93402f, pipe: 0x97704f, hazard: 0xe9b43a, cable: 0x2f2d2b,
  suitA: 0xe57a36, suitB: 0x2fb3a5, helmet: 0xd8d0c0, visor: 0x26374a, scarf: 0xe2506c, boot: 0x3a3330, eyeWhite: 0xfdfaf0,
  creature: 0x6e5b84, creatureDark: 0x3b2f4c, moon: 0xb8b1a2, moonDark: 0x7e776c, moonLight: 0xd9d2c3,
  mug: 0xe2d8c6, plant: 0x5d9a4b, pod: 0xc9a35e,
};

export const STYLES: Record<StyleId, Style> = {
  diorama: {
    id: "diorama", name: "Lit diorama",
    pal: { ...basePal },
    space: { top: 0x070a16, bottom: 0x12172b, nebula: 0x3b4b8a, nebulaAlpha: 0.22, star: 0xdfe7ff },
    ambient: 0x242a40, devourer: 0x020106,
    font: "Fredoka", fontWeight: "600",
    num: { fill: 0xfff3da, stroke: 0x2a1a10, glow: 0xffa64a, strokeWidth: 6 },
    ui: { plate: 0x0d1222, plateAlpha: 0.72, edge: 0x8fa3d6, dim: 0x6f7896, accent: 0xffb24d, warn: 0x9d6bff },
    ink: 0x15161c, limb: 0x2b2236, grain: 0.0,
    shadow: { dx: 7, dy: 12, blur: 7, alpha: 0.55, color: 0x05060c },
  },
  paper: {
    id: "paper", name: "Cut paper",
    pal: {
      ...basePal,
      hull: 0x9fb0bb, hullAlt: 0xd28f5c, hullDark: 0x56606f, trim: 0xf1e6cf, tape: 0xf0dc9a,
      floor: 0x6c7a8e, floorAlt: 0x8a7a6c, floorGap: 0x3f4756, wall: 0x8796a6, rug: 0xd2553e, rugAlt: 0xf3c25b,
      crate: 0xdda15a, crateDark: 0xa06c36, metal: 0xc4ccd3, metalDark: 0x4a5463, glass: 0x8fd0de,
      seat: 0xc24d3b, pipe: 0xb98559, suitA: 0xf58a3a, suitB: 0x37c2b0, scarf: 0xf2607a, creature: 0x7f6ba6, creatureDark: 0x4a3c6b,
      moon: 0xe9dfcc, moonDark: 0xc7b9a2, moonLight: 0xf8f1e3, pod: 0xe6b462,
    },
    space: { top: 0x141b36, bottom: 0x1f2a4d, nebula: 0x5b6fb8, nebulaAlpha: 0.18, star: 0xfff7e0 },
    ambient: 0x4a5374, devourer: 0x07050d,
    font: "Baloo 2", fontWeight: "800",
    num: { fill: 0xfffaf0, stroke: 0x1d2440, glow: 0xffc85a, strokeWidth: 8 },
    ui: { plate: 0xf3ead6, plateAlpha: 1, edge: 0xc9b894, dim: 0x9a8c70, accent: 0xe8643c, warn: 0x6b4fb8 },
    ink: 0x1d2440, limb: 0x2f2645, grain: 0.32,
    shadow: { dx: 5, dy: 8, blur: 3, alpha: 0.5, color: 0x0a0c18 },
  },
  ink: {
    id: "ink", name: "Inked storybook",
    pal: {
      ...basePal,
      hull: 0xa8a497, hullAlt: 0xb27c58, hullDark: 0x5d5a55, trim: 0xe8dfc8, tape: 0xe6d39a,
      floor: 0x7d786f, floorAlt: 0x8e7a66, floorGap: 0x4a4640, wall: 0x96918a, rug: 0xa84a3a, rugAlt: 0xd9ae56,
      crate: 0xc58c4e, crateDark: 0x8a5d33, metal: 0xbdb9ae, metalDark: 0x4f4d4a, glass: 0x8cb9c0,
      seat: 0x9e4234, suitA: 0xd9773b, suitB: 0x3ca596, scarf: 0xd24b62, creature: 0x6f6280, creatureDark: 0x403752,
      moon: 0xcfc5b0, moonDark: 0x9e9480, moonLight: 0xe8dfca,
    },
    space: { top: 0x0b0a12, bottom: 0x16141f, nebula: 0x4a3f6e, nebulaAlpha: 0.25, star: 0xf3ead0 },
    ambient: 0x3a3747, devourer: 0x030205,
    font: "IM Fell English SC", fontWeight: "400",
    num: { fill: 0xf6ecd2, stroke: 0x15110c, glow: 0x7ff0ff, strokeWidth: 7 },
    ui: { plate: 0x15121a, plateAlpha: 0.9, edge: 0xe8dcc0, dim: 0x8f8574, accent: 0x7ff0ff, warn: 0xb07cff },
    ink: 0x16120e, limb: 0x16120e, grain: 0.2,
    shadow: { dx: 6, dy: 9, blur: 0, alpha: 0.35, color: 0x0b0908 },
  },
};

const DARK_MATS = new Set<Mat>(["hullDark", "metalDark", "creatureDark", "floorGap", "moonDark", "crateDark", "visor"]);

let seedCounter = 1;

/** Draw a list of shapes in a style. Returns one container: its own drop shadows, then the shapes. */
export function drawShapes(style: Style, shapes: Shape[], opts: { seed?: number; shadows?: boolean } = {}): Container {
  let seed = opts.seed ?? seedCounter++ * 7919;
  const root = new Container();
  const shadow = new Graphics();
  const g = new Graphics();
  const fx = new Graphics();
  const S = style.shadow;

  for (const sh of shapes) {
    const base = style.pal[sh.mat];
    const alpha = sh.alpha ?? 1;
    const lift = sh.lift ?? 0;
    seed += 13;

    if (sh.line) {
      let p = sh.poly;
      if (style.id !== "diorama") p = jitter(p, style.id === "ink" ? 1.2 : 0.8, seed, 10, false);
      const path = (gr: Graphics, pts: Poly, dx = 0, dy = 0) => {
        gr.moveTo(pts[0] + dx, pts[1] + dy);
        for (let i = 2; i < pts.length; i += 2) gr.lineTo(pts[i] + dx, pts[i + 1] + dy);
      };
      if (opts.shadows !== false && lift > 0) {
        path(shadow, p, S.dx * lift, S.dy * lift);
        shadow.stroke({ width: sh.line, color: S.color, alpha: S.alpha, cap: "round", join: "round" });
      }
      if (style.id === "ink") {
        path(g, p); g.stroke({ width: sh.line + 3.5, color: style.ink, alpha, cap: "round", join: "round" });
      }
      path(g, p); g.stroke({ width: sh.line, color: base, alpha, cap: "round", join: "round" });
      if (style.id === "diorama") {
        path(g, p, -sh.line * 0.18, -sh.line * 0.22);
        g.stroke({ width: Math.max(1, sh.line * 0.3), color: lighten(base, 0.35), alpha: 0.55 * alpha, cap: "round" });
      }
      continue;
    }

    let p = sh.poly;
    if (style.id === "paper") p = jitter(p, 0.9, seed, 9);
    if (style.id === "ink") p = jitter(p, 1.1, seed, 11);

    if (opts.shadows !== false && lift > 0) {
      shadow.poly(xform(p, S.dx * lift, S.dy * lift)).fill({ color: S.color, alpha: S.alpha });
    }

    // Fill
    if (style.id === "diorama" && !sh.flat) {
      const grad = new FillGradient({
        type: "linear", start: { x: 0, y: 0 }, end: { x: 0.35, y: 1 }, textureSpace: "local",
        colorStops: [
          { offset: 0, color: lighten(base, 0.16) },
          { offset: 0.55, color: base },
          { offset: 1, color: darken(base, 0.28) },
        ],
      });
      g.poly(p).fill({ fill: grad, alpha });
    } else {
      g.poly(p).fill({ color: base, alpha });
    }

    if (sh.noEdge) continue;

    if (style.id === "diorama") {
      // Soft contour, then a top-left highlight that reads as a bevel under light.
      g.poly(p).stroke({ width: 1.8, color: darken(base, 0.55), alpha: 0.6 * alpha, join: "round" });
      if (!sh.flat) {
        const k = 0.6 + Math.min(1.4, lift);
        g.poly(xform(p, 1.1 * k, 1.5 * k)).stroke({ width: 1.6 * k, color: darken(base, 0.35), alpha: 0.35 * alpha, join: "round" });
        g.poly(xform(p, -1.0 * k, -1.4 * k)).stroke({ width: 1.4 * k, color: lighten(base, 0.5), alpha: 0.5 * alpha, join: "round" });
      }
    } else if (style.id === "paper") {
      // Cut edge catching the light, and a faint fibre-darker inner tone.
      g.poly(p).stroke({ width: 1.4, color: lighten(base, 0.4), alpha: 0.7 * alpha, join: "round" });
      g.poly(jitter(sh.poly, 2.2, seed + 3, 16)).fill({ color: darken(base, 0.06), alpha: 0.25 * alpha });
    } else {
      // Watercolor bleed, hatching in the darks, then a confident ink line with a looser second pass.
      g.poly(jitter(sh.poly, 3.2, seed + 5, 14)).fill({ color: darken(base, 0.14), alpha: 0.28 * alpha });
      if (DARK_MATS.has(sh.mat) || lift >= 1.2) {
        for (const s of hatch(p, 7, 0.78)) fx.moveTo(s[0], s[1]).lineTo(s[2], s[3]);
        fx.stroke({ width: 1.3, color: style.ink, alpha: 0.32 * alpha, cap: "round" });
      }
      g.poly(p).stroke({ width: 3.2, color: style.ink, alpha: 0.95 * alpha, join: "round" });
      g.poly(jitter(sh.poly, 1.6, seed + 9, 18)).stroke({ width: 1, color: style.ink, alpha: 0.45 * alpha, join: "round" });
    }
  }

  if (S.blur > 0) shadow.filters = [new BlurFilter({ strength: S.blur, quality: 3 })];
  root.addChild(shadow, g, fx);
  return root;
}
