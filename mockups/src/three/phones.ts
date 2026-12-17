// Three phones, each its own small renderer looking at its own copy of the same world (story.ts),
// so the TV and every phone always agree:
//  - Mia: her ship map. She taps the gun stool, runs there, and her phone becomes the gun-cam
//    while she's seated; she taps Leave, taps the crates, and walks back.
//  - Dad: the helm, seen from behind the ship. Drag to steer.
//  - Grandma: the Core station. Drag the needle back into the green, tap the Core to send a surge,
//    pull the lever to jump.
// No numbers anywhere: just the Devourer timer and the jump gauge at the top of every phone.
import * as THREE from "three";
import { SHIP } from "../ship";
import { InkPipeline } from "./ink";
import { glow, onLayer1, X, Z } from "./kit";
import { CORE_POS } from "./power";
import {
  along, BEADS, CRATES_SPOT, firingAt, flashAt, gaugeAt, GNAW, JUMP, LOOP, MIA, MIA_ROUTE, readyAt, smooth, STOOL,
  SURGES, timerAt,
} from "./story";
import { GAUGE } from "./wreck";
import { CREW_COLORS, World } from "./world";

export const PW = 404, PH = 876; // screen size in stage pixels (about 19.5:9)
const hex = (c: number) => `#${c.toString(16).padStart(6, "0")}`;

/** A floor ring on layer 1 (no ink), for taps and "you" markers. */
function floorRing(color: number, r: number, width = 0.08) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r - width, r, 48), new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  return onLayer1(m);
}

// ------------------------------------------------------------------ one phone

abstract class Phone {
  world = new World({ ambient: 0.85 });
  camera = new THREE.PerspectiveCamera(40, PW / PH, 0.5, 300);
  renderer: THREE.WebGLRenderer;
  ink: InkPipeline;
  el: HTMLDivElement;
  ui: HTMLDivElement;
  protected leave: HTMLDivElement;
  private fill: HTMLDivElement;
  private ring: HTMLDivElement;
  private finger: HTMLDivElement;
  private flash: HTMLDivElement;

  constructor(parent: HTMLElement, x: number, y: number) {
    this.el = document.createElement("div");
    this.el.className = "phone";
    this.el.style.left = `${x}px`; this.el.style.top = `${y}px`;
    this.el.innerHTML = `<div class="screen"><div class="pui">
      <div class="leave"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="#e8dcc0" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
      <div class="pstat"><div class="ptimer"><i></i></div><div class="ptrack"><div class="pfill"></div><div class="pjump"></div></div></div>
      <div class="pflash"></div><div class="finger"></div></div></div><div class="speaker"></div>`;
    parent.appendChild(this.el);
    const screen = this.el.querySelector(".screen") as HTMLDivElement;
    this.ui = this.el.querySelector(".pui") as HTMLDivElement;
    this.leave = this.el.querySelector(".leave") as HTMLDivElement;
    this.fill = this.el.querySelector(".pfill") as HTMLDivElement;
    this.ring = this.el.querySelector(".ptimer") as HTMLDivElement;
    this.finger = this.el.querySelector(".finger") as HTMLDivElement;
    this.flash = this.el.querySelector(".pflash") as HTMLDivElement;
    this.renderer = new THREE.WebGLRenderer({ antialias: false });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    screen.prepend(this.renderer.domElement);
    this.ink = new InkPipeline(this.renderer, { devour: false });
  }

  fit(pr: number) {
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(PW, PH, false);
    this.world.scene.traverse((o) => { if (o instanceof THREE.Points) (o.material as THREE.PointsMaterial).size = (o.userData.base as number) * pr; });
    const v = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.ink.setSize(v.x, v.y);
    // Phone screens are small and held close: lines a touch finer than on the TV.
    this.ink.uniforms.scale.value = Math.max(1, v.y / 1400) * 1.05;
  }

  /** Where a 3D point lands on this phone's screen, in screen pixels. */
  project(p: THREE.Vector3) {
    this.camera.updateMatrixWorld();
    const v = p.clone().project(this.camera);
    return { x: (v.x + 1) / 2 * PW, y: (1 - v.y) / 2 * PH, off: v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1 };
  }

