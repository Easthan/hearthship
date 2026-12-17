// Things the sim added to the wreck and things crew carry: the four power-cell sockets, the part
// pedestals and the 22 parts, the patch bin, the snack shelf, the hatch door, shell boxes, patch
// plates, snacks and power cells. All built from a few toon primitives so the ink pass draws them
// like the rest of the ship.
import * as THREE from "three";
import { boxPx, glow, lit, mesh, PAL, shade, toon, toonGradient } from "../../three/kit";
import type { PartId } from "../sim/parts.ts";
import type { ItemKind, SocketId } from "../sim/types.ts";
import { P, svgTexture } from "./common";

const cyl = (rt: number, rb: number, h: number, seg = 14) => new THREE.CylinderGeometry(rt, rb, h, seg);
const sph = (r: number) => new THREE.SphereGeometry(r, 14, 10);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
  o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o;
};
const noShadow = <T extends THREE.Object3D>(o: T) => { o.traverse((c) => { c.castShadow = false; }); return o; };

// ------------------------------------------------------------------ carried things

export function shellBox() {
  const g = new THREE.Group();
  g.add(mesh(box(0.46, 0.24, 0.34), toon(0x5d6b3a), 0, 0.12, 0));
  g.add(mesh(box(0.48, 0.04, 0.36), toon(shade(0x5d6b3a, 0.7)), 0, 0.25, 0));
  for (const dx of [-0.13, 0, 0.13]) g.add(at(mesh(new THREE.ConeGeometry(0.05, 0.14, 8), lit(0xe9b43a)), dx, 0.33, 0));
  return noShadow(g);
}

export function patchPlate() {
  const g = new THREE.Group();
  g.add(mesh(box(0.5, 0.05, 0.42), toon(0x9aa3ad), 0, 0.03, 0));
  for (const [x, z] of [[-0.19, -0.15], [0.19, -0.15], [-0.19, 0.15], [0.19, 0.15]]) g.add(mesh(sph(0.035), toon(PAL.metalDark), x, 0.07, z));
  g.rotation.x = -0.9; // held up like a tray, so it reads from above
  const w = new THREE.Group(); w.add(g); g.position.y = 0.2;
  return noShadow(w);
}

export function snack() {
  const g = new THREE.Group();
  // A fat sandwich: two bread slices, lettuce and filling.
  g.add(mesh(box(0.36, 0.07, 0.28), toon(0xd9a25a), 0, 0.04, 0));
  g.add(mesh(box(0.38, 0.04, 0.3), toon(0x7ec850), 0, 0.1, 0));
  g.add(mesh(box(0.34, 0.06, 0.26), toon(0xc8503a), 0, 0.15, 0));
  g.add(mesh(box(0.36, 0.07, 0.28), toon(0xe8b86a), 0, 0.21, 0));
  return noShadow(g);
}

/** A power cell: a stubby capsule with a glowing band. `setDark` dims it when the reactor runs hot. */
export class CellMesh {
  root = new THREE.Group();
  private band: THREE.MeshBasicMaterial;
  private halo = glow(0x86f4ff, 1.1, 0.7);
  constructor() {
    const r = this.root;
    r.add(mesh(cyl(0.16, 0.16, 0.42, 16), toon(0x3d424b), 0, 0.27, 0));
    r.add(mesh(sph(0.16), toon(0x3d424b), 0, 0.48, 0));
    this.band = new THREE.MeshBasicMaterial({ color: 0x86f4ff });
    r.add(mesh(cyl(0.165, 0.165, 0.16, 16), this.band, 0, 0.3, 0));
    r.add(mesh(cyl(0.07, 0.09, 0.08, 10), toon(PAL.metal), 0, 0.64, 0));
    this.halo.position.y = 0.32;
    r.add(this.halo);
    noShadow(r);
  }
  setDark(dark: boolean, t: number) {
    this.band.color.setHex(dark ? 0x1f3a40 : 0x86f4ff);
    (this.halo.material as THREE.SpriteMaterial).opacity = dark ? 0 : 0.55 + Math.sin(t * 3) * 0.12;
  }
}

export function carriedItem(kind: ItemKind): THREE.Object3D {
  if (kind === "shells") return shellBox();
  if (kind === "patch") return patchPlate();
  if (kind === "snack") return snack();
  const c = new CellMesh();
  c.root.scale.setScalar(0.8);
  c.root.position.y = -0.2;
  return c.root;
}

// ------------------------------------------------------------------ the 22 parts

