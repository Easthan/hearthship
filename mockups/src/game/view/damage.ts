// Trouble inside the ship: fires (flames, smoke, a warm light), breaches (a torn hole with sparks
// and air streaming into it; a plate once someone puts one on, welded shut along a glowing seam)
// and shorts (a sparking panel with crackling arcs). Repair progress fills a ring on the floor.
//
// And THE MOTH'S BLOWS (ship frame): while one is coming, a target on the hull where it will land
// (`moth.attack.at`; the nose for a grab): a ring closing in on it as the time runs out, the spot
// filling red, a picture of what's coming (wind, claws, her arms) and two or three words. Where one
// landed (`moth.marks`), its mark stays on the hull: a scorch, a claw's gouges or a bite, hot at first,
// fading over T.markFade, with "-3 hull" over it as it lands. One that was dodged only flashes.
import * as THREE from "three";
import { glow, mesh, onLayer1, toon } from "../../three/kit";
import { T } from "../sim/tuning.ts";
import type { Damage, GameState, Moth } from "../sim/types.ts";
import { Keyed, P, additive, clamp, noise1, rnd } from "./common";
import { wordSprite, type Fx } from "./fx";
import { Beckon } from "./beckon";
import { SHIP_BOX, WALL_H } from "./ship";

const FIRE_LIGHTS = 3;

/** A few jagged lightning bolts (white core, blue glow), drawn once. */
const BOLTS = 4;
const boltTex: THREE.CanvasTexture[] = [];
function boltTexture(i: number) {
  if (!boltTex[i]) {
    const c = document.createElement("canvas");
    c.width = 64; c.height = 192;
    const g = c.getContext("2d")!;
    let seed = 7 + i * 31;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const pts: [number, number][] = [[32, 190]];
    for (let y = 170; y > 6; y -= 16 + rnd() * 10) pts.push([32 + (rnd() - 0.5) * 34, y]);
    pts.push([32 + (rnd() - 0.5) * 20, 2]);
    const path = () => { g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); };
    g.lineJoin = "round"; g.lineCap = "round";
    // Inked like everything else (so it reads on the bright deck): ink edge, electric blue, white core.
    g.strokeStyle = "rgba(90,160,255,0.35)"; g.lineWidth = 20; path(); g.stroke();
    g.strokeStyle = "#16120e"; g.lineWidth = 12; path(); g.stroke();
    g.strokeStyle = "#5fb4ff"; g.lineWidth = 8; path(); g.stroke();
    g.strokeStyle = "#ffffff"; g.lineWidth = 3.5; path(); g.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    boltTex[i] = tex;
  }
  return boltTex[i];
}

