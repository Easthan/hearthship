// The journey through a system (rules v2, WORLD FRAME; lives in the view's world group): the
// biome's space (background colour, deep haze, dust streaming past), the route as a soft faint
// lane with little buoy lights along its edges, the jump beacon at its far end (a bright tower of
// light you can see from afar), the scenery sliding past in parallax (planets, moons, belts,
// stations, wrecks, far suns: all built from their seeds), and a soft gold halo under the goal.
//
// Parallax: a scenery piece at `depth` d is drawn at ship + (piece - ship) * (1 - d), lower down
// and smaller, so far things slide past slowly and near ones quickly.
import * as THREE from "three";
import { glow, mesh, onLayer1, PAL, toon } from "../../three/kit";
import type { GameState, Scenery, StarSystem } from "../sim/types.ts";
import { type BiomeLook, biomeLook, rng } from "./biomes";
import { P, additive, damp } from "./common";
import { Planet, planetSpec, reach } from "./planets";

export const SINK = Math.cos(THREE.MathUtils.degToRad(56)) / Math.sin(THREE.MathUtils.degToRad(56));
/** How far below the hull the whole world group sits (m): everything outside is under the ship,
 *  so nothing outside ever draws through it (index.ts lowers the group by this). */
export const WORLD_SINK = 2.6;
/** A world point pushed down by h meters, keeping its place on screen. */
export function sunk(x: number, y: number, h: number) { const v = P(x, y, -h); v.z -= h * SINK; return v; }

let softTex: THREE.Texture | null = null;
function soft() {
  if (softTex) return softTex;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, "rgba(255,255,255,0.9)"); grd.addColorStop(0.5, "rgba(255,255,255,0.35)"); grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  softTex = new THREE.CanvasTexture(c);
  return softTex;
}

// ------------------------------------------------------------------ the lane

const laneVert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const laneFrag = /* glsl */ `
uniform vec3 uCol;
uniform float uTime;
uniform float uLen;
varying vec2 vUv;
void main() {
  float across = abs(vUv.x - 0.5) * 2.0;
  float edge = smoothstep(0.955, 0.985, across) * (1.0 - smoothstep(0.985, 1.0, across));
  float fill = 0.018 * (1.0 - across * 0.7);
  // Soft dashes down the middle, flowing toward the beacon.
  float d = vUv.y * uLen / 420.0 - uTime * 0.35;
  float dash = smoothstep(0.03, 0.0, abs(vUv.x - 0.5) - 0.004) * smoothstep(0.5, 0.2, abs(fract(d) - 0.5)) * 0.18;
  float a = edge * 0.22 + fill + dash * 0.6;
  gl_FragColor = vec4(uCol, a);
}`;

function laneMesh(sys: StarSystem, col: number) {
  const pts = sys.route.pts, half = sys.route.width / 2;
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  let run = 0;
  const N = pts.length;
  for (let i = 0; i < N; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N - 1, i + 1)];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const tx = (b.x - a.x) / l, ty = (b.y - a.y) / l, nx = -ty, ny = tx;
    if (i > 0) run += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    for (const sd of [-1, 1]) {
      const v = P(pts[i].x + nx * half * sd, pts[i].y + ny * half * sd);
      pos.push(v.x, 0, v.z);
      uv.push(sd < 0 ? 0 : 1, run / Math.max(1, sys.route.length));
    }
    if (i > 0) { const k = i * 2; index.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  const mat = new THREE.ShaderMaterial({
    vertexShader: laneVert, fragmentShader: laneFrag, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uCol: { value: new THREE.Color(col) }, uTime: { value: 0 }, uLen: { value: sys.route.length } },
  });
  const m = new THREE.Mesh(geo, mat);
  m.layers.set(1);
  m.frustumCulled = false;
  return m;
}

// ------------------------------------------------------------------ the beacon

