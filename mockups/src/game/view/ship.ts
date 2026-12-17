// The ship, drawn from the state: the wreck (three/wreck.ts) plus everything the sim placed on it,
// and every station animated from what the crew is doing.
import * as THREE from "three";
import { glow, onLayer1 } from "../../three/kit";
import { buildWreck, Wreck } from "../../three/wreck";
import { PARTS } from "../sim/parts.ts";
import type { PartId } from "../sim/parts.ts";
import { HULL, PART_SLOTS, SOCKETS, offsetPoly } from "../sim/layout.ts";
import { T } from "../sim/tuning.ts";
import { SOCKET_IDS } from "../sim/types.ts";
import type { GameState, SocketId, StationId } from "../sim/types.ts";
import { NO_BREAK } from "./breakup";
import { P, Keyed, clamp, damp, noise1, X, Z } from "./common";
import { CellMesh, HatchDoor, carriedItem, partModel, partPedestal, patchBin, snackShelf, socketPedestal, SocketFurniture } from "./props";

const HOT_STATIONS: StationId[] = ["helm", "gun", "crank", "core", "lever", "ammo", "crates", "hatch", "patches", "snacks"];

/** Where each part slot's pedestal is and how tall. */
const SLOT_FURN = [
  { w: 30, d: 12, h: 0.36 }, // between the two line sockets
  { w: 38, d: 24, h: 0.5 }, // behind the helm seat
  { w: 26, d: 10, h: 0.8 }, // on top of the jump drive
];

interface PartView { root: THREE.Group; model: THREE.Group; id: PartId; pop: number; lit: number; halo: THREE.Sprite; fly: { from: THREE.Vector3; t: number } | null; base: number }

/** Parts on the line are drawn big enough to read from the couch. */
const PART_SCALE = 1.55;

export class ShipView {
  /** Pivot at the ship's center (for the fork's turn and a gentle bank). */
  root = new THREE.Group();
  /** Children use world coordinates (X(px), Z(py)). */
  inner = new THREE.Group();
  w: Wreck;
  private sockets = {} as Record<SocketId, SocketFurniture>;
  private parts: (PartView | null)[] = [];
  private cells: CellMesh[] = [];
  private hatch = new HatchDoor();
  private hot = new Map<StationId, { ring: THREE.Mesh; halo: THREE.Sprite; k: number }>();
  private shield: THREE.Mesh;
  private shieldFlash = 0;
  private ammoLamps: THREE.MeshBasicMaterial[] = [];
  private shellTips: THREE.Object3D;
  private crateStack: THREE.Group[] = [];
  private darks: Record<"cockpit" | "hold", THREE.Mesh>;
  private floorItems: Keyed<{ root: THREE.Object3D }>;
  private needle = 0.1;
  private gunYaw = -Math.PI / 2;
  /** 0..1 flare on the jump drive when a surge lands. */
  flare = 0;
  /** Extra engine flame (launch catch, jump). */
  boost = 0;
  /** Parts just bought, flying from the shelf onto the line: slot -> where they start (world). */
  private incoming = new Map<number, THREE.Vector3>();
  /** While the ship breaks up (breakup.ts moves the parts and cells), leave them alone. */
  frozen = false;
  /** Called when a bought part lands on its slot (for the pop). */
  onLand: (at: THREE.Vector3) => void = () => undefined;