class DamageMesh {
  root = new THREE.Group();
  ring: THREE.Mesh;
  private ringMat = new THREE.MeshBasicMaterial({ color: 0xff8a3a, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
  private flames: THREE.Mesh[] = [];
  private halo?: THREE.Sprite;
  private plate?: THREE.Group;
  private seam?: THREE.Mesh;
  private bolts: THREE.Sprite[] = [];
  private floorRing?: THREE.Mesh;
  private lastP = -1;
  /** Nobody on it yet: a big pulse and an arrow you can see from the couch. */
  private beckon: Beckon;
  constructor(public d: Damage) {
    const r = this.root;
    this.beckon = new Beckon(d.kind === "short" ? 0x9ad8ff : d.kind === "breach" ? 0xff5a4a : 0xff9a3a, true, 1.4);
    r.add(this.beckon.root);
    this.ring = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.62, 0.74, 40, 1, Math.PI / 2, 0.001), this.ringMat));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.1;
    r.add(this.ring);
    if (d.kind === "fire") {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + rnd(d.id, i);
        const big = i === 0;
        const f = new THREE.Mesh(new THREE.ConeGeometry(big ? 0.28 : 0.18, big ? 1.0 : 0.6, 8, 1, true), additive(i % 2 ? 0xff7a2a : 0xffc04a, 0.9));
        f.position.set(big ? 0 : Math.cos(a) * 0.28, big ? 0.5 : 0.3, big ? 0 : Math.sin(a) * 0.28);
        this.flames.push(onLayer1(f));
        r.add(f);
      }
      const core = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.5, 8, 1, true), additive(0xfff0b0, 0.95));
      core.position.y = 0.26;
      this.flames.push(onLayer1(core));
      r.add(core);
      this.halo = glow(0xff8a3a, 2.4, 0.8);
      this.halo.position.y = 0.5;
      r.add(this.halo);
      // Scorch under it.
      const scorch = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), new THREE.MeshBasicMaterial({ color: 0x1a1412, transparent: true, opacity: 0.55, depthWrite: false }));
      scorch.rotation.x = -Math.PI / 2;
      scorch.position.y = 0.075;
      r.add(scorch);
    } else if (d.kind === "breach") {
      // A torn hole: a jagged black opening with a bent metal lip.
      const s = new THREE.Shape(), lip = new THREE.Shape();
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2, k = 0.3 + rnd(d.id, i) * 0.18, kl = k + 0.12 + rnd(d.id, i + 30) * 0.1;
        (i ? s.lineTo(Math.cos(a) * k, Math.sin(a) * k) : s.moveTo(Math.cos(a) * k, Math.sin(a) * k));
        (i ? lip.lineTo(Math.cos(a) * kl, Math.sin(a) * kl) : lip.moveTo(Math.cos(a) * kl, Math.sin(a) * kl));
      }
      lip.holes.push(s as unknown as THREE.Path);
      const lipM = mesh(new THREE.ExtrudeGeometry(lip, { depth: 0.08, bevelEnabled: false }), toon(0x8a7a6a));
      lipM.rotation.x = -Math.PI / 2;
      lipM.position.y = 0.06;
      r.add(lipM);
      const hole = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: 0x050308 }));
      hole.rotation.x = -Math.PI / 2;
      hole.position.y = 0.08;
      r.add(hole);
      // Stars through the hole.
      for (let i = 0; i < 3; i++) {
        const st = new THREE.Mesh(new THREE.CircleGeometry(0.025, 6), new THREE.MeshBasicMaterial({ color: 0xf3ead0 }));
        st.rotation.x = -Math.PI / 2;
        st.position.set((rnd(d.id, i + 5) - 0.5) * 0.3, 0.085, (rnd(d.id, i + 9) - 0.5) * 0.3);
        r.add(st);
      }
      // The patch plate (shown once plated) and its weld seam.
      this.plate = new THREE.Group();
      this.plate.add(mesh(new THREE.BoxGeometry(0.95, 0.06, 0.85), toon(0x9aa3ad), 0, 0.12, 0));
      for (const [x, z] of [[-0.38, -0.33], [0.38, -0.33], [-0.38, 0.33], [0.38, 0.33]]) this.plate.add(mesh(new THREE.SphereGeometry(0.05, 8, 6), toon(0x3d424b), x, 0.16, z));
      this.plate.visible = false;
      r.add(this.plate);
      this.seam = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.5, 0.56, 4, 1, Math.PI / 4, 0.001), additive(0xfff0b0, 1)));
      this.seam.rotation.x = -Math.PI / 2;
      this.seam.position.y = 0.17;
      r.add(this.seam);
    } else {
      // A blown floor panel: its lid flipped up, a dark box of wiring, and tall crackling bolts of
      // lightning rising out of it (well above anyone's head, so it reads even with someone beside
      // it), a flashing blue-white warning glow, and a crackling ring on the deck.
      r.add(mesh(new THREE.BoxGeometry(0.7, 0.1, 0.56), toon(0x3d424b), 0, 0.05, 0));
      r.add(mesh(new THREE.BoxGeometry(0.56, 0.02, 0.42), new THREE.MeshBasicMaterial({ color: 0x0c0e14 }), 0, 0.105, 0));
      const lid = mesh(new THREE.BoxGeometry(0.66, 0.05, 0.5), toon(0xffc94d), 0, 0.3, -0.36);
      lid.rotation.x = -1.15;
      r.add(lid);
      for (let i = 0; i < 3; i++) r.add(mesh(new THREE.BoxGeometry(0.66, 0.055, 0.07), toon(0x16120e), 0, 0.3 + (i - 1) * 0.0, -0.36 + (i - 1) * 0.14).rotateX(-1.15));
      this.floorRing = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.62, 0.82, 36), additive(0x9fd0ff, 0.6)));
      this.floorRing.rotation.x = -Math.PI / 2;
      this.floorRing.position.y = 0.09;
      r.add(this.floorRing);
      for (let i = 0; i < 4; i++) {
        const b = new THREE.Sprite(new THREE.SpriteMaterial({ map: boltTexture(i % BOLTS), transparent: true, depthWrite: false }));
        b.center.set(0.5, 0);
        b.layers.set(1);
        b.renderOrder = 4;
        this.bolts.push(b);
        r.add(b);
      }
      this.halo = glow(0x5fb4ff, 2.6, 0.8);
      this.halo.position.y = 0.9;
      r.add(this.halo);
    }
  }

  update(d: Damage, t: number, dt: number, fx: Fx) {
    this.d = d;
    this.root.position.copy(P(d.x, d.y));
    this.beckon.update(d.needsYou, t, dt, d.id * 2.3);
    // Progress ring (rebuilt only when it moves enough to see).
    const prog = Math.round(d.progress * 40) / 40;
    if (prog !== this.lastP) {
      this.lastP = prog;
      this.ring.geometry.dispose();
      this.ring.geometry = new THREE.RingGeometry(0.62, 0.76, 40, 1, Math.PI / 2, Math.max(0.001, prog * Math.PI * 2));
    }
    this.ring.visible = d.progress > 0.01;
    const w = this.root.position;
    if (d.kind === "fire") {
      const k = 1 - d.progress * 0.7;
      this.flames.forEach((f, i) => {
        const n = noise1(t * 9 + i * 3.1 + d.id, i);
        f.scale.set(k * (0.85 + n * 0.3), k * (0.7 + n * 0.6), k * (0.85 + n * 0.3));
      });
      (this.halo!.material as THREE.SpriteMaterial).opacity = 0.55 + noise1(t * 7 + d.id) * 0.3;
      if (Math.random() < dt * 5) fx.smoke(new THREE.Vector3(w.x, 1.0, w.z));
      if (Math.random() < dt * 6) fx.burst({ x: w.x, y: 0.6, z: w.z, n: 1, color: 0xffb04a, speed: 1.2, dir: [0, 1, 0], spread: 0.5, size: 0.12, life: 0.8, drag: 0.8, gravity: -1 });
    } else if (d.kind === "breach") {
      this.plate!.visible = d.plated;
      this.seam!.visible = d.plated && d.progress > 0;
      if (d.plated && d.progress > 0) {
        this.seam!.geometry.dispose();
        this.seam!.geometry = new THREE.RingGeometry(0.5, 0.58, 4, 1, Math.PI / 4, Math.max(0.001, d.progress * Math.PI * 2));
        if (Math.random() < dt * 30) fx.sparks(new THREE.Vector3(w.x, 0.2, w.z), 0xfff0b0, 3, 2.5);
      }
      if (!d.plated) {
        // Air rushing in: pale streaks pulled toward the hole, and sparks from the torn edge.
        if (Math.random() < dt * 14) {
          const a = Math.random() * Math.PI * 2, r = 1.2 + Math.random() * 0.6;
          fx.burst({ x: w.x + Math.cos(a) * r, y: 0.4 + Math.random() * 0.6, z: w.z + Math.sin(a) * r, n: 1, color: 0xcfe0f0, speed: 3.2,
            dir: [-Math.cos(a), -0.35, -Math.sin(a)], spread: 0.05, size: 0.14, life: 0.4, drag: 0 });
        }
        if (Math.random() < dt * 4) fx.sparks(new THREE.Vector3(w.x, 0.12, w.z), 0xffd27a, 4, 3);
      }
    } else {
      // Bolts flicker and jump about; the glow flashes; sparks shower out of the box.
      const on = Math.sin(t * 23 + d.id) > -0.35;
      const k = 1 - d.progress * 0.6;
      this.bolts.forEach((b, i) => {
        const m = b.material as THREE.SpriteMaterial;
        const live = on && Math.random() < 0.85;
        m.opacity = live ? 1 : 0;
        if (Math.random() < 0.5) {
          m.map = boltTexture(Math.floor(Math.random() * BOLTS));
          m.rotation = (Math.random() - 0.5) * 0.9;
          b.position.set((Math.random() - 0.5) * 0.4, 0.1, (Math.random() - 0.5) * 0.3);
          const h = (1.6 + Math.random() * 0.9) * k * (i === 0 ? 1.15 : 1);
          b.scale.set(h * 0.5, h, 1);
        }
      });
      (this.halo!.material as THREE.SpriteMaterial).opacity = on ? 0.6 : 0.15;
      this.halo!.scale.setScalar(on ? 2.4 + Math.random() * 0.5 : 1.8);
      const fr = this.floorRing!.material as THREE.MeshBasicMaterial;
      fr.opacity = on ? 0.55 + Math.random() * 0.3 : 0.2;
      this.floorRing!.scale.setScalar(1 + Math.sin(t * 9) * 0.06);
      if (Math.random() < dt * 9) fx.sparks(new THREE.Vector3(w.x, 0.4, w.z), 0xcfe8ff, 8, 3.5);
    }
  }
}

