// The bare ship (rules v2), drawn from the floor grid (sim/grid.ts): a rounded hull with one-tile
// walls, a calm tiled floor, the delivery pad at the stern, the power line running from the Core up
// to the helm, the helm console (with the jump drive on it), the Core and its jump lever, and the
// engines. Nothing else: everything the crew place is drawn by things.ts.
import * as THREE from "three";
import { glow, lit, mesh, onLayer1, PAL, shade, toon, toonGradient } from "../../three/kit";
import {
  CORE_TILE, GRID_H, GRID_W, GRID_X0, GRID_Y0, HELM_SEAT, LINE_TILES, PAD_TILES, SHIP_CENTER, TILE, WALL_SPOTS, tileCenter, tileKind,
} from "../sim/grid.ts";
import { T } from "../sim/tuning.ts";
import type { GameState } from "../sim/types.ts";
import { P, X, Z, additive, clamp, damp, noise1 } from "./common";

export const WALL_H = 0.8;
/** Where things sit on the floor (the plates' top). */
export const FLOOR_Y = 0.06;

const CORE_C = tileCenter(CORE_TILE.tx, CORE_TILE.ty);
const HELM_C = tileCenter(HELM_SEAT.tx, HELM_SEAT.ty - 1);
const SEAT_C = tileCenter(HELM_SEAT.tx, HELM_SEAT.ty);
const LEVER_C = tileCenter(CORE_TILE.tx - 1, CORE_TILE.ty);
/** The Core, the jump drive (on the helm console) and the lever, for the other views. */
export const SPOTS = { core: CORE_C, drive: HELM_C, seat: SEAT_C, lever: LEVER_C };
/** The stern's bottom edge and the engines (layout px). */
const STERN_Y = GRID_Y0 + GRID_H * TILE;
const NOZZLES = [{ x: SHIP_CENTER.x - 84, r: 0.34 }, { x: SHIP_CENTER.x + 84, r: 0.34 }];

const solid = (tx: number, ty: number) => tileKind(tx, ty) !== "space";
const floorish = (tx: number, ty: number) => { const k = tileKind(tx, ty); return k === "floor" || k === "pad" || k === "line"; };

/** Trace the outline of the tiles where `inside` is true (one region), as corner points (px), clockwise. */
function outline(inside: (tx: number, ty: number) => boolean): [number, number][] {
  const key = (x: number, y: number) => `${x},${y}`;
  const next = new Map<string, [number, number]>();
  for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++) {
    if (!inside(tx, ty)) continue;
    if (!inside(tx, ty - 1)) next.set(key(tx, ty), [tx + 1, ty]);
    if (!inside(tx + 1, ty)) next.set(key(tx + 1, ty), [tx + 1, ty + 1]);
    if (!inside(tx, ty + 1)) next.set(key(tx + 1, ty + 1), [tx, ty + 1]);
    if (!inside(tx - 1, ty)) next.set(key(tx, ty + 1), [tx, ty]);
  }
  const start = [...next.keys()][0];
  const pts: [number, number][] = [];
  let cur = start, prevDir = "", guard = 0;
  do {
    const [nx, ny] = next.get(cur)!;
    const [cx, cy] = cur.split(",").map(Number);
    const dir = `${Math.sign(nx - cx)},${Math.sign(ny - cy)}`;
    if (dir !== prevDir) pts.push([GRID_X0 + cx * TILE, GRID_Y0 + cy * TILE]);
    prevDir = dir;
    cur = key(nx, ny);
  } while (cur !== start && ++guard < 2000);
  return pts;
}