class Beacon {
  root = new THREE.Group();
  private pillar: THREE.Mesh;
  private rings: THREE.Mesh[] = [];
  private glows: THREE.Sprite[] = [];
  private lamp: THREE.MeshBasicMaterial;
  constructor(r: number, col: number) {
    // A little lighthouse station: a ring platform, a tower, a crystal lamp.
    const b = this.root;
    b.add(mesh(new THREE.CylinderGeometry(2.2, 2.6, 0.5, 28), toon(PAL.metalDark), 0, -0.4, 0));
    b.add(mesh(new THREE.TorusGeometry(2.4, 0.18, 8, 32), toon(0xd9a441), 0, -0.15, 0).rotateX(Math.PI / 2));
    b.add(mesh(new THREE.CylinderGeometry(0.5, 0.9, 2.6, 12), toon(0xe8e0d0), 0, 1.1, 0));
    for (let i = 0; i < 3; i++) b.add(mesh(new THREE.CylinderGeometry(0.62 - i * 0.07, 0.62 - i * 0.07, 0.14, 12), toon(0xd24b3a), 0, 0.3 + i * 0.8, 0));
    this.lamp = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const crystal = mesh(new THREE.OctahedronGeometry(0.7), this.lamp, 0, 3.2, 0);
    crystal.scale.y = 1.5;
    crystal.castShadow = false;
    b.add(crystal);
    // The light: a tall soft pillar and big glows, seen from far off.
    this.pillar = onLayer1(new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.6, 30, 20, 1, true), additive(col, 0.18)));
    this.pillar.position.y = 15;
    b.add(this.pillar);
    for (const [s, o] of [[9, 0.9], [22, 0.45], [48, 0.18]] as const) { const g = glow(col, s, o); g.position.y = 3.2; b.add(g); this.glows.push(g); }
    // Rings on the plane round it: the "pull the lever here" zone.
    for (let i = 0; i < 3; i++) {
      const m = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 96), additive(col, 0.5)));
      m.rotation.x = -Math.PI / 2;
      m.scale.setScalar(r / 50);
      b.add(m);
      this.rings.push(m);
    }
  }
  update(t: number, ready: boolean, near: boolean) {
    this.root.rotation.y = t * 0.2;
    const k = ready ? 1 : 0.55;
    (this.pillar.material as THREE.MeshBasicMaterial).opacity = (0.14 + Math.sin(t * 2) * 0.03) * (ready ? 1.8 : 1);
    this.glows.forEach((g, i) => { (g.material as THREE.SpriteMaterial).opacity = [0.9, 0.45, 0.18][i] * k * (1 + Math.sin(t * 3 + i) * 0.1); });
    this.rings.forEach((m, i) => {
      const ph = (t * 0.4 + i / 3) % 1;
      m.scale.setScalar(this.ringR * (0.55 + ph * 0.6));
      (m.material as THREE.MeshBasicMaterial).opacity = (1 - ph) * (ready ? 0.7 : 0.3) * (near ? 1.4 : 1);
    });
    this.lamp.color.setHex(ready && Math.sin(t * 8) > 0 ? 0xffffff : 0xe8fbff);
  }
  ringR = 10;
}

// ------------------------------------------------------------------ scenery

interface SceneryView { s: Scenery; root: THREE.Group; planet: Planet | null; spin: number; scale: number }

function stationModel(r: () => number, size: number, col: number) {
  const g = new THREE.Group();
  const ring = mesh(new THREE.TorusGeometry(1, 0.12, 8, 36), toon(0xa8a498));
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  g.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.6, 14), toon(0x7a7670)));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const sp = mesh(new THREE.BoxGeometry(1, 0.07, 0.07), toon(0x6a6660), Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5);
    sp.rotation.y = -a;
    g.add(sp);
  }
  const panels = 2 + Math.floor(r() * 3);
  for (let i = 0; i < panels; i++) {
    const a = r() * Math.PI * 2;
    const p = mesh(new THREE.BoxGeometry(0.9, 0.03, 0.4), toon(0x2a4a8a), Math.cos(a) * 1.6, 0, Math.sin(a) * 1.6);
    p.rotation.y = -a;
    g.add(p);
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const w = glow(i % 3 ? 0xffd27a : col, 0.35, 0.9);
    w.position.set(Math.cos(a), 0.1, Math.sin(a));
    g.add(w);
  }
  g.scale.setScalar(size);
  return g;
}

function wreckModel(r: () => number, size: number, metal: number) {
  const g = new THREE.Group();
  const n = 3 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) {
    const m = mesh(new THREE.BoxGeometry(0.4 + r() * 1.1, 0.2 + r() * 0.3, 0.3 + r() * 0.8), toon(i % 3 ? metal : 0xb8643a));
    m.position.set((r() - 0.5) * 1.6, (r() - 0.5) * 0.4, (r() - 0.5) * 1.6);
    m.rotation.set(r() * 3, r() * 3, r() * 3);
    g.add(m);
  }
  // A broken hull ring and a dead window or two.
  const ring = mesh(new THREE.TorusGeometry(0.7, 0.1, 6, 16, Math.PI * (1 + r() * 0.6)), toon(metal));
  ring.rotation.set(r() * 3, r() * 3, 0);
  g.add(ring);
  const w = glow(0xffb060, 0.5, 0.5);
  w.position.set(0.3, 0.3, 0);
  g.add(w);
  g.scale.setScalar(size);
  return g;
}

