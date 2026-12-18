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

/** A soft feather plume for an antenna: a broad rounded leaf, flat, standing on its stalk. */
function plumeGeo() {
  const sh = new THREE.Shape();
  // A long soft feather with a scalloped (fluffy) edge.
  sh.moveTo(0, 0);
  const n = 6, len = 1.25;
  for (let i = 1; i <= n; i++) {
    const y0 = ((i - 1) / n) * len, y1 = (i / n) * len, w = 0.2 * Math.sin((i / n) * Math.PI * 0.9 + 0.15);
    sh.quadraticCurveTo(w * 1.5, (y0 + y1) / 2, w * 0.7, y1);
  }
  sh.quadraticCurveTo(0, len + 0.12, -0.14, len - 0.02);
  for (let i = n; i >= 1; i--) {
    const y0 = (i / n) * len, y1 = ((i - 1) / n) * len, w = 0.2 * Math.sin(((i - 1) / n) * Math.PI * 0.9 + 0.15);
    sh.quadraticCurveTo(-w * 1.5 - 0.03, (y0 + y1) / 2, -w * 0.7, y1);
  }
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2, curveSegments: 14 });
  g.translate(0, 0, -0.025);
  // Curl forward a little along its length, like a fern frond.
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); pos.setZ(i, pos.getZ(i) + y * y * 0.22); }
  g.computeVertexNormals();
  return g;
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

/** How much bigger she's drawn than her rules size (`moth.r`, which keeps her clear of the hull):
 *  the overview's Moth is bigger than the screen. */
const MOTH_LOOK = 3.0;
/** ...and while she holds the ship (her wings wrap round the hull at deck level). */
const MOTH_GRAB_LOOK = 1.2;
/** How far below the world's plane she flies (m). (The whole world sits below the hull, so her
 *  wings always pass UNDER the ship; she stays above the sunk planets, so nothing hides her face.) */
const MOTH_DEEP = 0.6;
/** How far back (model m, before scaling) her body is set so her face sits at her rules middle. */
const FACE_BACK = 1.7;

