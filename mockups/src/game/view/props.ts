// Small things the crew carry (shell boxes, patch plates, snacks) and the 22 parts. All built from
// a few toon primitives so the ink pass draws them like the rest of the ship.
import * as THREE from "three";
import { glow, lit, mesh, PAL, shade, toon, toonGradient } from "../../three/kit";
import type { PartId } from "../sim/parts.ts";
import type { ItemKind } from "../sim/types.ts";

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

export function carriedItem(kind: ItemKind): THREE.Object3D {
  if (kind === "shells") return shellBox();
  if (kind === "patch") return patchPlate();
  return snack();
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
