// Three phones in the 3D inked style, each its own small renderer (as real phones would be):
//  - Mia, off-station: the ship from above. She taps the helm and her bean runs there.
//  - Grandma, on the gun: a gun-cam over the nose turret. Drag to aim, hold to fire.
//  - Dad, on the Core: tap to send a surge up the power line, pull the lever to jump.
// No numbers anywhere: just the Devourer timer and the jump gauge at the top of every phone.
import * as THREE from "three";
import { SHIP } from "../ship";
import { InkPipeline } from "./ink";
import { Bean, Gnawer3D, glow, mesh, onLayer1, PAL, toon, X, Z } from "./kit";
import { space } from "./scenes";
import { buildWreck, Wreck } from "./wreck";

const LOOP = 12;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (k: number) => { const x = clamp(k); return x * x * (3 - 2 * x); };

export const PW = 404, PH = 876; // screen size in stage pixels (about 19.5:9)
const MIA = 0x3fe0c6, GRAN = 0xb98cff, DAD = 0xffa040;

/** Shared clock for every phone: the jump gauge and the Devourer timer. */
function shared(tl: number) {
  const gauge = tl < 4.1 ? 0 : tl < 8.0 ? 0.38 : tl < 10.4 ? 1 : 0;
  return { gauge, ready: tl >= 8.0 && tl < 9.8, timer: 0.3 + (tl / 12) * 0.35 };
}

function shipLights(s: THREE.Scene, w: Wreck) {
  s.add(new THREE.HemisphereLight(0x5a5478, 0x0c0b14, 0.35));
  const moon = new THREE.DirectionalLight(0xb8c4ff, 0.4);
  moon.position.set(-14, 16, -8);
  moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024);
  Object.assign(moon.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 60 });
  moon.shadow.bias = -0.0015;
  s.add(moon);
  const L = w.lights;
  L.bulb.intensity = 8; L.cockpit.intensity = 3.6; L.flood.intensity = 45; L.core.intensity = 6;
}

function starSphere(s: THREE.Scene) {
  s.background = new THREE.Color(0x0b0a12);
  const out: THREE.Points[] = [];
  for (const [n, size] of [[500, 2.2], [900, 1.4]] as const) {
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(90);
      pos.set([v.x, v.y, v.z], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const dotC = document.createElement("canvas");
    dotC.width = dotC.height = 32;
    const g = dotC.getContext("2d")!;
    g.fillStyle = "#fff"; g.beginPath(); g.arc(16, 16, 14, 0, Math.PI * 2); g.fill();
    const p = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xf3ead0, size, map: new THREE.CanvasTexture(dotC), sizeAttenuation: false, transparent: true, opacity: 0.85, depthWrite: false }));
    p.layers.set(1);
    p.userData.base = size;
    s.add(p);
    out.push(p);
  }
  return out;
}

/** A floor ring on layer 1 (no ink), for taps and "you" markers. */
function floorRing(color: number, r: number, width = 0.08) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r - width, r, 48), new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  return onLayer1(m);
}

// ------------------------------------------------------------------ one phone

abstract class Phone {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(40, PW / PH, 0.5, 300);
  renderer: THREE.WebGLRenderer;
  ink: InkPipeline;
  el: HTMLDivElement;
  ui: HTMLDivElement;
  private fill: HTMLDivElement;
  private ring: HTMLDivElement;
  private finger: HTMLDivElement;

  constructor(parent: HTMLElement, x: number, y: number, station: boolean) {
    this.el = document.createElement("div");
    this.el.className = "phone";
    this.el.style.left = `${x}px`; this.el.style.top = `${y}px`;
    this.el.innerHTML = `<div class="screen"><div class="pui">
      ${station ? `<div class="leave"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="#e8dcc0" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></div>` : ""}
      <div class="pstat"><div class="ptimer"><i></i></div><div class="ptrack"><div class="pfill"></div><div class="pjump"></div></div></div>
      <div class="finger"></div></div></div><div class="speaker"></div>`;
    parent.appendChild(this.el);
    const screen = this.el.querySelector(".screen") as HTMLDivElement;
    this.ui = this.el.querySelector(".pui") as HTMLDivElement;
    this.fill = this.el.querySelector(".pfill") as HTMLDivElement;
    this.ring = this.el.querySelector(".ptimer") as HTMLDivElement;
    this.finger = this.el.querySelector(".finger") as HTMLDivElement;
    this.renderer = new THREE.WebGLRenderer({ antialias: false });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    screen.prepend(this.renderer.domElement);
    this.ink = new InkPipeline(this.renderer, { devour: false });
  }

