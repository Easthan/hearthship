// The star system around the ship (rules v2, WORLD FRAME; lives in the view's world group, so
// P(x, y) is a world point): the system's star, its planets, and the places to visit, each with
// its own readable silhouette and a clear state.
// - scrap cloud: a warm haze with glinting debris (the pieces are flotsam, outside.ts)
// - ore rock: a lumpy rock with gold crystals; cracks glow as it's shot; it breaks into chunks
// - distress pod: a capsule with a lit window, a little passenger inside, a blinking beacon
// - trader: a cozy shop station with a striped awning and a lit nut sign (no words)
// - comet: a bright icy head with a long sparkling tail
// - space whale: big, gentle and glowing; it sings in rings while you keep pace (no legs)
// - pirates: a rocky hideout with their flag (the raider skiffs are outside.ts)
// - nebula: a soft colored fog
// - planet: big and slowly turning, below the ship; a ring when a passenger wants to go there
// Eaten places darken, shrink and sink into the dark; finished ones settle down.
import * as THREE from "three";
import { glow, lit, mesh, onLayer1, PAL, shade, toon, toonGradient } from "../../three/kit";
import { SHIP_CENTER } from "../sim/grid.ts";
import { T } from "../sim/tuning.ts";
import type { GameState, Place, StarSystem } from "../sim/types.ts";
import { MISC, PLACE_ICONS } from "../ui/icons.ts";
import { P, additive, clamp, damp, noise1, picture, rnd, smooth, svgTexture } from "./common";
import type { Fx } from "./fx";
import { alien } from "./ferry";

/** Push a point down by h meters but keep it on the same spot of the screen (the camera looks
 *  down at 56 degrees), so things below the deck still sit where the rules say they are. */
const SINK = Math.cos(THREE.MathUtils.degToRad(56)) / Math.sin(THREE.MathUtils.degToRad(56));
function sunk(x: number, y: number, h: number) { const v = P(x, y, -h); v.z -= h * SINK; return v; }

// ------------------------------------------------------------------ planet looks

const PLANET_LOOKS = [
  { base: "#7cc0a8", band: "#4f9a84", spots: "#a8e0c8", ring: null, kind: "bands" },
  { base: "#4f86c8", band: "#3a6aa8", spots: "#7cc85a", ring: null, kind: "land" },
  { base: "#e0a060", band: "#c07a40", spots: "#f0c890", ring: "#e8dcc0", kind: "bands" },
  { base: "#6a3a3a", band: "#3a2226", spots: "#ff8a3a", ring: null, kind: "cracks" },
  { base: "#d8ecf4", band: "#a8c8dc", spots: "#ffffff", ring: null, kind: "craters" },
  { base: "#e0b070", band: "#b8844a", spots: "#f0d098", ring: null, kind: "craters" },
  { base: "#9a7ad0", band: "#7a5ab0", spots: "#c8b0f0", ring: "#d8c8f0", kind: "bands" },
  { base: "#a0a0a8", band: "#7a7a86", spots: "#c8c8d0", ring: null, kind: "craters" },
] as const;

