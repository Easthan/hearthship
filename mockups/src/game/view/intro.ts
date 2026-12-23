// The story: short scenes drawn with the game's own inked 3D, with a caption line each.
//   "title"  ~9 s, when the game opens: a little ship heading for a far pink world, the dark behind.
//   "story"  ~22 s, after everyone has picked a character, starring the crew they picked:
//            the dream -> the dark -> the old ship -> its fire -> off you go.
// and the scenes along the way (docs/story.md): the port, the dream again, the Moth, home, one spark,
// another ship.
// Holding the button (or Space) skips any of them. main.ts owns when they run; while one does, the
// rules stand still. Captions are plain and few (docs/redesign.md, "Making sense of it").
//
// The dream, the dark and the title are drawn in scenes of their own; the ship shots borrow the
// game's scene (the real ship this run has) with a camera of their own.
import * as THREE from "three";
import { glow, lit, mesh, onLayer1, toon } from "../../three/kit";
import { SHIP_CENTER, nearestWalkable } from "../sim/grid.ts";
import type { GameState, Moth } from "../sim/types.ts";
import { biomeLook } from "./biomes.ts";
import { looksOf } from "./cast.ts";
import type { Fx } from "./fx.ts";
import { MothView } from "./moth.ts";
import { Person } from "./person.ts";
import { P, clamp, picture, smooth, svgTexture } from "./common";
import { Planet, planetSpec } from "./planets.ts";
import { Hearth, SPOTS } from "./ship";
import { Sky } from "./sky";

export type SceneKind = "port" | "dream" | "moth" | "home" | "lost" | "again";
export type IntroKind = "title" | "story" | SceneKind;

interface Shot {
  secs: number;
  text: string;
  /** Which scene: the far-off ship, the home hill, or the game's own ship. */
  where: "space" | "hill" | "ship" | "ember";
  /** k 0..1 through the shot, dt seconds. */
  play: (k: number, t: number, dt: number) => void;
}

/** What to draw this frame. `devour`/`dir`: the ink pass's dark edge (0 = none). */
export interface IntroFrame { scene: THREE.Scene; camera: THREE.PerspectiveCamera; devour: number; dir: THREE.Vector2 }

const CSS = `
.intro { position: absolute; inset: 0; pointer-events: none; color: #f6ecd2; opacity: 0; transition: opacity .35s; }
.intro.on { opacity: 1; }
body.manual .intro { transition: none; }
.intro .bars::before, .intro .bars::after { content: ""; position: absolute; left: 0; right: 0; height: 92px; background: #050408; }
.intro .bars::before { top: 0; } .intro .bars::after { bottom: 0; height: 190px; }
.intro .cap { position: absolute; left: 0; right: 0; bottom: 58px; text-align: center; font: 400 64px "IM Fell English SC", serif; text-shadow: 0 4px 0 rgba(0,0,0,.6); }
.intro .big { position: absolute; left: 120px; top: 270px; font: 400 190px "IM Fell English SC", serif; letter-spacing: 4px;
  text-shadow: 0 10px 0 rgba(0,0,0,.45), 0 0 60px rgba(255,190,150,.45); }
.intro .black { position: absolute; inset: 0; background: #050408; }
.intro .skip { position: absolute; right: 44px; bottom: 34px; display: flex; align-items: center; gap: 14px; font: 600 26px Fredoka, sans-serif; opacity: .75; }
.intro .skip svg { width: 52px; height: 52px; }`;

/** The old ship standing on the ground, nose up, with a lit doorway and a ramp toward us. */
function standingShip(scale: number) {
  const g = new THREE.Group(), ship = sideShip();
  ship.g.rotation.z = Math.PI / 2;
  ship.flame.visible = false;
  const frame = mesh(new THREE.CapsuleGeometry(0.44, 0.5, 6, 24), toon(0xb9822f), 0, -1.62, 0.86);
  frame.scale.z = 0.35;
  const door = mesh(new THREE.CapsuleGeometry(0.34, 0.5, 6, 24), lit(0xffcf7a), 0, -1.62, 0.93);
  door.scale.z = 0.35;
  const ramp = mesh(new THREE.BoxGeometry(0.8, 0.07, 1.7), toon(0x8a6a4a), 0, -2.44, 1.75);
  ramp.rotation.x = 0.36;
  const light = glow(0xffb860, 3.4, 0.6);
  light.position.set(0, -1.6, 1.5);
  g.add(ship.g, frame, door, ramp, light);
  g.scale.setScalar(scale);
  return { g, light, ramp };
}

/** The Hearth itself, off the ship, in its bowl. */
function campfire() {
  const g = new THREE.Group();
  const bowl = mesh(new THREE.CylinderGeometry(0.5, 0.34, 0.26, 24), toon(0x4a4452), 0, 0.13, 0);
  g.add(bowl);
  const fire = new Hearth();
  fire.lean = 0;
  fire.root.position.y = 0.24;
  g.add(fire.root);
  const halo = glow(0xff9a4a, 6, 0.7), lamp = new THREE.PointLight(0xff9a50, 30, 16, 1.7);
  halo.position.set(0, 0.8, 0.4); lamp.position.set(0, 1.4, 0.6);
  g.add(halo, lamp);
  const update = (t: number) => {
    fire.update(0.62, 0, t, 1 / 60);
    lamp.intensity = 28 + Math.sin(t * 11) * 4 + Math.sin(t * 23) * 2;
  };
  return { g, update };
}

