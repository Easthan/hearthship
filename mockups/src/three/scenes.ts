// The two 3D views: the TV moment (same beat as the 2D mockup) and a crew lineup showing the
// one-body-plus-accessories approach to customization.
import * as THREE from "three";
import { SHIP } from "../ship";
import { Accessory, Bean, Gnawer3D, glow, mesh, onLayer1, PAL, toon, X, Z } from "./kit";
import { buildWreck, Wreck } from "./wreck";

const LOOP = 12;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (k: number) => { const x = clamp(k); return x * x * (3 - 2 * x); };
const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const noise1 = (x: number, seed = 0) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hash(i + seed * 57), hash(i + 1 + seed * 57), u); };

export interface View {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  update(t: number, dt: number): void;
  devour: boolean;
}

let dotTexture: THREE.Texture | null = null;
function dot() {
  if (!dotTexture) {
    const c = document.createElement("canvas");
    c.width = c.height = 32;
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.beginPath(); g.arc(16, 16, 14, 0, Math.PI * 2); g.fill();
    dotTexture = new THREE.CanvasTexture(c);
  }
  return dotTexture;
}

function space(scene: THREE.Scene) {
  scene.background = new THREE.Color(0x0b0a12);
  const stars: THREE.Points[] = [];
  const mk = (n: number, y: number, size: number, spread: number) => {
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * spread; pos[i * 3 + 1] = y; pos[i * 3 + 2] = (Math.random() - 0.5) * spread; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xf3ead0, size, map: dot(), sizeAttenuation: false, transparent: true, opacity: 0.85, depthWrite: false }));
    p.layers.set(1);
    p.userData.spread = spread;
    p.userData.base = size;
    scene.add(p);
    stars.push(p);
  };
  mk(260, -12, 2.2, 70); mk(400, -30, 1.6, 110); mk(600, -70, 1.2, 200);
  return stars;
}

function moon() {
  const c = document.createElement("canvas");
  c.width = 1024; c.height = 512;
  const x = c.getContext("2d")!;
  x.fillStyle = "#cfc5b0"; x.fillRect(0, 0, 1024, 512);
  let s = 3;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 140; i++) {
    const cx = r() * 1024, cy = 60 + r() * 392, rad = 6 + r() * r() * 60;
    x.fillStyle = "#e8dfca"; x.beginPath(); x.ellipse(cx - rad * 0.12, cy - rad * 0.12, rad * 1.06, rad, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = "#9e9480"; x.beginPath(); x.ellipse(cx, cy, rad, rad * 0.92, 0, 0, Math.PI * 2); x.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.SphereGeometry(34, 64, 40), new THREE.MeshToonMaterial({ map: tex, gradientMap: undefined, bumpMap: tex, bumpScale: 3 }));
  return m;
}

// ------------------------------------------------------------------------------- TV

