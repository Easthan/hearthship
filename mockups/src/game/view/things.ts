// The things the crew placed (rules v2): guns and hatches in the walls; crank, ammo crate, snack
// shelf, patch bin, power socket, lamp and bunk on the floor; parts on the power line. Only what's
// in `state.things` (the helm, Core and lever are part of the bare ship, ship.ts). Each one pops in
// with a little bounce and a puff of dust when placed, lifts away when picked up, and pulses a warm
// ring on the floor where you'd stand to use it when it needs someone (`needsYou`).
import * as THREE from "three";
import { Beckon } from "./beckon";
import { glow, lit, mesh, onLayer1, PAL, shade, toon } from "../../three/kit";
import { tileCenter, wallSpot } from "../sim/grid.ts";
import { PARTS } from "../sim/parts.ts";
import { gunArc } from "../sim/threats.ts";
import { wellFed } from "../sim/machines.ts";
import type { PartId } from "../sim/parts.ts";
import { T } from "../sim/tuning.ts";
import type { GameState, ModuleKind, Thing, ThingKind, ThingTrait } from "../sim/types.ts";
import { NO_BREAK } from "./breakup";
import { P, clamp, damp, smooth } from "./common";
import { animateMachine, machineModel } from "./machines";
import type { Fx } from "./fx";
import { partModel, snack } from "./props";
import { FLOOR_Y, WALL_H } from "./ship";

// ------------------------------------------------------------------ what a gun can reach

/** A gun's reach laid out flat round its muzzle, under the hull (so the ship always covers it): a
 *  soft fan fading out to the end of its range, with a clear line at each end of its swing. */
class Wedge {
  mesh: THREE.Mesh;
  private u = { uMid: { value: 0 }, uHalf: { value: 1 }, uR: { value: 20 }, uCol: { value: new THREE.Color() }, uFill: { value: 0 }, uEdge: { value: 0 }, uLen: { value: 1 }, uT: { value: 0 } };
  constructor() {
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: "varying vec2 vP; uniform float uR; void main() { vP = position.xz * uR; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x * uR, 0.0, position.z * uR, 1.0); }",
      fragmentShader: `varying vec2 vP; uniform float uMid, uHalf, uR, uFill, uEdge, uLen, uT; uniform vec3 uCol;
        void main() {
          float r = length(vP), a = atan(vP.y, vP.x) - uMid;
          float gap = uHalf - abs(atan(sin(a), cos(a)));            // inside the swing: > 0
          float in_ = smoothstep(0.0, 0.25 / max(r, 0.3), gap);
          float out_ = 1.0 - smoothstep(uLen * 0.25, uLen, r / uR);
          float wave = 0.85 + 0.15 * sin(r * 1.6 - uT * 3.0);
          float line = (1.0 - smoothstep(0.09, 0.22, abs(gap) * r)) * (1.0 - smoothstep(uLen * 0.35, uLen, r / uR));
          float al = max(in_ * out_ * wave * uFill, line * uEdge);
          if (al < 0.004) discard;
          gl_FragColor = vec4(uCol, al);
        }`,
    });
    this.mesh = onLayer1(new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mat));
    this.mesh.frustumCulled = false;
  }
  /** `at`: the wall tile (the rules narrow the swing where the hull's in the way). `len`: how much
   *  of the range to draw. */
  set(at: { tx: number; ty: number }, facing: number, trait: ThingTrait | null, color: number, fill: number, edge: number, len: number, t: number) {
    const r = gunArc(facing, trait, at), { x, y } = tileCenter(at.tx, at.ty);
    this.mesh.position.copy(P(x + Math.cos(facing) * 25, y + Math.sin(facing) * 25, -0.5));
    this.u.uMid.value = (r.from + r.to) / 2; this.u.uHalf.value = (r.to - r.from) / 2; this.u.uR.value = r.range / 50;
    this.u.uCol.value.setHex(color); this.u.uFill.value = fill; this.u.uEdge.value = edge; this.u.uLen.value = len; this.u.uT.value = t;
  }
}

const cyl = (rt: number, rb: number, h: number, seg = 16) => new THREE.CylinderGeometry(rt, rb, h, seg);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

/** Parts on the line are drawn big enough to read from the couch. */
const PART_SCALE = 1.45;

export interface ThingModel {
  /** Everything (positioned at the tile's center, on the floor or on the wall top). */
  root: THREE.Group;
  /** Animated bits by name. */
  bits: Record<string, THREE.Object3D>;
  mats: Record<string, THREE.Material>;
}

