// Small helpers shared by the TV view: layout pixels -> world, colors, SVG -> textures, pools.
import * as THREE from "three";
import { X, Z } from "../../three/kit";
import type { PowerKind } from "../sim/types.ts";

export { X, Z };
/** World position of a layout point (TV-frame pixels, 50 px = 1 m) at height h (m). */
export const P = (x: number, y: number, h = 0) => new THREE.Vector3(X(x), h, Z(y));
export const setP = (v: THREE.Vector3, x: number, y: number, h = 0) => v.set(X(x), h, Z(y));
/** A screen angle (atan2(dy, dx) in layout pixels) as a Three.js yaw for things whose front is +Z. */
export const yawOf = (a: number) => Math.atan2(Math.cos(a), Math.sin(a));

export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const smooth = (k: number) => { const x = clamp(k); return x * x * (3 - 2 * x); };
export const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt));
const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
export const noise1 = (x: number, seed = 0) => {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return lerp(hash(i + seed * 57), hash(i + 1 + seed * 57), u);
};
/** A stable pseudo-random 0..1 from an id (for per-object variety that never flickers). */
export const rnd = (id: number, k = 0) => hash(id * 13.17 + k * 91.3);

export const POWER_HEX: Record<PowerKind, number> = {
  hit: 0xffc94d, dodge: 0x7cc8ff, repair: 0xff8a3a, delivery: 0x63d97a, tune: 0x3fe0c6, catch: 0xf4f4f4, clutch: 0xff6f9a,
};
export const hexStr = (c: number) => `#${c.toString(16).padStart(6, "0")}`;

/** Additive, unlit, never inked (layer 1). */
export function additive(color: number, opacity = 1) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
}

/** Rasterize an SVG string into a canvas texture (loads async; the texture updates when ready). */
const svgCache = new Map<string, THREE.CanvasTexture>();
export function svgTexture(svg: string, size = 256): THREE.CanvasTexture {
  const key = `${size}|${svg}`;
  const hit = svgCache.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const img = new Image();
  const doc = svg.includes("xmlns") ? svg : svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
  img.onload = () => { c.getContext("2d")!.drawImage(img, 0, 0, size, size); tex.needsUpdate = true; };
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(doc)}`;
  svgCache.set(key, tex);
  return tex;
}

/** A camera-facing picture on layer 1 (not inked). */
export function picture(tex: THREE.Texture, size: number, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity, depthWrite: false }));
  s.scale.set(size, size, 1);
  s.layers.set(1);
  return s;
}

/** Keeps one view object per sim id: creates new ones, updates live ones, removes the rest. */
export class Keyed<T extends { root: THREE.Object3D }> {
  map = new Map<number, T>();
  constructor(private parent: THREE.Object3D, private make: (id: number) => T, private dispose?: (v: T) => void) {}
  sync(ids: Iterable<number>, each: (v: T, id: number) => void) {
    const seen = new Set<number>();
    for (const id of ids) {
      seen.add(id);
      let v = this.map.get(id);
      if (!v) { v = this.make(id); this.map.set(id, v); this.parent.add(v.root); }
      each(v, id);
    }
    for (const [id, v] of this.map) if (!seen.has(id)) { this.parent.remove(v.root); this.dispose?.(v); this.map.delete(id); }
  }
  clear() { this.sync([], () => undefined); }
}

/** Set every material under an object to a 0..1 opacity (for fades). Materials must be per-object. */
export function fadeAll(o: THREE.Object3D, a: number) {
  o.traverse((c) => {
    const m = (c as THREE.Mesh).material as THREE.Material | undefined;
    if (m && !Array.isArray(m)) { m.transparent = a < 1 || m.transparent; m.opacity = a; }
  });
}
