// The Devourer (rules v2): a dark front sweeping across the system (WORLD FRAME; lives in the
// view's world group). Purple-black and soft, a little alive: its edge boils with slow tendrils
// and a violet rim, the dark behind it churns, and faint motes drift in it. Whatever it passes is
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
  float wisp = smoothstep(0.58, 0.78, fbm(vec2(along / 140.0, d / 200.0 - uTime * 0.18))) * smoothstep(260.0, 10.0, e);
  if (e > 270.0) discard;
  // The body: a violet haze just inside the edge, deepening to near-black, slowly churning.
  float churn = fbm(vW / 380.0 + vec2(uTime * 0.05, -uTime * 0.035));
  float deep = smoothstep(-30.0, -650.0, e);
  vec3 body = mix(vec3(0.2, 0.08, 0.32), vec3(0.018, 0.009, 0.034), deep);
  body *= 0.7 + churn * 0.6;
  // Motes: dim violet sparks drifting deep inside.
  vec2 g = vW / 60.0 + vec2(uTime * 0.4, uTime * 0.17);
  float mote = smoothstep(0.985, 1.0, hash(floor(g))) * smoothstep(0.45, 0.0, length(fract(g) - 0.5));
  body += vec3(0.6, 0.4, 0.9) * mote * deep * 0.7;
  float a = smoothstep(50.0, -200.0, e);
  // The rim: a soft violet glow along the edge.
  float rim = exp(-abs(e + 25.0) / 48.0);
  vec3 col = body + mix(vec3(0.62, 0.42, 1.0), vec3(1.0, 0.35, 0.55), uWarn * 0.6) * rim * (0.6 + uLunge * 0.9 + uWarn * (0.5 + 0.4 * sin(uTime * 9.0))) + vec3(0.3, 0.15, 0.5) * wisp;
  float alpha = max(max(a * 0.96, rim * 0.8), wisp * 0.75);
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
    const extra = s.phase === "lost" ? s.phaseTime * 260 : 0;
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