export class TVView implements View {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 400);
  devour = true;
  private w: Wreck;
  private dad: Bean;
  private mia: Bean;
  private gn: Gnawer3D;
  private moonMesh: THREE.Mesh;
  private stars: THREE.Points[];
  private tracer: THREE.Mesh;
  private muzzleGlow: THREE.Sprite;
  private sparks: { t0: number; from: THREE.Vector3; s: THREE.Sprite; l: THREE.PointLight }[] = [];
  private fired = new Set<string>();
  private lastLoop = -1;
  private gunYaw = Math.PI;
  private miaPrev = new THREE.Vector3();
  private camTarget = new THREE.Vector3(0, 0, 1.4);
  hud: Hud;

  constructor(hud: Hud) {
    this.hud = hud;
    const s = this.scene;
    this.stars = space(s);
    this.moonMesh = moon();
    this.moonMesh.position.set(40, -44, 10);
    s.add(this.moonMesh);
    s.add(new THREE.HemisphereLight(0x5a5478, 0x0c0b14, 0.35));
    const moonLight = new THREE.DirectionalLight(0xb8c4ff, 0.4);
    moonLight.position.set(-14, 16, -8);
    moonLight.castShadow = true;
    moonLight.shadow.mapSize.set(2048, 2048);
    Object.assign(moonLight.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 60 });
    moonLight.shadow.bias = -0.0015;
    s.add(moonLight);
    // The moon gets its own key light from the upper left so it reads as a lit sphere.
    const moonKey = new THREE.PointLight(0xfff1d6, 9000, 0, 2);
    moonKey.position.set(-10, 10, -30);
    s.add(moonKey);

    this.w = buildWreck();
    s.add(this.w.group);
    this.dad = new Bean(PAL.suitA, "antenna", 0xd24b62, 0xffa040);
    this.mia = new Bean(PAL.suitB, "scarf", PAL.scarf, 0x3fe0c6);
    this.dad.root.position.set(X(SHIP.helm.x), 0.42, Z(SHIP.helm.y) + 0.1);
    this.dad.faceYaw(Math.PI);
    this.dad.root.scale.setScalar(1.25);
    this.mia.root.scale.setScalar(1.25);
    s.add(this.dad.root, this.mia.root);
    this.gn = new Gnawer3D();
    this.gn.root.scale.setScalar(1.15);
    s.add(this.gn.root);

    this.tracer = onLayer1(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 6), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
    this.tracer.visible = false;
    s.add(this.tracer);
    this.muzzleGlow = glow(0xffe2a0, 1.6, 0);
    s.add(this.muzzleGlow);
    this.placeCamera(0);
  }

  private placeCamera(push: number, focus?: THREE.Vector3) {
    const base = new THREE.Vector3(0.9, 0, 1.6);
    const tgt = focus ? base.clone().lerp(focus, push * 0.45) : base;
    this.camTarget.lerp(tgt, 0.06);
    const dist = 35 - push * 4.5;
    const pitch = THREE.MathUtils.degToRad(56);
    this.camera.position.set(this.camTarget.x, this.camTarget.y + Math.sin(pitch) * dist, this.camTarget.z + Math.cos(pitch) * dist);
    this.camera.lookAt(this.camTarget);
  }

  private spark(from: THREE.Vector3, color: number, t: number, label: string) {
    const s = glow(color, 0.9, 1);
    s.position.copy(from);
    const l = new THREE.PointLight(color, 3, 0, 2);
    this.scene.add(s, l);
    this.sparks.push({ t0: t, from: from.clone(), s, l });
    this.hud.pop(from.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 1.2, 0)), label, color, t);
  }

  update(t: number, dt: number) {
    const tl = t % LOOP;
    const loop = Math.floor(t / LOOP);
    if (loop !== this.lastLoop) { this.lastLoop = loop; this.fired.clear(); }
    const once = (k: string, at: number, fn: () => void) => { if (tl >= at && !this.fired.has(k)) { this.fired.add(k); fn(); } };
    const w = this.w, L = w.lights;

    for (const [i, p] of this.stars.entries()) {
      const pos = p.geometry.attributes.position as THREE.BufferAttribute;
      const sp = p.userData.spread as number;
      for (let k = 0; k < pos.count; k++) {
        let z = pos.getZ(k) + dt * [2.2, 1.6, 1.0][i] * (sp / 70);
        if (z > sp / 2) z -= sp;
        pos.setZ(k, z);
      }
      pos.needsUpdate = true;
    }
    this.moonMesh.rotation.y = t * 0.01;

    // Lights: steady bulb with a stutter, floodlight "tap tap" flicker.
    const flick = tl > 3.0 && tl < 4.3 ? (noise1(t * 22, 5) > 0.5 ? 1 : 0.05) : 1;
    L.flood.intensity = 45 * flick;
    (w.floodGlow.material as THREE.SpriteMaterial).opacity = 0.8 * flick;
    const bulb = 0.9 + noise1(t * 3, 8) * 0.1 - (noise1(t * 0.7, 2) > 0.93 ? 0.55 : 0);
    L.bulb.intensity = 8 * bulb;
    (w.bulbGlow.material as THREE.SpriteMaterial).opacity = 0.9 * bulb;
    L.cockpit.intensity = 3.6 + noise1(t * 2, 4) * 0.6;

    // Creature path (layout pixels)
    const far = { x: 1380, y: 90 }, near = { x: 1190, y: 214 }, grip = { x: 1058, y: 418 };
    let gx: number, gy: number, moving = 0;
    if (tl < 3.2) { const k = smooth(tl / 3.2); gx = lerp(far.x, near.x, k); gy = lerp(far.y, near.y, k); moving = 0.45; }
    else if (tl < 4.2) { gx = near.x; gy = near.y; moving = 0; }
    else if (tl < 6.0) { const k = smooth((tl - 4.2) / 1.8); gx = lerp(near.x, grip.x, k); gy = lerp(near.y, grip.y, k); moving = 1.1; }
    else if (tl < 8.6) { gx = grip.x + Math.sin(t * 9) * 1.5; gy = grip.y; moving = 0.15; }
    else if (tl < 10) { const k = smooth((tl - 8.6) / 1.4); gx = lerp(grip.x, far.x, k); gy = lerp(grip.y, far.y, k); moving = 1.7; }
    else { gx = far.x + Math.sin(t) * 8; gy = far.y; moving = 0.2; }
    const gp = new THREE.Vector3(X(gx), -0.12, Z(gy));
    const prev = this.gn.root.position.clone();
    this.gn.root.position.copy(gp);
    const v = gp.clone().sub(prev);
    let want: number | null = null;
    if (v.length() > 0.004) want = tl >= 8.6 && tl < 10 ? Math.atan2(-v.x, -v.z) : Math.atan2(v.x, v.z);
    else if (tl >= 4.2 && tl < 8.6) want = Math.atan2(X(1000) - gp.x, Z(420) - gp.z);
    if (want !== null) {
      const r = this.gn.root.rotation;
      r.y += Math.atan2(Math.sin(want - r.y), Math.cos(want - r.y)) * Math.min(1, dt * 6);
    }
    this.gn.moving = moving;
    this.gn.update(t, dt);

    // Mia: crank, run to the gun, shoot, run back.
    const crankSpot = { x: 812, y: 806 };
    const path = [crankSpot, { x: 830, y: 700 }, { x: 864, y: 580 }, { x: 880, y: 490 }, { x: 846, y: 456 }, { x: 814, y: 440 }];
    const along = (k: number) => {
      const n = path.length - 1, f = clamp(k) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i;
      return { x: lerp(path[i].x, path[i + 1].x, u), y: lerp(path[i].y, path[i + 1].y, u) };
    };
    const mia = this.mia;
    let mp: { x: number; y: number };
    let my = 0.06;
    mia.walking = false; mia.working = 0;
    if (tl < 4.2) { mp = crankSpot; mia.working = 1; mia.faceYaw(-Math.PI / 2); }
    else if (tl < 5.8) { mp = along(smooth((tl - 4.2) / 1.6)); mia.walking = true; }
    else if (tl < 9.6) { mp = path[path.length - 1]; my = 0.44; mia.faceYaw(Math.PI); mia.working = tl > 6.1 && tl < 8.5 ? 1 : 0; }
    else if (tl < 11.4) { mp = along(1 - smooth((tl - 9.6) / 1.8)); mia.walking = true; }
    else { mp = crankSpot; mia.working = 1; mia.faceYaw(-Math.PI / 2); }
    const mpos = new THREE.Vector3(X(mp.x), my, Z(mp.y));
    if (mia.walking) mia.face(mpos.x - this.miaPrev.x, mpos.z - this.miaPrev.z);
    // Hop up onto / down off the stool
    if (tl > 5.6 && tl < 5.8) mpos.y = 0.06 + smooth((tl - 5.6) / 0.2) * 0.38 + Math.sin(((tl - 5.6) / 0.2) * Math.PI) * 0.25;
    if (tl > 9.6 && tl < 9.8) mpos.y = 0.44 - smooth((tl - 9.6) / 0.2) * 0.38 + Math.sin(((tl - 9.6) / 0.2) * Math.PI) * 0.25;
    this.miaPrev.copy(mpos);
    mia.root.position.copy(mpos);
    mia.update(t, dt);
    w.crankWheel.rotation.y += ((tl < 4.2 || tl > 11.4) ? 5 : 0.3) * dt;
    w.needle.rotation.y = -0.9 + Math.min(tl, 1) * 0.9 + Math.sin(t * 5) * 0.06 + (tl > 4.2 && tl < 11.4 ? -0.6 * smooth((tl - 4.2) / 3) : 0);

    // Dad at the helm, swaying; a dodge at 3.6.
    const lean = Math.sin(t * 0.9) * 0.05 + (tl > 3.5 && tl < 4.1 ? Math.sin((tl - 3.5) * Math.PI / 0.6) * 0.2 : 0);
    this.dad.root.position.x = X(SHIP.helm.x) + lean;
    this.dad.root.rotation.z = -lean * 0.6;
    this.dad.update(t, dt);

    // Pod
    w.pod.position.set(X(960) + Math.sin(t * 0.4) * 0.2, 0.0 + Math.sin(t * 0.3) * 0.12, Z(96));
    w.pod.rotation.set(0.2, 0.5 + Math.sin(t * 0.25) * 0.15, 0.1);

    // Gun
    const gunPos = new THREE.Vector3(X(SHIP.gun.x), 1.57, Z(SHIP.gun.y));
    const aiming = tl > 5.8 && tl < 9.6;
    const tgtYaw = aiming ? Math.atan2(gp.x - gunPos.x, gp.z - gunPos.z) : Math.PI + Math.sin(t * 0.5) * 0.25;
    this.gunYaw += Math.atan2(Math.sin(tgtYaw - this.gunYaw), Math.cos(tgtYaw - this.gunYaw)) * Math.min(1, dt * 7);
    w.gunYaw.rotation.y = this.gunYaw;
    const tip = gunPos.clone().add(new THREE.Vector3(Math.sin(this.gunYaw), 0, Math.cos(this.gunYaw)).multiplyScalar(1.25));
    let flash = 0;
    this.tracer.visible = false;
    if (tl > 6.2 && tl < 8.4) {
      const shot = (tl - 6.2) % 0.2;
      if (shot < 0.07) {
        flash = 1 - shot / 0.07;
        const hit = gp.clone().add(new THREE.Vector3((noise1(t * 40, 1) - 0.5) * 0.5, 0.5, (noise1(t * 40, 2) - 0.5) * 0.5));
        const mid = tip.clone().add(hit).multiplyScalar(0.5);
        const len = tip.distanceTo(hit);
        this.tracer.visible = true;
        this.tracer.position.copy(mid);
        this.tracer.scale.set(1 + flash, len, 1 + flash);
        this.tracer.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), hit.clone().sub(tip).normalize());
        (this.tracer.material as THREE.MeshBasicMaterial).opacity = 0.9 * flash;
        this.gn.hurt = 1;
      }
    }
    this.muzzleGlow.position.copy(tip);
    (this.muzzleGlow.material as THREE.SpriteMaterial).opacity = flash;
    L.muzzle.position.copy(tip);
    L.muzzle.intensity = flash * 25;

    // Sparks fly to the Core
    const core = new THREE.Vector3(X(SHIP.core.x), 0.95, Z(SHIP.core.y));
    const tune = new THREE.Vector3(X(SHIP.crank.x), 0.9, Z(SHIP.crank.y));
    once("tune1", 1.0, () => this.spark(tune, PAL.screen, t, "+6"));
    once("tune2", 2.4, () => this.spark(tune, PAL.screen, t, "+6"));
    once("dodge", 3.8, () => this.spark(new THREE.Vector3(X(SHIP.helm.x), 1.2, Z(SHIP.helm.y)), 0x9ab8ff, t, "+6"));
    for (let i = 0; i < 6; i++) once(`hit${i}`, 6.4 + i * 0.36, () => this.spark(gp.clone().setY(0.6), 0xffc94d, t, "+2"));
    once("tune3", 11.6, () => this.spark(tune, PAL.screen, t, "+6"));
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      const k = (t - sp.t0) / 0.9;
      if (k >= 1 || k < 0) { this.scene.remove(sp.s, sp.l); sp.l.dispose(); this.sparks.splice(i, 1); continue; }
      const e = smooth(k);
      const p = sp.from.clone().lerp(core, e);
      p.y += Math.sin(k * Math.PI) * 1.4;
      sp.s.position.copy(p); sp.l.position.copy(p);
      (sp.s.material as THREE.SpriteMaterial).opacity = 1 - smooth((k - 0.85) / 0.15);
    }

    // Pulses up the spine
    const pulses = [{ at: 3.0, c: 14, m: 3 }, { at: 9.0, c: 38, m: 4 }];
    let railK = -1, boost = 0;
    for (const p of pulses) {
      const tp = tl - p.at;
      if (tp >= 0 && tp < 0.6) railK = tp / 0.6;
      if (tp >= 0 && tp < 0.7) boost = Math.max(boost, 1 - tp / 0.7);
    }
    const rd = w.railDot;
    (rd.material as THREE.SpriteMaterial).opacity = railK >= 0 ? 1 : 0;
    if (railK >= 0) rd.position.z = Z(lerp(SHIP.railBottom, SHIP.railTop, smooth(railK)));
    w.socketGlows.forEach((g, i) => {
      const m = g.material as THREE.SpriteMaterial;
      const d = Math.abs(rd.position.z - Z(SHIP.sockets[i]));
      m.opacity = railK >= 0 ? Math.max(0, 1 - d / 0.9) : Math.max(0, m.opacity - dt * 3);
    });
    const charge = tl < 3.9 ? 0 : tl < 9.9 ? 42 : 194;
    const ready = tl > 10.2;
    L.core.intensity = 6 + boost * 10 + (ready ? 4 + Math.sin(t * 6) * 2 : 0);
    (w.coreGlow.material as THREE.SpriteMaterial).opacity = 0.75 + boost * 0.25;
    w.coreGlow.scale.setScalar(3.4 + boost * 1.6 + (ready ? 0.5 + Math.sin(t * 6) * 0.2 : 0));
    w.coreOrb.scale.setScalar(1 + boost * 0.15);

    // Engines
    w.flames.forEach((f, i) => { const k = 0.85 + noise1(t * 14 + i * 9, 3) * 0.3; f.scale.set(1, 1, k); });
    L.exL.intensity = 4 + noise1(t * 12, 1) * 2;
    L.exR.intensity = 3 + noise1(t * 12, 2) * 1.5;

    // Camera: drifts, and leans in when the creature comes out of the dark.
    const push = tl < 3.5 ? 0 : tl < 5.5 ? smooth((tl - 3.5) / 2) : tl < 9.4 ? 1 : 1 - smooth((tl - 9.4) / 2);
    this.placeCamera(push * 0.8, new THREE.Vector3(X(1000), 0, Z(330)));
    this.camera.position.x += Math.sin(t * 0.21) * 0.25;

    this.hud.update(t, tl, pulses, charge, ready, this.camera);
  }
}

