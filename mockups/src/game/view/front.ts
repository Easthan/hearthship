// The Devourer (rules v2): a dark front sweeping across the system (WORLD FRAME; lives in the
// view's world group). Purple-black and soft, a little alive: its edge boils with slow tendrils
// and a violet rim, the dark behind it folds inward, and pale pairs of eyes open and blink in it. Whatever it passes is
// eaten (places.ts sinks them). Before a bite it winds up (the rim swells, reddens and throbs for
// `devourer.warn` seconds); the bite makes it lunge. It sits below the hull (depth-tested), so it
// never draws over the ship.
import * as THREE from "three";
import type { GameState } from "../sim/types.ts";
import { damp } from "./common";

const vert = /* glsl */ `
uniform vec3 uOff;
varying vec2 vW;
void main() {
  vec3 p = position + uOff;
  // World px (the world group's P(): x = X(px), z = Z(py)).
  vW = vec2(p.x * 50.0 + 880.0, p.z * 50.0 + 520.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const frag = /* glsl */ `
uniform vec2 uN;
uniform float uEdge;
uniform float uTime;
uniform float uLunge;
uniform float uWarn;
varying vec2 vW;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; } return s; }
void main() {
  // d < 0: eaten. along: position along the front's line.
  float d = dot(vW, uN) - uEdge;
  float along = dot(vW, vec2(-uN.y, uN.x));
  // The edge: slow, soft bulges that breathe (never jagged).
  float reach = (fbm(vec2(along / 520.0, uTime * 0.07)) - 0.5) * 340.0
              + sin(along / 170.0 + uTime * 0.6) * 36.0
              + uLunge * 160.0
              + uWarn * (60.0 + sin(uTime * 9.0) * 40.0);
  float e = d - reach;
  // Wisps: thin curls of dark reaching out ahead of it.
  float wisp = smoothstep(0.58, 0.78, fbm(vec2(along / 140.0, d / 200.0 - uTime * 0.18))) * smoothstep(260.0, 10.0, e) * smoothstep(-160.0, -10.0, e);
  if (e > 270.0) discard;
  // The body: a violet haze just inside the edge, folding inward in slow heavy rolls, each with a
  // faint lit lip, sinking to near-black.
  float deep = smoothstep(-10.0, -520.0, e);
  vec2 q = vec2(along / 420.0, d / 300.0 + uTime * 0.05);
  float churn = fbm(q + vec2(fbm(q * 1.3 + uTime * 0.04), fbm(q * 1.1 - uTime * 0.03)) * 1.6);
  float roll = fract(churn * 4.0 - e / 900.0 - uTime * 0.05);
  float lip = smoothstep(0.72, 0.97, roll) * smoothstep(1.0, 0.97, roll);
  vec3 body = mix(vec3(0.085, 0.028, 0.16), vec3(0.008, 0.004, 0.018), deep);
  body *= 0.35 + churn * 1.1 + roll * 0.35;
  body += mix(vec3(0.42, 0.2, 0.75), vec3(0.75, 0.2, 0.4), uWarn * 0.6) * lip * (0.3 - deep * 0.26);
  // Eyes: a few pale pairs open in the dark, look about, blink, and close again. More of them,
  // and wider, when it's about to bite.
  vec2 g = vec2(along / 620.0, d / 440.0), id = floor(g), c = fract(g) - 0.5;
  float h = hash(id + 3.7), beat = uTime * (0.09 + h * 0.07) + h * 37.0;
  if (h < 0.42 + uWarn * 0.3) {
    vec2 m = c - (vec2(hash(id + 9.1), hash(id + 4.3)) - 0.5) * 0.4;
    vec2 px = m * vec2(620.0, 440.0);
    // Upright on the screen whichever way the front runs.
    vec2 up = vec2(px.x * -uN.y + px.y * uN.x, px.x * uN.x + px.y * uN.y);
    float size = 26.0 + hash(id + 6.6) * 26.0;
    float open = smoothstep(0.35, 0.42, fract(beat)) * smoothstep(0.97, 0.9, fract(beat));
    open *= smoothstep(0.0, 0.05, abs(fract(uTime * 0.21 + h * 5.0) - 0.5)); // a blink
    vec2 look = vec2(sin(uTime * 0.7 + h * 20.0), cos(uTime * 0.5 + h * 9.0)) * 0.22;
    for (int i = 0; i < 2; i++) {
      vec2 w = (up - vec2(i == 0 ? -size * 1.25 : size * 1.25, 0.0)) / size;
      float ball = length(w * vec2(1.0, 1.0 / max(0.05, 0.62 * open)));
      float white = smoothstep(1.0, 0.86, ball) * step(0.04, open);
      float pupil = smoothstep(0.42, 0.34, length((w - look) * vec2(1.35, 0.8)));
      vec3 iris = mix(vec3(0.72, 0.62, 1.0), vec3(1.0, 0.5, 0.5), uWarn);
      float inside = smoothstep(-90.0, -240.0, e);
      body = mix(body, iris * 1.15 * (1.0 - pupil), white * inside);
      body += iris * exp(-max(0.0, ball - 1.0) * 2.2) * 0.16 * open * inside;
    }
  }
  float a = smoothstep(50.0, -170.0, e);
  // The rim: a bright ragged thread along the edge with a soft violet glow behind it.
  float rim = exp(-abs(e + 25.0) / 60.0) * 0.55 + exp(-abs(e + 10.0 + wisp * 60.0) / 9.0) * 0.9;
  vec3 col = body + mix(vec3(0.62, 0.42, 1.0), vec3(1.0, 0.35, 0.55), uWarn * 0.6) * rim * (0.7 + uLunge * 0.9 + uWarn * (0.5 + 0.4 * sin(uTime * 9.0))) + vec3(0.36, 0.18, 0.62) * wisp;
  float alpha = min(1.0, max(max(a * 0.985, rim * 0.85), wisp * 0.8));
  gl_FragColor = vec4(col, alpha);
}`;

export class FrontView {
  mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private lunge = 0;
  private warn = 0;
  constructor() {
    this.mat = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, depthTest: true,
      uniforms: { uOff: { value: new THREE.Vector3() }, uN: { value: new THREE.Vector2(1, 0) }, uEdge: { value: -1e6 }, uTime: { value: 0 }, uLunge: { value: 0 }, uWarn: { value: 0 } },
    });
    const geo = new THREE.PlaneGeometry(420, 420);
    geo.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.renderOrder = 4;
    this.mesh.frustumCulled = false;
    this.mesh.layers.set(1);
  }
  bite() { this.lunge = 1; }
  /** The bite's wind-up began (event frontWarn): a quick surge of the rim. */
  warnUp() { this.lunge = Math.max(this.lunge, 0.35); }
  /** `around`: the world group's local point to centre the sheet on (under the camera). */
  update(s: GameState, t: number, dt: number, around: THREE.Vector3) {
    const f = s.system?.front;
    this.mesh.visible = !!f && (s.phase === "system" || s.phase === "jump" || s.phase === "lost");
    if (!f) return;
    this.lunge = Math.max(0, this.lunge - dt * 1.2);
    this.mesh.position.set(around.x, 0.25, around.z);
    const u = this.mat.uniforms;
    u.uOff.value.copy(this.mesh.position);
    u.uN.value.set(f.nx, f.ny);
    // In the wreck it rolls over everything.
    let extra = s.phase === "lost" ? s.phaseTime * 260 : 0;
    // (Wherever it was, it's on them within a few seconds: it comes up over the broken ship, eyes and all.)
    if (s.phase === "lost") extra = Math.max(extra, s.ship.pos.x * f.nx + s.ship.pos.y * f.ny - f.edge - 900 + s.phaseTime * 330);
    u.uEdge.value = damp(u.uEdge.value < -1e5 ? f.edge : u.uEdge.value, f.edge + extra, 8, dt);
    u.uTime.value = t;
    u.uLunge.value = this.lunge;
    // The wind-up: the rim swells, reddens and throbs while the bite is coming.
    this.warn = damp(this.warn, s.devourer.warning ? 1 : 0, 4, dt);
    u.uWarn.value = this.warn;
  }
  /** Screen direction the dark comes from (for the ink pass's edge), given the camera. */
  static screenDir(s: GameState, cam: THREE.Camera, worldGroup: THREE.Object3D) {
    const f = s.system?.front;
    if (!f) return new THREE.Vector2(-1, 0);
    const a = worldGroup.localToWorld(new THREE.Vector3(0, 0, 0)).project(cam);
    const b = worldGroup.localToWorld(new THREE.Vector3(-f.nx, 0, -f.ny)).project(cam);
    const v = new THREE.Vector2(b.x - a.x, b.y - a.y);
    return v.lengthSq() > 1e-8 ? v.normalize() : new THREE.Vector2(-1, 0);
  }
}
