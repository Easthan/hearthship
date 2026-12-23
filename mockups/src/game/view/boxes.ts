// Build breaks (rules v2, like PlateUp's night): boxes on the delivery pad (and a trader's wares),
// each showing what's inside as a small turning model above it. Offered boxes show their price as
// scrap nuts, or a gift ribbon and sparkles while free picks are left; holding the button on one
// fills a ring on the floor in the buyer's color. Whoever carries a box sees a ghost of the thing
// on the tile they face: green where it can go, red where it can't.
import * as THREE from "three";
import { glow, mesh, onLayer1, PAL, toon } from "../../three/kit";
import { tileCenter, wallSpot } from "../sim/grid.ts";
import type { PartId } from "../sim/parts.ts";
import type { Box, Crew, GameState, ModuleKind, ThingKind, ThingTrait } from "../sim/types.ts";
import { MISC, SHOP_ICONS } from "../ui/icons.ts";
import { P, damp, picture, svgTexture } from "./common";
import { wordSprite, type Fx } from "./fx";
import { FLOOR_Y, WALL_H } from "./ship";
import { previewModel, thingModel } from "./things";

const CARD = 0xc8924f, CARD_D = 0x9a6a38, TAPE = 0xe8d4a8, RIBBON = 0xff6f9a, GOLD = 0xffc83a;

/** A cardboard box with what's inside turning above it. */
export function boxModel(item: Box["item"], part: PartId | null, look = 0, trait: ThingTrait | null = null, module: ModuleKind | null = null) {
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.add(mesh(new THREE.BoxGeometry(0.62, 0.46, 0.56), toon(CARD), 0, 0.23, 0));
  body.add(mesh(new THREE.BoxGeometry(0.64, 0.05, 0.58), toon(CARD_D), 0, 0.47, 0));
  body.add(mesh(new THREE.BoxGeometry(0.12, 0.052, 0.585), toon(TAPE), 0, 0.475, 0));
  g.add(body);
  g.userData.body = body;
  const show = new THREE.Group();
  show.position.y = 0.62;
  if (item === "repair") {
    const sp = picture(svgTexture(`<svg viewBox="-50 -50 100 100">${SHOP_ICONS.repair}</svg>`, 128), 0.75);
    sp.position.y = 0.25;
    show.add(sp);
  } else if (item === "module") {
    show.add(moduleModel(module ?? "deck", look));
  } else {
    const m = previewModel(item, part, look, trait);
    // Shrink it to fit over the box (wall things are wide; parts already small).
    const k = item === "part" ? 0.55 : item === "lamp" ? 0.42 : item === "gun" || item === "hatch" ? 0.48 : 0.55;
    m.scale.setScalar(k);
    show.add(m);
  }
  g.add(show);
  g.userData.show = show;
  return g;
}

/** Scrap nuts for a price: one small nut per scrap, in rows of five (tightly packed so neighbours
 *  on the pad never run into each other). Greyed when you can't afford it. */
function priceSvg(n: number, afford: boolean) {
  const items: string[] = [];
  const rows = Math.max(1, Math.ceil(n / 5)), per = Math.min(5, Math.max(1, n));
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / 5), c = i % 5;
    items.push(`<g transform="translate(${c * 46} ${r * 50}) scale(.85)">${MISC.nut}</g>`);
  }
  const w = (per - 1) * 46 + 110, h = (rows - 1) * 50 + 120;
  return { svg: `<svg width="${w}" height="${h}" preserveAspectRatio="none" viewBox="-55 -60 ${w} ${h}"><g ${afford ? "" : 'opacity=".5" style="filter:grayscale(1)"'}>${items.reverse().join("")}</g></svg>`, w, h };
}

/** The last stretch's job earned this one: a wide gold ribbon with a star on it, a glow round its
 *  foot and the word itself, so it never looks like just another thing handed over. */
function earned() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.66, 0.475, 0.13), toon(GOLD), 0, 0.24, 0));
  g.add(mesh(new THREE.BoxGeometry(0.13, 0.475, 0.6), toon(GOLD), 0, 0.24, 0));
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i / 10) * Math.PI * 2, r = i % 2 ? 0.11 : 0.24; if (i) sh.lineTo(Math.cos(a) * r, -Math.sin(a) * r); else sh.moveTo(Math.cos(a) * r, -Math.sin(a) * r); }
  const star = mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: false }), toon(0xfff0b0), 0, 0.27, 0.3);
  star.name = "star";
  g.add(star);
  const ring = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.56, 0.7, 48), new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.9, depthWrite: false })));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.name = "ring";
  g.add(ring, glow(GOLD, 3.4, 0.55));
  const w = wordSprite("Earned!", "#ffe08a", 32);
  w.position.set(0, 0.1, 0.95);
  g.add(w);
  return g;
}