/** A thing's model, standing on the origin (wall things: on the wall top, facing +Z = out). */
export function thingModel(kind: ThingKind, part: PartId | null = null, look = 0, trait: ThingTrait | null = null, level = 1, room: ModuleKind = "deck"): ThingModel {
  const root = new THREE.Group();
  const bits: Record<string, THREE.Object3D> = {};
  const mats: Record<string, THREE.Material> = {};
  const add = (o: THREE.Object3D) => { root.add(o); return o; };
  switch (kind) {
    case "gun": {
      // A turret on the wall top: a fat base, a dome that turns, a long barrel, ammo lamps.
      add(mesh(cyl(0.42, 0.48, 0.22, 20), toon(PAL.metal), 0, 0.11, 0));
      const yaw = new THREE.Group();
      yaw.position.y = 0.3;
      yaw.add(mesh(new THREE.SphereGeometry(0.3, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), toon(0x5a6a7a)));
      yaw.add(mesh(box(0.15, 0.15, 0.95), toon(PAL.metalDark), 0, 0.12, 0.5));
      yaw.add(mesh(box(0.22, 0.22, 0.18), toon(PAL.metal), 0, 0.12, 0.95));
      const flash = glow(0xffe2a0, 1.6, 0);
      flash.position.set(0, 0.12, 1.15);
      yaw.add(flash);
      bits.flash = flash;
      add(yaw);
      bits.yaw = yaw;
      const lamps = new THREE.Group();
      for (let i = 0; i < 6; i++) {
        const m = new THREE.MeshBasicMaterial({ color: 0x63d97a });
        mats[`lamp${i}`] = m;
        const a = Math.PI * 0.6 + (i / 5) * Math.PI * 0.8;
        const d = mesh(new THREE.SphereGeometry(0.055, 8, 6), m, Math.cos(a) * 0.44, 0.2, Math.sin(a) * 0.44);
        d.castShadow = false;
        lamps.add(d);
      }
      add(lamps);
      break;
    }
    case "hatch": {
      // A round airlock door set into the wall, a hazard-striped frame, and the catching arm's
      // glow outside when it's held open.
      add(mesh(box(1.0, 0.12, 0.5), toon(PAL.hazard), 0, 0.06, 0));
      for (let i = 0; i < 4; i++) add(mesh(box(0.1, 0.125, 0.5), toon(0x2a2520), -0.36 + i * 0.24, 0.062, 0));
      const door = new THREE.Group();
      door.add(mesh(cyl(0.36, 0.36, 0.14, 24), toon(0x5a6470), 0, 0.14, 0));
      door.add(mesh(cyl(0.2, 0.2, 0.02, 20), toon(PAL.glass, 0x223344), 0, 0.22, 0));
      const wheel = mesh(new THREE.TorusGeometry(0.22, 0.035, 6, 20), toon(PAL.metal), 0, 0.24, 0);
      wheel.rotation.x = Math.PI / 2;
      door.add(wheel);
      bits.wheel = wheel;
      add(door);
      bits.door = door;
      const beam = glow(0xffe2a0, 2.4, 0);
      beam.position.set(0, 0.3, 0.7);
      add(beam);
      bits.beam = beam;
      break;
    }
    case "crank": {
      // A pedestal with a big spoked wheel on top and a little needle dial on its front.
      add(mesh(box(0.56, 0.5, 0.5), toon(PAL.metalDark), 0, 0.25, 0));
      add(mesh(box(0.6, 0.06, 0.54), toon(PAL.metal), 0, 0.53, 0));
      const wheel = new THREE.Group();
      wheel.position.y = 0.66;
      const rim = mesh(new THREE.TorusGeometry(0.36, 0.055, 8, 24), toon(PAL.metal));
      rim.rotation.x = Math.PI / 2;
      wheel.add(rim);
      for (let i = 0; i < 3; i++) { const sp = mesh(box(0.72, 0.045, 0.06), toon(PAL.metal)); sp.rotation.y = i * Math.PI / 3; wheel.add(sp); }
      wheel.add(mesh(cyl(0.05, 0.05, 0.28, 8), toon(0xd24b3a), 0.36, 0.14, 0));
      wheel.add(mesh(cyl(0.08, 0.08, 0.1, 10), toon(PAL.metalDark)));
      add(wheel);
      bits.wheel = wheel;
      const dial = new THREE.Group();
      dial.position.set(0, 0.3, 0.26);
      dial.add(mesh(cyl(0.13, 0.13, 0.03, 20), toon(0x1d1924)).rotateX(Math.PI / 2));
      const arc = (from: number, len: number, c: number) => {
        const r = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.12, 14, 1, Math.PI / 2 - from - len, len), lit(c));
        r.position.z = 0.02;
        dial.add(r);
      };
      arc(-1.2, 0.95, 0x63d97a); arc(-0.25, 0.8, 0xe9b43a); arc(0.55, 0.65, 0xd24b3a);
      const needle = new THREE.Group();
      needle.position.z = 0.025;
      needle.add(mesh(box(0.02, 0.12, 0.01), lit(0xf6ecd2), 0, 0.055, 0));
      dial.add(needle);
      add(dial);
      bits.needle = needle;
      break;
    }
    case "ammo": {
      // An open olive crate full of brass shells.
      add(mesh(box(0.74, 0.42, 0.6), toon(0x5d6b3a), 0, 0.21, 0));
      add(mesh(box(0.78, 0.05, 0.64), toon(shade(0x5d6b3a, 0.7)), 0, 0.43, 0));
      add(mesh(box(0.06, 0.44, 0.62), toon(shade(0x5d6b3a, 0.8)), 0, 0.22, 0));
      for (let i = 0; i < 12; i++) {
        const x = -0.24 + (i % 4) * 0.16, z = -0.16 + Math.floor(i / 4) * 0.16;
        add(mesh(new THREE.ConeGeometry(0.055, 0.18, 8), toon(0xe9b43a), x, 0.52, z));
      }
      break;
    }
    case "snacks": {
      // A little wooden snack shelf with sandwiches and a pink jar.
      add(mesh(box(0.8, 0.08, 0.5), toon(0x7d5530), 0, 0.04, 0));
      for (const x of [-0.37, 0.37]) add(mesh(box(0.06, 0.8, 0.46), toon(0x7d5530), x, 0.4, 0));
      add(mesh(box(0.8, 0.05, 0.5), toon(0x9a6a3c), 0, 0.42, 0));
      add(mesh(box(0.82, 0.06, 0.52), toon(0x9a6a3c), 0, 0.82, 0));
      for (const [x, y, r] of [[-0.18, 0.08, 0.3], [0.14, 0.08, -0.4], [-0.16, 0.45, 0.2]] as const) {
        const sn = snack(); sn.scale.setScalar(0.8); sn.position.set(x, y, 0.02); sn.rotation.y = r; add(sn);
      }
      add(mesh(cyl(0.1, 0.1, 0.24), toon(0xe8a0b8), 0.18, 0.57, 0));
      add(mesh(cyl(0.11, 0.11, 0.04), toon(0xd24b62), 0.18, 0.71, 0));
      break;
    }
    case "patches": {
      // A blue bin of grey patch plates standing on edge.
      add(mesh(box(0.7, 0.42, 0.5), toon(0x4f6a7a), 0, 0.21, 0));
      add(mesh(box(0.66, 0.02, 0.46), toon(0x2a2d33), 0, 0.43, 0));
      for (let i = 0; i < 4; i++) {
        const p = mesh(box(0.56, 0.42, 0.04), toon(i % 2 ? 0x9aa3ad : 0xaab3bd), 0, 0.55, -0.15 + i * 0.1);
        p.rotation.x = -0.18;
        add(p);
      }
      break;
    }
    case "socket": {
      // A pedestal holding a glowing power cell; a lit socket boosts the tiles around it.
      add(mesh(box(0.56, 0.3, 0.56), toon(PAL.metalDark), 0, 0.15, 0));
      add(mesh(box(0.6, 0.05, 0.6), toon(PAL.metal), 0, 0.31, 0));
      add(mesh(cyl(0.17, 0.17, 0.46, 16), toon(0x3d424b), 0, 0.57, 0));
      add(mesh(new THREE.SphereGeometry(0.17, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon(0x3d424b), 0, 0.8, 0));
      const band = new THREE.MeshBasicMaterial({ color: 0x86f4ff });
      mats.band = band;
      add(mesh(cyl(0.175, 0.175, 0.16, 16), band, 0, 0.6, 0));
      const halo = glow(0x86f4ff, 1.4, 0.6);
      halo.position.y = 0.62;
      add(halo);
      bits.halo = halo;
      // What it boosts: the squares all round it.
      bits.area = add(reachSquare(0x86f4ff));
      break;
    }
    case "lamp": {
      // A standing lamp with a warm shade; it lights the tiles round it (and outside further).
      add(mesh(cyl(0.22, 0.26, 0.06, 18), toon(PAL.metalDark), 0, 0.03, 0));
      add(mesh(cyl(0.035, 0.035, 1.2, 8), toon(PAL.metalDark), 0, 0.63, 0));
      add(mesh(cyl(0.14, 0.32, 0.3, 18, ), toon(0xe8a04a), 0, 1.3, 0));
      const bulb = mesh(new THREE.SphereGeometry(0.09, 12, 10), lit(0xfff4c8), 0, 1.18, 0);
      bulb.castShadow = false;
      add(bulb);
      const halo = glow(0xffc070, 2.2, 0.85);
      halo.position.y = 1.2;
      add(halo);
      bits.halo = halo;
      break;
    }
    case "bunk": {
      // A cozy bunk with a pillow and a red blanket.
      add(mesh(box(0.78, 0.3, 0.92), toon(PAL.metalDark), 0, 0.15, 0));
      add(mesh(box(0.7, 0.12, 0.84), toon(PAL.rugAlt), 0, 0.36, 0));
      add(mesh(box(0.5, 0.1, 0.22), toon(PAL.trim), 0, 0.46, -0.28));
      const bl = mesh(box(0.72, 0.07, 0.5), toon(0xd24b62), 0, 0.45, 0.16);
      bl.rotation.x = 0.04;
      add(bl);
      break;
    }
    case "arm": {
      // A helper arm: a round foot, a shoulder that turns, two links and a three-fingered hand. It
      // reaches for whatever it's working on (poseArm).
      const paint = toon(0xf0a63c), joint = toon(PAL.metalDark);
      add(mesh(cyl(0.34, 0.4, 0.16, 24), joint, 0, 0.08, 0));
      add(mesh(cyl(0.25, 0.3, 0.26, 24), paint, 0, 0.28, 0));
      add(mesh(new THREE.SphereGeometry(0.17, 18, 12), joint, 0, ARM_SHOULDER, 0));
      for (const [name, r] of [["upper", 0.1], ["fore", 0.08]] as const) {
        const link = new THREE.Group();
        link.add(mesh(new THREE.CapsuleGeometry(r, ARM_LINK - r, 6, 14), paint, 0, ARM_LINK / 2, 0));
        bits[name] = add(link);
      }
      bits.elbow = add(mesh(new THREE.SphereGeometry(0.135, 18, 12), joint));
      const hand = new THREE.Group();
      hand.add(mesh(new THREE.SphereGeometry(0.11, 16, 10), joint));
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2, f = mesh(new THREE.CapsuleGeometry(0.04, 0.16, 4, 8), joint, Math.cos(a) * 0.1, -0.13, Math.sin(a) * 0.1);
        f.rotation.set(-Math.sin(a) * 0.35, 0, Math.cos(a) * 0.35);
        hand.add(f);
      }
      bits.hand = add(hand);
      const lamp = new THREE.MeshBasicMaterial({ color: 0x3a3428 });
      mats.lamp = lamp;
      const eye = mesh(cyl(0.255, 0.255, 0.06, 24), lamp, 0, 0.34, 0);
      eye.castShadow = false;
      add(eye);
      poseArm(bits, 0.35, 0.95, 0.5);
      // What it can reach: the squares all round it.
      bits.area = add(reachSquare(0xf0a63c));
      break;
    }
    case "machine": machineModel(room, root, bits, mats); break;
    case "part": {
      const m = partModel(part ?? "sparkPlug");
      const base = PART_SCALE * (part && PARTS[part].rarity === "legendary" ? 1.15 : 1);
      m.scale.setScalar(base);
      m.position.y = 0.04;
      m.userData.base = base;
      add(m);
      bits.model = m;
      const halo = glow(0xb8fbff, 1.4, 0);
      halo.position.y = 0.45;
      add(halo);
      bits.halo = halo;
      break;
    }
    default: break;
  }
  if (look || trait) vary(kind, root, bits, look, trait);
  if (kind === "gun" && level > 1) grow(root, bits, level);
  return { root, bits, mats };
}

