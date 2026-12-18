// The crew: one Bean per crew member in their color and accessory (robots for filler bots), with
// a floor ring, what they carry (a box held up over their head), working animations, Shout hops
// with a babble bubble, and a small robot badge when a bot is minding someone's character. Anyone a
// bot is driving right now (`crew.byBot`) wears a small quiet chip badge by the head: a seat a person can take
// over (a touch brighter while they hold a station, the thing a person would take).
// Clarity aids: a tiny icon bubble over someone standing by something they can use (what their
// button does now), and each one's helper: a soft trail of chevrons on the floor in their color
// toward the most useful job for them (on by default; `&helpers=0` turns it off).
import * as THREE from "three";
import { Accessory, Bean, onLayer1 } from "../../three/kit";
import { navStep } from "../sim/nav.ts";
import { GRID_X0, GRID_Y0, TILE, isFloor, tileAt, tileKind } from "../sim/grid.ts";
import { buttonIcon } from "../sim/crew.ts";
import type { ButtonAction, Crew, GameState, ItemKind } from "../sim/types.ts";
import { BUTTON_ICONS, MISC } from "../ui/icons.ts";
import { P, damp, hexStr, picture, svgTexture, yawOf } from "./common";
import { carriedItem } from "./props";
import { SPOTS } from "./ship";

export const ACCESSORIES: Exclude<Accessory, "none">[] = ["scarf", "antenna", "beanie", "propeller", "sprout", "bow", "headphones", "goggles"];
/** Accessory colors, the same as the portraits (icons.ts): cream scarf, gold antenna bulb, cream
 *  beanie, red propeller cap, green sprout, pink bow, pink headphones, brass goggles. */
export const ACC_COLORS = [0xf6ecd2, 0xffd27a, 0xf6ecd2, 0xe2483c, 0, 0xff6f9a, 0xff6f9a, 0xeab24c];
/** The crew are drawn 1.4x life size (and what they hold with them), so they read at the flying zoom. */
export const BEAN_SCALE = 1.4;
/** A suit colour lifted toward white: each crew member's bright floor ring (so families find themselves). */
const bright = (c: number) => { const k = new THREE.Color(c); const hsl = { h: 0, s: 0, l: 0 }; k.getHSL(hsl); return new THREE.Color().setHSL(hsl.h, Math.max(0.55, hsl.s), Math.max(0.62, Math.min(0.72, hsl.l + 0.3))).getHex(); };
/** The bot marker: a small white disc in a thick dark rim with a microchip on it (a dark die,
 *  pins, one lit dot): high contrast so it reads at TV distance on any deck colour. */
const CHIP = `<svg viewBox="-50 -50 100 100"><circle r="47" fill="#16120e"/><circle r="40" fill="#ffffff"/><g stroke="#2c3038" stroke-width="5" stroke-linecap="round">${[-11, 0, 11].map((v) => `<path d="M${v} -30 V-20 M${v} 20 V30 M-30 ${v} H-20 M20 ${v} H30"/>`).join("")}</g><rect x="-20" y="-20" width="40" height="40" rx="6" fill="#2a2e36"/><circle cx="0" cy="0" r="9" fill="#7ff4ff"/></svg>`;
const ZZZ = `<svg viewBox="-60 -60 120 120"><g fill="none" stroke="#f6ecd2" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"><path d="M-40 10 H-12 L-40 38 H-12"/><path d="M0 -18 H22 L0 4 H22"/><path d="M30 -46 H46 L30 -30 H46"/></g></svg>`;
/** Actions worth a bubble (the button does something here that isn't obvious already). */
const BUBBLE: Partial<Record<ButtonAction, true>> = {
  "take-helm": true, "take-gun": true, load: true, serve: true, return: true, "pick-item": true, grab: true, crank: true, surge: true,
  lever: true, hatch: true, fire: true, weld: true, fix: true, prise: true, "pick-box": true, buy: true, place: true, "pick-up-thing": true,
};
const iconCache = new Map<string, THREE.Texture>();
function actionTexture(icon: string) {
  let tx = iconCache.get(icon);
  if (!tx) {
    const body = (BUTTON_ICONS as Record<string, string>)[icon] ?? "";
    tx = svgTexture(`<svg viewBox="-60 -60 120 120"><circle r="54" fill="#f6ecd2" stroke="#16120e" stroke-width="7"/>
      <g fill="none" stroke="#16120e" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" transform="scale(.82)"><style>.f{fill:#16120e}</style>${body}</g></svg>`, 128);
    iconCache.set(icon, tx);
  }
  return tx;
}

