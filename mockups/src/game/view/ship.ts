// The ship (rules v2, procedural): drawn from the run's floor plan (`state.hull`, loaded into
// sim/grid.ts by useHull) and rebuilt whenever `hull.key` changes. One merged hull with one-tile
// walls and a calm tiled floor; the delivery pad, the power line from the Core up to the helm, the
// helm console (with the jump drive), the Core and its lever, the engines.
//
// Each hull STYLE has its own silhouette dressing, trim and colors, picked and tinted from the hull
// seed: dart (sleek and pale, a pointed nose cone, swept stern fins), barge (boxy olive with hazard
// bumpers and rivets), round (cream with a glass nose dome and portholes), hauler (rust orange,
// cargo ribs, a bubble cockpit, four engines), winged (deep blue with gold trim and real wings).
// Every MODULE (bolt-on room) wears its own look from its `look` seed: a gun bay's armor and
// chevrons, a hatch bay's docking collar, a cargo hold's ribs and strapped crates, a lounge's warm
// windows and rug, an engine pod's nacelle, a lamp mast, a deck section's railings.
//
// While someone carries a module box, every attach point that takes its kind shows outside the hull
// (green arrow = it fits; red with a small icon = why not: engines go at the stern on the spine,
// rooms on either side) and a ghost of the room sits where it would go (red where `placeTile.ok`
// says no).
// When one bolts on, the room slides in from outside, clamps bite, sparks run along the seam, and
// the hull joins up (`boltOn`). A round hull is drawn as a
// portholed tub; stacked engine rooms each carry their own nacelles.
import * as THREE from "three";
import { glow, lit, mesh, onLayer1, PAL, shade, toon, toonGradient } from "../../three/kit";
import {
  CORE_TILE, GRID_H, GRID_W, GRID_X0, GRID_Y0, HELM_SEAT, LINE_TILES, PAD_TILES, TILE, WALL_SPOTS, idx, tileAt, tileCenter, tileKind,
} from "../sim/grid.ts";
import { T } from "../sim/tuning.ts";
import { fitsKind } from "../sim/hull.ts";
import type { AttachPoint, GameState, HullStyle, ModuleKind, PowerKind, ShipModule } from "../sim/types.ts";
import { MISC, THING_ICONS } from "../ui/icons.ts";
import { MODULE_WORDS, ROOM_NAMES } from "../ui/words.ts";
import { Beckon } from "./beckon";
import { P, POWER_HEX, X, Z, additive, clamp, damp, noise1, picture, smooth, svgTexture } from "./common";
import { wordSprite } from "./fx";

/** The hull shell's top (the plated band round the cabin): guns and hatches sit on it. */
export const WALL_H = 0.36;
/** The cabin's bulkhead: a low wall round the deck with an inner face you can see (darker, in the
 *  interior's paint) under a trim cap, standing on the hull shell. */
const RIM_H = 0.64, RIM_W = 15;
/** The walls between rooms, and the tall back walls (the ones that face the camera, so they hide
 *  nothing: they carry each room's name, its windows and pipes, and leave the floor clear). */
const INNER_H = 0.74, BACK_H = 1.28;
/** Where things sit on the floor (the plates' top). */
export const FLOOR_Y = 0.06;

/** The Core, the jump drive (on the helm console), the pilot's seat and the lever (layout px);
 *  updated in place whenever the ship is rebuilt. */
export const SPOTS = { core: { x: 880, y: 540 }, drive: { x: 880, y: 300 }, seat: { x: 880, y: 330 }, lever: { x: 824, y: 540 } };
/** The ship's solid bounds (layout px), updated on rebuild: for the camera and effects. */
export const SHIP_BOX = { x0: 600, y0: 200, x1: 1160, y1: 900, cx: 880, cy: 550, w: 560, h: 700, nose: { x: 880, y: 200 } };

/** A tiny seeded generator (mulberry32). */
export function rng(seed: number) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const mix = (a: number, b: number, k: number) => new THREE.Color(a).lerp(new THREE.Color(b), k).getHex();

// ------------------------------------------------------------------ the five hull styles

interface StyleLook {
  hull: number[]; trim: number[]; accent: number[]; belly: number; floor: number;
  engines: number; engineR: number;
}
const STYLES: Record<HullStyle, StyleLook> = {
  dart: { hull: [0xe6e2d8, 0xd6dce6, 0xeee2c8], trim: [0x2c3a5c, 0x3a2c4a], accent: [0xd24b3a, 0x2f6fd0, 0xe9a23a], belly: 0x5a6070, floor: 0x6a6e78, engines: 2, engineR: 0.3 },
  barge: { hull: [0x8c8c68, 0x7c846c, 0x9a8a62], trim: [0x4a4a3a, 0x3c4236], accent: [0xe9b43a, 0xd8a030], belly: 0x3c3e34, floor: 0x6c6a60, engines: 3, engineR: 0.32 },
  round: { hull: [0xe2d2b0, 0xa8d2c8, 0xeab8a6], trim: [0x2f8a8a, 0x8a4a6a, 0x3a6aa0], accent: [0xffd27a, 0x86f4ff], belly: 0x6a5a58, floor: 0x76706a, engines: 3, engineR: 0.28 },
  hauler: { hull: [0xc8783a, 0xb46448, 0xd09a3a], trim: [0x3a3a40, 0x2c3038], accent: [0xf0e0b8, 0xe9b43a], belly: 0x4a3a30, floor: 0x6a645e, engines: 4, engineR: 0.27 },
  winged: { hull: [0x4c5ca4, 0x6a4e9e, 0x3a7a8e], trim: [0xe0b04a, 0xd8c08a], accent: [0xffd27a, 0xf6ecd2], belly: 0x2a2c4a, floor: 0x5e6272, engines: 2, engineR: 0.34 },
};

/** A module kind's look: wall cladding, floor, and its exterior color. */
const MODULE_LOOK: Record<ModuleKind, { clad: number[]; floor: number[] }> = {
  deck: { clad: [0xb8bcc4, 0xa8b0a0], floor: [0x6e7480, 0x747068] },
  gunBay: { clad: [0x4a525e, 0x5a4a4a], floor: [0x585c64, 0x5a5650] },
  hatchBay: { clad: [0xe9b43a, 0xd89a3a], floor: [0x605c58, 0x5c6064] },
  hold: { clad: [0x6e7a4a, 0x8a6a42], floor: [0x8a6a4a, 0x7a6448] },
  lounge: { clad: [0xe8d8b8, 0xd8b8c8], floor: [0x8a3a44, 0x3a5a7a] },
  engine: { clad: [0x3d424b, 0x5a4a3a], floor: [0x4e525a, 0x56524e] },
  mast: { clad: [0x3f8a86, 0x7a6aa0], floor: [0x5c6a6c, 0x66606e] },
};

// ------------------------------------------------------------------ outline helpers (px)

type Pred = (tx: number, ty: number) => boolean;

/** Trace the outline of the tiles where `inside` is true (one region), as corner points (px), clockwise. */
function outline(inside: Pred): [number, number][] {
  const key = (x: number, y: number) => `${x},${y}`;
  const next = new Map<string, [number, number]>();
  for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++) {
    if (!inside(tx, ty)) continue;
    if (!inside(tx, ty - 1)) next.set(key(tx, ty), [tx + 1, ty]);
    if (!inside(tx + 1, ty)) next.set(key(tx + 1, ty), [tx + 1, ty + 1]);
    if (!inside(tx, ty + 1)) next.set(key(tx + 1, ty + 1), [tx, ty + 1]);
    if (!inside(tx - 1, ty)) next.set(key(tx, ty + 1), [tx, ty]);
  }
  if (!next.size) return [];
  // Start at the top-left-most corner (the outer loop).
  let start = [...next.keys()][0];
  for (const k of next.keys()) { const [x, y] = k.split(",").map(Number), [sx, sy] = start.split(",").map(Number); if (y < sy || (y === sy && x < sx)) start = k; }
  const pts: [number, number][] = [];
  let cur = start, prevDir = "", guard = 0;
  do {
    const nx = next.get(cur);
    if (!nx) break;
    const [cx, cy] = cur.split(",").map(Number);
    const dir = `${Math.sign(nx[0] - cx)},${Math.sign(nx[1] - cy)}`;
    if (dir !== prevDir) pts.push([GRID_X0 + cx * TILE, GRID_Y0 + cy * TILE]);
    prevDir = dir;
    cur = key(nx[0], nx[1]);
  } while (cur !== start && ++guard < 4000);
  return pts;
}

/** Grow/shrink a corner list (px) by d along its edge normals (clockwise on screen: d > 0 grows). */
function grow(pts: [number, number][], d: number): [number, number][] {
  const n = pts.length;
  return pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const e1 = [p[0] - a[0], p[1] - a[1]], e2 = [b[0] - p[0], b[1] - p[1]];
    const l1 = Math.hypot(e1[0], e1[1]) || 1, l2 = Math.hypot(e2[0], e2[1]) || 1;
    const n1 = [e1[1] / l1, -e1[0] / l1], n2 = [e2[1] / l2, -e2[0] / l2];
    let bx = n1[0] + n2[0], by = n1[1] + n2[1];
    const bl = Math.hypot(bx, by) || 1; bx /= bl; by /= bl;
    const k = 1 / Math.max(0.3, bx * n1[0] + by * n1[1]);
    return [p[0] + bx * d * k, p[1] + by * d * k];
  });
}

/** A Three.js shape (in the XY plane, y = -Z) through the corners with rounded corners of radius r px. */
function roundShape<Q extends THREE.Path = THREE.Shape>(pts: [number, number][], r: number, path: Q = new THREE.Shape() as unknown as Q): Q {
  const n = pts.length;
  pts.forEach((p, i) => {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]) || 1, lb = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1;
    const ra = Math.min(r, la / 2.05), rb = Math.min(r, lb / 2.05);
    const p0 = [p[0] + ((a[0] - p[0]) / la) * ra, p[1] + ((a[1] - p[1]) / la) * ra];
    const p1 = [p[0] + ((b[0] - p[0]) / lb) * rb, p[1] + ((b[1] - p[1]) / lb) * rb];
    // (A point on an already smooth curve barely turns: a plain line keeps it light.)
    const turn = Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) / (la * lb);
    if (turn < 0.2) { if (i === 0) path.moveTo(X(p[0]), -Z(p[1])); else path.lineTo(X(p[0]), -Z(p[1])); return; }
    if (i === 0) path.moveTo(X(p0[0]), -Z(p0[1])); else path.lineTo(X(p0[0]), -Z(p0[1]));
    path.quadraticCurveTo(X(p[0]), -Z(p[1]), X(p1[0]), -Z(p1[1]));
  });
  path.closePath();
  return path;
}

/**
 * The ship's real outer silhouette: the tile outline with its little stair steps cut into slopes
 * (each inner corner chamfered by up to a tile along both edges), so a tapered nose, a stepped
 * stern, a sponson or an egg reads as its own shape and not a staircase. The deck inside keeps
 * the tiles; only the shell round it follows the slopes.
 */
function silhouette(pts: [number, number][]): [number, number][] {
  const n = pts.length;
  if (n < 4) return pts;
  const cross = (i: number) => {
    const a = pts[(i - 1 + n) % n], p = pts[i], b = pts[(i + 1) % n];
    return (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]);
  };
  const concave = pts.map((_, i) => cross(i) < 0);
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    if (!concave[i]) { out.push(p); continue; }
    const ia = (i - 1 + n) % n, ib = (i + 1) % n, a = pts[ia], b = pts[ib];
    const la = Math.hypot(p[0] - a[0], p[1] - a[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const da = Math.min(TILE, la * (concave[ia] ? 0.5 : 1)), db = Math.min(TILE, lb * (concave[ib] ? 0.5 : 1));
    out.push([p[0] + ((a[0] - p[0]) / la) * da, p[1] + ((a[1] - p[1]) / la) * da]);
    out.push([p[0] + ((b[0] - p[0]) / lb) * db, p[1] + ((b[1] - p[1]) / lb) * db]);
  }
  // Drop repeats (a chamfer that ran the whole way to its neighbour) and points on a straight run.
  const dd = out.filter((p, i) => { const q = out[(i + 1) % out.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1; });
  return dd.filter((p, i) => {
    const a = dd[(i - 1 + dd.length) % dd.length], b = dd[(i + 1) % dd.length];
    return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1;
  });
}

function slab(shape: THREE.Shape, depth: number, mat: THREE.Material, yBase: number, bevel = 0) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 8 });
  const m = mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = yBase;
  return m;
}

/** A px rect, h meters tall, standing on yBase. */
function plate(x0: number, y0: number, x1: number, y1: number, h: number, mat: THREE.Material, yBase = 0) {
  return mesh(new THREE.BoxGeometry(Math.max(0.01, (x1 - x0) / 50), h, Math.max(0.01, (y1 - y0) / 50)), mat, X((x0 + x1) / 2), yBase + h / 2, Z((y0 + y1) / 2));
}

/** A flat extruded polygon (px points), h meters thick, standing on yBase. */
function flat(pts: [number, number][], h: number, mat: THREE.Material, yBase: number) {
  const sh = new THREE.Shape();
  pts.forEach(([x, y], i) => (i ? sh.lineTo(X(x), -Z(y)) : sh.moveTo(X(x), -Z(y))));
  sh.closePath();
  return slab(sh, h, mat, yBase, 0.02);
}

function disposeTree(o: THREE.Object3D) {
  o.traverse((c) => { const m = c as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });
}

// ------------------------------------------------------------------ the view

interface Engine { flame: THREE.Group; x: number; y: number; r: number; side: boolean }
interface Bolt { mod: ShipModule; t: number; piece: THREE.Group | null; clamps: THREE.Group | null; landed: boolean }