const planetTex = new Map<number, THREE.CanvasTexture>();
function planetTexture(look: number) {
  const hit = planetTex.get(look);
  if (hit) return hit;
  const L = PLANET_LOOKS[look % PLANET_LOOKS.length];
  const c = document.createElement("canvas");
  c.width = 512; c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = L.base; g.fillRect(0, 0, 512, 256);
  let sd = 11 + look * 97;
  const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  if (L.kind === "bands") {
    for (let i = 0; i < 9; i++) {
      g.fillStyle = i % 2 ? L.band : L.spots; g.globalAlpha = 0.55;
      const y = 20 + i * 26 + r() * 10, h = 8 + r() * 16;
      g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= 512; x += 32) g.lineTo(x, y + Math.sin(x / 50 + i) * 5);
      g.lineTo(512, y + h); g.lineTo(0, y + h); g.fill();
    }
    g.globalAlpha = 1;
  } else if (L.kind === "land") {
    g.fillStyle = L.spots;
    for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(r() * 512, 40 + r() * 176, 30 + r() * 50, 18 + r() * 30, r() * 3, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = "rgba(255,255,255,.55)";
    for (let i = 0; i < 14; i++) { g.beginPath(); g.ellipse(r() * 512, r() * 256, 20 + r() * 40, 4 + r() * 6, 0, 0, Math.PI * 2); g.fill(); }
  } else if (L.kind === "cracks") {
    g.strokeStyle = L.spots; g.lineWidth = 4;
    for (let i = 0; i < 26; i++) { g.beginPath(); let x = r() * 512, y = r() * 256; g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 60; y += (r() - 0.5) * 40; g.lineTo(x, y); } g.stroke(); }
  } else {
    for (let i = 0; i < 60; i++) {
      const cx = r() * 512, cy = 20 + r() * 216, rad = 4 + r() * r() * 30;
      g.fillStyle = L.spots; g.beginPath(); g.ellipse(cx - rad * 0.15, cy - rad * 0.15, rad, rad * 0.9, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = L.band; g.beginPath(); g.ellipse(cx, cy, rad * 0.85, rad * 0.78, 0, 0, Math.PI * 2); g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  planetTex.set(look, tex);
  return tex;
}

// ------------------------------------------------------------------ the views

abstract class PlaceView {
  root = new THREE.Group();
  body = new THREE.Group();
  /** Seconds since it was eaten (-1: not eaten). */
  eatenT = -1;
  doneT = -1;
  hit = 0;
  constructor(public p: Place) { this.root.add(this.body); }
  /** Where its body sits (world group coords). */
  place(p: Place) { this.root.position.copy(P(p.x, p.y)); }
  abstract tick(p: Place, s: GameState, t: number, dt: number, fx: Fx): void;
  /** Gone for good (eaten and swallowed, or finished and faded). */
  gone = false;
  /** Its "match speed here" guide, if it has one. */
  ring: GuideRing | null = null;
}

/** The ore rock: a lumpy body, gold crystals, cracks that glow as it's shot, then chunks. */
class RockView extends PlaceView {
  private rock: THREE.Mesh;
  private cracks: THREE.Mesh[] = [];
  private shards: { m: THREE.Mesh; v: THREE.Vector3; spin: THREE.Vector3 }[] = [];
  private R: number;
  constructor(p: Place) {
    super(p);
    const R = this.R = p.r / 50;
    const geo = new THREE.DodecahedronGeometry(R, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(pos, i);
      const k = 0.8 + rnd(p.id, Math.round((v.x * 3 + v.y * 7 + v.z * 11) * 10)) * 0.32;
      pos.setXYZ(i, v.x * k, v.y * k * 0.8, v.z * k);
    }
    geo.computeVertexNormals();
    this.rock = mesh(geo, toon([0x8a7464, 0x7a6a5a, 0x96806a][p.id % 3]));
    this.body.add(this.rock);
    // Gold crystals stuck in its top.
    for (let i = 0; i < 7; i++) {
      const a = rnd(p.id, i + 3) * Math.PI * 2, el = 0.35 + rnd(p.id, i + 9) * 0.5;
      const cr = mesh(new THREE.OctahedronGeometry(R * (0.14 + rnd(p.id, i) * 0.1)), toon(0xffcf5a, 0xb07a10, 0.6));
      cr.position.set(Math.cos(a) * Math.cos(el) * R * 0.85, Math.sin(el) * R * 0.72, Math.sin(a) * Math.cos(el) * R * 0.85);
      cr.scale.y = 1.6;
      cr.lookAt(0, 0, 0); cr.rotateX(Math.PI / 2);
      this.rock.add(cr);
    }
    const shine = glow(0xffd27a, R * 1.6, 0.25);
    shine.position.y = R * 0.6;
    this.rock.add(shine);
    // Cracks: glowing seams over the top, revealed as it takes damage.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + rnd(p.id, i + 20);
      const c = new THREE.Mesh(new THREE.BoxGeometry(R * (0.5 + rnd(p.id, i + 30) * 0.5), 0.06, 0.09), additive(0xff9a3a, 0.95));
      c.position.set(Math.cos(a) * R * 0.38, R * 0.72, Math.sin(a) * R * 0.38);
      c.rotation.y = -a + (rnd(p.id, i + 40) - 0.5);
      c.visible = false;
      onLayer1(c);
      this.rock.add(c);
      this.cracks.push(c);
    }
    this.body.position.y = -R * 0.25;
  }
  tick(p: Place, _s: GameState, t: number, dt: number, fx: Fx) {
    this.place(p);
    this.rock.rotation.y = t * 0.05 + this.p.id;
    this.hit = Math.max(0, this.hit - dt * 6);
    this.rock.position.x = this.hit > 0 ? Math.sin(t * 60) * 0.12 * this.hit : 0;
    const shown = Math.ceil(p.progress * this.cracks.length);
    this.cracks.forEach((c, i) => { c.visible = i < shown; (c.material as THREE.MeshBasicMaterial).opacity = 0.7 + Math.sin(t * 6 + i) * 0.25; });
    if (p.state === "done" && this.doneT < 0) {
      this.doneT = 0;
      // It breaks apart: shards drift off and fade.
      this.rock.visible = false;
      for (let i = 0; i < 7; i++) {
        const geo = new THREE.DodecahedronGeometry(this.R * (0.22 + rnd(p.id, i + 50) * 0.18), 0);
        const m = mesh(geo, toon(0x8a7464));
        const a = (i / 7) * Math.PI * 2;
        m.position.set(Math.cos(a) * this.R * 0.4, 0, Math.sin(a) * this.R * 0.4);
        this.body.add(m);
        this.shards.push({ m, v: new THREE.Vector3(Math.cos(a) * 1.6, 0.2, Math.sin(a) * 1.6), spin: new THREE.Vector3(rnd(i, 1), rnd(i, 2), rnd(i, 3)) });
      }
      const w = this.root.position;
      fx.burst({ x: w.x, y: 0.5, z: w.z, n: 30, color: 0xffd27a, speed: 6, size: 0.35, life: 1, drag: 1.5 });
      fx.explosion(new THREE.Vector3(w.x, 0.5, w.z), 1.4);
    }
    if (this.doneT >= 0) {
      this.doneT += dt;
      const k = clamp(this.doneT / 4);
      for (const sh of this.shards) {
        sh.m.position.addScaledVector(sh.v, dt);
        sh.m.rotation.x += sh.spin.x * dt; sh.m.rotation.y += sh.spin.y * dt;
        sh.m.scale.setScalar(Math.max(0.01, 1 - k));
      }
      if (k >= 1) this.gone = true;
    }
  }
}

/** The distress pod: a capsule, a lit window with its passenger, a blinking beacon and rings. */
class PodView extends PlaceView {
  private win: THREE.MeshBasicMaterial;
  private beacon: THREE.Mesh;
  private beaconGlow: THREE.Sprite;
  private pulse: THREE.Mesh;
  private who: THREE.Group;
  constructor(p: Place) {
    super(p);
    const b = this.body;
    const k = 1.35;
    const cap = mesh(new THREE.CapsuleGeometry(0.55 * k, 1.1 * k, 8, 18), toon(0xe8dcc0));
    cap.rotation.z = Math.PI / 2;
    b.add(cap);
    for (const s of [-0.55, 0.55]) {
      const band = mesh(new THREE.TorusGeometry(0.56 * k, 0.06, 6, 22), toon(0xe2843c), s * k, 0, 0);
      band.rotation.y = Math.PI / 2;
      b.add(band);
    }
    b.add(mesh(new THREE.ConeGeometry(0.3, 0.4, 12), toon(PAL.metalDark), -1.2 * k, 0, 0).rotateZ(Math.PI / 2));
    // The window: a big glass bubble on top with the passenger looking out.
    this.win = new THREE.MeshBasicMaterial({ color: 0xcff4ff, transparent: true, opacity: 0.25, depthWrite: false });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.62 * k, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), this.win);
    dome.position.y = 0.42 * k;
    onLayer1(dome);
    b.add(dome);
    b.add(mesh(new THREE.TorusGeometry(0.62 * k, 0.06, 6, 28), toon(0xe2843c), 0, 0.42 * k, 0).rotateX(Math.PI / 2));
    this.who = alien(p.id % 6, p.id);
    this.who.scale.setScalar(0.75);
    this.who.position.y = 0.3 * k;
    b.add(this.who);
    // The beacon: a red bulb that blinks, and a ring that spreads out on the plane.
    this.beacon = mesh(new THREE.SphereGeometry(0.14, 10, 8), lit(0xff4a3a), 1.05 * k, 0.6 * k, 0);
    b.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 6), toon(PAL.metalDark), 1.05 * k, 0.4 * k, 0));
    this.beacon.castShadow = false;
    b.add(this.beacon);
    this.beaconGlow = glow(0xff5a4a, 2.2, 0.8);
    this.beaconGlow.position.copy(this.beacon.position);
    b.add(this.beaconGlow);
    this.pulse = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.95, 1.0, 48), additive(0xff8a6a, 0.6)));
    this.pulse.rotation.x = -Math.PI / 2;
    this.root.add(this.pulse);
  }
  tick(p: Place, _s: GameState, t: number, dt: number) {
    this.place(p);
    const aboard = p.passenger >= 0 || p.progress >= 0.5;
    this.body.rotation.y = Math.sin(t * 0.3 + p.id) * 0.5;
    this.body.rotation.z = Math.sin(t * 0.7 + p.id) * 0.08;
    this.body.position.y = 0.3 + Math.sin(t * 1.1 + p.id) * 0.12;
    this.who.visible = !aboard;
    this.who.rotation.y = Math.sin(t * 2) * 0.6;
    // Waiting: it calls for help (blink + rings). Someone's aboard: dark and quiet.
    const blink = !aboard && Math.sin(t * 6) > 0;
    (this.beacon.material as THREE.MeshBasicMaterial).color.setHex(blink ? 0xff4a3a : aboard ? 0x3a2a2a : 0x6a2a26);
    (this.beaconGlow.material as THREE.SpriteMaterial).opacity = blink ? 0.9 : 0;
    this.win.opacity = aboard ? 0.12 : 0.25;
    const pk = (t * 0.6) % 1;
    this.pulse.visible = !aboard;
    this.pulse.scale.setScalar(1.2 + pk * 3);
    (this.pulse.material as THREE.MeshBasicMaterial).opacity = (1 - pk) * (1 - pk) * 0.8;
    if (p.state === "done") { this.doneT = this.doneT < 0 ? 0 : this.doneT + dt; this.body.scale.setScalar(Math.max(0.01, 1 - this.doneT / 2)); if (this.doneT > 2) this.gone = true; }
  }
}