function beltModel(r: () => number, half: number, look: BiomeLook) {
  const g = new THREE.Group();
  const n = 26 + Math.floor(r() * 18);
  const geo = new THREE.DodecahedronGeometry(1, 0);
  for (let i = 0; i < n; i++) {
    const along = (r() * 2 - 1) * half / 50, across = (r() - 0.5) * (2 + r() * 4);
    const sz = 0.3 + r() * r() * 1.6;
    const m = mesh(geo, toon(look.rock[Math.floor(r() * look.rock.length)]), along, (r() - 0.5) * 2, across);
    m.scale.set(sz, sz * (0.6 + r() * 0.4), sz * (0.7 + r() * 0.5));
    m.rotation.set(r() * 3, r() * 3, r() * 3);
    m.castShadow = false;
    g.add(m);
  }
  if (look.dustKind === "frost") for (let i = 0; i < 8; i++) { const s = glow(0xffffff, 0.6, 0.8); s.position.set((r() * 2 - 1) * half / 50, 0.5, (r() - 0.5) * 3); g.add(s); }
  return g;
}

// ------------------------------------------------------------------ the whole journey

export class JourneyView {
  /** In the world group. */
  group = new THREE.Group();
  /** Scene-level dust (around the camera). */
  dust: THREE.Points;
  private dustPos: Float32Array;
  private dustSpread = 140;
  private sys: StarSystem | null = null;
  private lane: THREE.Mesh | null = null;
  private beacon: Beacon | null = null;
  private buoys: { s: THREE.Sprite; ph: number }[] = [];
  private scenery: SceneryView[] = [];
  private haze: { s: THREE.Sprite; x: number; y: number; depth: number }[] = [];
  private goal: THREE.Group;
  private goalRing: THREE.Mesh;
  private goalGlow: THREE.Sprite;
  private bg = new THREE.Color(0x0b0a12);
  look: BiomeLook = biomeLook(null);