export class ShipView {
  /** Pivot at the ship's center (a gentle bank as it slides). */
  root = new THREE.Group();
  /** Children use layout coordinates (X(px), Z(py)). */
  inner = new THREE.Group();
  /** The rebuilt part (hull, floor, fixed things, dressing). */
  private built = new THREE.Group();
  private key = "";
  /** The tall back walls, a panel per tile (one steps aside for a gun or hatch mounted there). */
  private backs: { o: THREE.Object3D; tx: number; ty: number }[] = [];
  /** Sliding doors: two leaves that part when someone's near. */
  private doors: { l: THREE.Object3D; r: THREE.Object3D; x: number; y: number; ux: number; uy: number; k: number }[] = [];
  /** The rooms' names: shown in breaks and scenes, gone in flight (too small to read, so only clutter). */
  private signs: THREE.MeshBasicMaterial[] = [];
  /** Each room's shade: an empty room is dimmer, so the lit ones are where people are. */
  private rooms: { tiles: Set<number>; m: THREE.MeshBasicMaterial }[] = [];
  private spots: { m: THREE.Mesh; tx: number; ty: number }[] = [];
  private spotMat = new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  private lineGlow = new THREE.MeshBasicMaterial({ color: 0x5fd8e8, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  private padRing = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending });
  private padGlow = glow(0xffd27a, 4.5, 0.18);
  /** The Hearth (the Core): a real fire in an iron basket. Its flames stand as tall as `ship.heat`. */
  private hearth = new Hearth();
  private coreGlow = glow(0xff9a3a, 2.2, 0.85);
  private coreLight = new THREE.PointLight(0xffa050, 4, 0, 2);
  /** What the fire ate this frame (the beads' kinds): index.ts makes it spit sparks in their colour. */
  ate: PowerKind[] = [];
  private beadsSeen = new Map<number, PowerKind>();
  private surgeSeen = -1;
  private needle = new THREE.Group();
  private needleK = 0.1;
  private lever = new THREE.Group();
  private knobMat = new THREE.MeshToonMaterial({ color: 0xd24b3a, gradientMap: toonGradient(), emissive: 0xd24b3a, emissiveIntensity: 0 });
  private knobGlow = glow(0xff7a5c, 1.4, 0);
  /** The lever is ready: a pulsing ring, a bobbing arrow and the word for it. */
  private leverCall = new Beckon(0xffc24d, true, 1.25);
  private leverWord = wordSprite("Pull to jump!", "#ffe08a", 42);
  private drive!: THREE.Mesh;
  private driveGlow = glow(0x86f4ff, 1.6, 0.6);
  private driveMat = new THREE.MeshBasicMaterial({ color: 0x86f4ff });
  private screens: THREE.MeshBasicMaterial[] = [];
  private yoke = new THREE.Group();
  private yokeZ = 0;
  private engines: Engine[] = [];
  /** A fixed pool of exhaust lights (a fixed light count, so shaders never recompile). */
  private exLights = [new THREE.PointLight(0xff8a3a, 3, 0, 2), new THREE.PointLight(0xff8a3a, 3, 0, 2)];
  private cabin = new THREE.PointLight(0xffd49a, 5, 0, 2);
  private hold = new THREE.PointLight(0xffc888, 7, 0, 2);
  private dim!: THREE.Mesh;
  private blinkers: { m: THREE.MeshBasicMaterial; s: THREE.Sprite; ph: number; on: number; off: number }[] = [];
  private mastLamps: THREE.Sprite[] = [];
  private thrusters = { nose: { x: 880, y: 200 }, left: { x: 600, y: 540 }, right: { x: 1160, y: 540 } };
  // Attach points and ghosts (while a module box is carried).
  private attach = new THREE.Group();
  private attachKey = "";
  private ghosts = new THREE.Group();
  private ghostMats = {
    ok: new THREE.MeshBasicMaterial({ color: 0x8ff0a4, transparent: true, opacity: 0.32, depthWrite: false }),
    no: new THREE.MeshBasicMaterial({ color: 0xff6a5a, transparent: true, opacity: 0.3, depthWrite: false }),
  };
  private bolts: Bolt[] = [];
  /** The hull's colors this run (for the bolting piece). */
  private look: { hull: number; trim: number; accent: number; belly: number; floor: number } = { hull: PAL.hull, trim: PAL.trim, accent: PAL.hazard, belly: PAL.hullDark, floor: PAL.floor };
  /** Called when a module lands (sparks along the seam, a shake): door points (layout px). */
  onBolt: (pts: { x: number; y: number }[], color: number) => void = () => undefined;
  /** The build camera's framing (layout px): the ship, plus any room ghost a crew member holds
   *  out at an attach point (so a stern or side room being placed never hangs off screen). */
  frame = { x0: 600, y0: 200, x1: 1160, y1: 900 };
  /** 0..1 how dim the cabin is (a nebula, the Moth's dust): the main view dims the sky light too. */
  dimK = 0;
  /** 0..1 flare on the jump drive when a surge lands. */
  flare = 0;
  /** Extra engine flame (launch catch, jump). */
  boost = 0;
  /** Steering puffs this frame: which side is puffing (for the fx), set by update. */
  puff = { x: 0, y: 0 };
  private lastVel = { x: 0, y: 0 };
  /** The hull's outer silhouette (layout px, clockwise), as built: for effects along the hull. */
  silhouette: [number, number][] = [];
  /** The engine fuel tank on the stern: its fill (scaled 0..1 along x) and its lamp. */
  private fuelFill: THREE.Mesh | null = null;
  private fuelMat = new THREE.MeshBasicMaterial({ color: 0xffb04a });
  private fuelLamp = glow(0xffb04a, 1.1, 0.6);
  private fuelK = 0.4;
  /** 0..1 a flash on the fuel tank (cargo fed in), and the ion storm's crackle on the hull. */
  fuelFlash = 0;
  zap = 0;
  private zapMat = new THREE.MeshBasicMaterial({ color: 0x9ad8ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });

  constructor() {
    this.root.position.copy(P(880, 540));
    this.inner.position.copy(P(880, 540)).negate();
    this.root.add(this.inner);
    this.inner.add(this.built, this.attach, this.ghosts, this.cabin, this.hold, this.coreLight, ...this.exLights);
    this.hold.castShadow = true;
    this.hold.shadow.mapSize.set(1024, 1024);
    this.hold.shadow.bias = -0.002;
    this.hold.shadow.radius = 3;
    this.lever.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 8), toon(PAL.metal), 0, 0.45, 0));
    this.lever.add(mesh(new THREE.SphereGeometry(0.17, 16, 12), this.knobMat, 0, 0.92, 0));
    this.knobGlow.position.set(0, 0.92, 0);
    this.lever.add(this.knobGlow);
    this.inner.add(this.leverCall.root, this.leverWord);
    this.leverWord.center.set(1, 0.5); // (off to the left, clear of the fire)
    this.rebuild(null);
  }

  // ------------------------------------------------------------------ building

  /** Rebuild the ship from the loaded floor plan. `hide`: modules whose tiles to leave out (still
   *  sliding in; a mirrored pair slides in together). */
  private rebuild(s: GameState | null, hide: ShipModule[] = []) {
    disposeTree(this.built);
    this.built.clear();
    this.spots = [];
    this.backs = [];
    this.doors = [];
    this.rooms = [];
    this.signs = [];
    this.blinkers = [];
    this.mastLamps = [];
    this.engines = [];
    this.screens = [];
    const g = this.built;
    const hidden = new Set<number>();
    for (const hm of hide) for (let ty = hm.ty; ty < hm.ty + hm.h; ty++) for (let tx = hm.tx; tx < hm.tx + hm.w; tx++) {
      if (!hm.door.some((d) => d.tx === tx && d.ty === ty)) hidden.add(idx(tx, ty));
    }
    const hiddenMod = (m: ShipModule) => hide.some((h) => h.id === m.id);
    const kindAt = (tx: number, ty: number) => (hidden.has(idx(tx, ty)) ? "space" : tileKind(tx, ty));
    const solid: Pred = (tx, ty) => kindAt(tx, ty) !== "space";
    const floorish: Pred = (tx, ty) => { const k = kindAt(tx, ty); return k === "floor" || k === "pad" || k === "line"; };
    // While a room slides in, its doorway is still a wall.
    const floorNoDoor: Pred = (tx, ty) => floorish(tx, ty) && !hide.some((hm) => hm.door.some((d) => d.tx === tx && d.ty === ty));

    // ---- the run's look
    const seed = s?.hull.seed ?? 1;
    const style: HullStyle = s?.hull.style ?? "barge";
    const st = STYLES[style];
    const r = rng(seed ^ 0x51ed);
    const pick = <V>(a: V[]) => a[Math.floor(r() * a.length)];
    // (Faded: she was left lying about for years.)
    const hullC = mix(mix(pick(st.hull), 0xffffff, (r() - 0.5) * 0.12), 0x86796a, 0.2), trimC = pick(st.trim), accC = pick(st.accent);
    this.look = { hull: hullC, trim: trimC, accent: accC, belly: st.belly, floor: st.floor };
    const hullMat = toon(hullC), trimMat = toon(trimC), accMat = toon(accC), bellyMat = toon(st.belly);

    // ---- bounds and spots
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++) if (solid(tx, ty)) {
      x0 = Math.min(x0, GRID_X0 + tx * TILE); x1 = Math.max(x1, GRID_X0 + (tx + 1) * TILE);
      y0 = Math.min(y0, GRID_Y0 + ty * TILE); y1 = Math.max(y1, GRID_Y0 + (ty + 1) * TILE);
    }
    const topRow = Math.round((y0 - GRID_Y0) / TILE);
    let nx0 = 99, nx1 = -1;
    for (let tx = 0; tx < GRID_W; tx++) if (solid(tx, topRow)) { nx0 = Math.min(nx0, tx); nx1 = Math.max(nx1, tx); }
    Object.assign(SHIP_BOX, { x0, y0, x1, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, nose: { x: GRID_X0 + ((nx0 + nx1 + 1) / 2) * TILE, y: y0 } });
    Object.assign(SPOTS.core, tileCenter(CORE_TILE.tx, CORE_TILE.ty));
    Object.assign(SPOTS.drive, tileCenter(HELM_SEAT.tx, HELM_SEAT.ty - 1));
    Object.assign(SPOTS.seat, tileCenter(HELM_SEAT.tx, HELM_SEAT.ty));
    Object.assign(SPOTS.lever, tileCenter(CORE_TILE.tx - 1, CORE_TILE.ty));

    // ---- hull: a dark belly, the plated shell round the cabin (low, with panel seams), a thin
    // crisp cabin wall round the deck with a trim lip, the deck
    let hullPts = silhouette(outline(solid));
    const floorPts = outline(floorNoDoor);
    this.silhouette = hullPts;
    if (hullPts.length < 3 || floorPts.length < 3) return;
    const roundR = style === "round" ? 48 : style === "barge" ? 14 : style === "dart" ? 34 : style === "winged" ? 30 : 22;
    g.add(slab(roundShape(grow(hullPts, 14), roundR + 4), 0.36, bellyMat, -0.46, 0.05));
    // The keel: the hull goes on down below the deck, narrowing, so she's a ship with a body under
    // her and not a tray.
    g.add(slab(roundShape(grow(hullPts, 2), roundR), 0.5, toon(shade(hullC, 0.72)), -1.0, 0.05));
    g.add(slab(roundShape(grow(hullPts, 6), roundR), 0.08, trimMat, -0.98, 0.02));
    g.add(slab(roundShape(grow(hullPts, -16), roundR), 0.55, toon(shade(st.belly, 0.8)), -1.55, 0.05));
    // The shell: a rounded hull (a fat bevel all round its outer edge, so it reads as a curved
    // skin catching the light, not a flat tray).
    const BEV = 0.18, bevPx = BEV * 50;
    const shell = roundShape(grow(hullPts, -bevPx), Math.max(6, roundR - bevPx));
    shell.holes.push(roundShape(grow(floorPts, bevPx), 8 + bevPx, new THREE.Path()));
    g.add(slab(shell, WALL_H - BEV * 2, toon(hullC), BEV, BEV));
    // Hull plates: panels laid along the shell, inset so the seams show dark, each a touch different.
    const solidN = (tx: number, ty: number) => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => solid(tx + dx, ty + dy)).length;
    const spotSet = new Set(WALL_SPOTS.map((w) => idx(w.tx, w.ty)));
    const seamMat = toon(shade(hullC, 0.55));
    const seams = roundShape(grow(hullPts, -bevPx - 6), Math.max(6, roundR - bevPx - 6));
    seams.holes.push(roundShape(grow(floorPts, RIM_W), 12, new THREE.Path()));
    g.add(slab(seams, 0.004, seamMat, WALL_H));
    for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++) {
      if (kindAt(tx, ty) !== "wall" || solidN(tx, ty) < 3) continue;
      const ax = GRID_X0 + tx * TILE, ay = GRID_Y0 + ty * TILE;
      const k = 0.9 + r() * 0.16;
      g.add(plate(ax + 2.5, ay + 2.5, ax + TILE - 2.5, ay + TILE - 2.5, 0.018, toon(shade(hullC, k)), WALL_H));
    }
    // The bulkhead: a real low wall round the deck. Its inner face is the interior's paint (a
    // soft, darker tone of the hull, so it reads as a wall standing up from the floor), capped
    // with a trim lip; a soft contact shadow runs along its foot.
    const wallC = shade(mix(hullC, 0xd8d0c4, 0.45), 0.8);
    const rim = roundShape(grow(floorPts, RIM_W), 12);
    rim.holes.push(roundShape(floorPts, 8, new THREE.Path()));
    g.add(slab(rim, RIM_H, toon(wallC), 0, 0.01));
    const lip = roundShape(grow(floorPts, RIM_W + 3), 13);
    lip.holes.push(roundShape(grow(floorPts, -2), 8, new THREE.Path()));
    g.add(slab(lip, 0.05, trimMat, RIM_H));
    const foot = new THREE.ShapeGeometry((() => { const f = roundShape(floorPts, 8); f.holes.push(roundShape(grow(floorPts, -12), 10, new THREE.Path())); return f; })(), 6);
    foot.rotateX(-Math.PI / 2);
    const footM = onLayer1(new THREE.Mesh(foot, new THREE.MeshBasicMaterial({ color: 0x0c0a12, transparent: true, opacity: 0.32, depthWrite: false })));
    footM.position.y = FLOOR_Y + 0.008;
    footM.renderOrder = 1;
    g.add(footM);
    g.add(slab(roundShape(floorPts, 10), 0.02, toon(PAL.floorGap), -0.02));
    this.greebles(g, r, kindAt, spotSet, hullC, trimC, accC, s);

    // ---- module cladding and floors (each room its own look)
    const modFloor = new Map<number, THREE.Material[]>();
    for (const m of s?.hull.modules ?? []) {
      if (hiddenMod(m)) continue;
      const mr = rng(m.look ^ 0x9e37);
      const L = MODULE_LOOK[m.kind];
      // A module wears the ship's own paint (it belongs to this hull); only a slim band of its
      // kind's colour says what room it is.
      const kindC = L.clad[Math.floor(mr() * L.clad.length)];
      const clad = toon(shade(hullC, 0.94 + mr() * 0.06));
      const fl = mix(mix(L.floor[Math.floor(mr() * L.floor.length)], mix(st.floor, hullC, 0.12), 0.2), 0xffffff, (mr() - 0.5) * 0.06);
      for (let ty = m.ty; ty < m.ty + m.h; ty++) for (let tx = m.tx; tx < m.tx + m.w; tx++) {
        if (kindAt(tx, ty) !== "wall") continue;
        const ring = tx === m.tx || ty === m.ty || tx === m.tx + m.w - 1 || ty === m.ty + m.h - 1;
        if (!ring) continue;
        const ax = GRID_X0 + tx * TILE, ay = GRID_Y0 + ty * TILE;
        if (solidN(tx, ty) >= 3) g.add(plate(ax + 3, ay + 3, ax + TILE - 3, ay + TILE - 3, 0.02, clad, WALL_H + 0.004));
      }
      for (const t of m.tiles) modFloor.set(idx(t.tx, t.ty), [toon(fl), toon(shade(fl, 0.93))]);
      this.dressModule(g, m, mr, clad, toon(kindC));
    }

    // ---- the deck: long plates laid like bricks (module rooms in their own colors), a few lit
    // strips along the cabin wall, the pad, the power line as a real conduit
    const deckC = mix(st.floor, hullC, 0.12);
    const three = (c: number) => [toon(c), toon(shade(c, 0.95)), toon(shade(c, 1.04))];
    const deckMats = three(deckC);
    // The ship's own rooms, each with its own floor: cool plates on the bridge, warm boards round
    // the fire, bare steel in the hold.
    for (const rm of s?.hull.rooms ?? []) if (rm.module < 0) {
      const c = rm.kind === "bridge" ? mix(deckC, 0x3c4c62, 0.55) : rm.kind === "hearth" ? mix(deckC, 0x9a6a44, 0.5) : mix(deckC, 0x5c615e, 0.6);
      const ms = three(c);
      for (const q of rm.tiles) modFloor.set(idx(q.tx, q.ty), ms);
    } else {
      // (A bolted-on room's doorway wears its room's floor.)
      const m = s!.hull.modules.find((x) => x.id === rm.module), ms = m && modFloor.get(idx(m.tiles[0].tx, m.tiles[0].ty));
      if (ms) for (const q of rm.tiles) modFloor.set(idx(q.tx, q.ty), ms);
    }
    const used = new Set<number>();
    for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++) {
      if (kindAt(tx, ty) !== "floor" || used.has(idx(tx, ty))) continue;
      const mm = modFloor.get(idx(tx, ty));
      // Two tiles long where it can (brick offset on odd rows).
      const pair = (tx + ty) % 2 === 0 && kindAt(tx + 1, ty) === "floor" && !used.has(idx(tx + 1, ty)) && modFloor.get(idx(tx + 1, ty)) === mm;
      const w = pair ? 2 : 1;
      for (let k = 0; k < w; k++) used.add(idx(tx + k, ty));
      const ax = GRID_X0 + tx * TILE, ay = GRID_Y0 + ty * TILE;
      g.add(plate(ax + 1.5, ay + 1.5, ax + w * TILE - 1.5, ay + TILE - 1.5, FLOOR_Y, mm ? mm[Math.floor(r() * 2)] : deckMats[Math.floor(r() * 3)]));
    }
    const strip = additive(mix(accC, 0xfff2d0, 0.5), 0.7);
    for (let i = 0; i < floorPts.length; i++) {
      const a = floorPts[i], b = floorPts[(i + 1) % floorPts.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < TILE * 2.5) continue;
      const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len, nx = uy, ny = -ux; // outward
      const m0 = { x: (a[0] + b[0]) / 2 - nx * 5, y: (a[1] + b[1]) / 2 - ny * 5 };
      const L = len * 0.45;
      const sm = onLayer1(new THREE.Mesh(new THREE.BoxGeometry(Math.abs(ux) * L / 50 + Math.abs(nx) * 0.06, 0.02, Math.abs(uy) * L / 50 + Math.abs(ny) * 0.06), strip));
      sm.position.copy(P(m0.x, m0.y, FLOOR_Y + 0.02));
      g.add(sm);
    }
    const padMat = toon(0x4a4652);
    for (const p of PAD_TILES) {
      const ax = GRID_X0 + p.tx * TILE, ay = GRID_Y0 + p.ty * TILE;
      g.add(plate(ax + 2, ay + 2, ax + TILE - 2, ay + TILE - 2, FLOOR_Y, padMat));
    }
    if (PAD_TILES.length) {
      const px0 = GRID_X0 + Math.min(...PAD_TILES.map((p) => p.tx)) * TILE, px1 = GRID_X0 + (Math.max(...PAD_TILES.map((p) => p.tx)) + 1) * TILE;
      const py0 = GRID_Y0 + PAD_TILES[0].ty * TILE;
      for (let i = 0; i < 12; i++) {
        const along = (i % 6) / 6, top = i < 6;
        const x = px0 + 8 + along * (px1 - px0 - 16);
        g.add(plate(x, top ? py0 + 3 : py0 + TILE - 9, x + 14, top ? py0 + 9 : py0 + TILE - 3, 0.012, toon(PAL.hazard), FLOOR_Y));
      }
      const padFrame = onLayer1(new THREE.Mesh(frameGeo(px0 + 6, py0 + 6, px1 - 6, py0 + TILE - 6, 0.05), this.padRing));
      padFrame.position.y = FLOOR_Y + 0.02;
      g.add(padFrame);
      this.padGlow.position.copy(P((px0 + px1) / 2, py0 + TILE / 2, 0.3));
      g.add(this.padGlow);
    }
    if (s) this.buildRooms(g, s, floorNoDoor, hidden, { wallC, trimC, accC, hullC });
    if (s) this.scruff(g, s, hullC);
    // The power line: dark plates with a glowing conduit and a socket ring per tile.
    const lineMat = toon(PAL.metalDark);
    for (const t of LINE_TILES) {
      if (hidden.has(idx(t.tx, t.ty))) continue;
      const ax = GRID_X0 + t.tx * TILE, ay = GRID_Y0 + t.ty * TILE;
      g.add(plate(ax + 1.5, ay + 1.5, ax + TILE - 1.5, ay + TILE - 1.5, FLOOR_Y, lineMat));
      // A socket collar where a part sits.
      const ring = mesh(new THREE.TorusGeometry(0.3, 0.05, 6, 24), toon(PAL.metal), X(ax + TILE / 2), FLOOR_Y + 0.02, Z(ay + TILE / 2));
      ring.rotation.x = Math.PI / 2;
      ring.castShadow = false;
      g.add(ring);
    }
    // The conduit: a fat pipe from the Core up to the helm, clamped down at every tile, with a
    // glowing seam along its top that hums brighter as the Core fills.
    const lineTop = SPOTS.drive.y + TILE / 2, lineBot = SPOTS.core.y - TILE / 2 + 6;
    const len = Math.max(0.1, (lineBot - lineTop) / 50);
    const pipe = mesh(new THREE.CylinderGeometry(0.11, 0.11, len, 12), toon(shade(PAL.metal, 0.85)), X(SPOTS.core.x) - 0.42, FLOOR_Y + 0.11, Z((lineTop + lineBot) / 2));
    pipe.rotation.x = Math.PI / 2;
    g.add(pipe);
    for (let y = lineTop + TILE / 2; y < lineBot; y += TILE) {
      g.add(plate(SPOTS.core.x - 30, y - 5, SPOTS.core.x - 12, y + 5, 0.24, toon(PAL.metalDark), FLOOR_Y));
    }
    const conduit = onLayer1(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.01, len), this.lineGlow));
    conduit.position.copy(P(SPOTS.core.x - 21, (lineTop + lineBot) / 2, FLOOR_Y + 0.225));
    g.add(conduit);

    // Wall spots: a ring on top of the wall where a gun or hatch can go (lit while someone carries one).
    for (const w of WALL_SPOTS) {
      if (hidden.has(idx(w.tx, w.ty))) continue;
      const c = tileCenter(w.tx, w.ty);
      const m = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.2, 0.3, 24), this.spotMat));
      m.rotation.x = -Math.PI / 2;
      m.position.copy(P(c.x, c.y, WALL_H + 0.08));
      g.add(m);
      this.spots.push({ m, tx: w.tx, ty: w.ty });
    }

    this.dressStyle(g, style, r, solid, { hullMat, trimMat, accMat, accC, trimC, hullC }, s);
    this.buildFixed(g);
    this.buildEngines(g, solid, st, s, hiddenMod);

    // ---- cabin lights
    this.cabin.position.copy(P(SPOTS.drive.x, SPOTS.drive.y + 70, 2.2));
    this.hold.position.copy(P(SPOTS.core.x + 60, SPOTS.core.y + 60, 2.4));
    this.coreLight.position.copy(P(SPOTS.core.x, SPOTS.core.y, 1.0));

    // The nebula's (and the Moth's dust's) dimness: a dark veil over the deck.
    const veil = new THREE.ShapeGeometry(roundShape<THREE.Shape>(grow(hullPts, 16), 34), 8);
    veil.rotateX(-Math.PI / 2);
    this.dim = onLayer1(new THREE.Mesh(veil, new THREE.MeshBasicMaterial({ color: 0x07060c, transparent: true, opacity: this.dimK * 0.22, depthWrite: false })));
    this.dim.position.y = 1.7;
    this.dim.renderOrder = 5;
    g.add(this.dim);
    // The ion storm's crackle: a cold blue sheen over the hull that flickers while inside a cell.
    const zap = onLayer1(new THREE.Mesh(veil.clone(), this.zapMat));
    zap.position.y = WALL_H + 0.08;
    zap.renderOrder = 6;
    g.add(zap);

    // Steering thrusters: the nose and the middle of each side.
    const midRow = Math.round((SHIP_BOX.cy - GRID_Y0) / TILE - 0.5);
    let lx = 99, rx = -1;
    for (let tx = 0; tx < GRID_W; tx++) if (solid(tx, midRow)) { lx = Math.min(lx, tx); rx = Math.max(rx, tx); }
    this.thrusters = {
      nose: { x: SHIP_BOX.nose.x, y: y0 + 6 },
      left: { x: GRID_X0 + lx * TILE + 4, y: SHIP_BOX.cy },
      right: { x: GRID_X0 + (rx + 1) * TILE - 4, y: SHIP_BOX.cy },
    };
    for (const t of Object.values(this.thrusters)) g.add(mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.16, 10), toon(PAL.metalDark), X(t.x), WALL_H * 0.6, Z(t.y)));
  }

  /** What makes it rooms: the walls between them, their doors, the tall back walls with each room's
   *  name and fittings, and a shade over the empty ones. */
  private buildRooms(g: THREE.Group, s: GameState, floor: Pred, hidden: Set<number>, c: { wallC: number; trimC: number; accC: number; hullC: number }) {
    const r = rng(s.hull.seed ^ 0x700f);
    const wall = toon(c.wallC), inner = toon(shade(c.wallC, 1.08)), trim = toon(c.trimC), dark = toon(shade(c.trimC, 0.7));
    const shown = (tx: number, ty: number) => !hidden.has(idx(tx, ty)) && floor(tx, ty);
    // ---- walls between rooms: runs of tile edges, joined up
    const TH = 5;
    const edges = s.hull.walls.map((w) => ({ tx: (w >> 1) % GRID_W, ty: Math.floor((w >> 1) / GRID_W), below: (w & 1) === 1 }))
      .filter((e) => shown(e.tx, e.ty) && shown(e.tx + (e.below ? 0 : 1), e.ty + (e.below ? 1 : 0)));
    const has = new Set(edges.map((e) => `${e.tx},${e.ty},${e.below}`));
    const post = (x: number, y: number, h: number, w = 7) => {
      g.add(plate(x - w, y - w, x + w, y + w, h, trim, 0));
      g.add(plate(x - w - 1.5, y - w - 1.5, x + w + 1.5, y + w + 1.5, 0.05, dark, h));
    };
    for (const e of edges) {
      const at = (k: number) => (e.below ? `${e.tx + k},${e.ty},true` : `${e.tx},${e.ty + k},false`);
      if (has.has(at(-1))) continue;
      let n = 1;
      while (has.has(at(n))) n++;
      const x0 = GRID_X0 + (e.below ? e.tx : e.tx + 1) * TILE, y0 = GRID_Y0 + (e.below ? e.ty + 1 : e.ty) * TILE;
      const x1 = e.below ? x0 + n * TILE : x0, y1 = e.below ? y0 : y0 + n * TILE;
      const ox = e.below ? 0 : TH, oy = e.below ? TH : 0;
      g.add(plate(x0 - ox, y0 - oy, x1 + ox, y1 + oy, INNER_H, inner, 0));
      g.add(plate(x0 - ox - (e.below ? 0 : 2), y0 - oy - (e.below ? 2 : 0), x1 + ox + (e.below ? 0 : 2), y1 + oy + (e.below ? 2 : 0), 0.06, trim, INNER_H));
      // A skirting along its foot and a rib at every tile, so it reads as plate, not card.
      g.add(plate(x0 - ox * 1.35, y0 - oy * 1.35, x1 + ox * 1.35, y1 + oy * 1.35, 0.16, dark, 0));
      for (let k = 1; k < n; k++) { const px = e.below ? x0 + k * TILE : x0, py = e.below ? y0 : y0 + k * TILE; g.add(plate(px - (e.below ? 2 : TH + 1), py - (e.below ? TH + 1 : 2), px + (e.below ? 2 : TH + 1), py + (e.below ? TH + 1 : 2), INNER_H, dark, 0)); }
    }
    // ---- each room: its doorway, its name, its shade
    const signAt = new Map<number, string>();
    for (const rm of s.hull.rooms) {
      if (rm.tiles.some((q) => hidden.has(idx(q.tx, q.ty)))) continue;
      if (rm.doors.length) {
        const d0 = rm.doors[0], across = d0.dy !== 0;
        const cs = rm.doors.map((d) => tileCenter(d.tx, d.ty));
        const ex = d0.dx * TILE / 2, ey = d0.dy * TILE / 2;
        const lo = across ? Math.min(...cs.map((q) => q.x)) - TILE / 2 : Math.min(...cs.map((q) => q.y)) - TILE / 2;
        const hi = across ? Math.max(...cs.map((q) => q.x)) + TILE / 2 : Math.max(...cs.map((q) => q.y)) + TILE / 2;
        const px = (k: number) => (across ? k : cs[0].x + ex), py = (k: number) => (across ? cs[0].y + ey : k);
        for (const k of [lo, hi]) post(px(k), py(k), INNER_H + 0.2);
        // The sill: a trim strip with a lit line down it.
        const sx0 = px(lo), sy0 = py(lo), sx1 = px(hi), sy1 = py(hi);
        g.add(plate(sx0 - (across ? 0 : 8), sy0 - (across ? 8 : 0), sx1 + (across ? 0 : 8), sy1 + (across ? 8 : 0), 0.014, dark, FLOOR_Y));
        const line = onLayer1(new THREE.Mesh(new THREE.BoxGeometry(across ? (sx1 - sx0 - 16) / 50 : 0.05, 0.01, across ? 0.05 : (sy1 - sy0 - 16) / 50), additive(mix(c.accC, 0xfff2d0, 0.5), 0.55)));
        line.position.copy(P((sx0 + sx1) / 2, (sy0 + sy1) / 2, FLOOR_Y + 0.025));
        g.add(line);
        // A single doorway has sliding doors.
        if (rm.doors.length === 1) {
          const leaf = (sgn: number) => {
            const o = new THREE.Group(), L = TILE / 2 / 50;
            const b = mesh(new THREE.BoxGeometry(across ? L : 0.1, INNER_H - 0.06, across ? 0.1 : L), toon(mix(c.accC, c.wallC, 0.45)), across ? sgn * L / 2 : 0, (INNER_H - 0.06) / 2 + FLOOR_Y, across ? 0 : sgn * L / 2);
            const w = mesh(new THREE.BoxGeometry(across ? L * 0.5 : 0.12, 0.16, across ? 0.12 : L * 0.5), lit(0xffe2a0), across ? sgn * L / 2 : 0, INNER_H * 0.62, across ? 0 : sgn * L / 2);
            w.castShadow = false;
            o.add(b, w);
            o.position.copy(P((sx0 + sx1) / 2, (sy0 + sy1) / 2, 0));
            g.add(o);
            return o;
          };
          this.doors.push({ l: leaf(-1), r: leaf(1), x: (sx0 + sx1) / 2, y: (sy0 + sy1) / 2, ux: across ? 1 : 0, uy: across ? 0 : 1, k: 0 });
        }
      }
      // The name goes on the back wall: the widest clear run of the room's top row, left of a door.
      const top = Math.min(...rm.tiles.map((q) => q.ty)), row = rm.tiles.filter((q) => q.ty === top).map((q) => q.tx).sort((a, b) => a - b);
      const doorX = new Set(rm.doors.filter((d) => d.dy < 0).map((d) => d.tx));
      const free = row.filter((tx) => !doorX.has(tx) && !s.things.some((t) => t.tx === tx && t.ty === top - 1));
      const name = rm.module < 0 ? ROOM_NAMES[rm.kind as keyof typeof ROOM_NAMES] : MODULE_WORDS[rm.kind as ModuleKind].name;
      if (free.length && rm.kind !== "bridge") {
        const mod = rm.module >= 0, high = (x: number) => tileKind(x, top - 1) === "wall";
        // (Over two tiles of the same height where there are any, so no corner cuts the name off.)
        const pair = free.find((x) => free.includes(x + 1) && high(x) === high(x + 1));
        const tx = mod && row.length >= 3 && free.includes(row[1]) ? row[1] : pair ?? free[0];
        const two = !(mod && row.length >= 3) && pair !== undefined;
        this.sign(g, name, GRID_X0 + (tx + (two ? 1 : 0.5)) * TILE, GRID_Y0 + top * TILE, tileKind(tx, top - 1) === "wall", c.accC);
        signAt.set(idx(tx, top), name);
      }
      const geo = new THREE.BufferGeometry(), pos: number[] = [];
      for (const q of rm.tiles) {
        const ax = X(GRID_X0 + q.tx * TILE), az = Z(GRID_Y0 + q.ty * TILE), w = TILE / 50;
        pos.push(ax, 0, az, ax, 0, az + w, ax + w, 0, az, ax + w, 0, az, ax, 0, az + w, ax + w, 0, az + w);
      }
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      const m = new THREE.MeshBasicMaterial({ color: 0x0a0a18, transparent: true, opacity: 0, depthWrite: false });
      const sh = onLayer1(new THREE.Mesh(geo, m));
      sh.position.y = FLOOR_Y + 0.03;
      sh.renderOrder = 1;
      g.add(sh);
      this.rooms.push({ tiles: new Set(rm.tiles.map((q) => idx(q.tx, q.ty))), m });
    }
    // ---- the back walls: tall panels along every floor edge that faces the camera from the top
    const glassM = lit(mix(0xffe0a0, 0xbfe6f0, r() * 0.8));
    for (let ty = 1; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++) {
      if (!shown(tx, ty) || tileKind(tx, ty - 1) !== "wall") continue;
      const o = new THREE.Group(), ax = GRID_X0 + tx * TILE, ay = GRID_Y0 + ty * TILE;
      const endL = !(shown(tx - 1, ty) && tileKind(tx - 1, ty - 1) === "wall"), endR = !(shown(tx + 1, ty) && tileKind(tx + 1, ty - 1) === "wall");
      const x0 = ax - (endL ? RIM_W : 0), x1 = ax + TILE + (endR ? RIM_W : 0);
      o.add(plate(x0, ay - RIM_W, x1, ay, BACK_H, wall, 0));
      o.add(plate(x0 - (endL ? 2 : 0), ay - RIM_W - 3, x1 + (endR ? 2 : 0), ay + 2, 0.06, trim, BACK_H));
      o.add(plate(x0, ay - 1, x1, ay + 1.6, 0.18, dark, 0));
      const named = [...signAt.keys()].some((k) => Math.floor(k / GRID_W) === ty && Math.abs((k % GRID_W) - tx) <= 1);
      const pickN = r();
      if (!named && pickN < 0.38) { // a porthole
        const fr = mesh(new THREE.TorusGeometry(0.21, 0.045, 8, 22), trim, X(ax + TILE / 2), 0.78, Z(ay) + 0.03);
        const gl = mesh(new THREE.CircleGeometry(0.2, 22), glassM, X(ax + TILE / 2), 0.78, Z(ay) + 0.035);
        fr.castShadow = gl.castShadow = false;
        o.add(fr, gl);
      } else if (pickN > 0.7) { // a pipe and its bracket
        const pp = mesh(new THREE.CylinderGeometry(0.05, 0.05, (x1 - x0) / 50, 10), toon(PAL.metal), X((x0 + x1) / 2), 0.36, Z(ay) + 0.07);
        pp.rotation.z = Math.PI / 2;
        o.add(pp, plate(ax + TILE / 2 - 4, ay, ax + TILE / 2 + 4, ay + 7, 0.16, dark, 0.28));
      }
      g.add(o);
      this.backs.push({ o, tx, ty: ty - 1 });
    }
  }

  /** Years of make-do on the old first room: odd plates screwed over the hull and the floor, and
   *  crossed tape over the worst crack. (The rooms you add are in better shape.) */
  private scruff(g: THREE.Group, s: GameState, hullC: number) {
    const r = rng(s.hull.seed ^ 0x5c3f), home = s.hull.rooms[0].tiles;
    const odd = [0x9a5a3a, 0x6f7f82, 0xa88a4a, 0x5f6f56, mix(hullC, 0x30282a, 0.45)];
    const bit = (x: number, y: number, w: number, d: number, h: number, base: number, c: number, turn: number) => {
      const p = new THREE.Group();
      p.add(mesh(new THREE.BoxGeometry(w / 50, h, d / 50), toon(c), 0, h / 2, 0));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 8), toon(0x2c2830), sx * (w / 100 - 0.09), h + 0.01, sz * (d / 100 - 0.09)));
      p.position.copy(P(x, y, base));
      p.rotation.y = turn;
      g.add(p);
    };
    const x0 = Math.min(...home.map((t) => t.tx)) - 1, x1 = Math.max(...home.map((t) => t.tx)) + 1, y0 = Math.min(...home.map((t) => t.ty)) - 1, y1 = Math.max(...home.map((t) => t.ty)) + 1;
    // On the hull, all round (not where a room has been bolted on, or a gun or hatch sits).
    for (let ty = y0; ty <= y1; ty++) for (const tx of [x0, x1]) {
      if (r() > 0.42 || tileKind(tx, ty) !== "wall" || s.things.some((t) => Math.abs(t.tx - tx) + Math.abs(t.ty - ty) < 2)) { r(); continue; }
      const c = tileCenter(tx, ty);
      bit(c.x + (tx === x0 ? -6 : 6), c.y, 30 + r() * 10, 34 + r() * 22, 0.05, WALL_H, odd[Math.floor(r() * odd.length)], (r() - 0.5) * 0.22);
    }
    // On the floor: a few plates that don't match.
    const bare = home.filter((t) => tileKind(t.tx, t.ty) === "floor");
    for (let i = 0; i < 4 && bare.length; i++) {
      const c = tileCenter(bare[Math.floor(r() * bare.length)].tx, bare[Math.floor(r() * bare.length)].ty);
      bit(c.x, c.y, 40 + r() * 8, 40 + r() * 8, 0.02, FLOOR_Y, odd[Math.floor(r() * odd.length)], (r() - 0.5) * 0.12);
    }
    const c = tileCenter(x0 + 1 + Math.floor(r() * 2), y1 - 1);
    for (const a of [0.7, -0.75]) {
      const tape = mesh(new THREE.BoxGeometry(0.8, 0.012, 0.13), toon(0xe0c050), 0, 0, 0);
      tape.position.copy(P(c.x, c.y, FLOOR_Y + 0.02 + (a > 0 ? 0.008 : 0)));
      tape.rotation.y = a;
      g.add(tape);
    }
  }

  /** A room's name, painted on a small enamel plate on its back wall. */
  private sign(g: THREE.Group, name: string, x: number, y: number, tall: boolean, acc: number) {
    const cv = document.createElement("canvas"), k = cv.getContext("2d")!;
    const font = "600 76px Fredoka, sans-serif";
    k.font = font;
    cv.width = Math.ceil(k.measureText(name).width) + 56; cv.height = 108;
    k.font = font; k.textAlign = "center"; k.textBaseline = "middle";
    k.fillStyle = "#1a1722"; k.beginPath(); k.roundRect(2, 2, cv.width - 4, 104, 20); k.fill();
    k.strokeStyle = `#${mix(acc, 0xf6ecd2, 0.5).toString(16).padStart(6, "0")}`; k.lineWidth = 7; k.beginPath(); k.roundRect(9, 9, cv.width - 18, 90, 15); k.stroke();
    k.fillStyle = "#f6ecd2"; k.fillText(name, cv.width / 2, 58);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const h = 0.56, m = new THREE.Mesh(new THREE.PlaneGeometry(h * cv.width / cv.height, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    onLayer1(m);
    m.position.copy(P(x, y, tall ? 0.96 : INNER_H + 0.2));
    m.position.z += tall ? 0.34 : 0.36;
    m.rotation.x = -0.45;
    m.renderOrder = 3;
    this.signs.push(m.material as THREE.MeshBasicMaterial);
    g.add(m);
  }

  /** The fixed things: the helm console with its screens, yoke and jump drive; the Core; the lever. */
  private buildFixed(g: THREE.Group) {
    const hx = SPOTS.drive.x, hy = SPOTS.drive.y;
    g.add(plate(hx - 28, hy - 22, hx + 28, hy + 8, 0.62, toon(PAL.metalDark)));
    g.add(plate(hx - 30, hy - 24, hx + 30, hy - 14, 0.1, toon(PAL.metal), 0.62));
    for (const [dx, c] of [[-16, PAL.screen], [0, PAL.screenWarm], [16, PAL.screen]] as const) {
      const m = new THREE.MeshBasicMaterial({ color: c });
      this.screens.push(m);
      const sc = mesh(new THREE.BoxGeometry(0.26, 0.02, 0.2), m, X(hx + dx), 0.64, Z(hy - 2));
      sc.rotation.x = -0.35;
      sc.castShadow = false;
      g.add(sc);
    }
    this.yoke.clear();
    this.yokeZ = Z(hy + 14);
    this.yoke.position.copy(P(hx, hy + 14, 0.7));
    const wheel = mesh(new THREE.TorusGeometry(0.2, 0.04, 8, 24), toon(PAL.hazard));
    wheel.rotation.x = -0.9;
    this.yoke.add(wheel);
    this.yoke.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.26, 8), toon(PAL.metal), 0, -0.1, -0.08));
    g.add(this.yoke);
    g.add(mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.14, 16), toon(0xd9a441), X(hx), 0.79, Z(hy - 14)));
    this.drive = mesh(new THREE.OctahedronGeometry(0.17), this.driveMat, X(hx), 1.02, Z(hy - 14));
    this.drive.scale.y = 1.5;
    this.drive.castShadow = false;
    g.add(this.drive);
    this.driveGlow.position.copy(P(hx, hy - 14, 1.05));
    g.add(this.driveGlow);
    const seatRing = mesh(new THREE.RingGeometry(0.3, 0.4, 28), toon(PAL.trim), X(SPOTS.seat.x), FLOOR_Y + 0.006, Z(SPOTS.seat.y));
    seatRing.rotation.x = -Math.PI / 2;
    seatRing.castShadow = false;
    g.add(seatRing);

    const cx = SPOTS.core.x, cy = SPOTS.core.y;
    g.add(mesh(new THREE.CylinderGeometry(0.5, 0.54, 0.22, 28), toon(PAL.metalDark), X(cx), 0.11 + FLOOR_Y, Z(cy)));
    g.add(mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.16, 28), toon(PAL.metal), X(cx), 0.3 + FLOOR_Y, Z(cy)));
    const rim = mesh(new THREE.TorusGeometry(0.48, 0.06, 8, 32), toon(0xd9a441), X(cx), 0.44, Z(cy));
    rim.rotation.x = Math.PI / 2;
    g.add(rim);
    this.hearth.root.position.copy(P(cx, cy, 0.4));
    g.add(this.hearth.root);
    this.coreGlow.position.copy(P(cx, cy - 45, 0.9));
    g.add(this.coreGlow);
    const dial = new THREE.Group();
    dial.position.copy(P(cx, cy + 25, 0.42));
    dial.rotation.x = -0.9;
    dial.add(mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 24), toon(0x1d1924)).rotateX(Math.PI / 2));
    const arc = (from: number, len: number, c: number) => {
      const rr = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.15, 16, 1, Math.PI / 2 - from - len, len), lit(c));
      rr.position.z = 0.025;
      dial.add(rr);
    };
    arc(-1.2, 0.95, 0x63d97a); arc(-0.25, 0.8, 0xe9b43a); arc(0.55, 0.65, 0xd24b3a);
    this.needle.clear();
    this.needle.position.z = 0.03;
    this.needle.add(mesh(new THREE.BoxGeometry(0.025, 0.15, 0.01), lit(0xf6ecd2), 0, 0.07, 0));
    dial.add(this.needle);
    g.add(dial);

    const lx = SPOTS.lever.x, ly = SPOTS.lever.y;
    g.add(plate(lx - 16, ly - 16, lx + 16, ly + 16, 0.2, toon(PAL.metalDark), FLOOR_Y));
    g.add(plate(lx - 4, ly - 16, lx + 4, ly + 16, 0.02, toon(PAL.hazard), FLOOR_Y));
    this.lever.position.copy(P(lx, ly, FLOOR_Y + 0.2));
    g.add(this.lever);
  }

  /** Engines: only ever at the stern. The hull's own nacelles sit on its stern edge (either side of
   *  any engine room bolted on below it); engine rooms stack down the spine: the last one ends in its
   *  own cluster of nozzles, and each one above it (with another bolted on below) carries a nacelle
   *  on either flank, so a stacked tail reads as stages of engine, no bare corridor. (A room on a
   *  flank, from an old plan, shows reactor fins instead.) */
  private buildEngines(g: THREE.Group, solid: Pred, st: StyleLook, s: GameState | null, hiddenMod: (m: ShipModule) => boolean) {
    // The stern line: the lowest solid row; its run of tiles nearest the middle column.
    const mid = Math.round((SPOTS.core.x - GRID_X0) / TILE - 0.5);
    let bottomRow = -1;
    for (let ty = GRID_H - 1; ty >= 0 && bottomRow < 0; ty--) for (let tx = 0; tx < GRID_W; tx++) if (solid(tx, ty)) { bottomRow = ty; break; }
    let best = -1, bestD = 1e9;
    for (let tx = 0; tx < GRID_W; tx++) if (solid(tx, bottomRow) && Math.abs(tx - mid) < bestD) { best = tx; bestD = Math.abs(tx - mid); }
    let a = best, b = best;
    while (solid(a - 1, bottomRow)) a--;
    while (solid(b + 1, bottomRow)) b++;
    const span0 = GRID_X0 + a * TILE + 30, span1 = GRID_X0 + (b + 1) * TILE - 30;
    const sternY = GRID_Y0 + (bottomRow + 1) * TILE;
    const engineMods = (s?.hull.modules ?? []).filter((m) => m.kind === "engine" && !hiddenMod(m));
    const sternMods = engineMods.filter((m) => m.side === "stern");
    const mount = toon(shade(this.look.trim, 1.1)), noz = toon(shade(PAL.metalDark, 0.8));
    // A row of n nacelles across [x0, x1] on the stern edge y (shrunk a little on a narrow edge).
    const row = (x0: number, x1: number, y: number, n: number, r: number, bigMiddle: boolean) => {
      const room = n > 1 ? (x1 - x0 + 40) / (n - 1) / 50 : 9;
      const fit = Math.min(1, room / (r * 2 * 1.45 + 0.08));
      for (let i = 0; i < n; i++) {
        const x = n === 1 ? (x0 + x1) / 2 : x0 + ((x1 - x0) * i) / (n - 1);
        const big = bigMiddle && n === 3 && i === 1;
        this.addEngine(g, x, y, big ? r * 1.5 : r * fit, mount, noz, false);
      }
    };
    if (!sternMods.length) {
      row(span0, span1, sternY, Math.min(st.engines, s && s.hull.width < 7 ? 1 : 2), st.engineR, st === STYLES.round);
    } else {
      // The hull's own stern edge (the base hull's bottom row, the engine rooms left out): its
      // nacelles go on the stretches either side of the first engine room.
      const inRoom = (tx: number, ty: number) => sternMods.some((m) => tx >= m.tx && tx < m.tx + m.w && ty > m.ty && ty < m.ty + m.h);
      let hullRow = -1;
      for (let ty = GRID_H - 1; ty >= 0 && hullRow < 0; ty--) for (let tx = 0; tx < GRID_W; tx++) if (solid(tx, ty) && !inRoom(tx, ty)) { hullRow = ty; break; }
      const hy = GRID_Y0 + (hullRow + 1) * TILE;
      const runs: [number, number][] = [];
      for (let tx = 0; tx < GRID_W; tx++) {
        const open = solid(tx, hullRow) && !inRoom(tx, hullRow) && !solid(tx, hullRow + 1);
        if (!open) continue;
        if (runs.length && runs[runs.length - 1][1] === tx - 1) runs[runs.length - 1][1] = tx; else runs.push([tx, tx]);
      }
      const wide = runs.filter(([r0, r1]) => r1 - r0 + 1 >= 2);
      for (const [r0, r1] of wide) {
        const n = r1 - r0 + 1 >= 4 ? Math.max(1, Math.floor(st.engines / Math.max(1, wide.length))) : 1;
        row(GRID_X0 + r0 * TILE + 30, GRID_X0 + (r1 + 1) * TILE - 30, hy, n, st.engineR, false);
      }
      // The engine rooms, top to bottom.
      const stack = [...sternMods].sort((p, q) => p.ty - q.ty);
      stack.forEach((m, i) => {
        const rx0 = GRID_X0 + m.tx * TILE, rx1 = rx0 + m.w * TILE, ry1 = GRID_Y0 + (m.ty + m.h) * TILE;
        // Radiator fins down both outer walls (a hot room), the same on every stage.
        for (const side of [-1, 1]) {
          const x = side < 0 ? rx0 : rx1;
          for (let y = GRID_Y0 + (m.ty + 1) * TILE + 6; y < ry1 - 18; y += 15) g.add(plate(Math.min(x, x + side * 16), y - 3, Math.max(x, x + side * 16), y + 3, 0.26, mount, 0.04));
        }
        if (i === stack.length - 1) row(rx0 + 30, rx1 - 30, ry1, Math.max(2, Math.min(3, wide.length ? 3 : st.engines)), st.engineR, false);
        else for (const side of [-1, 1]) this.addEngine(g, side < 0 ? rx0 - 6 : rx1 + 6, ry1 - 12, st.engineR * 0.9, mount, noz, true);
      });
    }
    for (const m of engineMods) {
      if (m.side === "stern") continue; // its thrust is in the stern cluster
      // A flank engine room: reactor fins along its outer wall, glowing between (no nozzle here).
      const ox = Math.round(Math.cos(m.rot));
      const rx0 = GRID_X0 + m.tx * TILE, ry0 = GRID_Y0 + m.ty * TILE, rx1 = rx0 + m.w * TILE, ry1 = ry0 + m.h * TILE;
      const x = ox > 0 ? rx1 : rx0;
      for (let y = ry0 + 26; y < ry1 - 20; y += 16) g.add(plate(Math.min(x, x + ox * 26), y - 3, Math.max(x, x + ox * 26), y + 3, 0.3, mount, 0.02));
      const gl = glow(0xff9a4a, 2.2, 0.35); gl.position.copy(P(x + ox * 10, (ry0 + ry1) / 2, 0.3)); g.add(gl);
    }
    // The fuel tank: a fat capsule clamped across the stern wall above the engines, with a lit
    // window along its top that shows how much burn is left (no numbers).
    {
      const cx = (span0 + span1) / 2, cy = sternY - TILE * 0.62, len = Math.min(1.5, Math.max(0.8, (span1 - span0) / 50 * 0.55));
      const tank = new THREE.Group();
      tank.position.copy(P(cx, cy, WALL_H + 0.2));
      const body = mesh(new THREE.CapsuleGeometry(0.2, len, 6, 14), toon(shade(this.look.trim, 1.25)));
      body.rotation.z = Math.PI / 2;
      tank.add(body);
      for (const k of [-0.36, 0.36]) tank.add(mesh(new THREE.TorusGeometry(0.205, 0.035, 6, 18), toon(PAL.metalDark), k * len, 0, 0).rotateY(Math.PI / 2));
      tank.add(mesh(new THREE.BoxGeometry(len * 0.86, 0.05, 0.14), toon(0x1a1720), 0, 0.19, 0));
      const fill = new THREE.Mesh(new THREE.BoxGeometry(len * 0.8, 0.04, 0.09), this.fuelMat);
      fill.geometry.translate(len * 0.4, 0, 0);
      fill.position.set(-len * 0.4, 0.215, 0);
      onLayer1(fill);
      tank.add(fill);
      this.fuelFill = fill;
      // A flame badge on its end (what it's for) and a little lamp that blinks red when it's dry.
      const badge = mesh(new THREE.ConeGeometry(0.08, 0.2, 8), toon(0xff8a3a), len * 0.5 + 0.2, 0.05, 0);
      badge.rotation.z = -Math.PI / 2;
      tank.add(badge);
      this.fuelLamp.position.set(-len * 0.5 - 0.22, 0.1, 0);
      tank.add(this.fuelLamp);
      g.add(tank);
    }
    // The two exhaust lights sit by the outermost engines.
    const l = this.engines[0], rr = this.engines[this.engines.length - 1];
    if (l) this.exLights[0].position.set(X(l.x), 0.4, Z(l.y) + 1.2);
    if (rr) this.exLights[1].position.set(X(rr.x), 0.4, Z(rr.y) + 1.2);
  }

  private addEngine(g: THREE.Group, x: number, y: number, r: number, mount: THREE.Material, noz: THREE.Material, side: boolean) {
    // A nacelle: a fat round housing half under the stern, a ring band, a flared nozzle.
    const R = r * 1.35;
    const body = mesh(new THREE.CylinderGeometry(R, R * 1.05, 1.3, 18), mount, X(x), 0.18, Z(y) - 0.1);
    body.rotation.x = Math.PI / 2;
    g.add(body);
    const cap = mesh(new THREE.SphereGeometry(R, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mount, X(x), 0.18, Z(y) - 0.75);
    cap.rotation.x = -Math.PI / 2;
    g.add(cap);
    const band = mesh(new THREE.TorusGeometry(R * 1.02, 0.05, 6, 20), toon(this.look.accent), X(x), 0.18, Z(y) + 0.2);
    g.add(band);
    const nz = mesh(new THREE.CylinderGeometry(r, r * 1.3, 0.45, 16, 1, true), noz, X(x), 0.2, Z(y + 16) + 0.2);
    nz.rotation.x = Math.PI / 2;
    g.add(nz);
    void side;
    const f = new THREE.Group();
    f.position.set(X(x), 0.2, Z(y + 16) + 0.4);
    f.add(plume(r));
    const fg = glow(0xff8a3a, 2.2 * (r / 0.34), 0.7); fg.position.z = 0.4; f.add(fg);
    onLayer1(f);
    g.add(f);
    this.engines.push({ flame: f, x, y, r, side });
  }

  /**
   * Little parts all over the shell, picked by the seed so no two ships match: vents, portholes,
   * hatches, tanks and dishes on the plating (never on a gun or hatch spot), antennae with
   * blinking tips, radiator fins and fuel tanks outside, running lights at the extremes.
   */
  private greebles(g: THREE.Group, r: () => number, kindAt: (tx: number, ty: number) => string, spots: Set<number>,
    hullC: number, trimC: number, accC: number, s: GameState | null) {
    const shellTiles: { tx: number; ty: number; out: number; spot: boolean }[] = [];
    for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++) {
      if (kindAt(tx, ty) !== "wall") continue;
      const out = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => kindAt(tx + dx, ty + dy) === "space").length;
      shellTiles.push({ tx, ty, out, spot: spots.has(idx(tx, ty)) });
    }
    const dark = toon(0x24222a), metal = toon(PAL.metal), trim = toon(trimC), hullL = toon(shade(hullC, 1.08));
    // Shell bits: a few here and there (a calm hull reads better than a busy one).
    const n = Math.min(shellTiles.length, 3 + Math.floor(shellTiles.length * (0.16 + r() * 0.08)));
    const pool = shellTiles.slice();
    for (let i = 0; i < n && pool.length; i++) {
      const t = pool.splice(Math.floor(r() * pool.length), 1)[0];
      const c = tileCenter(t.tx, t.ty);
      // Gun and hatch spots only get flat bits (a gun or hatch may sit on top later).
      const kind = t.spot ? Math.floor(r() * 3) : Math.floor(r() * 6);
      const y = WALL_H + 0.014;
      if (kind === 0) {
        // A vent: three dark slots.
        g.add(plate(c.x - 21, c.y - 18, c.x + 21, c.y + 18, 0.02, trim, y));
        for (let k = -1; k <= 1; k++) g.add(plate(c.x - 16, c.y + k * 10 - 3, c.x + 16, c.y + k * 10 + 3, 0.03, dark, y));
      } else if (kind === 1) {
        // A porthole, lit from inside.
        g.add(mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.05, 18), trim, X(c.x), y + 0.02, Z(c.y)));
        const w = mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 18), lit(r() < 0.5 ? 0xffe2a0 : 0xbff4ff), X(c.x), y + 0.03, Z(c.y));
        w.castShadow = false;
        g.add(w);
      } else if (kind === 2) {
        // A service hatch with a handle.
        g.add(plate(c.x - 16, c.y - 16, c.x + 16, c.y + 16, 0.025, hullL, y));
        g.add(plate(c.x - 8, c.y - 3, c.x + 8, c.y + 3, 0.05, dark, y));
      } else if (kind === 3) {
        // A small tank lying on the plating.
        const tk = mesh(new THREE.CapsuleGeometry(0.11, 0.42, 4, 10), toon(r() < 0.5 ? accC : 0xd8dce4), X(c.x), y + 0.11, Z(c.y));
        tk.rotation.z = Math.PI / 2;
        tk.rotation.y = r() < 0.5 ? 0 : Math.PI / 2;
        g.add(tk);
      } else if (kind === 4) {
        // A little dish.
        g.add(mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.18, 8), metal, X(c.x), y + 0.09, Z(c.y)));
        const dish = mesh(new THREE.SphereGeometry(0.2, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2.6), toon(0xe8e4dc), X(c.x), y + 0.3, Z(c.y));
        dish.rotation.set(Math.PI + 0.6, 0, r() * 2);
        g.add(dish);
      } else {
        // An antenna with a blinking tip.
        const h = 0.6 + r() * 0.7;
        g.add(mesh(new THREE.CylinderGeometry(0.02, 0.035, h, 6), metal, X(c.x), y + h / 2, Z(c.y)));
        const col = r() < 0.5 ? 0xff5a4a : 0xffe27a;
        const lm = new THREE.MeshBasicMaterial({ color: col });
        const tip = mesh(new THREE.SphereGeometry(0.05, 8, 6), lm, X(c.x), y + h, Z(c.y));
        tip.castShadow = false;
        g.add(tip);
        const gs = glow(col, 0.9, 0.7); gs.position.copy(P(c.x, c.y, y + h)); g.add(gs);
        this.blinkers.push({ m: lm, s: gs, ph: r(), on: col, off: shade(col, 0.3) });
      }
    }
    // Outside the hull: radiators or fuel tanks on struts on one or both flanks (away from modules).
    const modOn = (side: "left" | "right", ty: number) => (s?.hull.modules ?? []).some((m) => m.side === side && ty >= m.ty - 1 && ty <= m.ty + m.h);
    const rows: { ty: number; l: number; r: number }[] = [];
    for (let ty = 0; ty < GRID_H; ty++) {
      let l = 99, rt = -1;
      for (let tx = 0; tx < GRID_W; tx++) if (kindAt(tx, ty) !== "space") { l = Math.min(l, tx); rt = Math.max(rt, tx); }
      if (rt >= 0) rows.push({ ty, l, r: rt });
    }
    const flank = r() < 0.5 ? "radiators" : r() < 0.6 ? "tanks" : "none";
    if (flank !== "none" && rows.length > 6) {
      const row = rows[Math.floor(rows.length * (0.35 + r() * 0.3))];
      for (const sd of [-1, 1] as const) {
        if (modOn(sd < 0 ? "left" : "right", row.ty)) continue;
        const ex = sd < 0 ? GRID_X0 + row.l * TILE : GRID_X0 + (row.r + 1) * TILE, y0 = GRID_Y0 + row.ty * TILE;
        g.add(plate(Math.min(ex, ex + sd * 34), y0 + 22, Math.max(ex, ex + sd * 34), y0 + 34, 0.08, dark, 0.12));
        if (flank === "radiators") {
          for (let k = 0; k < 5; k++) {
            const x = ex + sd * (30 + k * 10);
            g.add(plate(x - 2.5, y0 - 30, x + 2.5, y0 + 86, 0.22, toon(shade(0xd8dce4, 0.85 + (k % 2) * 0.1)), 0.04));
          }
        } else {
          const tk = mesh(new THREE.CapsuleGeometry(0.28, 1.3, 6, 14), toon(accC), X(ex + sd * 52), 0.2, Z(y0 + 28));
          tk.rotation.x = Math.PI / 2;
          g.add(tk);
          for (const k of [-0.4, 0.4]) g.add(mesh(new THREE.TorusGeometry(0.29, 0.04, 6, 16), trim, X(ex + sd * 52), 0.2, Z(y0 + 28) + k));
        }
      }
    }
    // Running lights at the far left (red), far right (green) and the stern (white).
    const B = SHIP_BOX;
    const midRow = rows[Math.floor(rows.length / 2)];
    const lights: [number, number, number][] = [
      [GRID_X0 + midRow.l * TILE - 6, GRID_Y0 + midRow.ty * TILE + TILE / 2, 0xff4a3a],
      [GRID_X0 + (midRow.r + 1) * TILE + 6, GRID_Y0 + midRow.ty * TILE + TILE / 2, 0x4af07a],
      [B.nose.x, B.y0 - 4, 0xffffff],
    ];
    lights.forEach(([x, y, col], i) => {
      const lm = new THREE.MeshBasicMaterial({ color: col });
      const b = mesh(new THREE.SphereGeometry(0.08, 8, 6), lm, X(x), 0.3, Z(y));
      b.castShadow = false;
      g.add(b);
      const gs = glow(col, 1.4, 0.8); gs.position.copy(P(x, y, 0.32)); g.add(gs);
      this.blinkers.push({ m: lm, s: gs, ph: i * 0.33, on: col, off: shade(col, 0.35) });
    });
  }

  /** The style's silhouette dressing: nose, fins, wings, ribs, bumpers, portholes. */
  private dressStyle(g: THREE.Group, style: HullStyle, r: () => number, solid: Pred,
    m: { hullMat: THREE.Material; trimMat: THREE.Material; accMat: THREE.Material; accC: number; trimC: number; hullC: number }, s: GameState | null) {
    const B = SHIP_BOX, nose = B.nose;
    const rows: { ty: number; l: number; r: number }[] = [];
    for (let ty = 0; ty < GRID_H; ty++) {
      let l = 99, rt = -1;
      for (let tx = 0; tx < GRID_W; tx++) if (solid(tx, ty)) { l = Math.min(l, tx); rt = Math.max(rt, tx); }
      if (rt >= 0) rows.push({ ty, l, r: rt });
    }
    const modRows = (side: "left" | "right", ty: number) => (s?.hull.modules ?? []).some((mm) => mm.side === side && ty >= mm.ty - 1 && ty <= mm.ty + mm.h);
    const edgeX = (row: { l: number; r: number }, sd: -1 | 1) => (sd < 0 ? GRID_X0 + row.l * TILE : GRID_X0 + (row.r + 1) * TILE);
    const rowY = (ty: number) => GRID_Y0 + ty * TILE;
    /** The flank's longest straight run of rows (same edge, no module there): for pods and containers. */
    const flank = (sd: -1 | 1) => {
      let best: { a: number; b: number; x: number } | null = null, cur: { a: number; b: number; x: number } | null = null;
      for (const rw of rows) {
        const x = edgeX(rw, sd), free = !modRows(sd < 0 ? "left" : "right", rw.ty);
        if (free && cur && cur.x === x && cur.b === rw.ty - 1) cur.b = rw.ty;
        else cur = free ? { a: rw.ty, b: rw.ty, x } : null;
        if (cur && (!best || cur.b - cur.a > best.b - best.a)) best = { ...cur };
      }
      return best;
    };
    // A stripe band down each side's wall top (the accent color), on the main hull rows.
    const main = rows.filter((rw) => !modRows("left", rw.ty) || !modRows("right", rw.ty));
    switch (style) {
      case "dart": {
        // A pointed nose cone ahead of the nose, two swept stern fins, a racing stripe.
        g.add(flat([[nose.x - 40, nose.y + 6], [nose.x + 40, nose.y + 6], [nose.x + 12, nose.y - 58], [nose.x, nose.y - 74], [nose.x - 12, nose.y - 58]], 0.55, m.hullMat, 0.05));
        g.add(flat([[nose.x - 9, nose.y - 30], [nose.x + 9, nose.y - 30], [nose.x, nose.y - 66]], 0.05, m.accMat, 0.6));
        const last = rows[rows.length - 1];
        for (const sd of [-1, 1] as const) {
          const ex = edgeX(last, sd), y = rowY(last.ty);
          if (!modRows(sd < 0 ? "left" : "right", last.ty)) g.add(flat([[ex - sd * 10, y - 70], [ex + sd * 70, y + 40], [ex + sd * 60, y + 62], [ex - sd * 10, y + 40]], 0.18, m.accMat, 0.12));
        }
        for (const sd of [-1, 1] as const) for (const rw of main.slice(2, -1)) {
          if (modRows(sd < 0 ? "left" : "right", rw.ty)) continue;
          const ex = edgeX(rw, sd) - sd * 12;
          g.add(plate(ex - 4, rowY(rw.ty) + 4, ex + 4, rowY(rw.ty) + TILE - 4, 0.02, m.accMat, WALL_H + 0.05));
        }
        break;
      }
      case "barge": {
        // Hazard bumpers on the four corners, a bumper bar on the nose, rivets round the lip.
        const top = rows[0], bot = rows[rows.length - 1];
        for (const [rw, dy] of [[top, -1], [bot, 1]] as const) for (const sd of [-1, 1] as const) {
          const ex = edgeX(rw, sd), y = dy < 0 ? rowY(rw.ty) : rowY(rw.ty) + TILE;
          const bx0 = sd < 0 ? ex - 14 : ex - 46, by0 = dy < 0 ? y - 14 : y - 46;
          g.add(plate(bx0, by0, bx0 + 60, by0 + 60, 0.5, toon(PAL.hazard), 0.05));
          for (let k = 0; k < 2; k++) g.add(plate(bx0 + 10 + k * 24, by0 - 1, bx0 + 20 + k * 24, by0 + 61, 0.51, toon(0x2a2520), 0.05));
        }
        g.add(plate(nose.x - 70, nose.y - 22, nose.x + 70, nose.y + 6, 0.42, m.trimMat, 0.1));
        // Dark armour skirts down both flanks.
        for (const sd of [-1, 1] as const) {
          const f = flank(sd);
          if (!f || f.b - f.a < 2) continue;
          const y0 = rowY(f.a) + 20, y1 = rowY(f.b) + TILE - 20;
          g.add(plate(Math.min(f.x, f.x + sd * 22), y0, Math.max(f.x, f.x + sd * 22), y1, 0.46, m.trimMat, -0.06));
          for (let y = y0 + 30; y < y1 - 10; y += 60) g.add(plate(Math.min(f.x + sd * 4, f.x + sd * 24), y - 4, Math.max(f.x + sd * 4, f.x + sd * 24), y + 4, 0.48, toon(PAL.hazard), -0.06));
        }
        for (const sd of [-1, 1] as const) for (const rw of rows) {
          if (modRows(sd < 0 ? "left" : "right", rw.ty)) continue;
          const ex = edgeX(rw, sd) - sd * 10;
          g.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 8), m.trimMat, X(ex), WALL_H + 0.06, Z(rowY(rw.ty) + TILE / 2)));
        }
        break;
      }
      case "round": {
        // A glass dome on the nose, portholes glowing down both sides.
        const domeY = nose.y + 14;
        const dome = mesh(new THREE.SphereGeometry(0.85, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), toon(PAL.glass, 0x223344), X(nose.x), 0.25, Z(domeY));
        dome.scale.set(1.2, 0.8, 0.9);
        g.add(dome);
        const domeRing = mesh(new THREE.TorusGeometry(0.9, 0.08, 8, 28), m.trimMat, X(nose.x), 0.28, Z(domeY)).rotateX(Math.PI / 2);
        g.add(domeRing);
        // Round pontoons along both flanks, banded, with a glowing ring light at each end.
        for (const sd of [-1, 1] as const) {
          const f = flank(sd);
          if (!f || f.b - f.a < 3) continue;
          const y0 = rowY(f.a) + 40, y1 = rowY(f.b) + TILE - 40, x = f.x + sd * 30;
          const len = (y1 - y0) / 50;
          const pod = mesh(new THREE.CapsuleGeometry(0.5, Math.max(0.2, len - 1), 8, 18), m.hullMat, X(x), 0.25, Z((y0 + y1) / 2));
          pod.rotation.x = Math.PI / 2;
          g.add(pod);
          for (const k of [-0.3, 0, 0.3]) g.add(mesh(new THREE.TorusGeometry(0.51, 0.05, 6, 20), m.trimMat, X(x), 0.25, Z((y0 + y1) / 2) + k * len));
          for (const yy of [y0, y1]) { const gl = glow(m.accC, 1.2, 0.6); gl.position.copy(P(x, yy, 0.5)); g.add(gl); }
        }
        for (const sd of [-1, 1] as const) for (const rw of rows.filter((_, i) => i % 2 === 1)) {
          if (modRows(sd < 0 ? "left" : "right", rw.ty)) continue;
          const ex = edgeX(rw, sd) - sd * 22, y = rowY(rw.ty) + TILE / 2;
          g.add(mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 16), m.trimMat, X(ex), WALL_H + 0.05, Z(y)));
          const w = mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 16), lit(0xffe2a0), X(ex), WALL_H + 0.06, Z(y));
          w.castShadow = false;
          g.add(w);
        }
        break;
      }
      case "hauler": {
        // A bubble canopy over the cockpit, cargo ribs down the hold, stencil stripes.
        const can = mesh(new THREE.SphereGeometry(0.62, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), toon(PAL.glass, 0x223344), X(nose.x), WALL_H, Z(nose.y + 26));
        can.scale.set(1.1, 0.7, 1.0);
        g.add(can);
        // Cargo pods built into both flanks: one long faired pannier per side in the hull's own
        // paint, sitting tight against the hull (no gap), split into bays by trim ribs, with an
        // accent stencil on each bay. Part of the ship, not loose crates hanging off it.
        const podC = shade(m.hullC, 0.86), ribMat = m.trimMat;
        for (const sd of [-1, 1] as const) {
          const f = flank(sd);
          if (!f || f.b - f.a < 2) continue;
          const y0 = rowY(f.a) + 18, y1 = rowY(f.b) + TILE - 18;
          const x0 = Math.min(f.x - sd * 6, f.x + sd * 30), x1 = Math.max(f.x - sd * 6, f.x + sd * 30);
          g.add(plate(x0, y0, x1, y1, 0.52, toon(podC), -0.06));
          g.add(plate(x0 + 3, y0 + 3, x1 - 3, y1 - 3, 0.04, toon(shade(podC, 1.08)), 0.46)); // a lighter lid
          const n = Math.max(1, Math.floor((y1 - y0) / 92));
          const h = (y1 - y0) / n;
          for (let i = 0; i <= n; i++) {
            const yy = y0 + h * i;
            g.add(plate(x0 - 2, yy - 3, x1 + 2, yy + 3, 0.56, ribMat, -0.06));
          }
          for (let i = 0; i < n; i++) {
            const cy = y0 + h * (i + 0.5), cx = (x0 + x1) / 2;
            g.add(plate(cx - 5, cy - h * 0.22, cx + 5, cy + h * 0.22, 0.02, m.accMat, 0.5));
          }
        }
        const mid = rows[Math.floor(rows.length * 0.65)];
        for (const sd of [-1, 1] as const) {
          if (modRows(sd < 0 ? "left" : "right", mid.ty)) continue;
          const ex = edgeX(mid, sd) - sd * 28;
          for (let k = 0; k < 3; k++) g.add(plate(ex - 6, rowY(mid.ty) - 30 + k * 30, ex + 6, rowY(mid.ty) - 14 + k * 30, 0.02, m.accMat, WALL_H + 0.05));
        }
        break;
      }
      case "winged": {
        // Real wings from the widest rows, swept back, gold-edged, with blinking tip lights; a blade nose.
        g.add(flat([[nose.x - 10, nose.y + 10], [nose.x + 10, nose.y + 10], [nose.x + 4, nose.y - 60], [nose.x - 4, nose.y - 60]], 0.3, m.accMat, 0.3));
        // The wings belong to the ship's own hull (its widest rows, not a bolted-on room's), and
        // they stay when a room bolts on beside them: they move out to the room's outer wall.
        const mods = s?.hull.modules ?? [];
        const inMod = (tx: number, ty: number) => mods.some((mm) => tx >= mm.tx && tx < mm.tx + mm.w && ty >= mm.ty && ty < mm.ty + mm.h);
        const own = rows.map((rw) => {
          let l = 99, rt = -1;
          for (let tx = 0; tx < GRID_W; tx++) if (solid(tx, rw.ty) && !inMod(tx, rw.ty)) { l = Math.min(l, tx); rt = Math.max(rt, tx); }
          return { ty: rw.ty, l, r: rt };
        }).filter((rw) => rw.r >= 0);
        const widest = Math.max(...own.map((rw) => rw.r - rw.l));
        const wingRows = own.filter((rw) => rw.r - rw.l === widest);
        if (wingRows.length) {
          // (Stubby and well aft at the start: they grow with the ship.)
          const ty0 = wingRows[Math.floor(wingRows.length * 0.4)].ty, ty1 = wingRows[wingRows.length - 1].ty;
          for (const sd of [-1, 1] as const) {
            // The outermost solid edge over those rows (a room bolted on that side pushes it out).
            const near = rows.filter((rw) => rw.ty >= ty0 && rw.ty <= ty1), edges = near.map((rw) => edgeX(rw, sd));
            const ex = sd < 0 ? Math.min(...edges) : Math.max(...edges), at = near.filter((_, i) => Math.abs(edges[i] - ex) < 1);
            const ya = rowY(at[0].ty), yb = rowY(at[at.length - 1].ty) + TILE;
            const span = 56 + r() * 20 + Math.min(6, mods.length) * 18;
            const tip: [number, number] = [ex + sd * span, yb + 40];
            g.add(flat([[ex - sd * 6, ya + 10], [ex + sd * span * 0.75, ya + 60], tip, [ex + sd * span * 0.9, yb + 70], [ex - sd * 6, yb]], 0.16, m.hullMat, 0.18));
            g.add(flat([[ex + sd * span * 0.75, ya + 60], tip, [tip[0] - sd * 18, tip[1] + 4], [ex + sd * span * 0.7, ya + 74]], 0.17, m.trimMat, 0.19));
            const col = sd < 0 ? 0xff5a4a : 0x63d97a;
            const lm = new THREE.MeshBasicMaterial({ color: col });
            const bulb = mesh(new THREE.SphereGeometry(0.1, 10, 8), lm, X(tip[0]), 0.42, Z(tip[1]));
            bulb.castShadow = false;
            g.add(bulb);
            const gs = glow(col, 1.6, 0.8);
            gs.position.copy(P(tip[0], tip[1], 0.5));
            g.add(gs);
            this.blinkers.push({ m: lm, s: gs, ph: sd < 0 ? 0 : 0.5, on: col, off: shade(col, 0.3) });
          }
        }
        break;
      }
    }
    void m.accC; void m.trimC;
  }

  /** A module's exterior: what kind of room it is, readable from the couch. */
  private dressModule(g: THREE.Group, mod: ShipModule, r: () => number, clad: THREE.Material, acc: THREE.Material) {
    const x0 = GRID_X0 + mod.tx * TILE, y0 = GRID_Y0 + mod.ty * TILE, x1 = x0 + mod.w * TILE, y1 = y0 + mod.h * TILE;
    const ox = Math.round(Math.cos(mod.rot)), oy = Math.round(Math.sin(mod.rot));
    // The outer edge's middle and its run along the outer wall (tangent).
    const ex = ox > 0 ? x1 : ox < 0 ? x0 : (x0 + x1) / 2, ey = oy > 0 ? y1 : (y0 + y1) / 2;
    const tx = -oy, ty = ox, half = (ox !== 0 ? mod.h : mod.w) * TILE / 2 - TILE * 0.6;
    const along = (k: number, out: number) => ({ x: ex + tx * k * half + ox * out, y: ey + ty * k * half + oy * out });
    const v = mod.variant;
    // A slim band of the room's own colour along its outer wall (what kind of room it is).
    {
      const a = along(-1, -TILE * 0.5 + 3), b = along(1, -TILE * 0.5 + 3);
      const w = 4;
      g.add(plate(Math.min(a.x, b.x) - (ox ? w : 0), Math.min(a.y, b.y) - (oy ? w : 0), Math.max(a.x, b.x) + (ox ? w : 0), Math.max(a.y, b.y) + (oy ? w : 0), 0.02, acc, WALL_H + 0.02));
    }
    switch (mod.kind) {
      case "gunBay": {
        // Armor fins and red chevrons.
        for (const k of [-1, 1]) {
          const a = along(k * 0.8, 0), b = along(k * 0.8, 34);
          g.add(plate(Math.min(a.x, b.x) - (ox ? 0 : 10), Math.min(a.y, b.y) - (oy ? 0 : 10), Math.max(a.x, b.x) + (ox ? 0 : 10), Math.max(a.y, b.y) + (oy ? 0 : 10), 0.5, clad, 0.05));
        }
        for (let i = -1; i <= 1; i++) {
          const c = along(i * 0.35, -26);
          g.add(plate(c.x - 8, c.y - 8, c.x + 8, c.y + 8, 0.02, acc, WALL_H + 0.08));
        }
        break;
      }
      case "hatchBay": {
        // A docking collar on the outer wall and two light posts.
        const c = along(0, 8);
        const collar = mesh(new THREE.TorusGeometry(0.42, 0.11, 8, 24), toon(PAL.hazard), X(c.x), 0.4, Z(c.y));
        collar.rotation.set(Math.PI / 2, 0, 0);
        collar.rotation.y = Math.atan2(ox, oy);
        g.add(collar);
        for (const k of [-1, 1]) {
          const p = along(k * 0.95, 14);
          g.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 6), toon(PAL.metalDark), X(p.x), 0.45, Z(p.y)));
          const lm = new THREE.MeshBasicMaterial({ color: 0xffd27a });
          g.add(mesh(new THREE.SphereGeometry(0.08, 8, 6), lm, X(p.x), 0.92, Z(p.y)));
          const gs = glow(0xffd27a, 1.2, 0.7); gs.position.copy(P(p.x, p.y, 0.95)); g.add(gs);
          this.blinkers.push({ m: lm, s: gs, ph: k > 0 ? 0.5 : 0, on: 0xffd27a, off: 0x5a4a2a });
        }
        break;
      }
      case "hold": {
        // Ribs across the outer wall (nothing hangs outside: cargo lives inside).
        for (let i = -1; i <= 1; i++) {
          const a = along(i * 0.7, -10), b = along(i * 0.7, 6);
          g.add(plate(Math.min(a.x, b.x) - (ox ? 0 : 6), Math.min(a.y, b.y) - (oy ? 0 : 6), Math.max(a.x, b.x) + (ox ? 0 : 6), Math.max(a.y, b.y) + (oy ? 0 : 6), WALL_H + 0.08, toon(shade(this.look.trim, 1.1)), -0.04));
        }
        void v; void r;
        break;
      }
      case "lounge": {
        // Warm windows along the outer wall and a little potted plant on the corner.
        for (let i = -1; i <= 1; i++) {
          const c = along(i * 0.66, -14);
          const w = plate(c.x - (ox ? 5 : 16), c.y - (oy ? 5 : 16), c.x + (ox ? 5 : 16), c.y + (oy ? 5 : 16), 0.03, lit(0xffd890), WALL_H + 0.05);
          w.castShadow = false;
          g.add(w);
          const gs = glow(0xffc070, 1.4, 0.4); gs.position.copy(P(c.x + ox * 20, c.y + oy * 20, 0.6)); g.add(gs);
        }
        const pc = along(0.95, -28);
        g.add(mesh(new THREE.CylinderGeometry(0.12, 0.09, 0.2, 10), toon(0xb8643a), X(pc.x), WALL_H + 0.1, Z(pc.y)));
        for (let i = 0; i < 4; i++) {
          const leaf = mesh(new THREE.SphereGeometry(0.11, 8, 6), toon(0x5aa04a), X(pc.x) + Math.cos(i * 1.6) * 0.08, WALL_H + 0.3 + i * 0.03, Z(pc.y) + Math.sin(i * 1.6) * 0.08);
          leaf.scale.set(1, 0.6, 1.6);
          g.add(leaf);
        }
        break;
      }
      case "mast": {
        // A tall mast on the outer corner with a lamp on top (it lights the space around).
        const p = along(v === 1 ? -0.8 : 0.8, -20);
        g.add(mesh(new THREE.CylinderGeometry(0.06, 0.09, 2.4, 8), toon(PAL.metal), X(p.x), WALL_H + 1.2, Z(p.y)));
        g.add(mesh(new THREE.CylinderGeometry(0.2, 0.12, 0.18, 12), clad, X(p.x), WALL_H + 2.45, Z(p.y)));
        const bulb = mesh(new THREE.SphereGeometry(0.14, 12, 8), lit(0xfff0c0), X(p.x), WALL_H + 2.6, Z(p.y));
        bulb.castShadow = false;
        g.add(bulb);
        const gs = glow(0xffe2a0, 3.2, 0.7); gs.position.copy(P(p.x, p.y, WALL_H + 2.6)); g.add(gs);
        this.mastLamps.push(gs);
        for (let i = 0; i < 2; i++) {
          const q = along(-0.3 + i * 0.6, 10);
          g.add(plate(q.x - 6, q.y - 6, q.x + 6, q.y + 6, 0.9, toon(PAL.metalDark), -0.05));
        }
        break;
      }
      case "deck": {
        // Railing posts along the outer wall.
        for (let i = 0; i <= 4; i++) {
          const p = along(-1 + i * 0.5, -10);
          g.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.36, 6), toon(PAL.metal), X(p.x), WALL_H + 0.18, Z(p.y)));
        }
        const a = along(-1, -10), b = along(1, -10);
        g.add(plate(Math.min(a.x, b.x) - 2, Math.min(a.y, b.y) - 2, Math.max(a.x, b.x) + 2, Math.max(a.y, b.y) + 2, 0.04, toon(PAL.metal), WALL_H + 0.34));
        break;
      }
      case "engine": break; // its nacelle is with the engines
    }
    void acc;
  }

  // ------------------------------------------------------------------ attach points and ghosts

  private drawAttach(s: GameState, t: number, dt: number) {
    const carrying = s.crew.filter((c) => {
      if (c.carryBox === null) return false;
      return s.boxes.find((b) => b.id === c.carryBox)?.item === "module";
    });
    const on = carrying.length > 0 && s.phase === "build";
    // Only the points that take a kind someone is carrying (engines: the stern; rooms: the sides).
    const kinds = new Set(carrying.map((c) => s.boxes.find((b) => b.id === c.carryBox)?.module ?? null));
    const takes = (a: AttachPoint) => [...kinds].some((k) => !k || fitsKind(a, k));
    const key = on ? `${s.hull.key}|${s.hull.attach.map((a) => `${a.ok}${a.why}${takes(a)}`).join(",")}` : "";
    if (key !== this.attachKey) {
      this.attachKey = key;
      disposeTree(this.attach);
      this.attach.clear();
      if (on) for (const a of s.hull.attach) {
        if (!takes(a)) continue;
        const ox = Math.cos(a.rot), oy = Math.sin(a.rot);
        // (Past the nacelles at the stern, and up over them.)
        const far = a.side === "stern" ? 2.4 : 1.7;
        const out = { x: a.x + ox * TILE * far, y: a.y + oy * TILE * far };
        const grp = new THREE.Group();
        grp.position.copy(P(out.x, out.y, a.side === "stern" ? 1.05 : 0.75)); // over wings and fins
        const col = a.ok ? 0x63d97a : 0xff5a4a;
        const disc = onLayer1(new THREE.Mesh(new THREE.CircleGeometry(0.62, 32), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.25, depthWrite: false })));
        disc.rotation.x = -Math.PI / 2;
        const ring = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.55, 0.66, 36), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false })));
        ring.rotation.x = -Math.PI / 2;
        grp.add(disc, ring);
        if (a.ok) {
          // An arrow pointing in at the doorway.
          const sh = new THREE.Shape();
          sh.moveTo(0, 0.42); sh.lineTo(0.3, 0.05); sh.lineTo(0.12, 0.05); sh.lineTo(0.12, -0.36); sh.lineTo(-0.12, -0.36); sh.lineTo(-0.12, 0.05); sh.lineTo(-0.3, 0.05); sh.closePath();
          const ar = onLayer1(new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: 0xeaffef, transparent: true, opacity: 0.95, depthWrite: false })));
          ar.rotation.x = -Math.PI / 2;
          ar.rotation.z = Math.atan2(ox, oy); // points in at the doorway
          ar.position.y = 0.02;
          ar.name = "arrow";
          grp.add(ar);
        } else {
          // Why not, as a small icon: a gun or hatch in the way (move it), or a thing in the doorway.
          const icon = a.why === "wallThing" ? THING_ICONS.gun : MISC.hull;
          const sp = picture(svgTexture(`<svg viewBox="-60 -60 120 120"><circle r="56" fill="#2a1418" stroke="#ff5a4a" stroke-width="7"/><g transform="scale(.8)">${icon}</g><path d="M-40 40 L40 -40" stroke="#ff5a4a" stroke-width="10" stroke-linecap="round"/></svg>`, 128), 1.0);
          sp.position.y = 0.9;
          grp.add(sp);
        }
        grp.userData.ok = a.ok;
        this.attach.add(grp);
      }
    }
    this.attach.children.forEach((grp, i) => {
      const pulse = 1 + Math.sin(t * 5 + i) * 0.08;
      grp.scale.setScalar(grp.userData.ok ? pulse : 1);
      const ar = grp.getObjectByName("arrow");
      if (ar) ar.position.y = 0.02 + Math.abs(Math.sin(t * 4)) * 0.15;
    });
    // Ghosts: the room where it would bolt on. Red where it can't go (`placeTile.ok`: blocked, or the wrong kind here).
    const ghostList: { a: AttachPoint; ok: boolean }[] = [];
    for (const c of carrying) {
      const a = c.placeAttach !== null ? s.hull.attach.find((x) => x.id === c.placeAttach) : undefined;
      if (!a) continue;
      const ok = c.placeTile?.ok ?? a.ok;
      ghostList.push({ a, ok });
    }
    while (this.ghosts.children.length < ghostList.length) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.ghostMats.ok);
      onLayer1(m);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0xeaffef, transparent: true, opacity: 0.8 }));
      edges.layers.set(1);
      m.add(edges);
      this.ghosts.add(m);
    }
    const fr = this.frame;
    fr.x0 = SHIP_BOX.x0; fr.y0 = SHIP_BOX.y0; fr.x1 = SHIP_BOX.x1; fr.y1 = SHIP_BOX.y1;
    this.ghosts.children.forEach((o, i) => {
      const gh = ghostList[i];
      o.visible = !!gh && on;
      if (!o.visible) return;
      const a = gh.a;
      const m = o as THREE.Mesh;
      m.material = gh.ok ? this.ghostMats.ok : this.ghostMats.no;
      ((m.children[0] as THREE.LineSegments).material as THREE.LineBasicMaterial).color.setHex(gh.ok ? 0xeaffef : 0xffb0a0);
      fr.x0 = Math.min(fr.x0, GRID_X0 + a.tx * TILE); fr.x1 = Math.max(fr.x1, GRID_X0 + (a.tx + a.w) * TILE);
      fr.y0 = Math.min(fr.y0, GRID_Y0 + a.ty * TILE); fr.y1 = Math.max(fr.y1, GRID_Y0 + (a.ty + a.h) * TILE);
      const w = a.w * TILE / 50, d = a.h * TILE / 50;
      m.scale.set(w - 0.1, WALL_H, d - 0.1);
      m.position.copy(P(GRID_X0 + (a.tx + a.w / 2) * TILE, GRID_Y0 + (a.ty + a.h / 2) * TILE, WALL_H / 2 + 0.02 + Math.sin(t * 4) * 0.04));
    });
    for (const mt of [this.ghostMats.ok, this.ghostMats.no]) mt.opacity = 0.26 + Math.sin(t * 5) * 0.08;
    void dt;
  }

  // ------------------------------------------------------------------ bolting a module on

  /** A module just bolted on (event moduleOn): it slides in, clamps bite, sparks, the hull joins up. */
  boltOn(s: GameState, moduleId: number) {
    const mod = s.hull.modules.find((m) => m.id === moduleId);
    if (!mod) return;
    this.bolts.push({ mod, t: 0, piece: null, clamps: null, landed: false });
  }

  private makePiece(mod: ShipModule) {
    const grp = new THREE.Group();
    const inside: Pred = (tx, ty) => tx >= mod.tx && ty >= mod.ty && tx < mod.tx + mod.w && ty < mod.ty + mod.h;
    const pts = outline(inside);
    const inner = outline((tx, ty) => mod.tiles.some((q) => q.tx === tx && q.ty === ty));
    if (pts.length < 3 || inner.length < 3) return grp;
    const sh = roundShape(pts, 20);
    sh.holes.push(roundShape(inner, 8, new THREE.Path()));
    grp.add(slab(sh, WALL_H, toon(this.look.hull), 0, 0.03));
    grp.add(slab(roundShape(grow(pts, 10), 24), 0.36, toon(this.look.belly), -0.46, 0.05));
    grp.add(slab(roundShape(inner, 8), FLOOR_Y, toon(this.look.floor), 0));
    return grp;
  }

  private clampsFor(mod: ShipModule) {
    const grp = new THREE.Group();
    const ends = [mod.door[0], mod.door[mod.door.length - 1]];
    const ox = Math.round(Math.cos(mod.rot)), oy = Math.round(Math.sin(mod.rot));
    for (const d of ends) for (const k of [-1, 1]) {
      const c = tileCenter(d.tx, d.ty);
      const along = d === ends[0] ? -1 : 1;
      const p = { x: c.x + (-oy) * along * 30 + ox * k * 18, y: c.y + ox * along * 30 + oy * k * 18 };
      const cl = mesh(new THREE.BoxGeometry(0.3, 0.22, 0.3), toon(PAL.hazard), X(p.x), WALL_H + 0.11, Z(p.y));
      cl.add(mesh(new THREE.BoxGeometry(0.32, 0.06, 0.1), toon(0x2a2520), 0, 0.1, 0));
      grp.add(cl);
    }
    return grp;
  }

  private updateBolts(s: GameState, dt: number) {
    for (const b of this.bolts) {
      b.t += dt;
      const mod = b.mod;
      const ox = Math.cos(mod.rot), oy = Math.sin(mod.rot);
      if (!b.piece) {
        b.piece = this.makePiece(mod);
        this.inner.add(b.piece);
        this.key = ""; // rebuild without it
      }
      const slide = 0.6;
      const k = smooth(clamp(b.t / slide));
      const off = (1 - k) * 3.2 * TILE / 50;
      b.piece.position.set(ox * off, (1 - k) * 1.2, oy * off);
      if (!b.landed && b.t >= slide) {
        b.landed = true;
        b.clamps = this.clampsFor(mod);
        this.inner.add(b.clamps);
        this.onBolt(mod.door.map((d) => tileCenter(d.tx, d.ty)), this.look.accent);
      }
      if (b.clamps) {
        const ck = clamp((b.t - slide) / 0.15);
        b.clamps.children.forEach((c) => { c.scale.setScalar(0.3 + ck * 0.7); });
        const fade = clamp(1 - (b.t - slide - 1.4) / 0.5);
        b.clamps.visible = fade > 0;
        b.clamps.position.y = (1 - fade) * -0.3;
      }
    }
    const done = this.bolts.filter((b) => b.t > slideEnd);
    for (const b of done) { if (b.piece) { this.inner.remove(b.piece); disposeTree(b.piece); } if (b.clamps) { this.inner.remove(b.clamps); disposeTree(b.clamps); } }
    if (done.length) this.key = "";
    this.bolts = this.bolts.filter((b) => b.t <= slideEnd);
    void s;
  }

  // ------------------------------------------------------------------ frame

  /** Where a surge lands (world, the jump drive's crystal). */
  driveWorld() { return P(SPOTS.drive.x, SPOTS.drive.y - 14, 1.05); }

  /** Jumped straight into a phase: no bolting pieces left over. */
  settle() {
    for (const b of this.bolts) { if (b.piece) this.inner.remove(b.piece); if (b.clamps) this.inner.remove(b.clamps); }
    this.bolts = [];
    this.key = "";
  }

  update(s: GameState, t: number, dt: number, wallCarry: boolean) {
    // Rebuild when the plan changed (a module bolted on, a new run); a room still sliding in is left out.
    this.updateBolts(s, dt);
    const sliding = this.bolts.filter((b) => b.t <= slideEnd && !(b.landed && b.t > 0.62)).map((b) => b.mod);
    const want = `${s.hull.key}|${s.hull.seed}|${sliding.map((m) => m.id).join(",")}`;
    if (want !== this.key) { this.key = want; this.rebuild(s, sliding); }
    this.drawAttach(s, t, dt);

    const ship = s.ship;
    const inSystem = s.phase === "system";
    // Doors part for whoever's near; empty rooms dim; a back wall steps aside for a gun or hatch.
    for (const d of this.doors) {
      const near = s.crew.some((c) => Math.hypot(c.x - d.x, c.y - d.y) < TILE * 1.05) || s.passengers.some((p) => p.mode !== "gone" && Math.hypot(p.x - d.x, p.y - d.y) < TILE * 1.05);
      d.k = damp(d.k, near ? 1 : 0, near ? 14 : 6, dt);
      const o = d.k * TILE * 0.46;
      d.l.position.copy(P(d.x - d.ux * o, d.y - d.uy * o, 0)); d.r.position.copy(P(d.x + d.ux * o, d.y + d.uy * o, 0));
    }
    if (this.rooms.length) {
      const busy = new Set(s.crew.map((c) => { const q = tileAt(c.x, c.y); return idx(q.tx, q.ty); }));
      for (const rm of this.rooms) {
        let used = false;
        for (const q of busy) if (rm.tiles.has(q)) { used = true; break; }
        rm.m.opacity = damp(rm.m.opacity, used || s.phase === "build" ? 0 : 0.34, 3, dt);
      }
    }
    for (const m of this.signs) m.opacity = damp(m.opacity, s.phase === "system" || s.phase === "jump" ? 0 : 1, 3, dt);
    for (const b of this.backs) b.o.visible = !wallCarry && !s.things.some((x) => x.tx === b.tx && x.ty === b.ty);

    this.spotMat.opacity = damp(this.spotMat.opacity, wallCarry ? 0.55 + Math.sin(t * 5) * 0.2 : 0, 6, dt);
    for (const sp of this.spots) sp.m.visible = !s.things.some((x) => x.tx === sp.tx && x.ty === sp.ty);
    const onPad = s.boxes.some((b) => b.state === "offered" && b.carriedBy === null);
    this.padRing.opacity = damp(this.padRing.opacity, onPad ? 0.55 + Math.sin(t * 3) * 0.15 : 0.12, 4, dt);
    (this.padGlow.material as THREE.SpriteMaterial).opacity = this.padRing.opacity * 0.4;
    const fill = clamp(s.core.bank.length / 12);
    this.lineGlow.opacity = 0.35 + fill * 0.4 + (s.surge ? 0.3 : 0) + Math.sin(t * 4) * 0.05;

    const coreT = s.things.find((x) => x.kind === "core");
    const tap = coreT && coreT.user !== null ? coreT.progress : 0;
    // The Hearth: as tall and bright as it's hot; it leaps at every bite (a bead landing, a crate
    // fed in), and roars as a surge leaves it.
    this.ate = [];
    const beads = new Map(s.beads.map((b) => [b.id, b.kind]));
    for (const [id, k] of this.beadsSeen) if (!beads.has(id)) { this.ate.push(k); this.hearth.eat(0.45, POWER_HEX[k]); }
    if (this.ate.length > 6) this.ate.length = 6;
    this.beadsSeen = beads;
    if (s.surge && s.surge.id !== this.surgeSeen) this.hearth.eat(1, 0xb8fbff);
    this.surgeSeen = s.surge?.id ?? -1;
    if (this.fuelFlash > 0.98) this.hearth.eat(0.9, POWER_HEX.delivery);
    const fire = this.hearth.update(clamp(ship.heat ?? 0.7), fill + tap * 0.5, t, dt);
    this.coreLight.intensity = 1.2 + fire * 7 + fill * 3 + tap * 4;
    this.coreLight.color.setHex(0xff5a24).lerp(WARM, clamp(fire));
    (this.coreGlow.material as THREE.SpriteMaterial).color.setHex(0xff5020).lerp(WARM, clamp(fire));
    (this.coreGlow.material as THREE.SpriteMaterial).opacity = 0.14 + clamp(fire) * 0.16;
    this.coreGlow.scale.setScalar(1.6 + fire * 2.4 + tap * 0.8);
    this.needleK = damp(this.needleK, ship.needle, 6, dt);
    this.needle.rotation.z = 1.2 - this.needleK * 2.4 + Math.sin(t * 7) * 0.02 * (ship.needle > T.needleRed ? 4 : 1);

    const lev = s.things.find((x) => x.kind === "lever");
    const ready = inSystem && !!s.system?.leverOpen && s.stop?.system !== "boss";
    const pulled = lev?.progress ?? 0;
    // Ready: it stands taller, trembles, and calls out to be pulled (until someone's on it).
    this.lever.rotation.z = 0.5 - pulled * 1.1 + (ready && !pulled ? Math.sin(t * 19) * 0.05 : 0);
    this.lever.scale.setScalar(damp(this.lever.scale.x, ready ? 1.5 : 1, 6, dt));
    this.leverCall.root.position.copy(P(SPOTS.lever.x, SPOTS.lever.y, FLOOR_Y));
    this.leverCall.update(ready && !pulled, t, dt);
    this.leverWord.position.copy(P(SPOTS.lever.x - 45, SPOTS.lever.y, 2.4));
    this.leverWord.visible = ready && !pulled;
    this.knobMat.emissiveIntensity = ready ? 0.8 + Math.sin(t * 7) * 0.2 : 0;
    (this.knobGlow.material as THREE.SpriteMaterial).opacity = ready ? 0.75 + Math.sin(t * 7) * 0.2 : 0;
    this.knobGlow.scale.setScalar(ready ? 1.6 + Math.sin(t * 7) * 0.3 : 1.2);
    this.flare = Math.max(0, this.flare - dt * 1.6);
    const gaugeK = inSystem ? clamp(s.jump.gauge / Math.max(1, s.jump.target)) : 0;
    this.drive.rotation.y = t * (0.8 + gaugeK * 3);
    this.drive.scale.setScalar(1 + this.flare * 0.5);
    this.drive.scale.y = 1.5 * (1 + this.flare * 0.5);
    this.driveMat.color.setHex(ready ? 0xffffff : 0x86f4ff);
    (this.driveGlow.material as THREE.SpriteMaterial).opacity = 0.35 + gaugeK * 0.4 + this.flare * 0.8 + (ready ? Math.sin(t * 7) * 0.15 : 0);
    this.driveGlow.scale.setScalar(1.2 + gaugeK * 1.2 + this.flare * 3);
    this.screens.forEach((m, i) => m.color.setHex(Math.sin(t * 2 + i * 2) > 0.92 ? 0xffffff : i === 1 ? PAL.screenWarm : PAL.screen));
    this.yoke.rotation.z = damp(this.yoke.rotation.z, -ship.stick.x * 0.6, 8, dt);
    this.yoke.position.z = this.yokeZ + damp(this.yoke.position.z - this.yokeZ, ship.stick.y * 0.06, 8, dt);

    // Engines: the main flame grows with the push up the screen and the burn.
    const ax = (ship.vel.x - this.lastVel.x) / Math.max(dt, 1e-3), ay = (ship.vel.y - this.lastVel.y) / Math.max(dt, 1e-3);
    this.lastVel = { x: ship.vel.x, y: ship.vel.y };
    this.boost = Math.max(0, this.boost - dt * 0.8);
    const flying = inSystem || s.phase === "jump";
    const up = clamp(-ay / 300);
    const base = s.phase === "lobby" || s.phase === "build" ? 0.18 : flying ? 0.3 + ship.thrust * 0.45 : 0.3;
    // An empty tank: the burn is weak and the flames cough and sputter.
    const dry = ship.fuel <= 0.05;
    const flame = (base + up * 0.9) * (ship.burning ? (dry ? 1.12 : 1.7) : 1) + this.boost * 1.6 + (flying ? 0.25 : 0);
    PLUME_TIME.value = t;
    this.engines.forEach((e, i) => {
      const cough = dry && ship.burning && flying ? 0.55 + (noise1(t * 22 + i * 5, 7) > 0.55 ? 0 : 0.45) : 1;
      const k = flame * cough * (0.85 + noise1(t * 14 + i * 9, 3) * 0.3) * (e.side ? 1.15 : 1);
      e.flame.scale.set(1 + this.boost * 0.4, 1 + this.boost * 0.4, Math.max(0.05, k));
    });
    this.exLights.forEach((l, i) => { l.intensity = (1.5 + noise1(t * 12, i + 1) * 1.5) * (0.4 + flame); });
    this.puff = { x: inSystem && ship.thrust > 0 ? clamp(ax / 260, -1, 1) : 0, y: inSystem && ship.thrust > 0 ? clamp(ay / 260, -1, 1) : 0 };
    for (const b of this.blinkers) {
      const on = ((t * 0.9 + b.ph) % 1) < 0.25;
      b.m.color.setHex(on ? b.on : b.off);
      (b.s.material as THREE.SpriteMaterial).opacity = on ? 0.85 : 0.08;
    }
    // The fuel window: amber while there's fuel, blinking red once it runs low; a flash when fed.
    const fuelF = clamp(ship.fuel / T.fuelMax);
    this.fuelK = damp(this.fuelK, fuelF, 3, dt);
    this.fuelFlash = Math.max(0, this.fuelFlash - dt * 1.5);
    if (this.fuelFill) { this.fuelFill.scale.x = Math.max(0.02, this.fuelK); this.fuelFill.visible = this.fuelK > 0.01; }
    const low = fuelF < 0.2, blink = Math.sin(t * 7) > 0;
    this.fuelMat.color.setHex(this.fuelFlash > 0.05 ? 0xfff2c0 : low ? 0xff5a3a : 0xffb04a);
    const lm = this.fuelLamp.material as THREE.SpriteMaterial;
    lm.color.setHex(low ? 0xff4a3a : 0xffb04a);
    lm.opacity = (low ? (blink ? 0.9 : 0.1) : 0.35) + this.fuelFlash * 0.6;
    this.fuelLamp.scale.setScalar(1.1 + this.fuelFlash * 2.5);
    // The ion storm's crackle.
    this.zap = damp(this.zap, ship.inStorm && inSystem ? 1 : 0, 3, dt);
    this.zapMat.opacity = this.zap * (0.05 + Math.max(0, noise1(t * 18, 11) - 0.45) * 0.5);
    for (const l of this.mastLamps) (l.material as THREE.SpriteMaterial).opacity = 0.6 + Math.sin(t * 2) * 0.12;

    const dust = (s.moth?.dust ?? 0) > 0;
    this.dimK = damp(this.dimK, dust ? 0.85 : ship.inNebula ? 0.7 : 0, 2, dt);
    (this.dim.material as THREE.MeshBasicMaterial).opacity = this.dimK * 0.22;
    this.cabin.intensity = (4.5 + noise1(t * 2, 4) * 0.5 + this.flare * 12) * (1 - this.dimK * 0.85);
    this.hold.intensity = (7 + noise1(t * 3, 8) * 0.6) * (1 - this.dimK * 0.85);

    // A gentle bank as it slides sideways (the interior never turns).
    this.root.rotation.z = damp(this.root.rotation.z, inSystem ? clamp(-ship.vel.x / 9000, -0.03, 0.03) : 0, 3, dt);
    this.root.rotation.x = damp(this.root.rotation.x, inSystem ? clamp(ship.vel.y / 14000, -0.02, 0.02) : 0, 3, dt);
  }

  /** Where the steering thrusters are (ship-frame px), for their puffs. */
  thruster(side: "nose" | "left" | "right") { return this.thrusters[side]; }
}