  fit(pr: number) {
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(PW, PH, false);
    this.scene.traverse((o) => { if (o instanceof THREE.Points) (o.material as THREE.PointsMaterial).size = (o.userData.base as number) * pr; });
    const v = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.ink.setSize(v.x, v.y);
    // Phone screens are small and held close: lines a touch finer than on the TV.
    this.ink.uniforms.scale.value = Math.max(1, v.y / 1400) * 1.05;
  }

  /** Where a 3D point lands on this phone's screen, in screen pixels. */
  project(p: THREE.Vector3) {
    this.camera.updateMatrixWorld();
    const v = p.clone().project(this.camera);
    return { x: (v.x + 1) / 2 * PW, y: (1 - v.y) / 2 * PH, behind: v.z > 1 };
  }

  /** The hint finger: shown while touching, with an optional press. */
  touch(on: boolean, x = 0, y = 0, press = 0) {
    this.finger.style.opacity = on ? "1" : "0";
    this.finger.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${1 - press * 0.12})`;
  }

  frame(t: number, dt: number) {
    const tl = t % LOOP;
    const sh = shared(tl);
    this.fill.style.width = `${sh.gauge * 100}%`;
    this.ui.classList.toggle("ready", sh.ready);
    this.ring.style.background = `conic-gradient(#b07cff 0 ${sh.timer * 360}deg, rgba(0,0,0,.45) 0)`;
    this.update(t, tl, dt);
    this.ink.render(this.scene, this.camera, t);
  }

  abstract update(t: number, tl: number, dt: number): void;
}

// ------------------------------------------------------------------ Mia: the ship map

class MapPhone extends Phone {
  private w: Wreck;
  private mia: Bean; private dad: Bean; private gran: Bean;
  private gn = new Gnawer3D();
  private you = floorRing(MIA, 0.72, 0.1);
  private tapRing = floorRing(0xffffff, 1, 0.06);
  private trail: THREE.Sprite[] = [];
  private alert: HTMLDivElement;
  private prev = new THREE.Vector3();
  // Crank -> through the bulkhead door -> round the right of the helm chair -> hop into the seat.
  private path = [{ x: 800, y: 802 }, { x: 806, y: 716 }, { x: 818, y: 616 }, { x: 836, y: 544 }, { x: 880, y: 516 }, { x: 880, y: 470 }, { x: 924, y: 436 }, { x: 932, y: 372 }, { x: 928, y: 340 }];

  constructor(parent: HTMLElement, x: number, y: number) {
    super(parent, x, y, false);
    const s = this.scene;
    space(s);
    this.w = buildWreck();
    s.add(this.w.group);
    shipLights(s, this.w);
    this.mia = new Bean(PAL.suitB, "scarf", PAL.scarf, MIA);
    this.dad = new Bean(PAL.suitA, "antenna", 0xd24b62, DAD);
    this.gran = new Bean(0x8a63b8, "bow", 0xf0a0c0, GRAN);
    for (const b of [this.mia, this.dad, this.gran]) { b.root.scale.setScalar(1.25); s.add(b.root); }
    this.gran.root.position.set(X(SHIP.gunStool.x), 0.44, Z(440));
    this.gran.faceYaw(Math.PI);
    this.dad.root.position.set(X(956), 0.06, Z(772));
    this.dad.faceYaw(-Math.PI / 2);
    this.gn.root.scale.setScalar(1.15);
    this.gn.float = 0;
    this.gn.root.position.set(X(1094), -0.05, Z(770));
    this.gn.root.rotation.y = -Math.PI / 2;
    s.add(this.gn.root, this.you, this.tapRing);
    for (let i = 0; i < 14; i++) { const d = glow(MIA, 0.32, 0); this.trail.push(d); s.add(d); }
    // Nearly straight down, so the whole ship fits a tall screen.
    this.camera.fov = 34;
    this.camera.position.set(X(905), 39, Z(560) + 9.6);
    this.camera.lookAt(X(905), 0, Z(560) + 0.6);
    this.alert = document.createElement("div");
    this.alert.className = "palert";
    this.alert.innerHTML = `<svg viewBox="0 0 40 40"><ellipse cx="20" cy="22" rx="9" ry="7" fill="#40374f" stroke="#16120e" stroke-width="2"/>
      <path d="M12 19l-6-4M12 23l-7 0M12 27l-6 4M28 19l6-4M28 23l7 0M28 27l6 4" stroke="#16120e" stroke-width="2.4" stroke-linecap="round"/>
      <circle cx="16.5" cy="20" r="1.8" fill="#fff0a0"/><circle cx="23.5" cy="20" r="1.8" fill="#fff0a0"/></svg>`;
    this.ui.appendChild(this.alert);
  }

