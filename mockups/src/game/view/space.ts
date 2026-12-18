// Space around the ship: three deep layers of stars (tinted per biome) that slide by at different
// depths as the ship flies (parallax; they rush on a jump), hyperspace streaks in the build breaks
// between systems, the DREAM PLANET (the crew's goal at the end of the galaxy: big and glowing over
// the sleeping crew in the lobby, faint at the far end of the fork's lanes and a little clearer each
// sector), the port's warm dock bays either side of the ship, and the route fork's glowing jump
// lanes with their system icons. (A system's biome sky, scenery and route are journey.ts.)
import * as THREE from "three";
import { glow, mesh, PAL, toon } from "../../three/kit";
import { moon } from "../../three/env";
import type { GameState } from "../sim/types.ts";
import { BIOME_ICONS, CONDITION_ICONS, SETPIECE_ICONS, SYSTEM_ICONS } from "../ui/icons.ts";
import type { MapNode } from "../sim/types.ts";
import { P, damp, picture, svgTexture } from "./common";
import { biomeLook, rng } from "./biomes";
import { sunk } from "./journey";
import { Planet, planetSpec } from "./planets";
import { SHIP_BOX } from "./ship";

/** Three deep star layers, with a few warm and cool stars among the white. */
function starField(scene: THREE.Scene) {
  scene.background = new THREE.Color(0x0b0a12);
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, "rgba(255,255,255,1)"); grd.addColorStop(0.35, "rgba(255,255,255,.8)"); grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd; g.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  const out: THREE.Points[] = [];
  const tints = [0xffffff, 0xffffff, 0xfff0d0, 0xd8e8ff, 0xffd8b0, 0xc8d8ff];
  const col = new THREE.Color();
  for (const [n, y, size, spread] of [[1000, -170, 2.6, 360], [1400, -230, 1.9, 440], [2000, -320, 1.4, 560]] as const) {
    const pos = new Float32Array(n * 3), cols = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos.set([(Math.random() - 0.5) * spread, y - Math.random() * 6, (Math.random() - 0.5) * spread], i * 3);
      col.setHex(tints[Math.floor(Math.random() * tints.length)]).multiplyScalar(0.55 + Math.random() * 0.45);
      cols.set([col.r, col.g, col.b], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    const p = new THREE.Points(geo, new THREE.PointsMaterial({ size, map: tex, vertexColors: true, sizeAttenuation: false, transparent: true, opacity: 0.85, depthWrite: false }));
    p.layers.set(1);
    p.userData.spread = spread;
    p.frustumCulled = false;
    scene.add(p);
    out.push(p);
  }
  return out;
}