  /** The hint finger: shown while touching, with an optional press. */
  touch(on: boolean, x = 0, y = 0, press = 0) {
    this.finger.style.opacity = on ? "1" : "0";
    this.finger.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${1 - press * 0.14})`;
  }

  step(t: number, dt: number) {
    this.world.update(t, dt);
    this.update(t, t % LOOP, dt);
  }

  frame(t: number, dt: number) {
    const tl = t % LOOP;
    this.fill.style.width = `${gaugeAt(tl) * 100}%`;
    this.ui.classList.toggle("ready", readyAt(tl));
    this.ring.style.background = `conic-gradient(#b07cff 0 ${timerAt(tl) * 360}deg, rgba(0,0,0,.45) 0)`;
    this.flash.style.opacity = String(flashAt(tl) * 0.9);
    this.step(t, dt);
    this.ink.render(this.world.scene, this.camera, t);
  }

  abstract update(t: number, tl: number, dt: number): void;
}

// ------------------------------------------------------------------ Mia: map, then gun-cam

class MiaPhone extends Phone {
  private you = floorRing(CREW_COLORS.mia, 0.95, 0.1);
  private tapRing = floorRing(0xffffff, 1, 0.07);
  private trail: THREE.Sprite[] = [];
  private alert: HTMLDivElement;
  private reticle: HTMLDivElement;
  private hold: SVGCircleElement;
  private ret = { x: PW / 2, y: PH * 0.42 };
  private fade: HTMLDivElement;

  constructor(parent: HTMLElement, x: number, y: number) {
    super(parent, x, y);
    const s = this.world.scene;
    s.add(this.you, this.tapRing);
    for (let i = 0; i < 12; i++) { const d = glow(CREW_COLORS.mia, 0.34, 0); this.trail.push(d); s.add(d); }
    this.alert = document.createElement("div");
    this.alert.className = "palert";
    this.alert.innerHTML = `<svg viewBox="0 0 40 40"><ellipse cx="20" cy="22" rx="9" ry="7" fill="#40374f" stroke="#16120e" stroke-width="2"/>
      <path d="M12 19l-6-4M12 23l-7 0M12 27l-6 4M28 19l6-4M28 23l7 0M28 27l6 4" stroke="#16120e" stroke-width="2.4" stroke-linecap="round"/>
      <circle cx="16.5" cy="20" r="1.8" fill="#fff0a0"/><circle cx="23.5" cy="20" r="1.8" fill="#fff0a0"/></svg>`;
    this.reticle = document.createElement("div");
    this.reticle.className = "reticle";
    const c = hex(CREW_COLORS.mia);
    this.reticle.innerHTML = `<svg viewBox="-60 -60 120 120"><circle r="34" fill="none" stroke="${c}" stroke-width="5"/>
      <path d="M0 -50V-24M0 24V50M-50 0H-24M24 0H50" stroke="${c}" stroke-width="5" stroke-linecap="round"/>
      <circle class="hold" r="44" fill="none" stroke="#f6ecd2" stroke-width="5" stroke-dasharray="0 999" transform="rotate(-90)"/>
      <circle r="4" fill="${c}"/></svg>`;
    this.fade = document.createElement("div");
    this.fade.className = "pfade";
    this.ui.prepend(this.reticle, this.alert, this.fade);
    this.hold = this.reticle.querySelector(".hold") as unknown as SVGCircleElement;
  }

  update(t: number, tl: number) {
    const gunMode = tl >= MIA.seated - 0.05 && tl < MIA.leave + 0.15;
    // A short dip to dark when the phone switches between map and station.
    const sw = Math.min(Math.abs(tl - (MIA.seated - 0.05)), Math.abs(tl - (MIA.leave + 0.15)));
    this.fade.style.opacity = String(sw < 0.12 ? 1 - sw / 0.12 : 0);
    this.leave.style.display = gunMode ? "" : "none";
    this.reticle.style.display = gunMode ? "" : "none";
    this.you.visible = !gunMode;
    if (gunMode) this.gunCam(tl); else this.mapCam(t, tl);
  }

