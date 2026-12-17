// The Lantern Moth (design §8.3): a huge, soft, moth-like flyer drawn to light, bigger than the
// screen's edge. Furry body, feathered antennae, four broad patterned wings, a lantern glowing in
// her abdomen, and two great eyes that open when she lunges (the weak point). No legs at all.
// Every attack has a tell of 1.5 s or more: wings fold back (gust), she rears and her eyes kindle
// (lunge), her wings shimmer and shed dust (dust), her lantern pulses (larvae), she spreads wide (grab).
import * as THREE from "three";
import { glow, mesh, onLayer1, toonGradient } from "../../three/kit";
import type { Moth } from "../sim/types.ts";
import { P, clamp, damp, smooth } from "./common";
import type { Fx } from "./fx";

function wingTexture(hind: boolean) {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = hind ? "#b89ab0" : "#c8b49c";
  g.fillRect(0, 0, 512, 512);
  // Soft bands and veins.
  g.strokeStyle = hind ? "#8a6a86" : "#9a7e62";
  g.lineWidth = 10;
  for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(0, 256); g.quadraticCurveTo(220, 120 + i * 50, 512, 40 + i * 90); g.stroke(); }
  g.fillStyle = hind ? "#a07a9a" : "#b09070";
  for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(160 + i * 110, 256, 40, 180, 0, 0, Math.PI * 2); g.globalAlpha = 0.35; g.fill(); }
  g.globalAlpha = 1;
  // The eyespot: rings that stare back.
  const cx = hind ? 300 : 340, cy = hind ? 280 : 250, r = hind ? 90 : 70;
  for (const [rr, col] of [[1, "#2a1a2a"], [0.78, "#f2c94d"], [0.52, "#5a3a6a"], [0.22, "#f6ecd2"]] as [number, string][]) {
    g.fillStyle = col; g.beginPath(); g.arc(cx, cy, r * rr, 0, Math.PI * 2); g.fill();
  }
  // A pale fringe at the trailing edge.
  g.fillStyle = "#efe2c8";
  for (let i = 0; i < 14; i++) { g.beginPath(); g.arc(470 + (i % 2) * 18, i * 38, 22, 0, Math.PI * 2); g.fill(); }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** A wing outline in its own plane: root at the origin, reaching along +X, front edge toward +Z. */
function wingGeo(len: number, width: number, hind: boolean) {
  const s = new THREE.Shape();
  s.moveTo(0, -width * 0.12);
  if (!hind) {
    s.bezierCurveTo(len * 0.3, width * 0.55, len * 0.75, width * 0.7, len, width * 0.42);
    s.bezierCurveTo(len * 1.05, width * 0.1, len * 0.85, -width * 0.35, len * 0.55, -width * 0.45);
    s.bezierCurveTo(len * 0.3, -width * 0.5, len * 0.1, -width * 0.3, 0, -width * 0.12);
  } else {
    s.bezierCurveTo(len * 0.35, width * 0.1, len * 0.8, -width * 0.05, len * 0.95, -width * 0.4);
    s.bezierCurveTo(len * 0.9, -width * 0.85, len * 0.45, -width * 1.0, len * 0.2, -width * 0.8);
    s.bezierCurveTo(len * 0.05, -width * 0.6, 0, -width * 0.3, 0, -width * 0.12);
  }
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false, curveSegments: 20 });
  // Lay it flat (shape XY -> world XZ) and map UVs across its box.
  geo.rotateX(Math.PI / 2);
  geo.computeBoundingBox();
  const bb = geo.boundingBox!, pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - bb.min.x) / (bb.max.x - bb.min.x), (pos.getZ(i) - bb.min.z) / (bb.max.z - bb.min.z));
  return geo;
}

export class MothView {
  root = new THREE.Group();
  private body = new THREE.Group();
  private wings: { pivot: THREE.Group; side: number; hind: boolean }[] = [];
  private lids: THREE.Mesh[] = [];
  private eyeGlows: THREE.Sprite[] = [];
  private eyeMat: THREE.MeshBasicMaterial;
  private lantern: THREE.Sprite;
  private lanternLight = new THREE.PointLight(0xffc870, 0, 14, 1.6);
  private antennae: THREE.Group[] = [];
  private flap = 0;
  private fold = 0;
  private wrap = 0;
  private rear = 0;
  private eyes = 0;
  private shimmer = 0;
  private hurtT = 0;
  private furMat = new THREE.MeshToonMaterial({ color: 0xd8c8b0, gradientMap: toonGradient() });