/** One side of the port: a long dock wall with lit windows, a crane over the gap, clamps, lamps. */
function dockBay(side: -1 | 1, r: () => number) {
  const g = new THREE.Group();
  const wallC = [0x8a8478, 0x7a7c84, 0x948a7a][Math.floor(r() * 3)];
  // The dock: a long hull with a lit gallery and a landing apron toward the ship.
  g.add(mesh(new THREE.BoxGeometry(5, 2.2, 26), toon(wallC), side * 2.5, -0.6, 0));
  g.add(mesh(new THREE.BoxGeometry(2.2, 0.3, 24), toon(0x4a4652), -side * 1.0, -0.2, 0));
  for (let i = 0; i < 6; i++) g.add(mesh(new THREE.BoxGeometry(2.4, 0.32, 0.25), toon(PAL.hazard), -side * 1.0, -0.19, -10 + i * 4));
  for (let i = 0; i < 12; i++) {
    const w = glow(i % 4 ? 0xffd27a : 0x86f4ff, 0.9, 0.9);
    w.position.set(side * 0.1, 0.3, -11 + i * 2);
    g.add(w);
    g.add(mesh(new THREE.BoxGeometry(0.1, 0.45, 1.1), new THREE.MeshBasicMaterial({ color: i % 4 ? 0xffd890 : 0xbff4ff }), side * -0.02, 0.1, -11 + i * 2));
  }
  // Rows of lit windows along the roof, and a lit stripe at the edge facing the ship.
  for (let row = 0; row < 3; row++) for (let i = 0; i < 10; i++) {
    if (r() < 0.25) continue;
    const w = mesh(new THREE.BoxGeometry(0.5, 0.04, 0.7), new THREE.MeshBasicMaterial({ color: r() < 0.8 ? 0xffd890 : 0xbff4ff }), side * (1.2 + row * 1.2), 0.52, -11 + i * 2.4);
    w.castShadow = false;
    g.add(w);
  }
  const edge = mesh(new THREE.BoxGeometry(0.12, 0.06, 25), new THREE.MeshBasicMaterial({ color: 0xffc070 }), side * 0.05, 0.52, 0);
  edge.castShadow = false;
  g.add(edge);
  // Towers and a crane arm reaching out over the ship's side.
  for (const z of [-9, 7]) {
    g.add(mesh(new THREE.CylinderGeometry(0.5, 0.7, 4, 10), toon(0x6a6660), side * 3.5, 1.2, z));
    const lamp = glow(0xffe2a0, 4, 0.55); lamp.position.set(side * 3.5, 3.4, z); g.add(lamp);
  }
  const crane = new THREE.Group();
  crane.add(mesh(new THREE.BoxGeometry(7, 0.35, 0.35), toon(PAL.hazard), -side * 2.5, 0, 0));
  crane.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 6), toon(PAL.metal), -side * 5.4, -0.8, 0));
  crane.add(mesh(new THREE.BoxGeometry(0.7, 0.5, 0.7), toon(0xb8643a), -side * 5.4, -1.7, 0));
  crane.position.set(side * 3.5, 3.2, -1 + r() * 4);
  crane.name = "crane";
  g.add(crane);
  // A little shuttle parked on the apron.
  const sh = new THREE.Group();
  sh.add(mesh(new THREE.CapsuleGeometry(0.45, 1.2, 4, 10), toon(0xe8e0d0)).rotateX(Math.PI / 2));
  sh.add(mesh(new THREE.SphereGeometry(0.3, 10, 8), toon(PAL.glass, 0x223344), 0, 0.25, -0.6));
  sh.position.set(-side * 1.0, 0.35, 5 + r() * 4);
  g.add(sh);
  return g;
}

export class SpaceView {
  stars: THREE.Points[];
  private streaks: THREE.LineSegments;
  private streakPos: Float32Array;
  private planet: THREE.Mesh;
  private station = new THREE.Group();
  private dream: Planet;
  private dreamGlow: THREE.Sprite;
  private dreamVeil: THREE.Sprite;
  private portPlanet: Planet;
  private starTint = new THREE.Color(0xffffff);
  private lanes = new THREE.Group();
  private laneList: { ribbon: THREE.Mesh; icon: THREE.Sprite; ring: THREE.Sprite; angle: number; node: number }[] = [];
  private forkKey = "";
  /** 0..1 how much we're in hyperspace (streaks), and the jump's rush. */
  warp = 0;
  rush = 0;
  /** The fork: the lane the nose points at now (world, its icon), or null. */
  forkBest: THREE.Vector3 | null = null;