  private mapCam(t: number, tl: number) {
    // The whole ship plus the space on its left where the gnawer comes from.
    this.camera.fov = 34;
    this.camera.position.set(X(830), 34, Z(540) + 8.4);
    this.camera.lookAt(X(830), 0, Z(540) + 0.6);
    this.camera.updateProjectionMatrix();
    const m = this.world.mia.root.position;
    this.you.position.set(m.x, 0.06, m.z);
    this.you.scale.setScalar(1 + Math.sin(t * 5) * 0.06);

    // Taps: the gun stool on the way out, the crates on the way back.
    const taps = [{ at: MIA.tap, p: STOOL }, { at: MIA.stand, p: CRATES_SPOT }];
    let fingerOn = false, ringOn = false;
    for (const tp of taps) {
      const s = this.project(new THREE.Vector3(X(tp.p.x), 0.5, Z(tp.p.y)));
      if (tl > tp.at - 0.35 && tl < tp.at + 0.25) { fingerOn = true; this.touch(true, s.x, s.y, Math.max(0, 1 - Math.abs(tl - tp.at) / 0.15)); }
      const k = (tl - tp.at) / 0.8;
      if (k > 0 && k < 1) {
        ringOn = true;
        this.tapRing.position.set(X(tp.p.x), 0.08, Z(tp.p.y));
        this.tapRing.scale.setScalar(0.3 + k * 1.1);
        (this.tapRing.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k);
      }
    }
    this.tapRing.visible = ringOn;
    if (!fingerOn) this.touch(false);
    // Dotted route, eaten as she walks.
    const out = tl > MIA.tap && tl < MIA.sit, back = tl > MIA.stand && tl < MIA.home;
    const k = out ? smooth((tl - MIA.run) / (MIA.sit - MIA.run)) : back ? 1 - smooth((tl - MIA.back) / (MIA.home - MIA.back)) : 0;
    this.trail.forEach((d, i) => {
      const u = (i + 1) / (this.trail.length + 1);
      const q = along(MIA_ROUTE, u);
      d.position.set(X(q.x), 0.12, Z(q.y));
      const show = (out && u > k) || (back && u < k);
      (d.material as THREE.SpriteMaterial).opacity = show ? 0.9 : 0;
    });
    // Alert bubble, held up and to the side so it never covers the gnawer.
    const on = tl > GNAW.lunge && tl < GNAW.knocked;
    this.alert.style.display = on ? "" : "none";
    if (on) {
      const g = this.world.gn.root.position;
      // Beside the leech, on the ship's side of it, and always fully on screen.
      const a = this.project(new THREE.Vector3(g.x + 1.2, 0.4, g.z - 1.0));
      a.x = Math.max(48, Math.min(PW - 48, a.x)); a.y = Math.max(150, Math.min(PH - 40, a.y));
      this.alert.style.transform = `translate(${a.x}px, ${a.y}px) translate(-50%, -100%) scale(${1 + Math.max(0, Math.sin(t * 5)) * 0.08})`;
    }
  }

  private gunCam(tl: number) {
    this.alert.style.display = "none";
    for (const d of this.trail) (d.material as THREE.SpriteMaterial).opacity = 0;
    this.tapRing.visible = false;
    // High over the turret's shoulder, looking down along the barrel, so the lit hull sits
    // behind whatever it's aiming at.
    const gun = new THREE.Vector3(X(SHIP.gun.x), 1.57, Z(SHIP.gun.y));
    const yaw = this.world.gunYaw;
    const dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    this.camera.fov = 46;
    const gp = this.world.gn.root.position;
    this.camera.position.copy(gun).addScaledVector(dir, -0.2).add(new THREE.Vector3(0, 2.5, 0));
    this.camera.lookAt(gun.clone().lerp(new THREE.Vector3(gp.x, 0.2, gp.z), 0.9));
    this.camera.updateProjectionMatrix();
    const target = this.project(this.world.head());
    const aim = tl < GNAW.knocked ? target : { x: PW / 2, y: PH * 0.42 };
    this.ret.x += (aim.x - this.ret.x) * 0.25;
    this.ret.y += (aim.y - this.ret.y) * 0.25;
    this.reticle.style.transform = `translate(${this.ret.x}px, ${this.ret.y}px) translate(-50%, -50%)`;
    const holdK = firingAt(tl) ? Math.min(1, (tl - MIA.fireFrom) / 0.35) : 0;
    this.hold.setAttribute("stroke-dasharray", `${holdK * 276} 999`);
    if (tl > MIA.leave - 0.3) {
      this.touch(true, 48, 82, Math.max(0, 1 - Math.abs(tl - MIA.leave) / 0.15)); // taps Leave
    } else {
      // Drag low on the screen like a trackpad; holding fires.
      this.touch(tl < GNAW.knocked + 0.2, PW / 2 + (this.ret.x - PW / 2) * 0.6, PH * 0.76 + (this.ret.y - PH * 0.42) * 0.4, firingAt(tl) ? 1 : 0);
    }
  }
}

// ------------------------------------------------------------------ Dad: the helm

class HelmPhone extends Phone {
  private arrow: HTMLDivElement;

  constructor(parent: HTMLElement, x: number, y: number) {
    super(parent, x, y);
    // From behind and above the ship, looking ahead.
    this.camera.fov = 48;
    this.camera.position.set(X(870), 15, Z(760));
    this.camera.lookAt(X(860), 0, Z(170));
    this.arrow = document.createElement("div");
    this.arrow.className = "parrow";
    this.arrow.innerHTML = `<svg viewBox="-20 -20 40 40"><path d="M0 -15L13 9L0 3L-13 9Z" fill="#ff6b4a" stroke="#16120e" stroke-width="2.5" stroke-linejoin="round"/></svg>`;
    this.ui.prepend(this.arrow);
  }