/** A trader: a round platform with a little shop, a striped awning, warm windows and a lit sign. */
class TraderView extends PlaceView {
  private sign: THREE.Sprite;
  private signGlow: THREE.Sprite;
  private windows: THREE.MeshBasicMaterial;
  private lights: THREE.Mesh[] = [];
  constructor(p: Place) {
    super(p);
    const b = this.body;
    b.add(mesh(new THREE.CylinderGeometry(2.1, 2.3, 0.35, 32), toon(PAL.metal), 0, -0.1, 0));
    b.add(mesh(new THREE.CylinderGeometry(2.0, 2.0, 0.04, 32), toon(shade(PAL.metal, 0.8)), 0, 0.09, 0));
    // The shop: a squat round house with a dome roof.
    b.add(mesh(new THREE.CylinderGeometry(1.0, 1.05, 0.9, 24), toon(0xc98a4e), 0, 0.55, -0.3));
    b.add(mesh(new THREE.SphereGeometry(1.02, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), toon(0x5a8a7a), 0, 1.0, -0.3));
    this.windows = new THREE.MeshBasicMaterial({ color: 0xffd27a });
    for (const a of [-0.7, 0, 0.7]) {
      const w = mesh(new THREE.BoxGeometry(0.3, 0.3, 0.05), this.windows, Math.sin(a) * 1.02, 0.6, -0.3 + Math.cos(a) * 1.02);
      w.rotation.y = a;
      w.castShadow = false;
      b.add(w);
    }
    // A striped awning over the front.
    for (let i = 0; i < 8; i++) {
      const a = -0.9 + (i / 7) * 1.8;
      const seg = mesh(new THREE.BoxGeometry(0.26, 0.05, 0.5), toon(i % 2 ? 0xd24b3a : 0xf6ecd2), Math.sin(a) * 1.2, 1.0, -0.3 + Math.cos(a) * 1.2);
      seg.rotation.y = a;
      seg.rotation.x = 0.4;
      b.add(seg);
    }
    // Little lanterns round the rim.
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const l = mesh(new THREE.SphereGeometry(0.08, 8, 6), lit(0xffd27a), Math.cos(a) * 2.05, 0.18, Math.sin(a) * 2.05);
      l.castShadow = false;
      this.lights.push(l);
      b.add(l);
    }
    // The sign: a pole with a big glowing nut (it buys and sells for scrap). No words.
    b.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 8), toon(PAL.metalDark), 1.3, 0.9, -0.9));
    this.sign = picture(svgTexture(`<svg viewBox="-50 -50 100 100">${MISC.bignut}</svg>`, 128), 1.2, 1);
    this.sign.position.set(1.3, 2.0, -0.9);
    b.add(this.sign);
    this.signGlow = glow(0xffd27a, 3, 0.7);
    this.signGlow.position.copy(this.sign.position);
    b.add(this.signGlow);
  }
  tick(p: Place, _s: GameState, t: number, dt: number) {
    this.place(p);
    this.body.rotation.y = t * 0.05;
    const open = p.state !== "done";
    const docked = p.pacing && open;
    this.sign.visible = open;
    (this.signGlow.material as THREE.SpriteMaterial).opacity = open ? (docked ? 0.9 : 0.55 + Math.sin(t * 2) * 0.15) : 0;
    this.sign.scale.setScalar(1.2 + (docked ? Math.sin(t * 5) * 0.1 : 0));
    this.windows.color.setHex(open ? 0xffd27a : 0x5a4a3a);
    this.lights.forEach((l, i) => (l.material as THREE.MeshBasicMaterial).color.setHex(open && (docked ? Math.sin(t * 8 + i) > 0 : true) ? 0xffd27a : 0x4a3a2a));
    void dt;
  }
}

