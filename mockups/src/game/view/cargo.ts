// Cargo crates aboard (rules v2, SHIP FRAME; inside the ship): what came in through a hatch to
// haul to the Core. Each kind has its own look so it reads from the couch:
// - ore: a stubby open crate heaped with a lumpy rock and gold crystals
// - salvage: a battered olive metal crate with a hazard strap and a rusty corner
// - loot: a sky-blue strongbox with pink bands and a brass clasp (a raider's)
// Nobody hauls them: the Hearth draws a crate in by itself. It glides over everyone's heads, square in from
// the hatch to the ship's middle and then along it to the fire (no track to look at: the crate says it all),
// and is lowered in at the end (index.ts plays the flare on "fed"). The rules only know the two ends; the
// crate's `ride` 0..1 is spread along this path.
import * as THREE from "three";
import { mesh, onLayer1, PAL, toon } from "../../three/kit";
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

interface CrateView { root: THREE.Group; hang: THREE.Group; model: THREE.Group; born: number; shadow: THREE.Mesh; swing: number; swingV: number; lastU: number; yaw: number | null }

/** The track's path (ship px): the hatch end, a corner over the spine, the Core. A run that's
 *  already square (a nose or stern hatch on the spine, a side hatch level with the Core) is one leg. */
export function railPath(c: Pick<Cargo, "fromX" | "fromY" | "toX" | "toY">) {
  const a = { x: c.fromX, y: c.fromY }, b = { x: c.toX, y: c.fromY }, e = { x: c.toX, y: c.toY };
  const pts = [a];
  if (Math.abs(b.x - a.x) > 6 && Math.abs(e.y - b.y) > 6) pts.push(b);
  pts.push(e);
  return pts;
}
/** A point `u` (0..1) of the way along a path, and the heading (screen angle) of its leg there. */
function along(pts: { x: number; y: number }[], u: number) {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  let d = clamp(u) * total;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i], l = Math.hypot(q.x - p.x, q.y - p.y);
    if (d <= l || i === pts.length - 1) {
      const k = l > 0 ? Math.min(1, d / l) : 1;
      return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, ang: Math.atan2(q.y - p.y, q.x - p.x), total };
    }
    d -= l;
  }
  return { x: pts[0].x, y: pts[0].y, ang: 0, total };
}

export class CargoView {
  group = new THREE.Group();
  private views = new Map<number, CrateView>();
  private shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false });

  update(s: GameState, _t: number, dt: number) {
    // ---- the crates, each hanging from its trolley
    const seen = new Set<number>();
    for (const c of s.cargo) {
      seen.add(c.id);
      let v = this.views.get(c.id);
      if (!v) v = this.make(c);
      const path = railPath(c);
      const len = Math.max(1, along(path, 1).total);
      // The trolley runs the rail; the last DROP_PX of the ride is the crate lowering into the Core.
      const k0 = Math.max(0.5, 1 - DROP_PX / len);
      const u = Math.min(1, c.ride / k0), drop = smooth((c.ride - k0) / (1 - k0));
      const at = along(path, u);
      v.root.position.copy(P(at.x, at.y, RAIL_H));
      // It turns the corner smoothly (the shortest way round).
      const yaw = Math.atan2(-Math.sin(at.ang), Math.cos(at.ang));
      if (v.yaw === null) v.yaw = yaw;
      let dy = yaw - v.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      v.yaw += dy * (1 - Math.exp(-dt * 10));
      v.root.rotation.y = v.yaw;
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
    // The hanging part (it swings a little as it goes).
    const hang = new THREE.Group();
    const model = crateModel(c.kind, c.look);
    hang.add(model);
    root.add(hang);
    const shadow = onLayer1(new THREE.Mesh(new THREE.CircleGeometry(0.3, 18), this.shadowMat.clone()));
    shadow.rotation.x = -Math.PI / 2;
    root.add(shadow);
    this.group.add(root);
    const v: CrateView = { root, hang, model, born: 0, shadow, swing: 0, swingV: 0, lastU: 0, yaw: null };
    this.views.set(c.id, v);
    return v;
  }
}