// ------------------------------------------------------------------ the Moth's blows

type Blow = "gust" | "lunge" | "grab";
type MarkKind = "scorch" | "claw" | "bite";
const BLOW_HEX: Record<Blow, number> = { gust: 0x9fe0ff, lunge: 0xff5a3a, grab: 0xff7ad0 };

const texOf = new Map<string, THREE.CanvasTexture>();
function drawn(key: string, draw: (g: CanvasRenderingContext2D) => void) {
  let t = texOf.get(key);
  if (!t) {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d")!;
    g.translate(128, 128); g.lineCap = g.lineJoin = "round";
    draw(g);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    texOf.set(key, t);
  }
  return t;
}
/** One slash: a long thin leaf from (x0, y0) to (x1, y1), bowed by `bow`, `w` wide at its middle. */
function slash(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, w: number, bow = 18) {
  const mx = (x0 + x1) / 2 + bow, my = (y0 + y1) / 2;
  g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx - w, my, x1, y1); g.quadraticCurveTo(mx + w, my, x0, y0); g.closePath();
}

/** What's coming, as a picture on the deck (white on ink; drawn facing +x for the gust). */
const iconTex = (b: Blow) => drawn(`icon-${b}`, (g) => {
  const twice = (path: () => void, w: number) => { g.strokeStyle = "#15121a"; g.lineWidth = w + 14; path(); g.stroke(); g.strokeStyle = "#fff"; g.lineWidth = w; path(); g.stroke(); };
  if (b === "gust") for (const [y, l, r] of [[-38, 44, 22], [6, 66, 26], [48, 30, 18]]) twice(() => { g.beginPath(); g.moveTo(-84, y); g.lineTo(l, y); g.arc(l, y - r, r, Math.PI / 2, -Math.PI * 0.75, true); }, 15);
  else if (b === "lunge") for (const x of [-52, 0, 52]) {
    slash(g, x + 26, -84, x - 26, 84, 19); g.strokeStyle = "#15121a"; g.lineWidth = 14; g.stroke(); g.fillStyle = "#fff"; g.fill();
  } else for (const s of [-1, 1]) twice(() => { g.beginPath(); g.arc(s * 16, 0, 66, s > 0 ? -1.1 : Math.PI - 1.1, s > 0 ? 1.1 : Math.PI + 1.1); g.moveTo(s * 46, -59); g.lineTo(s * 14, -62); g.moveTo(s * 46, 59); g.lineTo(s * 14, 62); }, 17);
});