/** A part's little model, about 0.5 m tall, standing on the origin. */
export function partModel(id: PartId): THREE.Group {
  const g = new THREE.Group();
  const T = toon;
  const brass = 0xd9a441, steel = 0xb8bec6, red = 0xd24b3a, dark = PAL.metalDark;
  switch (id) {
    case "sparkPlug":
      g.add(mesh(cyl(0.1, 0.12, 0.34), T(0xf1ead8), 0, 0.3, 0));
      g.add(mesh(cyl(0.15, 0.15, 0.1, 6), T(steel), 0, 0.1, 0));
      g.add(mesh(cyl(0.03, 0.03, 0.14, 6), T(dark), 0, 0.52, 0));
      g.add(at(glow(0x9fe8ff, 0.5, 0.8), 0, 0.6, 0));
      break;
    case "luckyRivet":
      g.add(mesh(new THREE.SphereGeometry(0.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), T(brass), 0, 0.2, 0));
      g.add(mesh(cyl(0.08, 0.08, 0.2), T(shade(brass, 0.8)), 0, 0.1, 0));
      break;
    case "fireBucket":
      g.add(mesh(cyl(0.2, 0.15, 0.34, 16), T(red), 0, 0.17, 0));
      g.add(at(mesh(new THREE.TorusGeometry(0.19, 0.02, 6, 20, Math.PI), T(steel)), 0, 0.34, 0, 0, Math.PI / 2, 0));
      g.add(mesh(cyl(0.17, 0.17, 0.02, 16), T(0x6fc0ff), 0, 0.32, 0));
      break;
    case "gunOil":
      g.add(mesh(cyl(0.15, 0.17, 0.26), T(PAL.hazard), 0, 0.13, 0));
      g.add(at(mesh(cyl(0.025, 0.035, 0.28, 6), T(PAL.hazard)), 0.16, 0.32, 0, 0, 0, -0.9));
      break;
    case "cupholder":
      g.add(mesh(cyl(0.14, 0.12, 0.3, 16), T(0xe2d8c6), 0, 0.15, 0));
      g.add(at(mesh(new THREE.TorusGeometry(0.08, 0.025, 6, 14), T(0xe2d8c6)), 0.16, 0.16, 0));
      g.add(mesh(cyl(0.12, 0.12, 0.02, 16), T(0x7a4a2a), 0, 0.29, 0));
      break;
    case "swerveBell": {
      const prof = [[0, 0.42], [0.06, 0.41], [0.1, 0.36], [0.13, 0.22], [0.2, 0.06], [0.22, 0.03], [0, 0.03]].map(([r, y]) => new THREE.Vector2(r, y));
      g.add(mesh(new THREE.LatheGeometry(prof, 18), T(brass)));
      g.add(mesh(sph(0.05), T(dark), 0, 0.03, 0));
      break;
    }
    case "busyBee": {
      const body = mesh(sph(0.18), T(0xf2c230), 0, 0.24, 0); body.scale.set(1, 0.85, 1.35); g.add(body);
      for (const z of [-0.08, 0.08]) g.add(at(mesh(new THREE.TorusGeometry(0.155, 0.03, 6, 18), T(0x2a2520)), 0, 0.24, z, 0, 0, 0));
      for (const s of [-1, 1]) { const w = mesh(sph(0.12), T(0xe8f4ff), s * 0.14, 0.42, 0); w.scale.set(1, 0.2, 0.6); g.add(w); }
      g.add(at(mesh(box(0.04, 0.14, 0.04), T(steel)), 0, 0.24, -0.3, Math.PI / 2, 0, 0));
      break;
    }
    case "penPal":
      g.add(mesh(cyl(0.12, 0.14, 0.08), T(dark), 0, 0.04, 0));
      g.add(mesh(cyl(0.02, 0.02, 0.5, 6), T(steel), 0, 0.33, 0));
      g.add(mesh(sph(0.06), lit(0xff7a4a), 0, 0.6, 0));
      g.add(at(mesh(new THREE.SphereGeometry(0.16, 14, 8, 0, Math.PI * 2, 0, 1.1), T(steel)), 0, 0.3, 0, Math.PI, 0, 0));
      break;
    case "scrapMagnet":
      g.add(at(mesh(new THREE.TorusGeometry(0.16, 0.07, 8, 18, Math.PI), T(red)), 0, 0.3, 0, 0, 0, 0));
      for (const s of [-1, 1]) g.add(mesh(box(0.14, 0.12, 0.14), T(steel), s * 0.16, 0.24, 0));
      break;
    case "autopilot":
      g.add(mesh(cyl(0.12, 0.14, 0.1), T(dark), 0, 0.05, 0));
      g.add(at(mesh(box(0.08, 0.3, 0.08), T(0xe8dfc8)), 0, 0.22, 0, 0, 0, 0.3));
      g.add(mesh(sph(0.06), T(steel), -0.05, 0.36, 0));
      g.add(at(mesh(box(0.08, 0.22, 0.08), T(0xe8dfc8)), 0.05, 0.42, 0, 0, 0, -1.0));
      g.add(mesh(sph(0.05), lit(0x86f4ff), 0.15, 0.48, 0));
      break;
    case "patchDrone":
      g.add(mesh(new THREE.SphereGeometry(0.15, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), T(0xe8dfc8), 0, 0.25, 0));
      g.add(mesh(cyl(0.16, 0.16, 0.05), T(dark), 0, 0.25, 0));
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; g.add(mesh(cyl(0.08, 0.08, 0.01, 12), T(steel), Math.cos(a) * 0.22, 0.28, Math.sin(a) * 0.22)); }
      g.add(mesh(sph(0.04), lit(0x63d97a), 0, 0.22, 0.14));
      break;
    case "echoChamber":
      g.add(at(mesh(new THREE.ConeGeometry(0.2, 0.36, 16, 1, true), T(brass)), 0.04, 0.3, 0, 0, 0, -Math.PI / 2.4));
      g.add(at(mesh(cyl(0.04, 0.04, 0.3, 8), T(brass)), -0.14, 0.2, 0, 0, 0, 0.8));
      g.add(mesh(cyl(0.1, 0.12, 0.06), T(dark), -0.2, 0.03, 0));
      break;
    case "tuningFork":
      for (const s of [-1, 1]) g.add(mesh(box(0.05, 0.34, 0.06), T(steel), s * 0.07, 0.38, 0));
      g.add(mesh(box(0.19, 0.05, 0.06), T(steel), 0, 0.21, 0));
      g.add(mesh(cyl(0.03, 0.03, 0.2, 8), T(steel), 0, 0.1, 0));
      break;
    case "hatTrick":
      [[0x3a2f5a, 0.2, 0.0], [0x2f6a4a, 0.16, 0.16], [0xb8402f, 0.12, 0.31]].forEach(([c, r, y]) => {
        g.add(mesh(cyl(r * 1.5, r * 1.5, 0.02, 16), T(c), 0, y + 0.02, 0));
        g.add(mesh(cyl(r, r, 0.14, 16), T(c), 0, y + 0.09, 0));
      });
      break;
    case "hotStreak":
      g.add(mesh(cyl(0.16, 0.16, 0.36, 16), new THREE.MeshToonMaterial({ color: 0x9fd8e8, gradientMap: toonGradient(), transparent: true, opacity: 0.45 }), 0, 0.18, 0));
      g.add(mesh(cyl(0.17, 0.17, 0.05), T(dark), 0, 0.39, 0));
      g.add(mesh(new THREE.ConeGeometry(0.08, 0.22, 10), lit(0xffa040), 0, 0.15, 0));
      g.add(at(glow(0xff8a3a, 0.7, 0.8), 0, 0.17, 0));
      break;
    case "hoarder":
      g.add(mesh(cyl(0.16, 0.16, 0.34, 16), new THREE.MeshToonMaterial({ color: 0x9fd8e8, gradientMap: toonGradient(), transparent: true, opacity: 0.4 }), 0, 0.17, 0));
      for (let i = 0; i < 5; i++) g.add(at(mesh(cyl(0.05, 0.05, 0.03, 6), T(brass)), Math.sin(i * 2.3) * 0.07, 0.05 + i * 0.05, Math.cos(i * 2.3) * 0.07, i, i * 0.7, 0));
      g.add(mesh(cyl(0.17, 0.17, 0.05), T(red), 0, 0.37, 0));
      break;
    case "fireDrill":
      g.add(mesh(cyl(0.16, 0.18, 0.1), T(dark), 0, 0.05, 0));
      g.add(mesh(new THREE.SphereGeometry(0.15, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), lit(0xff4a3a), 0, 0.1, 0));
      g.add(at(glow(0xff4a3a, 0.8, 0.5), 0, 0.2, 0));
      break;
    case "closeShave":
      for (let i = 0; i < 4; i++) g.add(at(mesh(new THREE.TorusGeometry(0.07, 0.018, 6, 14), T(steel)), 0, 0.05 + i * 0.06, 0, Math.PI / 2, 0, 0));
      g.add(mesh(box(0.3, 0.04, 0.12), T(0xe8e8f0), 0, 0.3, 0));
      g.add(mesh(box(0.3, 0.06, 0.04), T(dark), 0, 0.32, -0.06));
      break;
    case "bigBattery":
      g.add(mesh(cyl(0.2, 0.2, 0.48, 18), T(0x2f3a48), 0, 0.24, 0));
      g.add(mesh(cyl(0.205, 0.205, 0.14, 18), lit(0x63d97a), 0, 0.3, 0));
      g.add(mesh(cyl(0.07, 0.07, 0.07, 10), T(steel), 0, 0.51, 0));
      break;
    case "mirrorLine":
      for (let i = 0; i < 5; i++) g.add(at(mesh(new THREE.TorusGeometry(0.13, 0.03, 8, 18), T(i % 2 ? 0xd8dee6 : 0xc88a4a)), 0, 0.06 + i * 0.08, 0, Math.PI / 2, 0, 0));
      break;
    case "fullHouse":
      g.add(mesh(cyl(0.02, 0.02, 0.2, 6), T(brass), 0, 0.42, 0));
      g.add(at(mesh(new THREE.TorusGeometry(0.17, 0.025, 6, 20), T(brass)), 0, 0.3, 0, Math.PI / 2, 0, 0));
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.add(mesh(sph(0.035), lit(0xffe2a0), Math.cos(a) * 0.17, 0.35, Math.sin(a) * 0.17)); }
      g.add(at(glow(0xffd27a, 0.8, 0.6), 0, 0.33, 0));
      g.add(mesh(cyl(0.1, 0.12, 0.06), T(dark), 0, 0.03, 0));
      g.add(mesh(cyl(0.015, 0.015, 0.26, 6), T(brass), 0, 0.16, 0));
      break;
    case "furnace":
      g.add(mesh(box(0.34, 0.36, 0.3), T(0x3a3540), 0, 0.18, 0));
      g.add(mesh(box(0.18, 0.14, 0.02), lit(0xff8a3a), 0, 0.16, 0.16));
      g.add(mesh(cyl(0.04, 0.04, 0.2, 8), T(dark), 0.1, 0.44, -0.05));
      g.add(at(glow(0xff8a3a, 0.7, 0.6), 0, 0.16, 0.2));
      break;
  }
  return g;
}

