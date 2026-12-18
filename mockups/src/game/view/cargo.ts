// Cargo crates aboard (rules v2, SHIP FRAME; inside the ship): what came in through a hatch to
// haul to the Core. Each kind has its own look so it reads from the couch:
// - ore: a stubby open crate heaped with a lumpy rock and gold crystals
// - salvage: a battered olive metal crate with a hazard strap and a rusty corner
// - loot: a sky-blue strongbox with pink bands and a brass clasp (a raider's)
// Nobody hauls them: a crate caught through a hatch hooks onto the overhead CARGO RAIL just inside
// it and rides to the Core by itself. The rail (a slim plated I-beam hung from the deckhead on
// brackets, a hazard-yellow hook-on block at the hatch end, a chute collar over the Core) runs out
// from the hatch while a crate is on it and folds away after the last one. Each crate hangs on two
// cables from a little trolley, swings a touch as it gets going, and at the Core end it is lowered
// into the Core (index.ts plays the flare on "fed").
import * as THREE from "three";
import { glow, mesh, onLayer1, PAL, toon } from "../../three/kit";
import type { Cargo, GameState } from "../sim/types.ts";
import { P, clamp, rnd, smooth } from "./common";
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

/** The rail's underside (m above the deck): over everyone's heads. */
const RAIL_H = 2.3;
/** How far below the rail a riding crate's top hangs (m), and its size while riding. */
const HANG = 0.28, RIDE_SCALE = 1.35;
/** The last stretch of the ride (px) is the drop into the Core: the trolley waits, the crate lowers. */
const DROP_PX = 34;

interface CrateView { root: THREE.Group; hang: THREE.Group; model: THREE.Group; cables: THREE.Mesh[]; born: number; shadow: THREE.Mesh; swing: number; swingV: number; lastU: number }
interface RailView { root: THREE.Group; k: number; live: number }

/** A rail from (0,0,0) along +x for `len` m (the group is placed and turned by the caller). */
function railModel(len: number) {
  const g = new THREE.Group();
  const dark = toon(PAL.metalDark), light = toon(PAL.metal), haz = toon(PAL.hazard);
  // The beam: a slim web with a wider lit flange on top (reads as a track from above).
  g.add(mesh(new THREE.BoxGeometry(len, 0.08, 0.07), dark, len / 2, 0.04, 0));
  g.add(mesh(new THREE.BoxGeometry(len, 0.022, 0.15), light, len / 2, 0.09, 0));
  g.add(mesh(new THREE.BoxGeometry(len, 0.02, 0.12), dark, len / 2, 0.0, 0));
  // Hanger brackets up to the deckhead, evenly spaced.
  const n = Math.max(1, Math.round(len / 1.15));
  for (let i = 0; i <= n; i++) {
    const x = 0.25 + ((len - 0.5) * i) / n;
    g.add(mesh(new THREE.BoxGeometry(0.035, 0.34, 0.035), dark, x, 0.27, 0));
    g.add(mesh(new THREE.BoxGeometry(0.06, 0.025, 0.24), light, x, 0.44, 0));
  }
  // The hatch end: a hazard-yellow hook-on block with a dark stripe.
  g.add(mesh(new THREE.BoxGeometry(0.2, 0.18, 0.24), haz, 0.06, 0.04, 0));
  g.add(mesh(new THREE.BoxGeometry(0.21, 0.04, 0.25), dark, 0.06, 0.07, 0));
  // The Core end: a chute collar the crates are lowered through.
  const ring = mesh(new THREE.TorusGeometry(0.26, 0.045, 6, 24), light, len, -0.02, 0);
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  g.add(mesh(new THREE.BoxGeometry(0.16, 0.1, 0.16), dark, len, 0.06, 0));
  return g;
}

