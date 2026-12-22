// Procedural planets (design §9.1): one per stop, built from a seed out of hand-made parts under
// hand-made rules (§9.8). Types: banded gas giants with storms, cratered rocky moons, cracked ice
// worlds, ringed planets, a lava world with glowing cracks, a cozy blue-green world with clouds,
// and (in the Glass Expanse) a faceted crystal world. Companions: a round moon, a little cubed
// moon, or a twin. Ports wear an orbital ring station; the boss gets a dark, gold-rimmed world.
// Everything is toon-shaded and on layer 0, so the ink pass outlines it like the ship.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { glow, toonGradient } from "../../three/kit";
import { type BiomeLook, type PlanetType, pickWeighted, rng } from "./biomes";

export type PlanetLook = PlanetType | "dusk";

export interface PlanetSpec {
  type: PlanetLook;
  seed: number;
  /** base, light, dark, accent */
  pal: number[];
  rings: boolean;
  companion: "none" | "moon" | "cube" | "twin";
  storm: boolean;
  clouds: boolean;
  lights: boolean;
  station: boolean;
  /** Roll in the picture plane, and how far the pole leans toward the camera (radians). */
  roll: number;
  lean: number;
  spin: number;
}

const hex = (c: number) => `#${c.toString(16).padStart(6, "0")}`;
const mixHex = (a: number, b: number, k: number) => new THREE.Color(a).lerp(new THREE.Color(b), k).getHex();

/** What planet a seed grows in a biome. `kind`: "scenery" (anything the biome grows), "moon"
 *  (small, rocky or icy), "dream" (the soft cozy world the crew dream of), "dusk" (a dark world). */
export function planetSpec(seed: number, kind: "scenery" | "moon" | "dream" | "dusk", biome: BiomeLook): PlanetSpec {
  const r = rng(Math.floor(seed) ^ 0x5bd1e995);
  let type: PlanetLook = pickWeighted(biome.planets, r());
  if (kind === "moon") type = biome.planets.ice ? (r() < 0.5 ? "ice" : "rocky") : biome.planets.lava && r() < 0.3 ? "lava" : "rocky";
  if (kind === "dream") type = "gas"; // soft pastel bands, a gold ring, a warm glow
  if (kind === "dusk") type = "dusk";
  const pal = kind === "dream" ? [0xf4b8c8, 0xfde4c8, 0xd8a8d8, 0xfff4d8] : biome.palettes[Math.floor(r() * biome.palettes.length)];
  const rings = kind === "dream" || type === "ringed" || (type === "ice" && r() < 0.3) || (type === "crystal" && r() < 0.35);
  const cr = r();
  const companion: PlanetSpec["companion"] = kind === "moon" ? "none" : type === "dusk" ? "moon" : cr < 0.35 ? "none" : cr < 0.65 ? "moon" : cr < 0.85 ? "cube" : "twin";
  return {
    type, seed: Math.floor(r() * 1e9), pal, rings, companion,
    storm: kind !== "dream" && (type === "gas" || type === "ringed") ? r() < 0.8 : false,
    clouds: type === "cozy",
    lights: type === "cozy" && r() < 0.5,
    station: false,
    roll: (r() - 0.5) * 0.9,
    lean: rings ? 0.35 + r() * 0.25 : 0.15 + r() * 0.3,
    spin: (0.02 + r() * 0.04) * (r() < 0.5 ? -1 : 1),
  };
}

// ------------------------------------------------------------------ painting the surfaces

const TW = 512, TH = 256;
/** Painted at 512x256 in logical units, stored at twice that so big planets stay crisp. */
function canvas(w = TW, h = TH) {
  const c = document.createElement("canvas");
  c.width = w * 2; c.height = h * 2;
  const g = c.getContext("2d")!;
  g.scale(2, 2);
  return { c, g };
}

/** Storybook day and night for things far out in space (planets, moons, distant props): lit by
 *  their own fixed sun (upper left of the picture, a little toward us) instead of the ship's lamps,
 *  so every one reads the same wherever it sits. Three hard steps, the night side tinted cool
 *  instead of black; lights painted on the night side (cities, lava, lanterns) keep glowing. */