// ------------------------------------------------------------------ socket and slot furniture

const SOCKET_ICON: Record<SocketId, string> = {
  guns: `<circle r="22" fill="none" stroke="#f6ecd2" stroke-width="7"/><circle r="6" fill="#f6ecd2"/><path d="M0 -38 V-16 M0 16 V38 M-38 0 H-16 M16 0 H38" stroke="#f6ecd2" stroke-width="7" stroke-linecap="round"/>`,
  shields: `<path d="M0 -36 L30 -24 C30 6 18 26 0 38 C-18 26 -30 6 -30 -24 Z" fill="none" stroke="#f6ecd2" stroke-width="7" stroke-linejoin="round"/>`,
  engines: `<path d="M0 -36 C14 -18 22 -6 22 10 C22 26 12 36 0 36 C-12 36 -22 26 -22 10 C-22 -2 -14 -10 -8 -18 C-6 -8 -2 -4 2 -4 C4 -16 2 -26 0 -36 Z" fill="#f6ecd2"/>`,
  lamps: `<circle cy="-8" r="20" fill="none" stroke="#f6ecd2" stroke-width="7"/><path d="M-10 18 H10 M-8 28 H8" stroke="#f6ecd2" stroke-width="7" stroke-linecap="round"/>`,
};
const iconSvg = (body: string) => `<svg viewBox="-50 -50 100 100">${body}</svg>`;

