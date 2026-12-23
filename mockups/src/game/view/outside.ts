// Space around the ship (WORLD FRAME): raiders (little pirate skiffs), moth larvae, shots and
// tracers, and the flotsam to catch. Every attack has a tell: a raider's cannon glows and its nose dips
// for 1.5 s before it fires; leeches open their mouths as they close in.
import * as THREE from "three";
import { Gnawer3D, glow, mesh, onLayer1, PAL, shade, toon } from "../../three/kit";
import { SHIP_CENTER, toWorld } from "../sim/grid.ts";
import { hatchPoint } from "../sim/ferry.ts";
import { SINK, WORLD_SINK } from "./journey";
import { T } from "../sim/tuning.ts";
import type { Enemy, Flotsam, GameState, Shot } from "../sim/types.ts";
import { clamp, Keyed, P, additive, damp, rnd } from "./common";
import { SHIP_BOX } from "./ship";
import { isSwarm } from "../sim/waves.ts";
import { Mothlet } from "./swarm";

// ------------------------------------------------------------------ raider

/** A pirate skiff built from parts: a round hull, a glass bubble, stubby wings with fins, a fat
 *  engine and a nose cannon. Rusty red with a cream stripe. Nothing leggy about it. */
export class Raider {
  root = new THREE.Group();
  body = new THREE.Group();
  private hullMat: THREE.MeshToonMaterial;
  private barrelGlow = glow(0xff6a3a, 1.4, 0);
  private tip: THREE.MeshBasicMaterial;
  private flame: THREE.Mesh;
  private wobble: number;
  /** Smoothed heading (a skiff turns, it doesn't snap), its bank into the turn, and 0..1 how hard
   *  it's burning away (a patrol giving up: `leaveTo`). */
  private yaw: number | null = null;
  private bank = 0;
  private leaving = 0;
  private trail: THREE.Mesh;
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
    // A long faint thrust trail behind it while it burns away.
    this.trail = onLayer1(new THREE.Mesh(new THREE.ConeGeometry(0.16, 3.2, 10, 1, true), additive(0xffc27a, 0)));
    this.trail.rotation.x = -Math.PI / 2;
    this.trail.position.set(0, 0, -2.9);
    b.add(this.trail);
    const barrel = mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.6, 8), toon(PAL.metalDark), 0, -0.05, 0.95);
    barrel.rotation.x = Math.PI / 2;
    b.add(barrel);
    this.tip = new THREE.MeshBasicMaterial({ color: 0x3a2a26 });
    b.add(mesh(new THREE.SphereGeometry(0.1, 10, 8), this.tip, 0, -0.05, 1.27));
    this.barrelGlow.position.set(0, -0.05, 1.3);
    b.add(this.barrelGlow);
    this.root.add(b);
    this.root.scale.setScalar(1.5); // read from the couch
  }
  update(e: Enemy, t: number, dt: number) {
    this.root.position.copy(P(e.x, e.y, 0.4));
    // Turn toward its heading at a skiff's rate, banking into the turn.
    const want = Math.atan2(Math.cos(e.facing), Math.sin(e.facing));
    if (this.yaw === null) this.yaw = want;
    let d = want - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const turn = Math.max(-3.2 * dt, Math.min(3.2 * dt, d * (1 - Math.exp(-dt * 5))));
    this.yaw += turn;
    this.root.rotation.y = this.yaw;
    this.bank = damp(this.bank, Math.max(-0.6, Math.min(0.6, -turn / Math.max(dt, 1e-3) * 0.22)), 4, dt);
    // Giving up the chase: full burn away, a long trail.
    this.leaving = damp(this.leaving, e.leaveTo && e.mode !== "chase" ? 1 : 0, 2, dt);
    (this.trail.material as THREE.MeshBasicMaterial).opacity = this.leaving * (0.32 + Math.sin(t * 25 + this.wobble) * 0.05);
    this.trail.visible = this.leaving > 0.02;
    // Tell: the cannon glows brighter and the nose dips for raiderAim seconds before a shot.
    const tell = e.aiming ? 1 - Math.max(0, e.fireIn) / T.raiderAim : 0;
    (this.barrelGlow.material as THREE.SpriteMaterial).opacity = tell > 0 ? 0.3 + tell * 0.7 + Math.sin(t * 30) * 0.1 * tell : 0;
    this.barrelGlow.scale.setScalar(0.8 + tell * 1.6);
    this.tip.color.setHex(tell > 0 ? 0xff8a5a : 0x3a2a26);
    this.body.rotation.x = tell * 0.25 + Math.sin(t * 2 + this.wobble) * 0.06;
    this.body.rotation.z = Math.sin(t * 1.3 + this.wobble) * 0.12 * (1 - this.leaving * 0.6) + this.bank;
    this.body.position.y = Math.sin(t * 1.7 + this.wobble) * 0.12;
    this.flame.scale.set(1 + this.leaving * 0.35, (0.8 + Math.sin(t * 40 + this.wobble) * 0.2) * (1 + this.leaving * 0.9), 1 + this.leaving * 0.35);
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
  update(e: Enemy, s: GameState, t: number, dt: number) {
    if (e.mode === "latched") {
      // Mouth on the hull, body pointing out into space (the latch spot is SHIP FRAME).
      const inward = Math.atan2(SHIP_CENTER.y - e.latchY, SHIP_CENTER.x - e.latchX);
      const len = this.larva ? 0.45 : 0.75;
      const w = toWorld(s, e.latchX - Math.cos(inward) * len * 50, e.latchY - Math.sin(inward) * len * 50);
      // Up on the hull (the world group sits below the ship; lift it back to the deck).
      this.root.position.copy(P(w.x, w.y, WORLD_SINK + 0.1));
      this.root.position.z += WORLD_SINK * SINK;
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

// ------------------------------------------------------------------ shots

class ShotMesh {
  root = new THREE.Group();
  constructor(sh: Shot) {
    if (sh.from === "ship") {
      // (A shell that bursts is a fat slow-looking ball; the rest are bright bolts.)
      const big = !!sh.splash;
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(big ? 0.2 : 0.09, 0.03, big ? 1.6 : 1.4, 6), additive(big ? 0xff9a4a : 0xffd27a, 0.95));
      tr.rotation.x = Math.PI / 2;
      tr.position.z = -0.4;
      this.root.add(tr, glow(big ? 0xffa050 : 0xffe2a0, big ? 1.5 : 0.8, 0.95));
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

// ------------------------------------------------------------------ flotsam

/** Pieces floating outside to catch with a hatch: scrap (bent plates and nuts that glint), salvage
 *  (a strapped crate), ore (a gold chunk), sparks (a bright star of power) and loot (a gift box). */
class FlotsamMesh {
  root = new THREE.Group();
  private body = new THREE.Group();
  private glint: THREE.Sprite;
  private ring: THREE.Mesh;
  private ph: number;
  constructor(f: Flotsam) {
    this.ph = rnd(f.id) * 10;
    const b = this.body;
    switch (f.kind) {
      case "scrap": {
        const plate = mesh(new THREE.BoxGeometry(0.55, 0.06, 0.4), toon([0x9aa3ad, 0x8a7a6a, 0xb08a5a][f.id % 3]));
        plate.rotation.set(0.3, 0, 0.2);
        b.add(plate);
        const nut = mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 6), toon(0xd9a441), 0.18, 0.1, 0.1);
        b.add(nut);
        b.add(mesh(new THREE.BoxGeometry(0.06, 0.06, 0.4), toon(PAL.metalDark), -0.2, 0.06, 0).rotateY(0.6));
        break;
      }
      case "salvage": {
        b.add(mesh(new THREE.BoxGeometry(0.6, 0.45, 0.5), toon(0x7a8a5a)));
        b.add(mesh(new THREE.BoxGeometry(0.62, 0.08, 0.52), toon(PAL.hazard), 0, 0.1, 0));
        break;
      }
      case "ore": {
        const o = mesh(new THREE.DodecahedronGeometry(0.3, 0), toon(0x8a7464));
        b.add(o);
        for (let i = 0; i < 3; i++) { const c = mesh(new THREE.OctahedronGeometry(0.12), toon(0xffcf5a, 0xb07a10, 0.6), Math.cos(i * 2) * 0.2, 0.2, Math.sin(i * 2) * 0.2); c.scale.y = 1.6; b.add(c); }
        break;
      }
      case "spark": {
        const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), new THREE.MeshBasicMaterial({ color: 0xfff4b0 }));
        onLayer1(st);
        b.add(st, glow(0xffe27a, 1.6, 0.9));
        break;
      }
      default: {
        b.add(mesh(new THREE.BoxGeometry(0.5, 0.4, 0.5), toon(0x7cc8ff)));
        b.add(mesh(new THREE.BoxGeometry(0.52, 0.42, 0.1), toon(0xff6f9a)));
        b.add(mesh(new THREE.BoxGeometry(0.1, 0.42, 0.52), toon(0xff6f9a)));
      }
    }
    this.root.add(b);
    this.glint = glow(0xffffff, 0.8, 0);
    this.glint.position.y = 0.35;
    this.root.add(this.glint);
    // In reach of an open hatch: a warm ring round it (it's about to be pulled in).
    this.ring = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 24), additive(0xffe2a0, 0)));
    this.ring.rotation.x = -Math.PI / 2;
    this.root.add(this.ring);
  }
  /** `far`: how far off the ship it is (px). The picture only holds what's near enough to think about
   *  catching: the rest fades in as the ship gets there. */
  update(f: Flotsam, t: number, far: number) {
    this.root.position.copy(P(f.x, f.y, 0.3 + Math.sin(t * 1.2 + this.ph) * 0.08));
    this.body.rotation.set(t * f.spin * 0.6 + this.ph, t * f.spin + this.ph, 0);
    // A glint every so often (scrap catches the light).
    const g = Math.max(0, Math.sin(t * 1.7 + this.ph * 3) - 0.9) * 10;
    (this.glint.material as THREE.SpriteMaterial).opacity = Math.min(1, g);
    this.glint.scale.setScalar(0.6 + g * 0.5);
    const rm = this.ring.material as THREE.MeshBasicMaterial;
    rm.opacity = f.inReach ? 0.6 + Math.sin(t * 10) * 0.3 : 0;
    this.ring.visible = f.inReach;
    // Fading out (sparks and loot don't last).
    const fade = f.life < 1.5 ? Math.max(0.05, f.life / 1.5) : 1;
    // Declutter: pieces out of reach stay small and quiet; in reach (or on a line) they swell.
    this.near = damp(this.near, f.inReach || f.reel >= 0 ? 1 : 0, 4, 1 / 60);
    const here = this.near > 0.1 ? 1 : clamp((520 - far) / 140);
    this.root.visible = here > 0.02;
    this.root.scale.setScalar((1.05 + this.near * 0.45) * fade * Math.max(0.01, here));
  }
  private near = 0;
}

