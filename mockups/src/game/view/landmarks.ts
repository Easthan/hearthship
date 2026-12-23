// The journey's own landmarks (rules v2, WORLD FRAME; in the view's world group), from the
// system's set-piece and condition:
// - GIANT ROCKS (`system.giants`): the walls of a canyon, the island a split lane goes round.
//   Huge, low and solid, built from their seed and painted for the biome (sand strata, frost and
//   ice spires, glowing reef tufts, lava seams), with boulders and craters. You bounce off them.
// - ION STORM CELLS (`system.storms`): slow, dark blue-violet thunderheads with bright cores,
//   crackling with forked lightning and sparkles (index.ts makes the hull crackle inside one).
// - THE DERELICT (`system.setpiece`, kind "derelict"): a big dead ship of its class (`wreck`),
//   broken-backed and listing, cold, with a few emergency lights still blinking and gas venting:
//   freighter (a long spine of containers, a bridge tower), liner (a rounded hull with rows of
//   dark windows and a cracked dome), miner (squat, two great drill arms and an ore hopper),
//   warship (a sharp wedge with dead turrets). Its crates sit strapped on its deck and go one by
//   one as they're cut loose; a tether runs from the hatch doing it. Emptied, its lights die;
//   eaten, it sinks into the dark. While it's the goal it wears a slim gold ring.
import * as THREE from "three";
import { glow, lit, mesh, onLayer1, shade, toonGradient } from "../../three/kit";
import { hatchPoint } from "../sim/ferry.ts";
import { T } from "../sim/tuning.ts";
import type { GameState, Giant, Setpiece, StarSystem, Storm } from "../sim/types.ts";
import { type BiomeLook, biomeLook, rng } from "./biomes";
import { crateModel } from "./cargo";
import { P, additive, clamp, damp, noise1, smooth } from "./common";
import type { Fx } from "./fx";
import { rock } from "./rock";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { SINK, WORLD_SINK } from "./journey";

/** Toon, but its lit colour is capped: the key light sits up-screen, and these big low bodies come
 *  close to it; without the cap they'd blow out to white and outshine the ship. Hue is kept. */
