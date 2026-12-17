// Power you can see (design §6.1–6.2): every bead flies from where it was made into the Core in its
// kind's color and shape, banked beads circle the Core, and a surge braids them up the power line,
// swelling at each part it passes, then bursts into the jump drive on the helm (or, at the boss, the Lance).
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

const CORE_P = P(CORE.x, CORE.y, 0.95);
const LINE_BOTTOM = CORE.y, LINE_TOP = JUMP_DRIVE.y - 14;
/** How high the surge climbs above the line (over the crew's heads). */
const SURGE_H = 2.0;

export class PowerView {
  group = new THREE.Group();
  private pools = new Map<PowerKind, BeadMesh[]>();
  private used = new Map<PowerKind, number>();
  private head = glow(0xb8fbff, 1.2, 0);
  private headLight = new THREE.PointLight(0x9ff6ff, 0, 7, 2);
  private lance: THREE.Mesh;
  private lanceCore: THREE.Mesh;
  private lanceGlows: THREE.Sprite[] = [];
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
    this.lanceCore = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    (this.lance.material as THREE.MeshBasicMaterial).depthTest = false;
    for (const m of [this.lance, this.lanceCore]) { m.layers.set(1); m.renderOrder = 7; m.frustumCulled = false; this.group.add(m); }
    for (let i = 0; i < 9; i++) {
      const g = glow(0xfff1c0, 1.6, 0);
      (g.material as THREE.SpriteMaterial).depthTest = false;
      g.renderOrder = 7;
      this.lanceGlows.push(g);
      this.group.add(g);
    }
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
      const r = 0.78 + ring * 0.24;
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

    // The Lance: a thick beam from the jump drive into her, a white-hot core inside a gold sheath,
    // with glowing knots running along it. Drawn over everything (it's the payoff).
    this.lanceT = Math.max(0, this.lanceT - dt * 1.5);
    const lm = this.lance.material as THREE.MeshBasicMaterial, lc = this.lanceCore.material as THREE.MeshBasicMaterial;
    const on = this.lanceT > 0;
    this.lance.visible = this.lanceCore.visible = on;
    lm.opacity = Math.min(1, this.lanceT * 1.4) * 0.75;
    lc.opacity = Math.min(1, this.lanceT * 1.6);
    const d = this.lanceTo.clone().sub(this.lanceFrom);
    const len = d.length();
    if (on) {
      const k = 1 - this.lanceT; // 0 when it fires
      const w = (this.lanceEyes ? 0.62 : 0.42) * (0.5 + this.lanceT * 0.8) * (1 + Math.sin(t * 60) * 0.06);
      for (const [m, ww] of [[this.lance, w], [this.lanceCore, w * 0.38]] as [THREE.Mesh, number][]) {
        m.position.copy(this.lanceFrom).addScaledVector(d, 0.5);
        m.scale.set(ww, len, ww);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
      }
      lm.color.setHex(this.lanceEyes ? 0xffc040 : 0x7ff0ff);
      this.lanceGlows.forEach((g, i) => {
        const f = ((i / this.lanceGlows.length) + k * 2.5) % 1;
        g.position.copy(this.lanceFrom).addScaledVector(d, f);
        (g.material as THREE.SpriteMaterial).opacity = Math.min(1, this.lanceT * 1.5) * 0.9;
        (g.material as THREE.SpriteMaterial).color.setHex(this.lanceEyes ? 0xffd070 : 0xb8fbff);
        g.scale.setScalar((this.lanceEyes ? 2.2 : 1.6) * (0.6 + this.lanceT * 0.6));
      });
    } else for (const g of this.lanceGlows) (g.material as THREE.SpriteMaterial).opacity = 0;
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
    const size = 1 + Math.min(1.6, Math.log10(Math.max(10, now)) - 1) * 0.35 + grow * 0.7;
    this.swell = clamp(size / 2.2);
    const k = smooth(clamp(sg.t * 1.05));
    const y = lerp(LINE_BOTTOM, LINE_TOP, k);
    // It climbs the line high above everyone's heads (crew walking across the line never hide it).
    const lift = clamp(sg.t / 0.12);
    const head = P(CORE.x, y, lerp(1.0, SURGE_H, smooth(lift)));
    const total = this.surgeCounts.reduce((a, b) => a + b, 0);
    const r = (0.3 + 0.035 * total) * size;
    // The braid: one strand per kind of power, twisting round each other as they climb.
    const kinds = this.surgeKinds.length;
    this.surgeKinds.forEach((kind, ki) => {
      const ph0 = t * 8 + (ki / kinds) * Math.PI * 2;
      // A glowing strand left behind (the braid you see climbing the line).
      const sx = head.x + Math.cos(ph0) * r, sy = head.y + Math.sin(ph0) * r * 0.7;
      this.fx.burst({ x: sx, y: sy, z: head.z + 0.15, n: 1, color: POWER_HEX[kind], speed: 0, size: 0.55 * size, life: 0.5, grow: -1.2 });
      for (let j = 0; j < this.surgeCounts[ki]; j++) {
        const b = this.take(kind);
        const ph = ph0 - j * 0.55;
        const trail = j * 0.16;
        const at = new THREE.Vector3(head.x + Math.cos(ph) * r, head.y + Math.sin(ph) * r * 0.7, head.z + trail);
        b.root.position.lerpVectors(CORE_P.clone().add(new THREE.Vector3(Math.cos(ph) * 0.7, 0.6, Math.sin(ph) * 0.7)), at, lift);
        b.mesh.rotation.set(t * 4, t * 5 + j, 0);
        b.root.scale.setScalar(1.5 + size * 0.55);
      }
    });
    const hm = this.head.material as THREE.SpriteMaterial;
    hm.opacity = 1;
    this.head.position.copy(head).add(new THREE.Vector3(0, 0.1, 0));
    this.head.scale.setScalar(2.2 + size * 2.4 + Math.sin(t * 30) * 0.15);
    this.headLight.position.copy(head).add(new THREE.Vector3(0, 0.6, 0));
    this.headLight.intensity = 6 + size * 8;
    this.fx.burst({ x: head.x, y: head.y, z: head.z + 0.1, n: 2, color: 0xe8ffff, speed: 1.4, size: 0.3 * size, life: 0.45, drag: 3 });
  }

  /** Where the surge lands (the jump drive under the cockpit console). */
  static driveWorld() { return new THREE.Vector3(X(JUMP_DRIVE.x), 1.05, Z(JUMP_DRIVE.y - 14)); }
}
