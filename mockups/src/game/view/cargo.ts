// Cargo crates aboard (rules v2, SHIP FRAME; inside the ship): what came in through a hatch to
// haul to the Core. Each kind has its own look so it reads from the couch:
// - ore: a stubby open crate heaped with a lumpy rock and gold crystals
// - salvage: a battered olive metal crate with a hazard strap and a rusty corner
// - loot: a sky-blue strongbox with pink bands and a brass clasp (a raider's)
// A new crate drops in just inside its hatch with a bounce; carried, it rides over its carrier's
// head (crew.ts takes the model); fed to the Core it's gone (index.ts plays the moment).
import * as THREE from "three";
import { mesh, onLayer1, PAL, toon } from "../../three/kit";
import type { Cargo, GameState } from "../sim/types.ts";
import { P, rnd } from "./common";
import { FLOOR_Y } from "./ship";

/** One crate (a little over half a tile, about the size of a box). */
export function crateModel(kind: Cargo["kind"], look: number) {
  const g = new THREE.Group();
  const k = (n: number) => rnd(look, n);
  if (kind === "ore") {
    // An open slat crate with a gold-veined rock heaped in it.
    const wood = toon([0xa8693a, 0x8a5a34][Math.floor(k(1) * 2)]);
    g.add(mesh(new THREE.BoxGeometry(0.6, 0.08, 0.5), wood, 0, 0.04, 0));
    for (const sd of [-1, 1]) {
      g.add(mesh(new THREE.BoxGeometry(0.6, 0.26, 0.06), wood, 0, 0.17, sd * 0.24));
      g.add(mesh(new THREE.BoxGeometry(0.06, 0.26, 0.5), wood, sd * 0.29, 0.17, 0));
    }
    const rock = mesh(new THREE.DodecahedronGeometry(0.27, 0), toon(0x8a7464), 0, 0.33, 0);
    rock.scale.set(1.05, 0.75, 0.9);
    rock.rotation.set(k(2) * 3, k(3) * 3, 0);
    g.add(rock);
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1 + k(4) * 2;
      const c = mesh(new THREE.OctahedronGeometry(0.09), toon(0xffcf5a, 0xb07a10, 0.6), Math.cos(a) * 0.14, 0.46, Math.sin(a) * 0.12);
      c.scale.y = 1.7;
      g.add(c);
    }
  } else if (kind === "salvage") {
    // A battered metal crate with a hazard strap and a rusty corner.
    const body = mesh(new THREE.BoxGeometry(0.58, 0.42, 0.5), toon([0x7a8a5a, 0x6e7a6a, 0x8a8478][Math.floor(k(1) * 3)]), 0, 0.21, 0);
    body.rotation.y = (k(2) - 0.5) * 0.2;
    g.add(body);
    g.add(mesh(new THREE.BoxGeometry(0.6, 0.1, 0.52), toon(PAL.hazard), 0, 0.3, 0));
    g.add(mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), toon(0xb8643a), 0.22, 0.34, -0.18));
    g.add(mesh(new THREE.BoxGeometry(0.3, 0.02, 0.06), toon(0x2a2520), -0.05, 0.43, 0.1));
  } else {
    // A strongbox: sky-blue with pink bands and a brass clasp.
    g.add(mesh(new THREE.BoxGeometry(0.56, 0.38, 0.46), toon(0x7cc8ff), 0, 0.19, 0));
    const lid = mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.56, 14, 1, false, 0, Math.PI), toon(0x9ad8ff), 0, 0.38, 0);
    lid.rotation.z = Math.PI / 2;
    g.add(lid);
    for (const sd of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.08, 0.62, 0.48), toon(0xff6f9a), sd * 0.16, 0.3, 0));
    g.add(mesh(new THREE.BoxGeometry(0.1, 0.1, 0.06), toon(0xeab24c), 0, 0.3, 0.25));
  }
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  return g;
}

interface CrateView { root: THREE.Group; model: THREE.Group; born: number; shadow: THREE.Mesh }

export class CargoView {
  group = new THREE.Group();
  private views = new Map<number, CrateView>();
  private shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false });

  /** The crate's model (for the crew member carrying it), or null. */
  model(id: number) { return this.views.get(id)?.model ?? null; }

  update(s: GameState, _t: number, dt: number) {
    const seen = new Set<number>();
    for (const c of s.cargo) {
      seen.add(c.id);
      let v = this.views.get(c.id);
      if (!v) {
        const root = new THREE.Group();
        const model = crateModel(c.kind, c.look);
        const shadow = onLayer1(new THREE.Mesh(new THREE.CircleGeometry(0.36, 20), this.shadowMat));
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.y = FLOOR_Y + 0.01;
        root.add(shadow, model);
        this.group.add(root);
        v = { root, model, born: 0, shadow };
        this.views.set(c.id, v);
      }
      if (c.carriedBy !== null) { v.root.visible = false; continue; }
      // Put down (or never picked up): back on the floor, in the cargo group.
      if (v.model.parent !== v.root) { v.root.add(v.model); v.model.scale.setScalar(1); v.model.rotation.set(0, 0, 0); }
      v.root.visible = true;
      v.born = Math.min(1, v.born + dt / 0.5);
      // It drops in through the hatch with a bounce.
      const b = v.born, drop = b < 0.7 ? (1 - b / 0.7) * 1.6 : Math.abs(Math.sin((b - 0.7) / 0.3 * Math.PI)) * 0.15 * (1 - b);
      v.root.position.copy(P(c.x, c.y, FLOOR_Y));
      v.model.position.set(0, drop, 0);
      v.model.rotation.y = rnd(c.look, 9) * 0.8 - 0.4;
      v.shadow.scale.setScalar(0.7 + (1 - Math.min(1, drop)) * 0.3);
    }
    for (const [id, v] of this.views) if (!seen.has(id)) {
      this.group.remove(v.root);
      v.model.parent?.remove(v.model);
      this.views.delete(id);
    }
  }
}
