// Shared 3D building blocks: toon materials, glows, the bean crew with accessories, and the gnawer.
import * as THREE from "three";
import { STYLES } from "../styles";

export const PAL = STYLES.ink.pal;
export const INK = 0x16120e;

// 2D layout pixels -> meters. The ship's layout is authored once and used by both renderers.
export const PX = 50;
export const X = (px: number) => (px - 880) / PX;
export const Z = (py: number) => (py - 520) / PX;

let gradient: THREE.DataTexture | null = null;
export function toonGradient() {
  if (!gradient) {
    gradient = new THREE.DataTexture(new Uint8Array([46, 128, 255]), 3, 1, THREE.RedFormat);
    gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
    gradient.needsUpdate = true;
  }
  return gradient;
}

const cache = new Map<string, THREE.MeshToonMaterial>();
export function toon(color: number, emissive = 0, emissiveIntensity = 1) {
  const key = `${color}|${emissive}|${emissiveIntensity}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(), emissive, emissiveIntensity });
    cache.set(key, m);
  }
  return m;
}
export function lit(color: number) {
  return new THREE.MeshBasicMaterial({ color });
}
export const shade = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** A box laid out in 2D layout pixels, standing on yBase (meters), h meters tall. */
export function boxPx(x0: number, y0: number, x1: number, y1: number, h: number, mat: THREE.Material, yBase = 0) {
  return mesh(new THREE.BoxGeometry((x1 - x0) / PX, h, (y1 - y0) / PX), mat, X((x0 + x1) / 2), yBase + h / 2, Z((y0 + y1) / 2));
}

let glowTexture: THREE.Texture | null = null;
function glowTex() {
  if (!glowTexture) {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, "rgba(255,255,255,1)");
    grd.addColorStop(0.18, "rgba(255,255,255,0.75)");
    grd.addColorStop(0.45, "rgba(255,255,255,0.22)");
    grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    glowTexture = new THREE.CanvasTexture(c);
    glowTexture.colorSpace = THREE.SRGBColorSpace;
  }
  return glowTexture;
}

/** Additive glow sprite (layer 1, so it never gets inked). */
export function glow(color: number, size: number, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity,
  }));
  s.scale.set(size, size, 1);
  s.layers.set(1);
  return s;
}

export function onLayer1<T extends THREE.Object3D>(o: T): T {
  o.traverse((c) => { c.layers.set(1); c.castShadow = false; });
  return o;
}

// ---------------------------------------------------------------- Crew

export type Accessory = "antenna" | "scarf" | "beanie" | "propeller" | "sprout" | "bow" | "headphones" | "goggles" | "none";

/** A simple bean astronaut: one body shape for everyone, told apart by suit color and one accessory. */
export class Bean {
  root = new THREE.Group();
  ring: THREE.Mesh;
  private body = new THREE.Group();
  private legs: THREE.Group[] = [];
  private spin?: THREE.Object3D;
  private tail?: THREE.Object3D;
  private yaw = 0;
  private wantYaw = 0;
  private phase = Math.random() * 10;
  walking = false;
  working = 0;
  hop = 0;

  constructor(color: number, acc: Accessory, accColor = 0xd24b62, ringColor = color) {
    const suit = toon(color);
    const dark = toon(shade(color, 0.72));
    for (const s of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(s * 0.15, 0.26, 0);
      leg.add(mesh(new THREE.CapsuleGeometry(0.11, 0.14, 4, 10), dark, 0, -0.14, 0));
      this.legs.push(leg);
      this.root.add(leg);
    }
    this.body.add(mesh(new THREE.CapsuleGeometry(0.34, 0.4, 8, 18), suit, 0, 0.72, 0));
    const visor = mesh(new THREE.SphereGeometry(1, 20, 14), toon(0x2c3d52), 0, 0.9, 0.24);
    visor.scale.set(0.23, 0.15, 0.13);
    this.body.add(visor);
    const shine = mesh(new THREE.SphereGeometry(1, 10, 8), lit(0xf3ead0), -0.08, 0.95, 0.35);
    shine.scale.set(0.06, 0.035, 0.02);
    shine.castShadow = false;
    this.body.add(shine);
    const pack = mesh(new THREE.BoxGeometry(0.44, 0.46, 0.2), dark, 0, 0.7, -0.33);
    this.body.add(pack);
    this.addAccessory(acc, accColor);
    this.root.add(this.body);

    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.47, 0.58, 40), new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.9, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.075;
    onLayer1(this.ring);
    this.root.add(this.ring);
  }

  private addAccessory(acc: Accessory, c: number) {
    const b = this.body;
    const m = toon(c);
    const top = 1.26;
    if (acc === "antenna") {
      b.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 6), toon(PAL.metalDark), 0.1, top + 0.14, 0));
      b.add(mesh(new THREE.SphereGeometry(0.075, 12, 10), lit(0xff7a4a), 0.1, top + 0.33, 0));
      const g = glow(0xff8a4a, 0.5, 0.8);
      g.position.set(0.1, top + 0.33, 0);
      b.add(g);
    } else if (acc === "scarf") {
      const ring = mesh(new THREE.TorusGeometry(0.33, 0.08, 8, 24), m, 0, 0.62, 0);
      ring.rotation.x = Math.PI / 2;
      b.add(ring);
      const tail = new THREE.Group();
      tail.position.set(0.14, 0.6, -0.28);
      tail.add(mesh(new THREE.BoxGeometry(0.13, 0.36, 0.06), m, 0, -0.17, 0));
      b.add(tail);
      this.tail = tail;
    } else if (acc === "beanie") {
      const cap = mesh(new THREE.SphereGeometry(0.36, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), m, 0, 0.94, 0);
      b.add(cap);
      const brim = mesh(new THREE.TorusGeometry(0.34, 0.065, 8, 24), toon(shade(c, 0.8)), 0, 0.97, 0);
      brim.rotation.x = Math.PI / 2;
      b.add(brim);
      b.add(mesh(new THREE.SphereGeometry(0.1, 10, 8), toon(PAL.trim), 0, top + 0.07, 0));
    } else if (acc === "propeller") {
      b.add(mesh(new THREE.SphereGeometry(0.355, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), m, 0, 0.93, 0));
      b.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 6), toon(PAL.metalDark), 0, top + 0.05, 0));
      const spin = new THREE.Group();
      spin.position.set(0, top + 0.12, 0);
      spin.add(mesh(new THREE.BoxGeometry(0.6, 0.02, 0.09), toon(PAL.hazard)));
      this.spin = spin;
      b.add(spin);
    } else if (acc === "sprout") {
      b.add(mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.2, 6), toon(PAL.plant), 0, top + 0.08, 0));
      for (const s of [-1, 1]) {
        const leaf = mesh(new THREE.SphereGeometry(1, 10, 8), toon(PAL.plant), s * 0.1, top + 0.19, 0);
        leaf.scale.set(0.12, 0.03, 0.07);
        leaf.rotation.z = s * 0.4;
        b.add(leaf);
      }
    } else if (acc === "bow") {
      for (const s of [-1, 1]) {
        const lobe = mesh(new THREE.ConeGeometry(0.11, 0.2, 10), m, 0.14 + s * 0.12, top - 0.02, 0);
        lobe.rotation.z = s * Math.PI / 2;
        b.add(lobe);
      }
      b.add(mesh(new THREE.SphereGeometry(0.06, 10, 8), m, 0.14, top - 0.02, 0));
    } else if (acc === "headphones") {
      const band = mesh(new THREE.TorusGeometry(0.37, 0.04, 6, 24, Math.PI), toon(PAL.metalDark), 0, 0.92, 0);
      b.add(band);
      for (const s of [-1, 1]) {
        const cup = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.1, 14), m, s * 0.37, 0.92, 0);
        cup.rotation.z = Math.PI / 2;
        b.add(cup);
      }
    } else if (acc === "goggles") {
      const strap = mesh(new THREE.TorusGeometry(0.345, 0.03, 6, 28), toon(PAL.metalDark), 0, 1.08, 0);
      strap.rotation.x = Math.PI / 2;
      b.add(strap);
      for (const s of [-1, 1]) {
        const lens = mesh(new THREE.TorusGeometry(0.09, 0.035, 8, 16), m, s * 0.11, 1.12, 0.27);
        lens.rotation.x = -0.5;
        b.add(lens);
        const glass = mesh(new THREE.CircleGeometry(0.08, 16), toon(PAL.glass), s * 0.11, 1.12, 0.27);
        glass.rotation.x = -0.5;
        b.add(glass);
      }
    }
  }

  /** Face a direction on the floor (dx, dz). */
  face(dx: number, dz: number) {
    if (Math.hypot(dx, dz) > 1e-4) this.wantYaw = Math.atan2(dx, dz);
  }
  faceYaw(y: number) { this.wantYaw = y; }

  update(t: number, dt: number) {
    const d = Math.atan2(Math.sin(this.wantYaw - this.yaw), Math.cos(this.wantYaw - this.yaw));
    this.yaw += d * Math.min(1, dt * 10);
    this.root.rotation.y = this.yaw;
    const p = t * (this.walking ? 11 : 2.2) + this.phase;
    const bob = this.walking ? Math.abs(Math.sin(p)) * 0.09 : Math.sin(p) * 0.012;
    const work = this.working ? Math.abs(Math.sin(t * 11)) * 0.05 : 0;
    this.body.position.y = bob + work + this.hop;
    this.body.rotation.z = this.walking ? Math.sin(p) * 0.12 : 0;
    this.body.rotation.x = this.walking ? 0.08 : this.working ? 0.14 + Math.sin(t * 11) * 0.06 : 0;
    const sq = this.walking ? 1 + Math.sin(p * 2) * 0.035 : 1 + Math.sin(p) * 0.012;
    this.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    this.legs.forEach((l, i) => { l.rotation.x = this.walking ? Math.sin(p) * 0.7 * (i ? 1 : -1) : 0; });
    if (this.spin) this.spin.rotation.y += dt * (this.walking ? 22 : 9);
    if (this.tail) {
      this.tail.rotation.x = (this.walking ? -0.7 : -0.15) + Math.sin(t * 6 + this.phase) * (this.walking ? 0.2 : 0.06);
      this.tail.rotation.z = Math.sin(t * 3.3 + this.phase) * 0.12;
    }
  }
}

// ---------------------------------------------------------------- Creature

interface Leg { hip: THREE.Group; knee: THREE.Group; side: number; i: number }

/** The scrap-gnawer: a hull-chewing thing with eight legs and four eyes that shine in the dark. */
export class Gnawer3D {
  root = new THREE.Group();
  private bodyMat = new THREE.MeshToonMaterial({ color: 0x40374f, gradientMap: toonGradient(), emissive: 0x000000 });
  private body = new THREE.Group();
  private legs: Leg[] = [];
  private eyes: THREE.Sprite[] = [];
  moving = 0;
  hurt = 0;
  /** 1 = drifting in space (legs tucked, slow swimming), 0 = gripping a surface. */
  float = 1;
  tumble = 0;

  constructor() {
    const c = this.bodyMat, d = toon(0x2a2236);
    const torso = mesh(new THREE.SphereGeometry(1, 20, 14), c, 0, 0.42, -0.05);
    torso.scale.set(0.42, 0.3, 0.58);
    this.body.add(torso);
    for (let i = 0; i < 3; i++) {
      const plate = mesh(new THREE.SphereGeometry(1, 14, 10), d, 0, 0.62 - i * 0.02, 0.15 - i * 0.24);
      plate.scale.set(0.3 - i * 0.04, 0.12, 0.14);
      this.body.add(plate);
    }
    this.body.add(mesh(new THREE.SphereGeometry(0.27, 18, 14), c, 0, 0.46, 0.55));
    for (const s of [-1, 1]) {
      const horn = mesh(new THREE.ConeGeometry(0.06, 0.28, 8), d, s * 0.12, 0.7, 0.5);
      horn.rotation.set(-0.7, 0, s * -0.35);
      this.body.add(horn);
      const jaw = mesh(new THREE.ConeGeometry(0.05, 0.22, 8), toon(PAL.trim), s * 0.1, 0.36, 0.8);
      jaw.rotation.set(Math.PI / 2 + 0.2, 0, s * 0.3);
      this.body.add(jaw);
    }
    const eyeMat = lit(0xfff3b0);
    for (const [x, y, z] of [[-0.08, 0.55, 0.78], [0.08, 0.55, 0.78], [-0.16, 0.5, 0.72], [0.16, 0.5, 0.72]]) {
      const e = mesh(new THREE.SphereGeometry(0.045, 10, 8), eyeMat, x, y, z);
      e.castShadow = false;
      this.body.add(e);
      const g = glow(0xfff0a0, 0.42, 0.9);
      g.position.set(x, y, z + 0.03);
      this.eyes.push(g);
      this.body.add(g);
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const hip = new THREE.Group();
        hip.position.set(side * 0.3, 0.42, 0.32 - i * 0.24);
        const upper = mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.46, 6), d, side * 0.23, 0, 0);
        upper.rotation.z = Math.PI / 2;
        hip.add(upper);
        const knee = new THREE.Group();
        knee.position.set(side * 0.46, 0, 0);
        const lower = mesh(new THREE.CylinderGeometry(0.035, 0.015, 0.6, 6), d, side * 0.0, -0.28, 0);
        knee.add(lower);
        hip.add(knee);
        this.body.add(hip);
        this.legs.push({ hip, knee, side, i });
      }
    }
    this.root.add(this.body);
  }

  update(t: number, dt: number) {
    const gait = t * 15 * this.moving;
    for (const L of this.legs) {
      const ph = gait + L.i * 1.6 + (L.side > 0 ? Math.PI : 0);
      const k = Math.min(1, this.moving) * (1 - this.float);
      const f = this.float;
      const swim = Math.sin(t * 2.4 + L.i * 0.8 + (L.side > 0 ? 0.4 : 0));
      // Gripping: legs splay out and step. Drifting: legs fold up under the body and paddle slowly.
      L.hip.rotation.y = lerp(Math.sin(ph) * 0.4 * k + Math.sin(t * 1.3 + L.i) * 0.04, swim * 0.3, f);
      L.hip.rotation.z = L.side * lerp(0.55 + Math.max(0, Math.cos(ph)) * 0.35 * k, 0.2 + swim * 0.12, f);
      L.knee.rotation.z = -L.side * lerp(0.25 + Math.sin(ph) * 0.15 * k, 1.9 + swim * 0.2, f);
    }
    this.hurt = Math.max(0, this.hurt - dt * 3);
    this.body.position.x = this.hurt > 0 ? Math.sin(t * 70) * 0.05 * this.hurt : 0;
    this.body.position.y = this.float * Math.sin(t * 1.7) * 0.1;
    this.body.rotation.z = this.float * Math.sin(t * 0.9) * 0.18 + this.tumble;
    this.body.rotation.x = this.float * Math.sin(t * 1.3) * 0.12;
    this.bodyMat.emissive.setRGB(this.hurt * 0.35, this.hurt * 0.06, this.hurt * 0.04);
    const blink = Math.sin(t * 0.9) > 0.985 ? 0.1 : 1;
    this.eyes.forEach((e, i) => { (e.material as THREE.SpriteMaterial).opacity = blink * (0.75 + Math.sin(t * 3 + i) * 0.2); });
  }
}