/** Grow/shrink a corner list (px) by d along its edge normals (clockwise on screen: d > 0 grows). */
function grow(pts: [number, number][], d: number): [number, number][] {
  const n = pts.length;
  return pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const e1 = [p[0] - a[0], p[1] - a[1]], e2 = [b[0] - p[0], b[1] - p[1]];
    const l1 = Math.hypot(e1[0], e1[1]), l2 = Math.hypot(e2[0], e2[1]);
    // Traced with the inside on the right going clockwise on screen (y down): the outward normal
    // of an edge (dx, dy) is (dy, -dx).
    const n1 = [e1[1] / l1, -e1[0] / l1], n2 = [e2[1] / l2, -e2[0] / l2];
    let bx = n1[0] + n2[0], by = n1[1] + n2[1];
    const bl = Math.hypot(bx, by) || 1; bx /= bl; by /= bl;
    const k = 1 / Math.max(0.3, bx * n1[0] + by * n1[1]);
    return [p[0] + bx * d * k, p[1] + by * d * k];
  });
}

/** A Three.js shape (in the XY plane, y = -Z) through the corners with rounded corners of radius r px. */
function roundShape<P extends THREE.Path = THREE.Shape>(pts: [number, number][], r: number, path: P = new THREE.Shape() as unknown as P): P {
  const n = pts.length;
  pts.forEach((p, i) => {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const ra = Math.min(r, la / 2.05), rb = Math.min(r, lb / 2.05);
    const p0 = [p[0] + ((a[0] - p[0]) / la) * ra, p[1] + ((a[1] - p[1]) / la) * ra];
    const p1 = [p[0] + ((b[0] - p[0]) / lb) * rb, p[1] + ((b[1] - p[1]) / lb) * rb];
    if (i === 0) path.moveTo(X(p0[0]), -Z(p0[1])); else path.lineTo(X(p0[0]), -Z(p0[1]));
    path.quadraticCurveTo(X(p[0]), -Z(p[1]), X(p1[0]), -Z(p1[1]));
  });
  path.closePath();
  return path;
}

function slab(shape: THREE.Shape, depth: number, mat: THREE.Material, yBase: number, bevel = 0) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 8 });
  const m = mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = yBase;
  return m;
}

/** A tile-sized plate (px rect), h meters tall, standing on yBase. */
function plate(x0: number, y0: number, x1: number, y1: number, h: number, mat: THREE.Material, yBase = 0) {
  return mesh(new THREE.BoxGeometry((x1 - x0) / 50, h, (y1 - y0) / 50), mat, X((x0 + x1) / 2), yBase + h / 2, Z((y0 + y1) / 2));
}

export class ShipView {
  /** Pivot at the ship's center (a gentle bank as it slides). */
  root = new THREE.Group();
  /** Children use layout coordinates (X(px), Z(py)). */
  inner = new THREE.Group();
  /** Wall spots that can take a gun or a hatch (lit while someone carries one). */
  private spots: { m: THREE.Mesh; tx: number; ty: number }[] = [];
  private spotMat = new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  private lineGlow: THREE.MeshBasicMaterial;
  private padRing: THREE.MeshBasicMaterial;
  private padGlow: THREE.Sprite;
  private coreOrb: THREE.Mesh;
  private coreGlow: THREE.Sprite;
  private coreLight: THREE.PointLight;
  private needle = new THREE.Group();
  private needleK = 0.1;
  private lever = new THREE.Group();
  private knobMat: THREE.MeshToonMaterial;
  private knobGlow: THREE.Sprite;
  private drive: THREE.Mesh;
  private driveGlow: THREE.Sprite;
  private driveMat: THREE.MeshBasicMaterial;
  private screens: THREE.MeshBasicMaterial[] = [];
  private yoke = new THREE.Group();
  private flames: THREE.Group[] = [];
  private exLights: THREE.PointLight[] = [];
  private cabin: THREE.PointLight;
  private hold: THREE.PointLight;
  private dim: THREE.Mesh;
  /** 0..1 how dim the cabin is (a nebula, the Moth's dust): the main view dims the sky light too. */
  dimK = 0;
  /** 0..1 flare on the jump drive when a surge lands. */
  flare = 0;
  /** Extra engine flame (launch catch, jump). */
  boost = 0;
  /** Steering puffs this frame: which side is puffing (for the fx), set by update. */
  puff = { x: 0, y: 0 };
  private lastVel = { x: 0, y: 0 };