function ribbonBow() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.64, 0.465, 0.08), toon(RIBBON), 0, 0.235, 0));
  g.add(mesh(new THREE.BoxGeometry(0.08, 0.465, 0.58), toon(RIBBON), 0, 0.235, 0));
  for (const s of [-1, 1]) {
    const loop = mesh(new THREE.TorusGeometry(0.09, 0.035, 6, 14), toon(RIBBON), s * 0.09, 0.53, 0);
    loop.rotation.y = Math.PI / 2;
    loop.rotation.z = s * 0.5;
    g.add(loop);
  }
  return g;
}

class BoxView {
  root = new THREE.Group();
  model: THREE.Group;
  ribbon = ribbonBow();
  price: THREE.Sprite | null = null;
  priceKey = "";
  ring: THREE.Mesh;
  track: THREE.Mesh;
  ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide });
  lastBuy = -1;
  halo = glow(0xffe2a0, 1.6, 0);
  earned: THREE.Group | null = null;
  born = 0;
  constructor(public b: Box) {
    this.model = boxModel(b.item, b.part, b.look ?? 0, b.trait ?? null, b.module ?? null);
    this.root.add(this.model);
    (this.model.userData.body as THREE.Group).add(this.ribbon);
    this.ring = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.74, 0.92, 48, 1, Math.PI / 2, 0.001), this.ringMat));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.04;
    this.ring.renderOrder = 6;
    this.root.add(this.ring);
    this.track = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.74, 0.92, 48), new THREE.MeshBasicMaterial({ color: 0x16120e, transparent: true, opacity: 0.55, depthWrite: false })));
    this.track.rotation.x = -Math.PI / 2;
    this.track.position.y = 0.035;
    this.root.add(this.track);
    this.halo.position.y = 0.4;
    this.root.add(this.halo);
  }
}

class Ghost {
  root = new THREE.Group();
  frame: THREE.Mesh;
  key = "";
  constructor() {
    const sh = new THREE.Shape();
    const a = 0.52, w = 0.07;
    sh.moveTo(-a, -a); sh.lineTo(a, -a); sh.lineTo(a, a); sh.lineTo(-a, a); sh.closePath();
    const h = new THREE.Path();
    h.moveTo(-a + w, -a + w); h.lineTo(-a + w, a - w); h.lineTo(a - w, a - w); h.lineTo(a - w, -a + w); h.closePath();
    sh.holes.push(h);
    this.frame = onLayer1(new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: 0x63d97a, transparent: true, opacity: 0.9, depthWrite: false })));
    this.frame.rotation.x = -Math.PI / 2;
  }
}

export class BoxesView {
  group = new THREE.Group();
  private views = new Map<number, BoxView>();
  private ghosts: Ghost[] = [];
  private ghostMat = { ok: new THREE.MeshBasicMaterial({ color: 0x8ff0a4, transparent: true, opacity: 0.45, depthWrite: false }), no: new THREE.MeshBasicMaterial({ color: 0xff6a5a, transparent: true, opacity: 0.4, depthWrite: false }) };
  /** Carried boxes are drawn by the crew view; this tells it which. */
  carried = new Map<number, THREE.Group>();

  constructor(private fx: Fx) {}

