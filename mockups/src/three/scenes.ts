// The 3D views: the TV moment (driven by the shared story, like the phones) and a crew lineup
// showing the one-body-plus-accessories approach to customization.
import * as THREE from "three";
import { space, moon } from "./env";
import { Accessory, Bean, mesh, PAL, toon, X, Z } from "./kit";
import { BITE, flashAt, gaugeAt, GNAW, LOOP, readyAt, smooth, timerAt } from "./story";
import { World } from "./world";

export { space };

export interface View {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  update(t: number, dt: number): void;
  devour: boolean;
}

// ------------------------------------------------------------------------------- TV

export class TVView implements View {
  camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 400);
  devour = true;
  world = new World();
  scene = this.world.scene;
  private moonMesh: THREE.Mesh;
  private camTarget = new THREE.Vector3(0, 0, 1.4);
  hud: Hud;

  constructor(hud: Hud) {
    this.hud = hud;
    this.moonMesh = moon();
    this.moonMesh.position.set(40, -44, 10);
    this.scene.add(this.moonMesh);
    // The moon gets its own key light from the upper left so it reads as a lit sphere.
    const moonKey = new THREE.PointLight(0xfff1d6, 9000, 0, 2);
    moonKey.position.set(-10, 10, -30);
    this.scene.add(moonKey);
    this.placeCamera(0, undefined, true);
  }

  private placeCamera(push: number, focus?: THREE.Vector3, snap = false) {
    const base = new THREE.Vector3(0.6, 0, 1.9);
    const tgt = focus ? base.clone().lerp(focus, push * 0.18) : base;
    this.camTarget.lerp(tgt, snap ? 1 : 0.06);
    const dist = 31 - push * 2;
    const pitch = THREE.MathUtils.degToRad(56);
    this.camera.position.set(this.camTarget.x, this.camTarget.y + Math.sin(pitch) * dist, this.camTarget.z + Math.cos(pitch) * dist);
    this.camera.lookAt(this.camTarget);
  }

  update(t: number, dt: number) {
    const tl = this.world.storyTime ?? t % LOOP;
    this.world.update(t, dt);
    for (const [i, p] of this.world.stars.entries()) {
      const pos = p.geometry.attributes.position as THREE.BufferAttribute;
      const sp = p.userData.spread as number;
      // Stars stream past; on the jump they rush.
      const rush = 1 + flashAt(tl) * 30;
      for (let k = 0; k < pos.count; k++) {
        let z = pos.getZ(k) + dt * [2.2, 1.6, 1.0][i] * (sp / 70) * rush;
        if (z > sp / 2) z -= sp;
        pos.setZ(k, z);
      }
      pos.needsUpdate = true;
    }
    this.moonMesh.rotation.y = t * 0.01;
    // Camera leans toward the bite while it's happening.
    const push = tl < GNAW.lunge ? 0 : tl < GNAW.bite + 0.6 ? smooth((tl - GNAW.lunge) / 1.3) : tl < GNAW.knocked + 0.6 ? 1 : 1 - smooth((tl - GNAW.knocked - 0.6) / 2);
    this.placeCamera(push * 0.8, new THREE.Vector3(X(BITE.x), 0, Z(BITE.y)));
    this.camera.position.x += Math.sin(t * 0.21) * 0.25;
    this.hud.update(tl);
  }
}

// ------------------------------------------------------------------------------- Crew lineup

const CREW: [number, Accessory, number][] = [
  // Player palette: kept clear of the power colors (gold, teal, green, orange, sky blue, white)
  // and of the Devourer's purple.
  [0xc8303a, "antenna", 0xffd27a], [0xff6fae, "scarf", 0xf6ecd2], [0x2f4fd8, "beanie", 0xf6ecd2], [0x8a5a3c, "propeller", 0x2f4fd8],
  [0x7d8796, "sprout", 0], [0x34353c, "bow", 0xff6fae], [0xa39a6b, "headphones", 0x2c2a33], [0x3d5a80, "goggles", 0xf6ecd2],
];

export class CrewView implements View {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(28, 16 / 9, 0.5, 400);
  devour = false;
  private beans: Bean[] = [];

