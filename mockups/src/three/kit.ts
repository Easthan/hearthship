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
    grd.addColorStop(0.45, "rgba(255,255,255,0.2)");
    grd.addColorStop(0.65, "rgba(255,255,255,0.065)");
    grd.addColorStop(0.83, "rgba(255,255,255,0.013)"); // (a long soft tail: no visible disc on a dark sky)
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

/** The crew: one gumdrop body for everyone (two dot eyes, mitten hands, little feet), told apart
 *  by suit color and one accessory. Deliberately not a visor-and-backpack astronaut. */
export class Bean {
  root = new THREE.Group();
  ring: THREE.Mesh;
  private body = new THREE.Group();
  private legs: THREE.Group[] = [];
  private hands: THREE.Mesh[] = [];
  private eyes: THREE.Object3D[] = [];
  private spin?: THREE.Object3D;
  private tail?: THREE.Object3D;
  private yaw = 0;
  private wantYaw = 0;
  private phase = Math.random() * 10;
  walking = false;
  working = 0;
  hop = 0;
  /** What this crew member is carrying (held in front in both mittens), if anything. */
  private carried: THREE.Object3D | null = null;

  /** `robot`: a filler bot (design §3.7: visible crew robots) gets screen eyes, rivets and a bulb antenna. */
  constructor(color: number, acc: Accessory, accColor = 0xd24b62, ringColor = color, robot = false) {
    const suit = toon(color);
    const dark = toon(shade(color, 0.62));
    for (const s of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(s * 0.17, 0.12, 0);
      const foot = mesh(new THREE.SphereGeometry(1, 14, 10), dark, 0, -0.06, 0.05);
      foot.scale.set(0.12, 0.07, 0.16);
      leg.add(foot);
      this.legs.push(leg);
      this.root.add(leg);
    }
    // Gumdrop: wide at the bottom, round on top.
    const prof = [[0, 0.08], [0.3, 0.09], [0.42, 0.16], [0.45, 0.32], [0.43, 0.52], [0.37, 0.72], [0.27, 0.9], [0.14, 1.02], [0, 1.06]]
      .map(([r, y]) => new THREE.Vector2(r, y));
    const curve = new THREE.SplineCurve(prof);
    this.body.add(mesh(new THREE.LatheGeometry(curve.getPoints(24), 32), suit));
    // Face: two dot eyes with a glint. That's all. (Robots: two glowing screen eyes and rivets.)
    if (robot) {
      // A dome in their own color over the top half (as in the portraits; the rim and visor say "robot"), a dark visor band with two
      // glowing screen eyes, rivets, and an antenna with a red bulb on top.
      const dome = mesh(new THREE.SphereGeometry(0.4, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), toon(new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.12).getHex()), 0, 0.64, 0);
      dome.scale.set(1.04, 1.06, 1.04);
      this.body.add(dome);
      const rim = mesh(new THREE.TorusGeometry(0.41, 0.03, 8, 32), toon(PAL.metalDark), 0, 0.64, 0);
      rim.rotation.x = Math.PI / 2;
      this.body.add(rim);
      const visor = mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.15, 24, 1, true, -0.95, 1.9), toon(0x1a1d24), 0, 0.76, 0);
      (visor.material as THREE.Material).side = THREE.DoubleSide;
      this.body.add(visor);
      for (const s of [-1, 1]) {
        const eye = mesh(new THREE.BoxGeometry(0.15, 0.12, 0.03), lit(0xb8fbff), s * 0.14, 0.77, 0.41);
        eye.rotation.y = s * 0.33;
        eye.castShadow = false;
        this.body.add(eye);
        const rivet = mesh(new THREE.SphereGeometry(0.035, 8, 6), toon(PAL.metal), s * 0.3, 0.42, 0.33);
        rivet.castShadow = false;
        this.body.add(rivet);
      }
      // A little grille mouth under the eyes.
      const grille = mesh(new THREE.BoxGeometry(0.16, 0.035, 0.03), lit(0x6fd8e8), 0, 0.6, 0.43);
      grille.castShadow = false;
      this.body.add(grille);
      // The bulb antenna: on top, or out of the side when a hat or a plant is up there (as in the portraits).
      const side = acc === "beanie" || acc === "propeller" || acc === "sprout";
      if (acc !== "antenna") {
        const ant = new THREE.Group();
        if (side) { ant.position.set(-0.28, 0.86, 0); ant.rotation.z = 0.6; } else ant.position.set(0, 1.0, 0);
        ant.add(mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.06, 20), toon(0xc3ccd6), 0, side ? 0 : 0.05, 0));
        ant.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.3, 6), toon(PAL.metalDark), 0, 0.18, 0));
        ant.add(mesh(new THREE.SphereGeometry(0.075, 10, 8), lit(0xff5a4a), 0, 0.36, 0));
        const g = glow(0xff5a4a, 0.45, 0.8);
        g.position.set(0, 0.36, 0);
        ant.add(g);
        if (side) ant.children[0].visible = false;
        this.body.add(ant);
      }
    }
    // Big dot eyes set high on the face (so they read from the couch, looking down) and a small smile.
    for (const s of robot ? [] : [-1, 1]) {
      const eye = mesh(new THREE.SphereGeometry(1, 12, 10), toon(0x16120e), s * 0.13, 0.71, 0.36);
      eye.scale.set(0.075, 0.105, 0.045);
      eye.rotation.x = -0.35;
      eye.castShadow = false;
      this.body.add(eye);
      this.eyes.push(eye);
      const glint = mesh(new THREE.SphereGeometry(0.026, 8, 6), lit(0xfff8e8), s * 0.13 - 0.02, 0.75, 0.395);
      glint.castShadow = false;
      this.body.add(glint);
      this.eyes.push(glint);
    }
    if (!robot) {
      const smile = mesh(new THREE.TorusGeometry(0.06, 0.016, 6, 14, Math.PI), toon(0x16120e), 0, 0.6, 0.405);
      smile.rotation.set(-0.25, 0, Math.PI);
      smile.castShadow = false;
      this.body.add(smile);
    }
    for (const s of [-1, 1]) {
      const h = mesh(new THREE.SphereGeometry(0.09, 12, 10), dark, s * 0.42, 0.36, 0.06);
      this.hands.push(h);
      this.body.add(h);
    }
    // The accessory, a little larger than life so it reads on the TV; robots wear theirs on top of the dome.
    const accG = new THREE.Group();
    this.addAccessory(acc, accColor, accG);
    const k = robot ? 1.15 : 1.12;
    accG.scale.setScalar(k);
    accG.position.y = (robot ? 0.08 : 0) - 0.8 * (k - 1); // grown about the head, so it stays seated
    this.body.add(accG);
    this.root.add(this.body);

    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.6, 40), new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.9, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.075;
    onLayer1(this.ring);
    this.root.add(this.ring);
  }

  private addAccessory(acc: Accessory, c: number, b: THREE.Group) {
    const m = toon(c);
    const top = 1.06;
    if (acc === "antenna") {
      b.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 6), toon(PAL.metalDark), 0.1, top + 0.14, 0));
      b.add(mesh(new THREE.SphereGeometry(0.075, 12, 10), lit(0xff7a4a), 0.1, top + 0.33, 0));
      const g = glow(0xff8a4a, 0.5, 0.8);
      g.position.set(0.1, top + 0.33, 0);
      b.add(g);
    } else if (acc === "scarf") {
      const ring = mesh(new THREE.TorusGeometry(0.41, 0.07, 8, 28), m, 0, 0.44, 0);
      ring.rotation.x = Math.PI / 2;
      b.add(ring);
      const tail = new THREE.Group();
      tail.position.set(0.16, 0.44, -0.38);
      tail.add(mesh(new THREE.BoxGeometry(0.13, 0.36, 0.06), m, 0, -0.17, 0));
      b.add(tail);
      this.tail = tail;
    } else if (acc === "beanie") {
      const cap = mesh(new THREE.SphereGeometry(0.3, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), m, 0, 0.8, 0);
      b.add(cap);
      const brim = mesh(new THREE.TorusGeometry(0.31, 0.06, 8, 24), toon(shade(c, 0.8)), 0, 0.82, 0);
      brim.rotation.x = Math.PI / 2;
      b.add(brim);
      b.add(mesh(new THREE.SphereGeometry(0.1, 10, 8), toon(PAL.trim), 0, top + 0.06, 0));
    } else if (acc === "propeller") {
      b.add(mesh(new THREE.SphereGeometry(0.29, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), m, 0, 0.8, 0));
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
        const lobe = mesh(new THREE.ConeGeometry(0.11, 0.2, 10), m, 0.12 + s * 0.12, top - 0.06, 0);
        lobe.rotation.z = s * Math.PI / 2;
        b.add(lobe);
      }
      b.add(mesh(new THREE.SphereGeometry(0.06, 10, 8), m, 0.12, top - 0.06, 0));
    } else if (acc === "headphones") {
      const band = mesh(new THREE.TorusGeometry(0.33, 0.04, 6, 24, Math.PI), toon(PAL.metalDark), 0, 0.74, 0);
      b.add(band);
      for (const s of [-1, 1]) {
        const cup = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.1, 14), m, s * 0.36, 0.72, 0);
        cup.rotation.z = Math.PI / 2;
        b.add(cup);
      }
    } else if (acc === "goggles") {
      const strap = mesh(new THREE.TorusGeometry(0.335, 0.03, 6, 28), toon(PAL.metalDark), 0, 0.8, 0);
      strap.rotation.x = Math.PI / 2;
      b.add(strap);
      for (const s of [-1, 1]) {
        const lens = mesh(new THREE.TorusGeometry(0.085, 0.032, 8, 16), m, s * 0.12, 0.84, 0.27);
        lens.rotation.x = -0.5;
        b.add(lens);
        const glass = mesh(new THREE.CircleGeometry(0.075, 16), toon(PAL.glass), s * 0.12, 0.84, 0.27);
        glass.rotation.x = -0.5;
        b.add(glass);
      }
    }
  }

  /** A character's head: ears, horns, a fin or a frog's eyes, and their build (game/view/cast.ts). */
  dress(head: "round" | "cat" | "bunny" | "bear" | "mouse" | "frog" | "horns" | "fin", color: number, wide = 1, tall = 1) {
    const suit = toon(color), pale = toon(new THREE.Color(color).lerp(new THREE.Color(0xfff0dc), 0.6).getHex());
    const b = new THREE.Group();
    for (const s of [-1, 1]) {
      if (head === "cat") {
        const ear = mesh(new THREE.ConeGeometry(0.16, 0.36, 4), suit, s * 0.27, 1.02, 0);
        ear.rotation.set(0, Math.PI / 4, -s * 0.35); b.add(ear);
        const inn = mesh(new THREE.ConeGeometry(0.085, 0.2, 4), pale, s * 0.27, 1.0, 0.075);
        inn.rotation.set(0, Math.PI / 4, -s * 0.35); b.add(inn);
      } else if (head === "bunny") {
        const ear = mesh(new THREE.CapsuleGeometry(0.1, 0.44, 6, 14), suit, s * 0.2, 1.26, -0.04);
        ear.rotation.z = -s * 0.2; b.add(ear);
        const inn = mesh(new THREE.CapsuleGeometry(0.05, 0.34, 6, 12), pale, s * 0.2, 1.26, 0.045);
        inn.rotation.z = -s * 0.2; b.add(inn);
      } else if (head === "bear" || head === "mouse") {
        const r = head === "bear" ? 0.15 : 0.23, x = head === "bear" ? 0.29 : 0.36;
        const ear = mesh(new THREE.SphereGeometry(r, 18, 14), suit, s * x, 0.98, -0.02);
        ear.scale.z = 0.5; b.add(ear);
        const inn = mesh(new THREE.SphereGeometry(r * 0.6, 14, 10), pale, s * x, 0.98, 0.06);
        inn.scale.z = 0.35; b.add(inn);
      } else if (head === "frog") {
        b.add(mesh(new THREE.SphereGeometry(0.16, 18, 14), suit, s * 0.2, 1.0, 0.1));
        b.add(mesh(new THREE.SphereGeometry(0.105, 16, 12), lit(0xfff8e8), s * 0.2, 1.05, 0.185));
        const pupil = mesh(new THREE.SphereGeometry(0.055, 12, 10), toon(0x16120e), s * 0.2, 1.07, 0.265);
        pupil.castShadow = false; b.add(pupil);
      } else if (head === "horns") {
        const horn = mesh(new THREE.ConeGeometry(0.085, 0.36, 10), toon(0xe8dcc0), s * 0.33, 1.0, 0);
        horn.rotation.z = -s * 0.75; b.add(horn);
      } else if (head === "fin") {
        const gill = mesh(new THREE.ConeGeometry(0.1, 0.24, 4), suit, s * 0.46, 0.6, -0.02);
        gill.rotation.z = -s * 1.35; b.add(gill);
      }
    }
    if (head === "fin") {
      const sh = new THREE.Shape();
      sh.moveTo(-0.26, 0); sh.quadraticCurveTo(-0.22, 0.4, 0.16, 0.46); sh.quadraticCurveTo(0.06, 0.22, 0.26, 0); sh.closePath();
      const fin = mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.09, bevelEnabled: false }), suit, 0.045, 0.94, -0.02);
      fin.rotation.y = Math.PI / 2; b.add(fin);
    }
    // A frog looks out of the eyes on top, not the pair on its face.
    if (head === "frog") for (const e of this.eyes) e.visible = false;
    this.body.add(b);
    this.build.set(wide, tall, wide);
    this.body.scale.copy(this.build);
  }
  private build = new THREE.Vector3(1, 1, 1);

  /** Face a direction on the floor (dx, dz). */
  face(dx: number, dz: number) {
    if (Math.hypot(dx, dz) > 1e-4) this.wantYaw = Math.atan2(dx, dz);
  }
  faceYaw(y: number) { this.wantYaw = y; }

  carry(obj: THREE.Object3D | null) {
    if (obj === this.carried) return;
    if (this.carried) this.body.remove(this.carried);
    this.carried = obj;
    if (obj) { obj.position.set(0, 0.5, 0.5); this.body.add(obj); }
  }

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
    this.body.scale.set(this.build.x / Math.sqrt(sq), this.build.y * sq, this.build.z / Math.sqrt(sq));
    this.legs.forEach((l, i) => { l.rotation.x = this.walking ? Math.sin(p) * 0.7 * (i ? 1 : -1) : 0; });
    // Mittens: swing when walking, take turns when working.
    this.hands.forEach((h, i) => {
      const s = i ? 1 : -1;
      if (this.carried) { h.position.set(s * 0.3, 0.5, 0.36); return; }
      h.position.x = s * 0.42;
      h.position.z = 0.06 + (this.walking ? Math.sin(p) * 0.12 * s : this.working ? 0.14 : 0);
      h.position.y = 0.36 + (this.working ? Math.abs(Math.sin(t * 11 + i * Math.PI / 2)) * 0.1 : 0);
    });
    if (this.spin) this.spin.rotation.y += dt * (this.walking ? 22 : 9);
    if (this.tail) {
      this.tail.rotation.x = (this.walking ? -0.7 : -0.15) + Math.sin(t * 6 + this.phase) * (this.walking ? 0.2 : 0.06);
      this.tail.rotation.z = Math.sin(t * 3.3 + this.phase) * 0.12;
    }
  }
}

