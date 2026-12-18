// Passengers picked up from distress pods: small, round,
// friendly aliens (six species) with a thought bubble showing what they want, its rim draining as
// they lose patience, and a little storm cloud once they turn grumpy.
import * as THREE from "three";
import { mesh, shade, toon } from "../../three/kit";
import type { GameState, Passenger } from "../sim/types.ts";
import { Keyed, P, X, Z, picture, rnd } from "./common";
import { Beckon } from "./beckon";

// ------------------------------------------------------------------ passengers

const SPECIES_COLOR = [0x8fd06a, 0xf09ac0, 0xf2c94d, 0x7ac8e8, 0xe89a5a, 0xb49af0];

/** Build one of the six species: a body, a face, and one odd feature each. */
export function alien(species: number, id: number) {
  const g = new THREE.Group();
  const c = SPECIES_COLOR[species % 6], cd = shade(c, 0.7);
  const body = new THREE.Group();
  g.add(body);
  const eyeW = toon(0xfdfaf0), eyeB = toon(0x16120e);
  const eye = (x: number, y: number, z: number, r: number) => {
    body.add(mesh(new THREE.SphereGeometry(r, 12, 10), eyeW, x, y, z));
    body.add(mesh(new THREE.SphereGeometry(r * 0.5, 10, 8), eyeB, x, y, z + r * 0.62));
  };
  switch (species % 6) {
    case 0: { // Plobbit: a squat blob with one big eye
      const b = mesh(new THREE.SphereGeometry(0.42, 18, 14), toon(c), 0, 0.36, 0); b.scale.set(1.1, 0.85, 1); body.add(b);
      eye(0, 0.5, 0.3, 0.17);
      break;
    }
    case 1: { // Zirra: tall noodle with an antenna
      body.add(mesh(new THREE.CapsuleGeometry(0.24, 0.6, 6, 14), toon(c), 0, 0.55, 0));
      body.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.35, 6), toon(cd), 0, 1.1, 0));
      body.add(mesh(new THREE.SphereGeometry(0.07, 10, 8), toon(0xfff3b0), 0, 1.3, 0));
      eye(-0.09, 0.78, 0.19, 0.08); eye(0.09, 0.78, 0.19, 0.08);
      break;
    }
    case 2: { // Mmkt: a fuzzball with tufts
      body.add(mesh(new THREE.IcosahedronGeometry(0.4, 1), toon(c), 0, 0.42, 0));
      for (let i = 0; i < 5; i++) { const a = i * 1.26; const t = mesh(new THREE.ConeGeometry(0.08, 0.22, 6), toon(cd), Math.cos(a) * 0.2, 0.82, Math.sin(a) * 0.2); t.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); body.add(t); }
      eye(-0.13, 0.5, 0.32, 0.09); eye(0.13, 0.5, 0.32, 0.09);
      break;
    }
    case 3: { // Oolo: a jelly with a frilly skirt
      body.add(mesh(new THREE.SphereGeometry(0.38, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), toon(c), 0, 0.3, 0));
      for (let i = 0; i < 8; i++) { const a = i * 0.785; body.add(mesh(new THREE.SphereGeometry(0.09, 8, 6), toon(cd), Math.cos(a) * 0.33, 0.26, Math.sin(a) * 0.33)); }
      eye(-0.12, 0.48, 0.26, 0.08); eye(0.12, 0.48, 0.26, 0.08);
      break;
    }
    case 4: { // Fennik: big ears
      body.add(mesh(new THREE.SphereGeometry(0.34, 18, 14), toon(c), 0, 0.4, 0));
      for (const s of [-1, 1]) { const e = mesh(new THREE.ConeGeometry(0.16, 0.5, 8), toon(c), s * 0.25, 0.82, 0); e.rotation.z = -s * 0.5; body.add(e); }
      eye(-0.12, 0.48, 0.26, 0.08); eye(0.12, 0.48, 0.26, 0.08);
      break;
    }
    default: { // Quib: a soft cube
      body.add(mesh(new THREE.BoxGeometry(0.6, 0.6, 0.55), toon(c), 0, 0.36, 0));
      eye(-0.13, 0.45, 0.28, 0.09); eye(0.13, 0.45, 0.28, 0.09);
      body.add(mesh(new THREE.BoxGeometry(0.12, 0.08, 0.04), toon(cd), 0, 0.3, 0.29));
    }
  }
  g.userData.phase = rnd(id) * 10;
  g.userData.body = body;
  return g;
}

function thoughtCanvas() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { c, tex };
}

