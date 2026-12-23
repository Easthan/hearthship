// The ship: drawn from the run's floor plan (`state.hull`, loaded into sim/grid.ts by useHull) and
// rebuilt whenever `hull.key` changes. CALM ON PURPOSE (Ethan, 22 Dec: "there's just a lot of extra little
// things in the spaceship that make it visually a lot to look at"): one smooth hull with a rounded nose, a
// glass cockpit at the front, one stripe, one pair of wings, engines along the back; and one open floor
// inside it with nothing on it but what the crew put there.
//
// - THE FLOOR says where things go: plain squares, two shades of one quiet colour, a different colour for
//   each room. While someone carries a box, every square (or bit of hull, for guns and hatches) it could
//   go on lights up green.
// - THERE ARE NO INSIDE WALLS, and the hull's rim is only a low lip, so nothing beside it is ever hidden.
// - Each hull STYLE is a shape and a coat of paint: dart (a pointed nose, swept fins), barge (blunt, square
//   stubs), round (a bubble nose, round pods), hauler (a snub nose, side holds), winged (real wings).
//
// While someone carries a room, every place it could bolt on shows as an arrow outside the hull and a ghost
// shows where theirs would go. When one bolts on, it slides in, clamps bite, sparks run along the seam and
// the floor joins up (`boltOn`).
import * as THREE from "three";
import { glow, lit, mesh, onLayer1, PAL, shade, toon, toonGradient } from "../../three/kit";
import {
  CORE_TILE, GRID_H, GRID_W, GRID_X0, GRID_Y0, HELM_SEAT, LINE_TILES, PAD_TILES, TILE, idx, tileCenter, tileKind,
} from "../sim/grid.ts";
import { T } from "../sim/tuning.ts";
import { canPlace, isWallKind } from "../sim/build.ts";
import { running } from "../sim/machines.ts";
import type { AttachPoint, GameState, HullStyle, PowerKind, RoomKind, ShipModule, ThingKind } from "../sim/types.ts";
import { MISC, THING_ICONS } from "../ui/icons.ts";
import { MODULE_WORDS } from "../ui/words.ts";
import { Beckon } from "./beckon";
import { P, POWER_HEX, X, Z, clamp, damp, noise1, picture, smooth, svgTexture } from "./common";
import { wordSprite } from "./fx";

/** The hull shell's top (the plated band round the cabin): guns and hatches sit on it. */
export const WALL_H = 0.36;
/** The lip round the floor: just enough to see where the ship ends (px wide, m tall). */
const LIP_W = 9, LIP_H = 0.44;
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
  hull: number[]; trim: number[]; accent: number[]; belly: number; engineR: number;
  /** The nose: how far it runs out ahead of the cockpit (tiles), and how blunt it is (2 = an ellipse,
   *  less = a point, more = a box). */
  nose: number; blunt: number;
  /** How round the hull's corners are (px). */
  round: number;
}
const STYLES: Record<HullStyle, StyleLook> = {
  dart: { hull: [0xe6e2d8, 0xd6dce6, 0xeee2c8], trim: [0x2c3a5c, 0x3a2c4a], accent: [0xd24b3a, 0x2f6fd0, 0xe9a23a], belly: 0x5a6070, engineR: 0.3, nose: 1.7, blunt: 1.55, round: 40 },
  barge: { hull: [0x8c8c68, 0x7c846c, 0x9a8a62], trim: [0x4a4a3a, 0x3c4236], accent: [0xe9b43a, 0xd8a030], belly: 0x3c3e34, engineR: 0.34, nose: 0.55, blunt: 3.4, round: 26 },
  round: { hull: [0xe2d2b0, 0xa8d2c8, 0xeab8a6], trim: [0x2f8a8a, 0x8a4a6a, 0x3a6aa0], accent: [0xe08a4a, 0x3a9aa0], belly: 0x6a5a58, engineR: 0.3, nose: 0.85, blunt: 2.1, round: 60 },
  hauler: { hull: [0xc8783a, 0xb46448, 0xd09a3a], trim: [0x3a3a40, 0x2c3038], accent: [0xf0e0b8, 0xe9d49a], belly: 0x4a3a30, engineR: 0.32, nose: 0.7, blunt: 2.6, round: 34 },
  winged: { hull: [0x4c5ca4, 0x6a4e9e, 0x3a7a8e], trim: [0xe0b04a, 0xd8c08a], accent: [0xffd27a, 0xf6ecd2], belly: 0x2a2c4a, engineR: 0.34, nose: 1.25, blunt: 1.85, round: 44 },
};