  update(s: GameState, t: number, dt: number) {
    const freeLeft = s.build?.freeLeft ?? 0;
    const seen = new Set<number>();
    for (const b of s.boxes) {
      seen.add(b.id);
      let v = this.views.get(b.id);
      if (!v) {
        v = new BoxView(b);
        this.views.set(b.id, v);
        this.group.add(v.root);
        if (b.state === "offered") this.fx.burst({ x: P(b.x, b.y).x, y: 0.5, z: P(b.x, b.y).z, n: 12, color: 0xffe2a0, speed: 2, size: 0.25, life: 0.6, drag: 3 });
      }
      v.b = b;
      const carried = b.carriedBy !== null;
      v.root.visible = !carried;
      // The crew view holds carried boxes over their carrier's head (one model per box).
      if (carried && !this.carried.has(b.id)) this.carried.set(b.id, boxModel(b.item, b.part, b.look ?? 0, b.trait ?? null, b.module ?? null));
      if (carried) continue;
      v.born = Math.min(1, v.born + dt / 0.4);
      const pop = v.born < 1 ? 1 + Math.sin(v.born * Math.PI) * 0.25 : 1;
      v.root.position.copy(P(b.x, b.y, FLOOR_Y));
      v.model.scale.setScalar(pop);
      const show = v.model.userData.show as THREE.Group;
      show.rotation.y = t * 0.9 + b.id;
      show.position.y = 0.62 + Math.sin(t * 2 + b.id) * 0.05;
      const offered = b.state === "offered";
      const free = offered && (b.from === "pick" || (b.from !== "trader" && freeLeft > 0));
      v.ribbon.visible = free && !b.reward;
      if (b.reward && !v.earned) { v.earned = earned(); v.root.add(v.earned); }
      if (v.earned) {
        v.earned.visible = !!b.reward;
        const ring = v.earned.getObjectByName("ring");
        ring?.scale.setScalar(1 + Math.sin(t * 4 + b.id) * 0.07);
        if (Math.random() < dt * 5) this.fx.burst({ x: v.root.position.x + (Math.random() - 0.5) * 0.9, y: 0.5 + Math.random() * 0.7, z: v.root.position.z + (Math.random() - 0.5) * 0.7, n: 1, color: 0xffe08a, speed: 0.5, size: 0.32, life: 0.8, grow: -1 });
      }
      if (free && Math.random() < dt * 3) this.fx.burst({ x: v.root.position.x + (Math.random() - 0.5) * 0.7, y: 0.6 + Math.random() * 0.5, z: v.root.position.z + (Math.random() - 0.5) * 0.6, n: 1, color: 0xfff0b0, speed: 0.4, size: 0.28, life: 0.7, grow: -1 });
      // Price: nuts floating in front of the box (only when it costs something now).
      const showPrice = offered && !free && !b.reward && b.price > 0;
      const afford = s.ship.scrap >= b.price;
      const key = showPrice ? `${b.price}|${afford}` : "";
      if (key !== v.priceKey) {
        v.priceKey = key;
        if (v.price) { v.root.remove(v.price); v.price = null; }
        if (showPrice) {
          const { svg, w, h: ph } = priceSvg(b.price, afford);
          const sp = picture(svgTexture(svg, 256), 1, 1);
          const h = 0.42 * (ph / 120), ww = 0.42 * (w / 120);
          sp.scale.set(ww, h, 1);
          sp.position.set(0, 0.15 + (h - 0.42) / 2, 0.78);
          v.price = sp;
          v.root.add(sp);
        }
      }
      // The hold-to-buy ring, in the buyer's color.
      const buyer = s.crew.find((c) => c.buying === b.id);
      const prog = Math.round(b.buy * 40) / 40;
      if (prog !== v.lastBuy) {
        v.lastBuy = prog;
        v.ring.geometry.dispose();
        v.ring.geometry = new THREE.RingGeometry(0.74, 0.92, 48, 1, Math.PI / 2, Math.max(0.001, prog * Math.PI * 2));
      }
      v.ring.visible = v.track.visible = b.buy > 0.01;
      if (buyer) v.ringMat.color.setHex(buyer.color);
      // Someone standing at it: a soft glow so you know which one you're on.
      const near = s.crew.some((c) => c.carryBox === null && Math.hypot(c.x - b.x, c.y - b.y) < 44);
      (v.halo.material as THREE.SpriteMaterial).opacity = damp((v.halo.material as THREE.SpriteMaterial).opacity, near && offered ? 0.45 : 0, 8, dt);
    }
    for (const [id, v] of this.views) if (!seen.has(id)) { this.group.remove(v.root); this.views.delete(id); }
    for (const id of [...this.carried.keys()]) {
      const b = s.boxes.find((x) => x.id === id);
      if (!b || b.carriedBy === null) this.carried.delete(id);
    }

    // Ghosts: where each carried box would go.
    const carriers = s.crew.filter((c) => c.carryBox !== null && c.placeTile);
    while (this.ghosts.length < carriers.length) { const g = new Ghost(); this.ghosts.push(g); this.group.add(g.root, g.frame); }
    this.ghosts.forEach((g, i) => {
      const c = carriers[i];
      g.root.visible = g.frame.visible = !!c;
      if (!c) return;
      this.drawGhost(g, s, c, t);
    });
  }