/** A landed blow's mark. `hot`: the same shape glowing, for the first moments. */
const markTex = (k: MarkKind, hot: boolean) => drawn(`mark-${k}-${hot}`, (g) => {
  let sd = 11; const r = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  if (k === "scorch") {
    // A sooty splash blown outward, darkest in the middle.
    const splat = (R: number, spike: number, style: string) => {
      g.beginPath();
      for (let i = 0; i <= 44; i++) { const a = (i / 44) * Math.PI * 2, q = R * (1 + (i % 2 ? spike * (0.4 + r()) : -spike * 0.3)); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
      g.closePath(); g.fillStyle = style; g.fill();
    };
    if (hot) { const gr = g.createRadialGradient(0, 0, 8, 0, 0, 92); gr.addColorStop(0, "rgba(255,236,170,1)"); gr.addColorStop(0.5, "rgba(255,120,40,.8)"); gr.addColorStop(1, "rgba(255,60,20,0)"); splat(78, 0.3, gr as unknown as string); }
    else { splat(88, 0.35, "rgba(40,26,20,.45)"); splat(66, 0.28, "rgba(26,18,16,.75)"); splat(40, 0.2, "rgba(12,8,8,.95)"); }
  } else if (k === "claw") {
    // Three gouges: bright torn metal round a black cut.
    for (const [x, l] of [[-50, 78], [0, 100], [50, 84]]) {
      if (!hot) { slash(g, x + 30, -l, x - 30, l, 25); g.fillStyle = "#e9e2d2"; g.fill(); g.strokeStyle = "#16120e"; g.lineWidth = 6; g.stroke(); }
      slash(g, x + 26, -l + 12, x - 26, l - 12, hot ? 14 : 15); g.fillStyle = hot ? "#ffb04a" : "#0c080c"; g.fill();
    }
  } else {
    // A chunk out of the plating: a ragged crescent with bent bright edges.
    const chunk = (R: number) => { g.beginPath(); for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2, q = R * (i % 2 ? 1 : 0.78); g.lineTo(Math.cos(a) * q * 1.15, Math.sin(a) * q * 0.8); } g.closePath(); };
    if (!hot) { chunk(96); g.fillStyle = "#d8cfc0"; g.fill(); g.strokeStyle = "#16120e"; g.lineWidth = 7; g.stroke(); }
    chunk(hot ? 80 : 74); g.fillStyle = hot ? "#ff8a4a" : "#0a060c"; g.fill();
  }
});