/** A gun joined by another: a barrel each side for level 2, big gold-banded ones and a fatter gun for 3. */
function grow(root: THREE.Group, bits: Record<string, THREE.Object3D>, level: number) {
  const yaw = bits.yaw as THREE.Group;
  const n = level === 2 ? [-0.26, 0.26] : [-0.34, 0, 0.34];
  for (const x of n) {
    yaw.add(mesh(box(0.17, 0.17, level > 2 ? 1.25 : 1.05), toon(PAL.metalDark), x, 0.16, 0.6));
    yaw.add(mesh(box(0.25, 0.25, 0.2), toon(level > 2 ? 0xe9b43a : PAL.metal), x, 0.16, level > 2 ? 1.2 : 1.08));
  }
  yaw.add(mesh(box(level > 2 ? 0.98 : 0.8, 0.2, 0.34), toon(level > 2 ? 0xe9b43a : 0x4aa0c8), 0, 0.14, 0.2));
  if (bits.flash) bits.flash.position.z = 1.4;
  root.scale.setScalar(level > 2 ? 1.34 : 1.16);
}

/** The 3x3 squares round a thing, as one outline on the floor (shown while the crew are building). */
function reachSquare(color: number) {
  const m = onLayer1(new THREE.Mesh(new THREE.RingGeometry(2.42, 2.54, 4, 1, Math.PI / 4), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, depthWrite: false })));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.015;
  return m;
}

