// The little moths of the waves (WORLD FRAME), and the great shadow that passes over early on. They
// share Mother Moth's shape, plain enough to tell apart from the couch: a mite is small and pale, a
// flit is orange, a hulk is big and dark with a hot red glow. Wings, eyes, no legs.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { glow, onLayer1, toonGradient } from "../../three/kit";
import type { Enemy, SwarmKind } from "../sim/types.ts";
import { SHADOW_MOTH } from "../ui/icons.ts";
import { P, damp, svgTexture } from "./common";

const LOOK: Record<SwarmKind, { size: number; body: number; wing: number; eye: number; flap: number; glow: number }> = {
  mite: { size: 0.95, body: 0xf3ead8, wing: 0xcdbcf0, eye: 0xff9a3a, flap: 24, glow: 0xcdbcf0 },
  flit: { size: 1.35, body: 0x7a4a2a, wing: 0xf2963c, eye: 0xfff0b0, flap: 17, glow: 0xffa040 },
  hulk: { size: 2.5, body: 0x3a2c48, wing: 0x7c4a86, eye: 0xff4a2a, flap: 8, glow: 0xff4a2a },
};

let geos: { body: THREE.BufferGeometry; wing: THREE.BufferGeometry; eyes: THREE.BufferGeometry; plates: THREE.BufferGeometry } | null = null;
function parts() {
  if (geos) return geos;
  const ball = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 14, 10).scale(sx, sy, sz).translate(x, y, z);
  const body = mergeGeometries([ball(0.27, 0, 0, 0.2), ball(0.25, 0, 0, -0.12, 1, 0.9, 1.4), ball(0.05, 0.12, 0.18, 0.5), ball(0.05, -0.12, 0.18, 0.5)]);
  const leaf = (len: number, w: number, turn: number) => {
    const s = new THREE.Shape();
    s.moveTo(0, 0); s.bezierCurveTo(len * 0.3, w, len, w * 0.95, len, w * 0.15); s.bezierCurveTo(len * 0.95, -w * 0.5, len * 0.3, -w * 0.45, 0, 0);
    return new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false, curveSegments: 10 }).rotateX(Math.PI / 2).rotateY(turn);
  };
  const wing = mergeGeometries([leaf(0.95, 0.52, -0.22).translate(0.1, 0.05, 0.14), leaf(0.66, 0.42, 0.62).translate(0.1, 0.02, -0.08)]);
  const eyes = mergeGeometries([ball(0.1, 0.13, 0.12, 0.38), ball(0.1, -0.13, 0.12, 0.38)]);
  const plates = mergeGeometries([0, 1, 2].map((i) => new THREE.SphereGeometry(0.31 - i * 0.03, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.75, 0.7).translate(0, 0.05, 0.12 - i * 0.22)));
  return (geos = { body, wing, eyes, plates });
}
const mats = new Map<string, THREE.Material>();
const toonOf = (c: number) => { const k = `t${c}`; let m = mats.get(k); if (!m) mats.set(k, (m = new THREE.MeshToonMaterial({ color: c, gradientMap: toonGradient(), side: THREE.DoubleSide, emissive: c, emissiveIntensity: 0.28 }))); return m; };
const flatOf = (c: number) => { const k = `f${c}`; let m = mats.get(k); if (!m) mats.set(k, (m = new THREE.MeshBasicMaterial({ color: c }))); return m; };

export class Mothlet {
  root = new THREE.Group();
  private g = new THREE.Group();
  private wings: THREE.Mesh[] = [];
  private yaw: number | null = null;
  private halo: THREE.Sprite;
  constructor(private kind: SwarmKind, private id: number) {
    const k = LOOK[kind], q = parts();
    this.g.add(new THREE.Mesh(q.body, toonOf(k.body)));
    for (const s of [1, -1]) {
      const w = new THREE.Mesh(q.wing, toonOf(k.wing));
      w.scale.x = s;
      this.wings.push(w); this.g.add(w);
    }
    const eyes = new THREE.Mesh(q.eyes, flatOf(k.eye));
    this.g.add(eyes);
    if (kind === "hulk") this.g.add(new THREE.Mesh(q.plates, toonOf(0x8a8296)));
    this.halo = glow(k.glow, 1.5, 0.28);
    this.g.add(this.halo);
    this.root.add(this.g);
    this.g.scale.setScalar(k.size);
  }
  update(e: Enemy, t: number, dt: number) {
    const k = LOOK[this.kind];
    this.root.position.copy(P(e.x, e.y, 0.9 + Math.sin(t * 2.3 + this.id) * 0.15));
    const want = Math.atan2(Math.cos(e.facing), Math.sin(e.facing));
    if (this.yaw === null) this.yaw = want;
    const d = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
    this.yaw += d * (1 - Math.exp(-dt * 6));
    this.root.rotation.y = this.yaw;
    const f = Math.sin(t * k.flap + this.id * 1.3) * 0.7 + 0.15;
    this.wings[0].rotation.z = f; this.wings[1].rotation.z = -f;
    // (Hit: it jolts bigger for a moment.)
    this.g.scale.setScalar(damp(this.g.scale.x, k.size * (e.hurt < 0.12 ? 1.28 : 1), 22, dt));
  }
}