  constructor() {
    const s = this.scene;
    space(s);
    s.add(new THREE.HemisphereLight(0x5a5478, 0x0c0b14, 0.8));
    const deck = mesh(new THREE.CylinderGeometry(6.2, 6.5, 0.5, 64), toon(PAL.hull), 0, -0.25, 0);
    s.add(deck);
    const lamp = new THREE.SpotLight(0xffd49a, 300, 0, 0.62, 0.5, 2);
    lamp.position.set(0, 11, 4);
    lamp.target.position.set(0, 0, 0);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(2048, 2048);
    lamp.shadow.bias = -0.001;
    s.add(lamp, lamp.target);
    const rim = new THREE.DirectionalLight(0x8fa0ff, 0.8);
    rim.position.set(-6, 5, -8);
    s.add(rim);
    CREW.forEach(([c, acc, ac], i) => {
      const b = new Bean(c, acc, ac || c, c);
      const k = (i - 3.5) / 3.5;
      b.root.position.set(k * 4.4, 0.08, -Math.cos(k * 1.2) * 1.4 + 1.4);
      b.faceYaw(0);
      s.add(b.root);
      s.add(mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.08, 32), toon(i % 3 ? PAL.floor : PAL.floorAlt), b.root.position.x, 0.04, b.root.position.z));
      this.beans.push(b);
    });
    this.camera.position.set(0, 4.6, 13.4);
    this.camera.lookAt(0, 0.8, 0.8);
  }

  update(t: number, dt: number) {
    this.beans.forEach((b, i) => {
      const ph = (t * 0.6 + i * 0.37) % 4;
      b.hop = ph < 0.35 ? Math.sin((ph / 0.35) * Math.PI) * 0.35 : 0;
      b.faceYaw(Math.sin(t * 0.5 + i) * 0.5);
      b.update(t, dt);
    });
    this.camera.position.x = Math.sin(t * 0.2) * 1.2;
    this.camera.lookAt(0, 0.9, 0.6);
  }
}

// ------------------------------------------------------------------------------- HUD (DOM)

export class Hud {
  el: HTMLDivElement;
  private ring: HTMLDivElement;
  private bar: HTMLDivElement;
  private flash: HTMLDivElement;

  constructor(parent: HTMLElement) {
    const el = document.createElement("div");
    el.className = "hud";
    // Only three things: how close the Devourer is, how full the jump drive is, and how to join.
    el.innerHTML = `
      <div class="plate">
        <div class="timer"><i></i></div>
        <div class="track"><div class="fill"></div><div class="jump"></div></div>
      </div>
      <div class="join"><div class="qr">${qr()}</div><div class="code">K7QX</div></div>
      <div class="jflash"></div>`;
    parent.appendChild(el);
    this.el = el;
    this.ring = el.querySelector(".timer") as HTMLDivElement;
    this.bar = el.querySelector(".fill") as HTMLDivElement;
    this.flash = el.querySelector(".jflash") as HTMLDivElement;
  }

  update(tl: number) {
    this.ring.style.background = `conic-gradient(#b07cff 0 ${timerAt(tl) * 360}deg, rgba(0,0,0,.45) 0)`;
    this.bar.style.width = `${gaugeAt(tl) * 100}%`;
    this.el.classList.toggle("ready", readyAt(tl));
    // The room code shows only between stops (here: after the jump), never during one.
    this.el.classList.toggle("joining", tl > 11.1);
    this.flash.style.opacity = String(flashAt(tl) * 0.85);
  }
}

/** A QR-style join square (placeholder pattern: finder squares plus a fixed scatter). */
export function qr(n = 21) {
  let r = 7, cells = "";
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  const finder = (x: number, y: number) => {
    for (const [ox, oy] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
      const dx = x - ox, dy = y - oy;
      if (dx >= 0 && dx < 7 && dy >= 0 && dy < 7) return dx === 0 || dy === 0 || dx === 6 || dy === 6 || (dx > 1 && dx < 5 && dy > 1 && dy < 5) ? 1 : 0;
    }
    return -1;
  };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const f = finder(x, y);
    if (f === 1 || (f === -1 && rnd() > 0.52)) cells += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
  }
  return `<svg viewBox="-1 -1 ${n + 2} ${n + 2}" shape-rendering="crispEdges"><rect x="-1" y="-1" width="${n + 2}" height="${n + 2}" fill="#f6ecd2"/><g fill="#16120e">${cells}</g></svg>`;
}
