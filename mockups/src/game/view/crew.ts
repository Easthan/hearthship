// The crew: one Bean per crew member in their color and accessory (robots for filler bots), with
// a floor ring, what they carry, working animations, sitting at the helm and the gun, Shout hops
// with a babble bubble, and a small robot badge when a bot is minding someone's character.
import * as THREE from "three";
import { Accessory, Bean } from "../../three/kit";
import type { Crew, GameState, ItemKind } from "../sim/types.ts";
import { MISC } from "../ui/icons.ts";
import { P, hexStr, picture, svgTexture, yawOf } from "./common";
import { carriedItem } from "./props";

export const ACCESSORIES: Exclude<Accessory, "none">[] = ["scarf", "antenna", "beanie", "propeller", "sprout", "bow", "headphones", "goggles"];
/** Accessory colors, the same as the portraits (icons.ts): cream scarf, gold antenna bulb, cream
 *  beanie, red propeller cap, green sprout, pink bow, pink headphones, brass goggles. */
export const ACC_COLORS = [0xf6ecd2, 0xffd27a, 0xf6ecd2, 0xe2483c, 0, 0xff6f9a, 0xff6f9a, 0xeab24c];
export const BEAN_SCALE = 1.0;
const JOB_AT: Partial<Record<string, { x: number; y: number }>> = {
  crank: { x: 744, y: 802 }, core: { x: 880, y: 772 }, lever: { x: 806, y: 742 }, crack: { x: 1020, y: 652 }, hatch: { x: 690, y: 652 },
};

function bubbleSvg(color: number) {
  const c = hexStr(color);
  return `<svg viewBox="-60 -60 120 120"><path d="M-44 -30 H44 A12 12 0 0 1 56 -18 V14 A12 12 0 0 1 44 26 H-6 L-22 44 L-20 26 H-44 A12 12 0 0 1 -56 14 V-18 A12 12 0 0 1 -44 -30 Z" fill="#f6ecd2" stroke="#16120e" stroke-width="6" stroke-linejoin="round"/>
    <path d="M-34 -2 q8 -14 16 0 t16 0 t16 0 t16 0" fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round"/></svg>`;
}

interface CrewMesh {
  root: THREE.Group;
  bean: Bean;
  carrying: ItemKind | null;
  bubble: THREE.Sprite;
  badge: THREE.Sprite;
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
      if (cur) this.group.remove(cur.root);
      const acc = ACCESSORIES[i % ACCESSORIES.length];
      const bean = new Bean(c.color, acc, ACC_COLORS[i] || c.color, c.color, robot);
      const root = new THREE.Group();
      bean.root.scale.setScalar(BEAN_SCALE);
      root.add(bean.root);
      const bubble = picture(svgTexture(bubbleSvg(c.color), 128), 0.9, 0);
      bubble.position.set(0.55, 2.0, 0);
      root.add(bubble);
      const badge = picture(svgTexture(`<svg viewBox="-50 -50 100 100">${MISC.bot}</svg>`, 128), 0.55, 0);
      badge.position.set(-0.45, 1.75, 0);
      root.add(badge);
      root.position.copy(P(c.x, c.y));
      this.group.add(root);
      this.list[i] = { root, bean, carrying: null, bubble, badge, robot, color: c.color };
    });
    while (this.list.length > s.crew.length) this.group.remove(this.list.pop()!.root);
  }

  update(s: GameState, t: number, dt: number, robots: (c: Crew) => boolean, minded: (c: Crew) => boolean) {
    this.ensure(s, robots);
    const ship = s.phase === "lobby" || s.phase === "launch" || s.phase === "stop" || s.phase === "jump" || s.phase === "won" || s.phase === "lost";
    this.group.visible = ship || s.phase === "fork" || s.phase === "shop" || s.phase === "port";
    s.crew.forEach((c, i) => {
      const m = this.list[i];
      const b = m.bean;
      let h = 0.06;
      if (c.station === "helm") h = 0.42;
      else if (c.station === "gun") h = 0.44;
      m.root.position.copy(P(c.x, c.y, h + c.hop / 50));
      if (c.station === "helm") b.faceYaw(Math.PI);
      else if (c.station === "gun") b.faceYaw(yawOf(c.facing));
      else if (c.job && c.working) {
        // Face the job: the damage being worked, or the station.
        const d = s.damage.find((x) => x.id === c.job!.id);
        const at = d ?? JOB_AT[c.job.kind];
        b.faceYaw(yawOf(at ? Math.atan2(at.y - c.y, at.x - c.x) : c.facing));
      } else b.faceYaw(yawOf(c.facing));
      b.walking = c.walking && !c.station;
      b.working = c.working ? 1 : 0;
      if (s.phase === "won") { b.hop = Math.max(0, Math.sin(t * 6 + i)) * 0.25; b.working = 0; }
      else b.hop = 0;
      if (c.carrying !== m.carrying) {
        m.carrying = c.carrying;
        b.carry(c.carrying ? carriedItem(c.carrying) : null);
      }
      b.update(t, dt);
      // Babble bubble after a Shout.
      const bm = m.bubble.material as THREE.SpriteMaterial;
      bm.opacity = c.sinceShout < 1.3 ? Math.min(1, (1.3 - c.sinceShout) * 3) : 0;
      m.bubble.position.y = 2.0 + Math.min(0.2, c.sinceShout * 0.4);
      // A person's character that a bot is minding (phone dropped).
      (m.badge.material as THREE.SpriteMaterial).opacity = minded(c) ? 0.95 : 0;
      b.ring.visible = s.phase !== "won" && s.phase !== "lost";
      m.root.visible = !(s.phase === "lost" && i < this.podded);
    });
  }

  /** Where everyone is (world) and their colors: for the escape pods. */
  positions(s: GameState) { return s.crew.map((c, i) => ({ at: this.list[i]?.root.position.clone() ?? P(c.x, c.y), color: c.color })); }
  /** In their escape pods (the wreck): the first n crew aren't drawn. */
  podded = 0;

  /** World position of a crew member's head (for effects). */
  head(i: number) {
    const m = this.list[i];
    return m ? m.root.position.clone().add(new THREE.Vector3(0, 1.4, 0)) : new THREE.Vector3();
  }
}