/** Mother Moth, high above, between us and the light: only her shadow, sweeping over the ship. */
export class PassingShadow {
  mesh: THREE.Mesh;
  private mat: THREE.MeshBasicMaterial;
  constructor() {
    this.mat = new THREE.MeshBasicMaterial({ map: svgTexture(SHADOW_MOTH, 512), transparent: true, opacity: 0, depthTest: false, depthWrite: false });
    this.mesh = onLayer1(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat));
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.renderOrder = 40;
    this.mesh.visible = false;
  }
  /** `k` 0..1 across (or -1: not there); `size` the ship's size (m). Returns how dark it is, 0..1. */
  update(k: number, size: number, t: number) {
    this.mesh.visible = k >= 0;
    if (k < 0) return 0;
    const w = size * 2.1, x = (k - 0.5) * size * 4.2;
    this.mesh.position.set(x, 3, -x * 0.25);
    this.mesh.scale.set(w * (0.86 + Math.sin(t * 2.2) * 0.14), w, 1);
    this.mesh.rotation.z = -1.35;
    const dark = Math.max(0, 1 - Math.abs(k - 0.5) * 2.4);
    this.mat.opacity = Math.min(0.62, dark * 0.9);
    return dark;
  }
}

/** Once the ship's broken up, what did it hangs about the wreck, so the picture says it too. */
export class Culprits {
  group = new THREE.Group();
  private kind = "";
  private bits: { root: THREE.Object3D; step: (t: number, dt: number, i: number) => void }[] = [];
  constructor(private raider: (id: number) => { root: THREE.Object3D; update: (e: Enemy, t: number, dt: number) => void }) {}
  update(kind: string, size: number, t: number, dt: number) {
    if (kind !== this.kind) {
      this.kind = kind;
      this.group.clear(); this.bits = [];
      if (kind === "moths") for (let i = 0; i < 9; i++) {
        const k: SwarmKind = i === 0 ? "hulk" : i % 3 === 0 ? "flit" : "mite", m = new Mothlet(k, i);
        const e = { x: 0, y: 0, facing: 0, hurt: 9 } as Enemy;
        this.bits.push({ root: m.root, step: (tt, d) => {
          const a = tt * (i % 2 ? 0.5 : -0.42) + i * 2.4, r = size * (24 + (i % 4) * 6), nx = Math.cos(a) * r, ny = Math.sin(a) * r * 0.8;
          e.facing = Math.atan2(ny - e.y, nx - e.x); e.x = nx; e.y = ny;
          m.update(e, tt, d); m.root.position.set(nx / 50, 2.2 + (i % 3) * 0.4, ny / 50);
        } });
      }
      if (kind === "raiders") for (let i = 0; i < 4; i++) {
        const m = this.raider(i), e = { id: i, kind: "raider", mode: "chase", x: 0, y: 0, vx: 0, vy: 0, facing: 0, hp: 3, maxHp: 3, hurt: 9, fireIn: 9, aiming: false, seen: true } as unknown as Enemy;
        this.bits.push({ root: m.root, step: (tt, d) => {
          const a = tt * 0.4 + i * 1.57, r = size * 36, nx = Math.cos(a) * r, ny = Math.sin(a) * r * 0.75;
          e.vx = (nx - e.x) / Math.max(d, 0.001); e.vy = (ny - e.y) / Math.max(d, 0.001); e.facing = Math.atan2(e.vy, e.vx); e.x = nx; e.y = ny;
          m.update(e, tt, d); m.root.position.set(nx / 50, 2, ny / 50);
        } });
      }
      if (kind === "rocks") for (let i = 0; i < 7; i++) {
        const g = new THREE.DodecahedronGeometry(1, 1), p = g.attributes.position;
        for (let v = 0; v < p.count; v++) { const q = 0.82 + 0.3 * Math.abs(Math.sin(p.getX(v) * 5.1 + p.getY(v) * 3.7 + p.getZ(v) * 4.3 + i)); p.setXYZ(v, p.getX(v) * q, p.getY(v) * q, p.getZ(v) * q); }
        g.computeVertexNormals();
        const m = new THREE.Mesh(g, toonOf(0x8d7a68)); m.scale.setScalar(0.9 + (i * 37 % 5) * 0.32);
        this.bits.push({ root: m, step: (tt) => { const a = i * 0.9 + tt * 0.05, r = i < 2 ? size * 0.12 : size * (0.42 + (i % 3) * 0.13); m.position.set(Math.cos(a) * r, 1.6, Math.sin(a) * r * 0.8); m.rotation.set(tt * 0.3 + i, tt * 0.22, i); } });
      }
      for (const b of this.bits) this.group.add(b.root);
    }
    this.bits.forEach((b, i) => b.step(t, dt, i));
  }
}

/** A tailwind: long pale streaks rushing up from behind. */
export class Wind {
  mesh: THREE.InstancedMesh;
  private at = Array.from({ length: 46 }, (_, i) => ({ x: ((i * 61) % 46) / 46 - 0.5, z: ((i * 29) % 46) / 46, v: 0.8 + ((i * 17) % 10) / 14 }));
  private m = new THREE.Matrix4();
  private k = 0;
  constructor() {
    this.mesh = onLayer1(new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.02, 1), new THREE.MeshBasicMaterial({ color: 0xcff4ff, transparent: true, opacity: 0, depthWrite: false }), this.at.length));
    this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  update(on: boolean, size: number, dt: number) {
    this.k = damp(this.k, on ? 1 : 0, 3, dt);
    this.mesh.visible = this.k > 0.02;
    if (!this.mesh.visible) return;
    (this.mesh.material as THREE.MeshBasicMaterial).opacity = this.k * 0.55;
    this.at.forEach((b, i) => {
      b.z = (b.z + 1 - dt * b.v * 1.5) % 1;
      this.m.makeScale(1, 1, size * 0.2 * b.v).setPosition(b.x * size * 3.4, -0.6, (b.z - 0.5) * size * 2.6);
      this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
