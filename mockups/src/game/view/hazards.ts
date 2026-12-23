// Hazards across the route (rules v2, WORLD FRAME; in the view's world group), each built from
// parts by its `look` seed and painted for the biome:
// - rocks: lumpy tumbling boulders (with glowing seams in the ember drift)
// - debris: bent plates, girders and pipe lengths in a line sliding sideways; the one gap is
//   marked with two soft green gate lights, so the Helm can read where to go
// - mines: round shells with stubby studs and a light: a slow amber wink asleep, then a fast red
//   blink and a warning ring once armed (they drift at you)
// - ice: faceted pale slabs that crack into shards when you come near
// - meteor: a dark rock with molten cracks, a fiery tail streaming behind it and embers; before it
//   reaches the lane a red warning streak runs ahead of it along its path
// Each field's intended way through (`system.fields`) is marked by two small buoy lights at the
// gap's edges (red and green, softly blinking), sliding with a debris line: only the field
// you're coming up to gets them, the rest stay unmarked.
// Telegraphs and hits are effects in index.ts (near-miss streaks, hit flash, bursts).
import * as THREE from "three";
import { glow, mesh, onLayer1, PAL, toon } from "../../three/kit";
import type { GameState, Hazard } from "../sim/types.ts";
import { type BiomeLook, biomeLook, rng } from "./biomes";
import type { Fx } from "./fx";
import { rock } from "./rock";
import { SHIP_BOX } from "./ship";
import { Keyed, P, additive, clamp, damp } from "./common";

let tailTex: THREE.Texture | null = null;
/** A soft streak: bright at v = 1 (the head end), fading along and across. */
function tailTexture() {
  if (tailTex) return tailTex;
  const c = document.createElement("canvas");
  c.width = 64; c.height = 256;
  const g = c.getContext("2d")!;
  const img = g.createImageData(64, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 64; x++) {
    const along = 1 - y / 255;
    const across = 1 - Math.abs(x / 31.5 - 1);
    const a = Math.pow(Math.max(0, across), 1.2 + (1 - along) * 2.5) * Math.pow(along, 1.4);
    const i = (y * 64 + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
    img.data[i + 3] = Math.round(a * 255);
  }
  g.putImageData(img, 0, 0);
  tailTex = new THREE.CanvasTexture(c);
  return tailTex;
}

const geoCache = new Map<string, THREE.BufferGeometry>();
function lumpy(seed: number, detail = 1) {
  const key = `l${seed % 12}|${detail}`;
  let g = geoCache.get(key);
  if (g) return g;
  g = new THREE.DodecahedronGeometry(1, detail);
  const r = rng(seed % 12 + 7);
  const pos = g.attributes.position;
  const bump = new Map<string, number>();
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k = `${v.x.toFixed(2)},${v.y.toFixed(2)},${v.z.toFixed(2)}`;
    if (!bump.has(k)) bump.set(k, 0.78 + r() * 0.36);
    v.multiplyScalar(bump.get(k)!);
    pos.setXYZ(i, v.x, v.y * 0.8, v.z);
  }
  g.computeVertexNormals();
  geoCache.set(key, g);
  return g;
}

let dashTex: THREE.Texture | null = null;
/** Dashes along v (repeat 6), soft across. */
function dashTexture() {
  if (dashTex) return dashTex;
  const c = document.createElement("canvas");
  c.width = 16; c.height = 64;
  const g = c.getContext("2d")!;
  for (let y = 0; y < 64; y++) for (let x = 0; x < 16; x++) {
    const a = (y % 32 < 18 ? 1 : 0) * (1 - Math.abs(x / 7.5 - 1));
    g.fillStyle = `rgba(255,255,255,${a})`; g.fillRect(x, y, 1, 1);
  }
  dashTex = new THREE.CanvasTexture(c);
  dashTex.wrapS = dashTex.wrapT = THREE.RepeatWrapping;
  dashTex.repeat.set(1, 6);
  return dashTex;
}