let tailTex: THREE.Texture | null = null;
/** A soft streak: bright at one end (v = 0, the head), fading along and across. */
function tailTexture() {
  if (tailTex) return tailTex;
  const c = document.createElement("canvas");
  c.width = 64; c.height = 256;
  const g = c.getContext("2d")!;
  const img = g.createImageData(64, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 64; x++) {
    const along = y / 255; // 1 at the bottom row (v = 0: the head end)
    const across = 1 - Math.abs(x / 31.5 - 1);
    const w = Math.pow(along, 1.6);
    const a = Math.pow(Math.max(0, across), 1.5 + (1 - along) * 2) * w;
    const i = (y * 64 + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
    img.data[i + 3] = Math.round(a * 255);
  }
  g.putImageData(img, 0, 0);
  tailTex = new THREE.CanvasTexture(c);
  return tailTex;
}

/** A comet: a bright icy head, a glowing coma, and a long tail of sparkles behind it. */
class CometView extends PlaceView {
  private head: THREE.Mesh;
  private coma: THREE.Sprite;
  private tail: THREE.Group;
  constructor(p: Place) {
    super(p);
    this.head = mesh(new THREE.IcosahedronGeometry(0.75, 1), lit(0xeafcff));
    this.head.castShadow = false;
    this.body.add(this.head);
    this.coma = glow(0xbff4ff, 5, 0.9);
    this.body.add(this.coma);
    // The tail: two soft ribbons streaming back along its path (bright at the head, fading out).
    this.tail = new THREE.Group();
    for (const [w, len, col, op] of [[3.2, 11, 0x8fdcff, 0.55], [1.3, 8, 0xffffff, 0.6]] as const) {
      const geo = new THREE.PlaneGeometry(w, len);
      geo.rotateX(-Math.PI / 2);
      geo.translate(0, 0, -len / 2 + 0.3);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tailTexture(), color: col, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      m.layers.set(1);
      this.tail.add(m);
    }
    this.body.add(this.tail);
    this.body.position.y = 0.6;
  }
  tick(p: Place, _s: GameState, t: number, dt: number, fx: Fx) {
    this.place(p);
    const left = p.state === "done" ? 0.25 : 0.45 + 0.55 * (p.maxHp ? p.hp / p.maxHp : 1);
    const sp = Math.hypot(p.vel.x, p.vel.y) || 1;
    const dir = new THREE.Vector3(p.vel.x / sp, 0, p.vel.y / sp);
    this.body.rotation.y = Math.atan2(dir.x, dir.z);
    this.head.rotation.set(t * 0.4, t * 0.6, 0);
    this.coma.scale.setScalar((4 + Math.sin(t * 3) * 0.3) * (0.6 + left * 0.5));
    this.tail.scale.set(0.6 + left * 0.4, 1, 0.4 + left * 0.8);
    // Sparkles streaming off the tail.
    if (Math.random() < dt * 30 * left) {
      const w = this.root.position;
      const back = 0.6 + Math.random() * 6 * left;
      fx.burst({ x: w.x - dir.x * back + (Math.random() - 0.5), y: 0.6 + (Math.random() - 0.5) * 0.6, z: w.z - dir.z * back + (Math.random() - 0.5), n: 1, color: Math.random() < 0.5 ? 0xffffff : 0x9fe8ff, speed: 0.3, size: 0.35, life: 1.2, grow: -0.6, drag: 1 });
    }
  }
}

/** The space whale: one big soft body (a round head, tapering to a tail with wide flukes), long
 *  pectoral fins, a pale belly, a kind eye and a smile, and glowing spots down its back. No legs. */
class WhaleView extends PlaceView {
  private tail: THREE.Group[] = [];
  private fins: THREE.Mesh[] = [];
  private spots: THREE.MeshBasicMaterial;
  private aura: THREE.Sprite;
  private rings: { m: THREE.Mesh; t: number }[] = [];
  private ringT = 0;
  private yaw = 0;
  constructor(p: Place) {
    super(p);
    const skin = toon(0x4a78c8), belly = toon(0xbfe0ff), dark = toon(0x3a5fa8);
    this.spots = new THREE.MeshBasicMaterial({ color: 0x5ff0d8 });
    const k = (p.r / 50) / 3.4; // about 2.6 r nose to flukes: far bigger than the ship
    const whale = new THREE.Group();
    whale.scale.setScalar(k);
    this.body.add(whale);
    // The body: a big egg, head forward (+Z).
    const torso = mesh(new THREE.SphereGeometry(1, 32, 22), skin);
    torso.scale.set(1.7, 1.25, 2.7);
    whale.add(torso);
    const tummy = mesh(new THREE.SphereGeometry(1, 28, 18), belly, 0, -0.45, 0.3);
    tummy.scale.set(1.4, 0.85, 2.4);
    whale.add(tummy);
    // Spots along the back.
    for (let i = 0; i < 7; i++) {
      const z = 1.6 - i * 0.55, side = i % 2 ? 1 : -1;
      const sp = mesh(new THREE.SphereGeometry(0.13, 10, 8), this.spots, side * 0.55, 1.12 - Math.abs(z) * 0.08, z);
      sp.castShadow = false;
      whale.add(sp);
    }
    // The face: eyes, cheeks, a long gentle smile.
    for (const sx of [-1, 1]) {
      whale.add(mesh(new THREE.SphereGeometry(0.2, 14, 10), toon(0x16120e), sx * 1.38, 0.3, 1.55));
      const gl = mesh(new THREE.SphereGeometry(0.06, 8, 6), lit(0xffffff), sx * 1.48, 0.38, 1.64);
      gl.castShadow = false;
      whale.add(gl);
      whale.add(mesh(new THREE.SphereGeometry(0.16, 10, 8), toon(0x9ab8f0), sx * 1.3, -0.05, 1.95));
    }
    // Pectoral fins: long and wing-like.
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * 1.35, -0.45, 0.6);
      const f = mesh(new THREE.SphereGeometry(1, 16, 10), dark, sx * 0.9, 0, -0.35);
      f.scale.set(1.15, 0.12, 0.45);
      f.rotation.y = sx * 0.5;
      pivot.add(f);
      whale.add(pivot);
      this.fins.push(pivot as unknown as THREE.Mesh);
    }
    // The tail: two overlapping tapered pieces and the flukes, swaying.
    let parent: THREE.Object3D = whale;
    const pieces = [{ z: -2.2, r: 0.95, len: 1.5 }, { z: -1.2, r: 0.6, len: 1.2 }];
    for (const pc of pieces) {
      const g = new THREE.Group();
      g.position.z = pc.z;
      const m = mesh(new THREE.SphereGeometry(1, 20, 14), skin, 0, 0, -pc.len * 0.4);
      m.scale.set(pc.r * 1.2, pc.r, pc.len);
      g.add(m);
      parent.add(g);
      this.tail.push(g);
      parent = g;
    }
    const flukes = new THREE.Group();
    flukes.position.z = -1.4;
    for (const sx of [-1, 1]) {
      const fl = mesh(new THREE.SphereGeometry(1, 16, 10), dark, sx * 0.85, 0, -0.2);
      fl.scale.set(1.0, 0.1, 0.5);
      fl.rotation.y = -sx * 0.55;
      flukes.add(fl);
    }
    parent.add(flukes);
    this.tail.push(flukes);
    this.aura = glow(0x5ff0d8, 16 * k, 0.2);
    this.body.add(this.aura);
    this.body.position.y = -1.2 * k;
  }
  tick(p: Place, _s: GameState, t: number, dt: number, fx: Fx) {
    this.place(p);
    const sp = Math.hypot(p.vel.x, p.vel.y);
    if (sp > 1) this.yaw = Math.atan2(p.vel.x, p.vel.y);
    this.body.rotation.y = this.yaw + Math.sin(t * 0.6) * 0.05;
    this.body.rotation.z = Math.sin(t * 0.5 + 1) * 0.05;
    this.tail.forEach((g, i) => { g.rotation.y = Math.sin(t * 1.2 - i * 0.8) * (0.15 + i * 0.08); g.rotation.x = Math.sin(t * 1.2 - i * 0.6) * 0.06; });
    this.fins.forEach((f, i) => { f.rotation.z = Math.sin(t * 1.4 + i * Math.PI) * 0.25; });
    const song = p.progress;
    this.spots.color.setRGB(0.25 + song * 0.75, 0.8 + song * 0.2, 0.75 + song * 0.25);
    const am = this.aura.material as THREE.SpriteMaterial;
    am.opacity = damp(am.opacity, 0.15 + (p.pacing ? 0.25 : 0) + (p.state === "done" ? 0.25 : 0), 2, dt);
    // Singing: soft rings spread out from it while you keep pace.
    this.ringT -= dt;
    if ((p.pacing || (p.state === "done" && this.doneT < 1.5)) && this.ringT <= 0) {
      this.ringT = 0.8;
      const m = onLayer1(new THREE.Mesh(new THREE.RingGeometry(1, 1.08, 64), additive(0x7ff6e0, 0.7)));
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.2;
      this.root.add(m);
      this.rings.push({ m, t: 0 });
      const w = this.root.position;
      fx.burst({ x: w.x, y: 0.8, z: w.z, n: 3, color: 0x9ffff0, speed: 1.5, dir: [0, 1, 0], spread: 0.8, size: 0.4, life: 1.4, grow: -0.4, drag: 0.6 });
    }
    if (p.state === "done") this.doneT = this.doneT < 0 ? 0 : this.doneT + dt;
    this.rings = this.rings.filter((r) => {
      r.t += dt / 2.6;
      r.m.scale.setScalar(3 + r.t * 9);
      (r.m.material as THREE.MeshBasicMaterial).opacity = (1 - r.t) * 0.6;
      if (r.t >= 1) { this.root.remove(r.m); return false; }
      return true;
    });
  }
}

