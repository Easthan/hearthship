// The crew: one Person (person.ts) per crew member in their color and accessory (robots for filler bots), with
// a floor ring, what they carry (a box held up over their head), working animations, Shout hops
// with a babble bubble, and a small robot badge when a bot is minding someone's character.
// Clarity aids: a tiny icon bubble over a player standing by something they can use (what their
// button does now), and each one's helper: a soft trail of chevrons on the floor in their color
// toward the most useful job for them (players only, not stand-ins; on by default; `&helpers=0` turns it off).
import * as THREE from "three";
import { onLayer1 } from "../../three/kit";
import { navStep } from "../sim/nav.ts";
import { GRID_X0, GRID_Y0, TILE, isFloor, tileAt, tileKind } from "../sim/grid.ts";
import { buttonIcon } from "../sim/crew.ts";
import type { ButtonAction, Crew, GameState, ItemKind } from "../sim/types.ts";
import { BUTTON_ICONS, MISC } from "../ui/icons.ts";
import { castOf, looksOf } from "./cast.ts";
import { Person } from "./person.ts";
import { P, damp, hexStr, picture, svgTexture, yawOf } from "./common";
import { carriedItem } from "./props";
import { SPOTS } from "./ship";

/** The crew are drawn 1.7x life size (and what they hold with them), so they read at the flying zoom. */
export const BEAN_SCALE = 1.7;
/** A suit colour lifted toward white: each crew member's bright floor ring (so families find themselves). */
const bright = (c: number) => { const k = new THREE.Color(c); const hsl = { h: 0, s: 0, l: 0 }; k.getHSL(hsl); return new THREE.Color().setHSL(hsl.h, Math.max(0.55, hsl.s), Math.max(0.62, Math.min(0.72, hsl.l + 0.3))).getHex(); };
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
  }
}

function bubbleSvg(color: number) {
  const c = hexStr(color);
  return `<svg viewBox="-60 -60 120 120"><path d="M-44 -30 H44 A12 12 0 0 1 56 -18 V14 A12 12 0 0 1 44 26 H-6 L-22 44 L-20 26 H-44 A12 12 0 0 1 -56 14 V-18 A12 12 0 0 1 -44 -30 Z" fill="#f6ecd2" stroke="#16120e" stroke-width="6" stroke-linejoin="round"/>
    <path d="M-34 -2 q8 -14 16 0 t16 0 t16 0 t16 0" fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round"/></svg>`;
}

interface CrewMesh {
  root: THREE.Group;
  bean: Person;
  carrying: ItemKind | null;
  box: number | null;
  bubble: THREE.Sprite;
  badge: THREE.Sprite;
  act: THREE.Sprite;
  actIcon: string;
  actK: number;
  trail: Trail;
  zzz: THREE.Sprite;
  idle: number;
  sleep: number;
  robot: boolean;
  color: number;
  /** Which character is drawn (view/cast.ts). */
  who: string;
}

export class CrewView {
  /** Drawn a bit bigger as the camera backs off from a grown ship, so they still read from the couch. */
  grow = 1;
  group = new THREE.Group();
  private list: CrewMesh[] = [];

  /** Everyone who stands still falls asleep (the scene where they sleep by the fire). */
  doze = false;

