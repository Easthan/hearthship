// Space around the ship: three layers of stars that slide by at different depths as the ship
// flies (parallax; they rush on a jump), hyperspace streaks in the build breaks between systems,
// a big moon below in the lobby and the first build, the port's dock station, and the route
// fork's glowing jump lanes with their system icons. (The system's star, planets and places are
// places.ts, in the world.)
import * as THREE from "three";
import { glow, mesh, PAL, toon } from "../../three/kit";
import { moon, space } from "../../three/env";
import type { GameState } from "../sim/types.ts";
import { SYSTEM_ICONS } from "../ui/icons.ts";
import { P, X, Z, damp, picture, svgTexture } from "./common";

export class SpaceView {
  stars: THREE.Points[];
  private streaks: THREE.LineSegments;
  private streakPos: Float32Array;
  private planet: THREE.Mesh;
  private station = new THREE.Group();
  private lanes = new THREE.Group();
  private laneList: { ribbon: THREE.Mesh; icon: THREE.Sprite; ring: THREE.Sprite; angle: number; node: number }[] = [];
  private forkKey = "";
  /** 0..1 how much we're in hyperspace (streaks), and the jump's rush. */
  warp = 0;
  rush = 0;
  /** The fork: the lane the nose points at now (world, its icon), or null. */
  forkBest: THREE.Vector3 | null = null;

  constructor(scene: THREE.Scene) {
    this.stars = space(scene);
    this.planet = moon();
    this.planet.position.set(40, -44, 10);
    scene.add(this.planet);
    const key = new THREE.PointLight(0xfff1d6, 9000, 0, 2);
    key.position.set(-10, 10, -30);
    scene.add(key);

    // Hyperspace streaks: long pale lines rushing past under the ship.
    const n = 260;
    this.streakPos = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) this.resetStreak(i, true);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.streakPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.streaks = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xbfefff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.streaks.layers.set(1);
    this.streaks.frustumCulled = false;
    scene.add(this.streaks);