const ARM_SHOULDER = 0.5, ARM_LINK = 0.92;
const UP = new THREE.Vector3(0, 1, 0), DIR = new THREE.Vector3();
/** Put an arm's hand at (x, y, z) in its own frame: the elbow bends upward, both links the same length. */
function poseArm(b: Record<string, THREE.Object3D>, x: number, y: number, z: number) {
  const flat = Math.hypot(x, z) || 1e-3, dy = y - ARM_SHOULDER, max = ARM_LINK * 1.98, d = Math.min(max, Math.hypot(flat, dy)), k = d / Math.hypot(flat, dy);
  const hx = x * k, hy = ARM_SHOULDER + dy * k, hz = z * k, h = Math.sqrt(Math.max(0, ARM_LINK ** 2 - (d / 2) ** 2));
  // The elbow: out from the middle of the reach, square to it, on the upper side.
  const a = Math.atan2(dy, flat), ef = (Math.cos(a) * d) / 2 - Math.sin(a) * h, ey = ARM_SHOULDER + (Math.sin(a) * d) / 2 + Math.cos(a) * h;
  const ex = (x / flat) * ef, ez = (z / flat) * ef;
  b.upper.position.set(0, ARM_SHOULDER, 0);
  b.upper.quaternion.setFromUnitVectors(UP, DIR.set(ex, ey - ARM_SHOULDER, ez).normalize());
  b.elbow.position.set(ex, ey, ez);
  b.fore.position.copy(b.elbow.position);
  b.fore.quaternion.setFromUnitVectors(UP, DIR.set(hx - ex, hy - ey, hz - ez).normalize());
  b.hand.position.set(hx, hy, hz);
}