  private along(k: number) {
    const p = this.path, n = p.length - 1, f = clamp(k) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i;
    return { x: lerp(p[i].x, p[i + 1].x, u), y: lerp(p[i].y, p[i + 1].y, u) };
  }

  update(t: number, tl: number, dt: number) {
    const helm = new THREE.Vector3(X(SHIP.helm.x), 0.05, Z(SHIP.helm.y));
    // 0-1.4 cranking; 1.4 tap on the helm; 1.8-5.4 run; 5.4-5.7 hop in; then flying until the loop resets.
    const tap = tl > 1.0 && tl < 1.9;
    const hs = this.project(helm.clone().setY(0.5));
    this.touch(tap, hs.x, hs.y, tap ? Math.max(0, 1 - Math.abs(tl - 1.4) / 0.2) : 0);
    const tk = (tl - 1.4) / 0.9;
    this.tapRing.visible = tk > 0 && tk < 1;
    this.tapRing.position.copy(helm);
    this.tapRing.scale.setScalar(0.3 + tk * 1.1);
    (this.tapRing.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - tk);

    const m = this.mia;
    let p: { x: number; y: number }, y = 0.06;
    m.walking = false; m.working = 0;
    if (tl < 1.8) { p = this.path[0]; m.working = 1; m.faceYaw(-Math.PI / 2); }
    else if (tl < 5.4) { p = this.along(smooth((tl - 1.8) / 3.6)); m.walking = true; }
    else { p = { x: SHIP.helm.x, y: 338 }; y = 0.42; m.faceYaw(Math.PI); m.working = tl > 6 ? 1 : 0; }
    const pos = new THREE.Vector3(X(p.x), y, Z(p.y));
    if (tl >= 5.4 && tl < 5.7) {
      const k = (tl - 5.4) / 0.3;
      pos.set(lerp(X(928), X(880), smooth(k)), 0.06 + smooth(k) * 0.36 + Math.sin(k * Math.PI) * 0.3, lerp(Z(340), Z(338), k));
    }
    if (m.walking) m.face(pos.x - this.prev.x, pos.z - this.prev.z);
    this.prev.copy(pos);
    m.root.position.copy(pos);
    this.you.position.set(pos.x, 0.05, pos.z);
    this.you.scale.setScalar(1 + Math.sin(t * 5) * 0.06);
    // Dotted route, eaten as she walks.
    const walkK = tl < 1.8 ? 0 : smooth((tl - 1.8) / 3.6);
    this.trail.forEach((d, i) => {
      const k = (i + 1) / (this.trail.length + 1);
      const q = this.along(k);
      d.position.set(X(q.x), 0.1, Z(q.y));
      (d.material as THREE.SpriteMaterial).opacity = tl > 1.5 && tl < 5.6 && k > walkK ? 0.9 : 0;
    });
    for (const b of [m, this.dad, this.gran]) b.update(t, dt);
    this.dad.working = 1; this.gran.working = 1;
    this.gn.moving = 0.25;
    this.gn.update(t, dt);
    // Alert bubble pinned over the creature on the hull.
    const a = this.project(this.gn.root.position.clone().add(new THREE.Vector3(-0.3, 1.5, -0.4)));
    this.alert.style.transform = `translate(${a.x}px, ${a.y}px) translate(-50%, -100%) scale(${1 + Math.max(0, Math.sin(t * 5)) * 0.08})`;
    this.w.crankWheel.rotation.y += (tl < 1.8 ? 5 : 0.3) * dt;
    this.w.flames.forEach((f, i) => { f.scale.set(1, 1, 0.85 + Math.sin(t * 20 + i * 3) * 0.12); });
  }
}

