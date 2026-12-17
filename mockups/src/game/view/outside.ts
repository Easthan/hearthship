// The ring of space around the ship: raiders (little pirate skiffs), hull-leeches, moth larvae,
// asteroids, shots and tracers. Every attack has a tell: a raider's cannon glows and its nose dips
// for 1.5 s before it fires; leeches open their mouths as they close in.
import * as THREE from "three";
import { Gnawer3D, glow, mesh, onLayer1, PAL, shade, toon } from "../../three/kit";
import { SHIP_CENTER } from "../sim/layout.ts";
import { T } from "../sim/tuning.ts";
import type { Enemy, GameState, Rock, Shot } from "../sim/types.ts";
import { Keyed, P, X, Z, additive, rnd } from "./common";

// ------------------------------------------------------------------ raider

/** A pirate skiff built from parts: a round hull, a glass bubble, stubby wings with fins, a fat
 *  engine and a nose cannon. Rusty red with a cream stripe. Nothing leggy about it. */
class Raider {
  root = new THREE.Group();
  body = new THREE.Group();
  private hullMat: THREE.MeshToonMaterial;
  private barrelGlow = glow(0xff6a3a, 1.4, 0);
  private tip: THREE.MeshBasicMaterial;
  private flame: THREE.Mesh;
  private wobble: number;
  constructor(id: number) {
    this.wobble = rnd(id) * 10;
    const red = [0xb8402f, 0x9a3a5a, 0xa8602a][id % 3];
    this.hullMat = new THREE.MeshToonMaterial({ color: red, gradientMap: (toon(0) as THREE.MeshToonMaterial).gradientMap, emissive: 0 });
    const b = this.body;
    const hull = mesh(new THREE.SphereGeometry(0.62, 20, 14), this.hullMat, 0, 0, 0);
    hull.scale.set(0.85, 0.55, 1.25);
    b.add(hull);
    const stripe = mesh(new THREE.TorusGeometry(0.53, 0.06, 6, 24), toon(PAL.trim), 0, 0.02, 0.1);
    stripe.scale.set(1, 1.45, 1);
    stripe.rotation.x = Math.PI / 2;
    b.add(stripe);
    const dome = mesh(new THREE.SphereGeometry(0.3, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), toon(PAL.glass, 0x223344), 0, 0.22, 0.12);
    b.add(dome);
    for (const s of [-1, 1]) {
      const wing = mesh(new THREE.BoxGeometry(0.75, 0.08, 0.5), toon(shade(red, 0.75)), s * 0.75, -0.05, -0.15);
      wing.rotation.z = s * -0.15;
      b.add(wing);
      b.add(mesh(new THREE.BoxGeometry(0.08, 0.32, 0.38), toon(PAL.trim), s * 1.1, 0.08, -0.25));
    }
    b.add(mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.4, 14), toon(PAL.metalDark), 0, 0, -0.78).rotateX(Math.PI / 2));
    this.flame = onLayer1(new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.9, 12, 1, true), additive(0xffa040, 0.85)));
    this.flame.rotation.x = -Math.PI / 2;
    this.flame.position.set(0, 0, -1.35);
    b.add(this.flame);
    const barrel = mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.6, 8), toon(PAL.metalDark), 0, -0.05, 0.95);
    barrel.rotation.x = Math.PI / 2;
    b.add(barrel);
    this.tip = new THREE.MeshBasicMaterial({ color: 0x3a2a26 });
    b.add(mesh(new THREE.SphereGeometry(0.1, 10, 8), this.tip, 0, -0.05, 1.27));
    this.barrelGlow.position.set(0, -0.05, 1.3);
    b.add(this.barrelGlow);
    this.root.add(b);
  }
  update(e: Enemy, t: number) {
    this.root.position.copy(P(e.x, e.y, 0.4));
    this.root.rotation.y = Math.atan2(Math.cos(e.facing), Math.sin(e.facing));
    // Tell: the cannon glows brighter and the nose dips for raiderAim seconds before a shot.
    const tell = e.aiming ? 1 - Math.max(0, e.fireIn) / T.raiderAim : 0;
    (this.barrelGlow.material as THREE.SpriteMaterial).opacity = tell > 0 ? 0.3 + tell * 0.7 + Math.sin(t * 30) * 0.1 * tell : 0;
    this.barrelGlow.scale.setScalar(0.8 + tell * 1.6);
    this.tip.color.setHex(tell > 0 ? 0xff8a5a : 0x3a2a26);
    this.body.rotation.x = tell * 0.25 + Math.sin(t * 2 + this.wobble) * 0.06;
    this.body.rotation.z = Math.sin(t * 1.3 + this.wobble) * 0.12;
    this.body.position.y = Math.sin(t * 1.7 + this.wobble) * 0.12;
    this.flame.scale.set(1, 0.8 + Math.sin(t * 40 + this.wobble) * 0.2, 1);
    const hurt = Math.max(0, 1 - e.hurt * 8);
    this.hullMat.emissive.setRGB(hurt * 0.8, hurt * 0.7, hurt * 0.6);
  }
}

