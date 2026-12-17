// Power you can see: every bead in the story flies from where it was made into the Core, circles
// it, then braids up the power line with the others in a surge and bursts into the jump drive.
// Each kind has its own color AND shape, so it never relies on color alone.
import * as THREE from "three";
import { SHIP } from "../ship";
import { glow, X, Z } from "./kit";
import { BEAD_FLIGHT, BEADS, Bead, clamp, Kind, smooth, SURGE_TIME, surgeFor } from "./story";

export const POWER: Record<Kind, { color: number; geo: () => THREE.BufferGeometry }> = {
  tune: { color: 0x3fe0c6, geo: () => new THREE.SphereGeometry(0.12, 16, 12) }, // ● round
  hit: { color: 0xffc94d, geo: () => new THREE.OctahedronGeometry(0.15) }, // ◆ diamond
  delivery: { color: 0x63d97a, geo: () => new THREE.BoxGeometry(0.19, 0.19, 0.19) }, // ■ cube
};

export const CORE_POS = new THREE.Vector3(X(SHIP.core.x), 0.95, Z(SHIP.core.y));
const RAIL_Y = 0.45;

export class PowerFlow {
  group = new THREE.Group();
  private marbles: { bead: Bead; g: THREE.Group; surge: number; idx: number; n: number }[] = [];
  /** 0..1 how full the Core is (for its glow), and the current surge head. */
  fullness = 0;
  surge: { k: number; count: number; z: number; swell: number } | null = null;
  landed = 0;

  constructor() {
    const bySurge = new Map<number, Bead[]>();
    for (const b of BEADS) { const s = surgeFor(b); bySurge.set(s, [...(bySurge.get(s) ?? []), b]); }
    for (const b of BEADS) {
      const k = POWER[b.kind];
      const g = new THREE.Group();
      const m = new THREE.Mesh(k.geo(), new THREE.MeshBasicMaterial({ color: k.color }));
      g.add(m, glow(k.color, 0.5, 0.7));
      g.visible = false;
      this.group.add(g);
      const s = surgeFor(b), list = bySurge.get(s)!;
      this.marbles.push({ bead: b, g, surge: s, idx: list.indexOf(b), n: list.length });
    }
  }

  /** source(bead) is where that bead was made (a world position). */
  update(tl: number, t: number, source: (b: Bead) => THREE.Vector3) {
    let held = 0;
    this.surge = null;
    this.landed = 0;
    for (const m of this.marbles) {
      const { bead, g, surge, idx, n } = m;
      const fly = (tl - bead.at) / BEAD_FLIGHT;
      const up = (tl - surge) / SURGE_TIME;
      if (fly < 0 || up >= 1.15) { g.visible = false; continue; }
      g.visible = true;
      const spin = t * 2.2 + idx * ((Math.PI * 2) / Math.max(1, n));
      const orbit = CORE_POS.clone().add(new THREE.Vector3(Math.cos(spin) * 0.58, 0.55 + Math.sin(spin * 1.3) * 0.06, Math.sin(spin) * 0.58));
      g.rotation.set(t * 1.5, t * 2 + idx, 0);
      let scale = 1;
      if (fly < 1) {
        const from = source(bead);
        g.position.copy(from.lerp(orbit, smooth(fly))).add(new THREE.Vector3(0, Math.sin(fly * Math.PI) * 1.3, 0));
      } else if (up < 0) {
        g.position.copy(orbit);
        held++;
      } else {
        // Braid: the surge's beads spiral round each other up the line.
        const k = smooth(clamp(up));
        const z = Z(lerp(SHIP.railBottom + 20, SHIP.railTop, k));
        const ph = up * 14 + idx * ((Math.PI * 2) / n);
        const r = 0.16 + 0.04 * n;
        const start = clamp(up / 0.15);
        g.position.set(lerp(orbit.x, X(880) + Math.cos(ph) * r, start), lerp(orbit.y, RAIL_Y + Math.sin(ph) * r * 0.7, start), lerp(orbit.z, z, start));
        const swell = z < Z(SHIP.sockets[0]) ? 1.35 : 1;
        scale = swell * (up > 1 ? 1 + (up - 1) * 6 : 1);
        (g.children[1] as THREE.Sprite).material.opacity = up > 1 ? 0.7 * (1 - (up - 1) / 0.15) : 0.7;
        if (up < 1) this.surge = { k, count: n, z, swell };
        else this.landed = Math.max(this.landed, 1 - (up - 1) / 0.15);
      }
      if (up < 1) (g.children[1] as THREE.Sprite).material.opacity = 0.7;
      g.scale.setScalar(scale);
    }
    this.fullness = clamp(held / 5);
  }
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
