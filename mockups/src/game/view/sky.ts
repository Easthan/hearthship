// The sky behind everything: broad painted clouds of gas in the biome's colours with darker lanes
// between them, bright threads, fine star dust that gathers along them, and a few big four-pointed
// stars that twinkle. Drawn first, straight across the screen, sliding slowly as the ship flies.
import * as THREE from "three";
import { cloudSheet } from "../../three/noise";
import type { BiomeLook } from "./biomes";

const vert = /* glsl */ `
varying vec2 vS;
void main() { vS = position.xy * vec2(0.8889, 0.5); gl_Position = vec4(position.xy, 1.0, 1.0); }`;

const frag = /* glsl */ `
precision highp float;
varying vec2 vS;
uniform sampler2D uSheet;
uniform vec2 uOff;
uniform float uTime;
uniform vec3 uBg;
uniform vec3 uA;
uniform vec3 uB;
uniform vec3 uC;
uniform float uAmt;
uniform vec2 uSeed;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
/** Painted steps with soft edges. */
float steps(float v, float n) { v *= n; return (floor(v) + smoothstep(0.3, 0.7, fract(v))) / n; }
/** One star at most per cell: size, sharpness, and a cross for the big ones. */
vec3 stars(vec2 p, float share, float size, float cross) {
  vec2 id = floor(p), f = fract(p) - 0.5;
  float h = hash(id);
  if (h > share) return vec3(0.0);
  float k = h / share;
  vec2 o = f - (vec2(hash(id + 7.1), hash(id + 3.7)) - 0.5) * 0.6;
  float tw = 0.75 + 0.25 * sin(uTime * (0.6 + k * 1.8) + k * 40.0);
  float s = size * (0.5 + 0.8 * hash(id + 1.9));
  float d = length(o);
  float v = smoothstep(s, s * 0.35, d);
  if (cross > 0.0) {
    vec2 q = abs(o);
    float ray = max(smoothstep(s * 5.0 * tw, 0.0, q.x) * smoothstep(s * 0.3, 0.0, q.y), smoothstep(s * 5.0 * tw, 0.0, q.y) * smoothstep(s * 0.3, 0.0, q.x));
    v += ray * 0.9 + exp(-d / (s * 1.6)) * 0.12;
  }
  return mix(vec3(1.0, 0.82, 0.62), vec3(0.72, 0.86, 1.0), hash(id + 5.3)) * v * tw;
}
void main() {
  vec2 far = vS + uSeed + uOff * 0.5, mid = vS + uSeed * 1.7 + uOff;
  vec4 n0 = texture2D(uSheet, far * 0.34);
  vec2 bend = (n0.ra - 0.5) * 0.16;
  vec4 n1 = texture2D(uSheet, far * 0.42 + bend + 0.2);
  vec4 n2 = texture2D(uSheet, mat2(0.8, -0.6, 0.6, 0.8) * mid * 0.95 + bend);
  // Broad clouds, torn by finer ones, with dark lanes through them.
  float gas = n1.b * 0.55 + n1.r * 0.3 + n2.r * 0.25;
  float lane = smoothstep(0.52, 0.72, n2.a * 0.6 + n0.a * 0.45);
  float d = clamp((gas - 0.42) * 2.3, 0.0, 1.0) * (1.0 - lane * 0.75);
  float p = mix(d, steps(d, 5.0), 0.55);
  float thread = pow(n1.g * 0.6 + n2.g * 0.4, 5.0) * smoothstep(0.1, 0.6, d);
  float tint = smoothstep(0.35, 0.65, n0.b * 0.7 + n2.a * 0.3);
  vec3 col = uBg + mix(uB, uA, tint) * p * p * 0.2 * uAmt + uC * thread * 0.42 * uAmt;
  col *= 1.0 - lane * 0.3;
  // Stars, thicker along the clouds.
  vec2 s0 = vS + uOff * 0.35, s1 = vS + uOff * 0.7;
  float dust = 0.10 + 0.5 * d;
  col += stars(s0 * 95.0 + uSeed * 31.0, dust, 0.09, 0.0) * 0.4;
  col += stars(s1 * 40.0 + uSeed * 17.0, 0.16, 0.06, 0.0) * 0.8;
  col += stars(s1 * 7.0 + uSeed * 5.0, 0.17, 0.02, 1.0);
  gl_FragColor = vec4(col, 1.0);
}`;

export class Sky {
  mesh: THREE.Mesh;
  private u: Record<string, THREE.IUniform>;
  private want = { a: new THREE.Color(0x6a4a9a), b: new THREE.Color(0x2a3a7a), c: new THREE.Color(0xb89ad8), amt: 0.55 };
  constructor() {
    this.u = {
      uSheet: { value: cloudSheet() }, uOff: { value: new THREE.Vector2() }, uTime: { value: 0 }, uBg: { value: new THREE.Color(0x0b0a12) },
      uA: { value: this.want.a.clone() }, uB: { value: this.want.b.clone() }, uC: { value: this.want.c.clone() }, uAmt: { value: 0.55 }, uSeed: { value: new THREE.Vector2(0.13, 0.41) },
    };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: this.u, depthTest: false, depthWrite: false }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
    this.mesh.layers.set(1);
  }
  /** The biome's colours (null: the quiet violet between systems), and which patch of sky. */
  look(l: BiomeLook | null, seed = 0) {
    this.want.a.setHex(l ? l.haze[0] : 0x6a4a9a);
    this.want.b.setHex(l ? l.sky : 0x2a3a7a);
    this.want.c.setHex(l ? l.haze[2] : 0xb89ad8);
    this.want.amt = l ? 1 : 0.55;
    if (l) this.u.uSeed.value.set((seed % 97) / 97, (seed % 89) / 89);
  }
  /** `slide`: how far the ship moved, in meters. */
  update(t: number, dt: number, slide: { x: number; y: number }, bg: THREE.Color) {
    const k = 1 - Math.exp(-dt * 1.5), u = this.u;
    u.uA.value.lerp(this.want.a, k); u.uB.value.lerp(this.want.b, k); u.uC.value.lerp(this.want.c, k);
    u.uAmt.value += (this.want.amt - u.uAmt.value) * k;
    u.uBg.value.copy(bg);
    u.uTime.value = t;
    u.uOff.value.x += slide.x * 0.0016;
    u.uOff.value.y -= slide.y * 0.0016;
  }
}