// ------------------------------------------------------------------ leech and larva

class Leech {
  root = new THREE.Group();
  g = new Gnawer3D();
  constructor(public larva: boolean) {
    this.root.add(this.g.root);
    if (larva) {
      this.g.bodyMat.color.setHex(0xc9b8d8);
      this.g.root.scale.setScalar(0.62);
      const pod = glow(0xd8a0ff, 1.2, 0.5);
      pod.position.set(0, 0.45, -0.4);
      this.g.root.add(pod);
    } else this.g.root.scale.setScalar(1.05);
  }
  update(e: Enemy, t: number, dt: number) {
    if (e.mode === "latched") {
      // Mouth on the hull, body pointing out into space.
      const inward = Math.atan2(SHIP_CENTER.y - e.latchY, SHIP_CENTER.x - e.latchX);
      const len = this.larva ? 0.45 : 0.75;
      this.root.position.copy(P(e.latchX - Math.cos(inward) * len * 50, e.latchY - Math.sin(inward) * len * 50, 0.05));
      this.root.rotation.y = Math.atan2(Math.cos(inward), Math.sin(inward));
      this.g.biting = Math.min(1, this.g.biting + dt * 3);
    } else {
      this.root.position.copy(P(e.x, e.y, 0.1));
      this.root.rotation.y = Math.atan2(Math.cos(e.facing), Math.sin(e.facing));
      this.g.biting = Math.max(0, this.g.biting - dt * 3);
    }
    if (e.hurt < 0.05) this.g.hurt = 1;
    this.g.update(t + e.id, dt);
  }
}

// ------------------------------------------------------------------ rocks

class RockMesh {
  root = new THREE.Group();
  private m: THREE.Mesh;
  constructor(r: Rock) {
    const geo = new THREE.DodecahedronGeometry(1, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(pos, i);
      const k = 0.78 + rnd(r.id, Math.round((v.x * 3 + v.y * 7 + v.z * 11) * 10)) * 0.38;
      pos.setXYZ(i, v.x * k, v.y * k * 0.85, v.z * k);
    }
    geo.computeVertexNormals();
    this.m = mesh(geo, toon([0x7a6a5a, 0x6a6058, 0x8a7460][r.id % 3]));
    this.m.scale.setScalar(r.r / 50);
    this.root.add(this.m);
    // A few lighter craters on top.
    for (let i = 0; i < 3; i++) {
      const c = mesh(new THREE.SphereGeometry(0.18, 8, 6), toon(0x9a8a76), 0, 0, 0);
      const a = rnd(r.id, i) * Math.PI * 2;
      c.position.set(Math.cos(a) * 0.5, 0.55, Math.sin(a) * 0.5).multiplyScalar(r.r / 50);
      c.scale.set(1, 0.3, 1).multiplyScalar(r.r / 50);
      this.m.add(c);
    }
  }
  update(r: Rock, t: number) {
    this.root.position.copy(P(r.x, r.y, 0.2));
    this.m.rotation.set(t * r.spin * 0.5, t * r.spin, 0);
  }
}