// ------------------------------------------------------------------ grapple lines

/** A hatch's grapple line out to a piece it's reeling in: a taut cable with a little claw, and a
 *  glint running back along it toward the ship. */
class Grapple {
  root = new THREE.Group();
  private cable: THREE.Mesh;
  private claw: THREE.Group;
  private glint = glow(0xfff0c0, 0.7, 0.9);
  private out = 0;
  constructor() {
    this.cable = onLayer1(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6), new THREE.MeshBasicMaterial({ color: 0xe8dcc0 })));
    this.claw = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const f = mesh(new THREE.BoxGeometry(0.06, 0.06, 0.32), toon(PAL.hazard), 0, 0, 0);
      f.position.set(Math.cos(i * 2.1) * 0.14, Math.sin(i * 2.1) * 0.14, 0.05);
      f.rotation.set(Math.sin(i * 2.1) * 0.5, -Math.cos(i * 2.1) * 0.5, 0);
      this.claw.add(f);
    }
    this.root.add(this.cable, this.claw, this.glint);
  }
  update(from: THREE.Vector3, to: THREE.Vector3, t: number, dt: number) {
    // It shoots out first, then pulls taut.
    this.out = Math.min(1, this.out + dt / 0.25);
    const end = from.clone().lerp(to, this.out);
    const len = from.distanceTo(end);
    this.cable.position.copy(from).add(end).multiplyScalar(0.5);
    this.cable.scale.set(1, Math.max(0.01, len), 1);
    const dir = end.clone().sub(from).normalize();
    if (len > 1e-4) this.cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    this.claw.position.copy(end);
    if (len > 1e-4) this.claw.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.negate());
    const k = 1 - ((t * 1.6) % 1);
    this.glint.position.copy(from).lerp(end, k);
  }
}