/** A helper trail: chevrons on the floor from a crew member toward their job. */
class Trail {
  group = new THREE.Group();
  private marks: THREE.Mesh[] = [];
  private mat: THREE.MeshBasicMaterial;
  private end: THREE.Mesh;
  private pts: { x: number; y: number }[] = [];
  private age = 99;
  private key = "";
  alpha = 0;
  constructor(color: number) {
    this.mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const sh = new THREE.Shape();
    sh.moveTo(-0.16, -0.1); sh.lineTo(0, 0.08); sh.lineTo(0.16, -0.1); sh.lineTo(0.16, 0.0); sh.lineTo(0, 0.18); sh.lineTo(-0.16, 0.0); sh.closePath();
    const geo = new THREE.ShapeGeometry(sh);
    geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 18; i++) { const m = onLayer1(new THREE.Mesh(geo, this.mat)); m.visible = false; this.marks.push(m); this.group.add(m); }
    this.end = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 32), this.mat));
    this.end.rotation.x = -Math.PI / 2;
    this.group.add(this.end);
  }
  update(s: GameState, c: Crew, t: number, dt: number, on: boolean) {
    const h = c.helper;
    const far = h && h.kind !== "ready" ? Math.hypot(h.x - c.x, h.y - c.y) : 0;
    const want = on && !!h && h.kind !== "ready" && far > 70 && !c.working;
    this.alpha = damp(this.alpha, want ? 1 : 0, want ? 3 : 6, dt);
    this.mat.opacity = this.alpha * 0.55;
    this.group.visible = this.alpha > 0.02;
    if (!this.group.visible || !h) return;
    // Re-trace the path a few times a second (or when the target moves).
    const key = `${Math.round(h.x)},${Math.round(h.y)}`;
    this.age += dt;
    if (this.age > 0.2 || key !== this.key) {
      this.age = 0; this.key = key;
      this.pts = [];
      let x = c.x, y = c.y;
      for (let i = 0; i < 60; i++) {
        const st = navStep(s, x, y, h.x, h.y);
        if (st.dist < 30 || (st.dx === 0 && st.dy === 0)) break;
        x += st.dx * 14; y += st.dy * 14;
        this.pts.push({ x, y });
      }
    }
    // A chevron every ~42 px, flowing toward the target.
    const flow = (t * 1.6) % 1;
    let used = 0;
    for (let i = 0; i < this.marks.length; i++) {
      const at = Math.floor((i + flow) * 3) + 2;
      const m = this.marks[i];
      if (at >= this.pts.length - 1) { m.visible = false; continue; }
      const p = this.pts[at], q = this.pts[Math.min(this.pts.length - 1, at + 1)];
      m.visible = true;
      m.position.copy(P(p.x, p.y, 0.09));
      m.rotation.y = Math.atan2(-(q.x - p.x), -(q.y - p.y));
      const fadeIn = Math.min(1, (i + flow) / 1.5);
      m.scale.setScalar(1.25 * fadeIn);
      used++;
    }
    void used;
    this.end.position.copy(P(h.x, h.y, 0.08));
    this.end.scale.setScalar(1 + Math.sin(t * 5) * 0.12);
  }
}

function bubbleSvg(color: number) {
  const c = hexStr(color);
  return `<svg viewBox="-60 -60 120 120"><path d="M-44 -30 H44 A12 12 0 0 1 56 -18 V14 A12 12 0 0 1 44 26 H-6 L-22 44 L-20 26 H-44 A12 12 0 0 1 -56 14 V-18 A12 12 0 0 1 -44 -30 Z" fill="#f6ecd2" stroke="#16120e" stroke-width="6" stroke-linejoin="round"/>
    <path d="M-34 -2 q8 -14 16 0 t16 0 t16 0 t16 0" fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round"/></svg>`;
}

