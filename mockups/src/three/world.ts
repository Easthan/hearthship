// The one world everything renders: the wreck, the crew, the gnawer and the power flow, all driven
// by story.ts. The TV and each phone build their own World and point their own camera at it.
import * as THREE from "three";
import { SHIP } from "../ship";
import { Bean, boxPx, Gnawer3D, glow, lit, onLayer1, PAL, toon, X, Z } from "./kit";
import { CORE_POS, PowerFlow } from "./power";
import { space } from "./env";
import {
  aimingAt, Bead, crankingAt, CRATES_SPOT, creatureAt, CreatureState, firingAt, flashAt, granAt, HELM_SEAT, leverAt, LOOP,
  miaAt, needleAt, Pose, readyAt, SURGES,
} from "./story";
import { buildWreck, CRANK, LEVER, Wreck } from "./wreck";

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const noise1 = (x: number, seed = 0) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hash(i + seed * 57), hash(i + 1 + seed * 57), u); };

/** Player colors: their own palette, kept clear of the power colors and the Devourer's purple. */
export const CREW_COLORS = { mia: 0xff6fae, dad: 0xc8303a, gran: 0x2f4fd8 };
export const BEAN_SCALE = 1.3;

export class World {
  scene = new THREE.Scene();
  w: Wreck;
  mia: Bean; dad: Bean; gran: Bean;
  gn = new Gnawer3D();
  power = new PowerFlow();
  stars: THREE.Points[];
  creature!: CreatureState;
  gunTip = new THREE.Vector3();
  gunYaw = Math.PI;
  private tracer: THREE.Mesh;
  private muzzle = glow(0xffe2a0, 1.4, 0);
  private surgeLight = new THREE.PointLight(0x9ff6ff, 0, 6, 2);
  /** The turret's searchlight: lights whatever the gun is pointed at. */
  private search = new THREE.SpotLight(0xfff1d0, 0, 14, 0.32, 0.6, 1.5);
  private prev = new Map<Bean, THREE.Vector3>();
  /** Hold the story at this moment (the live test); animation keeps running. */
  storyTime: number | null = null;
  /** Crew driven live by a phone instead of the story. */
  driven = new Map<Bean, Pose>();
  private leverRing = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 40), new THREE.MeshBasicMaterial({ color: 0xff9a6a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })));
  /** A shell box for the nose gun: carried from the crates, loaded into the gun. */
  private shells = (() => {
    const g = new THREE.Group();
    const box = boxPx(880 - 12, 520 - 9, 880 + 12, 520 + 9, 0.26, toon(0x5d6b3a), -0.13);
    box.position.x -= X(880); box.position.z -= Z(520);
    g.add(box);
    for (const dx of [-0.12, 0, 0.12]) {
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.12, 8), lit(0xe9b43a));
      tip.position.set(dx, 0.19, 0);
      g.add(tip);
    }
    g.scale.setScalar(1 / 1.3);
    return g;
  })();

  constructor(opts: { ambient?: number } = {}) {
    const s = this.scene;
    this.stars = space(s);
    s.add(new THREE.HemisphereLight(0x5a5478, 0x0c0b14, opts.ambient ?? 0.35));
    const moonLight = new THREE.DirectionalLight(0xb8c4ff, 0.4);
    moonLight.position.set(-14, 16, -8);
    moonLight.castShadow = true;
    moonLight.shadow.mapSize.set(2048, 2048);
    moonLight.shadow.radius = 3;
    Object.assign(moonLight.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 60 });
    moonLight.shadow.bias = -0.0015;
    s.add(moonLight);

    this.w = buildWreck();
    s.add(this.w.group);
    this.w.lights.bulb.shadow.radius = 3;
    this.dad = new Bean(CREW_COLORS.dad, "antenna", 0xffd27a, CREW_COLORS.dad);
    this.mia = new Bean(CREW_COLORS.mia, "scarf", 0xf6ecd2, CREW_COLORS.mia);
    this.gran = new Bean(CREW_COLORS.gran, "beanie", 0xf6ecd2, CREW_COLORS.gran);
    for (const b of [this.dad, this.mia, this.gran]) { b.root.scale.setScalar(BEAN_SCALE); s.add(b.root); }
    this.dad.root.position.set(X(HELM_SEAT.x), 0.42, Z(HELM_SEAT.y));
    this.dad.faceYaw(Math.PI);
    this.gn.root.scale.setScalar(1.0);
    s.add(this.gn.root, this.power.group, this.surgeLight, this.search, this.search.target);

    this.tracer = onLayer1(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 6), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
    this.tracer.visible = false;
    s.add(this.tracer, this.muzzle);
    this.leverRing.rotation.x = -Math.PI / 2;
    this.leverRing.position.set(X(LEVER.x), 0.09, Z(LEVER.y));
    s.add(this.leverRing);
  }

  /** World position of a layout point. */
  static at(p: { x: number; y: number }, h = 0) { return new THREE.Vector3(X(p.x), h, Z(p.y)); }

  /** The leech's head (its mouth end), where shots land and reticles sit. */
  head() {
    return new THREE.Vector3(0, 0.45, 0.55).applyMatrix4(this.gn.root.matrixWorld);
  }

  creaturePos(tl: number, t: number) {
    const c = creatureAt(tl, t);
    return new THREE.Vector3(X(c.x), c.h, Z(c.y));
  }

  private pose(b: Bean, p: Pose, dt: number) {
    const pos = new THREE.Vector3(X(p.x), p.h, Z(p.y));
    const prev = this.prev.get(b) ?? pos.clone();
    if (p.walking) b.face(pos.x - prev.x, pos.z - prev.z);
    else if (p.yaw !== null) b.faceYaw(p.yaw);
    b.walking = p.walking;
    b.working = p.working;
    b.carry(p.carry ? this.shells : null);
    b.root.position.copy(pos);
    this.prev.set(b, pos);
    void dt;
  }

  update(t: number, dt: number) {
    const tl = this.storyTime ?? t % LOOP;
    const w = this.w, L = w.lights;

    // Lamps: the floodlight stutters early on; the hold bulb flickers now and then.
    const flick = tl > 3.0 && tl < 4.3 ? (noise1(t * 22, 5) > 0.5 ? 1 : 0.05) : 1;
    L.flood.intensity = 45 * flick;
    (w.floodGlow.material as THREE.SpriteMaterial).opacity = 0.8 * flick;
    const bulb = 0.9 + noise1(t * 3, 8) * 0.1 - (noise1(t * 0.7, 2) > 0.93 ? 0.55 : 0);
    L.bulb.intensity = 8 * bulb;
    (w.bulbGlow.material as THREE.SpriteMaterial).opacity = 0.9 * bulb;

    // The gnawer
    const c = this.creature = creatureAt(tl, t);
    const gp = new THREE.Vector3(X(c.x), c.h, Z(c.y));
    this.gn.root.position.copy(gp);
    this.gn.root.rotation.y = c.yaw;
    this.gn.float = 1;
    this.gn.tumble = c.tumble;
    this.gn.biting = c.biting;
    this.gn.root.updateMatrixWorld();

    // Crew
    this.pose(this.mia, this.driven.get(this.mia) ?? miaAt(tl), dt);
    this.pose(this.gran, this.driven.get(this.gran) ?? granAt(tl), dt);
    const dadLive = this.driven.get(this.dad);
    if (dadLive) this.pose(this.dad, dadLive, dt);
    else {
      this.dad.root.position.set(X(HELM_SEAT.x) + Math.sin(t * 0.9) * 0.04, 0.42, Z(HELM_SEAT.y));
      this.dad.faceYaw(Math.PI);
      this.dad.walking = false;
      this.dad.working = 1;
    }
    for (const b of [this.mia, this.gran, this.dad]) b.update(t, dt);

    // The nose gun: Mia aims at the gnawer from the stool and fires in bursts.
    const gun = new THREE.Vector3(X(SHIP.gun.x), 1.57, Z(SHIP.gun.y));
    const aimAt = aimingAt(tl) ? this.head() : gun.clone().add(new THREE.Vector3(Math.sin(t * 0.5) * 1.2, -1, -6));
    const tgtYaw = Math.atan2(aimAt.x - gun.x, aimAt.z - gun.z);
    this.gunYaw += Math.atan2(Math.sin(tgtYaw - this.gunYaw), Math.cos(tgtYaw - this.gunYaw)) * Math.min(1, dt * 7);
    w.gunYaw.rotation.y = this.gunYaw;
    const tip = this.gunTip.copy(gun).add(new THREE.Vector3(Math.sin(this.gunYaw), 0, Math.cos(this.gunYaw)).multiplyScalar(1.25));
    let flash = 0;
    this.tracer.visible = false;
    if (firingAt(tl)) {
      const sh = (tl - 6.6) % 0.2;
      if (sh < 0.09) {
        flash = 1 - sh / 0.09;
        const hit = this.head();
        this.tracer.visible = true;
        this.tracer.position.copy(tip).add(hit).multiplyScalar(0.5);
        this.tracer.scale.set(1.3 + flash, tip.distanceTo(hit), 1.3 + flash);
        this.tracer.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), hit.clone().sub(tip).normalize());
        (this.tracer.material as THREE.MeshBasicMaterial).opacity = flash;
        if (c.hurtable && sh < dt) this.gn.hurt = 1;
      }
    }
    this.gn.update(t, dt);
    this.search.position.copy(tip).add(new THREE.Vector3(0, 0.25, 0));
    this.search.target.position.copy(aimAt);
    this.search.intensity = aimingAt(tl) ? 16 : 0;
    this.muzzle.position.copy(tip);
    this.muzzle.scale.setScalar(0.8 + flash * 0.8);
    (this.muzzle.material as THREE.SpriteMaterial).opacity = flash;
    L.muzzle.position.copy(tip);
    L.muzzle.intensity = flash * 5;

    // Power: beads fly home, circle the Core, and braid up the line in surges.
    this.power.update(tl, t, (b: Bead) => {
      if (b.from === "crank") return new THREE.Vector3(X(CRANK.x), 0.9, Z(CRANK.y));
      if (b.from === "crates") return new THREE.Vector3(X(CRATES_SPOT.x + 50), 1.0, Z(CRATES_SPOT.y));
      return this.creaturePos(b.at, t).add(new THREE.Vector3(0, 0.6, 0));
    });
    const sg = this.power.surge;
    const rd = w.railDot;
    (rd.material as THREE.SpriteMaterial).opacity = sg ? 0.9 : 0;
    if (sg) {
      rd.position.set(X(880), 0.45, sg.z);
      rd.scale.setScalar((0.9 + sg.count * 0.28) * sg.swell);
    }
    this.surgeLight.position.set(X(880), 1.4, sg ? sg.z : 0);
    this.surgeLight.intensity = sg ? (1.5 + sg.count * 0.6) * sg.swell : 0;
    w.socketGlows.forEach((g, i) => {
      const m = g.material as THREE.SpriteMaterial;
      const d = sg ? Math.abs(sg.z - Z(SHIP.sockets[i])) : 9;
      const target = i === 0 ? Math.max(0, 1 - d / 0.8) : Math.max(0, 1 - d / 0.8) * 0.35;
      m.opacity = Math.max(target, m.opacity - dt * 2);
      g.scale.setScalar(1.4 + m.opacity * 0.9);
    });
    w.oilCan.position.y = Math.max(0, (w.socketGlows[0].material as THREE.SpriteMaterial).opacity - 0.3) * 0.3;
    const landed = this.power.landed;
    L.cockpit.intensity = 3.6 + noise1(t * 2, 4) * 0.6 + landed * 14;
    const tap = SURGES.some((s) => tl >= s && tl < s + 0.3) ? 1 : 0;
    const full = this.power.fullness;
    L.core.intensity = 4 + full * 7 + tap * 8;
    (w.coreGlow.material as THREE.SpriteMaterial).opacity = 0.55 + full * 0.35;
    w.coreGlow.scale.setScalar(2.6 + full * 1.4 + tap * 1.2);
    w.coreOrb.scale.setScalar(0.9 + full * 0.18 + tap * 0.1);
    void CORE_POS;

    // Grandma's station: crank, needle, lever.
    if (crankingAt(tl)) w.crankWheel.rotation.y += 9 * dt;
    w.needle.rotation.y = needleAt(tl, t);
    w.lever.rotation.z = lerp(0.5, -0.7, leverAt(tl));
    const ready = readyAt(tl);
    (w.knob.material as THREE.MeshToonMaterial).emissiveIntensity = ready ? 0.8 + Math.sin(t * 7) * 0.2 : 0;
    // Ready: a pulsing ring on the floor around the lever, so the whole room sees it's time.
    const rm = this.leverRing.material as THREE.MeshBasicMaterial;
    rm.opacity = ready ? 0.55 + Math.sin(t * 7) * 0.3 : 0;
    this.leverRing.scale.setScalar(1 + (ready ? Math.max(0, Math.sin(t * 7)) * 0.15 : 0));
    (w.knobGlow.material as THREE.SpriteMaterial).opacity = ready ? 0.7 + Math.sin(t * 7) * 0.2 : 0;

    // Outside: the cargo pod drifts well clear of the turret; engines flare on the jump.
    w.pod.position.set(X(1040) + Math.sin(t * 0.4) * 0.2, Math.sin(t * 0.3) * 0.12, Z(40));
    w.pod.rotation.set(0.2, 0.5 + Math.sin(t * 0.25) * 0.15, 0.1);
    const jf = flashAt(tl);
    w.flames.forEach((f, i) => { const k = 0.85 + noise1(t * 14 + i * 9, 3) * 0.3 + jf * 1.2; f.scale.set(1, 1, k); });
    L.exL.intensity = 4 + noise1(t * 12, 1) * 2 + jf * 10;
    L.exR.intensity = 3 + noise1(t * 12, 2) * 1.5 + jf * 10;
  }
}

export { PAL };
