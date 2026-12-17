// Power you can see (design §6.1–6.2): every bead flies from where it was made into the Core in its
// kind's color and shape, banked beads circle the Core, and a surge braids them up the power line,
// swelling at each part it passes, then bursts into the jump drive (or, at the boss, the Lance).
import * as THREE from "three";
import { glow } from "../../three/kit";
import { CORE, JUMP_DRIVE } from "../sim/layout.ts";
import type { GameState, PowerKind, Surge } from "../sim/types.ts";
import { POWER_KINDS } from "../sim/types.ts";
import { P, POWER_HEX, X, Z, clamp, lerp, smooth } from "./common";
import type { Fx } from "./fx";

function starGeo(r: number) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
    (i ? s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr));
  }
  return new THREE.ExtrudeGeometry(s, { depth: r * 0.5, bevelEnabled: false }).center();
}
function heartGeo(r: number) {
  const s = new THREE.Shape();
  s.moveTo(0, -r);
  s.bezierCurveTo(r * 1.3, -r * 0.1, r * 0.9, r * 1.0, 0, r * 0.45);
  s.bezierCurveTo(-r * 0.9, r * 1.0, -r * 1.3, -r * 0.1, 0, -r);
  const g = new THREE.ExtrudeGeometry(s, { depth: r * 0.45, bevelEnabled: false }).center();
  g.rotateZ(Math.PI);
  // Stripes in every power color: a colored band per height.
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
  const cols = [0xffc94d, 0x7cc8ff, 0xff8a3a, 0x63d97a, 0x3fe0c6, 0xff6f9a].map((c) => new THREE.Color(c));
  for (let i = 0; i < pos.count; i++) { const c = cols[Math.floor(((pos.getY(i) / r + 1) / 2) * 5.99 + 6) % 6]; col.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

/** Each kind's shape (never color alone, for colorblind players). */
const GEO: Record<PowerKind, THREE.BufferGeometry> = {
  hit: new THREE.OctahedronGeometry(0.17),
  dodge: new THREE.TorusGeometry(0.12, 0.05, 8, 20),
  repair: starGeo(0.18),
  delivery: new THREE.BoxGeometry(0.2, 0.2, 0.2),
  tune: new THREE.SphereGeometry(0.13, 16, 12),
  catch: new THREE.TetrahedronGeometry(0.17),
  clutch: heartGeo(0.18),
};
const MAT = {} as Record<PowerKind, THREE.MeshBasicMaterial>;
for (const k of POWER_KINDS) MAT[k] = k === "clutch" ? new THREE.MeshBasicMaterial({ vertexColors: true }) : new THREE.MeshBasicMaterial({ color: POWER_HEX[k] });

class BeadMesh {
  root = new THREE.Group();
  mesh: THREE.Mesh;
  halo: THREE.Sprite;
  kind: PowerKind;
  constructor(kind: PowerKind) {
    this.kind = kind;
    this.mesh = new THREE.Mesh(GEO[kind], MAT[kind]);
    this.halo = glow(POWER_HEX[kind], 0.7, 0.75);
    this.root.add(this.mesh, this.halo);
    this.root.traverse((o) => { o.layers.set(1); });
  }
}

const CORE_P = P(CORE.x, CORE.y, 1.0);
const LINE_BOTTOM = 716, LINE_TOP = JUMP_DRIVE.y;
const RAIL_H = 0.45;

export class PowerView {
  group = new THREE.Group();
  private pools = new Map<PowerKind, BeadMesh[]>();
  private used = new Map<PowerKind, number>();
  private head = glow(0xb8fbff, 1.2, 0);
  private headLight = new THREE.PointLight(0x9ff6ff, 0, 7, 2);
  private lance: THREE.Mesh;
  private lanceT = 0;
  private lanceFrom = new THREE.Vector3();
  private lanceTo = new THREE.Vector3();
  private lanceEyes = false;
  private lastSurge = -1;
  private surgeKinds: PowerKind[] = [];
  private surgeCounts: number[] = [];
  /** 0..1 swell of the surge now on the line (for sound and the camera). */
  swell = 0;

  constructor(private fx: Fx) {
    this.group.add(this.head, this.headLight);
    this.lance = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfff1c0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.lance.layers.set(1);
    this.group.add(this.lance);
  }

  private take(kind: PowerKind) {
    const pool = this.pools.get(kind) ?? [];
    this.pools.set(kind, pool);
    const n = this.used.get(kind) ?? 0;
    this.used.set(kind, n + 1);
    if (!pool[n]) { pool[n] = new BeadMesh(kind); this.group.add(pool[n].root); }
    const b = pool[n];
    b.root.visible = true;
    return b;
  }

  /** The Lance: the jump drive's beam into the boss when a surge lands. */
  fireLance(from: THREE.Vector3, to: THREE.Vector3, eyes: boolean) {
    this.lanceT = 1; this.lanceFrom.copy(from); this.lanceTo.copy(to); this.lanceEyes = eyes;
  }

  update(s: GameState, t: number, dt: number) {
    for (const k of POWER_KINDS) this.used.set(k, 0);

    // Beads in flight: an arc from where they were made to the Core.
    for (const bd of s.beads) {
      const b = this.take(bd.kind);
      const k = smooth(bd.t);
      const from = P(bd.fromX, bd.fromY, 0.9);
      b.root.position.lerpVectors(from, CORE_P, k);
      b.root.position.y += Math.sin(bd.t * Math.PI) * 1.6 + k * 0.5;
      b.mesh.rotation.set(t * 2 + bd.id, t * 2.6, 0);
      b.root.scale.setScalar(1 + Math.sin(bd.t * Math.PI) * 0.25);
    }

    // Banked beads circle the Core, more of them = a fuller Core.
    const bank = s.core.bank;
    const n = Math.min(bank.length, 30);
    for (let i = 0; i < n; i++) {
      const bk = bank[bank.length - 1 - i];
      const b = this.take(bk.kind);
      const ring = Math.floor(i / 10), j = i % 10, per = Math.min(10, n - ring * 10);
      const a = t * (1.6 - ring * 0.3) + (j / per) * Math.PI * 2 + ring;
      const r = 1.0 + ring * 0.26;
      b.root.position.set(CORE_P.x + Math.cos(a) * r, CORE_P.y + 0.05 + ring * 0.24 + Math.sin(a * 2 + i) * 0.06, CORE_P.z + Math.sin(a) * r);
      b.mesh.rotation.set(t * 1.5, t * 2 + i, 0);
      b.root.scale.setScalar(1.25);
    }

    // A surge on the line.
    const sg = s.surge;
    if (sg) this.drawSurge(sg, t);
    else {
      this.swell = Math.max(0, this.swell - dt * 2);
      (this.head.material as THREE.SpriteMaterial).opacity = 0;
      this.headLight.intensity = 0;
    }

    // Hide what's unused.
    for (const [k, pool] of this.pools) { const u = this.used.get(k) ?? 0; for (let i = u; i < pool.length; i++) pool[i].root.visible = false; }

    // The Lance.
    this.lanceT = Math.max(0, this.lanceT - dt * 2.2);
    const lm = this.lance.material as THREE.MeshBasicMaterial;
    lm.opacity = this.lanceT * 0.9;
    this.lance.visible = this.lanceT > 0;
    if (this.lance.visible) {
      const d = this.lanceTo.clone().sub(this.lanceFrom);
      const w = (this.lanceEyes ? 0.38 : 0.22) * (0.4 + this.lanceT);
      this.lance.position.copy(this.lanceFrom).addScaledVector(d, 0.5);
      this.lance.scale.set(w, d.length(), w);
      this.lance.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      lm.color.setHex(this.lanceEyes ? 0xfff6d0 : 0xb8fbff);
    }
  }

  private drawSurge(sg: Surge, t: number) {
    if (sg.id !== this.lastSurge) {
      this.lastSurge = sg.id;
      this.surgeKinds = sg.kinds.slice();
      this.surgeCounts = this.surgeKinds.map((k) => Math.min(5, Math.max(1, Math.round(Math.sqrt(sg.counts[k] * 2)))));
      this.fx.pop(CORE_P.clone().add(new THREE.Vector3(0, 0.6, 0)), 0xb8fbff, 1.6);
    }
    // How swollen it is: grows with every part it has passed (power x boost so far vs. at the Core).
    const base = sg.basePower * sg.baseBoost;
    const now = sg.reached > 0 ? sg.steps[sg.reached - 1].power * sg.steps[sg.reached - 1].boost : base;
    const grow = clamp(Math.log2(Math.max(1, now / Math.max(1, base))) / 3, 0, 1.4);
    const size = 1 + Math.min(1.6, Math.log10(Math.max(10, now)) - 1) * 0.35 + grow * 0.6;
    this.swell = clamp(size / 2.2);
    const k = smooth(clamp(sg.t * 1.05));
    const y = lerp(LINE_BOTTOM, LINE_TOP, k);
    const head = P(CORE.x, y, RAIL_H);
    // Leaving the Core, the beads lift off it first.
    const lift = clamp(sg.t / 0.12);
    const total = this.surgeCounts.reduce((a, b) => a + b, 0);
    let idx = 0;
    this.surgeKinds.forEach((kind, ki) => {
      for (let j = 0; j < this.surgeCounts[ki]; j++, idx++) {
        const b = this.take(kind);
        const ph = t * 9 + (idx / total) * Math.PI * 2;
        const r = (0.16 + 0.03 * total) * size;
        const trail = (idx % 3) * 0.12;
        const at = new THREE.Vector3(head.x + Math.cos(ph) * r, head.y + 0.1 + Math.sin(ph) * r * 0.6, head.z + trail);
        b.root.position.lerpVectors(CORE_P.clone().add(new THREE.Vector3(Math.cos(ph) * 0.7, 0.6, Math.sin(ph) * 0.7)), at, lift);
        b.mesh.rotation.set(t * 4, t * 5 + idx, 0);
        b.root.scale.setScalar(0.8 + size * 0.35);
      }
    });
    const hm = this.head.material as THREE.SpriteMaterial;
    hm.opacity = 0.85;
    this.head.position.copy(head).add(new THREE.Vector3(0, 0.15, 0));
    this.head.scale.setScalar(1.1 + size * 1.1 + Math.sin(t * 30) * 0.08);
    this.headLight.position.copy(head).add(new THREE.Vector3(0, 0.9, 0));
    this.headLight.intensity = 2 + size * 3;
    if (Math.random() < 0.5) this.fx.burst({ x: head.x, y: head.y + 0.1, z: head.z + 0.1, n: 1, color: 0xb8fbff, speed: 0.6, size: 0.25 * size, life: 0.5, drag: 3 });
  }

  /** Where the surge lands (the jump drive under the cockpit console). */
  static driveWorld() { return new THREE.Vector3(X(JUMP_DRIVE.x), 0.9, Z(JUMP_DRIVE.y)); }
}
