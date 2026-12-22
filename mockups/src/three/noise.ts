// Painted-surface pictures made once at start and shared: a seamless noise sheet (the sky's clouds)
// and a seamless rock sheet (bumps, craters and cracks for every rock). Both tile in both directions.
import * as THREE from "three";

function random(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Seamless layered noise over a size x size sheet, 0..1 (`cells`: lumps across at the coarsest). */
function layered(size: number, cells: number, octaves: number, seed: number, ridged = false) {
  const out = new Float32Array(size * size);
  let amp = 0.5, total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = cells << o, r = random(seed + o * 101);
    const grid = Float32Array.from({ length: n * n }, () => r());
    for (let y = 0; y < size; y++) {
      const gy = (y / size) * n, y0 = Math.floor(gy), fy = gy - y0, uy = fy * fy * (3 - 2 * fy), ya = (y0 % n) * n, yb = ((y0 + 1) % n) * n;
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * n, x0 = Math.floor(gx), fx = gx - x0, ux = fx * fx * (3 - 2 * fx), xa = x0 % n, xb = (x0 + 1) % n;
        const a = grid[ya + xa] + (grid[ya + xb] - grid[ya + xa]) * ux, b = grid[yb + xa] + (grid[yb + xb] - grid[yb + xa]) * ux;
        const v = a + (b - a) * uy;
        out[y * size + x] += (ridged ? 1 - Math.abs(v * 2 - 1) : v) * amp;
      }
    }
    total += amp; amp *= 0.5;
  }
  let lo = 1e9, hi = -1e9;
  for (let i = 0; i < out.length; i++) { out[i] /= total; lo = Math.min(lo, out[i]); hi = Math.max(hi, out[i]); }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
  return out;
}

function sheet(size: number, px: (i: number) => [number, number, number, number]) {
  const d = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) { const v = px(i); for (let k = 0; k < 4; k++) d[i * 4 + k] = Math.max(0, Math.min(255, Math.round(v[k] * 255))); }
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

let clouds: THREE.DataTexture | null = null;
/** r: billows, g: thin filaments, b: broad patches, a: another set of billows. */
export function cloudSheet() {
  if (clouds) return clouds;
  const n = 512, a = layered(n, 4, 6, 11), b = layered(n, 3, 6, 29, true), c = layered(n, 2, 4, 47), d = layered(n, 5, 6, 71);
  return (clouds = sheet(n, (i) => [a[i], b[i], c[i], d[i]]));
}

let rock: THREE.DataTexture | null = null;
/** r, g: slope across and along (0.5 = flat); b: patches of tone; a: cracks (1 = in one). */
export function rockSheet() {
  if (rock) return rock;
  const n = 512, h = layered(n, 4, 6, 5), tone = layered(n, 3, 3, 83), r = random(404);
  for (let i = 0; i < h.length; i++) h[i] = h[i] * 26;
  const wrapped = (d: number) => { const k = Math.abs(d) % n; return Math.min(k, n - k); };
  // Craters: a raised rim round a bowl with a flat floor, big ones first.
  for (let c = 0; c < 34; c++) {
    const cx = r() * n, cy = r() * n, rad = c < 4 ? 46 + r() * 26 : c < 14 ? 18 + r() * 16 : 6 + r() * 9, R = Math.ceil(rad * 1.7);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const x = (Math.floor(cx) + dx + n * 2) % n, y = (Math.floor(cy) + dy + n * 2) % n, d = Math.hypot(dx, dy) / rad;
      if (d > 1.7) continue;
      const bowl = d < 1 ? -Math.min(1, (1 - d * d) * 1.7) * 0.2 : 0, rim = Math.exp(-((d - 1) ** 2) / 0.035) * 0.11;
      h[y * n + x] += (bowl + rim) * rad;
    }
  }
  // Cracks: the borders between scattered points, wandering, and only here and there.
  const pts = Array.from({ length: 15 }, () => [r() * n, r() * n]);
  const wob = layered(n, 6, 4, 131), where = layered(n, 3, 2, 151);
  const crack = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, wx = x + (wob[i] - 0.5) * 60, wy = y + (wob[(i + n * 200) % (n * n)] - 0.5) * 60;
    let a = 1e9, b = 1e9;
    for (const p of pts) { const d = Math.hypot(wrapped(wx - p[0]), wrapped(wy - p[1])); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    const wide = 5 * Math.max(0, where[i] - 0.42) * 2;
    crack[i] = wide > 0 ? Math.max(0, 1 - (b - a) / (1 + wide)) : 0;
    h[i] -= crack[i] * 5;
  }
  const at = (x: number, y: number) => h[((y + n) % n) * n + ((x + n) % n)];
  return (rock = sheet(n, (i) => {
    const x = i % n, y = Math.floor(i / n);
    return [0.5 + (at(x + 1, y) - at(x - 1, y)) * 0.25, 0.5 + (at(x, y + 1) - at(x, y - 1)) * 0.25, tone[i], crack[i]];
  }));
}
