// The wreck (design §7.4): when the hull hits 0 the ship breaks along the power line in slow
// motion. A crack of light runs up the line from the Core to the jump drive, the two halves drift
// apart and roll, the parts on the line spin off one after another (Core end first), and every crew
// member's escape pod tumbles away while the Devourer's dark closes in. Then the logbook card.
//
// The halves are copies of the ship, each clipped at the power line (x = 880) with a clipping
// plane that moves with it. The ink pass draws normals with one shared override material, and one
// material can only be cut one way, so each half wears its own normals for that pass (`inNormals`).
import * as THREE from "three";
import { inNormals } from "../../three/ink";
import { mesh, toon } from "../../three/kit";
import { SPOTS } from "./ship";

const CORE = SPOTS.core, JUMP_DRIVE = SPOTS.drive;
import { P, clamp, smooth } from "./common";
import type { Fx } from "./fx";

/** Mark an object as moving on its own (crew, beads, parts...): it isn't copied into the halves. */
export const NO_BREAK = "noBreak";

interface Half { root: THREE.Group; plane: THREE.Plane; local: THREE.Plane; side: number; mats: THREE.Material[]; swap: (on: boolean) => void }
interface Pod { root: THREE.Group; vel: THREE.Vector3; spin: THREE.Vector3; delay: number; from: THREE.Vector3 }
interface Flyer { obj: THREE.Object3D; home: THREE.Vector3; homeRot: THREE.Euler; homeScale: THREE.Vector3; at: number; dir: THREE.Vector3; spin: number }

export class BreakUp {
  active = false;
  private halves: Half[] = [];
  private hidden: THREE.Object3D[] = [];
  private pods: Pod[] = [];
  private flyers: Flyer[] = [];

  constructor(private shipRoot: THREE.Group, private inner: THREE.Group, private fx: Fx) {}