// ------------------------------------------------------------------ all of it

/** Everything outside, in the WORLD FRAME (this group lives in the view's world group). */
export class OutsideView {
  group = new THREE.Group();
  private raiders: Keyed<Raider>;
  private leeches: Keyed<Leech>;
  private swarm: Keyed<Mothlet>;
  private byId = new Map<number, Enemy>();
  private shots: Keyed<ShotMesh>;
  private flotsam: Keyed<FlotsamMesh>;
  private grapples: Keyed<Grapple>;
  private shotsById = new Map<number, Shot>();
  private flotById = new Map<number, Flotsam>();

  constructor() {
    const g = this.group;
    this.raiders = new Keyed(g, (id) => new Raider(id));
    this.leeches = new Keyed(g, (id) => new Leech(id < 0));
    this.swarm = new Keyed(g, (id) => new Mothlet(this.byId.get(id)!.kind as "mite", id));
    this.shots = new Keyed(g, (id) => new ShotMesh(this.shotsById.get(id)!));
    this.flotsam = new Keyed(g, (id) => new FlotsamMesh(this.flotById.get(id)!));
    this.grapples = new Keyed(g, () => new Grapple());
  }

  update(s: GameState, t: number, dt: number) {
    const byId = this.byId = new Map(s.enemies.map((e) => [e.id, e]));
    this.swarm.sync(s.enemies.filter((e) => isSwarm(e.kind)).map((e) => e.id), (v, id) => v.update(byId.get(id)!, t, dt));
    this.raiders.sync(s.enemies.filter((e) => e.kind === "raider").map((e) => e.id), (v, id) => v.update(byId.get(id)!, t, dt));
    // Larvae use negative keys so the factory knows which look to build.
    this.leeches.sync(s.enemies.filter((e) => e.kind !== "raider" && !isSwarm(e.kind)).map((e) => (e.kind === "larva" ? -e.id : e.id)),
      (v, key) => v.update(byId.get(Math.abs(key))!, s, t, dt));
    this.shotsById = new Map(s.shots.map((x) => [x.id, x]));
    this.shots.sync(s.shots.map((x) => x.id), (v, id) => v.update(this.shotsById.get(id)!));
    this.flotById = new Map(s.flotsam.map((x) => [x.id, x]));
    this.flotsam.sync(s.flotsam.map((x) => x.id), (v, id) => { const f = this.flotById.get(id)!; v.update(f, t, Math.hypot(f.x - s.ship.pos.x, f.y - s.ship.pos.y) - Math.max(SHIP_BOX.w, SHIP_BOX.h) * 0.5); });
    // Grapple lines: from the hatch's outside (lifted to the deck) to each piece being reeled in.
    const reeled = s.phase === "system" ? s.flotsam.filter((f) => f.reel >= 0 && s.things.some((h) => h.id === f.reel)) : [];
    this.grapples.sync(reeled.map((f) => f.id), (v, id) => {
      const f = this.flotById.get(id)!;
      const h = s.things.find((x) => x.id === f.reel)!;
      const p = hatchPoint(s, h);
      const from = P(p.x, p.y, WORLD_SINK + 0.35);
      from.z += WORLD_SINK * SINK;
      v.update(from, P(f.x, f.y, 0.35), t, dt);
    });
  }

  clear() { this.raiders.clear(); this.swarm.clear(); this.leeches.clear(); this.shots.clear(); this.flotsam.clear(); this.grapples.clear(); }
}