class HazardMesh {
  root = new THREE.Group();
  body = new THREE.Group();
  private light: THREE.MeshBasicMaterial | null = null;
  private lightGlow: THREE.Sprite | null = null;
  private warn: THREE.Mesh | null = null;
  private born = 0;
  private age = 0;
  private trail: THREE.Group | null = null;
  private streak: THREE.Mesh | null = null;
  private spinAxis: THREE.Vector3;
  /** Meteors: where embers fell off this frame (the view's fx drops them). */
  embers: { x: number; y: number }[] = [];
  constructor(public h: Hazard, look: BiomeLook) {
    const r = rng(h.look);
    const R = h.r / 50;
    this.spinAxis = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
    const b = this.body;
    switch (h.kind) {
      case "rocks": {
        const m = mesh(lumpy(h.look), rock(look.rock[Math.floor(r() * look.rock.length)], { size: 4.5, bump: 0.8, molten: look.dustKind === "ember" ? 0xff6a1a : 0 }));
        m.scale.set(R * (0.9 + r() * 0.3), R, R * (0.85 + r() * 0.3));
        b.add(m);
        // A few pebbles stuck to it, and glowing seams in the ember drift.
        for (let i = 0; i < 2 + Math.floor(r() * 3); i++) {
          const a = r() * Math.PI * 2;
          const p = mesh(lumpy(h.look + i + 1, 0), rock(look.rock[(i + 1) % look.rock.length], { size: 4.5, bump: 0.6 }), Math.cos(a) * R * 0.85, R * 0.2, Math.sin(a) * R * 0.85);
          p.scale.setScalar(R * (0.2 + r() * 0.15));
          b.add(p);
        }
        if (look.dustKind === "frost") { const s = glow(0xffffff, R * 1.2, 0.35); s.position.y = R * 0.6; b.add(s); }
        break;
      }
      case "debris": {
        const metal = look.metal[Math.floor(r() * look.metal.length)];
        const kind = Math.floor(r() * 3);
        if (kind === 0) {
          // A bent hull plate with rivets.
          const p = mesh(new THREE.BoxGeometry(R * 2.2, 0.12, R * 1.4), toon(metal));
          p.rotation.z = 0.3; b.add(p);
          const q = mesh(new THREE.BoxGeometry(R * 1.2, 0.1, R * 1.3), toon(metal), R * 1.2, 0.25, 0);
          q.rotation.z = -0.5; b.add(q);
          b.add(mesh(new THREE.BoxGeometry(R * 2.2, 0.13, 0.12), toon(0xd8a040), 0, 0.02, R * 0.3).rotateZ(0.3));
        } else if (kind === 1) {
          // A girder: two rails and cross braces.
          for (const sd of [-1, 1]) b.add(mesh(new THREE.BoxGeometry(R * 2.8, 0.12, 0.12), toon(metal), 0, 0, sd * R * 0.35));
          for (let i = -2; i <= 2; i++) { const br = mesh(new THREE.BoxGeometry(0.08, 0.1, R * 0.9), toon(metal), i * R * 0.6, 0, 0); br.rotation.y = i % 2 ? 0.6 : -0.6; b.add(br); }
          b.rotation.y = r() * 3;
        } else {
          // A pipe length with a flange and a torn end.
          const pipe = mesh(new THREE.CylinderGeometry(R * 0.4, R * 0.4, R * 2.6, 10), toon(metal));
          pipe.rotation.z = Math.PI / 2; b.add(pipe);
          b.add(mesh(new THREE.TorusGeometry(R * 0.45, 0.08, 6, 14), toon(0xb8643a), R * 1.2, 0, 0).rotateY(Math.PI / 2));
        }
        b.rotation.y = r() * Math.PI * 2;
        break;
      }
      case "mines": {
        b.add(mesh(new THREE.SphereGeometry(R * 0.9, 18, 12), toon(look.mine)));
        b.add(mesh(new THREE.TorusGeometry(R * 0.92, 0.06, 6, 24), toon(0xd8a040)).rotateX(Math.PI / 2));
        // Short round studs (not spikes).
        const n = 6 + Math.floor(r() * 3);
        for (let i = 0; i < n; i++) {
          const th = (i / n) * Math.PI * 2, el = (r() - 0.3) * 1.1;
          const d = new THREE.Vector3(Math.cos(th) * Math.cos(el), Math.sin(el), Math.sin(th) * Math.cos(el));
          const st = mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.2, 8), toon(0x8a8a90));
          st.position.copy(d.clone().multiplyScalar(R * 0.92));
          st.lookAt(d.clone().multiplyScalar(R * 3));
          st.rotateX(Math.PI / 2);
          b.add(st);
          const cap = mesh(new THREE.SphereGeometry(0.1, 8, 6), toon(0x8a8a90));
          cap.position.copy(d.clone().multiplyScalar(R * 0.92 + 0.12));
          b.add(cap);
        }
        this.light = new THREE.MeshBasicMaterial({ color: look.mineLight });
        const bulb = mesh(new THREE.SphereGeometry(0.16, 10, 8), this.light, 0, R * 0.92, 0);
        bulb.castShadow = false;
        b.add(bulb);
        this.lightGlow = glow(look.mineLight, 2.2, 0.6);
        this.lightGlow.position.y = R;
        b.add(this.lightGlow);
        this.warn = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 48), additive(0xff4a3a, 0)));
        this.warn.rotation.x = -Math.PI / 2;
        this.root.add(this.warn);
        break;
      }
      case "ice": {
        const g = new THREE.IcosahedronGeometry(1, 0);
        const m = new THREE.Mesh(g, new THREE.MeshToonMaterial({ color: look.ice, emissive: look.ice, emissiveIntensity: 0.15, transparent: true, opacity: 0.92 }));
        m.castShadow = true;
        m.scale.set(R * (1 + r() * 0.3), R * (h.cracked ? 0.6 : 0.42), R * (0.8 + r() * 0.3));
        m.rotation.y = r() * 3;
        b.add(m);
        const s = glow(0xe8fbff, R * 1.4, h.cracked ? 0.2 : 0.35);
        s.position.y = R * 0.3;
        b.add(s);
        if (!h.cracked) for (let i = 0; i < 3; i++) {
          // Hairline cracks that promise it'll break.
          const c = onLayer1(new THREE.Mesh(new THREE.BoxGeometry(R * (0.6 + r() * 0.6), 0.02, 0.04), additive(0xffffff, 0.8)));
          c.position.set((r() - 0.5) * R * 0.5, R * 0.43, (r() - 0.5) * R * 0.5);
          c.rotation.y = r() * 3;
          b.add(c);
        }
        break;
      }
      case "meteor": {
        // A dark rock with molten cracks and a hot glow.
        const m = mesh(lumpy(h.look, 1), rock(0x4a3a34, { size: 2.6, molten: 0xff7a20, emissive: 0xff5a1a, emissiveIntensity: 0.18 }));
        m.scale.set(R, R * 0.9, R);
        b.add(m);
        const hot = glow(0xff7a2a, R * 3.2, 0.55);
        this.root.add(hot);
        // The tail: two fiery ribbons streaming back along its path (pointing -Z of `trail`).
        this.trail = new THREE.Group();
        for (const [w, len, col, op] of [[R * 2.2, R * 9, 0xff5a1a, 0.6], [R * 1.0, R * 6, 0xffe2a0, 0.75]] as const) {
          const geo = new THREE.PlaneGeometry(w, len);
          geo.rotateX(-Math.PI / 2);
          geo.translate(0, 0, len / 2 - 0.2);
          const tm = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tailTexture(), color: col, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
          tm.layers.set(1);
          this.trail.add(tm);
        }
        this.trail.position.y = 0.3;
        this.root.add(this.trail);
        // The warning streak: a long red dashed line ahead along its path, there before it arrives.
        this.streak = onLayer1(new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1), new THREE.MeshBasicMaterial({ map: dashTexture(), color: 0xff5a3a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })));
        this.streak.geometry.rotateX(-Math.PI / 2);
        this.streak.geometry.translate(0, 0, -0.5);
        this.root.add(this.streak);
        break;
      }
    }
    // Drawn a little bigger than their hit size, so they read from the couch.
    b.scale.multiplyScalar(1.3);
    this.root.add(b);
  }
  private hit: THREE.Mesh | null = null;
  private hitK = 0;
  update(h: Hazard, s: GameState, t: number, dt: number) {
    this.h = h;
    this.born = Math.min(1, this.born + dt / 0.6);
    this.root.position.copy(P(h.x, h.y, 0.2));
    this.root.scale.setScalar(0.2 + 0.8 * this.born);
    this.age += dt;
    if (h.kind === "meteor" && this.trail && this.streak) {
      // Tail behind it, along its flight; the warning streak ahead, fading once it's on its way in.
      const yaw = Math.atan2(h.vx, h.vy);
      this.trail.rotation.y = yaw + Math.PI;
      this.trail.scale.setScalar(1 / (0.2 + 0.8 * this.born));
      const sp = Math.hypot(h.vx, h.vy) || 1, len = sp * 6 / 50;
      this.streak.rotation.y = yaw + Math.PI;
      this.streak.scale.set(1.2, 1, len / (0.2 + 0.8 * this.born));
      const warnK = clamp(1 - (this.age - 2.2) / 1.2);
      (this.streak.material as THREE.MeshBasicMaterial).opacity = warnK * (0.45 + Math.sin(t * 14) * 0.25);
      const map = (this.streak.material as THREE.MeshBasicMaterial).map!;
      map.offset.y = -t * 1.5;
      if (Math.random() < dt * 40) this.embers.push({ x: h.x, y: h.y });
    }
    // About to hit us: a red ring on it (steer off, or shoot it).
    const sp = s.ship.pos, v = s.ship.vel, dx = h.x - sp.x, dy = h.y - sp.y, rx = h.vx - v.x, ry = h.vy - v.y, rr = rx * rx + ry * ry || 1;
    const when = -(dx * rx + dy * ry) / rr, miss = Math.hypot(dx + rx * when, dy + ry * when);
    this.hitK = damp(this.hitK, when > 0 && when < 3.2 && miss < h.r + Math.min(SHIP_BOX.w, SHIP_BOX.h) * 0.5 ? 1 : 0, 8, dt);
    if (this.hitK > 0.02 && !this.hit) {
      this.hit = onLayer1(new THREE.Mesh(new THREE.RingGeometry(1, 1.14, 40), new THREE.MeshBasicMaterial({ color: 0xff4a3a, transparent: true, opacity: 0, depthWrite: false })));
      this.hit.rotation.x = -Math.PI / 2;
      this.hit.position.y = 0.6;
      this.root.add(this.hit);
    }
    if (this.hit) {
      this.hit.visible = this.hitK > 0.02;
      (this.hit.material as THREE.MeshBasicMaterial).opacity = this.hitK * (0.75 + Math.sin(t * 9) * 0.25);
      this.hit.scale.setScalar((Math.max(h.r, 34) / 50) * (1.35 + (1 - this.hitK) * 0.6) / Math.max(0.2, this.root.scale.x));
    }
    if (h.kind !== "debris") this.body.rotateOnAxis(this.spinAxis, dt * 0.3 * (h.spin || 0.5));
    else this.body.rotation.y += dt * 0.1 * h.spin;
    if (h.kind === "mines" && this.light && this.lightGlow && this.warn) {
      const rate = h.armed ? 7 : 1.1;
      const on = Math.sin(t * rate * Math.PI + h.id) > (h.armed ? 0 : 0.6);
      this.light.color.setHex(h.armed ? (on ? 0xff3a2a : 0x5a1a14) : on ? 0xffc060 : 0x5a4a2a);
      (this.lightGlow.material as THREE.SpriteMaterial).color.setHex(h.armed ? 0xff3a2a : 0xffc060);
      (this.lightGlow.material as THREE.SpriteMaterial).opacity = on ? 0.9 : 0.1;
      this.lightGlow.scale.setScalar(h.armed ? 3.2 : 1.8);
      // Armed: a red warning ring pulses out round it.
      const ph = (t * 1.6 + h.id * 0.1) % 1;
      (this.warn.material as THREE.MeshBasicMaterial).opacity = h.armed ? (1 - ph) * 0.55 : 0;
      this.warn.scale.setScalar((h.r / 50) * (1.3 + ph * 2.6));
    }
    void s;
  }
}