  constructor(private scene: THREE.Scene) {
    // Dust streaming past just below the ship (biome-coloured, sized per biome).
    const n = 220;
    this.dustPos = new Float32Array(n * 3);
    const cols = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      this.dustPos.set([(Math.random() - 0.5) * this.dustSpread, -2 - Math.random() * 6, (Math.random() - 0.5) * this.dustSpread], i * 3);
      cols.set([1, 1, 1], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.dustPos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    this.dust = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.25, map: soft(), vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.dust.layers.set(1);
    this.dust.frustumCulled = false;
    scene.add(this.dust);
    // The goal's halo.
    this.goal = new THREE.Group();
    this.goalRing = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 72), additive(0xffd27a, 0.6)));
    this.goalRing.rotation.x = -Math.PI / 2;
    this.goalGlow = glow(0xffd27a, 4, 0.3);
    this.goal.add(this.goalRing, this.goalGlow);
    this.group.add(this.goal);
  }

  private build(sys: StarSystem) {
    for (const v of this.scenery) { this.group.remove(v.root); v.planet?.dispose(); }
    this.scenery = [];
    for (const h of this.haze) this.group.remove(h.s);
    this.haze = [];
    for (const b of this.buoys) this.group.remove(b.s);
    this.buoys = [];
    if (this.lane) { this.group.remove(this.lane); this.lane.geometry.dispose(); this.lane = null; }
    if (this.beacon) { this.group.remove(this.beacon.root); this.beacon = null; }
    const look = this.look = biomeLook(sys.biome);
    const r = rng(sys.look ^ 0x7777);
    this.bg.setHex(look.bg).lerp(new THREE.Color(look.haze[Math.floor(r() * 3)]), 0.04 + r() * 0.04);
    // Dust colours.
    const cols = this.dust.geometry.attributes.color as THREE.BufferAttribute;
    const c = new THREE.Color();
    for (let i = 0; i < cols.count; i++) { c.setHex(look.dust[i % look.dust.length]); cols.setXYZ(i, c.r, c.g, c.b); }
    cols.needsUpdate = true;
    (this.dust.material as THREE.PointsMaterial).size = look.dustSize * 2.2;
    // The lane and its buoys.
    this.lane = laneMesh(sys, look.lane);
    this.group.add(this.lane);
    const pts = sys.route.pts;
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.y - a.y);
      const nx = -(b.y - a.y) / l, ny = (b.x - a.x) / l;
      for (let d = 700 - acc; d < l; d += 700) {
        const x = a.x + (b.x - a.x) * d / l, y = a.y + (b.y - a.y) * d / l;
        for (const sd of [-1, 1]) {
          const s = glow(look.lane, 1.6, 0.5);
          s.position.copy(P(x + nx * sd * sys.route.width / 2, y + ny * sd * sys.route.width / 2, 0.2));
          this.group.add(s);
          this.buoys.push({ s, ph: r() * 6 });
        }
      }
      acc = (acc + l) % 700;
    }
    // The beacon.
    this.beacon = new Beacon(sys.beacon.r, look.beacon);
    this.beacon.ringR = sys.beacon.r / 50;
    this.beacon.root.position.copy(P(sys.beacon.x, sys.beacon.y));
    this.group.add(this.beacon.root);
    // Deep haze: big soft clouds in the biome's colours.
    const hz = 18;
    for (let i = 0; i < hz; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft(), color: look.haze[i % 3], transparent: true, opacity: look.hazeAlpha * (0.25 + r() * 0.4), depthWrite: false, blending: THREE.AdditiveBlending }));
      const size = 60 + r() * 110;
      s.scale.set(size, size * (0.5 + r() * 0.5), 1);
      s.layers.set(1);
      this.group.add(s);
      const along = r() * (sys.route.length + 3000) - 1500;
      const at = pts[0];
      this.haze.push({ s, x: at.x + (r() - 0.5) * 9000, y: at.y - along, depth: 0.75 + r() * 0.2 });
    }
    // Scenery from the seeds.
    for (const sc of sys.scenery) {
      const sr = rng(sc.look);
      const root = new THREE.Group();
      let planet: Planet | null = null;
      let scale = 1;
      switch (sc.kind) {
        case "planet": case "moon": {
          planet = new Planet(planetSpec(sc.look, sc.kind === "moon" ? "moon" : "scenery", look));
          root.add(planet.root);
          scale = sc.r / 50;
          planet.root.scale.setScalar(scale);
          break;
        }
        case "belt": root.add(beltModel(sr, sc.r, look)); root.rotation.y = -sc.angle; break;
        case "station": root.add(stationModel(sr, sc.r / 50, look.beacon)); break;
        case "wreck": root.add(wreckModel(sr, sc.r / 50 * 0.7, look.metal[Math.floor(sr() * look.metal.length)])); break;
        case "star": {
          const col = look.suns[Math.floor(sr() * look.suns.length)];
          const core = new THREE.Mesh(new THREE.SphereGeometry(sc.r / 50, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff6e0 }));
          core.layers.set(1);
          root.add(core);
          for (const [k, o] of [[2.6, 0.7], [5, 0.35], [10, 0.14]] as const) root.add(glow(col, (sc.r / 50) * k, o));
          break;
        }
      }
      this.group.add(root);
      this.scenery.push({ s: sc, root, planet, spin: (sr() - 0.5) * 0.2, scale: sc.kind === "planet" || sc.kind === "moon" ? scale * reach(planet!.spec) : sc.kind === "star" ? sc.r / 50 : 3 });
    }
    // The system's own star (far off to one side).
    {
      const st = sys.star, col = look.suns[0];
      const root = new THREE.Group();
      const core = new THREE.Mesh(new THREE.SphereGeometry(st.r / 50, 32, 20), new THREE.MeshBasicMaterial({ color: 0xfff4d8 }));
      core.layers.set(1);
      root.add(core);
      for (const [k, o] of [[2.4, 0.75], [4.5, 0.38], [9, 0.15]] as const) root.add(glow(col, (st.r / 50) * k, o));
      this.group.add(root);
      this.scenery.push({ s: { id: -1, kind: "star", x: st.x, y: st.y, r: st.r, angle: 0, depth: 0.9, look: 0 }, root, planet: null, spin: 0, scale: 1 });
    }
  }

  update(s: GameState, t: number, dt: number, around: THREE.Vector3, moved: { x: number; y: number }, camPos: THREE.Vector3) {
    const sys = s.system;
    const on = !!sys && (s.phase === "system" || s.phase === "jump" || s.phase === "lost" || s.phase === "won");
    if (sys !== this.sys) { this.sys = sys; if (sys) this.build(sys); }
    this.group.visible = on;
    // The sky's colour follows the biome (dark violet between systems).
    const want = on ? this.bg : new THREE.Color(0x0b0a12);
    const bg = this.scene.background as THREE.Color;
    if (bg?.isColor) bg.lerp(want, 1 - Math.exp(-dt * 2));
    const dm = this.dust.material as THREE.PointsMaterial;
    dm.opacity = damp(dm.opacity, on ? 0.75 : 0, 3, dt);
    this.updateDust(t, dt, around, moved);
    if (!on || !sys) return;
    const ship = s.ship.pos;
    if (this.lane) ((this.lane.material as THREE.ShaderMaterial).uniforms.uTime.value = t);
    for (const b of this.buoys) (b.s.material as THREE.SpriteMaterial).opacity = 0.35 + Math.sin(t * 2 + b.ph) * 0.15;
    const ready = sys.goalFor === "jump" || sys.leverOpen;
    this.beacon?.update(t, ready, sys.atBeacon);
    for (const h of this.haze) {
      const x = ship.x + (h.x - ship.x) * (1 - h.depth), y = ship.y + (h.y - ship.y) * (1 - h.depth);
      h.s.position.copy(sunk(x, y, 200 + h.depth * 60));
    }
    // Scenery: far below the play plane, pushed straight away from the camera (so it keeps its
    // place on screen but shrinks with distance), with parallax: the deeper it is, the slower it
    // slides past and the closer in toward the route it shows.
    this.group.updateMatrixWorld();
    const cam = this.group.worldToLocal(camPos.clone());
    const base = new THREE.Vector3(), dir = new THREE.Vector3();
    for (const v of this.scenery) {
      const d = v.s.depth, k = 1 - d * 0.4;
      base.copy(P(ship.x + (v.s.x - ship.x) * k, ship.y + (v.s.y - ship.y) * k));
      dir.subVectors(base, cam).normalize();
      const h = 26 + v.scale * 1.2 + d * 190;
      v.root.position.copy(base).addScaledVector(dir, h / Math.max(0.2, -dir.y));
      v.planet?.update(t);
      if (v.s.kind === "belt" || v.s.kind === "wreck" || v.s.kind === "station") v.root.children[0].rotation.y = t * v.spin;
    }
    // The goal's halo (one goal at a time; the rules pick it).
    const gp = sys.places.find((p) => p.id === sys.goal && p.state !== "done" && p.state !== "eaten");
    this.goal.visible = !!gp;
    if (gp) {
      const r = (gp.r + 90) / 50;
      this.goal.position.copy(P(gp.x, gp.y, 0.05));
      const pulse = 1 + Math.sin(t * 3) * 0.04;
      this.goalRing.scale.setScalar(r * pulse);
      (this.goalRing.material as THREE.MeshBasicMaterial).opacity = 0.35 + Math.sin(t * 3) * 0.15;
      this.goalGlow.scale.setScalar(r * 2.6);
      (this.goalGlow.material as THREE.SpriteMaterial).opacity = 0.14;
    }
  }

  private updateDust(t: number, dt: number, around: THREE.Vector3, moved: { x: number; y: number }) {
    const pos = this.dust.geometry.attributes.position as THREE.BufferAttribute;
    const sp = this.dustSpread, kind = this.look.dustKind;
    for (let j = 0; j < pos.count; j++) {
      let x = pos.getX(j) - (moved.x / 50) * 0.8, z = pos.getZ(j) - (moved.y / 50) * 0.8;
      // Embers rise (toward the top of the screen); plankton sways; sand and frost drift.
      if (kind === "ember") z -= dt * 1.2;
      else if (kind === "plankton") x += Math.sin(t * 0.8 + j) * dt * 0.6;
      else z += dt * 0.3;
      if (x > around.x + sp / 2) x -= sp; else if (x < around.x - sp / 2) x += sp;
      if (z > around.z + sp / 2) z -= sp; else if (z < around.z - sp / 2) z += sp;
      pos.setXYZ(j, x, pos.getY(j), z);
    }
    pos.needsUpdate = true;
  }

  /** Where the beacon is (world group coords), for the camera's beacon push. */
  beaconAt() { return this.beacon?.root.position.clone() ?? null; }
}