  update(t: number, tl: number) {
    // Gentle steering drags.
    this.touch(true, PW / 2 + Math.sin(t * 0.9) * 60, PH * 0.72 + Math.cos(t * 0.7) * 26, 0);
    // Edge arrow toward the gnawer while it's off screen.
    const g = this.project(this.world.gn.root.position.clone().add(new THREE.Vector3(0, 0.4, 0)));
    const off = g.off || g.x < 20 || g.x > PW - 20 || g.y < 120;
    this.arrow.style.display = off && tl < GNAW.knocked ? "" : "none";
    if (off) {
      const cx = PW / 2, cy = PH / 2, a = Math.atan2(g.y - cy, g.x - cx);
      const ex = Math.max(34, Math.min(PW - 34, cx + Math.cos(a) * 400)), ey = Math.max(140, Math.min(PH - 40, cy + Math.sin(a) * 400));
      this.arrow.style.transform = `translate(${ex}px, ${ey}px) translate(-50%, -50%) rotate(${a + Math.PI / 2}rad) scale(${1 + Math.max(0, Math.sin(t * 6)) * 0.12})`;
    }
  }
}

// ------------------------------------------------------------------ Grandma: the Core station

class CorePhone extends Phone {
  private tapRing = floorRing(0xffffff, 1, 0.05);

  constructor(parent: HTMLElement, x: number, y: number) {
    super(parent, x, y);
    this.world.scene.add(this.tapRing);
    // Her station seen from the port side, turned to fit the phone: the Core at the top, the crank
    // at the bottom, the needle gauge on the left and the jump lever on the right.
    this.camera.fov = 44;
    this.camera.position.set(X(806) - 4.9, 8.4, Z(788));
    this.camera.lookAt(X(812), 0.3, Z(788));
  }

  update(_t: number, tl: number) {
    let on = false, fx = 0, fy = 0, press = 0;
    // Drag the needle back into the green each time it drifts (that's what makes Tune power).
    for (const b of BEADS) {
      if (b.kind !== "tune") continue;
      const k = (tl - (b.at - 0.45)) / 0.45;
      if (k > 0 && k < 1.1) {
        const dial = new THREE.Vector3(X(GAUGE.x), 1.0, Z(GAUGE.y));
        const from = this.project(dial.clone().add(new THREE.Vector3(0.3, 0, -0.1)));
        const to = this.project(dial.clone().add(new THREE.Vector3(0, 0, -0.32)));
        const u = smooth(Math.min(1, k));
        on = true; fx = from.x + (to.x - from.x) * u; fy = from.y + (to.y - from.y) * u; press = 1;
      }
    }
    // Tap the Core to send a surge.
    for (const s of SURGES) if (tl > s - 0.35 && tl < s + 0.25) {
      const c = this.project(CORE_POS);
      on = true; fx = c.x; fy = c.y; press = Math.max(0, 1 - Math.abs(tl - s) / 0.15);
    }
    const tk = SURGES.map((s) => (tl - s) / 0.7).find((k) => k > 0 && k < 1);
    this.tapRing.visible = tk !== undefined;
    if (tk !== undefined) {
      this.tapRing.position.set(CORE_POS.x, 0.62, CORE_POS.z);
      this.tapRing.scale.setScalar(0.8 + tk * 1.4);
      (this.tapRing.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - tk);
    }
    // Pull the lever: the finger rides the knob.
    if (tl > JUMP.pullFrom - 0.3 && tl < JUMP.pullTo + 0.1) {
      const k = this.project(this.world.w.knob.getWorldPosition(new THREE.Vector3()));
      on = true; fx = k.x; fy = k.y; press = 1;
    }
    this.touch(on, fx, fy, press);
  }
}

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
      new MiaPhone(this.el, x0, y0),
      new HelmPhone(this.el, x0 + (PW + 28 + gap), y0),
      new CorePhone(this.el, x0 + 2 * (PW + 28 + gap), y0),
    ];
  }

  fit(pr: number) { for (const p of this.phones) p.fit(pr); }

  frame(t: number, dt: number) { for (const p of this.phones) p.frame(t, dt); }

  /** Step the simulation without drawing (for ?t= previews). */
  step(t: number, dt: number) { for (const p of this.phones) p.step(t, dt); }

  dispose() {
    for (const p of this.phones) p.renderer.dispose();
    this.el.remove();
  }
}