/** A field's way through: two buoys at the gap's edges, lit like a harbour mouth (red on the
 *  left, green on the right as you fly up the lane), blinking together. */
class Buoys {
  root = new THREE.Group();
  lights: THREE.Sprite[] = [];
  posts: THREE.Group[] = [];
  constructor() {
    for (let i = 0; i < 2; i++) {
      const col = i ? 0x63f08a : 0xff5a4a;
      const p = new THREE.Group();
      p.add(mesh(new THREE.CylinderGeometry(0.22, 0.34, 1.6, 10), toon(0x3a3a44), 0, 0.4, 0));
      for (let k = 0; k < 2; k++) p.add(mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.18, 10), toon(PAL.hazard), 0, 0.1 + k * 0.5, 0));
      const bulb = mesh(new THREE.SphereGeometry(0.26, 12, 8), new THREE.MeshBasicMaterial({ color: col }), 0, 1.35, 0);
      bulb.castShadow = false;
      p.add(bulb);
      const l = glow(col, 3.6, 0.7);
      l.position.y = 1.35;
      p.add(l);
      this.root.add(p);
      this.posts.push(p);
      this.lights.push(l);
    }
  }
}

export class HazardsView {
  group = new THREE.Group();
  private list: Keyed<HazardMesh>;
  private byId = new Map<number, Hazard>();
  private gates = new Map<number, Buoys>();
  /** Effects in the world (meteor embers), set by the main view. */
  fx: Fx | null = null;
  private look: BiomeLook = biomeLook(null);