/** A drifting derelict: a broken old hull with a few lights still on, to search for parts. */
class DerelictView extends PlaceView {
  private lamps: THREE.Sprite[] = [];
  constructor(p: Place) {
    super(p);
    const b = this.body, k = Math.max(1, p.r / 120);
    const hull = toon(0x8a8478), dark = toon(0x4a4652), rust = toon(0xb8643a);
    b.add(mesh(new THREE.BoxGeometry(3.2 * k, 0.8 * k, 1.8 * k), hull, 0, 0, 0));
    b.add(mesh(new THREE.ConeGeometry(0.9 * k, 1.6 * k, 4), hull, 0, 0, -1.6 * k).rotateX(-Math.PI / 2));
    const broken = mesh(new THREE.BoxGeometry(1.4 * k, 0.7 * k, 1.6 * k), dark, 2.1 * k, -0.2 * k, 0.4 * k);
    broken.rotation.set(0.3, 0.5, 0.4);
    b.add(broken);
    for (let i = 0; i < 4; i++) b.add(mesh(new THREE.BoxGeometry(0.2 * k, 0.86 * k, 0.15 * k), rust, (-1.2 + i * 0.7) * k, 0, 0.92 * k));
    for (let i = 0; i < 3; i++) { const l = glow(i ? 0xffb060 : 0x86f4ff, 1.4 * k, 0.6); l.position.set((-1 + i) * k, 0.5 * k, 0.9 * k); b.add(l); this.lamps.push(l); }
    this.body.rotation.y = rnd(p.id, 3) * Math.PI * 2;
  }
  tick(p: Place, _s: GameState, t: number, dt: number) {
    this.place(p);
    this.body.rotation.y += dt * 0.03;
    this.lamps.forEach((l, i) => { (l.material as THREE.SpriteMaterial).opacity = Math.sin(t * 2 + i * 2) > -0.3 ? 0.65 : 0.1; });
    if (p.state === "done") { this.doneT = this.doneT < 0 ? 0 : this.doneT + dt; this.body.position.y = -this.doneT * 0.4; if (this.doneT > 3) this.gone = true; }
  }
}