// ------------------------------------------------------------------ Grandma: the gun

class GunPhone extends Phone {
  private w: Wreck;
  private gn = new Gnawer3D();
  private reticle: HTMLDivElement;
  private hold: SVGCircleElement;
  private tracer: THREE.Mesh;
  private muzzle = glow(0xffe2a0, 1.4, 0);
  private beads: { t0: number; from: THREE.Vector3; s: THREE.Sprite }[] = [];
  private lastShot = -1;
  private ret = { x: PW / 2, y: PH * 0.4 };
  private yaw = Math.PI;

  constructor(parent: HTMLElement, x: number, y: number) {
    super(parent, x, y, true);
    const s = this.scene;
    starSphere(s);
    this.w = buildWreck();
    s.add(this.w.group);
    shipLights(s, this.w);
    this.w.lights.nose.intensity = 40;
    this.gn.root.scale.setScalar(1.15);
    s.add(this.gn.root);
    this.tracer = onLayer1(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 6), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
    s.add(this.tracer, this.muzzle);
    // Over the turret's shoulder, looking out past the nose.
    const gun = new THREE.Vector3(X(SHIP.gun.x), 1.6, Z(SHIP.gun.y));
    this.camera.fov = 50;
    this.camera.position.copy(gun).add(new THREE.Vector3(0, 4.6, 6.2));
    this.camera.lookAt(gun.clone().add(new THREE.Vector3(0, -0.4, -7.5)));
    this.reticle = document.createElement("div");
    this.reticle.className = "reticle";
    this.reticle.innerHTML = `<svg viewBox="-60 -60 120 120"><circle r="34" fill="none" stroke="${hex(GRAN)}" stroke-width="5"/>
      <path d="M0 -50V-24M0 24V50M-50 0H-24M24 0H50" stroke="${hex(GRAN)}" stroke-width="5" stroke-linecap="round"/>
      <circle class="hold" r="44" fill="none" stroke="#f6ecd2" stroke-width="5" stroke-dasharray="0 999" transform="rotate(-90)"/>
      <circle r="4" fill="${hex(GRAN)}"/></svg>`;
    this.ui.appendChild(this.reticle);
    this.hold = this.reticle.querySelector(".hold") as unknown as SVGCircleElement;
  }