  constructor() {
    this.list = new Keyed(this.group, (id) => new HazardMesh(this.byId.get(id)!, this.look));
  }

  update(s: GameState, t: number, dt: number) {
    const sys = s.system;
    this.group.visible = !!sys && s.phase === "system";
    if (!sys) { this.list.clear(); return; }
    this.look = biomeLook(sys.biome);
    const live = sys.hazards.filter((h) => !h.gone);
    this.byId = new Map(live.map((h) => [h.id, h]));
    this.list.sync(live.map((h) => h.id), (v, id) => v.update(this.byId.get(id)!, s, t, dt));
    // The way through the CURRENT field only (the nearest one not yet passed): one red and one
    // green buoy at the gap's edges, sliding with a debris line. Other fields stay unmarked, so
    // the sky never fills up with lights.
    const seen = new Set<number>();
    const sp = s.ship.pos, ah = sys.ahead ?? { x: 0, y: -1 };
    let cur: typeof sys.fields[number] | null = null, best = Infinity;
    for (const f of sys.fields) {
      const dx = f.gx - sp.x, dy = f.gy - sp.y;
      if (dx * ah.x + dy * ah.y < -120) continue; // behind us: passed
      const d = Math.hypot(dx, dy);
      if (d < best && d < 2600) { best = d; cur = f; }
    }
    if (cur) {
      const f = cur;
      seen.add(f.id);
      let g = this.gates.get(f.id);
      if (!g) { g = new Buoys(); this.gates.set(f.id, g); this.group.add(g.root); }
      for (let i = 0; i < 2; i++) {
        const sd = i ? 1 : -1;
        g.posts[i].position.copy(P(f.gx + f.nx * sd * f.width / 2, f.gy + f.ny * sd * f.width / 2, 0.3));
        g.posts[i].position.y += Math.sin(t * 1.4 + i * 2 + f.id) * 0.08;
        (g.lights[i].material as THREE.SpriteMaterial).opacity = (t * 0.8 + f.id * 0.13) % 1 < 0.5 ? 0.85 : 0.25;
      }
    }
    for (const [id, g] of this.gates) if (!seen.has(id)) { this.group.remove(g.root); this.gates.delete(id); }
    // Meteors shed embers.
    for (const v of this.list.map.values()) {
      for (const e of v.embers) this.fx?.burst({ x: P(e.x, e.y).x + (Math.random() - 0.5) * 0.6, y: 0.4, z: P(e.x, e.y).z + (Math.random() - 0.5) * 0.6, n: 1, color: Math.random() < 0.5 ? 0xffa040 : 0xff5a1a, speed: 0.6, size: 0.45, life: 0.9, grow: -0.6, drag: 1 });
      v.embers.length = 0;
    }
  }

  clear() { this.list.clear(); for (const g of this.gates.values()) this.group.remove(g.root); this.gates.clear(); }
}