// ------------------------------------------------------------------ shots

class ShotMesh {
  root = new THREE.Group();
  constructor(sh: Shot) {
    if (sh.from === "ship") {
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.02, 1.1, 6), additive(0xffd27a, 0.95));
      tr.rotation.x = Math.PI / 2;
      tr.position.z = -0.4;
      this.root.add(tr, glow(0xffe2a0, 0.6, 0.9));
    } else {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff0e0 }));
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.7, 8), additive(0xff5a3a, 0.8));
      tail.rotation.x = -Math.PI / 2;
      tail.position.z = -0.4;
      this.root.add(ball, tail, glow(0xff5a3a, 1.0, 0.95));
    }
    onLayer1(this.root);
  }
  update(sh: Shot) {
    this.root.position.copy(P(sh.x, sh.y, sh.from === "ship" ? 1.5 : 0.6));
    this.root.rotation.y = Math.atan2(sh.vx, sh.vy);
  }
}

// ------------------------------------------------------------------ all of it

export class OutsideView {
  group = new THREE.Group();
  private raiders: Keyed<Raider>;
  private leeches: Keyed<Leech>;
  private rocks: Keyed<RockMesh>;
  private shots: Keyed<ShotMesh>;
  private shotsById = new Map<number, Shot>();
  private rockById = new Map<number, Rock>();
  /** Off-screen threats on their way: [screen-edge marker positions] filled in by the HUD. */
  incoming: { x: number; y: number; kind: "raider" | "leech" | "rock" | "larva" }[] = [];

  constructor() {
    const g = this.group;
    this.raiders = new Keyed(g, (id) => new Raider(id));
    this.leeches = new Keyed(g, (id) => new Leech(id < 0));
    this.rocks = new Keyed(g, (id) => new RockMesh(this.rockById.get(id)!));
    this.shots = new Keyed(g, (id) => new ShotMesh(this.shotsById.get(id)!));
  }

  update(s: GameState, t: number, dt: number) {
    const byId = new Map(s.enemies.map((e) => [e.id, e]));
    this.raiders.sync(s.enemies.filter((e) => e.kind === "raider").map((e) => e.id), (v, id) => v.update(byId.get(id)!, t));
    // Larvae use negative keys so the factory knows which look to build.
    this.leeches.sync(s.enemies.filter((e) => e.kind !== "raider").map((e) => (e.kind === "larva" ? -e.id : e.id)),
      (v, key) => v.update(byId.get(Math.abs(key))!, t, dt));
    this.rockById = new Map(s.rocks.map((r) => [r.id, r]));
    this.rocks.sync(s.rocks.map((r) => r.id), (v, id) => v.update(this.rockById.get(id)!, t));
    this.shotsById = new Map(s.shots.map((x) => [x.id, x]));
    this.shots.sync(s.shots.map((x) => x.id), (v, id) => v.update(this.shotsById.get(id)!));

    // Threats still off screen but on their way: the HUD draws markers at the screen edge.
    this.incoming = [];
    for (const e of s.enemies) if (e.mode === "approach") this.incoming.push({ x: e.x, y: e.y, kind: e.kind });
    for (const r of s.rocks) if (r.vy > 0 && Math.abs(r.x - SHIP_CENTER.x) < 320) this.incoming.push({ x: r.x, y: r.y, kind: "rock" });
  }

  clear() { this.raiders.clear(); this.leeches.clear(); this.rocks.clear(); this.shots.clear(); }

  /** World position of an enemy by id (for effects). */
  static at(x: number, y: number, h = 0.5) { return new THREE.Vector3(X(x), h, Z(y)); }
}