/** The pirates' hideout: a small rock with a shack and their flag. */
class PiratesView extends PlaceView {
  private flag: THREE.Mesh;
  private flagPivot = new THREE.Group();
  constructor(p: Place) {
    super(p);
    const b = this.body;
    const rock = mesh(new THREE.DodecahedronGeometry(1.3, 0), toon(0x5a4e5a));
    rock.scale.set(1.3, 0.55, 1.1);
    b.add(rock);
    b.add(mesh(new THREE.BoxGeometry(0.9, 0.6, 0.7), toon(0x6a4a3a), -0.3, 0.75, 0));
    b.add(mesh(new THREE.BoxGeometry(1.0, 0.1, 0.8), toon(0x3a2a2a), -0.3, 1.1, 0));
    b.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 8), toon(0x8a5a3a), 0.6, 1.4, 0));
    const tex = svgTexture(`<svg viewBox="-50 -50 100 100"><rect x="-50" y="-34" width="100" height="68" fill="#2c2438" stroke="#16120e" stroke-width="5"/><g transform="translate(0 0) scale(.9)"><path d="M-20 -14 L20 14 M-20 14 L20 -14" stroke="#f6ecd2" stroke-width="9" stroke-linecap="round"/><circle r="15" fill="#f6ecd2" stroke="#16120e" stroke-width="4"/><circle cx="-5" cy="-2" r="4" fill="#16120e"/><circle cx="5" cy="-2" r="4" fill="#16120e"/></g></svg>`, 128);
    this.flag = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.9, 8, 1), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, transparent: true }));
    this.flag.position.x = 0.65;
    this.flagPivot.position.set(0.6, 2.1, 0);
    this.flagPivot.add(this.flag);
    b.add(this.flagPivot);
    this.body.position.y = -0.2;
    this.body.scale.setScalar(1.8);
  }
  tick(p: Place, _s: GameState, t: number, dt: number) {
    this.place(p);
    this.root.position.copy(P(p.home.x, p.home.y));
    const pos = this.flag.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); pos.setZ(i, Math.sin(t * 5 + x * 4) * 0.12 * (x + 0.65)); }
    pos.needsUpdate = true;
    this.flagPivot.rotation.y = -0.6;
    // Beaten: the flag comes down.
    const down = p.state === "done";
    this.flagPivot.position.y = damp(this.flagPivot.position.y, down ? 0.9 : 2.1, 2, dt);
    this.flag.visible = !(down && this.flagPivot.position.y < 1.0);
  }
}

/** A nebula: soft colored fog in drifting puffs (purple and teal), and a shimmer. */
class NebulaView extends PlaceView {
  private puffs: { s: THREE.Sprite; a: number; r: number; sp: number }[] = [];
  private fogTex: THREE.Texture;
  constructor(p: Place) {
    super(p);
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, "rgba(255,255,255,0.9)"); grd.addColorStop(0.5, "rgba(255,255,255,0.4)"); grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    this.fogTex = new THREE.CanvasTexture(c);
    const R = p.r / 50;
    for (let i = 0; i < 18; i++) {
      const a = rnd(p.id, i) * Math.PI * 2, r = Math.sqrt(rnd(p.id, i + 40)) * R * 0.8;
      const col = [0x8a5ad0, 0x5a3aa0, 0x3fbfb0, 0xb07cff][i % 4];
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.fogTex, color: col, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }));
      const size = R * (0.6 + rnd(p.id, i + 80) * 0.6);
      s.scale.set(size, size, 1);
      s.layers.set(1);
      s.position.set(Math.cos(a) * r, -2 + rnd(p.id, i + 9) * 2.5, Math.sin(a) * r);
      this.body.add(s);
      this.puffs.push({ s, a, r, sp: (rnd(p.id, i + 60) - 0.5) * 0.04 });
    }
  }
  tick(p: Place, s: GameState, t: number) {
    this.place(p);
    const inside = s.ship.inNebula && Math.hypot(s.ship.pos.x - p.x, s.ship.pos.y - p.y) < p.r;
    for (const pf of this.puffs) {
      const a = pf.a + t * pf.sp;
      pf.s.position.x = Math.cos(a) * pf.r; pf.s.position.z = Math.sin(a) * pf.r;
      (pf.s.material as THREE.SpriteMaterial).opacity = (inside ? 0.1 : 0.16) * (0.8 + noise1(t * 0.3 + pf.a, 3) * 0.4) * (p.state === "done" ? 1.3 : 1);
    }
  }
}