  /** Start the break-up. `movers` are the things that leave on their own (the parts on the line,
   *  Core end first), `crew` the crew members' world positions and colors. */
  start(movers: THREE.Object3D[], crew: { at: THREE.Vector3; color: number }[]) {
    if (this.active) return;
    this.active = true;
    // Two clipped copies of the ship (no lights, nothing that moves on its own).
    for (const side of [-1, 1]) {
      const copy = this.inner.clone(true);
      const drop: THREE.Object3D[] = [];
      copy.traverse((o) => { if (o.userData[NO_BREAK] || (o as THREE.Light).isLight) drop.push(o); });
      for (const o of drop) o.parent?.remove(o);
      const local = new THREE.Plane(new THREE.Vector3(side, 0, 0), 0); // keeps its own side of the line
      const plane = local.clone();
      const ink = new THREE.MeshNormalMaterial({ clippingPlanes: [plane] });
      ink.allowOverride = false;
      const mats: THREE.Material[] = [ink], skins: [THREE.Mesh, THREE.Material][] = [];
      copy.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.material) return;
        const mat = (Array.isArray(m.material) ? m.material[0] : m.material).clone();
        mat.clippingPlanes = [plane];
        mats.push(mat);
        m.material = mat;
        skins.push([m, mat]);
      });
      const root = new THREE.Group();
      root.add(copy);
      this.shipRoot.add(root);
      const swap = (on: boolean) => { for (const [m, mat] of skins) m.material = on ? ink : mat; };
      inNormals.add(swap);
      this.halves.push({ root, plane, local, side, mats, swap });
    }
    // Hide the real ship's meshes (its lights stay, so nothing recompiles).
    this.inner.traverse((o) => {
      if (o.userData[NO_BREAK] && o !== this.inner) return;
      if ((o as THREE.Mesh).isMesh || (o as THREE.Sprite).isSprite || (o as THREE.Points).isPoints || (o as THREE.Line).isLine) {
        if (o.visible && !this.isUnderMover(o)) { o.visible = false; this.hidden.push(o); }
      }
    });
    // Parts spin off in order.
    movers.forEach((obj, i) => {
      this.flyers.push({
        obj, home: obj.position.clone(), homeRot: obj.rotation.clone(), homeScale: obj.scale.clone(), at: 0.9 + i * 0.32,
        dir: new THREE.Vector3((i % 2 ? 1 : -1) * (1.2 + (i % 3) * 0.4), 2.4 + (i % 2) * 0.8, -0.6 - i * 0.2), spin: 6 + i * 2,
      });
    });
    // Escape pods, one per crew member, in their color.
    crew.forEach((c, i) => {
      const root = new THREE.Group();
      const shell = mesh(new THREE.SphereGeometry(0.42, 18, 12), toon(c.color));
      shell.scale.set(1, 0.8, 1.35);
      root.add(shell);
      const band = mesh(new THREE.TorusGeometry(0.4, 0.06, 8, 24), toon(0xd3dbe4));
      band.rotation.y = Math.PI / 2;
      root.add(band);
      const window = mesh(new THREE.SphereGeometry(0.2, 14, 10), new THREE.MeshBasicMaterial({ color: 0xfff1c0 }), 0, 0.22, 0.24);
      window.castShadow = false;
      root.add(window);
      const fin = mesh(new THREE.ConeGeometry(0.16, 0.34, 10), toon(0xd3dbe4), 0, 0, -0.62);
      fin.rotation.x = -Math.PI / 2;
      root.add(fin);
      root.position.copy(c.at);
      root.visible = false;
      root.userData[NO_BREAK] = true;
      this.shipRoot.parent!.add(root);
      const out = new THREE.Vector3(c.at.x, 0, c.at.z - 0.4).normalize();
      this.pods.push({
        root, from: c.at.clone(), delay: 0.7 + i * 0.12,
        vel: new THREE.Vector3(out.x * 3.2 + (i % 2 ? 0.8 : -0.8), 1.6 + (i % 3) * 0.4, out.z * 3.2 - 0.6),
        spin: new THREE.Vector3(2 + i, 3 - i * 0.3, 1.5 + (i % 2)),
      });
    });
  }

  private isUnderMover(o: THREE.Object3D) {
    for (let p: THREE.Object3D | null = o; p && p !== this.inner; p = p.parent) if (p.userData[NO_BREAK]) return true;
    return false;
  }

  /** Seconds since the hull hit 0. Returns which crew are in their pods (hide those beans). */
  update(t: number, dt: number) {
    if (!this.active) return 0;
    // The crack runs up the line, Core to jump drive, throwing sparks.
    if (t < 1.0) {
      const y = CORE.y - (CORE.y - JUMP_DRIVE.y) * smooth(clamp(t / 0.8));
      if (Math.random() < 0.9) this.fx.sparks(P(880, y, 0.6), 0xfff0b0, 10, 4);
      this.fx.burst({ x: 0, y: 0.5, z: P(880, y).z, n: 2, color: 0xffd27a, speed: 0, size: 0.9, life: 0.6, grow: -1 });
    }
    // The halves drift apart and roll, slowly.
    const k = smooth(clamp((t - 0.45) / 3.2));
    for (const h of this.halves) {
      h.root.position.set(h.side * (0.25 + k * 3.4), k * 2.4, k * 0.8); // (up, clear of the dark coming in underneath)
      h.root.rotation.set(k * 0.12, h.side * -k * 0.22, h.side * -k * 0.22);
      h.root.updateMatrixWorld(true);
      h.plane.copy(h.local).applyMatrix4(h.root.matrixWorld);
    }
    // Parts spin off.
    for (const f of this.flyers) {
      const u = t - f.at;
      if (u < 0) continue;
      f.obj.visible = true;
      f.obj.position.copy(f.home).addScaledVector(f.dir, u * 2.2);
      f.obj.position.y = f.home.y + f.dir.y * u * 2.2 - u * u * 1.2;
      f.obj.rotation.set(f.homeRot.x + u * f.spin, f.homeRot.y + u * f.spin * 0.7, f.homeRot.z + u * 3);
      f.obj.scale.copy(f.homeScale).multiplyScalar(Math.max(0.05, 1 - u * 0.25));
      if (u < dt * 1.5) this.fx.pop(f.obj.getWorldPosition(new THREE.Vector3()), 0xb8fbff, 1.6);
    }
    // Pods launch and tumble away into the dark.
    let launched = 0;
    for (const p of this.pods) {
      const u = t - p.delay;
      if (u < 0) continue;
      launched++;
      if (!p.root.visible) { p.root.visible = true; this.fx.smoke(p.from, 4, 0xd8d0c8); this.fx.sparks(p.from, 0xffd27a, 10, 3); }
      // (They coast to a stop round the wreck, still in the picture: everyone got out.)
      const far = (1 - Math.exp(-u * 0.55)) * 2.6;
      p.root.position.copy(p.from).addScaledVector(p.vel, far);
      p.root.position.y = p.from.y + 0.5 + p.vel.y * far * 0.6 + Math.sin(u * 1.3 + p.delay * 9) * 0.15;
      p.root.rotation.set(p.spin.x * far * 0.4, p.spin.y * far * 0.4 + u * 0.15, p.spin.z * far * 0.3);
      p.root.scale.setScalar(1.35);
      if (u < 2.5 && Math.random() < dt * 14) this.fx.burst({ x: p.root.position.x, y: p.root.position.y, z: p.root.position.z, n: 1, color: 0xffb04a, speed: 0.5, size: 0.3, life: 0.5, drag: 1 });
    }
    return launched;
  }

  /** Put the ship back together (a new run). */
  reset() {
    if (!this.active) return;
    this.active = false;
    for (const h of this.halves) { inNormals.delete(h.swap); h.root.parent?.remove(h.root); for (const m of h.mats) m.dispose(); }
    this.halves = [];
    for (const o of this.hidden) o.visible = true;
    this.hidden = [];
    for (const f of this.flyers) { f.obj.position.copy(f.home); f.obj.rotation.copy(f.homeRot); f.obj.scale.copy(f.homeScale); }
    this.flyers = [];
    for (const p of this.pods) p.root.parent?.remove(p.root);
    this.pods = [];
  }
}