// ------------------------------------------------------------------------------- Crew lineup

const CREW: [number, Accessory, number][] = [
  [0xd9773b, "antenna", 0], [0x3ca596, "scarf", 0xd24b62], [0xd24b62, "beanie", 0xe8dfc8], [0x4f7fc9, "propeller", 0xe9b43a],
  [0xe9b43a, "sprout", 0], [0x8a63b8, "bow", 0xf0a0c0], [0x5d9a4b, "headphones", 0x2c2a33], [0xe8dfc8, "goggles", 0xb27c58],
];

export class CrewView implements View {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(28, 16 / 9, 0.5, 400);
  devour = false;
  private beans: Bean[] = [];

  constructor() {
    const s = this.scene;
    space(s);
    s.add(new THREE.HemisphereLight(0x5a5478, 0x0c0b14, 0.8));
    const deck = mesh(new THREE.CylinderGeometry(6.2, 6.5, 0.5, 64), toon(PAL.hull), 0, -0.25, 0);
    s.add(deck);
    const lamp = new THREE.SpotLight(0xffd49a, 300, 0, 0.62, 0.5, 2);
    lamp.position.set(0, 11, 4);
    lamp.target.position.set(0, 0, 0);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(2048, 2048);
    lamp.shadow.bias = -0.001;
    s.add(lamp, lamp.target);
    const rim = new THREE.DirectionalLight(0x8fa0ff, 0.8);
    rim.position.set(-6, 5, -8);
    s.add(rim);
    CREW.forEach(([c, acc, ac], i) => {
      const b = new Bean(c, acc, ac || c, c);
      const k = (i - 3.5) / 3.5;
      b.root.position.set(k * 4.4, 0.08, -Math.cos(k * 1.2) * 1.4 + 1.4);
      b.faceYaw(0);
      s.add(b.root);
      s.add(mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.08, 32), toon(i % 3 ? PAL.floor : PAL.floorAlt), b.root.position.x, 0.04, b.root.position.z));
      this.beans.push(b);
    });
    this.camera.position.set(0, 4.2, 11.5);
    this.camera.lookAt(0, 0.9, 0.6);
  }

  update(t: number, dt: number) {
    this.beans.forEach((b, i) => {
      const ph = (t * 0.6 + i * 0.37) % 4;
      b.hop = ph < 0.35 ? Math.sin((ph / 0.35) * Math.PI) * 0.35 : 0;
      b.faceYaw(Math.sin(t * 0.5 + i) * 0.5);
      b.update(t, dt);
    });
    this.camera.position.x = Math.sin(t * 0.2) * 1.2;
    this.camera.lookAt(0, 0.9, 0.6);
  }
}