export class CargoView {
  group = new THREE.Group();
  private views = new Map<number, CrateView>();
  private rails = new Map<string, RailView>();
  private shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false });
  private trolleyGeo = new THREE.BoxGeometry(0.26, 0.1, 0.2);
  private wheelGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.22, 10);
  private cableGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 5);

  update(s: GameState, _t: number, dt: number) {
    // ---- the rails: one per hatch-to-Core run with a crate on it
    const want = new Map<string, Cargo>();
    for (const c of s.cargo) want.set(railKey(c), c);
    for (const [key, c] of want) {
      if (this.rails.has(key)) continue;
      const len = Math.hypot(c.toX - c.fromX, c.toY - c.fromY) / 50;
      if (len < 0.2) continue;
      const root = new THREE.Group();
      root.add(railModel(len));
      root.position.copy(P(c.fromX, c.fromY, RAIL_H));
      root.rotation.y = Math.atan2(-(c.toY - c.fromY), c.toX - c.fromX);
      root.scale.x = 0.001;
      this.group.add(root);
      this.rails.set(key, { root, k: 0, live: 1 });
    }
    for (const [key, r] of this.rails) {
      // Runs out from the hatch quickly; lingers a moment after the last crate, then folds away.
      r.live = want.has(key) ? 1.2 : r.live - dt;
      const goal = r.live > 0 ? 1 : 0;
      r.k = goal ? Math.min(1, r.k + dt / 0.35) : Math.max(0, r.k - dt / 0.45);
      r.root.scale.x = Math.max(0.001, smooth(r.k));
      r.root.visible = r.k > 0.002;
      if (!goal && r.k <= 0) { this.group.remove(r.root); r.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); this.rails.delete(key); }
    }

    // ---- the crates, each hanging from its trolley
    const seen = new Set<number>();
    for (const c of s.cargo) {
      seen.add(c.id);
      let v = this.views.get(c.id);
      if (!v) v = this.make(c);
      const len = Math.max(1, Math.hypot(c.toX - c.fromX, c.toY - c.fromY));
      // The trolley runs the rail; the last DROP_PX of the ride is the crate lowering into the Core.
      const k0 = Math.max(0.5, 1 - DROP_PX / len);
      const u = Math.min(1, c.ride / k0), drop = smooth((c.ride - k0) / (1 - k0));
      v.root.position.copy(P(c.fromX + (c.toX - c.fromX) * u, c.fromY + (c.toY - c.fromY) * u, RAIL_H));
      v.root.rotation.y = Math.atan2(-(c.toY - c.fromY), c.toX - c.fromX);
      // Hooked on at the hatch: the cables reel it up off the deck first.
      v.born = Math.min(1, v.born + dt / 0.5);
      const crateH = 0.45 * RIDE_SCALE;
      const floorHang = RAIL_H - FLOOR_Y - crateH;
      const coreHang = RAIL_H - 1.0 - crateH * 0.5;
      let hang = HANG + (floorHang - HANG) * (1 - smooth(v.born));
      hang += (coreHang - hang) * drop;
      // A pendulum: kicked back as it sets off, forward as the trolley stops over the Core.
      const vel = (u - v.lastU) / Math.max(dt, 1e-3);
      v.lastU = u;
      const acc = clamp(vel * 0.6, -0.4, 0.4);
      v.swingV += (-v.swing * 22 - v.swingV * 3.2) * dt - (acc - (v.hang.userData.acc ?? 0)) * 3;
      v.hang.userData.acc = acc;
      v.swing = clamp(v.swing + v.swingV * dt, -0.35, 0.35);
      v.hang.rotation.z = v.swing * (1 - drop);
      const sc = RIDE_SCALE * (1 - drop * 0.45);
      v.model.scale.setScalar(sc);
      v.model.position.y = -hang - crateH * (sc / RIDE_SCALE);
      v.model.rotation.y = rnd(c.look, 9) * 0.3 - 0.15;
      for (const [i, cb] of v.cables.entries()) {
        cb.scale.y = hang;
        cb.position.set((i ? 1 : -1) * 0.14 * (sc / RIDE_SCALE), -hang / 2, 0);
      }
      // Its blob shadow on the deck below (fainter the higher it hangs).
      v.shadow.position.set(0, FLOOR_Y + 0.01 - RAIL_H, 0);
      (v.shadow.material as THREE.MeshBasicMaterial).opacity = 0.12 + 0.14 * (1 - smooth(v.born)) + drop * 0.1;
    }
    for (const [id, v] of this.views) if (!seen.has(id)) {
      this.group.remove(v.root);
      (v.shadow.material as THREE.Material).dispose();
      this.views.delete(id);
    }
  }

  private make(c: Cargo): CrateView {
    const root = new THREE.Group();
    // The trolley on the rail: a dark carriage with wheels either side of the web, a yellow tag.
    const trolley = new THREE.Group();
    trolley.add(mesh(this.trolleyGeo, toon(PAL.metalDark), 0, 0.15, 0));
    for (const dx of [-0.08, 0.08]) {
      const w = mesh(this.wheelGeo, toon(PAL.metal), dx, 0.115, 0);
      w.rotation.x = Math.PI / 2;
      trolley.add(w);
    }
    trolley.add(mesh(new THREE.BoxGeometry(0.1, 0.06, 0.21), toon(PAL.hazard), 0, 0.15, 0));
    // A little lamp on top that shows it's running.
    const lamp = glow(0xffd27a, 0.45, 0.6);
    lamp.position.set(0, 0.26, 0);
    trolley.add(lamp);
    root.add(trolley);
    // The hanging part (pivots at the rail): two cables and the crate.
    const hang = new THREE.Group();
    const cables = [0, 1].map(() => {
      const m = new THREE.Mesh(this.cableGeo, toon(PAL.cable));
      hang.add(m);
      return m;
    });
    const model = crateModel(c.kind, c.look);
    hang.add(model);
    root.add(hang);
    const shadow = onLayer1(new THREE.Mesh(new THREE.CircleGeometry(0.3, 18), this.shadowMat.clone()));
    shadow.rotation.x = -Math.PI / 2;
    root.add(shadow);
    this.group.add(root);
    const v: CrateView = { root, hang, model, cables, born: 0, shadow, swing: 0, swingV: 0, lastU: 0 };
    this.views.set(c.id, v);
    return v;
  }
}

const railKey = (c: Cargo) => `${Math.round(c.fromX)},${Math.round(c.fromY)},${Math.round(c.toX)},${Math.round(c.toY)}`;
