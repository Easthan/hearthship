// Trouble inside the ship: fires (flames, smoke, a warm light), breaches (a torn hole with sparks
// and air streaming into it; a plate once someone puts one on, welded shut along a glowing seam)
// and shorts (a sparking panel with crackling arcs). Repair progress fills a ring on the floor.
import * as THREE from "three";
import { glow, mesh, onLayer1, toon } from "../../three/kit";
import type { Damage, GameState } from "../sim/types.ts";
import { Keyed, P, additive, noise1, rnd } from "./common";
import type { Fx } from "./fx";

const FIRE_LIGHTS = 3;

class DamageMesh {
  root = new THREE.Group();
  ring: THREE.Mesh;
  private ringMat = new THREE.MeshBasicMaterial({ color: 0xff8a3a, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
  private flames: THREE.Mesh[] = [];
  private halo?: THREE.Sprite;
  private plate?: THREE.Group;
  private seam?: THREE.Mesh;
  private arcs?: THREE.LineSegments;
  private lastP = -1;
  constructor(public d: Damage) {
    const r = this.root;
    this.ring = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.62, 0.74, 40, 1, Math.PI / 2, 0.001), this.ringMat));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.1;
    r.add(this.ring);
    if (d.kind === "fire") {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + rnd(d.id, i);
        const big = i === 0;
        const f = new THREE.Mesh(new THREE.ConeGeometry(big ? 0.28 : 0.18, big ? 1.0 : 0.6, 8, 1, true), additive(i % 2 ? 0xff7a2a : 0xffc04a, 0.9));
        f.position.set(big ? 0 : Math.cos(a) * 0.28, big ? 0.5 : 0.3, big ? 0 : Math.sin(a) * 0.28);
        this.flames.push(onLayer1(f));
        r.add(f);
      }
      const core = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.5, 8, 1, true), additive(0xfff0b0, 0.95));
      core.position.y = 0.26;
      this.flames.push(onLayer1(core));
      r.add(core);
      this.halo = glow(0xff8a3a, 2.4, 0.8);
      this.halo.position.y = 0.5;
      r.add(this.halo);
      // Scorch under it.
      const scorch = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), new THREE.MeshBasicMaterial({ color: 0x1a1412, transparent: true, opacity: 0.55, depthWrite: false }));
      scorch.rotation.x = -Math.PI / 2;
      scorch.position.y = 0.075;
      r.add(scorch);
    } else if (d.kind === "breach") {
      // A torn hole: a jagged black opening with a bent metal lip.
      const s = new THREE.Shape(), lip = new THREE.Shape();
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2, k = 0.3 + rnd(d.id, i) * 0.18, kl = k + 0.12 + rnd(d.id, i + 30) * 0.1;
        (i ? s.lineTo(Math.cos(a) * k, Math.sin(a) * k) : s.moveTo(Math.cos(a) * k, Math.sin(a) * k));
        (i ? lip.lineTo(Math.cos(a) * kl, Math.sin(a) * kl) : lip.moveTo(Math.cos(a) * kl, Math.sin(a) * kl));
      }
      lip.holes.push(s as unknown as THREE.Path);
      const lipM = mesh(new THREE.ExtrudeGeometry(lip, { depth: 0.08, bevelEnabled: false }), toon(0x8a7a6a));
      lipM.rotation.x = -Math.PI / 2;
      lipM.position.y = 0.06;
      r.add(lipM);
      const hole = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: 0x050308 }));
      hole.rotation.x = -Math.PI / 2;
      hole.position.y = 0.08;
      r.add(hole);
      // Stars through the hole.
      for (let i = 0; i < 3; i++) {
        const st = new THREE.Mesh(new THREE.CircleGeometry(0.025, 6), new THREE.MeshBasicMaterial({ color: 0xf3ead0 }));
        st.rotation.x = -Math.PI / 2;
        st.position.set((rnd(d.id, i + 5) - 0.5) * 0.3, 0.085, (rnd(d.id, i + 9) - 0.5) * 0.3);
        r.add(st);
      }
      // The patch plate (shown once plated) and its weld seam.
      this.plate = new THREE.Group();
      this.plate.add(mesh(new THREE.BoxGeometry(0.95, 0.06, 0.85), toon(0x9aa3ad), 0, 0.12, 0));
      for (const [x, z] of [[-0.38, -0.33], [0.38, -0.33], [-0.38, 0.33], [0.38, 0.33]]) this.plate.add(mesh(new THREE.SphereGeometry(0.05, 8, 6), toon(0x3d424b), x, 0.16, z));
      this.plate.visible = false;
      r.add(this.plate);
      this.seam = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.5, 0.56, 4, 1, Math.PI / 4, 0.001), additive(0xfff0b0, 1)));
      this.seam.rotation.x = -Math.PI / 2;
      this.seam.position.y = 0.17;
      r.add(this.seam);
    } else {
      // A blown panel standing by the station it knocked out.
      r.add(mesh(new THREE.BoxGeometry(0.42, 0.62, 0.16), toon(0x4a5058), 0, 0.31, 0));
      r.add(mesh(new THREE.BoxGeometry(0.3, 0.3, 0.02), new THREE.MeshBasicMaterial({ color: 0x1a1d24 }), 0, 0.38, 0.09));
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(16 * 2 * 3), 3));
      this.arcs = onLayer1(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xcfe8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
      r.add(this.arcs);
      this.halo = glow(0x9fd0ff, 1.6, 0.7);
      this.halo.position.y = 0.5;
      r.add(this.halo);
    }
  }

  update(d: Damage, t: number, dt: number, fx: Fx) {
    this.d = d;
    this.root.position.copy(P(d.x, d.y));
    // Progress ring (rebuilt only when it moves enough to see).
    const prog = Math.round(d.progress * 40) / 40;
    if (prog !== this.lastP) {
      this.lastP = prog;
      this.ring.geometry.dispose();
      this.ring.geometry = new THREE.RingGeometry(0.62, 0.76, 40, 1, Math.PI / 2, Math.max(0.001, prog * Math.PI * 2));
    }
    this.ring.visible = d.progress > 0.01;
    const w = this.root.position;
    if (d.kind === "fire") {
      const k = 1 - d.progress * 0.7;
      this.flames.forEach((f, i) => {
        const n = noise1(t * 9 + i * 3.1 + d.id, i);
        f.scale.set(k * (0.85 + n * 0.3), k * (0.7 + n * 0.6), k * (0.85 + n * 0.3));
      });
      (this.halo!.material as THREE.SpriteMaterial).opacity = 0.55 + noise1(t * 7 + d.id) * 0.3;
      if (Math.random() < dt * 5) fx.smoke(new THREE.Vector3(w.x, 1.0, w.z));
      if (Math.random() < dt * 6) fx.burst({ x: w.x, y: 0.6, z: w.z, n: 1, color: 0xffb04a, speed: 1.2, dir: [0, 1, 0], spread: 0.5, size: 0.12, life: 0.8, drag: 0.8, gravity: -1 });
    } else if (d.kind === "breach") {
      this.plate!.visible = d.plated;
      this.seam!.visible = d.plated && d.progress > 0;
      if (d.plated && d.progress > 0) {
        this.seam!.geometry.dispose();
        this.seam!.geometry = new THREE.RingGeometry(0.5, 0.58, 4, 1, Math.PI / 4, Math.max(0.001, d.progress * Math.PI * 2));
        if (Math.random() < dt * 30) fx.sparks(new THREE.Vector3(w.x, 0.2, w.z), 0xfff0b0, 3, 2.5);
      }
      if (!d.plated) {
        // Air rushing in: pale streaks pulled toward the hole, and sparks from the torn edge.
        if (Math.random() < dt * 14) {
          const a = Math.random() * Math.PI * 2, r = 1.2 + Math.random() * 0.6;
          fx.burst({ x: w.x + Math.cos(a) * r, y: 0.4 + Math.random() * 0.6, z: w.z + Math.sin(a) * r, n: 1, color: 0xcfe0f0, speed: 3.2,
            dir: [-Math.cos(a), -0.35, -Math.sin(a)], spread: 0.05, size: 0.14, life: 0.4, drag: 0 });
        }
        if (Math.random() < dt * 4) fx.sparks(new THREE.Vector3(w.x, 0.12, w.z), 0xffd27a, 4, 3);
      }
    } else {
      // Crackling arcs, redrawn every frame.
      const pos = this.arcs!.geometry.attributes.position as THREE.BufferAttribute;
      let p = new THREE.Vector3(0, 0.55, 0.1);
      for (let i = 0; i < 16; i++) {
        const q = i % 4 === 0 ? new THREE.Vector3(0, 0.5, 0.1) : p;
        const n = new THREE.Vector3(q.x + (Math.random() - 0.5) * 0.35, q.y + (Math.random() - 0.3) * 0.3, q.z + (Math.random() - 0.2) * 0.25);
        pos.setXYZ(i * 2, q.x, q.y, q.z); pos.setXYZ(i * 2 + 1, n.x, n.y, n.z);
        p = n;
      }
      pos.needsUpdate = true;
      const on = Math.sin(t * 23 + d.id) > -0.3;
      (this.arcs!.material as THREE.LineBasicMaterial).opacity = on ? 1 : 0.15;
      (this.halo!.material as THREE.SpriteMaterial).opacity = on ? 0.7 : 0.2;
      if (Math.random() < dt * 5) fx.sparks(new THREE.Vector3(w.x, 0.55, w.z + 0.1), 0xcfe8ff, 5, 2.5);
    }
  }
}

export class DamageView {
  group = new THREE.Group();
  private list: Keyed<DamageMesh>;
  private byId = new Map<number, Damage>();
  /** A few shared warm lights for the biggest fires (a fixed count, so shaders never recompile). */
  private lights: THREE.PointLight[] = [];
  constructor(private fx: Fx) {
    this.list = new Keyed(this.group, (id) => new DamageMesh(this.byId.get(id)!));
    for (let i = 0; i < FIRE_LIGHTS; i++) { const l = new THREE.PointLight(0xff8a3a, 0, 5, 2); this.lights.push(l); this.group.add(l); }
  }
  update(s: GameState, t: number, dt: number) {
    this.byId = new Map(s.damage.map((d) => [d.id, d]));
    this.list.sync(s.damage.map((d) => d.id), (v, id) => v.update(this.byId.get(id)!, t, dt, this.fx));
    const fires = s.damage.filter((d) => d.kind === "fire");
    this.lights.forEach((l, i) => {
      const f = fires[i];
      l.intensity = f ? 5 + noise1(t * 8 + i) * 3 : 0;
      if (f) l.position.copy(P(f.x, f.y, 1.0));
    });
  }
}