interface CrewMesh {
  root: THREE.Group;
  bean: Bean;
  carrying: ItemKind | null;
  box: number | null;
  /** The ring's ink edge and glow (hidden with the ring). */
  edges: THREE.Mesh[];
  bubble: THREE.Sprite;
  badge: THREE.Sprite;
  chip: THREE.Sprite;
  act: THREE.Sprite;
  actIcon: string;
  actK: number;
  trail: Trail;
  zzz: THREE.Sprite;
  idle: number;
  sleep: number;
  robot: boolean;
  color: number;
}

export class CrewView {
  group = new THREE.Group();
  private list: CrewMesh[] = [];

  /** Rebuild if the crew changed (lobby joins, a new game). `robots` = crew drawn as robots. */
  private ensure(s: GameState, robots: (c: Crew) => boolean) {
    s.crew.forEach((c, i) => {
      const robot = robots(c);
      const cur = this.list[i];
      if (cur && cur.robot === robot && cur.color === c.color) return;
      if (cur) this.group.remove(cur.root, cur.trail.group);
      const acc = ACCESSORIES[i % ACCESSORIES.length];
      const bean = new Bean(c.color, acc, ACC_COLORS[i] || c.color, c.color, robot);
      const root = new THREE.Group();
      bean.root.scale.setScalar(BEAN_SCALE);
      root.add(bean.root);
      // Their bright ring on the floor: a thick band in a lifted suit colour, an ink edge, a glow.
      const ringCol = bright(c.color);
      bean.ring.geometry.dispose();
      bean.ring.geometry = new THREE.RingGeometry(0.5, 0.68, 40);
      (bean.ring.material as THREE.MeshBasicMaterial).color.setHex(ringCol);
      (bean.ring.material as THREE.MeshBasicMaterial).opacity = 1;
      const edge = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.68, 0.72, 40), new THREE.MeshBasicMaterial({ color: 0x16120e, transparent: true, opacity: 0.8, depthWrite: false })));
      edge.rotation.x = -Math.PI / 2;
      edge.position.y = 0.07;
      bean.ring.parent?.add(edge);
      const halo = onLayer1(new THREE.Mesh(new THREE.RingGeometry(0.72, 0.86, 40), new THREE.MeshBasicMaterial({ color: ringCol, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending })));
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.065;
      bean.ring.parent?.add(halo);
      const bubble = picture(svgTexture(bubbleSvg(c.color), 128), 0.9, 0);
      bubble.position.set(0.75, 2.8, 0);
      root.add(bubble);
      const badge = picture(svgTexture(`<svg viewBox="-50 -50 100 100">${MISC.bot}</svg>`, 128), 0.55, 0);
      badge.position.set(-0.6, 2.45, 0);
      root.add(badge);
      // (Big enough to read from the couch: critic v4 asked for a clearer chip.)
      const chip = picture(svgTexture(CHIP, 128), 0.6, 0);
      chip.position.set(-0.66, 2.25, 0);
      chip.renderOrder = 7;
      root.add(chip);
      const act = picture(actionTexture("hand"), 0.62, 0);
      act.position.set(0, 2.85, 0);
      act.renderOrder = 8;
      root.add(act);
      root.position.copy(P(c.x, c.y));
      const zzz = picture(svgTexture(ZZZ, 128), 0.9, 0);
      zzz.position.set(0.55, 1.8, 0);
      root.add(zzz);
      const trail = new Trail(c.color);
      this.group.add(root, trail.group);
      this.list[i] = { root, bean, carrying: null, box: null, edges: [edge, halo], bubble, badge, chip, act, actIcon: "", actK: 0, trail, robot, color: c.color, zzz, idle: 0, sleep: 0 };
    });
    while (this.list.length > s.crew.length) { const m = this.list.pop()!; this.group.remove(m.root, m.trail.group); }
  }

  /** Helper trails on/off (`&helpers=0`). */
  helpers = true;
  /** The model for a carried box (set by the main view from the boxes view). */
  boxModel: (id: number) => THREE.Object3D | null = () => null;

  update(s: GameState, t: number, dt: number, robots: (c: Crew) => boolean, minded: (c: Crew) => boolean) {
    this.ensure(s, robots);
    this.group.visible = s.phase !== "jump" || s.phaseTime < 9;
    const at = this.layout(s);
    s.crew.forEach((c, i) => {
      const m = this.list[i];
      const b = m.bean;
      m.root.position.copy(P(at[i].x, at[i].y, 0.06 + c.hop / 50));
      // In the lobby, anyone standing still dozes off under the dream planet: lies down, Zzz.
      m.idle = c.walking || c.carryBox !== null ? 0 : m.idle + dt;
      m.sleep = damp(m.sleep, s.phase === "lobby" && m.idle > 1.2 ? 1 : 0, 3, dt);
      // (They lie down toward the middle of the ship, never into a wall.)
      const side = c.x < SPOTS.core.x ? -1 : 1;
      b.root.rotation.z = m.sleep * 1.35 * side;
      b.root.position.set(-side * m.sleep * 0.45, m.sleep * 0.12, 0);
      const zm = m.zzz.material as THREE.SpriteMaterial;
      zm.opacity = m.sleep > 0.6 ? 0.85 * (0.7 + Math.sin(t * 2 + i) * 0.3) : 0;
      m.zzz.position.set(-side * 0.85 + Math.sin(t * 1.3 + i) * 0.1, 1.7 + ((t * 0.25 + i * 0.3) % 1) * 0.9, 0);
      m.zzz.scale.setScalar(1.3);
      if (c.station === "helm") b.faceYaw(Math.PI);
      else if (c.station === "gun") {
        const g = s.things.find((x) => x.id === c.stationThing);
        b.faceYaw(yawOf(g ? Math.atan2(g.y - c.y, g.x - c.x) : c.facing));
      } else if (c.job && c.working) {
        // Face the job: the damage being worked, or the thing.
        const d = s.damage.find((x) => x.id === c.job!.id);
        const th = d ? null : s.things.find((x) => x.id === c.job!.id);
        const at = d ?? th;
        b.faceYaw(yawOf(at ? Math.atan2(at.y - c.y, at.x - c.x) : c.facing));
      } else b.faceYaw(yawOf(c.facing));
      b.walking = c.walking && !c.station;
      b.working = c.working ? 1 : 0;
      if (s.phase === "won") { b.hop = Math.max(0, Math.sin(t * 6 + i)) * 0.25; b.working = 0; }
      else b.hop = 0;
      // What's in hand: a box held up over the head, or a small thing in the mittens.
      // (Cargo crates are never carried: they ride the overhead rail, cargo.ts.)
      if (c.carryBox !== m.box || (c.carryBox === null && c.carrying !== m.carrying)) {
        m.box = c.carryBox;
        m.carrying = c.carrying;
        const boxObj = c.carryBox !== null ? this.boxModel(c.carryBox) : null;
        b.carry(boxObj ?? (c.carrying ? carriedItem(c.carrying) : null));
        if (boxObj) { boxObj.position.set(0, 1.42, 0.05); boxObj.scale.setScalar(0.85); }
      }
      b.update(t, dt);
      // Babble bubble after a Shout.
      const bm = m.bubble.material as THREE.SpriteMaterial;
      bm.opacity = c.sinceShout < 1.3 ? Math.min(1, (1.3 - c.sinceShout) * 3) : 0;
      m.bubble.position.y = 2.8 + Math.min(0.25, c.sinceShout * 0.5);
      // What the button does here (a small icon over them), once they've stopped by something.
      const ready = s.phase === "build" && c.helper?.kind === "ready" && !s.build?.ready[c.id];
      const show = (BUBBLE[c.action] && !c.walking) || ready;
      const icon = ready ? "ready" : show ? buttonIcon(s, c.id) : m.actIcon;
      if (icon !== m.actIcon && show) { m.actIcon = icon; (m.act.material as THREE.SpriteMaterial).map = actionTexture(icon); (m.act.material as THREE.SpriteMaterial).needsUpdate = true; }
      m.actK = damp(m.actK, show && bm.opacity < 0.1 ? 1 : 0, show ? 8 : 12, dt);
      const am = m.act.material as THREE.SpriteMaterial;
      am.opacity = m.actK;
      m.act.scale.setScalar(0.8 * (0.6 + m.actK * 0.4) * (ready ? 1 + Math.sin(t * 6) * 0.08 : 1));
      m.act.position.y = (c.carryBox !== null ? 3.4 : 2.75) + Math.sin(t * 3 + i) * 0.04;
      // A person's character that a bot is minding (phone dropped).
      const mind = minded(c);
      (m.badge.material as THREE.SpriteMaterial).opacity = mind ? 0.95 : 0;
      // Bot-driven (a seat a person can take): the chip badge, quiet; brighter at a station.
      const cm = m.chip.material as THREE.SpriteMaterial;
      const chipOn = c.byBot && !mind && s.phase !== "lobby" && s.phase !== "won" && s.phase !== "lost" && m.sleep < 0.3;
      cm.opacity = damp(cm.opacity, chipOn ? 1 : 0, 6, dt);
      m.chip.position.y = c.carryBox !== null ? 2.95 : 2.25;
      b.ring.visible = s.phase !== "won" && s.phase !== "lost";
      for (const e of m.edges) e.visible = b.ring.visible;
      m.root.visible = !(s.phase === "lost" && i < this.podded);
      m.trail.update(s, c, t, dt, this.helpers && (s.phase === "system" || s.phase === "build"));
    });
  }

  /** Where each crew member is drawn (ship px): always on the deck (someone the rules put on a
   *  wall band, placing a wall thing say, is drawn at the floor's edge beside it, with their head
   *  clear of the wall above), and people on the same spot stand a little apart so each one (and
   *  their ring) shows. Purely the picture: the rules' positions are untouched. */
  private layout(s: GameState) {
    const pts = s.crew.map((c) => onDeck(c.x, c.y));
    // Nudge apart anyone standing closer than about a body's width (a few relaxation passes).
    const MIN = 40;
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i], b = pts[j];
        let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d >= MIN) continue;
        if (d < 0.5) { dx = 1; dy = (j % 2 ? 0.35 : -0.35); d = Math.hypot(dx, dy); } // same spot: side by side
        const push = (MIN - d) / 2;
        a.x -= (dx / d) * push; a.y -= (dy / d) * push;
        b.x += (dx / d) * push; b.y += (dy / d) * push;
      }
      for (let i = 0; i < pts.length; i++) {
        // Never more than ~half a tile from where they really are, and still on the deck.
        const c = s.crew[i], p = pts[i], dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy);
        if (d > 30) { p.x = c.x + (dx / d) * 30; p.y = c.y + (dy / d) * 30; }
        Object.assign(p, onDeck(p.x, p.y));
      }
    }
    return pts;
  }

  /** Where everyone is (world) and their colors: for the escape pods. */
  positions(s: GameState) { return s.crew.map((c, i) => ({ at: this.list[i]?.root.position.clone() ?? P(c.x, c.y), color: c.color })); }
  /** In their escape pods (the wreck): the first n crew aren't drawn. */
  podded = 0;

  /** World position of a crew member's head (for effects). */
  head(i: number) {
    const m = this.list[i];
    return m ? m.root.position.clone().add(new THREE.Vector3(0, 1.4 * BEAN_SCALE, 0)) : new THREE.Vector3();
  }
}