/**
 * What sets one gun or crank apart from another: a gun's paint band; a QUICK gun gets twin barrels and red stripes, a LONG gun a
 * long barrel with a scope, a SMOOTH crank a gold flywheel with a blue bearing glow.
 */
function vary(kind: ThingKind, root: THREE.Group, bits: Record<string, THREE.Object3D>, look: number, trait: ThingTrait | null) {
  let a = (look >>> 0) || 7;
  const r = () => { a = (Math.imul(a ^ (a >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0; return (a >>> 8) / 16777216; };
  const paint = [0xd24b3a, 0x2f6fd0, 0x3f8a5a, 0xe9a23a, 0x8a4a9a, 0xe8e2d8][Math.floor(r() * 6)];
  if (kind === "gun") {
    const yaw = bits.yaw as THREE.Group;
    if (yaw) {
      yaw.add(mesh(new THREE.TorusGeometry(0.31, 0.035, 6, 20), toon(paint), 0, 0.02, 0).rotateX(Math.PI / 2));
      if (trait === "quick") {
        yaw.add(mesh(new THREE.BoxGeometry(0.11, 0.11, 0.85), toon(PAL.metalDark), 0.16, 0.12, 0.48));
        yaw.add(mesh(new THREE.BoxGeometry(0.11, 0.11, 0.85), toon(PAL.metalDark), -0.16, 0.12, 0.48));
        for (const z of [0.3, 0.55]) yaw.add(mesh(new THREE.BoxGeometry(0.5, 0.04, 0.06), toon(0xd24b3a), 0, 0.2, z));
      } else if (trait === "scatter") {
        // A wide flared mouth.
        const bell = mesh(new THREE.CylinderGeometry(0.6, 0.16, 0.62, 16), toon(0x4aa06a), 0, 0.16, 0.95);
        bell.rotation.x = Math.PI / 2; bell.scale.z = 0.55; yaw.add(bell);
      } else if (trait === "boom") {
        // A short fat mortar.
        const pot = mesh(new THREE.CylinderGeometry(0.44, 0.34, 0.85, 18), toon(0x3a3e48), 0, 0.26, 0.55);
        pot.rotation.x = Math.PI / 2; yaw.add(pot);
        const lip = mesh(new THREE.TorusGeometry(0.43, 0.09, 8, 22), toon(0xe2743c), 0, 0.26, 0.98); yaw.add(lip);
      } else if (trait === "long") {
        yaw.add(mesh(new THREE.BoxGeometry(0.12, 0.12, 0.7), toon(PAL.metalDark), 0, 0.12, 1.25));
        yaw.add(mesh(new THREE.BoxGeometry(0.2, 0.2, 0.12), toon(PAL.metal), 0, 0.12, 1.58));
        const scope = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 10), toon(0x2a2c34), 0, 0.3, 0.35);
        scope.rotation.x = Math.PI / 2;
        yaw.add(scope);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.05, 12), new THREE.MeshBasicMaterial({ color: 0x86f4ff }));
        lens.position.set(0, 0.3, 0.56);
        yaw.add(lens);
        const fl = bits.flash; if (fl) fl.position.z = 1.7;
      }
    }
  } else if (kind === "crank") {
    if (trait === "smooth") {
      const fly = mesh(new THREE.TorusGeometry(0.3, 0.06, 8, 24), toon(0xd9a441), 0, 0.5, 0);
      fly.rotation.x = Math.PI / 2;
      root.add(fly);
      const g = glow(0x86c8ff, 1.2, 0.6); g.position.y = 0.5; root.add(g);
    }
  }
}

/** The model for a box's contents (a small preview of what's inside). */
export function previewModel(kind: ThingKind, part: PartId | null, look = 0, trait: ThingTrait | null = null) {
  const m = thingModel(kind, part, look, trait);
  if (m.bits.area) m.bits.area.visible = false; // (what it reaches shows where it would go)
  return m.root;
}

// ------------------------------------------------------------------ one placed thing