  private drawGhost(g: Ghost, s: GameState, c: Crew, t: number) {
    const box = s.boxes.find((b) => b.id === c.carryBox);
    const pt = c.placeTile!;
    if (!box || box.item === "repair" || box.item === "module") { g.root.visible = g.frame.visible = false; return; }
    const kind = box.item as ThingKind;
    const key = `${kind}|${box.part}|${pt.ok}`;
    if (key !== g.key) {
      g.key = key;
      g.root.clear();
      const m = thingModel(kind, box.part).root;
      const mat = pt.ok ? this.ghostMat.ok : this.ghostMat.no;
      m.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) { me.material = mat; me.castShadow = false; } o.layers.set(1); });
      g.root.add(m);
    }
    const ctr = tileCenter(pt.tx, pt.ty);
    const wall = kind === "gun" || kind === "hatch";
    const ws = wall ? wallSpot(pt.tx, pt.ty) : null;
    g.root.position.copy(P(ctr.x, ctr.y, (wall ? WALL_H : FLOOR_Y) + 0.02 + Math.sin(t * 4) * 0.03));
    g.root.rotation.y = ws ? Math.atan2(Math.cos(ws.facing), Math.sin(ws.facing)) : 0;
    g.frame.position.copy(P(ctr.x, ctr.y, (wall && ws ? WALL_H + 0.05 : FLOOR_Y + 0.025)));
    const fm = g.frame.material as THREE.MeshBasicMaterial;
    fm.color.setHex(pt.ok ? 0x63d97a : 0xff5a4a);
    fm.opacity = 0.75 + Math.sin(t * 6) * 0.2;
  }
}

/** A little bolt-on room for a module box's preview: a rounded hull piece in the module's colour,
 *  with its tell-tale bit on top (a turret, a collar, crates, a window glow, a nozzle, a mast). */
function moduleModel(kind: ModuleKind, look: number) {
  const g = new THREE.Group();
  const col: Record<ModuleKind, number> = { deck: 0xb8bcc4, gunBay: 0x4a525e, hatchBay: 0xe9b43a, hold: 0x6e7a4a, lounge: 0xe8d8b8, engine: 0x3d424b, mast: 0x3f8a86 };
  const c = col[kind] ?? 0xb8bcc4;
  g.add(mesh(new THREE.BoxGeometry(0.9, 0.22, 0.7), toon(c), 0, 0.11, 0));
  g.add(mesh(new THREE.BoxGeometry(0.94, 0.05, 0.74), toon(PAL.metalDark), 0, 0.02, 0));
  g.add(mesh(new THREE.BoxGeometry(0.12, 0.24, 0.5), toon(PAL.hazard), -0.47, 0.12, 0));
  switch (kind) {
    case "gunBay": g.add(mesh(new THREE.SphereGeometry(0.16, 12, 8), toon(0x5a6a7a), 0.1, 0.24, 0)); g.add(mesh(new THREE.BoxGeometry(0.06, 0.06, 0.4), toon(PAL.metalDark), 0.1, 0.3, 0.2)); break;
    case "hatchBay": g.add(mesh(new THREE.TorusGeometry(0.16, 0.05, 6, 16), toon(PAL.hazard), 0.1, 0.24, 0).rotateX(Math.PI / 2)); break;
    case "hold": for (let i = 0; i < 2; i++) g.add(mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), toon(0xb88247), -0.05 + i * 0.28, 0.32, 0)); break;
    case "lounge": { const w = glow(0xffc070, 0.6, 0.9); w.position.set(0.1, 0.3, 0.2); g.add(w); g.add(mesh(new THREE.SphereGeometry(0.09, 8, 6), toon(0x5aa04a), 0.3, 0.3, -0.15)); break; }
    case "engine": { const n = mesh(new THREE.CylinderGeometry(0.12, 0.17, 0.3, 12), toon(PAL.metalDark), 0.1, 0.22, 0.4); n.rotation.x = Math.PI / 2; g.add(n); const f = glow(0xff8a3a, 0.6, 0.8); f.position.set(0.1, 0.22, 0.6); g.add(f); break; }
    case "mast": { g.add(mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.7, 6), toon(PAL.metal), 0.15, 0.55, 0)); const l = glow(0xffe2a0, 0.5, 0.9); l.position.set(0.15, 0.92, 0); g.add(l); break; }
    default: for (let i = 0; i < 3; i++) g.add(mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.16, 6), toon(PAL.metal), -0.2 + i * 0.25, 0.3, 0.3)); break;
  }
  g.rotation.y = ((look % 7) / 7 - 0.5) * 0.6;
  g.scale.setScalar(0.9);
  return g;
}