/** A scrap cloud: a warm haze over the debris (the pieces themselves are flotsam). */
class CloudView extends PlaceView {
  private haze: THREE.Sprite[] = [];
  constructor(p: Place) {
    super(p);
    const R = p.r / 50;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + rnd(p.id, i), r = R * 0.5 * rnd(p.id, i + 5);
      const g = glow(i % 2 ? 0xc8a070 : 0xe8c890, R * 1.2, 0.08);
      g.position.set(Math.cos(a) * r, -0.5, Math.sin(a) * r);
      this.body.add(g);
      this.haze.push(g);
    }
  }
  tick(p: Place, _s: GameState, t: number) {
    this.place(p);
    const left = p.state === "done" ? 0 : 1 - p.progress * 0.8;
    this.haze.forEach((h, i) => { (h.material as THREE.SpriteMaterial).opacity = (0.06 + Math.sin(t * 0.8 + i) * 0.02) * left; });
    if (p.state === "done") { this.doneT = this.doneT < 0 ? 0 : this.doneT + 1 / 60; if (this.doneT > 3) this.gone = true; }
  }
}

/** A planet: a big turning ball sunk below the ship's plane; a ring when it's someone's stop. */
class PlanetView extends PlaceView {
  private ball: THREE.Mesh;
  private dest: THREE.Mesh;
  private destMat = additive(0x63d97a, 0);
  private R: number;
  constructor(p: Place) {
    super(p);
    const R = this.R = p.r / 50;
    const look = PLANET_LOOKS[p.look % PLANET_LOOKS.length];
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 32), new THREE.MeshToonMaterial({ map: planetTexture(p.look), gradientMap: toonGradient() }));
    this.ball.rotation.z = 0.3;
    this.body.add(this.ball);
    const atmo = glow(new THREE.Color(look.base).getHex(), R * 2.9, 0.35);
    this.body.add(atmo);
    if (look.ring) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(R * 1.35, R * 1.9, 64), new THREE.MeshToonMaterial({ color: new THREE.Color(look.ring), gradientMap: toonGradient(), side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2 + 0.35;
      ring.rotation.y = 0.2;
      this.body.add(ring);
    }
    const sinkBy = R + 0.8;
    this.body.position.copy(sunk(0, 0, sinkBy)).sub(P(0, 0));
    // The drop-off ring: on the ship's plane, round where the hatch must reach.
    this.dest = onLayer1(new THREE.Mesh(new THREE.RingGeometry(1, 1.08, 72), this.destMat));
    this.dest.rotation.x = -Math.PI / 2;
    this.dest.position.y = 0.1;
    const rr = (p.r + T.dropReach * 0.8) / 50;
    this.dest.scale.setScalar(rr);
    this.root.add(this.dest);
  }
  tick(p: Place, s: GameState, t: number, dt: number) {
    this.place(p);
    this.ball.rotation.y = t * 0.03 + p.id;
    const wanted = s.passengers.some((x) => x.mode !== "gone" && x.want === "dropoff" && x.dest === p.id);
    this.destMat.opacity = damp(this.destMat.opacity, wanted ? 0.55 + Math.sin(t * 4) * 0.25 : 0, 4, dt);
    this.dest.visible = this.destMat.opacity > 0.01;
    void this.R;
  }
}

function makeView(p: Place): PlaceView {
  switch (p.kind) {
    case "rock": return new RockView(p);
    case "pod": return new PodView(p);
    case "trader": return new TraderView(p);
    case "comet": return new CometView(p);
    case "whale": return new WhaleView(p);
    case "pirates": return new PiratesView(p);
    case "nebula": return new NebulaView(p);
    case "cloud": return new CloudView(p);
    case "planet": return new PlanetView(p);
    default: return new DerelictView(p);
  }
}

// ------------------------------------------------------------------ all of it

export class PlacesView {
  group = new THREE.Group();
  private views = new Map<number, PlaceView>();
  private sys: StarSystem | null = null;

  constructor(private fx: Fx) {}

  /** A place was hit by a shot (rocks shake). */
  hit(id: number) { const v = this.views.get(id); if (v) v.hit = 1; }

  /** World-group position of a place's view (for effects), or null. */
  at(id: number) { return this.views.get(id)?.root.position.clone() ?? null; }

  update(s: GameState, t: number, dt: number) {
    const sys = s.system;
    if (sys !== this.sys) {
      // A new system (or none): start over.
      for (const v of this.views.values()) this.group.remove(v.root);
      this.views.clear();
      this.sys = sys;
    }
    this.group.visible = !!sys;
    if (!sys) return;
    // "Match speed here" guides on the goal-able moving and docking places.
    const hatch = this.hatchWorld(s);
    for (const p of sys.places) {
      let v = this.views.get(p.id);
      if (!v) { v = makeView(p); this.views.set(p.id, v); this.group.add(v.root); }
      v.p = p;
      if (v.gone) { v.root.visible = false; continue; }
      if (p.state === "eaten") {
        // Swallowed: it darkens, shrinks and sinks into the dark.
        if (v.eatenT < 0) {
          v.eatenT = 0;
          const w = v.root.position;
          this.fx.burst({ x: w.x, y: 0.5, z: w.z, n: 24, color: 0xb07cff, speed: 3, size: 0.5, life: 1.2, drag: 1.2 });
        }
        v.eatenT += dt;
        const k = smooth(clamp(v.eatenT / 1.6));
        v.root.scale.setScalar(Math.max(0.01, 1 - k));
        v.root.position.y = -k * 3;
        v.root.rotation.y += dt * k * 2;
        if (k >= 1) { v.gone = true; v.root.visible = false; }
        continue;
      }
      v.tick(p, s, t, dt, this.fx);
      this.guide(v, p, s, hatch, t, dt);
    }
  }