export interface SocketFurniture { root: THREE.Group; lamp: THREE.MeshBasicMaterial; halo: THREE.Sprite }

/** A socket pedestal with its system's symbol on the front face; the symbol lights when powered. */
export function socketPedestal(id: SocketId, rect: readonly number[]): SocketFurniture {
  const root = new THREE.Group();
  const [x0, y0, x1, y1] = rect;
  root.add(boxPx(x0, y0, x1, y1, 0.34, toon(PAL.metalDark)));
  root.add(boxPx(x0 + 5, y0 + 5, x1 - 5, y1 - 5, 0.04, toon(shade(PAL.metalDark, 0.7)), 0.34));
  const lamp = new THREE.MeshBasicMaterial({ map: svgTexture(iconSvg(SOCKET_ICON[id]), 128), transparent: true, color: 0x6a6660 });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), lamp);
  const c = P((x0 + x1) / 2, y1 + 0.6, 0.18);
  face.position.copy(c);
  face.scale.y = 0.62;
  face.layers.set(1);
  root.add(face);
  const halo = glow(0x86f4ff, 0.9, 0);
  halo.position.copy(c).add(new THREE.Vector3(0, 0, 0.05));
  root.add(halo);
  return { root, lamp, halo };
}

export function partPedestal(cx: number, cy: number, w: number, d: number, h: number) {
  const g = new THREE.Group();
  g.add(boxPx(cx - w / 2, cy - d / 2, cx + w / 2, cy + d / 2, h, toon(PAL.metalDark)));
  g.add(boxPx(cx - w / 2 + 4, cy - d / 2 + 3, cx + w / 2 - 4, cy + d / 2 - 3, 0.02, toon(PAL.pipe), h));
  return g;
}

