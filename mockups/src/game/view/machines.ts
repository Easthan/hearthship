// The rooms' machines (sim/machines.ts): one big, simple shape in the middle of each bolted-on room, told
// apart from the couch by its silhouette. All of them stand on the same round foot with the same red
// winding handle and the same ring of light, which shows how wound up it is and runs down as it works.
import * as THREE from "three";
import { glow, lit, mesh, onLayer1, PAL, toon } from "../../three/kit";
import type { GameState, ModuleKind, Thing } from "../sim/types.ts";

const cyl = (rt: number, rb: number, h: number, seg = 20) => new THREE.CylinderGeometry(rt, rb, h, seg);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const SEGS = 16;
export const MACHINE_SCALE = 1.4;

export function machineModel(room: ModuleKind, root: THREE.Group, bits: Record<string, THREE.Object3D>, mats: Record<string, THREE.Material>) {
  const add = (o: THREE.Object3D, to: THREE.Object3D = root) => { to.add(o); return o; };
  root.scale.setScalar(MACHINE_SCALE);
  const dark = toon(PAL.metalDark), metal = toon(PAL.metal);
  add(mesh(cyl(0.54, 0.58, 0.14, 28), dark, 0, 0.07, 0));
  // The ring of light round the foot: how wound up it is, in a dark track with a pale edge, so an empty one
  // still shows. (The last to go out are at the front, where you can see them.)
  for (const [r0, r1, c, y] of [[0.56, 0.78, 0xe8d8b8, 0.012], [0.585, 0.755, 0x1c1722, 0.02]] as const) {
    const track = onLayer1(new THREE.Mesh(new THREE.RingGeometry(r0, r1, 48), new THREE.MeshBasicMaterial({ color: c })));
    track.rotation.x = -Math.PI / 2; track.position.y = y;
    add(track);
  }
  for (let i = 0; i < SEGS; i++) {
    const a = (i / SEGS) * Math.PI * 2 - Math.PI / 2, m = new THREE.MeshBasicMaterial({ color: 0x3a3428, side: THREE.DoubleSide, transparent: true, depthWrite: false });
    const seg = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.6, 0.72, 4, 1, a + 0.05, (Math.PI * 2) / SEGS - 0.1), m));
    seg.rotation.x = -Math.PI / 2; seg.position.y = 0.03;
    mats[`w${i}`] = m;
    add(seg);
  }
  // The handle, on the side.
  const crank = new THREE.Group();
  crank.position.set(0.52, 0.42, 0.12);
  add(mesh(cyl(0.07, 0.07, 0.16, 12), metal, 0, 0, 0), crank).rotation.z = Math.PI / 2;
  add(mesh(box(0.09, 0.4, 0.11), metal, 0.08, 0.13, 0), crank);
  const knob = new THREE.MeshBasicMaterial({ color: 0xd24b3a });
  mats.knob = knob;
  bits.knob = add(mesh(new THREE.SphereGeometry(0.13, 14, 10), knob, 0.15, 0.36, 0), crank);
  bits.crank = add(crank);
  const spin = new THREE.Group();
  bits.spin = spin;
  switch (room) {
    case "gunBay": {
      // A drum of shells turning on its end.
      add(mesh(cyl(0.4, 0.44, 0.34), toon(0x4a525e), 0, 0.31, 0));
      spin.position.y = 0.48;
      add(mesh(cyl(0.36, 0.36, 0.1), dark, 0, 0.05, 0), spin);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; add(mesh(new THREE.CapsuleGeometry(0.085, 0.24, 4, 10), toon(0xe9b43a), Math.cos(a) * 0.24, 0.24, Math.sin(a) * 0.24), spin); }
      add(spin);
      break;
    }
    case "hold": {
      // A tall lift with shells riding up it.
      for (const x of [-0.24, 0.24]) add(mesh(box(0.1, 1.2, 0.34), toon(0x6e7a4a), x, 0.72, 0));
      add(mesh(box(0.66, 0.14, 0.44), toon(0x5d6b3a), 0, 1.36, 0));
      for (let i = 0; i < 3; i++) bits[`shell${i}`] = add(mesh(new THREE.CapsuleGeometry(0.11, 0.18, 4, 10), toon(0xe9b43a), 0, 0.4 + i * 0.36, 0.06));
      break;
    }
    case "hatchBay": {
      // A winch: a drum of rope lying between two posts.
      for (const x of [-0.36, 0.36]) add(mesh(box(0.1, 0.72, 0.42), toon(PAL.hazard), x, 0.48, 0));
      spin.position.y = 0.58;
      const drum = add(mesh(cyl(0.24, 0.24, 0.6), toon(0xc9a878)), spin); drum.rotation.z = Math.PI / 2;
      for (const x of [-0.18, 0, 0.18]) { const r = add(mesh(new THREE.TorusGeometry(0.25, 0.035, 6, 20), toon(0x9a7a4c), x, 0, 0), spin); r.rotation.y = Math.PI / 2; }
      const mark = add(mesh(box(0.62, 0.07, 0.07), toon(0x7d5530), 0, 0.27, 0), spin); mark.castShadow = false;
      add(spin);
      break;
    }
    case "deck": {
      // The mender: a round lantern of a robot with a wrench on top.
      add(mesh(new THREE.SphereGeometry(0.4, 22, 16), toon(0x3f9a8c), 0, 0.52, 0));
      const eye = new THREE.MeshBasicMaterial({ color: 0xfff4c8 });
      mats.eye = eye;
      add(mesh(cyl(0.17, 0.17, 0.08), dark, 0, 0.56, 0.37)).rotation.x = Math.PI / 2;
      const e = add(mesh(cyl(0.12, 0.12, 0.1), eye, 0, 0.56, 0.38)); e.rotation.x = Math.PI / 2; e.castShadow = false;
      spin.position.y = 0.94;
      add(mesh(box(0.56, 0.08, 0.12), metal, 0, 0.04, 0), spin);
      for (const x of [-0.32, 0.32]) { const o = add(mesh(new THREE.TorusGeometry(0.11, 0.05, 6, 14, Math.PI * 1.5), metal, x, 0.04, 0), spin); o.rotation.set(Math.PI / 2, 0, x > 0 ? -Math.PI * 0.75 : Math.PI * 0.25); }
      add(spin);
      break;
    }
    case "engine": {
      // Two fat pistons and a flywheel.
      add(mesh(box(0.84, 0.3, 0.56), toon(0x4a4f5a), 0, 0.29, 0));
      for (const [i, x] of [-0.22, 0.22].entries()) {
        add(mesh(cyl(0.17, 0.17, 0.3), toon(0xd2693c), x, 0.55, -0.06));
        const p = new THREE.Group(); p.position.set(x, 0.72, -0.06);
        add(mesh(cyl(0.06, 0.06, 0.3, 10), metal, 0, 0, 0), p); add(mesh(cyl(0.15, 0.15, 0.1), metal, 0, 0.18, 0), p);
        bits[`piston${i}`] = add(p);
      }
      spin.position.set(0, 0.36, 0.33);
      add(mesh(new THREE.TorusGeometry(0.21, 0.05, 8, 22), toon(0xe9b43a)), spin);
      for (let i = 0; i < 2; i++) add(mesh(box(0.4, 0.05, 0.04), metal), spin).rotation.z = i * Math.PI / 2;
      add(spin);
      break;
    }
    case "lounge": {
      // A pot-bellied stove with a pot on it.
      add(mesh(new THREE.SphereGeometry(0.42, 22, 16), toon(0x4a3e44), 0, 0.46, 0)).scale.y = 0.85;
      const fire = new THREE.MeshBasicMaterial({ color: 0xffa040 });
      mats.fire = fire;
      const mouth = add(mesh(cyl(0.24, 0.24, 0.06), fire, 0, 0.42, 0.4)); mouth.rotation.x = Math.PI / 2; mouth.castShadow = false;
      add(mesh(cyl(0.29, 0.25, 0.26), toon(0xd24b62), 0, 0.93, 0));
      const lid = new THREE.Group(); lid.position.y = 1.07;
      add(mesh(cyl(0.3, 0.31, 0.05), toon(PAL.trim)), lid); add(mesh(new THREE.SphereGeometry(0.06, 10, 8), dark, 0, 0.07, 0), lid);
      bits.lid = add(lid);
      const warm = glow(0xffa040, 1.6, 0); warm.position.set(0, 0.45, 0.5);
      bits.warm = add(warm);
      break;
    }
    case "mast": {
      // A big searchlight that sweeps round.
      add(mesh(cyl(0.12, 0.2, 0.5), metal, 0, 0.38, 0));
      spin.position.y = 0.86;
      const can = add(mesh(cyl(0.36, 0.22, 0.46), toon(0x3f8a86), 0, 0, 0.06), spin); can.rotation.x = Math.PI / 2;
      const lens = lit(0xfff4c8);
      mats.lens = lens;
      const l = add(mesh(cyl(0.3, 0.3, 0.04), lens, 0, 0, 0.3), spin); l.rotation.x = Math.PI / 2; l.castShadow = false;
      const halo = glow(0xfff0b0, 1.8, 0); halo.position.z = 0.5;
      bits.halo = add(halo, spin);
      // Its beam, out over the hull at the moths.
      const g = new THREE.BufferGeometry(), at: number[] = [], col: number[] = [], ix: number[] = [], N = 14, M = 8;
      for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
        const u = (i / N) * 2 - 1, v = j / M, w = Math.cos((u * Math.PI) / 2) ** 2 * (1 - v) ** 1.3;
        at.push(u * (0.32 + v * 2.6), 0, 0.32 + v * 13); col.push(w, w * 0.92, w * 0.66);
        if (i && j) { const q = j * (N + 1) + i; ix.push(q, q - 1, q - N - 2, q, q - N - 2, q - N - 1); }
      }
      g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(ix);
      const bm = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      mats.beam = bm;
      const beam = onLayer1(new THREE.Mesh(g, bm)); beam.frustumCulled = false; beam.castShadow = false;
      add(beam, spin);
      add(spin);
      break;
    }
  }
}