    // The port: a ring-shaped dock station off the ship's right side, with warm windows.
    const st = this.station;
    const ring = mesh(new THREE.TorusGeometry(4.2, 0.6, 12, 40), toon(0x8a8478));
    ring.rotation.x = Math.PI / 2;
    st.add(ring);
    st.add(mesh(new THREE.CylinderGeometry(1.4, 1.6, 1.6, 20), toon(0x6a6660), 0, 0, 0));
    st.add(mesh(new THREE.SphereGeometry(1.2, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), toon(PAL.glass, 0x223344), 0, 0.8, 0));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const spoke = mesh(new THREE.BoxGeometry(3, 0.35, 0.35), toon(0x5d5a55), Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6);
      spoke.rotation.y = -a;
      st.add(spoke);
    }
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const w = glow(i % 3 ? 0xffd27a : 0x86f4ff, 0.7, 0.8);
      w.position.set(Math.cos(a) * 4.2, 0.55, Math.sin(a) * 4.2);
      st.add(w);
    }
    const arm = mesh(new THREE.BoxGeometry(4.6, 0.3, 0.6), toon(PAL.hazard), -4.9, -0.2, 0.4);
    st.add(arm);
    st.position.set(X(300), -1.6, Z(720)); // alongside, to the left
    st.scale.setScalar(0.85);
    st.visible = false;
    scene.add(st);
    this.lanes.position.set(0, 0, 0);
    scene.add(this.lanes);
  }

  private resetStreak(i: number, anywhere: boolean) {
    const x = (Math.random() - 0.5) * 70, y = -4 - Math.random() * 20, z = anywhere ? (Math.random() - 0.5) * 60 : -32 - Math.random() * 10;
    this.streakPos.set([x, y, z, x, y, z - 1], i * 6);
  }

  /** `around`: where the camera looks (scene); `moved`: how far the ship moved this frame (world px). */
  update(s: GameState, t: number, dt: number, around: THREE.Vector3, moved: { x: number; y: number }) {
    const between = s.phase === "build" && s.build?.kind === "break";
    const inHyper = between || (s.phase === "jump" && s.phaseTime > 0.6);
    this.warp = damp(this.warp, inHyper ? (between ? 0.55 : 1) : 0, 2.5, dt);
    const jumpRush = s.phase === "jump" ? Math.max(0, 1 - Math.abs(s.phaseTime - 0.7) / 0.9) : 0;
    const launch = s.phase === "launch" ? Math.max(0, 1 - Math.abs(s.phaseTime - 1.6) / 1.4) * 0.5 : 0;
    this.rush = damp(this.rush, Math.max(jumpRush, launch), 10, dt);
    // Drift down the screen (the ship "flies up") in hyperspace and while waiting; parallax in a system.
    const drift = (s.phase === "system" ? 0 : 0.35) * (1 + this.rush * 30 + this.warp * 4);
    this.stars.forEach((p, i) => {
      const pos = p.geometry.attributes.position as THREE.BufferAttribute;
      const sp = p.userData.spread as number;
      const k = [2.2, 1.6, 1.0][i] * (sp / 70);
      const par = [0.5, 0.3, 0.15][i];
      const dx = -(moved.x / 50) * par, dz = -(moved.y / 50) * par + dt * k * drift;
      for (let j = 0; j < pos.count; j++) {
        let x = pos.getX(j) + dx, z = pos.getZ(j) + dz;
        // Wrap round where the camera looks, so the sky never runs out.
        if (x > around.x + sp / 2) x -= sp; else if (x < around.x - sp / 2) x += sp;
        if (z > around.z + sp / 2) z -= sp; else if (z < around.z - sp / 2) z += sp;
        pos.setXYZ(j, x, pos.getY(j), z);
      }
      pos.needsUpdate = true;
      (p.material as THREE.PointsMaterial).opacity = 0.85 * (1 - this.warp * 0.5);
    });
    // Streaks: visible in hyperspace and in the jump's rush.
    const streak = Math.max(this.warp, this.rush);
    (this.streaks.material as THREE.LineBasicMaterial).opacity = streak * 0.7;
    this.streaks.position.set(around.x, 0, around.z);
    if (streak > 0.01) {
      const v = 30 + this.rush * 140, len = 2 + streak * 5 + this.rush * 10;
      for (let i = 0; i < this.streakPos.length / 6; i++) {
        let z = this.streakPos[i * 6 + 2] + v * dt;
        if (z > 30) { this.resetStreak(i, false); z = this.streakPos[i * 6 + 2]; }
        this.streakPos[i * 6 + 2] = z;
        this.streakPos[i * 6 + 5] = z - len;
      }
      (this.streaks.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // The big moon below: only in the lobby, the launch and the first build (systems have their own).
    const moonTime = s.phase === "lobby" || s.phase === "launch" || (s.phase === "build" && s.build?.kind === "kit");
    this.planet.visible = moonTime;
    this.planet.position.set(around.x + 46, -70, around.z - 8);
    this.planet.rotation.y = t * 0.01;

    // The port station.
    this.station.visible = s.phase === "build" && s.build?.kind === "port";
    this.station.rotation.y = t * 0.05;

    this.updateFork(s, t);
  }

  private updateFork(s: GameState, t: number) {
    const f = s.fork;
    const key = f ? f.lanes.map((l) => l.node).join(",") : "";
    if (key !== this.forkKey) {
      this.forkKey = key;
      for (const l of this.laneList) { this.lanes.remove(l.ribbon, l.icon, l.ring); }
      this.laneList = [];
      if (f) for (const lane of f.lanes) {
        const kind = s.map.nodes[lane.node].system;
        const len = 4.0;
        const geo = new THREE.PlaneGeometry(1.4, len, 1, 8);
        geo.translate(0, len / 2, 0);
        geo.rotateX(-Math.PI / 2);
        const ribbon = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x86f4ff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        ribbon.layers.set(1);
        const icon = picture(svgTexture(`<svg viewBox="-60 -60 120 120"><circle r="56" fill="#15121a" stroke="#f6ecd2" stroke-width="5"/><g transform="scale(.95)">${SYSTEM_ICONS[kind]}</g></svg>`, 256), 3.0);
        const ring = glow(0x86f4ff, 5, 0.5);
        this.lanes.add(ribbon, icon, ring);
        this.laneList.push({ ribbon, icon, ring, angle: lane.angle, node: lane.node });
      }
    }
    this.lanes.visible = !!f;
    this.forkBest = null;
    if (!f) return;
    // Lanes fan out ahead of the nose; the one the nose points at (straight on if the pulls cancel)
    // brightens, widens and pulses; the others fade right back.
    // From the nose as it turns (the ship swings about the middle of the frame).
    const n0 = P(880, 160, 0.2), th = -f.nose;
    const nose = new THREE.Vector3(n0.x * Math.cos(th) + n0.z * Math.sin(th), n0.y, -n0.x * Math.sin(th) + n0.z * Math.cos(th));
    let best = this.laneList[0];
    for (const l of this.laneList) if (Math.abs(l.angle - f.nose) < Math.abs(best.angle - f.nose)) best = l;
    for (const l of this.laneList) {
      const on = l === best;
      const a = l.angle * 1.5;
      l.ribbon.position.copy(nose);
      l.ribbon.rotation.y = -a;
      const m = l.ribbon.material as THREE.MeshBasicMaterial;
      m.opacity = on ? 0.5 + Math.sin(t * 6) * 0.1 : 0.08;
      l.ribbon.scale.x = on ? 1.6 : 0.6;
      const end = nose.clone().add(new THREE.Vector3(Math.sin(a) * 3.6, 1.0, -Math.cos(a) * 3.6));
      l.icon.position.copy(end);
      l.icon.scale.setScalar(on ? 2.9 + Math.sin(t * 5) * 0.1 : 1.9);
      (l.icon.material as THREE.SpriteMaterial).opacity = on ? 1 : 0.45;
      l.ring.position.copy(end);
      (l.ring.material as THREE.SpriteMaterial).opacity = on ? 0.75 : 0.08;
      if (on) this.forkBest = end.clone();
    }
  }
}