// ------------------------------------------------------------------------------- HUD (DOM)

export class Hud {
  el: HTMLDivElement;
  private ring: HTMLDivElement;
  private socks: HTMLDivElement[];
  private c: HTMLSpanElement; private x: HTMLSpanElement; private m: HTMLSpanElement; private e: HTMLSpanElement; private r: HTMLSpanElement;
  private bar: HTMLDivElement; private num: HTMLSpanElement;
  private pops: { el: HTMLSpanElement; at: THREE.Vector3; t0: number }[] = [];
  private shown = 0;

  constructor(parent: HTMLElement) {
    const el = document.createElement("div");
    el.className = "hud";
    el.innerHTML = `
      <div class="plate">
        <div class="timer"><i></i></div>
        <div class="sock"><svg viewBox="0 0 40 40"><path d="M11 14h15v18H11z" fill="#e9b43a" stroke="#16120e" stroke-width="2.5" stroke-linejoin="round"/><path d="M26 18l8-6" stroke="#16120e" stroke-width="5" stroke-linecap="round"/><path d="M26 18l8-6" stroke="#e9b43a" stroke-width="2.5" stroke-linecap="round"/><path d="M14 11h9v3h-9z" fill="#4f4d4a" stroke="#16120e" stroke-width="2"/></svg></div>
        <div class="sock"></div>
        <div class="div"></div>
        <div class="read"><span class="c">14</span><span class="x">×</span><span class="m">3</span><span class="e">=</span><span class="r">42</span></div>
        <div class="gauge"><span class="n">0 / 150</span><div class="track"><div class="fill"></div></div></div>
      </div>
      <div class="code">K7QX</div>`;
    parent.appendChild(el);
    this.el = el;
    const q = <T extends Element>(s: string) => el.querySelector(s) as T;
    this.ring = q(".timer");
    this.socks = [...el.querySelectorAll<HTMLDivElement>(".sock")];
    this.c = q(".c"); this.x = q(".x"); this.m = q(".m"); this.e = q(".e"); this.r = q(".r");
    this.bar = q(".fill"); this.num = q(".n");
  }