// ---------------------------------------------------------------- Creature


/** The scrap-gnawer: a hull-chewing thing with eight legs and four eyes that shine in the dark. */
/** The hull-leech: a fat, legless space eel. It swims with a body wave, and latches onto the hull
 *  with a round sucker mouth ringed with teeth. Nothing about it needs a floor. */
export class Gnawer3D {
  root = new THREE.Group();
  readonly bodyMat = new THREE.MeshToonMaterial({ color: 0x40374f, gradientMap: toonGradient(), emissive: 0x000000 });
  private body = new THREE.Group();
  private segs: THREE.Group[] = [];
  private lip: THREE.Mesh;
  private fins: THREE.Mesh[] = [];
  private eyes: THREE.Sprite[] = [];
  moving = 0;
  hurt = 0;
  /** Kept for the shared interface; the leech always swims. */
  float = 1;
  tumble = 0;
  /** 0..1: mouth on the hull (front steadies, the tail thrashes). */
  biting = 0;

  constructor() {
    const c = this.bodyMat, d = toon(0x2a2236), belly = toon(0x8a6f8c);
    const R = [0.36, 0.34, 0.3, 0.25, 0.19, 0.13];
    let z = 0.42;
    R.forEach((r, i) => {
      const g = new THREE.Group();
      g.position.set(0, 0.42, z);
      const ball = mesh(new THREE.SphereGeometry(1, 20, 14), c);
      ball.scale.set(r, r * 0.86, r * 1.25);
      g.add(ball);
      const under = mesh(new THREE.SphereGeometry(1, 16, 10), belly, 0, -r * 0.32, 0);
      under.scale.set(r * 0.8, r * 0.5, r * 1.05);
      g.add(under);
      const plate = mesh(new THREE.SphereGeometry(1, 14, 8), d, 0, r * 0.62, 0);
      plate.scale.set(r * 0.62, r * 0.3, r * 0.8);
      g.add(plate);
      this.body.add(g);
      this.segs.push(g);
      z -= r * 1.05 + (R[i + 1] ?? 0.1) * 0.95;
    });
    // Sucker mouth: a fleshy ring facing forward, teeth pointing inward, dark throat.
    const head = this.segs[0];
    this.lip = mesh(new THREE.TorusGeometry(0.24, 0.085, 10, 24), toon(0x6b4f6e), 0, 0, 0.42);
    head.add(this.lip);
    const throat = mesh(new THREE.CircleGeometry(0.2, 20), toon(0x120c16), 0, 0, 0.43);
    head.add(throat);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const tooth = mesh(new THREE.ConeGeometry(0.035, 0.12, 6), toon(PAL.trim), Math.cos(a) * 0.19, Math.sin(a) * 0.19, 0.44);
      tooth.rotation.z = a + Math.PI / 2;
      tooth.castShadow = false;
      head.add(tooth);
    }
    // Two small glowing eyes up on the brow.
    for (const x of [-0.13, 0.13]) {
      const e = mesh(new THREE.SphereGeometry(0.05, 10, 8), lit(0xfff3b0), x, 0.25, 0.26);
      e.castShadow = false;
      head.add(e);
      const g = glow(0xfff0a0, 0.42, 0.9);
      g.position.set(x, 0.26, 0.3);
      this.eyes.push(g);
      head.add(g);
    }
    // Side fins and a tail fin: flat, ragged, they flap as it swims.
    for (const sgn of [-1, 1]) {
      const fin = mesh(new THREE.ConeGeometry(0.16, 0.42, 3), d, sgn * 0.36, 0, -0.05);
      fin.scale.set(1, 0.25, 1);
      fin.rotation.set(Math.PI / 2, 0, sgn * -1.2);
      this.segs[1].add(fin);
      this.fins.push(fin);
    }
    const tail = mesh(new THREE.ConeGeometry(0.2, 0.4, 3), d, 0, 0, -0.26);
    tail.scale.set(1, 0.22, 1);
    tail.rotation.x = -Math.PI / 2;
    this.segs[this.segs.length - 1].add(tail);
    this.root.add(this.body);
  }

  update(t: number, dt: number) {
    // Body wave: grows toward the tail. Biting steadies the head and makes the tail thrash.
    const speed = 3 + this.biting * 4;
    this.segs.forEach((g, i) => {
      const k = i / (this.segs.length - 1);
      const amp = (0.06 + k * 0.22) * (1 - this.biting * (1 - k) * 0.9);
      g.position.x = Math.sin(t * speed - i * 0.9) * amp;
      g.rotation.y = Math.cos(t * speed - i * 0.9) * amp * 0.9;
    });
    this.fins.forEach((f, i) => { f.rotation.y = Math.sin(t * 5 + i * Math.PI) * 0.35; });
    const chew = this.biting * Math.max(0, Math.sin(t * 9));
    this.lip.scale.setScalar(1 - chew * 0.15);
    this.hurt = Math.max(0, this.hurt - dt * 9);
    this.body.position.x = this.hurt > 0 ? Math.sin(t * 70) * 0.05 * this.hurt : 0;
    const calm = 1 - this.biting * 0.8;
    this.body.position.y = Math.sin(t * 1.7) * 0.1 * calm;
    this.body.rotation.z = Math.sin(t * 0.9) * 0.12 * calm + this.tumble;
    this.body.rotation.x = Math.sin(t * 1.3) * 0.08 * calm;
    // A quick pale flash per hit, so it stays a dark creature with glinting eyes.
    this.bodyMat.emissive.setRGB(this.hurt * 0.2, this.hurt * 0.17, this.hurt * 0.15);
    const blink = Math.sin(t * 0.9) > 0.985 ? 0.1 : 1;
    this.eyes.forEach((e, i) => { (e.material as THREE.SpriteMaterial).opacity = blink * (0.75 + Math.sin(t * 3 + i) * 0.2); });
  }
}
