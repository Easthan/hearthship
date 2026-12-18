// Hazards across the route (rules v2, WORLD FRAME; in the view's world group), each built from
// parts by its `look` seed and painted for the biome:
// - rocks: lumpy tumbling boulders (with glowing seams in the ember drift)
// - debris: bent plates, girders and pipe lengths in a line sliding sideways; the one gap is
//   marked with two soft green gate lights, so the Helm can read where to go
// - mines: round shells with stubby studs and a light: a slow amber wink asleep, then a fast red
//   blink and a warning ring once armed (they drift at you)
// - ice: faceted pale slabs that crack into shards when you come near
// Telegraphs and hits are effects in index.ts (near-miss streaks, hit flash, bursts).
import * as THREE from "three";
import { glow, mesh, onLayer1, toon } from "../../three/kit";
import type { GameState, Hazard } from "../sim/types.ts";
import { type BiomeLook, biomeLook, rng } from "./biomes";
import { Keyed, P, additive, clamp } from "./common";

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

class HazardMesh {
  root = new THREE.Group();
  body = new THREE.Group();
  private light: THREE.MeshBasicMaterial | null = null;
  private lightGlow: THREE.Sprite | null = null;
  private warn: THREE.Mesh | null = null;
  private born = 0;
  private spinAxis: THREE.Vector3;
  constructor(public h: Hazard, look: BiomeLook) {
    const r = rng(h.look);
    const R = h.r / 50;
    this.spinAxis = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
    const b = this.body;
    switch (h.kind) {
      case "rocks": {
        const m = mesh(lumpy(h.look), toon(look.rock[Math.floor(r() * look.rock.length)]));
        m.scale.set(R * (0.9 + r() * 0.3), R, R * (0.85 + r() * 0.3));
        b.add(m);
        // A few pebbles stuck to it, and glowing seams in the ember drift.
        for (let i = 0; i < 2 + Math.floor(r() * 3); i++) {
          const a = r() * Math.PI * 2;
          const p = mesh(lumpy(h.look + i + 1, 0), toon(look.rock[(i + 1) % look.rock.length]), Math.cos(a) * R * 0.85, R * 0.2, Math.sin(a) * R * 0.85);
          p.scale.setScalar(R * (0.2 + r() * 0.15));
          b.add(p);
        }
        if (look.dustKind === "ember") for (let i = 0; i < 3; i++) {
          const c = onLayer1(new THREE.Mesh(new THREE.BoxGeometry(R * 0.9, 0.05, 0.08), additive(0xff8a3a, 0.9)));
          c.position.set((r() - 0.5) * R * 0.6, R * 0.72, (r() - 0.5) * R * 0.6);
          c.rotation.y = r() * 3;
          b.add(c);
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
    }
    // Drawn a little bigger than their hit size, so they read from the couch.
    b.scale.multiplyScalar(1.3);
    this.root.add(b);
  }
  update(h: Hazard, s: GameState, t: number, dt: number) {
    this.h = h;
    this.born = Math.min(1, this.born + dt / 0.6);
    this.root.position.copy(P(h.x, h.y, 0.2));
    this.root.scale.setScalar(0.2 + 0.8 * this.born);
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

/** The debris line's gap gate: two soft green lights either side of the way through. */
class Gate {
  root = new THREE.Group();
  /** Faint warning links between neighbouring pieces: the line reads as a wall, the gap as a door. */
  links: THREE.Mesh[] = [];
  a = glow(0x63f08a, 2.6, 0.7);
  b = glow(0x63f08a, 2.6, 0.7);
  band: THREE.Mesh;
  constructor() {
    this.band = onLayer1(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), additive(0x63f08a, 0.12)));
    this.band.rotation.x = -Math.PI / 2;
    this.root.add(this.a, this.b, this.band);
  }
}

export class HazardsView {
  group = new THREE.Group();
  private list: Keyed<HazardMesh>;
  private byId = new Map<number, Hazard>();
  private gates = new Map<number, Gate>();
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
    // Debris gaps: per field, the widest space between neighbours across the route.
    const fields = new Map<number, Hazard[]>();
    for (const h of live) if (h.kind === "debris") { const f = fields.get(h.field) ?? []; f.push(h); fields.set(h.field, f); }
    const nx = -sys.ahead.y, ny = sys.ahead.x;
    for (const [id, pieces] of fields) {
      if (pieces.length < 3) continue;
      const lat = (h: Hazard) => h.x * nx + h.y * ny;
      const sorted = pieces.slice().sort((a, b) => lat(a) - lat(b));
      let best = -1, bw = 0;
      for (let i = 1; i < sorted.length; i++) { const w = lat(sorted[i]) - lat(sorted[i - 1]); if (w > bw) { bw = w; best = i; } }
      if (best < 0 || bw < 300) continue;
      let g = this.gates.get(id);
      if (!g) { g = new Gate(); this.gates.set(id, g); this.group.add(g.root); }
      const a = sorted[best - 1], b = sorted[best];
      g.a.position.copy(P(a.x + nx * (a.r + 20), a.y + ny * (a.r + 20), 0.5));
      g.b.position.copy(P(b.x - nx * (b.r + 20), b.y - ny * (b.r + 20), 0.5));
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      g.band.position.copy(P(mx, my, 0.05));
      g.band.scale.set((bw - a.r - b.r) / 50, 1.4, 1);
      g.band.rotation.z = -Math.atan2(ny, nx);
      const pulse = 0.55 + Math.sin(t * 4) * 0.25;
      (g.a.material as THREE.SpriteMaterial).opacity = (g.b.material as THREE.SpriteMaterial).opacity = pulse;
      g.root.userData.seen = t;
      // Links along the wall (not across the gap).
      while (g.links.length < sorted.length - 1) {
        const m = onLayer1(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), additive(0xff8a4a, 0.16)));
        m.rotation.x = -Math.PI / 2;
        g.links.push(m); g.root.add(m);
      }
      g.links.forEach((m, i) => {
        const a2 = sorted[i], b2 = sorted[i + 1];
        m.visible = !!b2 && i + 1 !== best && Math.hypot(b2.x - a2.x, b2.y - a2.y) < 300;
        if (!m.visible) return;
        m.position.copy(P((a2.x + b2.x) / 2, (a2.y + b2.y) / 2, 0.08));
        const l = Math.hypot(b2.x - a2.x, b2.y - a2.y) / 50;
        m.scale.set(l, 0.35, 1);
        m.rotation.z = -Math.atan2(b2.y - a2.y, b2.x - a2.x);
        (m.material as THREE.MeshBasicMaterial).opacity = 0.12 + Math.sin(t * 3 + i) * 0.04;
      });
    }
    for (const [id, g] of this.gates) if (!fields.has(id) || g.root.userData.seen !== t) { this.group.remove(g.root); this.gates.delete(id); }
    void clamp;
  }

  clear() { this.list.clear(); for (const g of this.gates.values()) this.group.remove(g.root); this.gates.clear(); }
}