/** The dark coming up behind the hill: a boiling violet-edged wall (the Devourer, seen side-on). */
function darkWall() {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uRise: { value: 0 }, uTime: { value: 0 } },
    vertexShader: `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vP; uniform float uRise; uniform float uTime;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y); }
      float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a*vn(p); p *= 2.03; a *= .5; } return s; }
      void main() {
        float edge = uRise + (fbm(vec2(vP.x * .13, uTime * .16)) - .5) * 9. + sin(vP.x * .3 + uTime * .7) * .6 + abs(vP.x) * .05;
        float d = edge - vP.y;
        float curl = smoothstep(.56, .8, fbm(vec2(vP.x * .42, vP.y * .3 - uTime * .55))) * smoothstep(-5.5, 0., d);
        if (d < -6.) discard;
        float churn = fbm(vP * .16 + vec2(uTime * .12, -uTime * .1));
        vec3 body = mix(vec3(.2,.08,.32), vec3(.02,.01,.04), smoothstep(0., 10., d)) * (.7 + churn * .7);
        float rim = exp(-abs(d - .5) / .8);
        vec3 c = body + vec3(.62,.42,1.) * rim * .75 + vec3(.3,.15,.5) * curl * .5;
        gl_FragColor = vec4(c, max(max(smoothstep(-.8, 2.5, d), rim * .85), curl * .7));
      }`,
  });
  const m = onLayer1(new THREE.Mesh(new THREE.PlaneGeometry(150, 90), mat));
  return { m, mat };
}

function starDust(n: number, spread: number, depth: number, seed: number) {
  const pos = new Float32Array(n * 3);
  let x = seed;
  const r = () => { x = (x * 16807) % 2147483647; return x / 2147483647; };
  for (let i = 0; i < n; i++) pos.set([(r() - 0.5) * spread, (r() - 0.5) * spread * 0.62, -depth - r() * 20], i * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  return onLayer1(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xfff2d8, size: 3.4, sizeAttenuation: false, transparent: true, opacity: 0.85, depthWrite: false })));
}

/** The old ship from the side, for the title: a fat riveted hull, fins, warm portholes. Nose along +X. */
function sideShip() {
  const g = new THREE.Group();
  const prof = [[0, -2.5], [0.62, -2.42], [0.98, -1.7], [1.12, -0.4], [1.02, 0.9], [0.68, 1.9], [0.24, 2.55], [0, 2.68]].map(([r, y]) => new THREE.Vector2(r, y));
  const hull = mesh(new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(40), 40), toon(0xe9ddc2));
  hull.rotation.z = -Math.PI / 2;
  g.add(hull);
  for (const [x, r] of [[-1.5, 1.04], [0.95, 1.01]] as const) {
    const band = mesh(new THREE.TorusGeometry(r, 0.075, 8, 44), toon(0xd2693a), x, 0, 0);
    band.rotation.y = Math.PI / 2;
    g.add(band);
  }
  // Fins: up, down and toward us.
  for (const a of [0, 2.2, -2.2]) {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0); sh.lineTo(1.5, 0); sh.quadraticCurveTo(0.5, 0.35, -0.5, 1.25); sh.quadraticCurveTo(-0.55, 0.5, 0, 0);
    const fin = mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: false }), toon(0xd2693a), -2.2, 0, -0.06);
    const arm = new THREE.Group();
    fin.position.y = 0.72;
    arm.add(fin);
    arm.rotation.x = a;
    g.add(arm);
  }
  // Portholes and the cockpit's glass.
  for (const x of [-0.9, 0, 0.9]) {
    const r = 1.07 - Math.abs(x) * 0.04;
    const frame = mesh(new THREE.TorusGeometry(0.25, 0.06, 8, 24), toon(0xb9822f), x, 0.1, r);
    const pane = mesh(new THREE.CircleGeometry(0.24, 24), lit(0xffcf7a), x, 0.1, r + 0.02);
    const halo = glow(0xffb860, 1.5, 0.55);
    halo.position.set(x, 0.1, r + 0.3);
    g.add(frame, pane, halo);
  }
  const glass = mesh(new THREE.SphereGeometry(0.5, 24, 14), toon(0xbfe4ea, 0x3a6a78, 0.5), 1.62, 0.42, 0.12);
  glass.scale.set(1.2, 0.75, 1);
  g.add(glass);
  for (const z of [-0.42, 0.42]) {
    const nozzle = mesh(new THREE.CylinderGeometry(0.22, 0.36, 0.5, 18), toon(0x5a5f6e), -2.6, 0, z);
    nozzle.rotation.z = -Math.PI / 2;
    g.add(nozzle);
  }
  const flame = new THREE.Group();
  for (const [len, w, c, o] of [[3.2, 0.5, 0xff7a3a, 0.75], [2.1, 0.32, 0xffe0a0, 0.95]] as const) {
    const f = onLayer1(new THREE.Mesh(new THREE.ConeGeometry(w, len, 18, 1, true), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false })));
    f.rotation.z = Math.PI / 2;
    f.position.x = -2.8 - len / 2;
    flame.add(f);
  }
  const fg = glow(0xff9a4a, 4.2, 0.8);
  fg.position.x = -3.1;
  flame.add(fg);
  g.add(flame);
  return { g, flame };
}

const DREAM = () => new Planet(planetSpec(9001, "dream", biomeLook("glowreef")));
const ZZZ = `<svg viewBox="-60 -60 120 120"><g fill="none" stroke="#f6ecd2" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"><path d="M-40 10 H-12 L-40 38 H-12"/><path d="M0 -18 H22 L0 4 H22"/><path d="M30 -46 H48 L30 -28 H48"/></g></svg>`;

