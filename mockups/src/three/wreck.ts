// The starting wreck in 3D, built from the same 2D layout (pixels -> meters), roof off.
import * as THREE from "three";
import { COCKPIT_FLOOR, HULL, SHIP } from "../ship";
import { boxPx, glow, lit, mesh, onLayer1, PAL, shade, toon, X, Z } from "./kit";

const WALL = 1.0;
// The 3D hold nudges the crank and gauge left so the crew has a clear lane past the Core.
export const CRANK = { x: 744, y: 802 };
export const GAUGE = { x: 744, y: 728 };

function shapeFrom(pts: number[]) {
  const s = new THREE.Shape();
  for (let i = 0; i < pts.length; i += 2) {
    const x = X(pts[i]), y = -Z(pts[i + 1]);
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

/** Extrude a layout outline upward from yBase. */
function slab(shape: THREE.Shape, depth: number, mat: THREE.Material, yBase: number, bevel = 0) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 6,
  });
  const m = mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = yBase;
  return m;
}

/** Push a polygon's edges out (d > 0) or in (d < 0), in layout pixels. */
export function offsetPoly(p: number[], d: number) {
  const n = p.length / 2;
  let area = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; }
  const sgn = Math.sign(area);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n, b = (i + 1) % n;
    const e1 = [p[i * 2] - p[a * 2], p[i * 2 + 1] - p[a * 2 + 1]], e2 = [p[b * 2] - p[i * 2], p[b * 2 + 1] - p[i * 2 + 1]];
    const l1 = Math.hypot(e1[0], e1[1]), l2 = Math.hypot(e2[0], e2[1]);
    const n1 = [sgn * e1[1] / l1, -sgn * e1[0] / l1], n2 = [sgn * e2[1] / l2, -sgn * e2[0] / l2];
    let bx = n1[0] + n2[0], by = n1[1] + n2[1];
    const bl = Math.hypot(bx, by) || 1; bx /= bl; by /= bl;
    const k = Math.min(2.5, 1 / Math.max(0.3, bx * n1[0] + by * n1[1]));
    out.push(p[i * 2] + bx * d * k, p[i * 2 + 1] + by * d * k);
  }
  return out;
}

const INNER = [700, 866, 700, 496, 852, 496, 852, 482, 774, 482, 774, 302, 806, 250, 850, 212, 880, 200, 910, 212, 954, 250,
  986, 302, 986, 482, 908, 482, 908, 496, 1060, 496, 1060, 866];

export interface Wreck {
  group: THREE.Group;
  gunYaw: THREE.Group;
  crankWheel: THREE.Group;
  needle: THREE.Object3D;
  pod: THREE.Group;
  flames: THREE.Object3D[];
  railDot: THREE.Sprite;
  socketGlows: THREE.Sprite[];
  oilCan: THREE.Group;
  coreGlow: THREE.Sprite;
  coreOrb: THREE.Mesh;
  bulbGlow: THREE.Sprite;
  lights: {
    bulb: THREE.PointLight; cockpit: THREE.PointLight; core: THREE.PointLight; flood: THREE.SpotLight; nose: THREE.SpotLight;
    exL: THREE.PointLight; exR: THREE.PointLight; muzzle: THREE.PointLight;
  };
  floodGlow: THREE.Sprite;
}