  constructor() {
    this.root.position.copy(P(880, 540));
    this.inner.position.copy(P(880, 540)).negate();
    this.root.add(this.inner);
    const w = this.w = buildWreck();
    this.inner.add(w.group);
    w.oilCan.visible = false;
    w.pod.visible = false;
    for (const g of w.socketGlows) g.visible = false;
    w.railDot.visible = false;
    w.lights.bulb.shadow.radius = 3;

    // Power-cell sockets: all four, each with its system's symbol.
    for (const id of SOCKET_IDS) {
      const f = socketPedestal(id, SOCKETS[id].rect);
      this.sockets[id] = f;
      this.inner.add(f.root);
    }
    // Part pedestals on the power line.
    PART_SLOTS.forEach((p, i) => {
      const f = SLOT_FURN[i] ?? SLOT_FURN[0];
      this.inner.add(partPedestal(p.x, p.y, f.w, f.d, f.h));
      this.parts.push(null);
    });
    this.inner.add(patchBin(), snackShelf(), this.hatch.root);

    // Shell tips peeking out of the open ammo crate; salvage crates stacked on the other.
    this.shellTips = new THREE.Group();
    for (let i = 0; i < 9; i++) {
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 8), new THREE.MeshToonMaterial({ color: 0xe9b43a }));
      tip.position.copy(P(1000 + (i % 3) * 20, 560 + Math.floor(i / 3) * 18, 1.04));
      this.shellTips.add(tip);
    }
    this.inner.add(this.shellTips);
    for (let i = 0; i < 4; i++) {
      const c = new THREE.Group();
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.36, 0.5), new THREE.MeshToonMaterial({ color: 0xc8924f }));
      b.castShadow = true;
      c.add(b);
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.06, 0.52), new THREE.MeshToonMaterial({ color: 0x7d5530 }));
      c.add(band);
      const k = i % 2, row = Math.floor(i / 2);
      c.position.copy(P(1006 + k * 28, 640 + (k ? 10 : 0), 0.81 + 0.18 + row * 0.38));
      c.rotation.y = (i * 0.37) % 0.4 - 0.2;
      this.crateStack.push(c);
      this.inner.add(c);
    }

    // Ammo lamps around the turret base: lit = shots left.
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * 0.15 + (i / 7) * Math.PI * 0.7;
      const m = new THREE.MeshBasicMaterial({ color: 0x63d97a });
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), m);
      d.position.set(X(880) + Math.cos(a) * 0.52, 1.24, Z(178) + Math.sin(a) * 0.52);
      this.inner.add(d);
      this.ammoLamps.push(m);
    }

    // Hot stations: a warm ring on the floor where the trouble is.
    for (const id of HOT_STATIONS) {
      const ring = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 40),
        new THREE.MeshBasicMaterial({ color: 0xffb24d, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })));
      ring.rotation.x = -Math.PI / 2;
      const halo = glow(0xffa64a, 2.2, 0);
      this.inner.add(ring, halo);
      this.hot.set(id, { ring, halo, k: 0 });
    }

    // The shield: a faint shell over the hull when Shields has a cell and is charged.
    const shape = new THREE.Shape();
    const out = offsetPoly(HULL, 26);
    for (let i = 0; i < out.length; i += 2) (i ? shape.lineTo(X(out[i]), -Z(out[i + 1])) : shape.moveTo(X(out[i]), -Z(out[i + 1])));
    this.shield = onLayer1(new THREE.Mesh(new THREE.ShapeGeometry(shape, 8),
      new THREE.MeshBasicMaterial({ color: 0x7cc8ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })));
    this.shield.rotation.x = -Math.PI / 2;
    this.shield.position.y = 1.15;
    this.inner.add(this.shield);

    // The moth's dust: a room goes dark.
    const darkMat = () => new THREE.MeshBasicMaterial({ color: 0x07060c, transparent: true, opacity: 0, depthWrite: false });
    this.darks = {
      cockpit: new THREE.Mesh(new THREE.BoxGeometry(X(990) - X(770), 0.02, Z(490) - Z(196)), darkMat()),
      hold: new THREE.Mesh(new THREE.BoxGeometry(X(1062) - X(698), 0.02, Z(868) - Z(492)), darkMat()),
    };
    this.darks.cockpit.position.copy(P(880, 343, 1.6));
    this.darks.hold.position.copy(P(880, 680, 1.6));
    for (const d of Object.values(this.darks)) { d.layers.set(1); d.renderOrder = 5; this.inner.add(d); }

    this.floorItems = new Keyed<{ root: THREE.Object3D }>(this.inner, () => { const root = new THREE.Group(); root.userData[NO_BREAK] = true; return { root }; });
  }

  /** What spins off when the ship breaks: the parts (Core end first), then the cells. */
  movers(): THREE.Object3D[] {
    const parts = this.parts.filter((p): p is PartView => !!p).map((p) => p.root);
    return [...parts, ...this.cells.map((c) => c.root).filter((r) => r.visible)];
  }

  /** A part was just bought: it flies from `from` (world) onto its slot on the line. */
  flyIn(slot: number, from: THREE.Vector3) { this.incoming.set(slot, from.clone()); }

  /** Light a part as the surge passes (active parts pop, idle ones glow dimly). */
  firePart(slot: number, active: boolean) {
    const p = this.parts[slot];
    if (!p) return;
    p.pop = active ? 1 : 0.35;
    p.lit = active ? 1 : 0.4;
  }
  partWorld(slot: number) {
    const s = PART_SLOTS[slot];
    return P(s.x, s.y, (SLOT_FURN[slot]?.h ?? 0.3) + 0.35);
  }
  shieldHit() { this.shieldFlash = 1; }

  update(s: GameState, t: number, dt: number) {
    const w = this.w, L = w.lights, ship = s.ship;
    const action = s.phase === "stop";

    // ---- parts on the line
    if (!this.frozen) PART_SLOTS.forEach((_, i) => {
      const id = s.parts[i] ?? null;
      let p = this.parts[i];
      if (p && p.id !== id) { this.inner.remove(p.root); p = this.parts[i] = null; }
      if (!p && id) {
        const root = new THREE.Group();
        root.userData[NO_BREAK] = true;
        const model = partModel(id);
        const f = SLOT_FURN[i] ?? SLOT_FURN[0];
        root.position.copy(P(PART_SLOTS[i].x, PART_SLOTS[i].y, f.h));
        const base = PART_SCALE * (PARTS[id].rarity === "legendary" ? 1.15 : 1);
        model.scale.setScalar(base);
        root.add(model);
        const halo = glow(0xb8fbff, 1.6, 0);
        halo.position.y = 0.4;
        root.add(halo);
        this.inner.add(root);
        p = this.parts[i] = { root, model, id, pop: 1, lit: 1, halo, fly: null, base };
      }
      if (!p) return;
      const from = this.incoming.get(i);
      if (from) { p.fly = { from, t: 0 }; this.incoming.delete(i); }
      const home = P(PART_SLOTS[i].x, PART_SLOTS[i].y, (SLOT_FURN[i] ?? SLOT_FURN[0]).h);
      if (p.fly) {
        // Bought: it arcs down from the shelf, spinning, and bolts onto the line with a pop.
        p.fly.t += dt / 1.1;
        const k = clamp(p.fly.t), e = k * k * (3 - 2 * k);
        p.root.position.lerpVectors(p.fly.from, home, e);
        p.root.position.y += Math.sin(k * Math.PI) * 2.5;
        p.model.scale.setScalar(p.base * (2.2 - 1.2 * e));
        p.model.rotation.set(Math.sin(k * 9) * 0.4 * (1 - k), k * 12, 0);
        (p.halo.material as THREE.SpriteMaterial).opacity = 0.9;
        p.halo.scale.setScalar(2.4);
        if (k >= 1) { p.fly = null; p.root.position.copy(home); p.pop = 1; p.lit = 1; this.onLand(this.partWorld(i)); }
        return;
      }
      p.root.position.copy(home);
      p.pop = Math.max(0, p.pop - dt * 2.5);
      p.lit = Math.max(0, p.lit - dt * 1.2);
      const k = p.pop;
      p.model.scale.setScalar(p.base * (1 + Math.sin(k * Math.PI) * 0.7));
      p.model.position.y = Math.sin(k * Math.PI) * 0.4;
      p.model.rotation.y = (p.id === "luckyRivet" ? t * 2 : Math.sin(t * 0.7 + i) * 0.15) + k * 4;
      (p.halo.material as THREE.SpriteMaterial).opacity = Math.min(1, p.lit * 1.1);
      p.halo.scale.setScalar(1.4 + p.lit * 2.4);
    });

    // ---- sockets and cells
    for (const id of SOCKET_IDS) {
      const cell = s.sockets[id].cell;
      const on = cell !== null && !s.cells[cell].dark;
      const f = this.sockets[id];
      f.lamp.color.setHex(on ? 0xb8fbff : 0x6a6660);
      (f.halo.material as THREE.SpriteMaterial).opacity = on ? 0.45 + Math.sin(t * 2.4) * 0.1 : 0;
    }
    while (this.cells.length < s.cells.length) { const c = new CellMesh(); c.root.userData[NO_BREAK] = true; this.cells.push(c); this.inner.add(c.root); }
    if (!this.frozen) s.cells.forEach((c, i) => {
      const m = this.cells[i];
      m.root.visible = c.carriedBy === null;
      m.setDark(c.dark, t + i);
      if (c.socket) m.root.position.copy(P(c.x, c.y, 0.36));
      else m.root.position.copy(P(c.x, c.y, 0.06));
    });

    // ---- floor items (dropped shells, plates, snacks)
    this.floorItems.sync(s.items.map((x) => x.id), (v, id) => {
      const it = s.items.find((x) => x.id === id)!;
      if (!v.root.children.length) { const o = carriedItem(it.kind); o.rotation.y = id; v.root.add(o); }
      v.root.position.copy(P(it.x, it.y, 0.06));
    });

    // ---- Core, crank, needle, lever, hatch, crates
    const st = s.stations;
    if (st.crank.user !== null) w.crankWheel.rotation.y += 9 * dt;
    this.needle = damp(this.needle, ship.needle, 6, dt);
    // Needle: 0 calm (left of green), green up to T.needleGreen, red at 1.
    const n = this.needle, g = T.needleGreen;
    w.needle.rotation.y = (n < g ? -0.3 + (n / g) * 0.6 : 0.3 + ((n - g) / (1 - g)) * 0.95) + Math.sin(t * 7) * 0.02;
    w.lever.rotation.z = 0.5 - st.lever.progress * 1.2;
    const ready = s.jump.full && action && s.stop?.kind !== "boss";
    (w.knob.material as THREE.MeshToonMaterial).emissiveIntensity = ready ? 0.8 + Math.sin(t * 7) * 0.2 : 0;
    (w.knobGlow.material as THREE.SpriteMaterial).opacity = ready ? 0.7 + Math.sin(t * 7) * 0.2 : 0;
    const dockWaiting = !!s.dock && s.dock.arrive >= 1;
    this.hatch.update(clamp(st.hatch.progress * 1.3 + (s.moth?.grab ? 0.25 : 0)), dockWaiting || st.hatch.hot, t);
    this.shellTips.visible = true;
    this.crateStack.forEach((c, i) => { c.visible = i < ship.crates; c.position.y = damp(c.position.y, 0.99 + Math.floor(i / 2) * 0.38, 8, dt); });
    if (st.crates.user !== null) {
      const top = this.crateStack[Math.max(0, ship.crates - 1)];
      top.rotation.z = Math.sin(t * 30) * 0.04 * st.crates.progress;
    }

    // ---- gun
    const gun = ship.gun;
    const da = Math.atan2(Math.sin(gun.yaw - this.gunYaw), Math.cos(gun.yaw - this.gunYaw));
    this.gunYaw += da * Math.min(1, dt * 20);
    w.gunYaw.rotation.y = Math.PI / 2 - this.gunYaw;
    const lit = Math.ceil((gun.ammo / gun.maxAmmo) * 8);
    this.ammoLamps.forEach((m, i) => m.color.setHex(gun.ammo === 0 ? (Math.sin(t * 8) > 0 ? 0xff4a3a : 0x2a1a18) : i < lit ? 0x63d97a : 0x22262a));

    // ---- hot stations
    for (const [id, h] of this.hot) {
      const sst = st[id];
      h.k = damp(h.k, action && sst.hot ? 1 : 0, 4, dt);
      const pulse = 0.5 + Math.sin(t * 5 + X(sst.x)) * 0.5;
      (h.ring.material as THREE.MeshBasicMaterial).opacity = h.k * (0.35 + pulse * 0.35);
      h.ring.scale.setScalar(1 + pulse * 0.08);
      h.ring.position.copy(P(sst.x, sst.y, 0.09));
      (h.halo.material as THREE.SpriteMaterial).opacity = h.k * (0.25 + pulse * 0.2);
      h.halo.position.copy(P(sst.x, sst.y, 0.9));
      if (sst.shorted) (h.ring.material as THREE.MeshBasicMaterial).opacity *= 0.5;
    }

    // ---- shield
    const shieldOn = s.sockets.shields.cell !== null && !s.cells[s.sockets.shields.cell].dark;
    this.shieldFlash = Math.max(0, this.shieldFlash - dt * 2);
    (this.shield.material as THREE.MeshBasicMaterial).opacity = (shieldOn && ship.shield >= 1 && action ? 0.06 + Math.sin(t * 2) * 0.02 : 0) + this.shieldFlash * 0.4;

    // ---- the moth's dust
    const m = s.moth;
    for (const room of ["cockpit", "hold"] as const) {
      const want = m && m.dark[room] > 0 ? (s.sockets.lamps.cell !== null ? 0.45 : 0.72) : 0;
      const mat = this.darks[room].material as THREE.MeshBasicMaterial;
      mat.opacity = damp(mat.opacity, want, 3, dt);
    }

    // ---- lights and engines
    const lampsOn = s.sockets.lamps.cell !== null && !s.cells[s.sockets.lamps.cell].dark;
    const engOn = s.sockets.engines.cell !== null && !s.cells[s.sockets.engines.cell].dark;
    const darkHold = this.darks.hold.material as THREE.MeshBasicMaterial, darkCock = this.darks.cockpit.material as THREE.MeshBasicMaterial;
    const bulb = 0.9 + noise1(t * 3, 8) * 0.1 - (noise1(t * 0.7, 2) > 0.93 ? 0.55 : 0);
    L.bulb.intensity = 8 * bulb * (1 - darkHold.opacity);
    (w.bulbGlow.material as THREE.SpriteMaterial).opacity = 0.9 * bulb;
    this.flare = Math.max(0, this.flare - dt * 1.6);
    L.cockpit.intensity = (3.6 + noise1(t * 2, 4) * 0.6 + this.flare * 16) * (1 - darkCock.opacity * 0.9);
    L.flood.intensity = lampsOn ? 70 : 38;
    L.nose.intensity = lampsOn ? 90 : 55;
    const bank = s.core.bank.length;
    const fill = clamp(bank / 12);
    const tap = st.core.user !== null ? st.core.progress : 0;
    L.core.intensity = 4 + fill * 8 + tap * 6;
    (w.coreGlow.material as THREE.SpriteMaterial).opacity = 0.5 + fill * 0.4;
    w.coreGlow.scale.setScalar(2.4 + fill * 1.8 + tap * 1.0 + Math.sin(t * 3) * 0.1 * fill);
    w.coreOrb.scale.setScalar(0.88 + fill * 0.22 + tap * 0.12);
    this.boost = Math.max(0, this.boost - dt * 0.8);
    const cruise = clamp(ship.cruise / 120);
    const flame = (s.phase === "lobby" ? 0.25 : 0.4 + cruise * 0.5) * (engOn ? 1.25 : 1) * (ship.burning ? 1.5 : 1) + this.boost * 1.5;
    w.flames.forEach((f, i) => { const k = flame * (0.85 + noise1(t * 14 + i * 9, 3) * 0.3); f.scale.set(1, 1, k); f.visible = flame > 0.05; });
    L.exL.intensity = (2 + noise1(t * 12, 1) * 2) * (0.5 + flame);
    L.exR.intensity = (1.6 + noise1(t * 12, 2) * 1.5) * (0.5 + flame);
    L.muzzle.intensity = gun.fired ? 6 : L.muzzle.intensity * 0.7;
    L.muzzle.position.set(X(880) + Math.cos(this.gunYaw) * 1.3, 1.6, Z(178) + Math.sin(this.gunYaw) * 1.3);

    // ---- the ship banks a little as the helm slides it
    this.root.rotation.z = damp(this.root.rotation.z, clamp(-ship.vx / 2500, -0.04, 0.04), 4, dt);
  }

  /** Where the gun's muzzle is (world). */
  muzzle() { return new THREE.Vector3(X(880) + Math.cos(this.gunYaw) * 1.25, 1.57, Z(178) + Math.sin(this.gunYaw) * 1.25); }
}