/** Each room's floor: one quiet colour. All about as light as each other, so whatever stands on it is
 *  what you see. */
const FLOORS: Record<RoomKind, number> = {
  base: 0x8d857b, cockpit: 0x6f7b8c, gunBay: 0x94706a, hatchBay: 0x978863, hold: 0x7b8468, lounge: 0x84708e, engine: 0x8f7860, mast: 0x64878a, deck: 0x6d7d98,
};
/** The two shades of a floor's squares. */
const CHECK = 0.93;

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
  const concave = pts.map((_, i) => cross(i) < 0), front = Math.min(...pts.map((p) => p[1])) + TILE * 5.5;
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    if (!concave[i]) { out.push(p); continue; }
    const ia = (i - 1 + n) % n, ib = (i + 1) % n, a = pts[ia], b = pts[ib];
    const la = Math.hypot(p[0] - a[0], p[1] - a[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    // (The shoulders behind the cockpit slope the most: they're what makes it a nose.)
    const most = p[1] < front ? TILE * 2 : TILE;
    const da = Math.min(most, la * (concave[ia] ? 0.5 : 1)), db = Math.min(most, lb * (concave[ib] ? 0.5 : 1));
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

/** The nose: the hull outline's flat front end swapped for a smooth curve running out ahead of it. */
function withNose(pts: [number, number][], ahead: number, blunt: number): [number, number][] {
  const y0 = Math.min(...pts.map((p) => p[1])), i = pts.findIndex((p, k) => p[1] === y0 && pts[(k + 1) % pts.length][1] === y0);
  if (i < 0) return pts;
  const n = pts.length, [ax] = pts[i], [bx] = pts[(i + 1) % n], cx = (ax + bx) / 2, w = (bx - ax) / 2;
  // It runs all the way back to where the shoulders start, so the two meet in one line.
  const foot = Math.min(pts[(i + 2) % n][1], pts[(i - 1 + n) % n][1]), H = foot - y0 + ahead * TILE;
  const curve: [number, number][] = [];
  for (let k = 0; k <= 28; k++) {
    const a = Math.PI * (1 - k / 28), c = Math.cos(a), q = Math.sin(a);
    curve.push([cx + Math.sign(c) * w * Math.abs(c) ** (2 / blunt), foot - H * q ** (2 / blunt)]);
  }
  const rest = Array.from({ length: n - 2 }, (_, k) => pts[(i + 2 + k) % n]);
  return [...curve, ...rest.filter((p) => Math.abs(p[1] - foot) > 1 || (Math.abs(p[0] - ax) > 1 && Math.abs(p[0] - bx) > 1))];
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
  /** The rooms' names, painted on the floor: shown in breaks, gone in flight. */
  private signs: THREE.MeshBasicMaterial[] = [];
  /** The squares a carried box could go on (green). */
  private canGo = new THREE.Group();
  private canGoKey = "";
  private canGoMat = new THREE.MeshBasicMaterial({ color: 0x4fe07c, transparent: true, opacity: 0, depthWrite: false });
  private lineGlow = new THREE.MeshBasicMaterial({ color: 0x5fd8e8, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  private padRing = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.35, depthWrite: false });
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
  private look: { hull: number; trim: number; accent: number; belly: number } = { hull: PAL.hull, trim: PAL.trim, accent: PAL.hazard, belly: PAL.hullDark };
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
  /** The fuel gauge on the helm console: its fill (scaled 0..1 along x). */
  private fuelFill: THREE.Mesh | null = null;
  private fuelMat = new THREE.MeshBasicMaterial({ color: 0xffb04a });
  private fuelK = 0.4;
  /** 0..1 a flash on the fuel gauge (cargo fed in), and the ion storm's crackle on the hull. */
  fuelFlash = 0;
  zap = 0;
  private zapMat = new THREE.MeshBasicMaterial({ color: 0x9ad8ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });

  constructor() {
    this.root.position.copy(P(880, 540));
    this.inner.position.copy(P(880, 540)).negate();
    this.root.add(this.inner);
    this.inner.add(this.built, this.canGo, this.attach, this.ghosts, this.cabin, this.hold, this.coreLight, ...this.exLights);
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
   *  sliding in). */
  private rebuild(s: GameState | null, hide: ShipModule[] = []) {
    disposeTree(this.built);
    this.built.clear();
    this.signs = [];
    this.engines = [];
    this.screens = [];
    const g = this.built;
    // (A room still sliding in: its own tiles are left out, and what it opened up is still hull.)
    const hidden = new Set<number>(), shut = new Set<number>();
    if (s) for (const hm of hide) {
      const others = [...s.hull.rooms.filter((r) => !hide.some((h) => h.id === r.module)).flatMap((r) => r.tiles)];
      for (let ty = hm.ty; ty < hm.ty + hm.h; ty++) for (let tx = hm.tx; tx < hm.tx + hm.w; tx++)
        (others.some((q) => Math.abs(q.tx - tx) <= 1 && Math.abs(q.ty - ty) <= 1) ? shut : hidden).add(idx(tx, ty));
    }
    const kindAt = (tx: number, ty: number) => (hidden.has(idx(tx, ty)) ? "space" : shut.has(idx(tx, ty)) ? "wall" : tileKind(tx, ty));
    const solid: Pred = (tx, ty) => kindAt(tx, ty) !== "space";
    const floorish: Pred = (tx, ty) => { const k = kindAt(tx, ty); return k === "floor" || k === "pad" || k === "line"; };

    // ---- the run's look
    const seed = s?.hull.seed ?? 1;
    const style: HullStyle = s?.hull.style ?? "barge";
    const st = STYLES[style];
    const r = rng(seed ^ 0x51ed);
    const any = <V>(a: V[]) => a[Math.floor(r() * a.length)];
    // (A little faded: she was left lying about for years.)
    // (The barge is painted however she was found; the ones they pick look like their pictures.)
    const own = !!s?.opts.ship && s.opts.ship !== "barge", pick = <V>(a: V[]) => { const v = any(a); return own ? a[0] : v; };
    const hullC = mix(mix(pick(st.hull), 0xffffff, (r() - 0.5) * 0.12), 0x86796a, 0.2), trimC = pick(st.trim), accC = pick(st.accent);
    this.look = { hull: hullC, trim: trimC, accent: accC, belly: st.belly };
    const hullMat = toon(hullC), trimMat = toon(trimC), accMat = toon(accC);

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

    // ---- the hull: one smooth skin with a fat bevel, a keel tucked under it, a stripe along it
    const hullPts = withNose(silhouette(outline(solid)), st.nose, st.blunt), floorPts = outline(floorish);
    this.silhouette = hullPts;
    if (hullPts.length < 3 || floorPts.length < 3) return;
    const noseY = Math.min(...hullPts.map((p) => p[1]));
    SHIP_BOX.nose.y = noseY;
    const R = st.round;
    g.add(slab(roundShape(grow(hullPts, 2), R), 0.42, toon(shade(hullC, 0.66)), -0.62, 0.05));
    g.add(slab(roundShape(grow(hullPts, -14), R), 0.55, toon(shade(st.belly, 0.8)), -1.15, 0.05));
    const BEV = 0.2, bevPx = BEV * 50;
    const shell = roundShape(grow(hullPts, 6 - bevPx), Math.max(8, R - bevPx));
    shell.holes.push(roundShape(grow(floorPts, bevPx), 8 + bevPx, new THREE.Path()));
    g.add(slab(shell, WALL_H - BEV * 2, hullMat, BEV, BEV));
    const band = (out: number, inn: number, y: number, mat: THREE.Material, from: [number, number][], r0: number) => {
      const b = roundShape(grow(from, out), Math.max(6, r0 + out));
      b.holes.push(roundShape(grow(from, inn), Math.max(4, r0 + inn), new THREE.Path()));
      const m = mesh(new THREE.ShapeGeometry(b, 8), mat);
      m.rotation.x = -Math.PI / 2; m.position.y = y; m.castShadow = false;
      return m;
    };
    g.add(band(-11, -18, WALL_H + 0.004, accMat, hullPts, R));
    // The lip round the floor.
    const lip = roundShape(grow(floorPts, LIP_W), 8 + LIP_W);
    lip.holes.push(roundShape(floorPts, 8, new THREE.Path()));
    g.add(slab(lip, LIP_H, trimMat, 0, 0.01));
    const foot = onLayer1(band(0, -9, FLOOR_Y + 0.008, new THREE.MeshBasicMaterial({ color: 0x0c0a12, transparent: true, opacity: 0.2, depthWrite: false }), floorPts, 8));
    foot.renderOrder = 1;
    g.add(foot);
    this.canopy(g, trimMat, st.nose > 1 ? accMat : null, noseY);

    // ---- the floor: plain squares in two shades of each room's colour, no gaps and no lines
    const roomOf = new Map<number, RoomKind>();
    for (const rm of s?.hull.rooms ?? []) for (const q of rm.tiles) roomOf.set(idx(q.tx, q.ty), rm.kind);
    const px = (t: number) => GRID_X0 + t * TILE, py = (t: number) => GRID_Y0 + t * TILE;
    for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++) {
      if (!floorish(tx, ty)) continue;
      const c = mix(FLOORS[roomOf.get(idx(tx, ty)) ?? "base"], FLOORS.base, 0.3);
      const m = plate(px(tx), py(ty), px(tx + 1), py(ty + 1), FLOOR_Y, toon(shade(c, (tx + ty) % 2 ? CHECK : 1)));
      m.castShadow = false;
      g.add(m);
    }
    // The pad: where boxes land (nothing can be built on it).
    if (PAD_TILES.length) {
      const px0 = px(Math.min(...PAD_TILES.map((p) => p.tx))), px1 = px(Math.max(...PAD_TILES.map((p) => p.tx)) + 1), py0 = py(PAD_TILES[0].ty);
      const dark = onLayer1(new THREE.Mesh(new THREE.PlaneGeometry((px1 - px0 - 6) / 50, (TILE - 6) / 50), new THREE.MeshBasicMaterial({ color: 0x1a1722, transparent: true, opacity: 0.3, depthWrite: false })));
      dark.rotation.x = -Math.PI / 2;
      dark.position.copy(P((px0 + px1) / 2, py0 + TILE / 2, FLOOR_Y + 0.006));
      const edge = onLayer1(new THREE.Mesh(frameGeo(px0 + 3, py0 + 3, px1 - 3, py0 + TILE - 3, 0.05), this.padRing));
      edge.position.y = FLOOR_Y + 0.01;
      g.add(dark, edge);
    }
    // The power line: a lit groove in the floor from the Hearth to the helm, and a dark round plate
    // everywhere a part can sit (in breaks: in flight there's nothing to do there).
    const plateMat = new THREE.MeshBasicMaterial({ color: 0x1a1722, transparent: true, opacity: 0, depthWrite: false }), rimMat = new THREE.MeshBasicMaterial({ color: 0x7fd4ff, transparent: true, opacity: 0, depthWrite: false });
    this.signs.push(plateMat, rimMat);
    for (const t of LINE_TILES) {
      if (hidden.has(idx(t.tx, t.ty)) || shut.has(idx(t.tx, t.ty))) continue;
      const c = tileCenter(t.tx, t.ty), d = onLayer1(new THREE.Mesh(new THREE.CircleGeometry(0.4, 32), plateMat)), e = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.4, 0.44, 32), rimMat));
      for (const o of [d, e]) { o.rotation.x = -Math.PI / 2; o.position.copy(P(c.x, c.y, FLOOR_Y + (o === d ? 0.007 : 0.01))); g.add(o); }
    }
    const lineTop = SPOTS.drive.y + 8, lineBot = SPOTS.core.y - 20, len = Math.max(0.1, (lineBot - lineTop) / 50);
    const groove = onLayer1(new THREE.Mesh(new THREE.PlaneGeometry(0.07, len), this.lineGlow));
    groove.rotation.x = -Math.PI / 2;
    groove.position.copy(P(SPOTS.core.x, (lineTop + lineBot) / 2, FLOOR_Y + 0.009));
    g.add(groove);
    // The rooms' names, painted on their floors (in breaks).
    for (const m of s?.hull.modules ?? []) if (!hide.some((h) => h.id === m.id)) this.sign(g, MODULE_WORDS[m.kind].name, px(m.tx + 2.5), py(m.ty + 4) - 30);

    this.fins(g, style, solid, hullMat, trimMat, accMat);
    this.buildFixed(g);
    this.buildEngines(g, solid, st, (s?.hull.modules ?? []).filter((m) => m.kind === "engine" && !hide.some((h) => h.id === m.id)).length);

    // ---- cabin lights
    this.cabin.position.copy(P(SPOTS.drive.x, SPOTS.drive.y + 80, 3.6));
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
      nose: { x: SHIP_BOX.nose.x, y: noseY + 10 },
      left: { x: GRID_X0 + lx * TILE + 4, y: SHIP_BOX.cy },
      right: { x: GRID_X0 + (rx + 1) * TILE - 4, y: SHIP_BOX.cy },
    };
  }

  /** The cockpit's glass: a windscreen round the front of the helm, on a painted nose. */
  private canopy(g: THREE.Group, trim: THREE.Material, acc: THREE.Material | null, noseY: number) {
    const cx = SPOTS.drive.x, back = SPOTS.seat.y + TILE * 0.1, w = TILE * 1.5 + 15, H = back - (SPOTS.drive.y - TILE * 0.5) + 24;
    const arc = (k: number, inset: number) => {
      const a = Math.PI * (1 - k), c = Math.cos(a), q = Math.sin(a), e = 2 / 3;
      return [cx + Math.sign(c) * (w - inset) * Math.abs(c) ** e, back - (H - inset) * q ** e] as const;
    };
    const N = 40, top = WALL_H + 0.62, pos: number[] = [], ix: number[] = [], rail: THREE.Vector3[] = [];
    for (let i = 0; i <= N; i++) {
      const [x0, y0] = arc(i / N, 0), [x1, y1] = arc(i / N, 13), low = Math.min(1, Math.min(i, N - i) / 5), t = WALL_H + (top - WALL_H) * low;
      pos.push(X(x0), WALL_H, Z(y0), X(x1), t, Z(y1));
      rail.push(new THREE.Vector3(X(x1), t, Z(y1)));
      if (i < N) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(ix); geo.computeVertexNormals();
    const glass = onLayer1(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x9fe4f2, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide })));
    glass.renderOrder = 4;
    g.add(glass, mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rail), 60, 0.045, 8), trim));
    // The tip of a long nose, in the stripe's colour.
    const tip = SPOTS.drive.y - TILE * 0.5 - 34 - noseY;
    if (acc) {
      const pts = this.silhouette.filter((p) => p[1] < noseY + tip * 0.62);
      if (pts.length > 2) { const m = flat(grow(pts, -16), 0.03, acc, WALL_H - 0.005); m.castShadow = false; g.add(m); }
    }
  }

  /** One pair of wings, low on the hull at the back: the style's own shape. */
  private fins(g: THREE.Group, style: HullStyle, solid: Pred, hull: THREE.Material, trim: THREE.Material, acc: THREE.Material) {
    for (const sd of [-1, 1] as const) {
      // The outermost run of hull on this side, and its back end.
      let far = sd < 0 ? 99 : -1, a = 0, b = 0;
      for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++) {
        if (!solid(tx, ty)) continue;
        if (sd < 0 ? tx < far : tx > far) { far = tx; a = b = ty; } else if (tx === far) b = ty;
      }
      const x = GRID_X0 + (sd < 0 ? far : far + 1) * TILE - sd * 14, y1 = GRID_Y0 + (b + 1) * TILE, y0 = Math.max(GRID_Y0 + a * TILE, y1 - TILE * 3.6), h = y1 - y0;
      const at = (pts: [number, number][]) => pts.map(([dx, k]) => [x + sd * dx, y0 + k * h] as [number, number]);
      const wing = (pts: [number, number][], m: THREE.Material, th = 0.16, y = 0.02) => g.add(flat(at(pts), th, m, y));
      switch (style) {
        case "dart": wing([[0, 0.35], [78, 0.95], [78, 1.18], [0, 0.92]], hull); wing([[60, 0.82], [78, 0.95], [78, 1.18], [60, 1.12]], acc, 0.17); break;
        case "barge": wing([[0, 0.3], [40, 0.36], [40, 0.9], [0, 0.96]], trim, 0.26, -0.06); break;
        case "round": {
          const pod = mesh(new THREE.CapsuleGeometry(0.42, h / 50 * 0.42, 8, 20), hull, X(x + sd * 30), 0.06, Z(y0 + h * 0.6));
          pod.rotation.x = Math.PI / 2;
          g.add(pod);
          break;
        }
        case "hauler": wing([[0, 0.14], [46, 0.2], [46, 0.92], [0, 0.98]], hull, 0.3, -0.06); break;
        case "winged": wing([[0, 0.05], [128, 0.72], [136, 1.02], [0, 0.88]], hull); wing([[108, 0.615], [128, 0.72], [136, 1.02], [116, 1.0]], trim, 0.17); break;
      }
    }
  }

  /** The wreck's engines are out. */
  cutEngines(off: boolean) { for (const e of this.engines) e.flame.visible = !off; }

  /** A room's name, painted flat on its floor. */
  private sign(g: THREE.Group, name: string, x: number, y: number) {
    const cv = document.createElement("canvas"), k = cv.getContext("2d")!;
    const font = "600 84px Fredoka, sans-serif";
    k.font = font;
    cv.width = Math.ceil(k.measureText(name).width) + 20; cv.height = 108;
    k.font = font; k.textAlign = "center"; k.textBaseline = "middle"; k.fillStyle = "#fff6e0"; k.fillText(name, cv.width / 2, 58);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const w = Math.min(3, 0.5 * cv.width / cv.height), m = onLayer1(new THREE.Mesh(new THREE.PlaneGeometry(w, w * cv.height / cv.width), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })));
    m.rotation.x = -Math.PI / 2;
    m.position.copy(P(x, y, FLOOR_Y + 0.02));
    this.signs.push(m.material as THREE.MeshBasicMaterial);
    g.add(m);
  }

  /** The fixed things: the helm console with its screens, yoke and jump drive; the Core; the lever. */
  private buildFixed(g: THREE.Group) {
    const hx = SPOTS.drive.x, hy = SPOTS.drive.y;
    g.add(plate(hx - 28, hy - 22, hx + 28, hy + 8, 0.62, toon(PAL.metalDark)));
    g.add(plate(hx - 30, hy - 24, hx + 30, hy - 14, 0.1, toon(PAL.metal), 0.62));
    for (const dx of [-17, 17]) {
      const m = new THREE.MeshBasicMaterial({ color: PAL.screen });
      this.screens.push(m);
      const sc = mesh(new THREE.BoxGeometry(0.26, 0.02, 0.2), m, X(hx + dx), 0.64, Z(hy - 2));
      sc.rotation.x = -0.35;
      sc.castShadow = false;
      g.add(sc);
    }
    // The fuel gauge, along the console's front edge.
    const fill = onLayer1(new THREE.Mesh(new THREE.BoxGeometry(1, 0.03, 0.09).translate(0.5, 0, 0), this.fuelMat));
    fill.position.copy(P(hx - 25, hy + 9, 0.5));
    this.fuelFill = fill;
    g.add(fill);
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

  /** Engines all along whatever is the back of the ship, two to start with and one more for every engine
   *  room aboard: the widest stretch gets the most. */
  private buildEngines(g: THREE.Group, solid: Pred, st: StyleLook, rooms: number) {
    const mount = toon(shade(this.look.trim, 1.1)), noz = toon(shade(PAL.metalDark, 0.8));
    // Every stretch of hull edge with nothing behind it.
    const runs: { a: number; b: number; ty: number; n: number }[] = [];
    for (let tx = 0; tx < GRID_W; tx++) {
      let ty = GRID_H - 1;
      while (ty >= 0 && !solid(tx, ty)) ty--;
      const last = runs[runs.length - 1];
      if (ty >= 0) { if (last && last.b === tx - 1 && last.ty === ty) last.b = tx; else runs.push({ a: tx, b: tx, ty, n: 0 }); }
    }
    const wide = runs.filter((q) => q.b - q.a >= 3), len = (q: { a: number; b: number }) => q.b - q.a + 1;
    if (!wide.length) return;
    for (let k = 0; k < 2 + rooms; k++) wide.reduce((p, q) => (len(q) / (q.n + 1) > len(p) / (p.n + 1) + 0.01 ? q : p)).n++;
    // (The same on both sides of the ship: a lone engine sits in the middle of its stretch.)
    for (const q of wide) for (let i = 0; i < q.n; i++)
      this.addEngine(g, GRID_X0 + (q.a + (len(q) * (i + 0.5)) / q.n) * TILE, GRID_Y0 + (q.ty + 1) * TILE - 6, st.engineR * (rooms ? 1.12 : 1), mount, noz, false);
    const l = this.engines[0], rr = this.engines[this.engines.length - 1];
    if (l) this.exLights[0].position.set(X(l.x), 0.4, Z(l.y) + 1.2);
    if (rr) this.exLights[1].position.set(X(rr.x), 0.4, Z(rr.y) + 1.2);
  }

  private addEngine(g: THREE.Group, x: number, y: number, r: number, mount: THREE.Material, noz: THREE.Material, side: boolean) {
    // A nacelle: a fat round housing half under the stern, a ring band, a flared nozzle.
    const R = r * 1.35;
    const body = mesh(new THREE.CylinderGeometry(R, R * 1.05, 0.8, 18), mount, X(x), 0.18, Z(y) + 0.15);
    body.rotation.x = Math.PI / 2;
    g.add(body);
    const cap = mesh(new THREE.SphereGeometry(R, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mount, X(x), 0.18, Z(y) - 0.25);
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

  // ------------------------------------------------------------------ attach points and ghosts

  private drawAttach(s: GameState, t: number, dt: number) {
    const carrying = s.crew.filter((c) => {
      if (c.carryBox === null) return false;
      return s.boxes.find((b) => b.id === c.carryBox)?.item === "module";
    });
    const on = carrying.length > 0 && s.phase === "build";
    const key = on ? `${s.hull.key}|${s.hull.attach.map((a) => `${a.ok}${a.why}`).join(",")}` : "";
    if (key !== this.attachKey) {
      this.attachKey = key;
      disposeTree(this.attach);
      this.attach.clear();
      if (on) for (const a of s.hull.attach) {
        const ox = Math.cos(a.rot), oy = Math.sin(a.rot);
        const far = 2.2;
        const out = { x: a.x + ox * TILE * far, y: a.y + oy * TILE * far };
        const grp = new THREE.Group();
        grp.position.copy(P(out.x, out.y, 0.9)); // over the wings and engines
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
          // Why not, as a small icon: a gun or hatch with nowhere to move to, or a thing in the way in.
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
    // Ghosts: the room where it would bolt on. Red where it can't go (`placeTile.ok`: something is in the way).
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

  /** While somebody carries a box, every place it could go lights up green (the squares people happen to
   *  be standing on too: they'll move). Worked out again only when the ship or what's carried changes. */
  private drawCanGo(s: GameState, t: number, dt: number) {
    const kinds = new Set<ThingKind>();
    if (s.phase === "build") for (const c of s.crew) {
      const b = c.carryBox === null ? undefined : s.boxes.find((x) => x.id === c.carryBox);
      if (b && b.item !== "repair" && b.item !== "module") kinds.add(b.item as ThingKind);
    }
    if (kinds.size) {
      const key = `${s.hull.key}|${[...kinds].join()}|${s.things.map((x) => `${x.tx},${x.ty}`).join(" ")}`;
      if (key !== this.canGoKey) {
        this.canGoKey = key;
        disposeTree(this.canGo);
        this.canGo.clear();
        const on = (tx: number, ty: number, wall: boolean) => {
          const sh = new THREE.Shape(), a = 0.44, r = 0.12;
          sh.moveTo(-a + r, -a); sh.lineTo(a - r, -a); sh.quadraticCurveTo(a, -a, a, -a + r); sh.lineTo(a, a - r); sh.quadraticCurveTo(a, a, a - r, a); sh.lineTo(-a + r, a); sh.quadraticCurveTo(-a, a, -a, a - r); sh.lineTo(-a, -a + r); sh.quadraticCurveTo(-a, -a, -a + r, -a);
          const m = onLayer1(new THREE.Mesh(new THREE.ShapeGeometry(sh, 4), this.canGoMat)), c = tileCenter(tx, ty);
          m.rotation.x = -Math.PI / 2;
          m.position.copy(P(c.x, c.y, wall ? WALL_H + 0.05 : FLOOR_Y + 0.014));
          m.renderOrder = 2;
          this.canGo.add(m);
        };
        for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++)
          for (const k of kinds) if (tileKind(tx, ty) !== "space" && canPlace(s, k, tx, ty, null, true)) { on(tx, ty, isWallKind(k)); break; }
      }
    }
    this.canGoMat.opacity = damp(this.canGoMat.opacity, kinds.size ? 0.56 + Math.sin(t * 4) * 0.07 : 0, 7, dt);
    this.canGo.visible = this.canGoMat.opacity > 0.01;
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
    grp.add(slab(roundShape(inner, 8), FLOOR_Y, toon(FLOORS[mod.kind]), 0));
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

  update(s: GameState, t: number, dt: number) {
    // Rebuild when the plan changed (a module bolted on, a new run); a room still sliding in is left out.
    this.updateBolts(s, dt);
    const sliding = this.bolts.filter((b) => b.t <= slideEnd && !(b.landed && b.t > 0.62)).map((b) => b.mod);
    const want = `${s.hull.key}|${s.hull.style}|${s.hull.seed}|${sliding.map((m) => m.id).join(",")}`;
    if (want !== this.key) { this.key = want; this.rebuild(s, sliding); }
    this.drawAttach(s, t, dt);
    this.drawCanGo(s, t, dt);

    const ship = s.ship;
    const inSystem = s.phase === "system";
    for (const m of this.signs) m.opacity = damp(m.opacity, s.phase === "build" ? 0.55 : 0, 3, dt);
    const onPad = s.boxes.some((b) => b.state === "offered" && b.carriedBy === null);
    this.padRing.opacity = damp(this.padRing.opacity, onPad ? 0.8 + Math.sin(t * 3) * 0.15 : 0.22, 4, dt);
    const fill = clamp(s.core.bank.length / 12);
    this.lineGlow.opacity = 0.3 + fill * 0.35 + (s.surge ? 0.3 : 0) + Math.sin(t * 4) * 0.05;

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
    this.screens.forEach((m, i) => m.color.setHex(Math.sin(t * 2 + i * 2) > 0.92 ? 0xffffff : PAL.screen));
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
    const flame = (base + up * 0.9) * (ship.burning ? (dry ? 1.12 : 1.7) : 1) + this.boost * 1.6 + (flying ? 0.25 : 0) + (inSystem ? Math.min(2, running(s, "engine")) * 0.4 : 0); // (a big engine going: longer)
    PLUME_TIME.value = t;
    this.engines.forEach((e, i) => {
      const cough = dry && ship.burning && flying ? 0.55 + (noise1(t * 22 + i * 5, 7) > 0.55 ? 0 : 0.45) : 1;
      const k = flame * cough * (0.85 + noise1(t * 14 + i * 9, 3) * 0.3) * (e.side ? 1.15 : 1);
      e.flame.scale.set(1 + this.boost * 0.4, 1 + this.boost * 0.4, Math.max(0.05, k));
    });
    this.exLights.forEach((l, i) => { l.intensity = (1.5 + noise1(t * 12, i + 1) * 1.5) * (0.4 + flame); });
    this.puff = { x: inSystem && ship.thrust > 0 ? clamp(ax / 260, -1, 1) : 0, y: inSystem && ship.thrust > 0 ? clamp(ay / 260, -1, 1) : 0 };
    // The fuel gauge: amber while there's fuel, red once it runs low; a flash when fed.
    const fuelF = clamp(ship.fuel / T.fuelMax);
    this.fuelK = damp(this.fuelK, fuelF, 3, dt);
    this.fuelFlash = Math.max(0, this.fuelFlash - dt * 1.5);
    if (this.fuelFill) { this.fuelFill.scale.x = Math.max(0.02, this.fuelK); this.fuelFill.visible = this.fuelK > 0.01 && s.phase !== "lost"; }
    const low = fuelF < 0.2;
    this.fuelMat.color.setHex(this.fuelFlash > 0.05 ? 0xfff2c0 : low ? 0xff5a3a : 0xffb04a);
    // The ion storm's crackle.
    this.zap = damp(this.zap, ship.inStorm && inSystem ? 1 : 0, 3, dt);
    this.zapMat.opacity = this.zap * (0.05 + Math.max(0, noise1(t * 18, 11) - 0.45) * 0.5);

    const dust = (s.moth?.dust ?? 0) > 0;
    this.dimK = damp(this.dimK, dust ? 0.85 : ship.inNebula ? 0.7 : 0, 2, dt);
    (this.dim.material as THREE.MeshBasicMaterial).opacity = this.dimK * 0.22;
    this.cabin.intensity = (3.2 + noise1(t * 2, 4) * 0.3 + this.flare * 2) * (1 - this.dimK * 0.85);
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