  update(t: number, tl: number, dt: number) {
    const ahead = Z(SHIP.gun.y) - 7;
    // A creature drifts in, gets shot loose and tumbles off; another one comes.
    let c: THREE.Vector3, hurtable = false, tumble = 0;
    const drift = (k: number) => new THREE.Vector3(lerp(6, -1.2, k) + Math.sin(t * 0.7) * 0.6, 1.2 + Math.sin(t * 1.1) * 0.3, lerp(ahead - 9, ahead, k));
    if (tl < 3.2) c = drift(smooth(tl / 3.2));
    else if (tl < 7.0) { c = drift(1).add(new THREE.Vector3(Math.sin(t * 1.3) * 0.9, 0, Math.cos(t * 0.9) * 0.5)); hurtable = true; }
    else if (tl < 9.0) { const k = (tl - 7) / 2; c = drift(1).add(new THREE.Vector3(-k * 7, k * 2, -k * 10)); tumble = k * 9; }
    else c = drift(smooth((tl - 9) / 3) * 0.6).add(new THREE.Vector3(-6, 0, -6 * (1 - smooth((tl - 9) / 3))));
    this.gn.root.position.copy(c);
    this.gn.float = 1;
    this.gn.tumble = tumble;
    this.gn.root.rotation.y = Math.atan2(0 - c.x, Z(SHIP.gun.y) - c.z) + Math.sin(t) * 0.2;
    this.gn.hurt = Math.max(0, this.gn.hurt - dt * 3);

    // Reticle chases a beat behind the finger; holding fires.
    const target = this.project(c.clone().add(new THREE.Vector3(0, 0.3, 0)));
    const aiming = tl > 2.0 && tl < 7.2;
    const want = aiming ? target : { x: PW / 2, y: PH * 0.4 };
    this.ret.x = lerp(this.ret.x, want.x, Math.min(1, dt * 4.5));
    this.ret.y = lerp(this.ret.y, want.y, Math.min(1, dt * 4.5));
    this.reticle.style.transform = `translate(${this.ret.x}px, ${this.ret.y}px) translate(-50%, -50%)`;
    const firing = tl > 3.4 && tl < 7.0;
    const holdK = firing ? clamp((tl - 3.4) / 0.35) : 0;
    this.hold.setAttribute("stroke-dasharray", `${holdK * 276} 999`);
    // The finger drags on the lower half like a trackpad.
    const fx = PW / 2 + (this.ret.x - PW / 2) * 0.7, fy = PH * 0.74 + (this.ret.y - PH * 0.4) * 0.5;
    this.touch(aiming, fx, fy, firing ? 1 : 0);

    // Turret follows the reticle.
    const gun = new THREE.Vector3(X(SHIP.gun.x), 1.57, Z(SHIP.gun.y));
    const aimAt = aiming ? c : gun.clone().add(new THREE.Vector3(0, 0, -5));
    const tgtYaw = Math.atan2(aimAt.x - gun.x, aimAt.z - gun.z);
    this.yaw += Math.atan2(Math.sin(tgtYaw - this.yaw), Math.cos(tgtYaw - this.yaw)) * Math.min(1, dt * 7);
    this.w.gunYaw.rotation.y = this.yaw;
    const tip = gun.clone().add(new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(1.25));
    this.tracer.visible = false;
    let flash = 0;
    if (firing) {
      const sh = (tl - 3.4) % 0.22;
      if (sh < 0.07) {
        flash = 1 - sh / 0.07;
        const hit = c.clone().add(new THREE.Vector3(0, 0.4, 0));
        this.tracer.visible = true;
        this.tracer.position.copy(tip).add(hit).multiplyScalar(0.5);
        this.tracer.scale.set(1 + flash, tip.distanceTo(hit), 1 + flash);
        this.tracer.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), hit.clone().sub(tip).normalize());
        (this.tracer.material as THREE.MeshBasicMaterial).opacity = 0.9 * flash;
        if (hurtable) this.gn.hurt = 1;
        const shot = Math.floor((tl - 3.4) / 0.22);
        if (shot !== this.lastShot && shot % 3 === 0) {
          // Every few hits a gold bead of power flies back into the ship (no number).
          const s = glow(0xffc94d, 0.7, 1);
          this.scene.add(s);
          this.beads.push({ t0: t, from: hit.clone(), s });
        }
        this.lastShot = shot;
      }
    }
    this.muzzle.position.copy(tip);
    this.muzzle.scale.setScalar(0.8 + flash * 0.6);
    (this.muzzle.material as THREE.SpriteMaterial).opacity = flash;
    this.w.lights.muzzle.position.copy(tip);
    this.w.lights.muzzle.intensity = flash * 8;
    const home = new THREE.Vector3(X(880), 0.6, Z(400));
    for (let i = this.beads.length - 1; i >= 0; i--) {
      const b = this.beads[i], k = (t - b.t0) / 0.8;
      if (k >= 1 || k < 0) { this.scene.remove(b.s); this.beads.splice(i, 1); continue; }
      b.s.position.copy(b.from.clone().lerp(home, smooth(k))).add(new THREE.Vector3(0, Math.sin(k * Math.PI) * 1.2, 0));
      (b.s.material as THREE.SpriteMaterial).opacity = 1 - smooth((k - 0.8) / 0.2);
    }
    this.gn.moving = 0;
    this.gn.update(t, dt);
    this.w.flames.forEach((f, i) => { f.scale.set(1, 1, 0.85 + Math.sin(t * 20 + i * 3) * 0.12); });
  }
}

// ------------------------------------------------------------------ Dad: the Core

// Tune (teal), Dodge (blue), Hit (gold), Repair (orange), Delivery (green): the colors from the design doc.
const POWER = [0x3fe0c6, 0x9ab8ff, 0xffc94d, 0x3fe0c6, 0xffc94d, 0x63d97a, 0xff8a4a, 0x9ab8ff, 0xffc94d];