  constructor(scene: THREE.Scene) {
    this.stars = starField(scene);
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

    // The port: warm dock bays either side of the ship (lit galleries, cranes, a parked shuttle)
    // and a big friendly world deep below.
    const r = rng(77);
    this.station.add(dockBay(-1, r), dockBay(1, r));
    this.station.visible = false;
    scene.add(this.station);
    this.portPlanet = new Planet(planetSpec(4242, "scenery", biomeLook("glowreef")));
    this.portPlanet.root.scale.setScalar(26);
    this.portPlanet.root.visible = false;
    scene.add(this.portPlanet.root);
    // The dream planet (the end of the galaxy).
    this.dream = new Planet(planetSpec(9001, "dream", biomeLook("glowreef")));
    this.dreamGlow = glow(0xffd8c8, 1, 0.5);
    this.dreamVeil = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x0b0a12, transparent: true, opacity: 0, depthWrite: false, depthTest: false }));
    this.dreamVeil.layers.set(1);
    this.dreamVeil.renderOrder = 3;
    scene.add(this.dream.root, this.dreamGlow, this.dreamVeil);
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
    // Docked at the port: out of hyperspace at once (no streaks raining over the docks), still sky.
    const docked = s.phase === "build" && s.build?.kind === "port";
    if (docked) this.warp = this.rush = 0;
    // Drift down the screen (the ship "flies up") in hyperspace and while waiting; parallax in a system.
    const drift = (s.phase === "system" || docked ? 0 : 0.35) * (1 + this.rush * 30 + this.warp * 4);
    const inSys = s.phase === "system" || s.phase === "jump";
    this.stars.forEach((p, i) => {
      const pos = p.geometry.attributes.position as THREE.BufferAttribute;
      const sp = p.userData.spread as number;
      const k = [2.2, 1.6, 1.0][i] * (sp / 70);
      const par = [0.4, 0.22, 0.1][i];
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
      (p.material as THREE.PointsMaterial).color.lerp(inSys ? this.starTint : new THREE.Color(0xffffff), 1 - Math.exp(-dt * 2));
    });
    // Streaks: visible in hyperspace and in the jump's rush.
    const streak = Math.max(this.warp, this.rush);
    (this.streaks.material as THREE.LineBasicMaterial).opacity = streak * 0.7;
    this.streaks.position.set(around.x, 0, around.z);
    this.streaks.scale.setScalar(2.2);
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
    const moonTime = s.phase === "launch" || (s.phase === "build" && s.build?.kind === "kit");
    this.planet.visible = moonTime;
    this.planet.position.set(around.x + 60, -90, around.z - 8);
    this.planet.rotation.y = t * 0.01;

    // The port: dock bays hug the ship's sides; a big world glows far below.
    const port = s.phase === "build" && s.build?.kind === "port";
    this.station.visible = port;
    this.portPlanet.root.visible = port;
    if (port) {
      const B = SHIP_BOX;
      const [l, rr] = this.station.children;
      l.position.copy(sunk(B.x0 - 330, B.cy, 1.4));
      rr.position.copy(sunk(B.x1 + 330, B.cy, 1.4));
      for (const bay of [l, rr]) { const c = bay.getObjectByName("crane"); if (c) c.rotation.y = Math.sin(t * 0.3 + bay.position.x) * 0.25; }
      this.portPlanet.root.position.copy(sunk(B.cx + 900, B.cy + 300, 60));
      this.portPlanet.update(t);
    }

    // The dream planet: over the sleeping crew in the lobby (big, soft, glowing), and faint at the
    // far end of the fork's lanes, a little clearer each sector.
    const lobby = s.phase === "lobby";
    const fork = s.phase === "fork";
    const B = SHIP_BOX;
    const cols = Math.max(1, ...s.map.nodes.map((n) => n.col));
    const along = s.map.current >= 0 ? clamp01((s.map.nodes[s.map.current]?.col ?? 0) / cols) : 0;
    const showDream = lobby || fork || s.phase === "won";
    this.dream.root.visible = this.dreamGlow.visible = this.dreamVeil.visible = showDream;
    if (showDream) {
      const won = s.phase === "won";
      const at = lobby ? sunk(B.cx - 40, B.y0 - 470, 34) : won ? sunk(B.cx, B.y0 - 700, 30) : sunk(B.cx + 420, B.y0 - 1900, 90);
      const size = lobby ? 8 : won ? 13 * Math.min(1, 0.3 + s.phaseTime * 0.2) : 4 + along * 6;
      this.dream.root.position.copy(at);
      this.dream.root.scale.setScalar(size);
      this.dream.update(t);
      this.dreamGlow.position.copy(at);
      this.dreamGlow.scale.setScalar(size * 4.2);
      (this.dreamGlow.material as THREE.SpriteMaterial).opacity = (lobby || won ? 0.55 : 0.25 + along * 0.3) * (0.92 + Math.sin(t * 1.3) * 0.08);
      this.dreamVeil.position.copy(at).add(new THREE.Vector3(0, 2 * size, 0));
      this.dreamVeil.scale.setScalar(size * 3);
      (this.dreamVeil.material as THREE.SpriteMaterial).opacity = fork ? 0.62 * (1 - along) : 0;
    }

    this.updateFork(s, t);
  }

  /** The biome's star colour (in a system). */
  tint(c: number) { this.starTint.setHex(c); }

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
        const icon = picture(svgTexture(laneBadge(s.map.nodes[lane.node], kind), 384), 3.0);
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
    // From the nose (the ship holds still; the lanes do the turning).
    const nose = P(SHIP_BOX.nose.x, SHIP_BOX.nose.y - 20, 0.2);
    const L = Math.max(7, SHIP_BOX.h / 50 * 0.75);
    let best = this.laneList[0];
    for (const l of this.laneList) if (Math.abs(l.angle - f.nose) < Math.abs(best.angle - f.nose)) best = l;
    for (const l of this.laneList) {
      const on = l === best;
      const a = l.angle * 1.5;
      l.ribbon.position.copy(nose);
      l.ribbon.rotation.y = -a;
      const m = l.ribbon.material as THREE.MeshBasicMaterial;
      m.opacity = on ? 0.5 + Math.sin(t * 6) * 0.1 : 0.08;
      l.ribbon.scale.set(on ? 2.6 : 1.0, 1, L / 4);
      const end = nose.clone().add(new THREE.Vector3(Math.sin(a) * L * 0.95, 1.0, -Math.cos(a) * L * 0.95));
      l.icon.position.copy(end);
      l.icon.scale.setScalar((on ? 7.4 + Math.sin(t * 5) * 0.25 : 4.8) * (L / 9));
      (l.icon.material as THREE.SpriteMaterial).opacity = on ? 1 : 0.45;
      l.ring.position.copy(end);
      (l.ring.material as THREE.SpriteMaterial).opacity = on ? 0.3 : 0.04;
      l.ring.scale.setScalar(9 * (L / 9));
      if (on) this.forkBest = end.clone();
    }
  }
}