/** A point clamped onto the walkable deck: off a wall or out of space onto the nearest floor tile,
 *  kept a little in from any wall beside it (more from the wall above, so a head never pokes in). */
function onDeck(x: number, y: number) {
  let { tx, ty } = tileAt(x, y);
  if (!isFloor(tileKind(tx, ty))) {
    let best: { tx: number; ty: number } | null = null, bd = 1e9;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      if (!isFloor(tileKind(tx + dx, ty + dy))) continue;
      const cx = GRID_X0 + (tx + dx + 0.5) * TILE, cy = GRID_Y0 + (ty + dy + 0.5) * TILE;
      const d = Math.hypot(cx - x, cy - y);
      if (d < bd) { bd = d; best = { tx: tx + dx, ty: ty + dy }; }
    }
    if (!best) return { x, y };
    tx = best.tx; ty = best.ty;
  }
  const x0 = GRID_X0 + tx * TILE, y0 = GRID_Y0 + ty * TILE;
  const wall = (dx: number, dy: number) => !isFloor(tileKind(tx + dx, ty + dy));
  const lo = x0 + (wall(-1, 0) ? 18 : 0), hi = x0 + TILE - (wall(1, 0) ? 18 : 0);
  const top = y0 + (wall(0, -1) ? 38 : 0), bot = y0 + TILE - (wall(0, 1) ? 12 : 0);
  return { x: Math.min(hi, Math.max(lo, x)), y: Math.min(bot, Math.max(top, y)) };
}