  /** Rebuild if the crew changed (lobby joins, a new game). `robots` = crew drawn as robots. */
  private ensure(s: GameState, robots: (c: Crew) => boolean) {
    s.crew.forEach((c, i) => {
      const robot = robots(c);
      const cur = this.list[i];
      const who = castOf(c);
      if (cur && cur.robot === robot && cur.color === c.color && cur.who === who.name) return;
      if (cur) this.group.remove(cur.root, cur.trail.group);
      const bean = new Person(c.color, looksOf(c), c.color, robot);
      const root = new THREE.Group();
      bean.root.scale.setScalar(BEAN_SCALE * this.grow);
      root.add(bean.root);
      // One thin ring on the floor in a lifted suit colour, so families find themselves.
      bean.ring.geometry.dispose();
      bean.ring.geometry = new THREE.RingGeometry(0.4, 0.46, 40);
      (bean.ring.material as THREE.MeshBasicMaterial).color.setHex(bright(c.color));
      const bubble = picture(svgTexture(bubbleSvg(c.color), 128), 0.9, 0);
      bubble.position.set(0.75, 3.1, 0);
      root.add(bubble);
      const badge = picture(svgTexture(`<svg viewBox="-50 -50 100 100">${MISC.bot}</svg>`, 128), 0.55, 0);
      badge.position.set(-0.6, 2.75, 0);
      root.add(badge);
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
      this.list[i] = { root, bean, carrying: null, box: null, bubble, badge, act, actIcon: "", actK: 0, trail, robot, color: c.color, who: who.name, zzz, idle: 0, sleep: 0 };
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
      b.root.scale.setScalar(BEAN_SCALE * this.grow);
      // In the lobby, anyone standing still dozes off under the dream planet: lies down, Zzz.
      m.idle = c.walking || c.carryBox !== null ? 0 : m.idle + dt;
      m.sleep = damp(m.sleep, (s.phase === "lobby" || this.doze) && m.idle > 1.2 ? 1 : 0, 3, dt);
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
      if (s.phase === "won") { b.hop = Math.max(0, Math.sin(t * 6 + i)) * 0.18; b.working = 0; }
      else b.hop = 0;
      b.pose = s.phase === "won" ? "cheer" : c.station === "helm" ? "helm" : c.station === "gun" ? "gun" : "stand";
      b.shut = m.sleep;
      // What's in hand: a box held up over the head, or a small thing in the mittens.
      // (Cargo crates are never carried: they ride the overhead rail, cargo.ts.)
      if (c.carryBox !== m.box || (c.carryBox === null && c.carrying !== m.carrying)) {
        m.box = c.carryBox;
        m.carrying = c.carrying;
        const boxObj = c.carryBox !== null ? this.boxModel(c.carryBox) : null;
        b.carry(boxObj ?? (c.carrying ? carriedItem(c.carrying) : null), !!boxObj);
        if (boxObj) boxObj.scale.setScalar(0.78);
      }
      b.update(t, dt);
      // Babble bubble after a Shout.
      const bm = m.bubble.material as THREE.SpriteMaterial;
      bm.opacity = c.sinceShout < 1.3 ? Math.min(1, (1.3 - c.sinceShout) * 3) : 0;
      m.bubble.position.y = 3.1 + Math.min(0.25, c.sinceShout * 0.5);
      // What the button does here (a small icon over them), once they've stopped by something.
      const ready = s.phase === "build" && c.helper?.kind === "ready" && !s.build?.ready[c.id];
      const show = !c.byBot && ((BUBBLE[c.action] && !c.walking) || ready);
      const icon = ready ? "ready" : show ? buttonIcon(s, c.id) : m.actIcon;
      if (icon !== m.actIcon && show) { m.actIcon = icon; (m.act.material as THREE.SpriteMaterial).map = actionTexture(icon); (m.act.material as THREE.SpriteMaterial).needsUpdate = true; }
      m.actK = damp(m.actK, show && bm.opacity < 0.1 ? 1 : 0, show ? 8 : 12, dt);
      const am = m.act.material as THREE.SpriteMaterial;
      am.opacity = m.actK;
      m.act.scale.setScalar(0.8 * (0.6 + m.actK * 0.4) * (ready ? 1 + Math.sin(t * 6) * 0.08 : 1));
      m.act.position.y = (c.carryBox !== null ? 3.6 : 2.95) + Math.sin(t * 3 + i) * 0.04;
      // A person's character that a bot is minding (phone dropped).
      const mind = minded(c);
      (m.badge.material as THREE.SpriteMaterial).opacity = mind ? 0.95 : 0;
      b.ring.visible = s.phase !== "won" && s.phase !== "lost";
      m.root.visible = !(s.phase === "lost" && i < this.podded);
      m.trail.update(s, c, t, dt, this.helpers && !c.byBot && (s.phase === "system" || s.phase === "build"));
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
    return m ? m.root.position.clone().add(new THREE.Vector3(0, 1.3 * BEAN_SCALE, 0)) : new THREE.Vector3();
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
