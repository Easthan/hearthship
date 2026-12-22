// The opening: two short scenes drawn with the game's own inked 3D, with a caption line each.
//   "title"  ~9 s, when the game opens: a little ship heading for a far pink world, the dark behind.
//   "story"  ~22 s, after everyone has picked a character, starring the crew they picked:
//            the dream -> the dark -> the old ship -> its fire -> off you go.
// Holding the button (or Space) skips either one. main.ts owns when they run; while one does, the
// rules stand still. Captions are plain and few (docs/redesign.md, "Making sense of it").
//
// The dream, the dark and the title are drawn in scenes of their own; the ship shots borrow the
// game's scene (the real ship this run has) with a camera of their own.
import * as THREE from "three";
import { Bean, glow, lit, mesh, onLayer1, toon } from "../../three/kit";
import { SHIP_CENTER, nearestWalkable } from "../sim/grid.ts";
import type { GameState } from "../sim/types.ts";
import { biomeLook } from "./biomes.ts";
import { castOf } from "./cast.ts";
import { P, clamp, picture, smooth, svgTexture } from "./common";
import { Planet, planetSpec } from "./planets.ts";
import { SPOTS } from "./ship";
import { Sky } from "./sky";

export type IntroKind = "title" | "story";

interface Shot {
  secs: number;
  text: string;
  /** Which scene: the far-off ship, the home hill, or the game's own ship. */
  where: "space" | "hill" | "ship";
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
  private space: { scene: THREE.Scene; ship: ReturnType<typeof sideShip>; dream: Planet; stars: THREE.Points[]; sky: Sky } | null = null;
  private hill: { scene: THREE.Scene; dream: Planet; dreamGlow: THREE.Sprite; stars: THREE.Points; dark: ReturnType<typeof darkWall>; crew: { bean: Bean; z: THREE.Sprite; x: number }[]; sky: THREE.Color; clouds: Sky; lamps: THREE.Sprite[]; key: THREE.DirectionalLight } | null = null;
  private done: () => void = () => undefined;
  /** A shot has just begun (for its sound). */
  onShot: (kind: IntroKind, shot: number) => void = () => undefined;
  /** 0..1: how far someone has held the button to skip. */
  get held() { return clamp(this.hold / 0.7); }

  constructor(stage: HTMLElement, private game: { scene: THREE.Scene }) {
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
    this.shots = kind === "title" ? this.titleShots() : this.storyShots(s);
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
    this.frameOut.scene = shot.where === "space" ? this.space!.scene : shot.where === "hill" ? this.hill!.scene : this.game.scene;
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

  private titleShots(): Shot[] {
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
      this.space = { scene, ship, dream, stars, sky };
    }
    const sp = this.space;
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

  private makeHill(s: GameState) {
    const scene = new THREE.Scene();
    const sky = new THREE.Color(0x1a2348);
    scene.background = sky;
    scene.add(new THREE.HemisphereLight(0x9aa8e8, 0x2c3a40, 1.0));
    const key = new THREE.DirectionalLight(0xffd0c8, 1.9);
    key.position.set(6, 16, 9);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -16, right: 16, top: 12, bottom: -8, near: 1, far: 60 });
    key.shadow.bias = -0.002;
    scene.add(key);
    // The hill and the land behind it, with little round houses, lamps lit.
    const ground = new THREE.Mesh(new THREE.SphereGeometry(46, 96, 64), toon(0x5f9a78));
    ground.position.y = -46; ground.receiveShadow = true;
    const back = new THREE.Mesh(new THREE.SphereGeometry(60, 80, 50), toon(0x3f6f74));
    back.position.set(16, -61, -26);
    const far = new THREE.Mesh(new THREE.SphereGeometry(52, 80, 50), toon(0x34566c));
    far.position.set(-26, -52, -34);
    scene.add(ground, back, far);
    const lamps: THREE.Sprite[] = [];
    const onHill = (x: number, z: number, o: THREE.Object3D, R = 46) => { o.position.set(x, Math.sqrt(Math.max(0, R * R - x * x - z * z)) - R, z); scene.add(o); return o; };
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
      onHill(x, z, hut);
    }
    for (const [x, z, h] of [[-5.9, -5, 2.6], [5.6, -6, 3.1], [-10.8, -5.5, 3], [11.2, -6.5, 2.5], [15.3, -3.5, 3.2], [-15.6, -3.6, 2.7]] as const) {
      const tree = new THREE.Group();
      tree.add(mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.8, 10), toon(0x6a4a38), 0, 0.3, 0));
      tree.add(mesh(new THREE.SphereGeometry(h * 0.32, 22, 16), toon(0x78b488), 0, h * 0.5 + 0.2, 0));
      tree.add(mesh(new THREE.SphereGeometry(h * 0.22, 20, 14), toon(0x8cc898), h * 0.12, h * 0.78 + 0.2, 0.1));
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
      const k = castOf(c);
      const bean = new Bean(c.color, k.acc, k.accColor || c.color, c.color, false);
      bean.dress(k.head, c.color, k.wide, k.tall);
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
    this.hill = { scene, dream, dreamGlow, stars, dark, crew, sky, clouds, lamps, key };
  }

  private storyShots(s: GameState): Shot[] {
    this.makeHill(s); // (a new crew each time)
    const h = this.hill!;
    this.big.textContent = "";
    const core = P(SPOTS.core.x, SPOTS.core.y, 0.8);
    // Where everyone starts on the ship, and the ring they end up in round its fire.
    const from = s.crew.map((c) => ({ x: c.x, y: c.y }));
    const ring = s.crew.map((_, i) => {
      const a = Math.PI * 0.5 + (i - (s.crew.length - 1) / 2) * (Math.min(2 * Math.PI / Math.max(3, s.crew.length), 0.85));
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
        secs: 4.4, where: "ship", text: "We found an old ship.",
        play: (k, t) => {
          s.ship.heat = 0.05;
          walk(0, t);
          over(52 - k * 8, 50 + k * 6, mid, -5 + k * 5);
          this.frameOut.devour = -3;
        },
      },
      {
        secs: 4.6, where: "ship", text: "Its fire was still burning.",
        play: (k, t) => {
          s.ship.heat = 0.05 + smooth((k - 0.35) * 2) * 0.95;
          walk(clamp(k * 2.2), t);
          over(19 - k * 4, 46, core, 2.5 - k * 2.5);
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
}