  pop(at: THREE.Vector3, label: string, color: number, t: number) {
    const s = document.createElement("span");
    s.className = "pop";
    s.textContent = label;
    s.style.color = `#${color.toString(16).padStart(6, "0")}`;
    this.el.appendChild(s);
    this.pops.push({ el: s, at, t0: t });
  }

  update(t: number, tl: number, pulses: { at: number; c: number; m: number }[], charge: number, ready: boolean, cam: THREE.Camera) {
    const frac = 0.3 + (tl / 12) * 0.35;
    this.ring.style.background = `conic-gradient(#b07cff 0 ${frac * 360}deg, rgba(0,0,0,.45) 0)`;

    let a: { at: number; c: number; m: number } | null = null;
    for (const p of pulses) if (tl >= p.at && tl < p.at + 3.2) a = p;
    const k = (d: number) => (a ? clamp((tl - a.at - d) / 0.14) : 0);
    const fade = a ? 1 - smooth((tl - a.at - 2.7) / 0.5) : 0;
    const set = (s: HTMLElement, v: number, big = 1) => {
      s.style.opacity = String(Math.min(v, fade));
      s.style.transform = `scale(${(0.6 + (1 - Math.pow(1 - v, 3)) * 0.4 + (v > 0 && v < 1 ? Math.sin(v * Math.PI) * 0.15 : 0)) * big})`;
    };
    if (a) {
      this.c.textContent = String(a.c); this.m.textContent = String(a.m);
      this.r.textContent = String(Math.round(a.c * a.m * smooth(clamp((tl - a.at - 0.55) / 0.4))));
    }
    const big = a ? 1 + Math.max(0, 0.35 - Math.abs(tl - a.at - 0.95)) * 0.9 : 1;
    set(this.c, k(0)); set(this.x, k(0.3)); set(this.m, k(0.3)); set(this.e, k(0.55)); set(this.r, k(0.55), big);
    this.socks.forEach((s, i) => {
      const d = a ? tl - a.at - 0.08 - i * 0.16 : 9;
      const on = d >= 0 && d < 0.5 ? 1 - d / 0.5 : 0;
      s.style.boxShadow = `0 0 ${on * 30}px ${on * 8}px rgba(127,240,255,${on * 0.8}), inset 0 0 0 2px #16120e`;
      s.style.transform = `scale(${1 + (d >= 0 && d < 0.3 ? Math.sin((d / 0.3) * Math.PI) * 0.12 : 0)})`;
    });

    if (charge > this.shown) this.shown = Math.min(charge, this.shown + (charge - this.shown) * 0.12 + 0.6);
    if (charge < this.shown) this.shown = charge;
    this.bar.style.width = `${clamp(this.shown / 150) * 100}%`;
    this.bar.classList.toggle("ready", ready);
    this.num.textContent = `${Math.round(this.shown)} / 150`;

    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i];
      const kk = (t - p.t0) / 1.1;
      if (kk >= 1 || kk < 0) { p.el.remove(); this.pops.splice(i, 1); continue; }
      const v = p.at.clone().project(cam);
      const sx = (v.x + 1) / 2 * 1920, sy = (1 - v.y) / 2 * 1080 - kk * 50;
      p.el.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -50%) scale(${0.6 + Math.min(1, kk * 4) * 0.4})`;
      p.el.style.opacity = String(1 - smooth((kk - 0.6) / 0.4));
    }
  }
}
