// Polygon helpers. Every shape in the mockups is a flat [x0, y0, x1, y1, ...] polygon,
// so all three art styles can treat any part the same way (fill, cut, ink, hatch).

export type Poly = number[];

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const rect = (x: number, y: number, w: number, h: number): Poly => [x, y, x + w, y, x + w, y + h, x, y + h];

export function rrect(x: number, y: number, w: number, h: number, r: number, seg = 5): Poly {
  r = Math.min(r, w / 2, h / 2);
  const p: Poly = [];
  const corners: [number, number, number][] = [
    [x + w - r, y + r, -Math.PI / 2],
    [x + w - r, y + h - r, 0],
    [x + r, y + h - r, Math.PI / 2],
    [x + r, y + r, Math.PI],
  ];
  for (const [cx, cy, a0] of corners) {
    for (let i = 0; i <= seg; i++) {
      const a = a0 + (i / seg) * (Math.PI / 2);
      p.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
  }
  return p;
}

export function ellipse(cx: number, cy: number, rx: number, ry: number, seg = 36, rot = 0): Poly {
  const p: Poly = [];
  const c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    const x = Math.cos(a) * rx, y = Math.sin(a) * ry;
    p.push(cx + x * c - y * s, cy + x * s + y * c);
  }
  return p;
}

export const circle = (cx: number, cy: number, r: number, seg = 36) => ellipse(cx, cy, r, r, seg);

/** Rotate around (ox, oy), then move by (dx, dy). */
export function xform(p: Poly, dx: number, dy: number, rot = 0, ox = 0, oy = 0, sx = 1, sy = sx): Poly {
  const c = Math.cos(rot), s = Math.sin(rot);
  const q: Poly = [];
  for (let i = 0; i < p.length; i += 2) {
    const x = (p[i] - ox) * sx, y = (p[i + 1] - oy) * sy;
    q.push(ox + x * c - y * s + dx, oy + x * s + y * c + dy);
  }
  return q;
}

/** A rectangle centered on (cx, cy), rotated. */
export const rotRect = (cx: number, cy: number, w: number, h: number, rot: number) =>
  xform(rect(cx - w / 2, cy - h / 2, w, h), 0, 0, rot, cx, cy);

export function subdivide(p: Poly, step: number, closed = true): Poly {
  const q: Poly = [];
  const n = p.length / 2;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const x0 = p[i * 2], y0 = p[i * 2 + 1];
    const j = (i + 1) % n;
    const x1 = p[j * 2], y1 = p[j * 2 + 1];
    const len = Math.hypot(x1 - x0, y1 - y0);
    const k = Math.max(1, Math.round(len / step));
    for (let t = 0; t < k; t++) q.push(x0 + ((x1 - x0) * t) / k, y0 + ((y1 - y0) * t) / k);
  }
  if (!closed) q.push(p[p.length - 2], p[p.length - 1]);
  return q;
}

/** Small hand-made wobble along the outline (cut paper, ink line). */
export function jitter(p: Poly, amt: number, seed: number, step = 12, closed = true): Poly {
  const r = rng(seed);
  const q = subdivide(p, step, closed);
  // Smooth the noise a little so edges wobble rather than fizz.
  const n = q.length / 2;
  const off: number[] = [];
  for (let i = 0; i < n; i++) off.push((r() - 0.5) * 2 * amt, (r() - 0.5) * 2 * amt);
  const out: Poly = [];
  for (let i = 0; i < n; i++) {
    const a = closed ? (i - 1 + n) % n : Math.max(0, i - 1);
    const b = closed ? (i + 1) % n : Math.min(n - 1, i + 1);
    const ox = (off[a * 2] + off[i * 2] * 2 + off[b * 2]) / 4;
    const oy = (off[a * 2 + 1] + off[i * 2 + 1] * 2 + off[b * 2 + 1]) / 4;
    out.push(q[i * 2] + ox, q[i * 2 + 1] + oy);
  }
  return out;
}

export function bounds(p: Poly) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < p.length; i += 2) {
    x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]);
    y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]);
  }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}

/** Parallel hatch lines clipped to a polygon: [x0, y0, x1, y1] per segment. */
export function hatch(p: Poly, spacing: number, angle: number): number[][] {
  const c = Math.cos(-angle), s = Math.sin(-angle);
  const rp: number[] = [];
  for (let i = 0; i < p.length; i += 2) rp.push(p[i] * c - p[i + 1] * s, p[i] * s + p[i + 1] * c);
  const b = bounds(rp);
  const c2 = Math.cos(angle), s2 = Math.sin(angle);
  const segs: number[][] = [];
  const n = rp.length / 2;
  for (let y = Math.ceil(b.y0 / spacing) * spacing; y <= b.y1; y += spacing) {
    const xs: number[] = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const x1 = rp[i * 2], y1 = rp[i * 2 + 1], x2 = rp[j * 2], y2 = rp[j * 2 + 1];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) xs.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
    }
    xs.sort((a, b2) => a - b2);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const ax = xs[k], bx = xs[k + 1];
      segs.push([ax * c2 - y * s2, ax * s2 + y * c2, bx * c2 - y * s2, bx * s2 + y * c2]);
    }
  }
  return segs;
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const smooth = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const easeOutBack = (t: number) => { const c1 = 1.70158, c3 = c1 + 1; t = clamp(t); return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

/** Smooth 1D noise, deterministic. */
export function noise1(x: number, seed = 1): number {
  const i = Math.floor(x), f = x - i;
  const h = (n: number) => { const s = Math.sin((n + seed * 101.3) * 127.1) * 43758.5453; return s - Math.floor(s); };
  const u = f * f * (3 - 2 * f);
  return h(i) * (1 - u) + h(i + 1) * u;
}

export function mixColor(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return (Math.round(lerp(ar, br, t)) << 16) | (Math.round(lerp(ag, bg, t)) << 8) | Math.round(lerp(ab, bb, t));
}
export const lighten = (c: number, t: number) => mixColor(c, 0xffffff, t);
export const darken = (c: number, t: number) => mixColor(c, 0x000000, t);