/** Draw a thought bubble: what they want, a rim that drains with patience, grumpy clouds. */
function drawThought(c: HTMLCanvasElement, want: Passenger["want"], patience: number, grumpy: boolean, peckish = false) {
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, 128, 128);
  g.lineJoin = "round"; g.lineCap = "round";
  // Small trailing puffs, then the bubble.
  g.fillStyle = "#f6ecd2"; g.strokeStyle = "#16120e"; g.lineWidth = 4;
  for (const [x, y, r] of [[30, 116, 6], [40, 104, 9]]) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.stroke(); }
  g.beginPath(); g.arc(70, 56, 42, 0, Math.PI * 2); g.fillStyle = grumpy ? "#d8c0c0" : "#f6ecd2"; g.fill(); g.stroke();
  // Patience rim.
  if (want && !grumpy && !peckish) {
    g.strokeStyle = patience > 0.35 ? "#63d97a" : "#ff8a3a"; g.lineWidth = 8;
    g.beginPath(); g.arc(70, 56, 36, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * patience); g.stroke();
  }
  g.strokeStyle = "#16120e"; g.lineWidth = 4;
  if (grumpy) {
    // A tiny storm cloud with a bolt.
    g.fillStyle = "#6a6470";
    for (const [x, y, r] of [[56, 52, 14], [72, 46, 17], [88, 54, 13]]) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.stroke(); }
    g.fillStyle = "#ffd24a"; g.beginPath(); g.moveTo(72, 62); g.lineTo(64, 80); g.lineTo(72, 78); g.lineTo(68, 94); g.lineTo(82, 72); g.lineTo(74, 74); g.lineTo(80, 62); g.closePath(); g.fill(); g.stroke();
  } else if (want === "snack") {
    // A sandwich.
    const layer = (y: number, h: number, col: string) => { g.fillStyle = col; g.beginPath(); g.roundRect(46, y, 48, h, 5); g.fill(); g.stroke(); };
    layer(36, 12, "#e8b86a"); layer(48, 8, "#7ec850"); layer(56, 9, "#c8503a"); layer(65, 12, "#d9a25a");
  } else if (want === "dropoff") {
    // A little door with an arrow out.
    g.fillStyle = "#9aa3ad"; g.beginPath(); g.roundRect(52, 32, 30, 46, 4); g.fill(); g.stroke();
    g.fillStyle = "#16120e"; g.beginPath(); g.arc(76, 56, 3, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "#63d97a"; g.lineWidth = 7; g.beginPath(); g.moveTo(84, 56); g.lineTo(100, 56); g.moveTo(93, 48); g.lineTo(101, 56); g.lineTo(93, 64); g.stroke();
  }
}

class PassengerMesh {
  root = new THREE.Group();
  private model: THREE.Group;
  private thought = thoughtCanvas();
  private bubble: THREE.Sprite;
  private key = "";
  private prev = new THREE.Vector3();
  /** 0..1 a bounce on the thought bubble (they just got hungry). */
  pop = 0;
  /** Hungry and waiting: a pink pulse round them (bring a snack). */
  private beckon = new Beckon(0xff7aa8, false, 0.9);
  constructor(p: Passenger) {
    this.root.add(this.beckon.root);
    this.model = alien(p.species, p.id);
    this.model.scale.setScalar(1.15);
    this.root.add(this.model);
    this.bubble = picture(this.thought.tex, 1.1, 1);
    this.bubble.position.set(0.5, 1.75, 0);
    this.root.add(this.bubble);
  }
  update(p: Passenger, t: number) {
    const at = P(p.x, p.y, p.mode === "seated" && p.bunk >= 0 ? 0.5 : 0.06);
    const moving = at.distanceTo(this.prev) > 0.001;
    if (moving) this.root.rotation.y = Math.atan2(at.x - this.prev.x, at.z - this.prev.z);
    else if (p.mode === "seated") this.root.rotation.y = damp1(this.root.rotation.y, Math.atan2(X(880) - at.x, Z(640) - at.z));
    this.prev.copy(at);
    this.root.position.copy(at);
    const ph = this.model.userData.phase as number, body = this.model.userData.body as THREE.Group;
    body.position.y = moving ? Math.abs(Math.sin(t * 10 + ph)) * 0.12 : Math.sin(t * 2 + ph) * 0.02;
    body.rotation.z = moving ? Math.sin(t * 10 + ph) * 0.1 : (!p.happy ? Math.sin(t * 20) * 0.03 : 0);
    const want = p.mode === "gone" ? null : p.want;
    const grumpy = !p.happy && p.mode !== "boarding";
    // Getting peckish: a few seconds before they want a snack again, a small sandwich thought.
    const peckish = !want && !grumpy && p.mode === "seated" && p.hungryIn > 0 && p.hungryIn < 6;
    const key = `${want ?? (peckish ? "peckish" : null)}|${grumpy}|${Math.round(p.patience * 20)}`;
    if (key !== this.key) { this.key = key; drawThought(this.thought.c, want ?? (peckish ? "snack" : null), peckish ? 1 : p.patience, grumpy, peckish); this.thought.tex.needsUpdate = true; }
    this.bubble.visible = !!want || grumpy || peckish;
    this.beckon.update(want === "snack" && p.mode === "seated", t, 1 / 60, p.id);
    this.pop = Math.max(0, this.pop - 1 / 60 * 2.5);
    const wob = peckish ? 0.65 + Math.sin(t * 5) * 0.05 : (want === "snack" ? 1.35 : 1.1) + (want && p.patience < 0.3 ? Math.sin(t * 8) * 0.08 : 0);
    this.bubble.scale.setScalar(wob * (1 + Math.sin(this.pop * Math.PI) * 0.45));
    (this.bubble.material as THREE.SpriteMaterial).opacity = peckish ? 0.75 : 1;
  }
}
const damp1 = (a: number, b: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * 0.1;

export class FerryView {
  group = new THREE.Group();
  private passengers: Keyed<PassengerMesh>;
  private byId = new Map<number, Passenger>();
  constructor() {
    this.passengers = new Keyed(this.group, (id) => new PassengerMesh(this.byId.get(id)!));
  }
  /** A passenger just got hungry again (event "hungry"): their snack bubble pops up. */
  hungry(id: number) { const v = this.passengers.map.get(id); if (v) v.pop = 1; }
  update(s: GameState, t: number) {
    this.byId = new Map(s.passengers.map((p) => [p.id, p]));
    this.passengers.sync(s.passengers.filter((p) => p.mode !== "gone").map((p) => p.id), (v, id) => v.update(this.byId.get(id)!, t));
  }
}