  /** The ship's hatch (world px): where docking is measured from (the ship's middle without one). */
  private hatchWorld(s: GameState) {
    const h = s.things.find((x) => x.kind === "hatch");
    const at = h ?? { x: SHIP_CENTER.x, y: SHIP_CENTER.y };
    return { x: at.x - SHIP_CENTER.x + s.ship.pos.x, y: at.y - SHIP_CENTER.y + s.ship.pos.y, has: !!h };
  }

  /**
   * A soft docking ring on the water-line of pods and traders (it fills as the hatch comes in
   * slow and close: "match speed here"), a pacing band round the whale (glows while you keep
   * pace), and a chase ring round the comet.
   */
  private guide(v: PlaceView, p: Place, s: GameState, hatch: { x: number; y: number; has: boolean }, t: number, dt: number) {
    const kind = p.kind;
    const want = s.phase === "system" && p.state !== "done" && p.state !== "eaten" && (kind === "pod" || kind === "trader" || kind === "whale" || kind === "comet");
    if (!want) { if (v.ring) v.ring.root.visible = false; return; }
    if (!v.ring) { v.ring = new GuideRing(kind === "whale"); v.root.add(v.ring.root); }
    const g = v.ring;
    g.root.visible = true;
    const d = Math.hypot(hatch.x - p.x, hatch.y - p.y);
    const slow = Math.hypot(s.ship.vel.x, s.ship.vel.y) < 160;
    let r0 = 0, r1 = 0, k = 0, ok = false;
    if (kind === "pod") { r1 = T.boardReach; r0 = r1 - 26; k = clamp(1 - (d - T.boardReach) / 700); ok = d < T.boardReach && slow; }
    else if (kind === "trader") { r1 = p.r + T.dockReach; r0 = r1 - 30; k = clamp(1 - (d - r1) / 800); ok = d < r1 && slow; }
    else if (kind === "comet") { r1 = p.r + T.catchReach + 60; r0 = r1 - 22; k = clamp(1 - (d - r1) / 900); ok = d < r1; }
    else { r0 = T.whalePace[0]; r1 = T.whalePace[1]; const dd = Math.hypot(s.ship.pos.x - p.x, s.ship.pos.y - p.y); k = dd < r0 ? 0.6 : clamp(1 - (dd - r1) / 900); ok = !!p.pacing; }
    const isGoal = s.system?.goal === p.id;
    g.root.visible = isGoal || ok || (kind !== "whale" && k > 0.5);
    g.update(r0, r1, k * (isGoal ? 1 : 0.6), ok, t, dt);
  }
}

/** A flat guide ring on the place (inner/outer radius px): faint far off, brighter as you come in,
 *  full and green-gold when you're there and matched. */
class GuideRing {
  root = new THREE.Group();
  private band: THREE.Mesh;
  private edge: THREE.Mesh;
  private ticks: THREE.Mesh[] = [];
  private on = 0;
  private inner = 0.9;
  constructor(private wide: boolean) {
    this.band = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 96), additive(0x86f4ff, 0.1)));
    this.edge = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 128), additive(0xffffff, 0.5)));
    for (const m of [this.band, this.edge]) { m.rotation.x = -Math.PI / 2; this.root.add(m); }
    // Little arrow ticks round it, pointing in (dock here).
    const n = wide ? 10 : 12;
    for (let i = 0; i < n; i++) {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0); sh.lineTo(0.5, 0.9); sh.lineTo(-0.5, 0.9); sh.closePath();
      const m = onLayer1(new THREE.Mesh(new THREE.ShapeGeometry(sh), additive(0xffffff, 0.5)));
      m.rotation.x = -Math.PI / 2;
      m.userData.a = (i / n) * Math.PI * 2;
      this.ticks.push(m);
      this.root.add(m);
    }
    this.root.position.y = 0.06;
  }
  update(r0: number, r1: number, k: number, ok: boolean, t: number, dt: number) {
    this.on = damp(this.on, ok ? 1 : 0, 5, dt);
    const R1 = r1 / 50, R0 = r0 / 50;
    this.band.scale.setScalar(R1);
    // Reshape the band to the inner radius (RingGeometry is 0.9..1).
    this.band.scale.set(R1, R1, 1);
    const inner = R0 / R1;
    if (Math.abs(inner - this.inner) > 0.005) {
      this.inner = inner;
      this.band.geometry.dispose();
      this.band.geometry = new THREE.RingGeometry(inner, 1, 96);
    }
    const col = new THREE.Color(0x86f4ff).lerp(new THREE.Color(0xa8ffb0), this.on);
    const bm = this.band.material as THREE.MeshBasicMaterial;
    bm.color.copy(col);
    bm.opacity = (0.03 + k * 0.08 + this.on * 0.16) * (this.wide ? 0.5 : 1) * (1 + Math.sin(t * 4) * 0.1 * this.on);
    this.edge.scale.set(R1, R1, 1);
    const em = this.edge.material as THREE.MeshBasicMaterial;
    em.color.copy(col);
    em.opacity = 0.15 + k * 0.45 + this.on * 0.3;
    const spin = t * (this.wide ? 0.05 : 0.25);
    for (const m of this.ticks) {
      const a = m.userData.a + spin, rr = R1 + 0.9 - Math.abs(Math.sin(t * 3)) * 0.4 * (1 - this.on);
      m.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr);
      m.rotation.z = -a - Math.PI / 2;
      m.scale.setScalar(this.wide ? 1.1 : 0.9);
      (m.material as THREE.MeshBasicMaterial).color.copy(col);
      (m.material as THREE.MeshBasicMaterial).opacity = (0.1 + k * 0.6) * (1 - this.on * 0.4) * (this.wide ? 0.5 : 1);
    }
  }
}

/** The place's pictogram as an SVG body (for the HUD). */
export const placeIcon = (p: Place) => (PLACE_ICONS as Record<string, string>)[p.kind] ?? MISC.star;