/** A marble of power: solid and inked, with a little glow so it still reads against the bright Core. */
function marble(color: number) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), new THREE.MeshBasicMaterial({ color }));
  g.add(m, glow(color, 0.55, 0.8));
  g.visible = false;
  return g;
}

class CorePhone extends Phone {
  private w: Wreck;
  private lever = new THREE.Group();
  private knob: THREE.Mesh;
  private knobGlow = glow(0xff7a5c, 1.1, 0);
  private held: { s: THREE.Group; a: number; r: number; arrive: number; c: number }[] = [];
  private flash: HTMLDivElement;
  private tapRing = floorRing(0xffffff, 1, 0.05);
  private core = new THREE.Vector3(X(SHIP.core.x), 0.95, Z(SHIP.core.y));

  constructor(parent: HTMLElement, x: number, y: number) {
    super(parent, x, y, true);
    const s = this.scene;
    space(s);
    this.w = buildWreck();
    s.add(this.w.group);
    shipLights(s, this.w);
    // The jump lever, bolted to the floor beside the Core.
    const lx = X(958), lz = Z(780);
    s.add(mesh(new THREE.BoxGeometry(0.5, 0.24, 0.7), toon(PAL.metalDark), lx, 0.12, lz));
    s.add(mesh(new THREE.BoxGeometry(0.12, 0.06, 0.5), toon(0x2a2236), lx, 0.25, lz));
    this.lever.position.set(lx, 0.26, lz);
    this.lever.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 10), toon(PAL.metal), 0, 0.5, 0));
    this.knob = mesh(new THREE.SphereGeometry(0.16, 16, 12), toon(0xd24b3a, 0xd24b3a, 0), 0, 1.02, 0);
    this.lever.add(this.knob);
    this.knobGlow.position.set(0, 1.02, 0);
    this.lever.add(this.knobGlow);
    s.add(this.lever, this.tapRing);
    for (let i = 0; i < POWER.length; i++) {
      const sp = marble(POWER[i]);
      s.add(sp);
      this.held.push({ s: sp, a: i * 2.4, r: 0.5 + (i % 3) * 0.08, arrive: [0.6, 1.4, 2.2, 4.8, 5.4, 5.9, 6.4, 6.8, 7.3][i], c: POWER[i] });
    }
    // Close over the Core, tilted a little so the power line runs off the top.
    this.camera.fov = 40;
    this.camera.position.set(X(905), 9.2, Z(772) + 4.2);
    this.camera.lookAt(X(905), 0.3, Z(724));
    this.flash = document.createElement("div");
    this.flash.className = "pflash";
    this.ui.appendChild(this.flash);
  }

  update(t: number, tl: number, dt: number) {
    const w = this.w;
    // Beads arrive from the edges and orbit inside the Core until a surge takes them.
    const surges = [3.0, 7.2];
    let surge = -1;
    for (const s of surges) if (tl >= s && tl < s + 1.1) surge = (tl - s) / 1.1;
    let count = 0;
    this.held.forEach((b, i) => {
      const spentAt = surges.find((s) => b.arrive < s) ?? 99;
      const k = (tl - b.arrive) / 0.6;
      if (k < 0 || tl > spentAt + 0.25 || tl > 9.8) { b.s.visible = false; return; }
      const a = b.a + t * (2 + (i % 2)), r = b.r * (1 - smooth((tl - spentAt) / 0.25));
      // A halo just above the orb, so each color reads on its own.
      const orbit = this.core.clone().add(new THREE.Vector3(Math.cos(a) * r, 0.55 + Math.sin(a * 1.3) * 0.08, Math.sin(a) * r));
      const from = this.core.clone().add(new THREE.Vector3(i % 2 ? -4 : 4, 1.5, (i % 3) - 1));
      b.s.position.copy(k < 1 ? from.lerp(orbit, smooth(k)) : orbit);
      b.s.visible = true;
      if (k >= 1 && tl < spentAt) count++;
    });
    const full = clamp(count / 5);

    // Tap the Core to send the surge.
    const cs = this.project(this.core);
    let fingerOn = false, fx = cs.x, fy = cs.y, press = 0;
    for (const s of surges) if (tl > s - 0.45 && tl < s + 0.25) { fingerOn = true; press = Math.max(0, 1 - Math.abs(tl - s) / 0.15); }
    const tk = surges.map((s) => (tl - s) / 0.7).find((k) => k > 0 && k < 1);
    this.tapRing.visible = tk !== undefined;
    if (tk !== undefined) {
      this.tapRing.position.set(this.core.x, 0.62, this.core.z);
      this.tapRing.scale.setScalar(0.8 + tk * 1.4);
      (this.tapRing.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - tk);
    }
    // The surge runs up the power line and off the top of the screen.
    const rd = w.railDot;
    (rd.material as THREE.SpriteMaterial).opacity = surge >= 0 ? 1 : 0;
    rd.position.z = Z(lerp(SHIP.railBottom, SHIP.railTop, smooth(surge)));
    rd.scale.setScalar(1.6 + Math.sin(t * 30) * 0.1);
    w.lights.core.intensity = 3 + full * 9 + (surge >= 0 && surge < 0.3 ? 12 : 0);
    (w.coreGlow.material as THREE.SpriteMaterial).opacity = 0.5 + full * 0.4;
    w.coreGlow.scale.setScalar(2.4 + full * 1.6);
    w.coreOrb.scale.setScalar(0.9 + full * 0.18);

    // Gauge full: the lever wakes up. Pull it down to jump.
    const ready = tl >= 8.0 && tl < 10.4;
    const pull = tl < 8.9 ? 0 : tl < 9.6 ? smooth((tl - 8.9) / 0.7) : tl < 10.6 ? 1 : 1 - smooth((tl - 10.6) / 0.6);
    this.lever.rotation.x = lerp(-0.55, 0.75, pull);
    const kmat = this.knob.material as THREE.MeshToonMaterial;
    kmat.emissiveIntensity = ready ? 0.5 + Math.sin(t * 7) * 0.3 : 0;
    (this.knobGlow.material as THREE.SpriteMaterial).opacity = ready ? 0.7 + Math.sin(t * 7) * 0.2 : 0;
    if (tl > 8.6 && tl < 9.7) {
      fingerOn = true;
      const kn = this.project(this.knob.getWorldPosition(new THREE.Vector3()));
      fx = kn.x; fy = kn.y; press = 1;
    }
    this.touch(fingerOn, fx, fy, press);
    // Jump: a white flash and the stars streak.
    const j = tl - 9.6;
    this.flash.style.opacity = j > 0 && j < 0.9 ? String(j < 0.12 ? j / 0.12 : 1 - (j - 0.12) / 0.78) : "0";
    w.crankWheel.rotation.y += 0.3 * dt;
    w.flames.forEach((f, i) => { f.scale.set(1, 1, 0.85 + Math.sin(t * 20 + i * 3) * 0.12 + (j > 0 && j < 1 ? 0.8 : 0)); });
  }
}

const hex = (c: number) => `#${c.toString(16).padStart(6, "0")}`;

// ------------------------------------------------------------------ the three together

export class PhonesView {
  el: HTMLDivElement;
  private phones: Phone[];

  constructor(stage: HTMLElement) {
    this.el = document.createElement("div");
    this.el.className = "phones";
    stage.appendChild(this.el);
    const gap = 96, total = 3 * (PW + 28) + 2 * gap, x0 = (1920 - total) / 2, y0 = (1080 - (PH + 28)) / 2;
    this.phones = [
      new MapPhone(this.el, x0, y0),
      new GunPhone(this.el, x0 + (PW + 28 + gap), y0),
      new CorePhone(this.el, x0 + 2 * (PW + 28 + gap), y0),
    ];
  }

  fit(pr: number) { for (const p of this.phones) p.fit(pr); }

  frame(t: number, dt: number) { for (const p of this.phones) p.frame(t, dt); }

  /** Step the simulation without drawing (for ?t= previews). */
  step(t: number, dt: number) { for (const p of this.phones) p.update(t, t % LOOP, dt); }

  dispose() {
    for (const p of this.phones) { p.renderer.setAnimationLoop(null); p.renderer.dispose(); }
    this.el.remove();
  }
}