class ThingView {
  root = new THREE.Group();
  model: ThingModel;
  level = 1;
  /** Its full size (a joined gun and a room's machine are drawn bigger). */
  size = 1;
  /** Pop-in (0..1 after it's placed). */
  pop = 0;
  /** The "needs you" pulse on the floor where you'd stand (see beckon.ts). */
  beckon: Beckon;
  ring: THREE.Group;
  lit = 0;
  partPop = 0;
  gunYaw = 0;
  /** An arm's hand (its own frame, m). */
  reach = { x: 0.35, y: 0.95, z: 0.5 };
  constructor(public t: Thing, fresh: boolean) {
    this.level = t.level ?? 1;
    this.model = thingModel(t.kind, t.part, t.look ?? 0, t.trait ?? null, this.level, t.room);
    this.size = this.model.root.scale.x;
    this.root.add(this.model.root);
    this.root.userData[NO_BREAK] = t.kind === "part";
    const wall = t.kind === "gun" || t.kind === "hatch";
    this.root.position.copy(P(t.x, t.y, wall ? WALL_H : FLOOR_Y));
    // Wall things face out; the rest face the camera.
    if (wall) this.model.root.rotation.y = Math.atan2(Math.cos(t.facing), Math.sin(t.facing));
    this.gunYaw = t.facing;
    this.pop = fresh ? 0 : 1;
    // The "use me" pulse sits on the floor where you'd stand (the Core's gets an arrow too: the
    // surge is the whole ship's job).
    this.beckon = new Beckon(t.kind === "core" ? 0x86f4ff : 0xffc24d, t.kind === "core" || t.kind === "machine", 1, t.kind === "machine");
    this.ring = this.beckon.root;
  }
}

/** Things that were just picked up: they lift and shrink toward the carrier, then go. */
interface Lifting { root: THREE.Group; from: THREE.Vector3; crew: number; t: number }

export class ThingsView {
  group = new THREE.Group();
  private views = new Map<number, ThingView>();
  private lifting: Lifting[] = [];
  private lamps: THREE.PointLight[] = [];
  private fresh = new Set<number>();
  private placedBy = new Map<number, number>();
  private wedges: Wedge[] = [];
  /** Set by the main view: where a crew member's hands are (world), for the lift. */
  handsOf: (crew: number) => THREE.Vector3 = () => new THREE.Vector3();