const flatPlane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const decal = (tex: THREE.Texture, order: number, over = false) => {
  const m = onLayer1(new THREE.Mesh(flatPlane, new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, depthTest: !over })));
  m.renderOrder = order;
  return m;
};
const disc = (geo: THREE.BufferGeometry, color: number, order: number) => {
  const m = onLayer1(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, depthTest: false })));
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = order;
  return m;
};
const op = (m: THREE.Mesh | THREE.Sprite, o: number) => { (m.material as THREE.Material).opacity = o; };

/** The target on the hull while a blow is on its way. */
class Warning {
  root = new THREE.Group();
  private fill = disc(new THREE.CircleGeometry(1, 48), 0xff3a22, 7);
  private rimInk = disc(new THREE.RingGeometry(0.93, 1.13, 56), 0x15121a, 8);
  private rim = disc(new THREE.RingGeometry(0.97, 1.09, 56), 0xffffff, 9);
  private closeInk = disc(new THREE.RingGeometry(0.9, 1.06, 56), 0x15121a, 8);
  private close = disc(new THREE.RingGeometry(0.93, 1.03, 56), 0xffffff, 9);
  private icon = decal(iconTex("gust"), 10, true);
  private words: THREE.Sprite | null = null;
  private said = "";
  constructor() {
    this.root.add(this.fill, this.rimInk, this.rim, this.closeInk, this.close, this.icon);
    this.root.visible = false;
  }
  update(m: Moth | null, on: boolean, t: number) {
    const a = m?.attack ?? null, grab = m?.grab ?? null;
    const kind: Blow | null = grab ? "grab" : a && (a.kind === "gust" || a.kind === "lunge" || a.kind === "grab") ? a.kind : null;
    this.root.visible = on && !!kind;
    if (!this.root.visible || !kind) return;
    // How near it is to landing, 0..1 (the gust blows for a while after its tell; a grab's bite
    // comes if she's still holding on at the end).
    const after = kind === "gust" ? 2.5 : kind === "lunge" ? 1 : 0;
    const k = grab ? clamp(grab.t / T.grabTime) : a!.stage === "tell" ? clamp(a!.t / (a!.dur + after)) : clamp(1 - (a!.dur - a!.t) / (T.mothTell + after));
    const at = a?.at ?? { x: SHIP_BOX.nose.x, y: SHIP_BOX.nose.y + 50 };
    const R = kind === "grab" ? 2.1 : 1.75;
    const beat = 0.5 + Math.sin(t * (7 + k * 16)) * 0.5; // quicker and quicker
    this.root.position.copy(P(at.x, at.y, WALL_H + 0.3));
    const col = BLOW_HEX[kind];
    (this.rim.material as THREE.MeshBasicMaterial).color.setHex(col);
    (this.close.material as THREE.MeshBasicMaterial).color.setHex(k > 0.7 && beat > 0.5 ? 0xffffff : col);
    this.fill.scale.setScalar(R * Math.max(0.05, k));
    op(this.fill, 0.5 + beat * 0.25 * k);
    this.rim.scale.setScalar(R); this.rimInk.scale.setScalar(R); op(this.rim, 1); op(this.rimInk, 0.85);
    const c = R * (1 + (1 - k) * 1.5);
    this.close.scale.setScalar(c); this.closeInk.scale.setScalar(c); op(this.close, 0.95); op(this.closeInk, 0.7);
    const im = this.icon.material as THREE.MeshBasicMaterial;
    if (im.map !== iconTex(kind)) { im.map = iconTex(kind); im.needsUpdate = true; }
    im.opacity = 1;
    // The gust's lines blow the way it will shove; the claws and her arms close in.
    const dir = a?.dir ?? 1;
    this.icon.position.set(kind === "gust" ? dir * ((t * 1.6) % 0.7 - 0.35) : 0, 0.01, 0);
    this.icon.scale.set(R * 1.5 * (kind === "gust" ? dir : 1), 1, R * 1.5);
    const pulse = kind === "gust" ? 1 : 1 + beat * 0.12;
    this.icon.scale.x *= pulse; this.icon.scale.z *= pulse;
    const say = kind === "gust" ? `Gust! Steer ${dir > 0 ? "left" : "right"}` : kind === "lunge" ? "Diving! Fly aside" : grab ? "She's got us! Burn and cut" : "Grabbing!";
    if (say !== this.said) {
      this.said = say;
      if (this.words) { this.root.remove(this.words); (this.words.material as THREE.SpriteMaterial).map?.dispose(); this.words.material.dispose(); }
      this.words = wordSprite(say, `#${new THREE.Color(col).lerp(new THREE.Color(0xffffff), 0.45).getHexString()}`, 52);
      this.root.add(this.words);
    }
    // Beside the target, out over space (never across the deck or the crew).
    const side = at.x < SHIP_BOX.cx - 10 ? -1 : 1;
    this.words!.center.set(side < 0 ? 1 : 0, 0.5);
    this.words!.position.set(side * (R * 1.12), 0.4, 0);
  }
}

