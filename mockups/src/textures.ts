// Small textures painted once with Canvas 2D: soft lights, the lamp cone, grain and noise.
import { Texture } from "pixi.js";
import { rng } from "./geom";

const cache = new Map<string, Texture>();

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return [c, c.getContext("2d")!] as const;
}

function once(key: string, make: () => HTMLCanvasElement): Texture {
  let t = cache.get(key);
  if (!t) { t = Texture.from(make()); cache.set(key, t); }
  return t;
}

/** Soft round light, white in the middle, fading to nothing (anchor at the center). */
export const softLight = () => once("soft", () => {
  const [c, x] = canvas(256, 256);
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,255,255,0.75)");
  g.addColorStop(0.55, "rgba(255,255,255,0.3)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  return c;
});

/** Tight glow for emissive things (screens, eyes, sparks). */
export const glowDot = () => once("glow", () => {
  const [c, x] = canvas(128, 128);
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.12, "rgba(255,255,255,0.85)");
  g.addColorStop(0.35, "rgba(255,255,255,0.25)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return c;
});

/** A lamp cone pointing right, apex at the left middle. Soft edges built from stacked wedges. */
export const cone = () => once("cone", () => {
  const L = 512, H = 400;
  const [c, x] = canvas(L, H);
  const layers = 14;
  for (let i = 0; i < layers; i++) {
    const half = (0.42 * (1 - i / layers)) + 0.06;
    const g = x.createRadialGradient(0, H / 2, 0, 0, H / 2, L);
    const a = 0.09;
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(0.6, `rgba(255,255,255,${a * 0.6})`);
    g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(0, H / 2);
    x.lineTo(L, H / 2 - Math.tan(half) * L);
    x.lineTo(L, H / 2 + Math.tan(half) * L);
    x.closePath();
    x.fill();
  }
  return c;
});

/** Tileable value noise, grey, for paper grain, watercolor and nebulae. */
export function noise(key: string, size: number, cells: number, octaves: number, seed: number, contrast = 1): Texture {
  return once(`noise:${key}`, () => {
    const [c, x] = canvas(size, size);
    const img = x.createImageData(size, size);
    const r = rng(seed);
    const grids: number[][] = [];
    for (let o = 0; o < octaves; o++) {
      const n = cells << o;
      const g: number[] = [];
      for (let i = 0; i < n * n; i++) g.push(r());
      grids.push(g);
    }
    const sm = (t: number) => t * t * (3 - 2 * t);
    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        let v = 0, amp = 1, tot = 0;
        for (let o = 0; o < octaves; o++) {
          const n = cells << o;
          const fx = (px / size) * n, fy = (py / size) * n;
          const ix = Math.floor(fx), iy = Math.floor(fy);
          const tx = sm(fx - ix), ty = sm(fy - iy);
          const g = grids[o];
          const at = (a: number, b: number) => g[((b % n) * n) + (a % n)];
          const top = at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx;
          const bot = at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx;
          v += (top * (1 - ty) + bot * ty) * amp;
          tot += amp; amp *= 0.5;
        }
        v = (v / tot - 0.5) * contrast + 0.5;
        const b = Math.max(0, Math.min(255, Math.round(v * 255)));
        const i = (py * size + px) * 4;
        img.data[i] = b; img.data[i + 1] = b; img.data[i + 2] = b; img.data[i + 3] = 255;
      }
    }
    x.putImageData(img, 0, 0);
    return c;
  });
}

/** Paper fibres: fine grain plus a few longer strands, centered on mid grey (for multiply/overlay). */
export const paperGrain = () => once("paper", () => {
  const S = 512;
  const [c, x] = canvas(S, S);
  x.fillStyle = "#f2efe8"; x.fillRect(0, 0, S, S);
  const r = rng(77);
  for (let i = 0; i < 26000; i++) {
    const v = 200 + Math.floor(r() * 55);
    x.fillStyle = `rgba(${v - 20},${v - 24},${v - 34},${0.18 + r() * 0.2})`;
    x.fillRect(r() * S, r() * S, 1 + r() * 1.5, 1 + r() * 1.5);
  }
  x.lineWidth = 0.7;
  for (let i = 0; i < 380; i++) {
    const px = r() * S, py = r() * S, a = r() * Math.PI, l = 6 + r() * 22;
    x.strokeStyle = `rgba(150,140,120,${0.12 + r() * 0.15})`;
    x.beginPath(); x.moveTo(px, py);
    x.quadraticCurveTo(px + Math.cos(a) * l * 0.5 + (r() - 0.5) * 6, py + Math.sin(a) * l * 0.5 + (r() - 0.5) * 6, px + Math.cos(a) * l, py + Math.sin(a) * l);
    x.stroke();
  }
  return c;
});

/** Darkened corners. */
export const vignette = () => once("vignette", () => {
  const W = 960, H = 540;
  const [c, x] = canvas(W, H);
  const g = x.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(1, "rgba(120,120,135,1)");
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  return c;
});

/** Sphere shading for planets: light from the top left, deep shadow bottom right (for multiply). */
export const sphereShade = () => once("sphere", () => {
  const S = 512;
  const [c, x] = canvas(S, S);
  x.beginPath(); x.arc(S / 2, S / 2, S / 2 - 1, 0, Math.PI * 2); x.closePath(); x.clip();
  const g = x.createRadialGradient(S * 0.3, S * 0.28, S * 0.05, S * 0.42, S * 0.42, S * 0.72);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.45, "#e8e4ea");
  g.addColorStop(0.75, "#6d6680");
  g.addColorStop(1, "#1b1826");
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  return c;
});

/** Thin bright rim on the lit edge of a planet (for add). */
export const sphereRim = () => once("rim", () => {
  const S = 512;
  const [c, x] = canvas(S, S);
  const g = x.createRadialGradient(S / 2, S / 2, S * 0.44, S / 2, S / 2, S / 2);
  g.addColorStop(0, "rgba(255,255,255,0)");
  g.addColorStop(0.85, "rgba(255,255,255,0.5)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.beginPath(); x.arc(S / 2, S / 2, S / 2, Math.PI * 0.85, Math.PI * 1.75); x.lineTo(S / 2, S / 2); x.fill();
  return c;
});