export interface ShadeOpts {
  /** Its air: a soft bright rim on the day side, in this colour. */
  air?: number;
  /** Its rings' reach (planet radii): they throw a shadow band across the ball. */
  rings?: [number, number];
  /** This IS a ring: fine bands, and the planet's shadow falls across it. */
  isRing?: boolean;
}
export function storybookShade(m: THREE.MeshToonMaterial, night = 0x3a3458, o: ShadeOpts = {}) {
  const nc = new THREE.Color(night);
  const kind = `storybookShade|${o.air !== undefined ? "air" : ""}|${o.rings ? "rings" : ""}|${o.isRing ? "ring" : ""}`;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = { value: nc };
    sh.uniforms.uAir = { value: new THREE.Color(o.air ?? 0) };
    sh.uniforms.uRings = { value: new THREE.Vector2(...(o.rings ?? [0, 0])) };
    sh.vertexShader = sh.vertexShader
      .replace("void main() {", "varying vec3 vRel;\nvarying vec3 vPole;\nvoid main() {")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
      vRel = mat3(modelViewMatrix) * position / length(modelViewMatrix[0].xyz);
      vPole = mat3(modelViewMatrix) * vec3(0.0, 1.0, 0.0);`);
    sh.fragmentShader = sh.fragmentShader
      .replace("void main() {", `uniform vec3 uNight;
      uniform vec3 uAir;
      uniform vec2 uRings;
      varying vec3 vRel;
      varying vec3 vPole;
      float ringNoise(float x) { float i = floor(x), f = fract(x); vec2 h = fract(sin(vec2(i, i + 1.0) * 91.7) * 4375.5); return mix(h.x, h.y, f * f * (3.0 - 2.0 * f)); }
      void main() {`)
      .replace("#include <opaque_fragment>", `{
        vec3 sun = normalize(vec3(-0.72, 0.5, 0.42));
        float sd = dot(normalize(normal), sun);
        ${o.isRing ? `
        // Fine bands of ice and dust, a few thin gaps, and the planet's own shadow lying across.
        float rr = length(vRel);
        float n = ringNoise(rr * 34.0) * 0.6 + ringNoise(rr * 95.0) * 0.4;
        float bands = 0.62 + 0.2 * smoothstep(0.36, 0.42, n) + 0.26 * smoothstep(0.58, 0.64, n);
        bands *= 1.0 - 0.7 * smoothstep(0.2, 0.14, n);
        float along = dot(vRel, sun);
        float away = length(vRel - sun * along);
        float dark = along < 0.0 ? smoothstep(1.02, 0.97, away) : 0.0;
        outgoingLight = diffuseColor.rgb * bands * mix(vec3(0.95), uNight * 0.7, dark);
        ` : `
        float day = smoothstep(-0.2, -0.15, sd);
        float full = smoothstep(0.3, 0.35, sd);
        ${o.rings ? `
        vec3 pole = normalize(vPole), at = normalize(vRel);
        float reach = -dot(at, pole) / dot(sun, pole);
        float rr = length(at + sun * reach);
        float shadow = reach > 0.0 ? smoothstep(uRings.x - 0.02, uRings.x + 0.02, rr) * smoothstep(uRings.y + 0.02, uRings.y - 0.02, rr) : 0.0;
        full *= 1.0 - shadow;
        day *= 1.0 - shadow * 0.45;` : ""}
        // The line where day turns to night runs a little warm, like a sunset.
        float dusk = smoothstep(-0.2, -0.02, sd) * smoothstep(0.24, 0.04, sd);
        vec3 shade = mix(uNight, mix(vec3(0.74), vec3(1.0), full), day);
        shade += vec3(0.1, 0.01, -0.05) * dusk;
        outgoingLight = diffuseColor.rgb * shade + totalEmissiveRadiance;
        ${o.air !== undefined ? `
        float rim = 1.0 - max(0.0, dot(normalize(normal), normalize(vViewPosition)));
        outgoingLight += uAir * smoothstep(0.5, 1.0, rim) * smoothstep(-0.35, 0.5, sd) * 0.5;` : ""}
        `}
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => kind;
}
function tex(c: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
/** Draw something at x and its copies one width left and right, so the texture wraps seamlessly. */
function wrap(draw: (dx: number) => void) { draw(0); draw(-TW); draw(TW); }
const INKC = "rgba(22,18,14,0.38)";

function blob(g: CanvasRenderingContext2D, x: number, y: number, rad: number, col: string, a: number) {
  const grd = g.createRadialGradient(x, y, 0, x, y, rad);
  grd.addColorStop(0, col); grd.addColorStop(1, "rgba(0,0,0,0)");
  g.globalAlpha = a; g.fillStyle = grd;
  wrap((dx) => { g.beginPath(); g.arc(x + dx, y, rad, 0, Math.PI * 2); g.fill(); });
  g.globalAlpha = 1;
}

function paintBands(g: CanvasRenderingContext2D, r: () => number, cols: number[], soft = false) {
  let y = 0;
  const bands: { y: number; f: number; a: number; ph: number }[] = [];
  while (y < TH) { bands.push({ y, f: 1 + Math.floor(r() * 4), a: 2 + r() * (soft ? 4 : 9), ph: r() * 6.28 }); y += 12 + r() * 34; }
  bands.forEach((b, i) => {
    const col = cols[(i + (i % 3 === 2 ? 1 : 0)) % cols.length];
    g.fillStyle = hex(i % 4 === 3 ? mixHex(col, cols[0], 0.5) : col);
    g.beginPath();
    g.moveTo(0, TH);
    for (let x = 0; x <= TW; x += 8) g.lineTo(x, b.y + Math.sin((x / TW) * Math.PI * 2 * b.f + b.ph) * b.a);
    g.lineTo(TW, TH); g.closePath(); g.fill();
    if (!soft && i % 2 === 1) {
      g.strokeStyle = INKC; g.lineWidth = 1.5; g.beginPath();
      for (let x = 0; x <= TW; x += 8) { const yy = b.y + Math.sin((x / TW) * Math.PI * 2 * b.f + b.ph) * b.a; if (x) g.lineTo(x, yy); else g.moveTo(x, yy); }
      g.stroke();
    }
  });
}

function paintStorm(g: CanvasRenderingContext2D, r: () => number, cols: number[]) {
  const x = r() * TW, y = TH * (0.35 + r() * 0.3), rx = 26 + r() * 30, ry = rx * (0.45 + r() * 0.15);
  const rings = [cols[2], cols[3], cols[1], cols[3]];
  wrap((dx) => {
    rings.forEach((c, i) => {
      const k = 1 - i * 0.24;
      g.fillStyle = hex(c); g.beginPath(); g.ellipse(x + dx + i * 2, y, rx * k, ry * k, 0, 0, Math.PI * 2); g.fill();
    });
    g.strokeStyle = INKC; g.lineWidth = 2; g.beginPath(); g.ellipse(x + dx, y, rx, ry, 0, 0, Math.PI * 2); g.stroke();
    // A swirl tail trailing off the storm.
    g.strokeStyle = hex(cols[1]); g.lineWidth = 4; g.lineCap = "round"; g.beginPath();
    g.ellipse(x + dx + rx * 0.6, y - ry * 0.1, rx * 1.4, ry * 1.25, 0, Math.PI * 1.1, Math.PI * 1.7); g.stroke();
  });
}

function paintCraters(g: CanvasRenderingContext2D, r: () => number, base: number, n: number) {
  const light = hex(mixHex(base, 0xffffff, 0.25)), dark = hex(mixHex(base, 0x16120e, 0.3)), floor = hex(mixHex(base, 0x16120e, 0.12));
  for (let i = 0; i < n; i++) {
    const x = r() * TW, y = 40 + r() * (TH - 80), rad = 5 + r() * r() * 30;
    const sx = 1 / Math.max(0.35, Math.sin((y / TH) * Math.PI)); // wider toward the poles (equirect)
    wrap((dx) => {
      g.fillStyle = light; g.beginPath(); g.ellipse(x + dx - rad * 0.15, y - rad * 0.15, rad * 1.08 * sx, rad, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = dark; g.beginPath(); g.ellipse(x + dx, y, rad * sx, rad * 0.94, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = floor; g.beginPath(); g.ellipse(x + dx + rad * 0.12, y + rad * 0.12, rad * 0.78 * sx, rad * 0.72, 0, 0, Math.PI * 2); g.fill();
    });
  }
}

function crackPath(g: CanvasRenderingContext2D, r: () => number, steps: number) {
  let x = r() * TW, y = 30 + r() * (TH - 60), a = r() * Math.PI * 2;
  g.beginPath(); g.moveTo(x, y);
  for (let i = 0; i < steps; i++) {
    a += (r() - 0.5) * 1.3; x += Math.cos(a) * 9; y = Math.min(TH - 20, Math.max(20, y + Math.sin(a) * 6));
    g.lineTo(x, y);
  }
}

/** A lava world's skin: dark plates of crust drifting apart, with one joined-up web of molten rock
 *  glowing between them (wide in places, hairline in others) and a few open seas of it. */
function paintLava(c: HTMLCanvasElement, em: HTMLCanvasElement, r: () => number, crust: number, hot: number) {
  const w = 512, h = 256;
  const pts = Array.from({ length: 46 }, () => { const z = r() * 2 - 1, a = r() * Math.PI * 2, k = Math.sqrt(1 - z * z); return [Math.cos(a) * k, z, Math.sin(a) * k, r()]; });
  const ph = [r() * 6, r() * 6, r() * 6];
  const layers = [c, em].map((cv) => { const s = document.createElement("canvas"); s.width = w; s.height = h; const g = s.getContext("2d")!; return { cv, s, g, d: g.createImageData(w, h) }; });
  const C = (v: number) => [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  const cr = C(crust), ho = C(hot), core = [255, 226, 150];
  for (let y = 0; y < h; y++) {
    const el = (0.5 - (y + 0.5) / h) * Math.PI, cy = Math.sin(el), k = Math.cos(el);
    for (let x = 0; x < w; x++) {
      const a = (x / w) * Math.PI * 2;
      let px = Math.cos(a) * k, py = cy, pz = Math.sin(a) * k;
      // Wander the plates' edges so they aren't straight.
      const u = Math.sin(px * 7 + ph[0]) + Math.sin(pz * 13 + py * 9 + ph[1]) * 0.5, v = Math.sin(py * 8 + ph[2]) + Math.sin(px * 15 + pz * 7 + ph[0]) * 0.5;
      px += u * 0.035; py += v * 0.035; pz += (u - v) * 0.03;
      let d1 = 9, d2 = 9, who = 0;
      for (const p of pts) {
        const d = Math.hypot(px - p[0], py - p[1], pz - p[2]);
        if (d < d1) { d2 = d1; d1 = d; who = p[3]; } else if (d < d2) d2 = d;
      }
      const wide = 0.02 + 0.035 * (0.5 + 0.5 * Math.sin(px * 4 + pz * 5 + ph[1])), sea = who < 0.07 ? 1 : 0;
      const e = sea ? 0 : (d2 - d1) / wide;
      const tone = 0.75 + who * 0.6;
      const near = Math.max(0, 1 - e / 3.2) * 0.35; // the crust glows a little beside the cracks
      const i = (y * w + x) * 4;
      for (let q = 0; q < 3; q++) {
        const m = e < 0.45 ? core[q] : ho[q];
        const melt = e < 1;
        layers[0].d.data[i + q] = melt ? m : cr[q] * tone;
        layers[1].d.data[i + q] = melt ? m * 0.9 : ho[q] * near;
      }
      layers[0].d.data[i + 3] = layers[1].d.data[i + 3] = 255;
    }
  }
  for (const l of layers) {
    l.g.putImageData(l.d, 0, 0);
    const g = l.cv.getContext("2d")!;
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    g.drawImage(l.s, 0, 0, l.cv.width, l.cv.height); g.restore();
  }
}

function paintCaps(g: CanvasRenderingContext2D, r: () => number, col: string, size: number) {
  g.fillStyle = col;
  for (const top of [true, false]) {
    const ph = r() * 6, h = size * (0.7 + r() * 0.6);
    g.beginPath(); g.moveTo(0, top ? 0 : TH);
    for (let x = 0; x <= TW; x += 8) g.lineTo(x, top ? h + Math.sin((x / TW) * Math.PI * 6 + ph) * 4 : TH - h - Math.sin((x / TW) * Math.PI * 4 + ph) * 4);
    g.lineTo(TW, top ? 0 : TH); g.closePath(); g.fill();
  }
}

function paintLand(g: CanvasRenderingContext2D, r: () => number, land: string, shore: string, n: number) {
  const centers = Array.from({ length: n }, () => [r() * TW, 50 + r() * (TH - 100), 14 + r() * 26] as const);
  for (const [pass, col] of [[1.35, shore], [1, land]] as const) {
    g.fillStyle = col;
    const rr = rng(Math.floor(centers[0][0] * 1000));
    for (const [cx, cy, s] of centers) {
      for (let k = 0; k < 7; k++) {
        const x = cx + (rr() - 0.5) * s * 3.2, y = cy + (rr() - 0.5) * s * 1.6, rad = s * (0.4 + rr() * 0.6) * (pass === 1 ? 1 : 1.12) + (pass === 1 ? 0 : 3);
        wrap((dx) => { g.beginPath(); g.ellipse(x + dx, y, rad * 1.3, rad, 0, 0, Math.PI * 2); g.fill(); });
      }
    }
  }
}

function paintLights(g: CanvasRenderingContext2D, r: () => number, n: number, col: string) {
  g.fillStyle = col;
  for (let c = 0; c < n; c++) {
    const cx = r() * TW, cy = 60 + r() * (TH - 120);
    for (let k = 0; k < 14; k++) {
      const x = cx + (r() - 0.5) * 40, y = cy + (r() - 0.5) * 18, s = 1.5 + r() * 2;
      wrap((dx) => { g.beginPath(); g.arc(x + dx, y, s, 0, Math.PI * 2); g.fill(); });
    }
  }
}

interface Surface { map: THREE.Texture; emissive?: THREE.Texture; clouds?: THREE.Texture }

function paint(spec: PlanetSpec): Surface {
  const r = rng(spec.seed);
  const [base, light, dark, accent] = spec.pal;
  const { c, g } = canvas();
  let em: HTMLCanvasElement | undefined, clouds: HTMLCanvasElement | undefined;
  switch (spec.type) {
    case "gas": case "ringed": {
      paintBands(g, r, [base, light, mixHex(base, dark, 0.5), mixHex(light, accent, 0.3)]);
      if (spec.storm) paintStorm(g, r, [base, light, dark, accent]);
      for (let i = 0; i < 10; i++) {
        const x = r() * TW, y = 30 + r() * (TH - 60);
        g.fillStyle = hex(i % 2 ? light : dark); g.globalAlpha = 0.7;
        wrap((dx) => { g.beginPath(); g.ellipse(x + dx, y, 6 + r() * 8, 2.5 + r() * 2, 0, 0, Math.PI * 2); g.fill(); });
        g.globalAlpha = 1;
      }
      break;
    }
    case "rocky": {
      g.fillStyle = hex(base); g.fillRect(0, 0, TW, TH);
      for (let i = 0; i < 26; i++) blob(g, r() * TW, r() * TH, 30 + r() * 70, hex(i % 2 ? dark : light), 0.35);
      paintCraters(g, r, base, 55);
      break;
    }
    case "ice": {
      g.fillStyle = hex(mixHex(light, 0xffffff, 0.3)); g.fillRect(0, 0, TW, TH);
      for (let i = 0; i < 18; i++) blob(g, r() * TW, r() * TH, 30 + r() * 60, hex(base), 0.4);
      g.strokeStyle = hex(mixHex(dark, base, 0.3)); g.lineCap = "round"; g.lineJoin = "round";
      for (let i = 0; i < 16; i++) { g.lineWidth = 1.5 + r() * 2.5; crackPath(g, r, 10 + Math.floor(r() * 18)); g.stroke(); }
      paintCaps(g, r, "#ffffff", 30);
      break;
    }
    case "lava": {
      const crust = mixHex(0x2c2024, dark, 0.35);
      g.fillStyle = hex(crust); g.fillRect(0, 0, TW, TH);
      for (let i = 0; i < 24; i++) blob(g, r() * TW, r() * TH, 30 + r() * 60, hex(mixHex(crust, 0x000000, 0.4)), 0.5);
      const e = canvas(); em = e.c;
      e.g.fillStyle = "#000"; e.g.fillRect(0, 0, TW, TH);
      paintLava(c, em, r, crust, mixHex(0xff7a2a, accent, 0.2));
      break;
    }
    case "cozy": {
      const ocean = mixHex(0x3a86d0, base, 0.15), land = mixHex(0x6cc070, base, 0.12), shore = mixHex(0xe8d8a0, light, 0.2);
      g.fillStyle = hex(ocean); g.fillRect(0, 0, TW, TH);
      for (let i = 0; i < 14; i++) blob(g, r() * TW, r() * TH, 30 + r() * 50, hex(mixHex(ocean, 0x2a5aa0, 0.6)), 0.5);
      paintLand(g, r, hex(land), hex(shore), 6);
      // Forests: darker green dabs on the land.
      for (let i = 0; i < 50; i++) blob(g, r() * TW, 50 + r() * (TH - 100), 6 + r() * 8, hex(mixHex(land, 0x1a4a2a, 0.45)), 0.4);
      paintCaps(g, r, "#f4f8ff", 22);
      const cl = canvas(); clouds = cl.c;
      cl.g.fillStyle = "#fff";
      for (let i = 0; i < 22; i++) {
        const x = r() * TW, y = 40 + r() * (TH - 80), len = 20 + r() * 50;
        for (let k = 0; k < 5; k++) wrap((dx) => { cl.g.beginPath(); cl.g.ellipse(x + dx + k * len * 0.22, y + Math.sin(k * 2) * 3, len * 0.22, 6 + r() * 4, 0, 0, Math.PI * 2); cl.g.fill(); });
      }
      break;
    }
    case "dusk": {
      paintBands(g, r, [0x2a1e3a, 0x34264a, 0x221830, 0x3a2a44], true);
      for (let i = 0; i < 20; i++) blob(g, r() * TW, r() * TH, 30 + r() * 50, "#120c1a", 0.5);
      break;
    }
    case "crystal": break; // faceted, colored per face instead
  }
  if (spec.lights || spec.type === "dusk") {
    if (!em) { const e = canvas(); em = e.c; e.g.fillStyle = "#000"; e.g.fillRect(0, 0, TW, TH); }
    const eg = em.getContext("2d")!;
    paintLights(eg, r, spec.type === "dusk" ? 7 : 9, spec.type === "dusk" ? "#ffc860" : "#ffd890");
  }
  return { map: tex(c), emissive: em ? tex(em) : undefined, clouds: clouds ? tex(clouds) : undefined };
}

// ------------------------------------------------------------------ shared geometry

let SPHERE: THREE.SphereGeometry | null = null;
const sphereGeo = () => (SPHERE ??= new THREE.SphereGeometry(1, 64, 40));
let CUBE: THREE.BufferGeometry | null = null;
const cubeGeo = () => (CUBE ??= new RoundedBoxGeometry(1.4, 1.4, 1.4, 3, 0.32));
let WINDOW: THREE.BoxGeometry | null = null;
const windowGeo = () => (WINDOW ??= new THREE.BoxGeometry(1, 1, 1));

function crystalGeo(r: () => number, pal: number[]) {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const pos = geo.attributes.position;
  // Push each vertex in or out a little (same amount for shared corners) for a cut-gem look.
  const bump = new Map<string, number>();
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    if (!bump.has(k)) bump.set(k, 0.9 + r() * 0.2);
    v.multiplyScalar(bump.get(k)!);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  const cols = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let f = 0; f < pos.count / 3; f++) {
    c.setHex(pal[Math.floor(r() * 3)]).lerp(new THREE.Color(0xffffff), r() * 0.3);
    for (let k = 0; k < 3; k++) cols.set([c.r, c.g, c.b], (f * 3 + k) * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}

// ------------------------------------------------------------------ the planet

/** How wide a planet's rings are, all told (planet radii). */
const RING_W = 0.62;

export class Planet {
  /** Placed by the caller (world position and size). */
  root = new THREE.Group();
  /** Turned so the planet's pole points up the screen, then rolled and leaned. */
  private tilt = new THREE.Group();
  private ball: THREE.Mesh;
  private cloudBall: THREE.Mesh | null = null;
  private orbiters: { o: THREE.Object3D; r: number; a: number; w: number; y: number }[] = [];
  private station: THREE.Group | null = null;
  private owned: { dispose(): void }[] = [];
  private mats: THREE.MeshToonMaterial[] = [];
  private halo: THREE.Sprite;
  private kids: Planet[] = [];
  private ringR = 0;

  constructor(public spec: PlanetSpec) {
    const r = rng(spec.seed ^ 0x2468);
    // The camera looks down at 56 degrees: turn the pole to point up the screen, then lean it toward
    // the camera a little (so bands curve and rings open up) and roll it in the picture plane.
    this.root.rotation.x = -THREE.MathUtils.degToRad(56) + spec.lean;
    this.tilt.rotation.z = spec.roll;
    this.root.add(this.tilt);

    let geo: THREE.BufferGeometry = sphereGeo();
    let mat: THREE.MeshToonMaterial;
    if (spec.type === "crystal") {
      geo = crystalGeo(r, spec.pal);
      this.owned.push(geo);
      mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient() }); // non-indexed: flat facets
    } else {
      const s = paint(spec);
      this.owned.push(s.map);
      mat = new THREE.MeshToonMaterial({ map: s.map, gradientMap: toonGradient() });
      if (s.emissive) {
        this.owned.push(s.emissive);
        mat.emissiveMap = s.emissive;
        mat.emissive.setHex(0xffffff);
        mat.emissiveIntensity = spec.type === "lava" ? 1.0 : 0.85;
      }
      if (s.clouds) {
        this.owned.push(s.clouds);
        const cm = new THREE.MeshToonMaterial({ color: 0xffffff, alphaMap: s.clouds, transparent: true, depthWrite: false, gradientMap: toonGradient() });
        storybookShade(cm);
        this.mats.push(cm);
        this.cloudBall = new THREE.Mesh(sphereGeo(), cm);
        this.cloudBall.scale.setScalar(1.035);
        this.cloudBall.layers.set(1); // no ink: it would outline a second ball
        this.tilt.add(this.cloudBall);
      }
    }
    // (Its rings are built further down; their reach is known from the same first draws.)
    this.ringR = spec.rings ? 1.32 + rng(spec.seed ^ 0x9e1)() * 0.1 : 0;
    const airy = spec.type !== "rocky" && spec.type !== "crystal";
    storybookShade(mat, undefined, { air: airy ? mixHex(spec.pal[1], 0xffffff, 0.35) : undefined, rings: spec.rings ? [this.ringR, this.ringR + RING_W] : undefined });
    this.mats.push(mat);
    this.ball = new THREE.Mesh(geo, mat);
    this.tilt.add(this.ball);

    // An atmosphere halo behind the ball (gold and bright for the boss's dark world: an eclipse).
    const haloCol = spec.type === "dusk" ? 0xffb860 : mixHex(spec.pal[1], 0xffffff, 0.2);
    this.halo = glow(haloCol, spec.type === "dusk" ? 3.0 : 2.7, spec.type === "dusk" ? 0.85 : spec.type === "lava" ? 0.45 : 0.32);
    this.root.add(this.halo);

    if (spec.rings) this.addRings(r);
    if (spec.companion !== "none") this.addCompanion(r);
    if (spec.station) this.addStation(r);
  }

  private addRings(r: () => number) {
    const g = new THREE.Group();
    g.rotation.x = Math.PI / 2;
    // One broad band and a slim outer one (the shader paints the fine bands).
    const split = 0.62 + r() * 0.2, R0 = this.ringR, R1 = R0 + RING_W;
    for (const [i, [a, b]] of ([[R0, R0 + RING_W * split], [R0 + RING_W * split + 0.035, R1]] as const).entries()) {
      const geo = new THREE.RingGeometry(a, b, 128, 1);
      this.owned.push(geo);
      const m = new THREE.MeshToonMaterial({ color: i ? this.spec.pal[0] : mixHex(this.spec.pal[1], this.spec.pal[3], 0.25), gradientMap: toonGradient(), side: THREE.DoubleSide });
      storybookShade(m, undefined, { isRing: true });
      this.mats.push(m);
      g.add(new THREE.Mesh(geo, m));
    }
    this.tilt.add(g);
  }

  private addCompanion(r: () => number) {
    const s = this.spec;
    let o: THREE.Mesh, size: number;
    if (s.companion === "twin") {
      const twin = new Planet({ ...s, companion: "none", rings: false, station: false, lights: false, seed: s.seed ^ 0x1357, pal: [s.pal[2], s.pal[0], s.pal[2], s.pal[3]], type: s.type === "cozy" || s.type === "dusk" ? "rocky" : s.type === "crystal" ? "crystal" : "gas", roll: 0, lean: 0 });
      this.owned.push({ dispose: () => twin.dispose() });
      this.kids.push(twin);
      this.orbiters.push({ o: twin.root, r: 2.0, a: r() * 6.28, w: 0.025, y: 0.2 });
      twin.root.rotation.set(0, 0, 0);
      twin.root.scale.setScalar(0.5);
      this.root.add(twin.root);
      return;
    }
    if (s.companion === "cube") {
      o = new THREE.Mesh(cubeGeo(), this.ownMat(mixHex(s.pal[1], 0xd8d0c0, 0.4)));
      size = 0.16;
    } else {
      o = new THREE.Mesh(sphereGeo(), this.ownMat(mixHex(s.pal[2], 0xcfc5b0, 0.5)));
      size = 0.15 + r() * 0.08;
    }
    o.scale.setScalar(size);
    this.root.add(o);
    this.orbiters.push({ o, r: 1.7 + r() * 0.5, a: r() * 6.28, w: 0.08 + r() * 0.06, y: 0.3 });
  }

  private ownMat(color: number) {
    const m = new THREE.MeshToonMaterial({ color, gradientMap: toonGradient() });
    storybookShade(m);
    this.mats.push(m);
    return m;
  }

  /** The port's orbital ring: a hoop around the planet with modules and warm windows. */
  private addStation(r: () => number) {
    const st = new THREE.Group();
    st.rotation.x = Math.PI / 2 - 0.15;
    const hoopGeo = new THREE.TorusGeometry(1.55, 0.045, 10, 120);
    this.owned.push(hoopGeo);
    st.add(new THREE.Mesh(hoopGeo, this.ownMat(0x9a9488)));
    const mods = 14;
    const modMesh = new THREE.InstancedMesh(windowGeo(), this.ownMat(0xc8c0b0), mods);
    const winMesh = new THREE.InstancedMesh(windowGeo(), new THREE.MeshBasicMaterial({ color: 0xffd27a }), mods * 2);
    this.owned.push({ dispose: () => { modMesh.dispose(); winMesh.dispose(); (winMesh.material as THREE.Material).dispose(); } });
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    for (let i = 0; i < mods; i++) {
      const a = (i / mods) * Math.PI * 2 + r() * 0.1;
      q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), a);
      p.set(Math.cos(a) * 1.55, Math.sin(a) * 1.55, 0);
      sc.set(0.07, 0.16 + r() * 0.1, 0.1);
      modMesh.setMatrixAt(i, m.compose(p, q, sc));
      for (let k = 0; k < 2; k++) {
        p.set(Math.cos(a) * 1.55, Math.sin(a) * 1.55, k ? 0.06 : -0.06);
        winMesh.setMatrixAt(i * 2 + k, m.compose(p, q, sc.set(0.04, 0.05, 0.02)));
      }
    }
    st.add(modMesh, winMesh);
    // Spokes down to the surface.
    const spokeMat = this.ownMat(0x7a7670);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.3;
      const spoke = new THREE.Mesh(windowGeo(), spokeMat);
      spoke.position.set(Math.cos(a) * 1.27, Math.sin(a) * 1.27, 0);
      spoke.rotation.z = a;
      spoke.scale.set(0.56, 0.025, 0.025);
      st.add(spoke);
    }
    this.station = st;
    this.tilt.add(st);
  }

  /** Brightness: the scene's key light falls off with distance, so far planets get a lift. */
  setExposure(k: number) {
    for (const m of this.mats) {
      if (m.userData.base === undefined) m.userData.base = m.color.getHex();
      m.color.setHex(m.userData.base as number).multiplyScalar(k);
    }
    for (const kid of this.kids) kid.setExposure(k);
  }

  setOpacity(a: number) { (this.halo.material as THREE.SpriteMaterial).opacity = a * (this.spec.type === "dusk" ? 0.85 : this.spec.type === "lava" ? 0.45 : 0.32); }

  update(t: number) {
    for (const kid of this.kids) kid.update(t);
    this.ball.rotation.y = t * this.spec.spin;
    if (this.cloudBall) this.cloudBall.rotation.y = t * this.spec.spin * 1.4 + 1;
    if (this.station) this.station.rotation.z = t * 0.03;
    for (const o of this.orbiters) {
      const a = o.a + t * o.w;
      o.o.position.set(Math.cos(a) * o.r, Math.sin(a) * o.y * o.r, Math.sin(a) * o.r * 0.35);
      if (o.o instanceof THREE.Mesh) o.o.rotation.set(t * 0.2, t * 0.3, 0);
    }
  }

  /** Push it back into the distance: darker, its halo fainter (scenery far below the route). */
  dim(k: number) {
    for (const m of this.mats) { m.color.multiplyScalar(k); m.emissiveIntensity *= k; }
    (this.halo.material as THREE.SpriteMaterial).opacity *= k;
    for (const kid of this.kids) kid.dim(k);
  }

  dispose() {
    for (const d of this.owned) d.dispose();
    for (const m of this.mats) m.dispose();
    (this.halo.material as THREE.Material).dispose();
  }
}

/** Shown size of a planet including its rings or station (radius multiples). */
export const reach = (s: PlanetSpec) => (s.station ? 1.6 : s.rings ? 2.0 : s.companion === "twin" ? 1.4 : 1.1);