// ------------------------------------------------------------------ the new stations

/** Patch-plate bin against the hold's north wall: a crate of grey plates standing on edge. */
export function patchBin() {
  const g = new THREE.Group();
  g.add(boxPx(708, 500, 750, 530, 0.45, toon(0x4f6a7a)));
  g.add(boxPx(710, 502, 748, 528, 0.02, toon(0x2a2d33), 0.45));
  for (let i = 0; i < 4; i++) {
    const p = mesh(box(0.62, 0.42, 0.035), toon(i % 2 ? 0x9aa3ad : 0xaab3bd), -0.0 + (i - 1.5) * 0.02, 0.58, 0);
    p.position.copy(P(729, 506 + i * 6, 0.6));
    p.rotation.x = -0.15;
    g.add(p);
  }
  return g;
}

/** Snack shelf on the cockpit's east wall: a little rack of sandwiches and a jar. */
export function snackShelf() {
  const g = new THREE.Group();
  g.add(boxPx(966, 404, 986, 456, 0.75, toon(0x7d5530)));
  g.add(boxPx(964, 402, 988, 458, 0.04, toon(0x9a6a3c), 0.75));
  const s1 = snack(); s1.position.copy(P(976, 416, 0.79)); s1.scale.setScalar(0.7); s1.rotation.y = 1.4; g.add(s1);
  const s2 = snack(); s2.position.copy(P(976, 442, 0.79)); s2.scale.setScalar(0.7); s2.rotation.y = 1.7; g.add(s2);
  g.add(mesh(cyl(0.09, 0.09, 0.2), toon(0xe8a0b8), P(976, 430).x, 0.89, P(976, 430).z));
  return g;
}

/** The hatch door in the hold's west wall; `open` 0..1 slides it north. */
export class HatchDoor {
  root = new THREE.Group();
  private door: THREE.Group;
  private light = glow(0xffe2a0, 2.2, 0);
  ring: THREE.Mesh;
  constructor() {
    this.root.add(boxPx(668, 598, 704, 604, 1.12, toon(PAL.hazard)));
    this.root.add(boxPx(668, 700, 704, 706, 1.12, toon(PAL.hazard)));
    this.door = new THREE.Group();
    this.door.add(boxPx(670, 604, 702, 700, 1.08, toon(0x5a6470), 0));
    this.door.add(boxPx(672, 640, 700, 664, 0.02, toon(PAL.hazard), 1.08));
    this.door.add(at(mesh(new THREE.TorusGeometry(0.16, 0.035, 6, 16), toon(PAL.metal)), P(686, 652).x, 1.12, P(686, 652).z, Math.PI / 2, 0, 0));
    this.root.add(this.door);
    this.light.position.copy(P(700, 652, 0.6));
    this.root.add(this.light);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.74, 36), new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.copy(P(726, 652, 0.08));
    this.ring.layers.set(1);
    this.root.add(this.ring);
  }
  update(open: number, waiting: boolean, t: number) {
    this.door.position.z = -open * 1.9;
    (this.light.material as THREE.SpriteMaterial).opacity = open * 0.9;
    const m = this.ring.material as THREE.MeshBasicMaterial;
    m.opacity = waiting ? 0.35 + Math.sin(t * 5) * 0.2 : Math.max(0, m.opacity - 0.05);
  }
}