export class MothView {
  root = new THREE.Group();
  private lift = 0;
  private body = new THREE.Group();
  private wings: { pivot: THREE.Group; side: number; hind: boolean }[] = [];
  private lids: THREE.Mesh[] = [];
  private eyeGlows: THREE.Sprite[] = [];
  private eyeMat: THREE.MeshBasicMaterial;
  private lantern: THREE.Sprite;
  private lanternLight = new THREE.PointLight(0xffc870, 0, 14, 1.6);
  private antennae: THREE.Group[] = [];
  private head = new THREE.Group();
  private glints: THREE.Mesh[] = [];
  private bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe2a0 });
  private plumeMat = new THREE.MeshToonMaterial({ color: 0xf2e6cc, gradientMap: toonGradient(), side: THREE.DoubleSide });
  /** Her death: where she was when she fell, and how far along the spiral she is. */
  private dying = -1;
  private dieFrom = new THREE.Vector3();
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
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), this.bulbMat);
    bulb.position.set(0, -0.1, -3.55);
    b.add(bulb);
    this.lanternLight.position.set(0, 1.5, -3.6);
    b.add(this.lanternLight);
    // Head with two great eyes and their lids. The eyes sit high on the front of her face and look
    // up and forward, so the camera (above and in front of her) sees them open.
    const head = this.head;
    head.position.set(0, 0.2, 1.55);
    head.add(mesh(new THREE.SphereGeometry(0.75, 20, 16), this.furMat));
    head.scale.setScalar(1.15);
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0x3a2030 });
    for (const s of [-1, 1]) {
      const socket = new THREE.Group();
      socket.position.set(s * 0.4, 0.34, 0.46);
      socket.rotation.set(-0.55, s * 0.35, 0);
      head.add(socket);
      const eye = mesh(new THREE.SphereGeometry(0.4, 20, 16), this.eyeMat);
      eye.castShadow = false;
      socket.add(eye);
      // When open: a dark pupil and a bright glint, so they read as eyes from the couch.
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), new THREE.MeshBasicMaterial({ color: 0x1a0e14 }));
      pupil.scale.set(0.75, 1.1, 0.5);
      pupil.position.set(0, 0.04, 0.33);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      glint.position.set(-0.07, 0.15, 0.4);
      socket.add(pupil, glint);
      this.glints.push(pupil, glint);
      const lid = mesh(new THREE.SphereGeometry(0.44, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), dark);
      lid.rotation.x = 0.35;
      lid.castShadow = false;
      socket.add(lid);
      this.lids.push(lid);
      const eg = glow(0xffb030, 2.2, 0);
      eg.position.set(0, 0.05, 0.45);
      (eg.material as THREE.SpriteMaterial).depthTest = false;
      eg.renderOrder = 6;
      socket.add(eg);
      this.eyeGlows.push(eg);
      // A soft, fluffy plume of an antenna (like a feather), sweeping up and out: never a spiny comb.
      const ant = new THREE.Group();
      ant.position.set(s * 0.28, 0.6, 0.25);
      ant.rotation.set(-0.5, s * 0.45, s * -0.35);
      const stalk = mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.5, 8), this.furMat, 0, 0.25, 0);
      ant.add(stalk);
      const plume = mesh(plumeGeo(), this.plumeMat, 0, 0.45, 0);
      ant.add(plume);
      head.add(ant);
      this.antennae.push(ant);
    }
    b.add(head);
    // Four wings, each on a pivot at the thorax.
    const fore = wingTexture(false), hind = wingTexture(true);
    for (const hindWing of [false, true]) for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.6, 0.1, hindWing ? -0.6 : 0.5);
      // (A cool shade over the pattern: she flies deep below in the dark, so the lit ship reads on top.)
      const mat = new THREE.MeshToonMaterial({ map: hindWing ? hind : fore, color: 0xb4aec0, gradientMap: toonGradient(), side: THREE.DoubleSide });
      const w = mesh(wingGeo(hindWing ? 5.0 : 6.6, hindWing ? 4.2 : 4.4, hindWing), mat);
      w.castShadow = false;
      if (side < 0) w.scale.x = -1;
      pivot.add(w);
      b.add(pivot);
      this.wings.push({ pivot, side, hind: hindWing });
    }
    // Drawn so huge, her FACE sits where the rules put her (her middle), and the rest of her (the
    // thorax, the wings, the long abdomen) reaches back away from the ship and off the screen: her
    // eyes (the weak point) always show, never hidden under the hull.
    b.position.z = -FACE_BACK;
    this.root.add(b);
    onLayer1(this.lantern);
  }

  hit() { this.hurtT = 1; }

  /** `dead`: seconds since she was beaten (-1 while she fights). */
  update(m: Moth, t: number, dt: number, dead = -1) {
    const a = dead >= 0 ? null : m.attack;
    const tell = a && a.stage === "tell" ? clamp(a.t / a.dur) : 0;
    const active = a && a.stage === "active";
    // Targets for each pose.
    // Wings fold back for the gust's tell, and in a lunge's dive (so they stay clear of the hull).
    const fold = a?.kind === "gust" ? (a.stage === "tell" ? smooth(tell) : 0) : a?.kind === "lunge" ? (a.stage === "active" ? 0.85 : smooth(tell) * 0.4) : m.eyesOpen > 0 && !m.grab ? 0.6 : 0;
    const rear = a?.kind === "lunge" ? (a.stage === "tell" ? smooth(tell) : -0.6) : 0;
    const shimmer = a?.kind === "dust" ? (a.stage === "tell" ? tell : 1) : 0;
    const wrap = dead < 0 && m.grab ? 1 : a?.kind === "grab" ? smooth(tell) * 0.4 : 0;
    this.fold = damp(this.fold, fold, 6, dt);
    this.rear = damp(this.rear, rear, 5, dt);
    this.shimmer = damp(this.shimmer, shimmer, 5, dt);
    this.wrap = damp(this.wrap, wrap, 3, dt);
    const eyesOpen = dead >= 0 ? 0 : m.eyesOpen > 0 ? 1 : a?.kind === "lunge" && a.stage === "tell" ? tell * 0.6 : 0;
    this.eyes = damp(this.eyes, eyesOpen, 8, dt);

    // Where she is. In open flight she flies a little below the ship's floor (so a wingtip that
    // strays over the hull passes under it); holding on, she's level with the deck. Either way the
    // camera looks down at an angle, so she's shifted to sit where the rules put her on screen.
    // She's drawn far bigger than her reach in the rules (MOTH_LOOK): her great wings sweep UNDER
    // the hull and run off the screen's edges, and her face sits where the rules put her.
    // Holding on, she rises to the deck.
    this.lift = damp(this.lift, m.grab && dead < 0 ? 1 : 0, 2.5, dt);
    const h = -MOTH_DEEP + (1.8 + MOTH_DEEP) * this.lift; // (the world group already sits below the hull)
    const park = h / Math.tan(THREE.MathUtils.degToRad(56));
    this.root.position.copy(P(m.x, m.y, h));
    this.root.position.z += park;
    this.root.rotation.set(0, Math.atan2(Math.cos(m.facing), Math.sin(m.facing)), 0);
    // Her size from the rules (wingtips at about 360 px at scale 1), drawn MOTH_LOOK times over
    // (a little less while she holds on, so her wrapped wings stay round the hull, not over the deck).
    const size = ((m.r || 360) / 360) * (MOTH_LOOK + (MOTH_GRAB_LOOK - MOTH_LOOK) * this.lift);
    this.root.scale.setScalar(size);

    // Beaten: her lantern gutters out and she spirals away into the dark.
    if (dead >= 0) {
      if (this.dying < 0) this.dieFrom.copy(this.root.position);
      this.dying = dead;
      const k = smooth(clamp(dead / 3.2));
      const ang = dead * 2.4;
      const r = k * 14;
      this.root.position.set(this.dieFrom.x + Math.sin(ang) * r, this.dieFrom.y - k * 9, this.dieFrom.z - Math.cos(ang) * r * 0.8 - k * 6);
      this.root.rotation.y += dead * 3.2;
      this.root.rotation.z = Math.sin(dead * 5) * 0.5 * (1 - k);
      this.root.scale.setScalar(size * (1 - k * 0.75));
    } else this.dying = -1;

    // Wings: a slow, heavy flap; folded back for the gust's tell, then a hard sweep forward.
    // Holding on, they reach forward round the ship's nose and stay spread flat (never edge-on).
    const flapRate = dead >= 0 ? 6 : active && a?.kind === "gust" ? 9 : 2.1;
    this.flap += dt * flapRate;
    const beat = Math.sin(this.flap);
    for (const w of this.wings) {
      const lift = beat * (w.hind ? 0.22 : 0.3) * (1 - this.wrap * 0.75);
      const back = this.fold * (w.hind ? 0.55 : 0.95) - (active && a?.kind === "gust" ? 0.25 : 0);
      const reach = this.wrap * (w.hind ? -0.45 : -0.95);
      w.pivot.rotation.set(0, w.side * (back + reach), w.side * (lift + this.fold * 0.35 - this.wrap * 0.12));
    }
    // The lunge: she rears back on the tell, then throws her head forward with her face lifted
    // to the light; open eyes lift her face toward the camera.
    this.body.rotation.x = this.rear * 0.35 - this.eyes * 0.28;
    this.body.position.y = Math.sin(t * 1.1) * 0.25;
    this.body.position.z = -FACE_BACK * (1 - this.lift); // (holding on: her middle on the rules' spot, as before)
    this.antennae.forEach((an, i) => {
      const sd = i ? 1 : -1;
      an.rotation.x = -0.5 + Math.sin(t * 2.3 + i) * 0.1 - this.eyes * 0.25;
      an.rotation.z = sd * (-0.35 + Math.sin(t * 1.7 + i * 2) * 0.08);
    });
    // Eyes: lids roll back, the eyes kindle gold.
    for (const lid of this.lids) lid.rotation.x = 0.35 - this.eyes * 2.2;
    this.eyeMat.color.setRGB(0.23 + this.eyes * 0.77, 0.13 + this.eyes * 0.6, 0.19 - this.eyes * 0.05);
    this.glints.forEach((g) => { g.visible = this.eyes > 0.3; });
    this.eyeGlows.forEach((g) => { (g.material as THREE.SpriteMaterial).opacity = this.eyes * (0.9 + Math.sin(t * 12) * 0.1); g.scale.setScalar(1.2 + this.eyes * 1.8); });
    // Her lantern: brighter in later phases, pulsing before larvae; it gutters out when she's beaten.
    const pulse = a?.kind === "larvae" && a.stage === "tell" ? Math.abs(Math.sin(t * 9)) : 0;
    const out = dead >= 0 ? clamp(1 - dead / 1.6) * (0.6 + Math.abs(Math.sin(dead * 13)) * 0.4) : 1;
    const lamp = (0.55 + (m.phase - 1) * 0.15 + pulse * 0.4) * out;
    (this.lantern.material as THREE.SpriteMaterial).opacity = lamp;
    this.lantern.scale.setScalar((3 + pulse * 2) * (0.4 + out * 0.6));
    this.lanternLight.intensity = 20 * lamp;
    this.bulbMat.color.setRGB(0.35 + out * 0.65, 0.3 + out * 0.59, 0.28 + out * 0.35);
    // Hit flash.
    this.hurtT = Math.max(0, this.hurtT - dt * 5);
    this.furMat.emissive.setRGB(this.hurtT * 0.4, this.hurtT * 0.35, this.hurtT * 0.3);
    // Dust shimmer: grey motes shed from her wings (and a last puff of it as she falls away).
    const shed = dead >= 0 ? (dead < 2 ? 0.6 : 0) : this.shimmer;
    if (shed > 0.05 && Math.random() < shed * 0.8) {
      const w = this.wings[Math.floor(Math.random() * 4)];
      const p = new THREE.Vector3((Math.random() * 4 + 1) * w.side, 0.3, (Math.random() - 0.5) * 3).applyMatrix4(w.pivot.matrixWorld);
      this.fx.burst({ x: p.x, y: p.y, z: p.z, n: 2, color: 0xcfc6d8, speed: 0.8, size: 0.35, life: 1.6, grow: 0.5, drag: 0.8, gravity: 0.4 });
    }
  }

  /** Her eyes (world), where the Lance and point-blank shots land. */
  eyesWorld() { this.root.updateMatrixWorld(); return new THREE.Vector3(0, 0.6, 2.05).applyMatrix4(this.body.matrixWorld); }
}