  constructor() {
    this.root.position.copy(P(SHIP_CENTER.x, SHIP_CENTER.y));
    this.inner.position.copy(P(SHIP_CENTER.x, SHIP_CENTER.y)).negate();
    this.root.add(this.inner);
    const g = this.inner;

    // ---- hull: a dark belly rim, the walls (one tile thick), the floor
    const hull = outline(solid), floor = outline(floorish);
    g.add(slab(roundShape(grow(hull, 16), 34), 0.36, toon(PAL.hullDark), -0.46, 0.05));
    const wallShape = roundShape(hull, 30);
    wallShape.holes.push(roundShape(floor, 10, new THREE.Path()));
    g.add(slab(wallShape, WALL_H, toon(PAL.hull), 0, 0.03));
    // A trim band round the top of the wall (the hull's lip), a little lighter.
    const lip = roundShape(grow(hull, -6), 26);
    lip.holes.push(roundShape(grow(floor, 6), 12, new THREE.Path()));
    g.add(slab(lip, 0.035, toon(shade(PAL.hull, 1.12)), WALL_H + 0.03));
    g.add(slab(roundShape(floor, 10), 0.02, toon(PAL.floorGap), -0.02));

    // ---- the tiles: a calm two-tone checker, the pad, the power line
    const floorA = toon(PAL.floor), floorB = toon(shade(PAL.floor, 0.9));
    for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++) {
      const k = tileKind(tx, ty);
      if (k !== "floor") continue;
      const x0 = GRID_X0 + tx * TILE, y0 = GRID_Y0 + ty * TILE;
      g.add(plate(x0 + 2, y0 + 2, x0 + TILE - 2, y0 + TILE - 2, FLOOR_Y, (tx + ty) % 2 ? floorB : floorA));
    }
    // The delivery pad: a hazard-striped landing square with a soft light, one plate per tile.
    const padMat = toon(0x4a4652);
    for (const p of PAD_TILES) {
      const x0 = GRID_X0 + p.tx * TILE, y0 = GRID_Y0 + p.ty * TILE;
      g.add(plate(x0 + 2, y0 + 2, x0 + TILE - 2, y0 + TILE - 2, FLOOR_Y, padMat));
    }
    const px0 = GRID_X0 + PAD_TILES[0].tx * TILE, px1 = GRID_X0 + (PAD_TILES[PAD_TILES.length - 1].tx + 1) * TILE, py0 = GRID_Y0 + PAD_TILES[0].ty * TILE;
    for (let i = 0; i < 12; i++) {
      // Hazard stripes along the pad's rim.
      const along = (i % 6) / 6, top = i < 6;
      const x = px0 + 8 + along * (px1 - px0 - 16);
      const s = plate(x, top ? py0 + 3 : py0 + TILE - 9, x + 14, top ? py0 + 9 : py0 + TILE - 3, 0.012, toon(PAL.hazard), FLOOR_Y);
      s.receiveShadow = true;
      g.add(s);
    }
    this.padRing = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending });
    const padFrame = onLayer1(new THREE.Mesh(this.frameGeo(px0 + 6, py0 + 6, px1 - 6, py0 + TILE - 6, 0.05), this.padRing));
    padFrame.position.y = FLOOR_Y + 0.02;
    g.add(padFrame);
    this.padGlow = glow(0xffd27a, 4.5, 0.18);
    this.padGlow.position.copy(P((px0 + px1) / 2, py0 + TILE / 2, 0.3));
    g.add(this.padGlow);

    // The power line: dark plates with a glowing conduit up the middle and a socket ring per tile.
    const lineMat = toon(PAL.metalDark);
    this.lineGlow = new THREE.MeshBasicMaterial({ color: 0x5fd8e8, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
    for (const t of LINE_TILES) {
      const x0 = GRID_X0 + t.tx * TILE, y0 = GRID_Y0 + t.ty * TILE;
      g.add(plate(x0 + 2, y0 + 2, x0 + TILE - 2, y0 + TILE - 2, FLOOR_Y, lineMat));
      const ring = mesh(new THREE.TorusGeometry(0.34, 0.04, 6, 28), toon(PAL.metal), X(x0 + TILE / 2), FLOOR_Y + 0.01, Z(y0 + TILE / 2));
      ring.rotation.x = Math.PI / 2;
      ring.castShadow = false;
      g.add(ring);
    }
    const lineTop = HELM_C.y + TILE / 2, lineBot = CORE_C.y - TILE / 2 + 6;
    const conduit = onLayer1(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.01, (lineBot - lineTop) / 50), this.lineGlow));
    conduit.position.copy(P(SHIP_CENTER.x, (lineTop + lineBot) / 2, FLOOR_Y + 0.012));
    g.add(conduit);

    // Wall spots: a ring on top of the wall where a gun or hatch can go (lit while someone carries one).
    for (const w of WALL_SPOTS) {
      const c = tileCenter(w.tx, w.ty);
      const m = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.2, 0.3, 24), this.spotMat));
      m.rotation.x = -Math.PI / 2;
      m.position.copy(P(c.x, c.y, WALL_H + 0.08));
      g.add(m);
      this.spots.push({ m, tx: w.tx, ty: w.ty });
    }

    // ---- the nose glass: a window band round the cockpit's wall tops
    const glassMat = toon(PAL.glass, 0x223344);
    for (const [tx, ty] of [[3, 0], [4, 0], [5, 0]] as const) {
      if (WALL_SPOTS.some((w) => w.tx === tx && w.ty === ty)) {
        const c = tileCenter(tx, ty);
        const gl = plate(c.x - 22, c.y - 20, c.x + 22, c.y - 8, 0.05, glassMat, WALL_H + 0.03);
        g.add(gl);
      }
    }

    // ---- the helm: a console with screens, a yoke, and the jump drive on top
    const hx = HELM_C.x, hy = HELM_C.y;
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
    this.yoke.position.copy(P(hx, hy + 14, 0.7));
    const wheel = mesh(new THREE.TorusGeometry(0.2, 0.04, 8, 24), toon(PAL.hazard));
    wheel.rotation.x = -0.9;
    this.yoke.add(wheel);
    this.yoke.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.26, 8), toon(PAL.metal), 0, -0.1, -0.08));
    g.add(this.yoke);
    // The jump drive: a crystal in a brass cradle on the console; surges land here.
    g.add(mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.14, 16), toon(0xd9a441), X(hx), 0.79, Z(hy - 14)));
    this.driveMat = new THREE.MeshBasicMaterial({ color: 0x86f4ff });
    this.drive = mesh(new THREE.OctahedronGeometry(0.17), this.driveMat, X(hx), 1.02, Z(hy - 14));
    this.drive.scale.y = 1.5;
    this.drive.castShadow = false;
    g.add(this.drive);
    this.driveGlow = glow(0x86f4ff, 1.6, 0.6);
    this.driveGlow.position.copy(P(hx, hy - 14, 1.05));
    g.add(this.driveGlow);
    // The pilot's spot: a painted ring on the seat tile.
    const seatRing = mesh(new THREE.RingGeometry(0.3, 0.4, 28), toon(PAL.trim), X(SEAT_C.x), FLOOR_Y + 0.006, Z(SEAT_C.y));
    seatRing.rotation.x = -Math.PI / 2;
    seatRing.castShadow = false;
    g.add(seatRing);

    // ---- the Core: a glowing orb in a ring cage, a reactor dial on its front
    const cx = CORE_C.x, cy = CORE_C.y;
    g.add(mesh(new THREE.CylinderGeometry(0.5, 0.54, 0.22, 28), toon(PAL.metalDark), X(cx), 0.11 + FLOOR_Y, Z(cy)));
    g.add(mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.16, 28), toon(PAL.metal), X(cx), 0.3 + FLOOR_Y, Z(cy)));
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      g.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.75, 6), toon(PAL.metal), X(cx) + Math.cos(a) * 0.38, 0.75, Z(cy) + Math.sin(a) * 0.38));
    }
    const cage = mesh(new THREE.TorusGeometry(0.38, 0.04, 6, 28), toon(PAL.metal), X(cx), 1.12, Z(cy));
    cage.rotation.x = Math.PI / 2;
    g.add(cage);
    this.coreOrb = mesh(new THREE.SphereGeometry(0.28, 24, 18), lit(PAL.core), X(cx), 0.72, Z(cy));
    this.coreOrb.castShadow = false;
    g.add(this.coreOrb);
    this.coreGlow = glow(PAL.core, 2.2, 0.85);
    this.coreGlow.position.copy(P(cx, cy, 0.75));
    g.add(this.coreGlow);
    this.coreLight = new THREE.PointLight(0x6ff2ff, 4, 0, 2);
    this.coreLight.position.copy(P(cx, cy, 1.0));
    g.add(this.coreLight);
    // The reactor dial (the needle the crank brings back into the green), facing the camera.
    const dial = new THREE.Group();
    dial.position.copy(P(cx, cy + 25, 0.42));
    dial.rotation.x = -0.9;
    dial.add(mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 24), toon(0x1d1924)).rotateX(Math.PI / 2));
    const arc = (from: number, len: number, c: number) => {
      const r = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.15, 16, 1, Math.PI / 2 - from - len, len), lit(c));
      r.position.z = 0.025;
      dial.add(r);
    };
    arc(-1.2, 0.95, 0x63d97a); arc(-0.25, 0.8, 0xe9b43a); arc(0.55, 0.65, 0xd24b3a);
    this.needle.position.z = 0.03;
    this.needle.add(mesh(new THREE.BoxGeometry(0.025, 0.15, 0.01), lit(0xf6ecd2), 0, 0.07, 0));
    dial.add(this.needle);
    g.add(dial);

    // ---- the jump lever, on the tile beside the Core
    const lx = LEVER_C.x, ly = LEVER_C.y;
    g.add(plate(lx - 16, ly - 16, lx + 16, ly + 16, 0.2, toon(PAL.metalDark), FLOOR_Y));
    g.add(plate(lx - 4, ly - 16, lx + 4, ly + 16, 0.02, toon(PAL.hazard), FLOOR_Y + 0.2));
    this.lever.position.copy(P(lx, ly, FLOOR_Y + 0.2));
    this.lever.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 8), toon(PAL.metal), 0, 0.45, 0));
    this.knobMat = new THREE.MeshToonMaterial({ color: 0xd24b3a, gradientMap: toonGradient(), emissive: 0xd24b3a, emissiveIntensity: 0 });
    this.lever.add(mesh(new THREE.SphereGeometry(0.17, 16, 12), this.knobMat, 0, 0.92, 0));
    this.knobGlow = glow(0xff7a5c, 1.4, 0);
    this.knobGlow.position.set(0, 0.92, 0);
    this.lever.add(this.knobGlow);
    g.add(this.lever);

    // ---- engines at the stern
    for (const n of NOZZLES) {
      g.add(plate(n.x - 34, STERN_Y - 20, n.x + 34, STERN_Y + 18, 0.6, toon(PAL.metalDark), -0.12));
      const noz = mesh(new THREE.CylinderGeometry(n.r, n.r * 1.3, 0.45, 16, 1, true), toon(shade(PAL.metalDark, 0.8)), X(n.x), 0.2, Z(STERN_Y + 18) + 0.2);
      noz.rotation.x = Math.PI / 2;
      g.add(noz);
      const f = new THREE.Group();
      f.position.set(X(n.x), 0.2, Z(STERN_Y + 18) + 0.4);
      const outer = new THREE.Mesh(new THREE.ConeGeometry(n.r * 1.1, 1.5, 14, 1, true), additive(0xff7a2a, 0.8));
      outer.rotation.x = -Math.PI / 2; outer.position.z = 0.75;
      const inner = new THREE.Mesh(new THREE.ConeGeometry(n.r * 0.55, 0.9, 12, 1, true), additive(0xffe2a0, 0.95));
      inner.rotation.x = -Math.PI / 2; inner.position.z = 0.45;
      f.add(outer, inner);
      const fg = glow(0xff8a3a, 2.2, 0.7); fg.position.z = 0.4; f.add(fg);
      onLayer1(f);
      g.add(f);
      this.flames.push(f);
      const l = new THREE.PointLight(0xff8a3a, 3, 0, 2);
      l.position.set(X(n.x), 0.4, Z(STERN_Y) + 1.2);
      g.add(l);
      this.exLights.push(l);
    }
    // Little steering thrusters on the nose and the sides (they puff when the helm changes course).
    for (const [x, y] of [[SHIP_CENTER.x, GRID_Y0 + 6], [GRID_X0 + 4, SHIP_CENTER.y], [GRID_X0 + GRID_W * TILE - 4, SHIP_CENTER.y]] as const) {
      g.add(mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.16, 10), toon(PAL.metalDark), X(x), WALL_H * 0.6, Z(y)));
    }

    // ---- cabin lights
    this.cabin = new THREE.PointLight(0xffd49a, 5, 0, 2);
    this.cabin.position.copy(P(SHIP_CENTER.x, HELM_C.y + 70, 2.2));
    this.hold = new THREE.PointLight(0xffc888, 7, 0, 2);
    this.hold.position.copy(P(SHIP_CENTER.x + 60, CORE_C.y + 60, 2.4));
    this.hold.castShadow = true;
    this.hold.shadow.mapSize.set(1024, 1024);
    this.hold.shadow.bias = -0.002;
    this.hold.shadow.radius = 3;
    g.add(this.cabin, this.hold);

    // The nebula's (and the Moth's dust's) dimness: a dark veil over the deck.
    const veil = new THREE.ShapeGeometry(roundShape<THREE.Shape>(grow(hull, 16), 34), 8);
    veil.rotateX(-Math.PI / 2);
    this.dim = onLayer1(new THREE.Mesh(veil, new THREE.MeshBasicMaterial({ color: 0x07060c, transparent: true, opacity: 0, depthWrite: false })));
    this.dim.position.y = 1.7;
    this.dim.renderOrder = 5;
    g.add(this.dim);
  }

  /** A rectangle frame (px) as a flat ring geometry, w meters wide. */
  private frameGeo(x0: number, y0: number, x1: number, y1: number, w: number) {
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

  /** Where a surge lands (world, the jump drive's crystal). */
  driveWorld() { return P(HELM_C.x, HELM_C.y - 14, 1.05); }

  update(s: GameState, t: number, dt: number, wallCarry: boolean) {
    const ship = s.ship;
    const inSystem = s.phase === "system";

    // Wall spots glow while someone carries a gun or a hatch (where it could go).
    this.spotMat.opacity = damp(this.spotMat.opacity, wallCarry ? 0.55 + Math.sin(t * 5) * 0.2 : 0, 6, dt);
    for (const sp of this.spots) sp.m.visible = !s.things.some((x) => x.tx === sp.tx && x.ty === sp.ty);
    // The delivery pad glows when there's something on it.
    const onPad = s.boxes.some((b) => b.state === "offered" && b.carriedBy === null);
    this.padRing.opacity = damp(this.padRing.opacity, onPad ? 0.55 + Math.sin(t * 3) * 0.15 : 0.12, 4, dt);
    (this.padGlow.material as THREE.SpriteMaterial).opacity = this.padRing.opacity * 0.4;
    // The power line hums, brighter as the Core fills.
    const fill = clamp(s.core.bank.length / 12);
    this.lineGlow.opacity = 0.35 + fill * 0.4 + (s.surge ? 0.3 : 0) + Math.sin(t * 4) * 0.05;

    // ---- Core
    const coreT = s.things.find((x) => x.kind === "core");
    const tap = coreT && coreT.user !== null ? coreT.progress : 0;
    this.coreLight.intensity = 3 + fill * 6 + tap * 5;
    (this.coreGlow.material as THREE.SpriteMaterial).opacity = 0.5 + fill * 0.45;
    this.coreGlow.scale.setScalar(1.8 + fill * 1.6 + tap * 0.8 + Math.sin(t * 3) * 0.1 * fill);
    this.coreOrb.scale.setScalar(0.85 + fill * 0.3 + tap * 0.15);
    // The reactor needle: green on the left, red on the right.
    this.needleK = damp(this.needleK, ship.needle, 6, dt);
    this.needle.rotation.z = 1.2 - this.needleK * 2.4 + Math.sin(t * 7) * 0.02 * (ship.needle > T.needleRed ? 4 : 1);

    // ---- lever and drive
    const lev = s.things.find((x) => x.kind === "lever");
    this.lever.rotation.z = 0.5 - (lev?.progress ?? 0) * 1.1;
    const ready = s.jump.full && inSystem && s.stop?.system !== "boss";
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

    // ---- the yoke follows the helm's stick
    this.yoke.rotation.z = damp(this.yoke.rotation.z, -ship.stick.x * 0.6, 8, dt);
    this.yoke.position.z = Z(HELM_C.y + 14) + damp(this.yoke.position.z - Z(HELM_C.y + 14), ship.stick.y * 0.06, 8, dt);

    // ---- engines: the main flame when pushing up the screen; steering puffs otherwise
    const ax = (ship.vel.x - this.lastVel.x) / Math.max(dt, 1e-3), ay = (ship.vel.y - this.lastVel.y) / Math.max(dt, 1e-3);
    this.lastVel = { x: ship.vel.x, y: ship.vel.y };
    this.boost = Math.max(0, this.boost - dt * 0.8);
    const flying = inSystem || s.phase === "jump";
    const up = clamp(-ay / 300);
    const base = s.phase === "lobby" || s.phase === "build" ? 0.18 : flying ? 0.25 + ship.thrust * 0.4 : 0.3;
    const flame = (base + up * 0.9) * (ship.burning ? 1.5 : 1) + this.boost * 1.6;
    this.flames.forEach((f, i) => {
      const k = flame * (0.85 + noise1(t * 14 + i * 9, 3) * 0.3);
      f.scale.set(1 + this.boost * 0.4, 1 + this.boost * 0.4, Math.max(0.05, k));
    });
    this.exLights.forEach((l, i) => { l.intensity = (1.5 + noise1(t * 12, i + 1) * 1.5) * (0.4 + flame); });
    this.puff = { x: inSystem && ship.thrust > 0 ? clamp(ax / 260, -1, 1) : 0, y: inSystem && ship.thrust > 0 ? clamp(ay / 260, -1, 1) : 0 };

    // ---- cabin light: dims in a nebula and in the Moth's dust (placed lamps still shine)
    const dust = (s.moth?.dust ?? 0) > 0;
    this.dimK = damp(this.dimK, dust ? 0.85 : ship.inNebula ? 0.7 : 0, 2, dt);
    (this.dim.material as THREE.MeshBasicMaterial).opacity = this.dimK * 0.22;
    this.cabin.intensity = (4.5 + noise1(t * 2, 4) * 0.5 + this.flare * 12) * (1 - this.dimK * 0.85);
    this.hold.intensity = (7 + noise1(t * 3, 8) * 0.6) * (1 - this.dimK * 0.85);

    // ---- the ship banks a touch as it slides sideways (the interior never turns)
    this.root.rotation.z = damp(this.root.rotation.z, clamp(-ship.vel.x / 9000, -0.035, 0.035), 3, dt);
    this.root.rotation.x = damp(this.root.rotation.x, clamp(ship.vel.y / 14000, -0.02, 0.02), 3, dt);
  }

  /** Where the steering thrusters are (ship-frame px), for their puffs. */
  static thruster(side: "nose" | "left" | "right") {
    if (side === "nose") return { x: SHIP_CENTER.x, y: GRID_Y0 + 6 };
    return { x: side === "left" ? GRID_X0 + 4 : GRID_X0 + GRID_W * TILE - 4, y: SHIP_CENTER.y };
  }
}