type Mark = NonNullable<Moth["marks"]>[number];
class MarkMesh {
  root = new THREE.Group();
  private hot: THREE.Mesh;
  private cold: THREE.Mesh;
  private ring: THREE.Mesh;
  private words: THREE.Sprite;
  private size: number;
  constructor(public m: Mark) {
    this.size = 3 + Math.min(6, m.dmg) * 0.3;
    this.cold = decal(markTex(m.kind, false), 1);
    this.hot = decal(markTex(m.kind, true), 2);
    this.ring = disc(new THREE.RingGeometry(0.9, 1, 48), m.dodged ? POW_DODGE : 0xffd9a0, 9);
    this.words = m.dodged ? wordSprite("Dodged!", "#bfe6ff", 46) : wordSprite(`-${Math.max(1, Math.round(m.dmg))} hull`, "#ff9a82", 56);
    for (const d of [this.cold, this.hot]) { d.scale.set(this.size, 1, this.size); d.rotation.y = (rnd(m.id) - 0.5) * 1.1; }
    this.root.add(this.cold, this.hot, this.ring, this.words);
    this.root.position.copy(P(m.x, m.y, WALL_H + 0.22));
  }
  update(m: Mark) {
    const a = m.age;
    this.cold.visible = this.hot.visible = !m.dodged;
    const left = clamp(1 - a / T.markFade);
    op(this.cold, Math.min(1, left * 1.6));
    op(this.hot, clamp(1 - a / 2.2));
    this.ring.scale.setScalar(1 + Math.min(1, a / 0.5) * (m.dodged ? 2.2 : 2.8));
    op(this.ring, clamp(1 - a / 0.5) * 0.9);
    this.words.position.set(0, 0.5 + Math.min(1.4, a) * 0.9, 0);
    op(this.words, clamp((1.9 - a) / 0.4));
    this.words.visible = a < 1.9;
  }
  dispose() { (this.words.material as THREE.SpriteMaterial).map?.dispose(); this.words.material.dispose(); this.ring.geometry.dispose(); }
}
const POW_DODGE = 0x9fdcff;