  constructor(private fx: Fx) {
    const b = this.body;
    const dark = new THREE.MeshToonMaterial({ color: 0x6a5060, gradientMap: toonGradient() });
    // Thorax and a fur ruff.
    const thorax = mesh(new THREE.SphereGeometry(1, 22, 16), this.furMat, 0, 0, 0.2);
    thorax.scale.set(1.0, 0.85, 1.15);
    b.add(thorax);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const tuft = mesh(new THREE.ConeGeometry(0.28, 0.7, 7), this.furMat, Math.cos(a) * 0.9, 0.25, 0.9 + Math.sin(a) * 0.35);
      tuft.rotation.set(Math.PI / 2 - 0.4, 0, a);
      b.add(tuft);
    }
    // Abdomen: banded segments tapering back, the lantern at its tip.
    const band = [0xc8b49c, 0x8a6a7a];
    for (let i = 0; i < 4; i++) {
      const r = 0.85 - i * 0.14;
      const seg = mesh(new THREE.SphereGeometry(r, 18, 12), new THREE.MeshToonMaterial({ color: band[i % 2], gradientMap: toonGradient() }), 0, -0.1, -0.9 - i * 0.75);
      seg.scale.set(1, 0.8, 0.95);
      b.add(seg);
    }
    this.lantern = glow(0xffc870, 3.2, 0.8);
    this.lantern.position.set(0, 0, -3.7);
    b.add(this.lantern);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe2a0 }));
    bulb.position.set(0, -0.1, -3.55);
    b.add(bulb);
    this.lanternLight.position.set(0, 1.5, -3.6);
    b.add(this.lanternLight);
    // Head with two great eyes and their lids.
    const head = new THREE.Group();
    head.position.set(0, 0.15, 1.55);
    head.add(mesh(new THREE.SphereGeometry(0.7, 18, 14), this.furMat));
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0x3a2030 });
    for (const s of [-1, 1]) {
      const eye = mesh(new THREE.SphereGeometry(0.42, 18, 14), this.eyeMat, s * 0.5, 0.18, 0.45);
      head.add(eye);
      const lid = mesh(new THREE.SphereGeometry(0.46, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), dark, s * 0.5, 0.18, 0.45);
      lid.rotation.x = 0.2;
      head.add(lid);
      this.lids.push(lid);
      const eg = glow(0xffd070, 1.8, 0);
      eg.position.set(s * 0.55, 0.3, 0.75);
      head.add(eg);
      this.eyeGlows.push(eg);
      // A feathered antenna sweeping forward and out.
      const ant = new THREE.Group();
      ant.position.set(s * 0.3, 0.55, 0.3);
      ant.rotation.set(-0.6, s * 0.5, 0);
      for (let k = 0; k < 9; k++) {
        const y = k * 0.22;
        ant.add(mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.24, 6), dark, 0, y, 0));
        for (const f of [-1, 1]) {
          const fe = mesh(new THREE.ConeGeometry(0.04, 0.34 - k * 0.025, 5), this.furMat, f * 0.14, y, 0);
          fe.rotation.z = f * -1.2;
          ant.add(fe);
        }
      }
      head.add(ant);
      this.antennae.push(ant);
    }
    b.add(head);
    // Four wings, each on a pivot at the thorax.
    const fore = wingTexture(false), hind = wingTexture(true);
    for (const hindWing of [false, true]) for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.6, 0.1, hindWing ? -0.6 : 0.5);
      const mat = new THREE.MeshToonMaterial({ map: hindWing ? hind : fore, gradientMap: toonGradient(), side: THREE.DoubleSide });
      const w = mesh(wingGeo(hindWing ? 5.0 : 6.6, hindWing ? 4.2 : 4.4, hindWing), mat);
      w.castShadow = false;
      if (side < 0) w.scale.x = -1;
      pivot.add(w);
      b.add(pivot);
      this.wings.push({ pivot, side, hind: hindWing });
    }
    this.root.add(b);
    onLayer1(this.lantern);
  }

  hit() { this.hurtT = 1; }

  update(m: Moth, t: number, dt: number) {
    const a = m.attack;
    const tell = a && a.stage === "tell" ? clamp(a.t / a.dur) : 0;
    const active = a && a.stage === "active";
    // Targets for each pose.
    const fold = a?.kind === "gust" ? (a.stage === "tell" ? smooth(tell) : 0) : 0;
    const rear = a?.kind === "lunge" ? (a.stage === "tell" ? smooth(tell) : -0.6) : 0;
    const shimmer = a?.kind === "dust" ? (a.stage === "tell" ? tell : 1) : 0;
    const wrap = m.grab ? 1 : a?.kind === "grab" ? smooth(tell) * 0.4 : 0;
    this.fold = damp(this.fold, fold, 6, dt);
    this.rear = damp(this.rear, rear, 5, dt);
    this.shimmer = damp(this.shimmer, shimmer, 5, dt);
    this.wrap = damp(this.wrap, wrap, 3, dt);
    const eyesOpen = m.eyesOpen > 0 ? 1 : a?.kind === "lunge" && a.stage === "tell" ? tell * 0.6 : 0;
    this.eyes = damp(this.eyes, eyesOpen, 8, dt);

    // Where she is: below the ship's floor, so the ship always draws over her wings.
    const h = m.grab ? -0.6 : -2.2;
    this.root.position.copy(P(m.x, m.y, h));
    this.root.rotation.y = Math.atan2(Math.cos(m.facing), Math.sin(m.facing));

    // Wings: a slow, heavy flap; folded back for the gust's tell, then a hard sweep forward.
    const flapRate = active && a?.kind === "gust" ? 9 : 2.1;
    this.flap += dt * flapRate;
    const beat = Math.sin(this.flap);
    for (const w of this.wings) {
      const lift = beat * (w.hind ? 0.22 : 0.3) * (1 - this.wrap * 0.8);
      const back = this.fold * (w.hind ? 0.5 : 0.9) - (active && a?.kind === "gust" ? 0.25 : 0);
      w.pivot.rotation.set(0, w.side * (back + this.wrap * -0.7), w.side * (lift + this.fold * 0.35 + this.wrap * 0.9));
    }
    // The lunge: she rears back on the tell, then throws her head forward.
    this.body.rotation.x = this.rear * 0.35;
    this.body.position.y = Math.sin(t * 1.1) * 0.25;
    this.antennae.forEach((an, i) => { an.rotation.x = -0.6 + Math.sin(t * 2.3 + i) * 0.12 - this.eyes * 0.3; });
    // Eyes: lids roll back, the eyes kindle gold.
    for (const lid of this.lids) lid.rotation.x = 0.2 - this.eyes * 1.9;
    this.eyeMat.color.setRGB(0.23 + this.eyes * 0.77, 0.13 + this.eyes * 0.72, 0.19 + this.eyes * 0.25);
    this.eyeGlows.forEach((g) => { (g.material as THREE.SpriteMaterial).opacity = this.eyes * (0.8 + Math.sin(t * 12) * 0.15); g.scale.setScalar(1.4 + this.eyes * 1.4); });
    // Her lantern: brighter in later phases, pulsing before larvae.
    const pulse = a?.kind === "larvae" && a.stage === "tell" ? Math.abs(Math.sin(t * 9)) : 0;
    const lamp = 0.55 + (m.phase - 1) * 0.15 + pulse * 0.4;
    (this.lantern.material as THREE.SpriteMaterial).opacity = lamp;
    this.lantern.scale.setScalar(3 + pulse * 2);
    this.lanternLight.intensity = 20 * lamp;
    // Hit flash.
    this.hurtT = Math.max(0, this.hurtT - dt * 5);
    this.furMat.emissive.setRGB(this.hurtT * 0.4, this.hurtT * 0.35, this.hurtT * 0.3);
    // Dust shimmer: grey motes shed from her wings.
    if (this.shimmer > 0.05 && Math.random() < this.shimmer * 0.8) {
      const w = this.wings[Math.floor(Math.random() * 4)];
      const p = new THREE.Vector3((Math.random() * 4 + 1) * w.side, 0.3, (Math.random() - 0.5) * 3).applyMatrix4(w.pivot.matrixWorld);
      this.fx.burst({ x: p.x, y: p.y, z: p.z, n: 2, color: 0xcfc6d8, speed: 0.8, size: 0.35, life: 1.6, grow: 0.5, drag: 0.8, gravity: 0.4 });
    }
  }

  /** Her eyes (world), where the Lance and point-blank shots land. */
  eyesWorld() { return new THREE.Vector3(0, 0.4, 2.1).applyMatrix4(this.body.matrixWorld); }
}