export class Intro {
  active: IntroKind | null = null;
  private t = 0;
  private i = 0;
  private hold = 0;
  private armed = false;
  private shots: Shot[] = [];
  private cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 400);
  private frameOut: IntroFrame;
  private el: HTMLDivElement;
  private cap: HTMLElement; private big: HTMLElement; private black: HTMLElement; private ring: SVGCircleElement;
  private space: { scene: THREE.Scene; ship: ReturnType<typeof sideShip>; dream: Planet; stars: THREE.Points[]; sky: Sky; halo: THREE.Sprite } | null = null;
  private hill: { scene: THREE.Scene; dream: Planet; dreamGlow: THREE.Sprite; stars: THREE.Points; dark: ReturnType<typeof darkWall>; crew: { bean: Person; z: THREE.Sprite; x: number }[]; sky: THREE.Color; clouds: Sky; lamps: THREE.Sprite[]; key: THREE.DirectionalLight; huts: THREE.Object3D[]; fire: ReturnType<typeof campfire>; ship: ReturnType<typeof standingShip>; put: (o: THREE.Object3D, x: number, z: number, up?: number) => void } | null = null;
  private moth: { view: MothView; m: Moth } | null = null;
  private ember: { scene: THREE.Scene; spark: THREE.Group; stars: THREE.Points; bits: THREE.Sprite[] } | null = null;
  private done: () => void = () => undefined;
  /** A shot has just begun (for its sound). */
  onShot: (kind: IntroKind, shot: number) => void = () => undefined;
  /** 0..1: how far someone has held the button to skip. */
  get held() { return clamp(this.hold / 0.7); }

  constructor(stage: HTMLElement, private game: { scene: THREE.Scene; crew: { doze: boolean } }) {
    const st = document.createElement("style");
    st.textContent = CSS;
    document.head.appendChild(st);
    const el = this.el = document.createElement("div");
    el.className = "intro";
    el.innerHTML = `<div class="bars"></div><div class="big"></div><div class="cap"></div><div class="black"></div>
      <div class="skip"><svg viewBox="-30 -30 60 60"><circle r="22" fill="rgba(21,18,26,.8)" stroke="rgba(246,236,210,.35)" stroke-width="5"/><circle class="r" r="22" fill="none" stroke="#f6ecd2" stroke-width="5" stroke-linecap="round" transform="rotate(-90)"/><circle r="9" fill="#ff6fae"/></svg><span>Hold to skip</span></div>`;
    stage.appendChild(el);
    this.cap = el.querySelector(".cap")!; this.big = el.querySelector(".big")!; this.black = el.querySelector(".black")!; this.ring = el.querySelector(".r")!;
    this.frameOut = { scene: new THREE.Scene(), camera: this.cam, devour: 0, dir: new THREE.Vector2(0, -1) };
  }

  play(kind: IntroKind, s: GameState, done: () => void) {
    this.active = kind; this.t = 0; this.i = 0; this.hold = 0; this.armed = false; this.done = done;
    this.big.textContent = "";
    this.frameOut.devour = -3;
    if (this.moth) this.moth.view.root.visible = false;
    this.shots = kind === "title" ? this.titleShots() : kind === "story" ? this.storyShots(s) : this.sceneShots(kind, s);
    this.onShot(kind, 0);
    this.el.classList.add("on");
    this.el.querySelector<HTMLElement>(".bars")!.style.display = kind === "title" ? "none" : "";
  }

  stop() {
    if (!this.active) return;
    this.active = null;
    this.el.classList.remove("on");
    const done = this.done;
    this.done = () => undefined;
    done();
  }

  /** Once per tick. `btn`: anyone's button is down. */
  tick(dt: number, btn: boolean) {
    if (!this.active) return;
    // (The press that got us here doesn't count: let go first.)
    if (!btn) this.armed = true;
    this.hold = btn && this.armed ? this.hold + dt : 0;
    if (this.hold >= 0.7) { this.stop(); return; }
    this.t += dt;
    const shot = this.shots[this.i];
    if (this.t >= shot.secs) {
      this.t = 0; this.i++;
      if (this.i >= this.shots.length) { this.stop(); return; }
      this.onShot(this.active, this.i);
    }
    const now = this.shots[this.i];
    now.play(clamp(this.t / now.secs), this.t, dt);
  }

  /** What to draw (after tick), and the captions. */
  frame(): IntroFrame | null {
    if (!this.active) return null;
    const shot = this.shots[this.i];
    this.frameOut.scene = shot.where === "space" ? this.space!.scene : shot.where === "hill" ? this.hill!.scene : shot.where === "ember" ? this.ember!.scene : this.game.scene;
    if (this.cap.textContent !== shot.text) this.cap.textContent = shot.text;
    const inK = smooth(this.t / 0.5), outK = smooth((shot.secs - this.t) / 0.45);
    this.cap.style.opacity = String(Math.min(smooth((this.t - 0.35) / 0.6), outK));
    this.black.style.opacity = String(1 - Math.min(inK, outK));
    this.ring.setAttribute("stroke-dasharray", `${clamp(this.hold / 0.7) * 138} 200`);
    return this.frameOut;
  }

  private look(x: number, y: number, z: number, tx: number, ty: number, tz: number) {
    this.cam.position.set(x, y, z);
    this.cam.lookAt(tx, ty, tz);
  }

  // ------------------------------------------------------------------ the title

  private makeSpace() {
    if (!this.space) {
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0d0b1a);
      scene.add(new THREE.HemisphereLight(0x8a86c0, 0x2a1a30, 1.1));
      const key = new THREE.DirectionalLight(0xffd8c0, 2.4);
      key.position.set(14, 9, 10);
      scene.add(key);
      const ship = sideShip(), dream = DREAM();
      const stars = [starDust(420, 190, 60, 11), starDust(160, 150, 40, 77)];
      dream.root.position.set(25, 6, -42);
      dream.root.rotation.x = -0.35;
      dream.root.scale.setScalar(7.5);
      const halo = glow(0xffb8c8, 60, 0.28);
      halo.position.set(25, 6, -46);
      const sky = new Sky();
      scene.add(sky.mesh, ship.g, dream.root, halo, ...stars);
      this.space = { scene, ship, dream, stars, sky, halo };
    }
    return this.space;
  }

  private titleShots(): Shot[] {
    const sp = this.makeSpace();
    sp.ship.g.visible = true;
    sp.ship.g.scale.setScalar(1);
    sp.dream.root.position.set(25, 6, -42);
    sp.dream.root.scale.setScalar(7.5);
    sp.halo.position.set(25, 6, -46);
    sp.halo.scale.setScalar(60);
    return [{
      secs: 9, text: "", where: "space",
      play: (k, t, dt) => {
        sp.ship.g.position.set(-9 + smooth(k) * 10.5, -4.4 + k * 2.2 + Math.sin(t * 1.1) * 0.18, 0);
        sp.ship.g.rotation.set(0.25 + Math.sin(t * 0.8) * 0.06, -0.35, 0.2 + Math.sin(t * 0.9) * 0.03);
        sp.ship.flame.scale.set(1 + Math.sin(t * 31) * 0.1 + Math.sin(t * 17) * 0.08, 1, 1);
        sp.dream.update(t);
        sp.sky.update(t, dt, { x: dt * 12, y: 0 }, sp.scene.background as THREE.Color);
        sp.stars.forEach((p, i) => { p.position.x = -t * (i ? 1.1 : 0.45); });
        this.look(Math.sin(k * 1.5) * 1.2, 0.4, 34 - k * 3, 1.5, 0, 0);
        this.frameOut.devour = 0.7 + k * 0.5;
        this.frameOut.dir.set(-0.9, -0.44).normalize();
        const up = smooth((t - 2.4) / 1.4);
        this.big.textContent = "Hearthship";
        this.big.style.opacity = String(up);
        this.big.style.transform = `translateY(${(1 - up) * 26}px)`;
      },
    }];
  }

  // ------------------------------------------------------------------ the story

  private makeHill(s: GameState, dreamland = false) {
    const L = dreamland
      ? { sky: 0x8a6a9a, up: 0xffd8d0, down: 0x9a6a80, ground: 0xd89aa0, back: 0xb8809c, far: 0x9a78a8, trunk: 0x8a5a58, leaf: 0xf0d0a0, leaf2: 0xf8e4c0 }
      : { sky: 0x1a2348, up: 0x9aa8e8, down: 0x2c3a40, ground: 0x5f9a78, back: 0x3f6f74, far: 0x34566c, trunk: 0x6a4a38, leaf: 0x78b488, leaf2: 0x8cc898 };
    const scene = new THREE.Scene();
    const sky = new THREE.Color(L.sky);
    scene.background = sky;
    scene.add(new THREE.HemisphereLight(L.up, L.down, 1.0));
    const key = new THREE.DirectionalLight(0xffd0c8, 1.9);
    key.position.set(6, 16, 9);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -16, right: 16, top: 12, bottom: -8, near: 1, far: 60 });
    key.shadow.bias = -0.002;
    scene.add(key);
    // The hill and the land behind it, with little round houses, lamps lit.
    const ground = new THREE.Mesh(new THREE.SphereGeometry(46, 96, 64), toon(L.ground));
    ground.position.y = -46; ground.receiveShadow = true;
    const back = new THREE.Mesh(new THREE.SphereGeometry(60, 80, 50), toon(L.back));
    back.position.set(16, -61, -26);
    const far = new THREE.Mesh(new THREE.SphereGeometry(52, 80, 50), toon(L.far));
    far.position.set(-26, -52, -34);
    scene.add(ground, back, far);
    const lamps: THREE.Sprite[] = [];
    const onHill = (x: number, z: number, o: THREE.Object3D, R = 46) => { o.position.set(x, Math.sqrt(Math.max(0, R * R - x * x - z * z)) - R, z); scene.add(o); return o; };
    const huts: THREE.Object3D[] = [];
    for (const [x, z, k, c] of [[-8.6, -3.2, 1.25, 0xe8d8b8], [8.9, -4.0, 1.4, 0xe0c0a8], [12.6, -1.2, 1, 0xd8d0b8], [-12.8, -0.4, 1.1, 0xe0c8b0]] as const) {
      const hut = new THREE.Group();
      hut.add(mesh(new THREE.CylinderGeometry(1.05, 1.2, 1.5, 28), toon(c), 0, 0.7, 0));
      hut.add(mesh(new THREE.ConeGeometry(1.6, 1.35, 28), toon(0xb8584a), 0, 2.1, 0));
      const pane = mesh(new THREE.CircleGeometry(0.32, 20), lit(0xffcf7a), 0, 0.85, 1.16);
      const g = glow(0xffb860, 2.4, 0.6);
      g.position.set(0, 0.85, 1.4);
      lamps.push(g);
      hut.add(pane, g);
      hut.scale.setScalar(k);
      huts.push(onHill(x, z, hut));
    }
    for (const [x, z, h] of [[-5.9, -5, 2.6], [5.6, -6, 3.1], [-10.8, -5.5, 3], [11.2, -6.5, 2.5], [15.3, -3.5, 3.2], [-15.6, -3.6, 2.7]] as const) {
      const tree = new THREE.Group();
      tree.add(mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.8, 10), toon(L.trunk), 0, 0.3, 0));
      tree.add(mesh(new THREE.SphereGeometry(h * 0.32, 22, 16), toon(L.leaf), 0, h * 0.5 + 0.2, 0));
      tree.add(mesh(new THREE.SphereGeometry(h * 0.22, 20, 14), toon(L.leaf2), h * 0.12, h * 0.78 + 0.2, 0.1));
      onHill(x, z, tree);
    }
    const stars = starDust(380, 130, 52, 5);
    stars.position.y = 14;
    const dream = DREAM();
    dream.root.position.set(0, 8.6, -38);
    dream.root.rotation.x = -0.3;
    const dreamGlow = glow(0xffc0c8, 46, 0.5);
    dreamGlow.position.set(0, 8.6, -42);
    const dark = darkWall();
    dark.m.position.set(0, 0, -30);
    scene.add(stars, dream.root, dreamGlow, dark.m);
    // Everyone who's coming, as they picked themselves.
    const n = s.crew.length, gap = Math.min(2.7, 17 / Math.max(1, n));
    const crew = s.crew.map((c, i) => {
      const bean = new Person(c.color, looksOf(c));
      bean.ring.visible = false;
      const x = (i - (n - 1) / 2) * gap;
      bean.root.scale.setScalar(1.5);
      onHill(x, 1.6 + (i % 2) * 0.9, bean.root);
      const z = picture(svgTexture(ZZZ, 128), 1.2, 0);
      scene.add(z);
      return { bean, z, x };
    });
    const clouds = new Sky();
    scene.add(clouds.mesh);
    const fire = campfire(), ship = standingShip(2);
    fire.g.visible = ship.g.visible = false;
    scene.add(fire.g, ship.g);
    const put = (o: THREE.Object3D, x: number, z: number, up = 0) => { onHill(x, z, o); o.position.y += up; };
    this.hill = { scene, dream, dreamGlow, stars, dark, crew, sky, clouds, lamps, key, huts, fire, ship, put };
  }

  private storyShots(s: GameState): Shot[] {
    this.makeHill(s); // (a new crew each time)
    const h = this.hill!;
    this.big.textContent = "";
    const core = P(SPOTS.core.x, SPOTS.core.y, 0.8);
    // Where everyone starts on the ship, and the ring they end up in round its fire.
    const from = s.crew.map((c) => ({ x: c.x, y: c.y }));
    const ring = s.crew.map((_, i) => {
      // (Either side of it, never in front: we want to see it catch.)
      const a = Math.PI * 0.5 + (i % 2 ? 1 : -1) * (0.95 + Math.floor(i / 2) * 0.5);
      return nearestWalkable(s, SPOTS.core.x + Math.cos(a) * 92, SPOTS.core.y + Math.sin(a) * 84);
    });
    const walk = (k: number, t: number) => s.crew.forEach((c, i) => {
      if (!from[i]) return; // (joined while the story ran)
      const kk = smooth(clamp(k * 1.25 - i * 0.03));
      const x = from[i].x + (ring[i].x - from[i].x) * kk, y = from[i].y + (ring[i].y - from[i].y) * kk;
      // (Never quite still: in the lobby anyone idle falls asleep.)
      c.walking = (kk > 0.01 && kk < 0.99) || Math.floor(t * 60) % 50 === 0;
      c.facing = Math.atan2(SPOTS.core.y - y, SPOTS.core.x - x);
      c.x = x; c.y = y;
    });
    // A low swing over the deck, in degrees from the floor.
    const over = (dist: number, pitch: number, to: THREE.Vector3, side = 0) => {
      const a = THREE.MathUtils.degToRad(pitch);
      this.look(to.x + side, to.y + Math.sin(a) * dist, to.z + Math.cos(a) * dist, to.x, to.y, to.z);
    };
    const mid = P(SHIP_CENTER.x, SHIP_CENTER.y, 0);
    return [
      {
        secs: 4.8, where: "hill", text: "We all had the same dream.",
        play: (k, t, dt) => {
          h.sky.setHex(0x232a58);
          h.dark.mat.uniforms.uRise.value = -60;
          h.dream.root.scale.setScalar(6.6 + k * 0.7);
          h.dream.root.visible = h.dreamGlow.visible = true;
          h.dream.update(t);
          h.clouds.update(t, dt, { x: dt * 2, y: 0 }, h.sky);
          h.crew.forEach((c, i) => {
            c.bean.root.rotation.z = -1.32;
            c.bean.update(t, dt);
            const zz = c.z.material as THREE.SpriteMaterial, zt = (t * 0.45 + i * 0.37) % 1;
            zz.opacity = Math.sin(zt * Math.PI) * 0.9;
            c.z.position.set(c.x + 0.5, c.bean.root.position.y + 1.9 + zt * 1.4, c.bean.root.position.z);
          });
          this.look(0, 4.4 - k * 0.4, 27 - k * 2.5, 0, 2.6 + k * 0.2, 0);
          this.frameOut.devour = -3;
        },
      },
      {
        secs: 4.8, where: "hill", text: "Then the dark came for our home.",
        play: (k, t, dt) => {
          h.sky.setHex(0x232a58).lerp(new THREE.Color(0x0a0714), smooth(k * 1.3));
          h.dream.root.visible = h.dreamGlow.visible = false;
          h.dark.mat.uniforms.uTime.value = t;
          h.dark.mat.uniforms.uRise.value = -12 + smooth(k) * 36;
          h.key.intensity = 1.9 - k * 1.2;
          h.lamps.forEach((l, i) => { (l.material as THREE.SpriteMaterial).opacity = k > 0.45 + i * 0.1 ? 0.06 : 0.6; });
          h.crew.forEach((c, i) => {
            const up = smooth((t - 0.5 - i * 0.12) * 2.2);
            (c.z.material as THREE.SpriteMaterial).opacity = 0;
            c.bean.root.rotation.z = -1.32 * (1 - up);
            c.bean.faceYaw(t > 1.5 + i * 0.1 ? Math.PI : 0);
            // They jump awake, see it, and shiver.
            c.bean.hop = up < 1 ? Math.sin(up * Math.PI) * 0.6 : 0;
            c.bean.root.position.x = c.x + (t > 2.4 ? Math.sin(t * 46 + i * 2) * 0.025 : 0);
            c.bean.update(t, dt);
          });
          this.look(0, 4.0, 24.5 - k * 2, 0, 2.8 + k * 0.3, 0);
          this.frameOut.devour = -3;
        },
      },
      {
        secs: 4.6, where: "hill", text: "We ran to an old ship.",
        play: (k, t, dt) => {
          h.sky.setHex(0x0a0714);
          h.dark.mat.uniforms.uTime.value = t + 5;
          h.dark.mat.uniforms.uRise.value = 20 + k * 7;
          h.key.intensity = 1.1;
          h.ship.g.visible = true;
          h.put(h.ship.g, 9.5, -2.2, 5.0);
          h.ship.g.rotation.z = -0.1; // (she's sat there a long time)
          (h.ship.light.material as THREE.SpriteMaterial).opacity = 0.45 + Math.sin(t * 7) * 0.12;
          h.huts[1].visible = h.huts[2].visible = false; // (she stands where they'd be)
          const n = h.crew.length;
          h.crew.forEach((c, i) => {
            const b = c.bean, x0 = -9 - i * 1.15, x1 = 9.1, z1 = 3.1;
            const kk = clamp((t * 5.2 - (n - 1 - i) * 0.15) / (x1 - x0));
            b.root.rotation.z = 0;
            b.hop = 0;
            h.put(b.root, x0 + (x1 - x0) * kk, z1 + (i % 2) * 0.6 * (1 - kk));
            b.root.visible = kk < 0.99; // (up the ramp and in)
            b.walking = true;
            b.faceYaw(Math.PI / 2);
            b.update(t * 1.5, dt * 1.5);
          });
          const fx = -4 + smooth(k) * 10;
          this.look(fx - 2, 4.4 + k * 1.2, 25 - k * 2, fx, 1.9 + k * 1.7, 0);
          this.frameOut.devour = -3;
        },
      },
      {
        secs: 4.6, where: "ship", text: "Its fire was still burning.",
        play: (k, t) => {
          s.ship.heat = 0.05 + smooth((k - 0.35) * 2) * 0.95;
          walk(clamp(k * 2.2), t);
          over(23 - k * 7, 40 + k * 4, core, 5 - k * 5);
          this.frameOut.devour = -3;
        },
      },
      {
        secs: 4.8, where: "ship", text: "Keep it fed, and it'll take us there.",
        play: (k, t) => {
          s.ship.heat = 1;
          walk(1, t);
          // Back and up, until the world from the dream is in sight ahead.
          const to = mid.clone().add(new THREE.Vector3(0, 0, -smooth(k) * 8.5));
          over(20 + smooth(k) * 44, 52 + k * 4, to);
        },
      },
    ];
  }
  // ------------------------------------------------------------------ along the way, and the endings

  private sceneShots(kind: SceneKind, s: GameState): Shot[] {
    const over = (dist: number, pitch: number, to: THREE.Vector3, side = 0) => {
      const a = THREE.MathUtils.degToRad(pitch);
      this.look(to.x + side, to.y + Math.sin(a) * dist, to.z + Math.cos(a) * dist, to.x, to.y, to.z);
    };
    const core = P(SPOTS.core.x, SPOTS.core.y, 0.8), mid = P(SHIP_CENTER.x, SHIP_CENTER.y, 0);

    if (kind === "port") return [
      { secs: 3.8, where: "ship", text: "A safe port, for now.", play: (k) => over(70 - smooth(k) * 14, 42 + k * 6, mid, -14 + smooth(k) * 9) },
      { secs: 3.8, where: "ship", text: "Others had the same dream.", play: (k) => over(38 - k * 5, 40, mid, 7 - k * 6) },
    ];

    if (kind === "dream") {
      // They lie down round the fire (and are put back where they were afterwards).
      const was = s.crew.map((c) => ({ x: c.x, y: c.y, walking: c.walking, facing: c.facing })), heat = s.ship.heat;
      const done = this.done;
      this.done = () => {
        this.game.crew.doze = false;
        s.ship.heat = heat;
        was.forEach((w, i) => { if (s.crew[i]) Object.assign(s.crew[i], w); });
        done();
      };
      const n = s.crew.length;
      const spots = s.crew.map((_, i) => {
        const a = (i / n) * Math.PI * 2 + 0.4;
        return nearestWalkable(s, SPOTS.core.x + Math.cos(a) * 118, SPOTS.core.y + Math.sin(a) * 96);
      });
      const sp = this.makeSpace();
      return [
        { secs: 5, where: "ship", text: "We slept by the fire.", play: (k) => {
          this.game.crew.doze = true;
          s.ship.heat = 0.35;
          s.crew.forEach((c, i) => { if (spots[i]) { c.x = spots[i].x; c.y = spots[i].y; c.walking = false; } });
          over(17 + k * 5, 48, core, -2 + k * 2);
        } },
        { secs: 5, where: "space", text: "The dream came back. It's closer now.", play: (k, t, dt) => {
          this.placeDream(sp, t, dt, 6, 1.5, -40, 9.5 + smooth(k) * 2.5);
          sp.ship.g.visible = true;
          sp.ship.g.scale.setScalar(0.42);
          sp.ship.g.position.set(-11 + k * 4, -3.4 + k * 1.4 + Math.sin(t * 1.1) * 0.1, 0);
          sp.ship.g.rotation.set(0.25, -0.35, 0.22);
          this.look(Math.sin(k) * 1.5, 0.4, 33 - k * 3, 0.5, 0, 0);
        } },
      ];
    }

    if (kind === "moth") {
      const sp = this.makeSpace();
      if (!this.moth) {
        const view = new MothView({ burst: () => undefined } as unknown as Fx);
        const m = { x: 0, y: 0, r: 360, facing: 0, orbit: 0, hp: 1, maxHp: 1, phase: 1, attack: null, nextAttackIn: 9, eyesOpen: 0, grab: null, dust: 0, dark: { cockpit: 0, hold: 0 }, here: true } as unknown as Moth;
        sp.scene.add(view.root);
        this.moth = { view, m };
      }
      const mo = this.moth;
      return [
        { secs: 3.8, where: "space", text: "There it is.", play: (k, t, dt) => {
          mo.view.root.visible = false;
          this.placeDream(sp, t, dt, 3, 2.5, -40, 11 + smooth(k) * 2);
          sp.ship.g.visible = true;
          sp.ship.g.scale.setScalar(0.5);
          sp.ship.g.position.set(-13 + smooth(k) * 6, -5 + k * 1.6, 0);
          sp.ship.g.rotation.set(0.25, -0.35, 0.3);
          this.look(0, 0.4, 34 - k * 2, 0.5, 0, 0);
        } },
        { secs: 6.2, where: "space", text: "Mother Moth. She wants our fire.", play: (k, t, dt) => {
          this.placeDream(sp, t, dt, 3, 2.5, -40, 13);
          sp.ship.g.position.set(-7 + k, -4.4 - k * 0.6, 0);
          // She comes down over the planet with her wings spread, and opens her eyes on us.
          const r = mo.view.root, down = smooth(clamp(t / 2.4));
          mo.m.eyesOpen = t > 2.8 ? 1 : 0;
          mo.view.update(mo.m, t, dt);
          r.visible = true;
          r.position.set(3, 21 - down * 19.5, -14 + down * 4);
          r.rotation.set(0.78, 0, Math.sin(t * 0.7) * 0.05);
          r.scale.setScalar(1.75);
          this.look(0, 0.4, 32 - smooth((t - 2.6) / 2) * 5, 0.8, smooth((t - 2.6) / 2) * 0.8, 0);
        } },
      ];
    }

    if (kind === "lost" || kind === "again") {
      this.makeEmber();
      const e = this.ember!;
      const drift: Shot = {
        secs: kind === "lost" ? 4.6 : 3.4, where: "ember", text: kind === "lost" ? "One spark got away." : "It found another old ship.",
        play: (k, t) => {
          const go = kind === "lost" ? smooth(k) : 1 + smooth(k);
          e.spark.position.set(-7 + go * 7 + Math.sin(t * 1.3) * 0.5, -3 + go * 3 + Math.sin(t * 2.1) * 0.45, 0);
          e.spark.scale.setScalar(1 + Math.sin(t * 9) * 0.12);
          e.bits.forEach((b, i) => {
            const a = (t * 0.7 + i / e.bits.length) % 1;
            b.position.set(e.spark.position.x - a * 3.4, e.spark.position.y - a * 1.5 + Math.sin(i * 7 + t * 2) * 0.3, 0);
            (b.material as THREE.SpriteMaterial).opacity = (1 - a) * 0.7;
          });
          e.stars.position.x = -t * 0.5;
          this.look(0, 0, 26 - k * 3, 0, 0, 0);
        },
      };
      if (kind === "lost") return [drift];
      return [drift, { secs: 3.8, where: "ship", text: "", play: (k) => { s.ship.heat = 0.05 + smooth((k - 0.2) * 1.8) * 0.95; over(30 + smooth(k) * 16, 44 + k * 6, core.clone().lerp(mid, k), 4 - k * 4); } }];
    }

    // Home: down to the world from the dream, out of the ship, and the fire on a hill of its own.
    const sp = this.makeSpace();
    this.makeHill(s, true);
    const h = this.hill!, n = h.crew.length;
    h.dream.root.visible = h.dreamGlow.visible = h.dark.m.visible = false;
    h.stars.visible = false;
    h.huts.forEach((x) => { x.visible = false; });
    h.crew.forEach((c) => { (c.z.material as THREE.SpriteMaterial).opacity = 0; });
    const dawn = new THREE.Color(0xd88a92), dusk = new THREE.Color(0x3a2a58);
    h.key.color.setHex(0xffdcb0);
    const lead = Math.floor(n / 2);
    return [
      { secs: 5, where: "space", text: "We made it.", play: (k, t, dt) => {
        this.placeDream(sp, t, dt, 5, -1, -40, 15 + k * 5);
        const g = sp.ship.g, kk = smooth(k);
        g.visible = true;
        g.scale.setScalar(1.05 - kk * 0.8);
        g.position.set(-12 + kk * 14, -4.5 + kk * 5, -kk * 8);
        g.rotation.set(0.25, -0.35 + kk * 0.5, 0.28 - kk * 0.2);
        sp.ship.flame.scale.set(1 + Math.sin(t * 31) * 0.1, 1, 1);
        this.look(0, 0.4, 34 - k * 4, 0.8, 0, 0);
      } },
      { secs: 7, where: "hill", text: "The dream was real.", play: (k, t, dt) => {
        h.sky.copy(dawn);
        h.clouds.update(t, dt, { x: dt * 3, y: 0 }, h.sky);
        h.key.intensity = 2.3;
        h.ship.g.visible = h.fire.g.visible = true;
        h.put(h.ship.g, 5.5, -2.4, 5.3);
        h.fire.update(t);
        // Down the ramp one after another, the first with the fire; then they stop and look.
        h.crew.forEach((c, i) => {
          const order = i === lead ? 0 : i < lead ? i + 1 : i, slot = (i - (n - 1) / 2) * Math.min(2, 13 / n) - 3.2;
          const t0 = 1.0 + order * 0.32, kk = smooth(clamp((t - t0) / 2.6)), b = c.bean;
          const x = 5.5 + (slot - 5.5) * kk, z = 2.6 + (i % 2) * 0.7 + Math.sin(kk * Math.PI) * 1.2;
          b.root.visible = t > t0;
          b.root.rotation.z = 0;
          b.walking = kk > 0.01 && kk < 0.97;
          b.faceYaw(b.walking ? -Math.PI / 2 + 0.3 : 0);
          b.pose = b.walking || i === lead ? "stand" : t > t0 + 3 ? "cheer" : "stand";
          h.put(b.root, x, z);
          b.update(t, dt);
          if (i === lead) { h.fire.g.position.set(x - (b.walking ? 0.55 : 0.75), b.root.position.y + (b.walking ? 0.75 : 0), z + 0.45); h.fire.g.scale.setScalar(0.6); }
        });
        // From her nose and the sky down to them.
        const d = smooth(clamp(t / 2.6));
        this.look(2.5 - d * 2, 9.5 - d * 5.4, 28 - d * 3.5, 3.2 - d * 3, 8.4 - d * 5.9, 0);
      } },
      { secs: 7.5, where: "hill", text: "Home.", play: (k, t, dt) => {
        h.sky.copy(dusk);
        h.clouds.update(t, dt, { x: dt * 2, y: 0 }, h.sky);
        h.stars.visible = true;
        h.key.intensity = 0.55;
        h.huts.forEach((x) => { x.visible = true; });
        h.ship.g.visible = true;
        h.put(h.ship.g, 3.6, -13, 4.6);
        h.fire.g.visible = true;
        h.fire.g.scale.setScalar(1.35);
        h.put(h.fire.g, 0, 1.6);
        h.fire.update(t);
        h.crew.forEach((c, i) => {
          // Round the fire, leaving the side toward us open.
          const a = Math.PI * (n === 1 ? 0.85 : -0.12 + 1.24 * (i / (n - 1))), b = c.bean;
          const x0 = Math.cos(a) * 4.3, x = Math.abs(x0) < 1.5 ? (x0 < 0 ? -1.5 : 1.5) : x0, z = 1.6 - Math.sin(a) * 2.5;
          b.root.visible = true;
          b.root.rotation.z = 0;
          b.walking = false;
          b.pose = i % 3 === 1 ? "cheer" : "warm";
          b.faceYaw(Math.atan2(-x, 1.6 - z));
          h.put(b.root, x, z);
          b.update(t + i * 0.4, dt);
        });
        const up = smooth(k);
        this.look(0, 3.4 + up * 2.6, 19 + up * 9, 0, 2 + up * 1.8, 0);
      } },
    ];
  }

  private placeDream(sp: NonNullable<Intro["space"]>, t: number, dt: number, x: number, y: number, z: number, size: number) {
    sp.dream.root.position.set(x, y, z);
    sp.dream.root.scale.setScalar(size);
    sp.dream.update(t);
    sp.halo.position.set(x, y, z - 4);
    sp.halo.scale.setScalar(size * 7);
    sp.sky.update(t, dt, { x: dt * 8, y: 0 }, sp.scene.background as THREE.Color);
    sp.stars.forEach((p, i) => { p.position.x = -t * (i ? 0.7 : 0.3); });
    sp.ship.flame.scale.set(1 + Math.sin(t * 31) * 0.1 + Math.sin(t * 17) * 0.08, 1, 1);
    this.frameOut.devour = -3;
  }

  private makeEmber() {
    if (this.ember) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050409);
    const spark = new THREE.Group();
    const heart = onLayer1(new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 1), new THREE.MeshBasicMaterial({ color: 0xfff0c0 })));
    spark.add(glow(0xff7a2a, 5.5, 0.55), glow(0xffc060, 2, 0.95), heart);
    const bits = Array.from({ length: 12 }, () => glow(0xff8a3a, 0.45, 0.6));
    const stars = starDust(160, 120, 40, 31);
    (stars.material as THREE.PointsMaterial).opacity = 0.35;
    scene.add(spark, stars, ...bits);
    this.ember = { scene, spark, stars, bits };
  }
}
