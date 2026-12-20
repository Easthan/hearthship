// Particles: one Points draw for glowing bits (sparks, flashes, embers, air streaks) and one for
// solid bits (smoke, debris, dust). Cheap, pooled, budgeted (design: tech.md §3 rule 5).
import * as THREE from "three";

const vert = /* glsl */ `
attribute float size;
attribute float alpha;
attribute vec3 tint;
varying float vAlpha;
varying vec3 vTint;
uniform float scale;
void main() {
  vAlpha = alpha;
  vTint = tint;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = size * scale / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const fragGlow = /* glsl */ `
varying float vAlpha;
varying vec3 vTint;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float d = length(q) * 2.0;
  float a = smoothstep(1.0, 0.0, d);
  a = a * a;
  gl_FragColor = vec4(vTint * a * vAlpha, 1.0);
}`;
const fragSolid = /* glsl */ `
varying float vAlpha;
varying vec3 vTint;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float d = length(q) * 2.0;
  if (d > 1.0) discard;
  float edge = smoothstep(0.72, 0.9, d);
  vec3 c = mix(vTint, vec3(0.086, 0.07, 0.055), edge * 0.85);
  gl_FragColor = vec4(c, vAlpha * smoothstep(1.0, 0.92, d));
}`;

/** A few words on a sprite, outlined so they read over anything, always the same size on screen
 *  however far out the camera is. `px`: the type size on the 1920x1080 stage. */
export function wordSprite(text: string, color: string, px = 46) {
  const c = document.createElement("canvas"), g = c.getContext("2d")!;
  const font = "600 84px Fredoka, sans-serif";
  g.font = font;
  c.width = Math.ceil(g.measureText(text).width) + 44; c.height = 124;
  g.font = font; g.textBaseline = "middle"; g.textAlign = "center"; g.lineJoin = "round";
  g.strokeStyle = "#15121a"; g.lineWidth = 22; g.strokeText(text, c.width / 2, 66);
  g.fillStyle = color; g.fillText(text, c.width / 2, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, sizeAttenuation: false }));
  const h = (px / 84) * 124 / 1080 * 2 * Math.tan(Math.PI / 12); // (the camera's 30 degrees)
  s.scale.set(h * c.width / c.height, h, 1);
  s.renderOrder = 12;
  s.layers.set(1);
  return s;
}

export interface Burst {
  x: number; y: number; z: number;
  n: number;
  color: number;
  /** Speed (m/s) and spread: random direction in a cone around (dx,dy,dz), or a sphere if no dir. */
  speed: number;
  dir?: [number, number, number];
  spread?: number;
  size: number;
  life: number;
  gravity?: number;
  drag?: number;
  /** Grow (+) or shrink (-) per second, as a factor of size. */
  grow?: number;
  solid?: boolean;
}

class Pool {
  points: THREE.Points;
  private n = 0;
  private pos: Float32Array; private vel: Float32Array; private col: Float32Array;
  private size: Float32Array; private alpha: Float32Array;
  private life: Float32Array; private age: Float32Array; private base: Float32Array;
  private grav: Float32Array; private drag: Float32Array; private grow: Float32Array;
  private geo = new THREE.BufferGeometry();
  mat: THREE.ShaderMaterial;
  constructor(private max: number, solid: boolean) {
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max); this.alpha = new Float32Array(max); this.life = new Float32Array(max);
    this.age = new Float32Array(max); this.base = new Float32Array(max); this.grav = new Float32Array(max);
    this.drag = new Float32Array(max); this.grow = new Float32Array(max);
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("tint", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("size", new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("alpha", new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: solid ? fragSolid : fragGlow, uniforms: { scale: { value: 600 } },
      transparent: true, depthWrite: false, blending: solid ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.layers.set(1);
    this.points.renderOrder = solid ? 2 : 3;
  }
  add(b: Burst, rand: () => number) {
    const c = new THREE.Color(b.color);
    for (let k = 0; k < b.n; k++) {
      if (this.n >= this.max) return;
      const i = this.n++;
      let dx: number, dy: number, dz: number;
      // A random direction, then bent toward `dir` by (1 - spread).
      const u = rand() * 2 - 1, th = rand() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      dx = r * Math.cos(th); dy = u; dz = r * Math.sin(th);
      if (b.dir) {
        const s = b.spread ?? 0.4;
        dx = b.dir[0] + dx * s; dy = b.dir[1] + dy * s; dz = b.dir[2] + dz * s;
        const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
      }
      const sp = b.speed * (0.5 + rand() * 0.7);
      this.pos.set([b.x, b.y, b.z], i * 3);
      this.vel.set([dx * sp, dy * sp, dz * sp], i * 3);
      const lum = 0.85 + rand() * 0.3;
      this.col.set([c.r * lum, c.g * lum, c.b * lum], i * 3);
      this.base[i] = b.size * (0.7 + rand() * 0.6);
      this.life[i] = b.life * (0.6 + rand() * 0.6);
      this.age[i] = 0;
      this.grav[i] = b.gravity ?? 0;
      this.drag[i] = b.drag ?? 1.5;
      this.grow[i] = b.grow ?? 0;
    }
  }
  update(dt: number) {
    let w = 0;
    for (let i = 0; i < this.n; i++) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) continue;
      if (w !== i) {
        this.pos.copyWithin(w * 3, i * 3, i * 3 + 3); this.vel.copyWithin(w * 3, i * 3, i * 3 + 3); this.col.copyWithin(w * 3, i * 3, i * 3 + 3);
        this.base[w] = this.base[i]; this.life[w] = this.life[i]; this.age[w] = this.age[i];
        this.grav[w] = this.grav[i]; this.drag[w] = this.drag[i]; this.grow[w] = this.grow[i];
      }
      const k = Math.exp(-this.drag[w] * dt);
      this.vel[w * 3] *= k; this.vel[w * 3 + 1] = this.vel[w * 3 + 1] * k - this.grav[w] * dt; this.vel[w * 3 + 2] *= k;
      this.pos[w * 3] += this.vel[w * 3] * dt; this.pos[w * 3 + 1] += this.vel[w * 3 + 1] * dt; this.pos[w * 3 + 2] += this.vel[w * 3 + 2] * dt;
      const f = this.age[w] / this.life[w];
      this.size[w] = this.base[w] * Math.max(0.05, 1 + this.grow[w] * this.age[w]);
      this.alpha[w] = f < 0.1 ? f / 0.1 : 1 - (f - 0.1) / 0.9;
      w++;
    }
    this.n = w;
    this.geo.setDrawRange(0, this.n);
    for (const a of ["position", "tint", "size", "alpha"]) (this.geo.getAttribute(a) as THREE.BufferAttribute).needsUpdate = true;
  }
  clear() { this.n = 0; this.geo.setDrawRange(0, 0); }
}

export class Fx {
  group = new THREE.Group();
  private glow = new Pool(1400, false);
  private solid = new Pool(600, true);
  private seed = 1;
  constructor() { this.group.add(this.solid.points, this.glow.points); }
  rand = () => { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; };
  burst(b: Burst) { (b.solid ? this.solid : this.glow).add(b, this.rand); }
  /** Pixel scale for point sizes: call when the drawing buffer changes size. */
  setScale(px: number) { this.glow.mat.uniforms.scale.value = px; this.solid.mat.uniforms.scale.value = px; }
  update(dt: number) { this.glow.update(dt); this.solid.update(dt); }
  clear() { this.glow.clear(); this.solid.clear(); }

  // ---- recipes (world coordinates in meters)
  sparks(p: THREE.Vector3, color = 0xffd27a, n = 14, speed = 4) {
    this.burst({ x: p.x, y: p.y, z: p.z, n, color, speed, size: 0.16, life: 0.45, gravity: 6, drag: 2 });
  }
  pop(p: THREE.Vector3, color: number, size = 1.2) {
    this.burst({ x: p.x, y: p.y, z: p.z, n: 1, color, speed: 0, size: size * 2.2, life: 0.22, grow: -2 });
    this.burst({ x: p.x, y: p.y, z: p.z, n: 8, color, speed: 2.5, size: 0.22 * size, life: 0.5, drag: 3 });
  }
  explosion(p: THREE.Vector3, scale = 1) {
    this.burst({ x: p.x, y: p.y, z: p.z, n: 1, color: 0xfff1c0, speed: 0, size: 4 * scale, life: 0.25, grow: -1.5 });
    this.burst({ x: p.x, y: p.y, z: p.z, n: 26, color: 0xff9a3a, speed: 6 * scale, size: 0.35 * scale, life: 0.7, drag: 2.5 });
    this.burst({ x: p.x, y: p.y, z: p.z, n: 12, color: 0x3a3230, speed: 3 * scale, size: 0.3 * scale, life: 1.1, drag: 1.2, solid: true });
    this.burst({ x: p.x, y: p.y, z: p.z, n: 8, color: 0x5a5250, speed: 1 * scale, size: 0.9 * scale, life: 1.4, grow: 0.8, drag: 2, solid: true });
  }
  smoke(p: THREE.Vector3, n = 1, color = 0x4a4440) {
    this.burst({ x: p.x, y: p.y, z: p.z, n, color, speed: 0.4, dir: [0, 1, 0], spread: 0.6, size: 0.45, life: 1.6, grow: 0.9, drag: 0.6, gravity: -0.6, solid: true });
  }
}
