// Build breaks (rules v2, like PlateUp's night): boxes on the delivery pad (and a trader's wares),
// each showing what's inside as a small turning model above it. Offered boxes show their price as
// scrap nuts, or a gift ribbon and sparkles while free picks are left; holding the button on one
// fills a ring on the floor in the buyer's color. Whoever carries a box sees a ghost of the thing
// on the tile they face: green where it can go, red where it can't.
import * as THREE from "three";
import { glow, mesh, onLayer1, toon } from "../../three/kit";
import { tileCenter, wallSpot } from "../sim/grid.ts";
import type { PartId } from "../sim/parts.ts";
import type { Box, Crew, GameState, ThingKind } from "../sim/types.ts";
import { MISC, SHOP_ICONS } from "../ui/icons.ts";
import { P, damp, picture, svgTexture } from "./common";
import type { Fx } from "./fx";
import { FLOOR_Y, WALL_H } from "./ship";
import { thingModel } from "./things";

const CARD = 0xc8924f, CARD_D = 0x9a6a38, TAPE = 0xe8d4a8, RIBBON = 0xff6f9a;

/** A cardboard box with what's inside turning above it. */
export function boxModel(item: Box["item"], part: PartId | null) {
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
  } else {
    const m = thingModel(item, part).root;
    // Shrink it to fit over the box (wall things are wide; parts already small).
    const k = item === "part" ? 0.55 : item === "lamp" ? 0.42 : item === "gun" || item === "hatch" ? 0.48 : 0.55;
    m.scale.setScalar(k);
    show.add(m);
  }
  g.add(show);
  g.userData.show = show;
  return g;
}

/** Scrap nuts for a price: big ones for fives. Greyed when you can't afford it. */
function priceSvg(n: number, afford: boolean) {
  const big = Math.floor(n / 5), small = n % 5;
  const items: string[] = [];
  // Tight, slightly overlapping nuts (so neighbours on the pad never run into each other).
  for (let i = 0; i < big; i++) items.push(`<g transform="translate(${items.length * 52} 0) scale(1.15)">${MISC.bignut}</g>`);
  for (let i = 0; i < small; i++) items.push(`<g transform="translate(${items.length * 52} 6) scale(.85)">${MISC.nut}</g>`);
  const w = Math.max(1, items.length - 1) * 52 + 110;
  return { svg: `<svg width="${w}" height="120" preserveAspectRatio="none" viewBox="-55 -60 ${w} 120"><g ${afford ? "" : 'opacity=".5" style="filter:grayscale(1)"'}>${items.reverse().join("")}</g></svg>`, w };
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
  born = 0;
  constructor(public b: Box) {
    this.model = boxModel(b.item, b.part);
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
      if (carried && !this.carried.has(b.id)) this.carried.set(b.id, boxModel(b.item, b.part));
      if (carried) continue;
      v.born = Math.min(1, v.born + dt / 0.4);
      const pop = v.born < 1 ? 1 + Math.sin(v.born * Math.PI) * 0.25 : 1;
      v.root.position.copy(P(b.x, b.y, FLOOR_Y));
      v.model.scale.setScalar(pop);
      const show = v.model.userData.show as THREE.Group;
      show.rotation.y = t * 0.9 + b.id;
      show.position.y = 0.62 + Math.sin(t * 2 + b.id) * 0.05;
      const offered = b.state === "offered";
      const free = offered && b.from !== "trader" && freeLeft > 0;
      v.ribbon.visible = free;
      if (free && Math.random() < dt * 3) this.fx.burst({ x: v.root.position.x + (Math.random() - 0.5) * 0.7, y: 0.6 + Math.random() * 0.5, z: v.root.position.z + (Math.random() - 0.5) * 0.6, n: 1, color: 0xfff0b0, speed: 0.4, size: 0.28, life: 0.7, grow: -1 });
      // Price: nuts floating in front of the box (only when it costs something now).
      const showPrice = offered && !free && b.price > 0;
      const afford = s.ship.scrap >= b.price;
      const key = showPrice ? `${b.price}|${afford}` : "";
      if (key !== v.priceKey) {
        v.priceKey = key;
        if (v.price) { v.root.remove(v.price); v.price = null; }
        if (showPrice) {
          const { svg, w } = priceSvg(b.price, afford);
          const sp = picture(svgTexture(svg, 256), 1, 1);
          const h = 0.46, ww = h * (w / 120);
          sp.scale.set(ww, h, 1);
          sp.position.set(0, 0.15, 0.78);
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
    if (!box || box.item === "repair") { g.root.visible = g.frame.visible = false; return; }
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