export class DamageView {
  group = new THREE.Group();
  private warning = new Warning();
  private marks: Keyed<MarkMesh>;
  private markOf = new Map<number, Mark>();
  private list: Keyed<DamageMesh>;
  private byId = new Map<number, Damage>();
  /** A few shared warm lights for the biggest fires (a fixed count, so shaders never recompile). */
  private lights: THREE.PointLight[] = [];
  constructor(private fx: Fx) {
    this.list = new Keyed(this.group, (id) => new DamageMesh(this.byId.get(id)!));
    this.marks = new Keyed(this.group, (id) => new MarkMesh(this.markOf.get(id)!), (v) => v.dispose());
    this.group.add(this.warning.root);
    for (let i = 0; i < FIRE_LIGHTS; i++) { const l = new THREE.PointLight(0xff8a3a, 0, 5, 2); this.lights.push(l); this.group.add(l); }
  }
  update(s: GameState, t: number, dt: number) {
    this.byId = new Map(s.damage.map((d) => [d.id, d]));
    this.list.sync(s.damage.map((d) => d.id), (v, id) => v.update(this.byId.get(id)!, t, dt, this.fx));
    const m = s.phase === "system" && s.moth?.here ? s.moth : null;
    this.warning.update(m, !!m, t);
    const marks = m?.marks ?? [];
    this.markOf = new Map(marks.map((k) => [k.id, k]));
    this.marks.sync(marks.map((k) => k.id), (v, id) => v.update(this.markOf.get(id)!));
    const fires = s.damage.filter((d) => d.kind === "fire");
    this.lights.forEach((l, i) => {
      const f = fires[i];
      l.intensity = f ? 5 + noise1(t * 8 + i) * 3 : 0;
      if (f) l.position.copy(P(f.x, f.y, 1.0));
    });
  }
}