const capCache = new Map<number, THREE.MeshToonMaterial>();
function capToon(color: number) {
  let m = capCache.get(color);
  if (!m) {
    m = new THREE.MeshToonMaterial({ color, gradientMap: toonGradient() });
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace("#include <opaque_fragment>", `{ float mx = max(max(outgoingLight.r, outgoingLight.g), outgoingLight.b); if (mx > 0.42) outgoingLight *= 0.42 / mx; }
#include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => "capToon";
    capCache.set(color, m);
  }
  return m;
}

// ------------------------------------------------------------------ giant rocks

function giantGeo(seed: number) {
  // (Corners joined up, so it's lit smoothly; the rock paint does the crags.)
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 11);
  g.deleteAttribute("uv"); g.deleteAttribute("normal");
  g = mergeVertices(g, 1e-4);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  const ph = [seed % 97, (seed >> 7) % 89, (seed >> 13) % 83].map((x) => x * 0.37);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // Big slow lumps plus a little grit (a smooth function of position, so seams stay closed).
    const ridge = 1 - Math.abs(Math.sin(v.x * 3.7 + v.z * 2.3 + ph[1] + Math.sin(v.z * 3.1 + ph[0]) * 0.9));
    const k = 0.8 + ridge * ridge * 0.1 + Math.sin(v.x * 2.1 + ph[0]) * Math.sin(v.z * 1.7 + ph[1]) * 0.12 + Math.sin(v.x * 5.3 + v.z * 4.1 + ph[2]) * 0.05 + Math.sin(v.y * 7 + v.x * 6) * 0.02;
    // A broad worn top, and a deep underside hanging below it (you see its near face from above).
    const y = v.y > 0 ? Math.min(v.y * k, 0.62 + (v.y * k - 0.62) * 0.35) * 1.25 : v.y * k * 2.1;
    pos.setXYZ(i, v.x * k, y, v.z * k);
  }
  g.computeVertexNormals();
  return g;
}

class GiantView {
  root = new THREE.Group();
  private glows: THREE.Sprite[] = [];
  constructor(gt: Giant, look: BiomeLook) {
    const r = rng(gt.look ^ 0x6a11);
    const R = gt.r / 50;
    // Darker than the small rocks (they're far bigger, and mustn't outshine the ship).
    const base = shade(look.rock[Math.floor(r() * look.rock.length)], look.dustKind === "frost" ? 0.4 : 0.62);
    // A cluster of overlapping lumps (so its edge is a rough coast, not a disc), the middle ones
    // highest. Low overall: its top stays below the hull's deck.
    const lumps = 5 + Math.floor(r() * 3);
    for (let i = 0; i < lumps; i++) {
      const a = (i / lumps) * Math.PI * 2 + r() * 0.8, d = i === 0 ? 0 : R * (0.3 + r() * 0.3);
      const s = i === 0 ? R * 0.75 : R * (0.38 + r() * 0.25);
      const m = mesh(giantGeo(gt.look + i * 7), rock(shade(base, 0.9 + r() * 0.2), { size: 15, lamp: 0.22, molten: look.dustKind === "ember" ? 0xff6a1a : 0 }), Math.cos(a) * d, 0, Math.sin(a) * d);
      m.scale.set(s, s * (i === 0 ? 0.3 : 0.22 + r() * 0.08), s * (0.8 + r() * 0.3));
      m.rotation.y = r() * Math.PI * 2;
      m.position.y = -s * 0.1;
      this.root.add(m);
    }
    // Boulders round its foot and on top.
    for (let i = 0; i < 7; i++) {
      const a = r() * Math.PI * 2, d = R * (0.8 + r() * 0.35), s = R * (0.04 + r() * 0.06);
      const b = mesh(giantGeo(gt.look + 11 + i), rock(shade(look.rock[i % look.rock.length], look.dustKind === "frost" ? 0.6 : 0.75), { size: 6, lamp: 0.22, molten: look.dustKind === "ember" ? 0xff6a1a : 0 }), Math.cos(a) * d, 0, Math.sin(a) * d);
      b.scale.set(s, s * 0.7, s);
      b.rotation.y = r() * 6;
      this.root.add(b);
    }
    // The biome's touch.
    if (look.dustKind === "frost") {
      for (let i = 0; i < 4; i++) {
        const a = r() * Math.PI * 2, d = R * r() * 0.6;
        const sp = new THREE.Mesh(new THREE.ConeGeometry(R * 0.05, R * (0.14 + r() * 0.1), 5), new THREE.MeshToonMaterial({ color: look.ice, emissive: look.ice, emissiveIntensity: 0.2 }));
        sp.position.set(Math.cos(a) * d, R * 0.22, Math.sin(a) * d);
        sp.rotation.set((r() - 0.5) * 0.6, 0, (r() - 0.5) * 0.6);
        sp.castShadow = true;
        this.root.add(sp);
      }
    } else if (look.dustKind === "ember") {
      // (Its cracks run molten, see rock.ts; the heat hangs over it.)
      for (let i = 0; i < 4; i++) {
        const a = r() * Math.PI * 2, d = R * r() * 0.5;
        const gl = glow(0xff6a2a, R * (0.5 + r() * 0.4), 0.3); gl.position.set(Math.cos(a) * d, R * 0.24, Math.sin(a) * d); this.root.add(gl); this.glows.push(gl);
      }
    } else if (look.dustKind === "plankton") {
      for (let i = 0; i < 10; i++) {
        const a = r() * Math.PI * 2, d = R * (0.2 + r() * 0.55);
        const col = [0x6af8ff, 0xff7ad8, 0x9affb8][i % 3];
        const tuft = mesh(new THREE.SphereGeometry(R * 0.035, 8, 6), lit(col), Math.cos(a) * d, R * 0.2, Math.sin(a) * d);
        tuft.castShadow = false;
        this.root.add(tuft);
        const gl = glow(col, R * 0.16, 0.5); gl.position.copy(tuft.position); this.root.add(gl); this.glows.push(gl);
      }
    }
    this.root.position.copy(P(gt.x, gt.y));
  }
  update(t: number) { this.glows.forEach((g, i) => { (g.material as THREE.SpriteMaterial).opacity = 0.3 + Math.sin(t * 1.3 + i * 1.7) * 0.12; }); }
}

// ------------------------------------------------------------------ ion storm cells

/** A lumpy thunderhead puff: overlapping round billows with a firm (slightly soft) edge, lit from
 *  the top and shaded underneath (white to grey; the sprite colour tints it). */
const cloudTexs: THREE.Texture[] = [];
function cloudTex(i: number) {
  if (cloudTexs[i]) return cloudTexs[i];
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const r = rng(0xc10d + i * 977);
  g.filter = "blur(5px)";
  g.fillStyle = "#fff";
  for (let k = 0; k < 9; k++) {
    const a = r() * Math.PI * 2, d = r() * 52;
    g.beginPath();
    g.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d * 0.8, 38 + r() * 34, 0, Math.PI * 2);
    g.fill();
  }
  g.filter = "none";
  g.globalCompositeOperation = "source-atop";
  const sh = g.createLinearGradient(0, 40, 0, 230);
  sh.addColorStop(0, "#ffffff"); sh.addColorStop(0.55, "#9a9aa8"); sh.addColorStop(1, "#4a4a58");
  g.fillStyle = sh; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return (cloudTexs[i] = t);
}

/** A forked lightning bolt as a flat ribbon (additive), between two points (m, local). */
function boltGeo(a: THREE.Vector2, b: THREE.Vector2, r: () => number, w = 0.14) {
  const pts: THREE.Vector2[] = [a.clone()];
  const n = 7;
  const d = b.clone().sub(a), nrm = new THREE.Vector2(-d.y, d.x).normalize();
  for (let i = 1; i < n; i++) pts.push(a.clone().addScaledVector(d, i / n).addScaledVector(nrm, (r() - 0.5) * d.length() * 0.22));
  pts.push(b.clone());
  // A fork off the middle.
  const m = pts[3], fork = [m.clone(), m.clone().addScaledVector(d, 0.18).addScaledVector(nrm, d.length() * 0.2 * (r() < 0.5 ? -1 : 1))];
  const pos: number[] = [];
  const strip = (ps: THREE.Vector2[], ww: number) => {
    for (let i = 1; i < ps.length; i++) {
      const p = ps[i - 1], q = ps[i], e = q.clone().sub(p), o = new THREE.Vector2(-e.y, e.x).normalize().multiplyScalar(ww);
      pos.push(p.x + o.x, 0, p.y + o.y, p.x - o.x, 0, p.y - o.y, q.x + o.x, 0, q.y + o.y, p.x - o.x, 0, p.y - o.y, q.x - o.x, 0, q.y - o.y, q.x + o.x, 0, q.y + o.y);
    }
  };
  strip(pts, w); strip(fork, w * 0.6);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return geo;
}

class StormView {
  root = new THREE.Group();
  private puffs: { s: THREE.Sprite; a: number; d: number; sp: number; base: number; col: THREE.Color }[] = [];
  private cores: THREE.Sprite[] = [];
  private sparks: THREE.Sprite[] = [];
  private bolts: THREE.Mesh[] = [];
  private boltGlow = glow(0xcfe8ff, 6, 0);
  private boltT = 0;
  private nextBolt = 0;
  private r: () => number;
  private R: number;
  private tmp = new THREE.Color();
  private static FLASH = new THREE.Color(0xc8d8ff);
  constructor(st: Storm) {
    const r = this.r = rng(st.look ^ 0x570);
    const R = this.R = st.r / 50;
    // The cloud mass, in two layers (normal blending, so it reads as a solid thunderhead against
    // the dark): a near-black core, then lit billows heaped on its top edge (the side toward the
    // camera), so it has a shape and a rim you can see from across the room.
    const dark = [0x15172e, 0x1c1a36, 0x141e38, 0x21193a];
    for (let i = 0; i < 14; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * R * 0.55;
      const base = 0.92;
      const col = new THREE.Color(dark[i % 4]);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex(i % 3), color: col, transparent: true, opacity: base, depthWrite: false }));
      const size = R * (0.7 + r() * 0.45);
      sp.scale.set(size, size * 0.85, 1);
      sp.layers.set(1);
      sp.position.set(Math.cos(a) * d, 0.1 + r() * 0.3, Math.sin(a) * d);
      this.root.add(sp);
      this.puffs.push({ s: sp, a, d, sp: (r() - 0.5) * 0.05, base, col });
    }
    const lit = [0x4a5494, 0x584c96, 0x40508a, 0x6658a4];
    for (let i = 0; i < 16; i++) {
      // Billows round the upper rim (screen-up = -z), smaller and lighter.
      const a = -Math.PI / 2 + (r() - 0.5) * Math.PI * 1.5, d = R * (0.35 + r() * 0.3);
      const base = 0.85;
      const col = new THREE.Color(lit[i % 4]);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex(3 + (i % 3)), color: col, transparent: true, opacity: base, depthWrite: false }));
      const size = R * (0.34 + r() * 0.3);
      sp.scale.set(size, size * 0.8, 1);
      sp.layers.set(1);
      sp.position.set(Math.cos(a) * d, 0.6 + r() * 0.3, Math.sin(a) * d);
      this.root.add(sp);
      this.puffs.push({ s: sp, a, d, sp: (r() - 0.5) * 0.04, base, col });
    }
    // Cold light glowing deep inside.
    for (let i = 0; i < 4; i++) {
      const g = glow([0x6a8aff, 0x9a7aff, 0x7ab8ff][i % 3], R * (0.3 + r() * 0.2), 0.12);
      const a = r() * Math.PI * 2, d = r() * R * 0.35;
      g.position.set(Math.cos(a) * d, 1, Math.sin(a) * d);
      this.root.add(g);
      this.cores.push(g);
    }
    // Crackles round its rim.
    for (let i = 0; i < 10; i++) {
      const g = glow(i % 2 ? 0xcfe8ff : 0xb89aff, 1.2 + r() * 1.0, 0);
      const a = r() * Math.PI * 2, d = R * (0.5 + r() * 0.12);
      g.position.set(Math.cos(a) * d, 1.2, Math.sin(a) * d);
      this.root.add(g);
      this.sparks.push(g);
    }
    for (let i = 0; i < 2; i++) {
      const bmat = additive(0xf0f6ff, 0);
      bmat.side = THREE.DoubleSide;
      const b = onLayer1(new THREE.Mesh(new THREE.BufferGeometry(), bmat));
      b.position.y = 1.3;
      b.renderOrder = 6; // over the cloud
      this.root.add(b);
      this.bolts.push(b);
    }
    this.boltGlow.renderOrder = 6;
    this.root.add(this.boltGlow);
    this.nextBolt = r() * 1.5;
  }
  update(st: Storm, t: number, dt: number, inside: boolean) {
    this.root.position.copy(P(st.x, st.y));
    this.nextBolt -= dt;
    if (this.nextBolt <= 0) {
      // A crack of forked lightning right across the cell (sometimes two), and the whole cloud
      // lights up from inside.
      this.nextBolt = 0.6 + this.r() * (inside ? 0.9 : 1.8);
      const r = this.r, R = this.R;
      let mid = new THREE.Vector2();
      this.bolts.forEach((bm, i) => {
        if (i > 0 && r() < 0.5) { bm.visible = false; return; }
        bm.visible = true;
        const a = r() * Math.PI * 2, b = a + Math.PI * (0.7 + r() * 0.5);
        const A = new THREE.Vector2(Math.cos(a), Math.sin(a)).multiplyScalar(R * (0.4 + r() * 0.25));
        const B = new THREE.Vector2(Math.cos(b), Math.sin(b)).multiplyScalar(R * (0.4 + r() * 0.3));
        bm.geometry.dispose();
        bm.geometry = boltGeo(A, B, r, 0.32);
        if (i === 0) mid = A.clone().add(B).multiplyScalar(0.5);
      });
      this.boltGlow.position.set(mid.x, 1.4, mid.y);
      this.boltT = 1;
    }
    this.boltT = Math.max(0, this.boltT - dt * 4);
    const flick = this.boltT > 0 ? (Math.sin(t * 80) > -0.3 ? 1 : 0.3) * this.boltT : 0;
    for (const p of this.puffs) {
      const a = p.a + t * p.sp;
      p.s.position.x = Math.cos(a) * p.d; p.s.position.z = Math.sin(a) * p.d;
      const m = p.s.material as THREE.SpriteMaterial;
      m.opacity = p.base * (inside ? 0.7 : 1) * (0.9 + noise1(t * 0.4 + p.a * 3, 5) * 0.1);
      m.color.copy(this.tmp.copy(p.col).lerp(StormView.FLASH, flick * 0.55));
    }
    for (const bm of this.bolts) (bm.material as THREE.MeshBasicMaterial).opacity = flick;
    (this.boltGlow.material as THREE.SpriteMaterial).opacity = flick * 0.8;
    this.boltGlow.scale.setScalar(this.R * 1.3);
    this.sparks.forEach((g, i) => { (g.material as THREE.SpriteMaterial).opacity = noise1(t * 3 + i * 7.3, 2) > 0.72 ? 0.9 : 0; });
    this.cores.forEach((c, i) => { (c.material as THREE.SpriteMaterial).opacity = 0.1 + Math.sin(t * 1.7 + i * 2) * 0.04 + flick * 0.5; });
  }
}

// ------------------------------------------------------------------ the derelict

/** The dead ship's model, built along +X (its nose) from its class and seed; about 2r long. */
function wreckModel(sp: Setpiece, lights: { m: THREE.Sprite; ph: number; col: number }[], vents: THREE.Vector3[], crateSpots: THREE.Vector3[]) {
  const r = rng(sp.look ^ 0xdead);
  const R = sp.r / 50;
  const g = new THREE.Group();
  // Cold, dead colours: nothing on it is lit any more but a few emergency lights.
  const coldHull = [0x23262c, 0x282422, 0x212826, 0x24262e][Math.floor(r() * 4)];
  const hull = capToon(coldHull), dark = capToon(shade(coldHull, 0.55)), rust = capToon(0x3e2218), pale = capToon(shade(coldHull, 1.25));
  const blackGlass = capToon(0x1a1c24);
  const front = new THREE.Group(), back = new THREE.Group();
  g.add(front, back);
  // It broke its back: the stern half lists and drifts a little apart.
  const brk = -0.1 + r() * 0.3;
  back.position.x = -0.25 * R;
  back.rotation.set((r() - 0.5) * 0.12, 0.08 + r() * 0.1, (r() - 0.5) * 0.15);
  const light = (parent: THREE.Object3D, x: number, y: number, z: number, col: number) => {
    const m = glow(col, 2.2, 0.8);
    m.position.set(x, y, z);
    parent.add(m);
    lights.push({ m, ph: r() * 10, col });
  };
  const L = R * 2.3;
  switch (sp.wreck) {
    case "liner": {
      // A long rounded hull, rows of dark windows (a few still lit), a cracked observation dome.
      const W = R * 0.62;
      for (const [grp, x0, x1] of [[front, brk * R, L / 2], [back, -L / 2, brk * R - 0.2]] as const) {
        const len = x1 - x0;
        const body = mesh(new THREE.CapsuleGeometry(W / 2, Math.max(0.2, len - W), 8, 20), hull, (x0 + x1) / 2, 0.2, 0);
        body.rotation.z = Math.PI / 2;
        body.scale.set(0.55, 1, 1);
        grp.add(body);
        for (let row = 0; row < 2; row++) for (let x = x0 + 0.6; x < x1 - 0.6; x += 0.55) {
          const on = r() < 0.08;
          for (const sd of [-1, 1]) {
            const w = mesh(new THREE.BoxGeometry(0.28, 0.16, 0.05), on ? lit(0x9affd0) : blackGlass, x, 0.2 + row * 0.22, sd * W * 0.5 * (1.0 - row * 0.1));
            w.castShadow = false;
            grp.add(w);
            if (on && sd > 0) light(grp, x, 0.5, sd * W * 0.55, 0x8affc8);
          }
        }
        // Promenade skylights along its back: dark, one or two still glowing.
        for (let x = x0 + 0.8; x < x1 - 0.8; x += 0.7) for (const sd of [-1, 1]) {
          const on = r() < 0.06;
          const w = mesh(new THREE.BoxGeometry(0.4, 0.06, 0.22), on ? lit(0x9affd0) : blackGlass, x, 0.2 + 0.55 * W * 0.46, sd * W * 0.2);
          w.castShadow = false;
          grp.add(w);
          if (on) light(grp, x, 0.2 + 0.55 * W * 0.5, sd * W * 0.2, 0x8affc8);
        }
        grp.add(mesh(new THREE.BoxGeometry(len * 0.8, 0.05, 0.16), capToon(0x5a5040), (x0 + x1) / 2, 0.2 + 0.55 * W * 0.5, 0));
      }
      const dome = mesh(new THREE.SphereGeometry(W * 0.32, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), capToon(0x1e262e), L * 0.3, 0.2 + 0.55 * W * 0.4, 0);
      front.add(dome);
      for (let i = 0; i < 4; i++) front.add(mesh(new THREE.BoxGeometry(0.05, 0.02, W * 0.6), capToon(0x8a98a0), L * 0.3 + (i - 1.5) * 0.25, 0.2 + 0.55 * W * 0.4 + W * 0.3, (r() - 0.5) * 0.3).rotateY(r() * 2));
      break;
    }
    case "miner": {
      // Squat and wide, two great drill arms reaching forward, an ore hopper on its back.
      const W = R * 0.95, len = L * 0.7;
      front.add(mesh(new THREE.BoxGeometry(len * 0.55, 0.9, W), hull, len * 0.12, 0.2, 0));
      back.add(mesh(new THREE.BoxGeometry(len * 0.45, 0.8, W * 0.9), hull, -len * 0.3, 0.15, 0));
      back.add(mesh(new THREE.BoxGeometry(len * 0.32, 0.7, W * 0.6), rust, -len * 0.32, 0.75, 0));
      for (let i = 0; i < 3; i++) back.add(mesh(new THREE.DodecahedronGeometry(0.35 + r() * 0.2, 0), capToon(0x4a3e36), -len * 0.32 + (r() - 0.5) * 1.2, 1.15, (r() - 0.5) * 1.2));
      // Deck plating seams, a hazard-striped edge and a cabin with a dark window.
      for (let i = 0; i < 4; i++) front.add(mesh(new THREE.BoxGeometry(0.06, 0.04, W * 0.9), dark, len * (-0.12 + i * 0.12), 0.67, 0));
      for (let i = 0; i < 3; i++) back.add(mesh(new THREE.BoxGeometry(len * 0.4, 0.04, 0.06), dark, -len * 0.3, 0.57, (i - 1) * W * 0.3));
      for (let i = 0; i < 7; i++) front.add(mesh(new THREE.BoxGeometry(0.3, 0.06, W / 7 * 0.5), capToon(i % 2 ? 0x1a1a1a : 0x7a6420), len * 0.39, 0.66, (i - 3) * W / 7));
      const winM = mesh(new THREE.BoxGeometry(0.06, 0.25, 0.7), blackGlass, len * 0.25 + 0.46, 0.9, 0);
      winM.castShadow = false;
      front.add(winM);
      for (const sd of [-1, 1]) {
        const arm = new THREE.Group();
        arm.scale.setScalar(Math.max(1, R / 5));
        arm.position.set(len * 0.38, 0.3, sd * W * 0.32);
        arm.rotation.y = sd * (0.12 + r() * 0.2) - (sd < 0 ? 0.35 : 0);
        arm.add(mesh(new THREE.BoxGeometry(1.6, 0.36, 0.36), dark, 0.8, 0, 0));
        const drill = mesh(new THREE.ConeGeometry(0.42, 1.5, 10), capToon(0x6a5e48), 2.2, 0, 0);
        drill.rotation.z = -Math.PI / 2;
        arm.add(drill);
        for (let k = 0; k < 3; k++) arm.add(mesh(new THREE.TorusGeometry(0.36 - k * 0.09, 0.04, 4, 14), dark, 1.75 + k * 0.32, 0, 0).rotateY(Math.PI / 2));
        front.add(arm);
      }
      front.add(mesh(new THREE.BoxGeometry(0.9, 0.5, 0.9), capToon(0x1a1e24), len * 0.25, 0.85, 0));
      light(front, len * 0.25, 1.0, 0.46, 0xffb050);
      break;
    }
    case "warship": {
      // A sharp armoured wedge, dead turrets, a snapped mast.
      const W = R * 0.8;
      const wedge = (grp: THREE.Group, x0: number, x1: number, w0: number, w1: number) => {
        const sh = new THREE.Shape();
        sh.moveTo(x0, -w0 / 2); sh.lineTo(x1, -w1 / 2); sh.lineTo(x1, w1 / 2); sh.lineTo(x0, w0 / 2); sh.closePath();
        const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.7, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 1 });
        const m = mesh(geo, hull);
        m.rotation.x = -Math.PI / 2;
        m.position.y = -0.1;
        grp.add(m);
      };
      wedge(front, brk * R, L / 2, W * 0.75, 0.2);
      wedge(back, -L / 2, brk * R - 0.2, W, W * 0.8);
      for (let i = 0; i < 4; i++) {
        const grp = i < 2 ? front : back;
        const x = i < 2 ? brk * R + 0.9 + i * 1.6 : -L / 2 + 1.2 + (i - 2) * 1.8;
        const tur = new THREE.Group();
        tur.position.set(x, 0.75, 0);
        tur.add(mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.3, 12), dark));
        const bar = mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.1, 8), dark, 0.5, 0.1, 0);
        bar.rotation.z = Math.PI / 2;
        tur.add(bar);
        tur.rotation.y = (r() - 0.5) * 2.5;
        tur.rotation.z = (r() - 0.5) * 0.3;
        grp.add(tur);
      }
      for (let i = 0; i < 5; i++) { front.add(mesh(new THREE.BoxGeometry(0.06, 0.04, W * 0.5 * (1 - i * 0.17)), dark, brk * R + 0.5 + i * (L / 2 - brk * R) / 5, 0.72, 0)); }
      front.add(mesh(new THREE.BoxGeometry(L / 2 - brk * R - 1, 0.04, 0.1), capToon(0x5a2420), (L / 2 + brk * R) / 2, 0.73, 0));
      back.add(mesh(new THREE.BoxGeometry(L / 2 + brk * R - 1, 0.04, 0.1), capToon(0x5a2420), (-L / 2 + brk * R) / 2, 0.73, 0));
      for (let i = 0; i < 5; i++) back.add(mesh(new THREE.BoxGeometry(0.8, 0.06, 0.5), pale, -L / 2 + 0.6 + i * 0.9, 0.73, (i % 2 ? 1 : -1) * W * 0.25));
      const mast = mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.6, 6), dark, brk * R + 0.3, 1.1, 0);
      mast.rotation.z = 0.9;
      front.add(mast);
      light(back, -L / 2 + 0.6, 0.9, 0, 0xff5a4a);
      break;
    }
    default: {
      // Freighter: a long spine, rows of containers (some torn open), a bridge tower at the bow.
      const W = R * 0.7;
      front.add(mesh(new THREE.BoxGeometry(L / 2 - brk * R, 0.5, W * 0.45), dark, (L / 2 + brk * R) / 2, 0.15, 0));
      back.add(mesh(new THREE.BoxGeometry(L / 2 + brk * R - 0.2, 0.5, W * 0.45), dark, (-L / 2 + brk * R - 0.2) / 2, 0.15, 0));
      const cols = [0x2a2c32, 0x262a30, 0x30302e, 0x3a2420, 0x1e2a30];
      for (let x = -L / 2 + 1.0; x < L / 2 - 1.8; x += 1.05) {
        const grp = x > brk * R ? front : back;
        if (Math.abs(x - brk * R) < 0.7 || r() < 0.35) {
          // Torn away: bare ribs over the spine.
          if (Math.abs(x - brk * R) >= 0.7) {
            const rib = mesh(new THREE.TorusGeometry(W * 0.42, 0.07, 4, 12, Math.PI), dark, x, 0.4, 0);
            rib.rotation.y = Math.PI / 2;
            grp.add(rib);
          }
          continue;
        }
        for (const sd of [-1, 1]) {
          const h = 0.5 + Math.floor(r() * 2) * 0.45;
          const c = mesh(new THREE.BoxGeometry(0.95, h, W * 0.42), capToon(cols[Math.floor(r() * cols.length)]), x, 0.4 + h / 2, sd * W * 0.25);
          if (r() < 0.3) c.rotation.set((r() - 0.5) * 0.3, (r() - 0.5) * 0.5, (r() - 0.5) * 0.3);
          grp.add(c);
        }
      }
      front.add(mesh(new THREE.BoxGeometry(1.2, 1.2, W * 0.8), hull, L / 2 - 1.0, 0.75, 0));
      const bridge = mesh(new THREE.BoxGeometry(0.2, 0.3, W * 0.6), blackGlass, L / 2 - 0.38, 1.05, 0);
      bridge.castShadow = false;
      front.add(bridge);
      front.add(mesh(new THREE.ConeGeometry(W * 0.5, 1.2, 4), hull, L / 2 + 0.1, 0.2, 0).rotateZ(-Math.PI / 2).rotateY(Math.PI / 4));
      for (const sd of [-1, 1]) back.add(mesh(new THREE.CylinderGeometry(0.42, 0.55, 0.9, 12), dark, -L / 2 - 0.1, 0.25, sd * 0.6).rotateZ(Math.PI / 2));
      light(front, L / 2 - 0.4, 1.4, 0, 0x8affc8);
      break;
    }
  }
  // The torn edges at the break: jagged plates and bent girders sticking out of both halves.
  for (const [grp, sd] of [[front, 1], [back, -1]] as const) {
    for (let i = 0; i < 4; i++) {
      const p = mesh(new THREE.BoxGeometry(0.5 + r() * 0.6, 0.05, 0.3 + r() * 0.4), i % 2 ? rust : pale, brk * R - (sd < 0 ? 0.2 : 0) + sd * (r() * 0.3), 0.2 + r() * 0.5, (r() - 0.5) * R * 0.5);
      p.rotation.set(r() * 2, r() * 2, r() * 2);
      grp.add(p);
    }
    for (let i = 0; i < 2; i++) {
      const gd = mesh(new THREE.BoxGeometry(1.2, 0.08, 0.08), dark, brk * R - sd * 0.1, 0.3 + i * 0.3, (i - 0.5) * 0.6);
      gd.rotation.set(0, (r() - 0.5) * 1.2, (r() - 0.5) * 0.8);
      grp.add(gd);
    }
    vents.push(new THREE.Vector3(brk * R, 0.5, (r() - 0.5) * 0.5));
  }
  // Rust streaks and a dead emergency light or two.
  for (let i = 0; i < 6; i++) {
    const grp = i % 2 ? front : back;
    const x = (i % 2 ? 1 : -1) * (0.6 + r() * (L / 2 - 1.4));
    grp.add(mesh(new THREE.BoxGeometry(0.4 + r() * 0.5, 0.02, 0.18), rust, x, 0.75 + (sp.wreck === "freighter" ? 0.0 : -0.25), (r() - 0.5) * 0.6));
  }
  light(back, -L / 2 + 0.4, 0.8, 0.3, 0x8affc8);
  light(front, brk * R + 0.4, 0.9, -0.3, 0xffb050);
  // Where its crates sit: in a row along its back, both halves.
  const n = sp.count;
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    crateSpots.push(new THREE.Vector3(-L * 0.36 + k * L * 0.72, sp.wreck === "freighter" ? 1.5 : sp.wreck === "miner" ? 0.75 : sp.wreck === "liner" ? 0.3 + 0.55 * R * 0.31 : 0.95, ((i % 2) - 0.5) * 0.7));
  }
  return { g, front, back };
}

class DerelictView {
  root = new THREE.Group();
  private model: THREE.Group;
  private lights: { m: THREE.Sprite; ph: number; col: number }[] = [];
  private vents: THREE.Vector3[] = [];
  private crates: THREE.Group[] = [];
  private eerie: THREE.Sprite;
  private ring: THREE.Mesh;
  private ringMat = additive(0xffd27a, 0);
  private tether: THREE.Mesh;
  private tetherMat = additive(0xffe2a0, 0);
  private ventT = 0;
  doneT = -1;
  eatenT = -1;
  constructor(sp: Setpiece) {
    const spots: THREE.Vector3[] = [];
    const { g } = wreckModel(sp, this.lights, this.vents, spots);
    this.model = g;
    this.model.rotation.y = -sp.angle;
    // A slow list, so it sits wrong in space.
    this.model.rotation.x = 0.06;
    this.root.add(this.model);
    spots.forEach((p, i) => {
      const c = crateModel(sp.crate, sp.look + i * 31);
      c.scale.setScalar(1.6);
      c.position.copy(p);
      this.model.add(c);
      this.crates.push(c);
    });
    // A cold green-teal glow under it (the emergency lights inside, still on after everything).
    this.eerie = glow(0x5affc0, (sp.r / 50) * 2.4, 0.12);
    this.eerie.position.y = -0.5;
    this.root.add(this.eerie);
    // The goal: a slim gold ring just outside its reach.
    this.ring = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 128), this.ringMat));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.05;
    this.root.add(this.ring);
    this.tether = onLayer1(new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 0.08), this.tetherMat));
    this.root.add(this.tether);
    this.root.position.copy(P(sp.x, sp.y));
  }
  update(s: GameState, sp: Setpiece, t: number, dt: number, fx: Fx) {
    const R = sp.r / 50;
    // Crates still aboard it.
    const left = sp.count - sp.caught;
    this.crates.forEach((c, i) => { c.visible = i < left && sp.state !== "eaten"; });
    const dead = sp.state === "done" || sp.state === "eaten";
    if (sp.state === "done" && this.doneT < 0) this.doneT = 0;
    if (this.doneT >= 0) this.doneT += dt;
    // Its lights blink unevenly; emptied, they gutter out one by one.
    this.lights.forEach((l, i) => {
      const on = noise1(t * 0.7 + l.ph, 3) > 0.42 || Math.sin(t * 1.3 + l.ph) > 0.85;
      const fade = this.doneT >= 0 ? clamp(1 - (this.doneT - i * 0.4) / 0.6) : 1;
      (l.m.material as THREE.SpriteMaterial).opacity = (on ? 0.8 : 0.08) * fade;
    });
    (this.eerie.material as THREE.SpriteMaterial).opacity = (0.1 + Math.sin(t * 0.6) * 0.03) * (dead ? 0.3 : 1);
    this.model.position.y = Math.sin(t * 0.35) * 0.08;
    this.model.rotation.z = Math.sin(t * 0.21) * 0.02;
    // Venting gas from the break now and then.
    this.ventT -= dt;
    if (!dead && this.ventT <= 0 && this.vents.length) {
      this.ventT = 0.25;
      const v = this.vents[Math.floor(Math.random() * this.vents.length)].clone();
      this.model.localToWorld(v);
      this.root.parent?.worldToLocal(v);
      fx.burst({ x: v.x, y: v.y, z: v.z, n: 1, color: 0xc8d8d0, speed: 0.6, size: 0.7, life: 2.2, grow: 1.6, drag: 0.3, solid: true });
    }
    // The goal ring (slim, just outside the salvage reach).
    const goal = sp.goal && !dead;
    this.ringMat.opacity = damp(this.ringMat.opacity, goal ? (sp.needsYou ? 0.45 + Math.sin(t * 3) * 0.2 : 0.3) : 0, 4, dt);
    this.ring.visible = this.ringMat.opacity > 0.01;
    this.ring.scale.setScalar((sp.r + T.salvageReach * 0.6) / 50);
    // The tether: from a hatch being held alongside to the wreck's hull.
    let tw = 0;
    if (!dead && sp.caught < sp.count) {
      for (const h of s.things) {
        if (h.kind !== "hatch" || (h.user === null && h.arm === null)) continue;
        const p = hatchPoint(s, h);
        const d = Math.hypot(p.x - sp.x, p.y - sp.y);
        if (d > sp.r + T.salvageReach) continue;
        // From the hatch (lifted to the deck) to the nearest point of its hull.
        const a = P(p.x, p.y, WORLD_SINK + 0.3); a.z += WORLD_SINK * SINK;
        const ex = sp.x + ((p.x - sp.x) / d) * sp.r * 0.8, ey = sp.y + ((p.y - sp.y) / d) * sp.r * 0.8;
        const b = P(ex, ey, 0.6);
        const ap = a.clone().sub(this.root.position), bp = b.clone().sub(this.root.position);
        this.tether.position.copy(ap.clone().add(bp).multiplyScalar(0.5));
        this.tether.scale.x = ap.distanceTo(bp);
        this.tether.lookAt(this.root.localToWorld(bp.clone()));
        this.tether.rotateY(Math.PI / 2);
        tw = 1;
        break;
      }
    }
    this.tetherMat.opacity = damp(this.tetherMat.opacity, tw * (0.55 + Math.sin(t * 12) * 0.2), 8, dt);
    this.tether.visible = this.tetherMat.opacity > 0.02;
    // Eaten: it sinks into the dark.
    if (sp.state === "eaten") {
      if (this.eatenT < 0) this.eatenT = 0;
      this.eatenT += dt;
      const k = smooth(clamp(this.eatenT / 2.4));
      this.root.scale.setScalar(Math.max(0.01, 1 - k * 0.6));
      this.root.position.y = -k * 4;
      this.root.visible = k < 1;
    }
    void R;
  }
}

// ------------------------------------------------------------------ all of it

export class LandmarksView {
  group = new THREE.Group();
  private sys: StarSystem | null = null;
  private giants: GiantView[] = [];
  private storms = new Map<number, StormView>();
  private derelict: DerelictView | null = null;

  constructor(private fx: Fx) {}

  private build(sys: StarSystem) {
    for (const g of this.giants) this.group.remove(g.root);
    for (const v of this.storms.values()) this.group.remove(v.root);
    if (this.derelict) this.group.remove(this.derelict.root);
    this.giants = []; this.storms.clear(); this.derelict = null;
    const look = biomeLook(sys.biome);
    for (const gt of sys.giants) { const v = new GiantView(gt, look); this.giants.push(v); this.group.add(v.root); }
    if (sys.setpiece.kind === "derelict") { this.derelict = new DerelictView(sys.setpiece); this.group.add(this.derelict.root); }
  }

  /** Where the derelict sits (world group coords), or null. */
  derelictAt() { return this.derelict?.root.position.clone() ?? null; }

  update(s: GameState, t: number, dt: number) {
    const sys = s.system;
    if (sys !== this.sys) { this.sys = sys; if (sys) this.build(sys); else this.build({ giants: [], storms: [], setpiece: { kind: "none" } } as unknown as StarSystem); }
    this.group.visible = !!sys && (s.phase === "system" || s.phase === "jump" || s.phase === "lost" || s.phase === "won");
    if (!sys) return;
    for (const g of this.giants) g.update(t);
    const seen = new Set<number>();
    for (const st of sys.storms) {
      seen.add(st.id);
      let v = this.storms.get(st.id);
      if (!v) { v = new StormView(st); this.storms.set(st.id, v); this.group.add(v.root); }
      v.update(st, t, dt, s.ship.inStorm && Math.hypot(st.x - s.ship.pos.x, st.y - s.ship.pos.y) < st.r);
    }
    for (const [id, v] of this.storms) if (!seen.has(id)) { this.group.remove(v.root); this.storms.delete(id); }
    if (this.derelict) this.derelict.update(s, sys.setpiece, t, dt, this.fx);
  }
}