export function buildWreck(): Wreck {
  const g = new THREE.Group();
  const T = (c: number) => toon(c);

  // ---------- Hull: skirt, walls, floors ----------
  // A wide lower hull rim: it reads as the ship's belly, and it's what creatures cling to.
  g.add(slab(shapeFrom(offsetPoly(HULL, 40)), 0.35, T(PAL.hullDark), -0.45, 0.06));
  const wallShape = shapeFrom(HULL);
  wallShape.holes.push(shapeFrom(INNER) as unknown as THREE.Path);
  g.add(slab(wallShape, WALL, T(PAL.hull), 0, 0.035));
  g.add(slab(shapeFrom(INNER), 0.02, T(PAL.floorGap), -0.02));

  // Hold floor plates in a calm checker
  for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
    const x0 = 702 + col * 89.5, y0 = 498 + row * 92;
    const odd = (row + col) % 2 === 1;
    const p = boxPx(x0 + 2, y0 + 2, x0 + 87, y0 + 89, 0.06, T(odd ? 0x77726a : PAL.floor));
    g.add(p);
  }
  g.add(slab(shapeFrom(offsetPoly(COCKPIT_FLOOR.map((v, i) => (i % 2 && v > 480 ? 480 : v)), -3)), 0.06, T(PAL.floor), 0));

  // Door posts and a hazard strip at the bulkhead
  g.add(boxPx(842, 474, 856, 504, 1.25, T(PAL.hullAlt)));
  g.add(boxPx(904, 474, 918, 504, 1.25, T(PAL.hullAlt)));
  g.add(boxPx(856, 483, 904, 495, 0.02, T(PAL.hazard), 0.06));

  // Two hull patches and the hatch
  g.add(boxPx(1080, 556, 1108, 660, 0.82, T(PAL.hullAlt), 0.04));
  g.add(boxPx(660, 690, 688, 786, 0.8, T(PAL.hullAlt), 0.04));
  g.add(boxPx(662, 604, 680, 700, 0.9, T(PAL.hullDark), 0.02));
  // ---------- Cockpit ----------
  g.add(boxPx(824, 256, 936, 292, 0.72, T(PAL.metalDark)));
  const screens: [number, number][] = [[852, PAL.screen], [880, PAL.screenWarm], [908, PAL.screen]];
  for (const [x, c] of screens) {
    const s = boxPx(x - 11, 262, x + 11, 276, 0.03, lit(c), 0.72);
    s.rotation.x = -0.3;
    g.add(s);
    const gl = glow(c, 0.9, 0.7); gl.position.set(X(x), 0.85, Z(268)); g.add(gl);
  }
  // Windscreen: a low glass lip along the nose
  const glass = slab(shapeFrom([812, 252, 852, 218, 880, 208, 908, 218, 948, 252, 932, 262, 880, 250, 828, 262]), 0.08, toon(PAL.glass, 0x223344), WALL - 0.02);
  g.add(glass);
  g.add(boxPx(864, 292, 896, 304, 0.78, T(PAL.metal)));
  g.add(mesh(new THREE.CylinderGeometry(0.52, 0.48, 0.42, 20), T(PAL.seat), X(880), 0.21, Z(342)));
  g.add(boxPx(852, 360, 908, 380, 0.95, T(PAL.seat)));
  g.add(mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.44, 16), T(PAL.seat), X(814), 0.22, Z(438)));
  g.add(boxPx(790, 382, 834, 410, 0.82, T(PAL.metalDark)));
  g.add(boxPx(798, 388, 826, 402, 0.02, lit(PAL.screen), 0.82));
  const sg = glow(PAL.screen, 0.8, 0.6); sg.position.set(X(812), 0.9, Z(395)); g.add(sg);
  // ---------- Hold ----------
  // The power line (Core to cockpit), part sockets and one part: the Gun Oil can
  g.add(boxPx(872, 300, 888, 716, 0.09, T(PAL.metalDark), 0.06));
  g.add(boxPx(877, 304, 883, 712, 0.01, T(PAL.pipe), 0.15));
  for (const y of SHIP.sockets) g.add(boxPx(858, y - 22, 902, y + 22, 0.24, T(PAL.metalDark), 0.06));
  const oilCan = new THREE.Group();
  oilCan.position.set(X(880), 0, Z(656));
  oilCan.userData.y = 0;
  oilCan.add(mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.26, 14), T(PAL.hazard), -0.04, 0.43, 0));
  const spout = mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.26, 6), T(PAL.hazard), 0.2, 0.58, -0.12);
  spout.rotation.z = -0.9;
  oilCan.add(spout);
  g.add(oilCan);

  // The Core
  g.add(mesh(new THREE.CylinderGeometry(0.98, 1.06, 0.3, 32), T(PAL.metalDark), X(880), 0.2, Z(772)));
  g.add(mesh(new THREE.CylinderGeometry(0.8, 0.84, 0.24, 32), T(PAL.metal), X(880), 0.46, Z(772)));
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 6), T(PAL.metal), X(880) + Math.cos(a) * 0.7, 0.95, Z(772) + Math.sin(a) * 0.7));
  }
  const ring = mesh(new THREE.TorusGeometry(0.7, 0.05, 6, 32), T(PAL.metal), X(880), 1.38, Z(772));
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  const coreOrb = mesh(new THREE.SphereGeometry(0.5, 24, 18), lit(PAL.core), X(880), 0.92, Z(772));
  coreOrb.castShadow = false;
  g.add(coreOrb);
  const coreGlow = glow(PAL.core, 3.4, 0.85); coreGlow.position.set(X(880), 0.95, Z(772)); g.add(coreGlow);

  // Engine crank and gauge
  g.add(boxPx(708, 768, 770, 836, 0.5, T(PAL.metalDark)));
  const crankWheel = new THREE.Group();
  crankWheel.position.set(X(CRANK.x), 0.62, Z(CRANK.y));
  const wheel = mesh(new THREE.TorusGeometry(0.42, 0.06, 8, 24), T(PAL.metal));
  wheel.rotation.x = Math.PI / 2;
  crankWheel.add(wheel);
  for (let i = 0; i < 3; i++) {
    const sp = mesh(new THREE.BoxGeometry(0.84, 0.05, 0.06), T(PAL.metal));
    sp.rotation.y = i * Math.PI / 3;
    crankWheel.add(sp);
  }
  crankWheel.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 8), T(PAL.seat), 0.42, 0.15, 0));
  g.add(crankWheel);
  g.add(mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.9, 8), T(PAL.metalDark), X(GAUGE.x), 0.45, Z(GAUGE.y)));
  const dial = mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.08, 24), T(PAL.trim), X(GAUGE.x), 0.94, Z(GAUGE.y));
  dial.rotation.x = 0.5;
  g.add(dial);
  const needle = new THREE.Group();
  needle.position.set(X(GAUGE.x), 0.99, Z(GAUGE.y) + 0.03);
  needle.rotation.x = 0.5;
  needle.add(mesh(new THREE.BoxGeometry(0.04, 0.02, 0.32), T(PAL.rug), 0, 0, -0.14));
  g.add(needle);

  // Rug, two crates, a bunk
  g.add(boxPx(722, 690, 838, 766, 0.02, T(PAL.rug), 0.06));
  g.add(boxPx(732, 708, 828, 716, 0.005, T(PAL.rugAlt), 0.08));
  g.add(boxPx(732, 738, 828, 746, 0.005, T(PAL.rugAlt), 0.08));
  const crate = (x0: number, y0: number, x1: number, y1: number, h: number, rot = 0) => {
    const c = boxPx(x0, y0, x1, y1, h, T(PAL.crate), 0.06);
    c.rotation.y = rot;
    g.add(c);
    const lid = boxPx(x0 + 4, y0 + 4, x1 - 4, y1 - 4, 0.03, T(PAL.crateDark), 0.06 + h);
    lid.rotation.y = rot;
    g.add(lid);
  };
  crate(988, 548, 1052, 612, 0.9);
  crate(988, 620, 1052, 684, 0.75);
  g.add(boxPx(996, 740, 1056, 860, 0.38, T(PAL.metalDark), 0.06));
  g.add(boxPx(1000, 770, 1052, 856, 0.12, T(PAL.rugAlt), 0.44));
  g.add(boxPx(1004, 748, 1048, 770, 0.14, T(PAL.mug), 0.44));
  const blanket = boxPx(1000, 796, 1052, 840, 0.06, T(PAL.rug), 0.54);
  blanket.rotation.z = 0.04;
  g.add(blanket);

  // Hanging bulb on a wire strung between two poles
  for (const x of [704, 1056]) g.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 6), T(PAL.metalDark), X(x), WALL + 0.55, Z(552)));
  const wire = new THREE.CatmullRomCurve3([
    new THREE.Vector3(X(704), 2.08, Z(552)), new THREE.Vector3(X(792), 1.86, Z(552)), new THREE.Vector3(X(880), 1.8, Z(552)),
    new THREE.Vector3(X(968), 1.86, Z(552)), new THREE.Vector3(X(1056), 2.08, Z(552)),
  ]);
  g.add(mesh(new THREE.TubeGeometry(wire, 30, 0.018, 5), T(PAL.cable)));
  g.add(mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.12, 8), T(PAL.metalDark), X(880), 1.73, Z(552)));
  const bulbMesh = mesh(new THREE.SphereGeometry(0.11, 12, 10), lit(0xffe2b0), X(880), 1.6, Z(552));
  bulbMesh.castShadow = false;
  g.add(bulbMesh);
  const bulbGlow = glow(0xffc070, 1.4, 0.9); bulbGlow.position.set(X(880), 1.6, Z(552)); g.add(bulbGlow);

  // ---------- Outside ----------
  // Engines
  g.add(boxPx(736, 866, 824, 922, 0.7, T(PAL.metalDark), -0.1));
  g.add(boxPx(948, 866, 1016, 914, 0.6, T(PAL.hullAlt), -0.1));
  const flames: THREE.Object3D[] = [];
  for (const [i, n] of SHIP.nozzles.entries()) {
    const rad = i === 0 ? 0.36 : 0.26;
    const noz = mesh(new THREE.CylinderGeometry(rad, rad * 1.3, 0.45, 16, 1, true), T(PAL.metalDark), X(n.x), 0.3, Z(n.y) + 0.2);
    noz.rotation.x = Math.PI / 2;
    g.add(noz);
    const f = new THREE.Group();
    f.position.set(X(n.x), 0.3, Z(n.y) + 0.4);
    const outer = new THREE.Mesh(new THREE.ConeGeometry(rad * 1.1, 1.5, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    outer.rotation.x = -Math.PI / 2; outer.position.z = 0.75;
    const inner = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.55, 0.9, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
    inner.rotation.x = -Math.PI / 2; inner.position.z = 0.45;
    f.add(outer, inner);
    const fg = glow(0xff8a3a, 2.2, 0.7); fg.position.z = 0.4; f.add(fg);
    onLayer1(f);
    g.add(f);
    flames.push(f);
  }

  // Gun turret on the nose
  const gunBase = mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.36, 18), T(PAL.metal), X(SHIP.gun.x), WALL + 0.18, Z(SHIP.gun.y));
  g.add(gunBase);
  const gunYaw = new THREE.Group();
  gunYaw.position.set(X(SHIP.gun.x), WALL + 0.45, Z(SHIP.gun.y));
  gunYaw.add(mesh(new THREE.SphereGeometry(0.3, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), T(PAL.metalDark)));
  gunYaw.add(mesh(new THREE.BoxGeometry(0.16, 0.16, 1.15), T(PAL.metalDark), 0, 0.12, 0.6));
  gunYaw.add(mesh(new THREE.BoxGeometry(0.24, 0.24, 0.2), T(PAL.metal), 0, 0.12, 1.12));
  g.add(gunYaw);

  // Floodlight on the cockpit's right wall
  g.add(boxPx(996, 288, 1026, 318, 0.3, T(PAL.metal), WALL));
  const lens = mesh(new THREE.CircleGeometry(0.12, 16), lit(0xfff0d0), X(1027), WALL + 0.15, Z(303));
  lens.rotation.y = Math.PI / 2;
  lens.castShadow = false;
  g.add(lens);
  const floodGlow = glow(0xfff0d0, 1.1, 0.8); floodGlow.position.set(X(1030), WALL + 0.15, Z(303)); g.add(floodGlow);

  // A cargo pod drifting ahead
  const pod = new THREE.Group();
  const podBody = mesh(new THREE.CapsuleGeometry(0.42, 0.9, 6, 16), T(PAL.pod));
  podBody.rotation.z = Math.PI / 2;
  pod.add(podBody);
  for (const s of [-0.3, 0.3]) {
    const band = mesh(new THREE.TorusGeometry(0.43, 0.05, 6, 20), T(shade(PAL.pod, 0.6)), s, 0, 0);
    band.rotation.y = Math.PI / 2;
    pod.add(band);
  }
  g.add(pod);

  // ---------- Lights ----------
  const bulb = new THREE.PointLight(0xffc070, 16, 0, 2);
  bulb.position.set(X(880), 1.55, Z(552));
  bulb.castShadow = true;
  bulb.shadow.mapSize.set(2048, 2048);
  bulb.shadow.bias = -0.002;
  const cockpit = new THREE.PointLight(0xffd49a, 7, 0, 2);
  cockpit.position.set(X(880), 1.9, Z(392));
  const core = new THREE.PointLight(0x6ff2ff, 6, 0, 2);
  core.position.set(X(880), 1.1, Z(772));
  const flood = new THREE.SpotLight(0xfff0d0, 60, 0, 0.5, 0.45, 2);
  flood.position.set(X(1030), WALL + 0.15, Z(303));
  flood.target.position.set(X(1220), -0.4, Z(200));
  flood.castShadow = true;
  flood.shadow.mapSize.set(2048, 2048);
  flood.shadow.bias = -0.002;
  const nose = new THREE.SpotLight(0xfff3dc, 70, 0, 0.42, 0.5, 2);
  nose.position.set(X(880), WALL + 0.4, Z(150));
  nose.target.position.set(X(960), -0.6, Z(40));
  const exL = new THREE.PointLight(0xff8a3a, 5, 0, 2); exL.position.set(X(780), 0.4, Z(926) + 1.0);
  const exR = new THREE.PointLight(0xff8a3a, 3.5, 0, 2); exR.position.set(X(982), 0.4, Z(918) + 0.9);
  const muzzle = new THREE.PointLight(0xffd27a, 0, 0, 2);
  g.add(bulb, cockpit, core, flood, flood.target, nose, nose.target, exL, exR, muzzle);

  // ---------- Glows on the spine ----------
  const railDot = glow(0xb8fbff, 1.1, 0); railDot.position.set(X(880), 0.25, Z(SHIP.railBottom)); g.add(railDot);
  const socketGlows = SHIP.sockets.map((y) => { const s = glow(PAL.core, 1.6, 0); s.position.set(X(880), 0.4, Z(y)); g.add(s); return s; });

  return {
    group: g, oilCan, gunYaw, crankWheel, needle, pod, flames, railDot, socketGlows, coreGlow, coreOrb, bulbGlow, floodGlow,
    lights: { bulb, cockpit, core, flood, nose, exL, exR, muzzle },
  };
}