/** A lane's badge: the system's icon in a ring of its biome's colour, with small badges for its
 *  biome (top), its condition (bottom left) and its set-piece (bottom right), so you can see
 *  what a lane holds before you pick it. */
function laneBadge(n: MapNode, kind: keyof typeof SYSTEM_ICONS) {
  const ring = "#" + biomeLook(n.biome).lane.toString(16).padStart(6, "0");
  const small = (body: string, x: number, y: number, fill = "#15121a") =>
    `<g transform="translate(${x} ${y})"><circle r="31" fill="${fill}" stroke="#f6ecd2" stroke-width="4.5"/><g transform="scale(.52)">${body}</g></g>`;
  const cond = n.condition !== "clear" ? (CONDITION_ICONS as Record<string, string>)[n.condition] : "";
  const sp = n.setpiece !== "none" ? (SETPIECE_ICONS as Record<string, string>)[n.setpiece] : "";
  const bio = (BIOME_ICONS as Record<string, string>)[n.biome] ?? "";
  return `<svg viewBox="-90 -90 180 180"><circle r="56" fill="#15121a" stroke="${ring}" stroke-width="9"/><circle r="50" fill="none" stroke="#f6ecd2" stroke-width="2.5"/>` +
    `<g transform="scale(.9)">${SYSTEM_ICONS[kind]}</g>` +
    (bio ? small(bio, 0, -60, "#221d2a") : "") + (cond ? small(cond, -54, 46) : "") + (sp ? small(sp, 54, 46) : "") + `</svg>`;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