/** One engine's fire: a stack of see-through shells streaming back, white-hot at the nozzle, orange
 *  then red at the ragged tip, with bright beads down its middle. Unit length 3.4 m; the engine
 *  stretches it with the push. All of them share one clock. */
export const PLUME_TIME = { value: 0 };
let plumeMat: THREE.ShaderMaterial | null = null;
function plume(r: number) {
  plumeMat ??= new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: PLUME_TIME },
    vertexShader: /* glsl */ `
      varying vec2 vP; varying float vSeed;
      void main() { vP = uv; vec4 w = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); vSeed = fract(w.x * 0.37) * 9.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying float vSeed; uniform float uTime;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float along = vP.y, side = abs(vP.x - 0.5) * 2.0;
        float lick = n2(vec2(vP.x * 5.0 + vSeed, along * 4.0 - uTime * 9.0)) * 0.6 + n2(vec2(vP.x * 11.0, along * 9.0 - uTime * 15.0 + vSeed)) * 0.4;
        // Wide just off the nozzle, drawn to a torn point.
        float wide = (0.62 + 0.38 * smoothstep(0.0, 0.12, along)) * pow(1.0 - along, 0.55);
        float body = smoothstep(wide, wide * 0.55, side + (lick - 0.5) * 0.9 * along);
        float core = smoothstep(wide * 0.55, wide * 0.1, side) * smoothstep(0.5, 0.0, along);
        float beads = pow(0.5 + 0.5 * cos(along * 30.0 - 0.6), 4.0) * smoothstep(0.5, 0.05, along) * smoothstep(0.34, 0.0, side);
        vec3 c = mix(vec3(1.25, 0.4, 0.05), vec3(0.8, 0.14, 0.16), smoothstep(0.35, 0.95, along)) * body * (1.0 - along * 0.75);
        c += vec3(1.0, 0.8, 0.45) * core * 1.3 + vec3(1.0, 0.95, 0.8) * beads * 0.9;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const g = new THREE.Group();
  // Two crossed sheets (flat to the deck, and upright for the camera's lean).
  for (const roll of [0, Math.PI / 2]) {
    const geo = new THREE.PlaneGeometry(r * 3.4, 3.4);
    geo.rotateX(Math.PI / 2); geo.translate(0, 0, 1.7); geo.rotateZ(roll);
    g.add(new THREE.Mesh(geo, plumeMat));
  }
  return g;
}

const WARM = new THREE.Color(0xffb060);

// ------------------------------------------------------------------ the Hearth's fire

/** One band of drawn fire: a flat cut-out with three swaying tongues, reshaped every frame. Flat, so
 *  the ink pass draws one clean line round it and none inside (solid little flames turn to scribble). */
class Flame {
  mesh: THREE.Mesh;
  private pos: THREE.BufferAttribute;
  private static N = 36;
  constructor(public mat: THREE.MeshBasicMaterial, private size: number, z: number) {
    const N = Flame.N, geo = new THREE.BufferGeometry(), ix: number[] = [];
    this.pos = new THREE.BufferAttribute(new Float32Array((N + 1) * 6), 3).setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < N; i++) ix.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    geo.setAttribute("position", this.pos);
    geo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array((N + 1) * 6).map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
    geo.setIndex(ix);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.position.z = z;
    this.mesh.frustumCulled = false;
  }
  /** `w`: half its width (m), `h`: how tall its middle tongue stands (m). */
  shape(w: number, h: number, t: number) {
    const N = Flame.N, k = this.size, n = (i: number, sp: number) => noise1(t * sp + i * 17.3, 5) - 0.5;
    // Side tongues come and go; the middle one only flickers.
    const tongues = [[0, 0.8, 1 + n(0, 5) * 0.35], [-0.5, 0.5, 0.56 + n(1, 4.3) * 0.5], [0.52, 0.48, 0.5 + n(2, 4.9) * 0.5]];
    const sway = n(4, 2.2) * 0.75;
    for (let i = 0; i <= N; i++) {
      const u = (i / N) * 2 - 1;
      let y = 0;
      for (const [c, wide, tall] of tongues) y = Math.max(y, tall * Math.pow(Math.max(0, 1 - Math.abs(u - c) / wide), 0.8));
      y = y * h * k + 0.02;
      // The foot's round; the tips lean and curl.
      const lean = sway * (y / Math.max(0.2, h)) ** 1.5 * w * 1.2 + Math.sin(t * 7 + y * 3) * 0.05 * y, x = u * w * Math.sqrt(k);
      this.pos.setXYZ(i * 2, x, -0.16 * Math.sqrt(1 - u * u), 0);
      this.pos.setXYZ(i * 2 + 1, x * (1 - 0.18 * Math.min(1, y / h)) + lean, y, 0);
    }
    this.pos.needsUpdate = true;
  }
}

/** The ship's fire, standing in an iron bowl of coals. */
export class Hearth {
  root = new THREE.Group();
  private fire = new THREE.Group();
  private bands = [1, 0.66, 0.36].map((k, i) => new Flame(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), k, i * 0.02));
  private coal = new THREE.MeshBasicMaterial({ color: 0xff5a1c });
  private heat = 0.7;
  private gulp = 0;
  private food = new THREE.Color(0xffffff);
  constructor() {
    this.fire.add(...this.bands.map((b) => b.mesh));
    // It leans back toward the camera's line of sight, so it shows its full height from above.
    this.fire.rotation.x = -0.6;
    this.fire.position.set(0, 0.08, 0.16);
    this.root.add(this.fire);
    for (let i = 0; i < 7; i++) {
      // (Coals heaped along the front, at the fire's foot.)
      const a = (i / 6) * Math.PI, lump = mesh(new THREE.DodecahedronGeometry(0.12 + (i % 3) * 0.02), i % 2 ? toon(0x2a2024) : this.coal, Math.cos(a) * 0.36, 0.03, Math.sin(a) * 0.36);
      lump.rotation.set(i, i * 2, 0);
      lump.castShadow = false;
      this.root.add(lump);
    }
  }
  /** How far it leans back (it does on deck, seen from above; seen from the side it stands). */
  set lean(a: number) { this.fire.rotation.x = a; }
  /** Something reached it: it leaps, flushed for a moment with what it ate. */
  eat(k: number, color: number) { this.gulp = Math.min(1.2, Math.max(this.gulp, k * 0.6) + k * 0.4); this.food.setHex(color); }
  /** Returns how strongly it burns (0..1.3), for the light round it. */
  update(heat: number, fed: number, t: number, dt: number) {
    this.heat = damp(this.heat, heat, 2, dt);
    this.gulp = Math.max(0, this.gulp - dt * 1.9);
    const k = this.heat, g = this.gulp;
    // Low and sullen when cold; a tall bright blaze when hot.
    const tall = 0.5 + Math.pow(k, 1.15) * 2.1 + clamp(fed) * 0.25 + g * 0.8, wide = 0.42 + k * 0.4 + g * 0.16, hot = clamp(k * 1.5 + g * 0.4);
    const paint = [[0x6a1c10, 0xff5a1c, 0], [0xa83a18, 0xffa32a, 0.35], [0xd86a28, 0xffe070, 0.75]];
    this.bands.forEach((b, i) => {
      b.shape(wide, tall, t * (0.8 + k * 0.5));
      const [cold, warm, tint] = paint[i];
      b.mat.color.setHex(cold).lerp(TMP.setHex(warm), hot).lerp(this.food, Math.min(0.6, g * tint));
    });
    this.coal.color.setHex(0x8a2410).lerp(TMP.setHex(0xff8a3a), clamp(k + g * 0.5));
    return k + g * 0.4;
  }
}
const TMP = new THREE.Color();

const slideEnd = 2.2;

/** A rectangle frame (px) as a flat ring geometry, w meters wide. */
function frameGeo(x0: number, y0: number, x1: number, y1: number, w: number) {
  const sh = new THREE.Shape();
  const a = [X(x0), -Z(y0)], b = [X(x1), -Z(y1)];
  sh.moveTo(a[0], a[1]); sh.lineTo(b[0], a[1]); sh.lineTo(b[0], b[1]); sh.lineTo(a[0], b[1]); sh.closePath();
  const h = new THREE.Path();
  h.moveTo(a[0] + w, a[1] - w); h.lineTo(a[0] + w, b[1] + w); h.lineTo(b[0] - w, b[1] + w); h.lineTo(b[0] - w, a[1] - w); h.closePath();
  sh.holes.push(h);
  const geo = new THREE.ShapeGeometry(sh);
  geo.rotateX(-Math.PI / 2);
  return geo;
}