const hex = (m: THREE.Material | undefined, c: number) => (m as THREE.MeshBasicMaterial | undefined)?.color.setHex(c);
const fade = (o: THREE.Object3D | undefined, v: number) => { if (o) ((o as THREE.Sprite).material as THREE.SpriteMaterial).opacity = v; };

export function animateMachine(th: Thing, b: Record<string, THREE.Object3D>, m: Record<string, THREE.Material>, t: number, dt: number, s: GameState) {
  const flying = s.phase === "system";
  const on = th.load > 0 && flying && !th.shorted, low = th.load < 0.25, wound = th.user !== null || th.arm !== null;
  const n = Math.ceil(th.load * SEGS);
  for (let i = 0; i < SEGS; i++) { hex(m[`w${i}`], i < n ? (low ? 0xff9a3c : 0x8ff0a4) : 0x2a2420); m[`w${i}`].opacity = i < n ? 1 : 0; }
  // The handle: turning while it's wound; upright while it runs; hanging down, its knob pulsing, once it has stopped.
  const out = flying && th.load <= 0 && !wound, k = out ? 0.5 + 0.5 * Math.sin(t * 5) : 0;
  if (wound && flying) b.crank.rotation.x += dt * 10;
  else { const to = out ? 2.2 : 0, r = b.crank.rotation; r.x = Math.atan2(Math.sin(r.x), Math.cos(r.x)); r.x += (to - r.x) * Math.min(1, dt * 6); }
  hex(m.knob, k > 0.5 ? 0xffd24a : 0xd24b3a); b.knob.scale.setScalar(out ? 1.35 + k * 0.45 : 1);
  const go = on ? 1 : 0;
  switch (th.room) {
    case "gunBay": b.spin.rotation.y += dt * 2.4 * go; break;
    case "hatchBay": b.spin.rotation.x += dt * 2.4 * go; break;
    case "deck": b.spin.rotation.y += dt * 3 * go; hex(m.eye, on ? 0xfff4c8 : 0x3a3428); break;
    case "hold": for (let i = 0; i < 3; i++) if (on) b[`shell${i}`].position.y = 0.3 + ((t * 0.5 + i / 3) % 1) * 0.95; break;
    case "engine": b.spin.rotation.z += dt * 7 * go; for (let i = 0; i < 2; i++) b[`piston${i}`].position.y = 0.72 + (on ? Math.sin(t * 7 + i * Math.PI) * 0.1 : -0.08); break;
    case "lounge": hex(m.fire, on ? 0xffa040 : 0x2a2026); fade(b.warm, on ? 0.55 + Math.sin(t * 11) * 0.08 : 0); b.lid.position.y = 1.07 + (on ? Math.max(0, Math.sin(t * 13)) * 0.04 : 0); break;
    case "mast": {
      // At the nearest of the little moths, or the side they're coming from; else it looks about.
      let a: number | null = null, near = 900;
      for (const e of s.enemies) if (e.wave !== undefined && e.hp > 0) { const d = Math.hypot(e.x - s.ship.pos.x, e.y - s.ship.pos.y); if (d < near) { near = d; a = Math.atan2(e.y - s.ship.pos.y, e.x - s.ship.pos.x); } }
      if (a === null) a = s.system?.waves.find((w) => w.state === "warn" || w.state === "on")?.dirs[0] ?? null;
      const r = b.spin.rotation;
      if (on && a !== null) { const d = Math.PI / 2 - a - r.y; r.y += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 4); } else r.y += dt * 0.5 * go;
      m.beam.opacity += ((on && a !== null ? 0.6 : 0) - m.beam.opacity) * Math.min(1, dt * 5);
      hex(m.lens, on ? 0xfff4c8 : 0x4a4a48); fade(b.halo, on ? 0.7 : 0); break;
    }
    default: break;
  }
}