  constructor(private fx: Fx) {
    // A fixed pool of lamp lights (a fixed light count, so shaders never recompile).
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffc070, 0, 6, 1.6); this.lamps.push(l); this.group.add(l); }
  }

  /** A thing was just placed: it pops in. */
  placed(id: number, crew: number) { this.fresh.add(id); this.placedBy.set(id, crew); }
  /** A thing was picked up: it lifts toward the carrier. */
  pickedUp(id: number, crew: number) {
    const v = this.views.get(id);
    if (!v) return;
    this.group.remove(v.root, v.ring);
    this.views.delete(id);
    this.group.add(v.root);
    this.lifting.push({ root: v.root, from: v.root.position.clone(), crew, t: 0 });
    this.fx.burst({ x: v.root.position.x, y: 0.2, z: v.root.position.z, n: 10, color: 0xe8e0d0, speed: 1.6, size: 0.35, life: 0.6, grow: 0.8, drag: 3, solid: true });
  }
  /** A part on the line lights as the surge passes. */
  firePart(slot: number, active: boolean) {
    for (const v of this.views.values()) if (v.t.kind === "part" && v.t.slot === slot) { v.partPop = active ? 1 : 0.35; v.lit = active ? 1 : 0.4; }
  }
  partWorld(slot: number) {
    for (const v of this.views.values()) if (v.t.kind === "part" && v.t.slot === slot) return v.root.position.clone().add(new THREE.Vector3(0, 0.5, 0));
    return null;
  }
  /** The parts on the line, Core end first (for the wreck). */
  movers(): THREE.Object3D[] {
    return [...this.views.values()].filter((v) => v.t.kind === "part").sort((a, b) => a.t.slot - b.t.slot).map((v) => v.root);
  }
  /** World position of a thing (by id). */
  at(id: number) { return this.views.get(id)?.root.position.clone() ?? null; }

  update(s: GameState, t: number, dt: number, frozen: boolean) {
    const seen = new Set<number>();
    for (const th of s.things) {
      if (th.fixed && th.kind !== "machine") continue;
      seen.add(th.id);
      let v = this.views.get(th.id);
      // (A new run can reuse an id for a different kind of thing: build it afresh.)
      if (v && v.level !== (th.level ?? 1)) this.fresh.add(th.id); // (joined by another: it pops back in, bigger)
      if (v && (v.t.kind !== th.kind || v.t.room !== th.room || v.level !== (th.level ?? 1) || (th.kind === "part" && v.t.part !== th.part))) { this.group.remove(v.root, v.ring); this.views.delete(th.id); v = undefined; }
      if (!v) {
        v = new ThingView(th, this.fresh.has(th.id));
        this.fresh.delete(th.id);
        this.views.set(th.id, v);
        this.group.add(v.root, v.ring);
        if (v.pop === 0) this.fx.burst({ x: v.root.position.x, y: 0.1, z: v.root.position.z, n: 14, color: 0xe8e0d0, speed: 2.2, dir: [0, 0.3, 0], spread: 1, size: 0.4, life: 0.7, grow: 0.9, drag: 3, solid: true });
      }
      v.t = th;
      if (!frozen) this.animate(v, s, t, dt);
    }
    for (const [id, v] of this.views) if (!seen.has(id)) { this.group.remove(v.root, v.ring); this.views.delete(id); }

    this.reaches(s, t);

    // A stove's going: everyone on the move has a little puff of steam at their heels.
    if (!frozen && s.phase === "system" && wellFed(s) > 1) for (const c of s.crew) if (c.walking && Math.random() < dt * 7) {
      const p = P(c.x, c.y, FLOOR_Y + 0.12);
      this.fx.burst({ x: p.x, y: p.y, z: p.z, n: 1, color: 0xfff1dc, speed: 0.3, size: 0.3, life: 0.5, grow: 0.8, drag: 3, solid: true });
    }

    // Lifting: up, shrink, toward the carrier's hands.
    this.lifting = this.lifting.filter((l) => {
      l.t += dt / 0.3;
      const k = smooth(l.t);
      const to = this.handsOf(l.crew);
      l.root.position.lerpVectors(l.from, to, k);
      l.root.position.y += Math.sin(k * Math.PI) * 0.6;
      l.root.scale.setScalar(Math.max(0.01, 1 - k * 0.85));
      if (l.t >= 1) { this.group.remove(l.root); return false; }
      return true;
    });

    // Lamp lights follow the first few lamps.
    const lamps = s.things.filter((x) => x.kind === "lamp");
    this.lamps.forEach((l, i) => {
      const lp = lamps[i];
      l.intensity = lp ? (lp.powered ? 9 : 6.5) * (0.95 + Math.sin(t * 13 + i) * 0.02) : 0;
      if (lp) l.position.copy(P(lp.x, lp.y, 1.4));
    });
  }

  /** Guns' reach: while someone carries a gun in a break, its fan from the ghost on the wall (green,
   *  red where it can't go) and every placed gun's, fainter, so a side nothing covers stays dark; in
   *  flight, just the ends of the swing of each gun someone's on. */
  private reaches(s: GameState, t: number) {
    let n = 0;
    const next = () => { let w = this.wedges[n++]; if (!w) { w = new Wedge(); this.wedges.push(w); this.group.add(w.mesh); } w.mesh.visible = true; return w; };
    const guns = s.things.filter((x) => x.kind === "gun");
    if (s.phase === "build") {
      const held = s.crew.map((c) => ({ c, b: c.carryBox === null ? undefined : s.boxes.find((b) => b.id === c.carryBox) })).filter((x) => x.b?.item === "gun");
      if (held.length) for (const g of guns) next().set(g, g.facing, g.trait, 0x7fd4ff, 0.2, 0.28, 0.8, t);
      for (const { c, b } of held) {
        const at = c.placeTile, w = at ? wallSpot(at.tx, at.ty) : null;
        if (!at || !w) continue;
        next().set(at, w.facing, b!.trait, at.ok ? 0x8ff0a4 : 0xff6a5a, 0.36, 0.95, 1, t);
      }
    } else if (s.phase === "system") {
      for (const g of guns) if (g.user !== null && !g.shorted) next().set(g, g.facing, g.trait, 0xffe2a0, 0.05, 0.42, 0.7, t);
    }
    for (; n < this.wedges.length; n++) this.wedges[n].mesh.visible = false;
  }

  private animate(v: ThingView, s: GameState, t: number, dt: number) {
    const th = v.t, b = v.model.bits, m = v.model.mats;
    // Pop in: a squash-and-stretch bounce.
    if (v.pop < 1) {
      v.pop = Math.min(1, v.pop + dt / 0.45);
      const k = v.pop;
      const s1 = k < 0.5 ? smooth(k * 2) * 1.2 : 1.2 - 0.2 * smooth((k - 0.5) * 2);
      v.model.root.scale.set(s1 * (1 + Math.sin(k * Math.PI) * 0.1), s1, s1 * (1 + Math.sin(k * Math.PI) * 0.1)).multiplyScalar(v.size);
      v.model.root.position.y = Math.sin(k * Math.PI) * 0.35;
    } else { v.model.root.scale.setScalar(v.size); v.model.root.position.y = 0; }

    if (b.area) b.area.visible = s.phase === "build" && s.crew.some((c) => c.carryBox !== null);

    // The "needs you" ring on the floor where you'd stand, and a little bob.
    const need = th.needsYou && s.phase === "system";
    v.ring.position.copy(P(th.ax, th.ay, FLOOR_Y + 0.02));
    v.beckon.update(need, t, dt, th.id * 1.7);
    if (need && v.pop >= 1) v.model.root.position.y = Math.abs(Math.sin(t * 5 + th.id)) * 0.06;
    if (th.shorted) v.model.root.rotation.z = Math.sin(t * 40) * 0.02;
    else if (th.kind !== "gun" && th.kind !== "hatch") v.model.root.rotation.z = 0;

    const busy = th.user !== null || th.arm !== null;
    switch (th.kind) {
      case "arm": {
        const at = th.works === null ? undefined : s.things.find((x) => x.id === th.works);
        // Loading a gun, it swings between the shells and the gun; anything else, it works away at it.
        const shells = at?.kind === "gun" && th.load > 0 ? s.things.find((x) => x.kind === "ammo" && Math.max(Math.abs(x.tx - th.tx), Math.abs(x.ty - th.ty)) === 1) : undefined;
        const to = shells && th.load < 0.5 ? shells : at, w = Math.sin(t * 9 + th.id);
        const want = to ? { x: (to.x - th.x) / 50, y: 0.95 + w * 0.07, z: (to.y - th.y) / 50 } : { x: Math.sin(t * 0.7 + th.id) * 0.4, y: th.shorted ? 0.35 : 1.0 + Math.sin(t * 1.3) * 0.04, z: 0.62 };
        const p = v.reach;
        p.x = damp(p.x, want.x, 9, dt); p.y = damp(p.y, want.y, 9, dt); p.z = damp(p.z, want.z, 9, dt);
        poseArm(b, p.x, p.y, p.z);
        if (at) b.hand.rotation.y += dt * (at.kind === "crank" ? 9 : 2);
        (m.lamp as THREE.MeshBasicMaterial).color.setHex(th.shorted ? 0x3a3428 : at ? 0x8ff0a4 : 0xffe2a0);
        break;
      }
      case "gun": {
        const g = th.gun!;
        const d = Math.atan2(Math.sin(g.yaw - v.gunYaw), Math.cos(g.yaw - v.gunYaw));
        v.gunYaw += d * Math.min(1, dt * 20);
        // The yaw group is inside the model (which faces out), so turn by the difference.
        b.yaw.rotation.y = -(v.gunYaw - th.facing);
        const fm = (b.flash as THREE.Sprite).material as THREE.SpriteMaterial;
        fm.opacity = g.fired ? 1 : Math.max(0, fm.opacity - dt * 12);
        const lit6 = Math.ceil((g.ammo / Math.max(1, g.maxAmmo)) * 6);
        for (let i = 0; i < 6; i++) (m[`lamp${i}`] as THREE.MeshBasicMaterial).color.setHex(g.ammo === 0 ? (Math.sin(t * 8) > 0 ? 0xff4a3a : 0x2a1a18) : i < lit6 ? 0x63d97a : 0x22262a);
        break;
      }
      case "hatch": {
        const open = clamp(busy ? 0.4 + th.progress * 0.6 : 0);
        b.door.position.x = damp(b.door.position.x, open * 0.5, 10, dt);
        b.wheel.rotation.z += dt * (busy ? 6 : 0);
        const bm = (b.beam as THREE.Sprite).material as THREE.SpriteMaterial;
        bm.opacity = damp(bm.opacity, busy ? 0.6 + Math.sin(t * 9) * 0.15 : 0, 8, dt);
        const reach = T.catchReach * (th.powered ? T.hatchSocketReach : 1) / 50;
        b.beam.scale.setScalar(reach * 1.4);
        b.beam.position.z = reach * 0.45;
        break;
      }
      case "machine": animateMachine(th, b, m, t, dt, s); break;
      case "crank": {
        if (busy) b.wheel.rotation.y += (th.user !== null ? 9 : 5) * dt;
        b.needle.rotation.z = 1.2 - s.ship.needle * 2.4;
        break;
      }
      case "socket": {
        const on = !th.dark && !th.shorted;
        (m.band as THREE.MeshBasicMaterial).color.setHex(on ? 0x86f4ff : 0x1f3a40);
        ((b.halo as THREE.Sprite).material as THREE.SpriteMaterial).opacity = on ? 0.5 + Math.sin(t * 2.4) * 0.12 : 0;
        break;
      }
      case "lamp": {
        ((b.halo as THREE.Sprite).material as THREE.SpriteMaterial).opacity = 0.75 + Math.sin(t * 13 + th.id) * 0.03;
        b.halo.scale.setScalar(th.powered ? 2.8 : 2.2);
        break;
      }
      case "part": {
        v.partPop = Math.max(0, v.partPop - dt * 2.5);
        v.lit = Math.max(0, v.lit - dt * 1.2);
        const k = v.partPop, base = (b.model.userData.base as number) ?? PART_SCALE;
        b.model.scale.setScalar(base * (1 + Math.sin(k * Math.PI) * 0.7));
        b.model.position.y = 0.04 + Math.sin(k * Math.PI) * 0.4;
        b.model.rotation.y = (th.part === "luckyRivet" ? t * 2 : Math.sin(t * 0.7 + th.slot) * 0.15) + k * 4;
        const hm = (b.halo as THREE.Sprite).material as THREE.SpriteMaterial;
        hm.opacity = Math.min(1, v.lit * 1.1);
        b.halo.scale.setScalar(1.2 + v.lit * 2.4);
        break;
      }
      default: break;
    }
  }
}
