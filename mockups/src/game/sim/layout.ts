// The starting wreck as the rules see it: where you can walk, where every station is, where you
// stand to use it, and the hull outline that outside things hit.
//
// Coordinates are layout pixels in the 1920x1080 TV frame, as in the mockups (src/ship.ts):
// 50 px = 1 m, x grows to the right, y grows DOWN the screen, the ship's nose points up.
// The 3D view converts with X(px) = (px - 880) / 50 and Z(py) = (py - 520) / 50.
// Angles everywhere in the sim are screen angles: atan2(dy, dx), so 0 = right, -PI/2 = up.

/** Crew radius on the floor (px). */
export const CREW_R = 16;

/** Ship center, used for the ring of space, lamp reach and spawn rings. */
export const SHIP_CENTER = { x: 880, y: 540 };

/** The hull outline (same as src/ship.ts HULL). Outside things that touch it hit the ship. */
export const HULL = [690, 470, 752, 470, 752, 292, 788, 228, 838, 186, 880, 170, 922, 186, 972, 228, 1008, 292, 1008, 470,
  1070, 470, 1086, 496, 1086, 858, 1062, 890, 700, 890, 674, 862, 674, 500];
/** The cockpit's floor outline (same as src/ship.ts COCKPIT_FLOOR). */
export const COCKPIT_FLOOR = [774, 486, 774, 302, 806, 250, 850, 212, 880, 200, 910, 212, 954, 250, 986, 302, 986, 486];

export type Rect = readonly [x0: number, y0: number, x1: number, y1: number];
export interface Pt { x: number; y: number }

// ------------------------------------------------------------------ geometry helpers

export function inPoly(p: readonly number[], x: number, y: number) {
  let inside = false;
  for (let i = 0, j = p.length / 2 - 1; i < p.length / 2; j = i++) {
    const xi = p[i * 2], yi = p[i * 2 + 1], xj = p[j * 2], yj = p[j * 2 + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Distance from a point to a polygon's outline (0 on the edge). */
export function distToPolyEdge(p: readonly number[], x: number, y: number) {
  let best = Infinity;
  const n = p.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ax = p[i * 2], ay = p[i * 2 + 1], bx = p[j * 2], by = p[j * 2 + 1];
    const dx = bx - ax, dy = by - ay;
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(x - (ax + dx * k), y - (ay + dy * k)));
  }
  return best;
}

/** Signed distance to the hull: negative inside, positive outside. */
export function hullDistance(x: number, y: number) {
  const d = distToPolyEdge(HULL, x, y);
  return inPoly(HULL, x, y) ? -d : d;
}

/** The closest point on the hull's outline to (x, y). */
export function nearestHullPoint(x: number, y: number): Pt {
  let best = Infinity, bx = x, by = y;
  const n = HULL.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ax = HULL[i * 2], ay = HULL[i * 2 + 1], cx = HULL[j * 2], cy = HULL[j * 2 + 1];
    const dx = cx - ax, dy = cy - ay;
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    const px = ax + dx * k, py = ay + dy * k, d = Math.hypot(x - px, y - py);
    if (d < best) { best = d; bx = px; by = py; }
  }
  return { x: bx, y: by };
}

export const distToRect = (x: number, y: number, r: Rect) =>
  Math.hypot(Math.max(r[0] - x, 0, x - r[2]), Math.max(r[1] - y, 0, y - r[3]));

/** Push a polygon's edges out (d > 0) or in (d < 0), in layout pixels (same as three/wreck.ts). */
export function offsetPoly(p: readonly number[], d: number) {
  const n = p.length / 2;
  let area = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; }
  const sgn = Math.sign(area);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n, b = (i + 1) % n;
    const e1 = [p[i * 2] - p[a * 2], p[i * 2 + 1] - p[a * 2 + 1]], e2 = [p[b * 2] - p[i * 2], p[b * 2 + 1] - p[i * 2 + 1]];
    const l1 = Math.hypot(e1[0], e1[1]), l2 = Math.hypot(e2[0], e2[1]);
    const n1 = [sgn * e1[1] / l1, -sgn * e1[0] / l1], n2 = [sgn * e2[1] / l2, -sgn * e2[0] / l2];
    let bx = n1[0] + n2[0], by = n1[1] + n2[1];
    const bl = Math.hypot(bx, by) || 1; bx /= bl; by /= bl;
    const k = Math.min(2.5, 1 / Math.max(0.3, bx * n1[0] + by * n1[1]));
    out.push(p[i * 2] + bx * d * k, p[i * 2 + 1] + by * d * k);
  }
  return out;
}

// ------------------------------------------------------------------ furniture and stations

/** The jump lever's base. */
export const LEVER = { x: 806, y: 742 };
/** The reactor crank wheel and its gauge (the needle). */
export const CRANK = { x: 744, y: 802 };
export const GAUGE = { x: 744, y: 728 };
export const CORE = { x: 880, y: 772, r: 53 };
/** The nose gun turret itself (it is fired from the stool). */
export const GUN = { x: 880, y: 178 };
/** Where the power line ends: the jump drive under the cockpit console. */
export const JUMP_DRIVE = { x: 880, y: 300 };
/** The hatch in the hold's west wall; outside, shuttles and pods dock against it. */
export const HATCH = { x: 700, y: 652, outside: { x: 636, y: 652 } };

/** Power-cell sockets: two on the power line (as in the mockups) and two beside them. */
export const SOCKETS = {
  guns: { rect: [796, 572, 840, 616] as Rect, spot: { x: 774, y: 594 } },
  shields: { rect: [858, 572, 902, 616] as Rect, spot: { x: 926, y: 594 } },
  engines: { rect: [796, 632, 840, 676] as Rect, spot: { x: 774, y: 654 } },
  lamps: { rect: [858, 632, 902, 676] as Rect, spot: { x: 926, y: 654 } },
} as const;

/** Part slots on the power line, from the Core up to the jump drive (the order surges pass them). */
/** (Moved 17 Dec for the TV view: each slot sits where crew can't walk, so parts never clip: between
 *  the two line sockets, on a pedestal behind the helm seat, and on top of the jump drive. The gap
 *  between the lamps socket and the Core stays open: it's the walkway across the hold.) */
export const PART_SLOTS: Pt[] = [{ x: 880, y: 624 }, { x: 880, y: 394 }, { x: 880, y: 292 }];

/** Passenger seats: the bunk, the hold's corners, then one in the cockpit. */
export const SEATS: Pt[] = [
  { x: 1026, y: 772 }, { x: 1026, y: 834 }, { x: 944, y: 848 }, { x: 950, y: 524 }, { x: 744, y: 852 }, { x: 812, y: 322 },
];

/**
 * Where each station is used from. `area` is what you must be near (a rect, or a point with
 * zero size); `reach` is how near (px from the area's edge to your center); `spot` is a good
 * place to stand (bots walk there; stick stations snap you onto it).
 */
export interface UseArea { area: Rect; reach: number; spot: Pt }
export const USE = {
  helm: { area: [880, 334, 880, 334], reach: 46, spot: { x: 880, y: 334 } },
  gun: { area: [814, 446, 814, 446], reach: 44, spot: { x: 814, y: 446 } },
  crank: { area: [708, 768, 770, 836], reach: 34, spot: { x: 794, y: 806 } },
  core: { area: [846, 738, 914, 806], reach: 46, spot: { x: 952, y: 780 } },
  lever: { area: [789, 727, 823, 757], reach: 32, spot: { x: 806, y: 702 } },
  ammo: { area: [988, 548, 1052, 612], reach: 40, spot: { x: 956, y: 580 } },
  crates: { area: [988, 620, 1052, 684], reach: 40, spot: { x: 956, y: 650 } },
  hatch: { area: [700, 604, 706, 700], reach: 38, spot: { x: 726, y: 652 } },
  patches: { area: [708, 500, 750, 530], reach: 36, spot: { x: 729, y: 556 } },
  snacks: { area: [966, 404, 986, 456], reach: 36, spot: { x: 944, y: 430 } },
} satisfies Record<string, UseArea>;
export type UseId = keyof typeof USE;

export const nearArea = (x: number, y: number, u: UseArea) => distToRect(x, y, u.area) <= u.reach;

// ------------------------------------------------------------------ where you can walk

const COCKPIT_WALK = offsetPoly(COCKPIT_FLOOR, -CREW_R);
const R = CREW_R;
const BLOCK_RECTS: Rect[] = [
  [824, 256, 936, 304], // helm dash
  [852, 366, 908, 382], // helm seat back
  [860, 382, 900, 408], // part pedestal behind the helm seat
  [790, 382, 834, 410], // gun console
  SOCKETS.guns.rect, SOCKETS.shields.rect, SOCKETS.engines.rect, SOCKETS.lamps.rect,
  USE.crank.area, // crank base
  USE.lever.area,
  [988, 548, 1052, 684], // the two crates
  [996, 740, 1056, 860], // bunk
  USE.patches.area, // patch-plate bin against the north wall
  USE.snacks.area, // snack shelf on the cockpit's east wall
];
const BLOCK_CIRCLES: [number, number, number][] = [[CORE.x, CORE.y, CORE.r], [GAUGE.x, GAUGE.y, 6]];

/** Is the floor free for a crew member's center here (walls and furniture only, not other crew)? */
export function walkable(x: number, y: number) {
  const floor = inPoly(COCKPIT_WALK, x, y)
    || (x > 700 + R && x < 1060 - R && y > 496 + R && y < 866 - R)
    || (x > 838 + R && x < 922 - R && y > 460 && y < 520);
  if (!floor) return false;
  for (const [x0, y0, x1, y1] of BLOCK_RECTS) if (x > x0 - R && x < x1 + R && y > y0 - R && y < y1 + R) return false;
  for (const [cx, cy, r] of BLOCK_CIRCLES) if (Math.hypot(x - cx, y - cy) < r + R) return false;
  return true;
}

/** Which room a floor point is in. */
export type Room = "cockpit" | "hold";
export const roomAt = (_x: number, y: number): Room => (y < 492 ? "cockpit" : "hold");

/** The floor crew can actually get to: a 4 px flood fill over walkable() from the middle of the
 *  hold. (Pockets cut off by furniture, like the strip behind the helm dash, are left out.) */
const REACH_X0 = 660, REACH_Y0 = 160, REACH_STEP = 4, REACH_W = 114, REACH_H = 192;
const REACHABLE: Uint8Array = (() => {
  const seen = new Uint8Array(REACH_W * REACH_H);
  const ok = (i: number, j: number) => walkable(REACH_X0 + i * REACH_STEP, REACH_Y0 + j * REACH_STEP);
  const start = [Math.round((930 - REACH_X0) / REACH_STEP), Math.round((700 - REACH_Y0) / REACH_STEP)];
  const queue = [start[1] * REACH_W + start[0]];
  seen[queue[0]] = 1;
  while (queue.length) {
    const c = queue.pop()!, i = c % REACH_W, j = Math.floor(c / REACH_W);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, nj = j + dj, n = nj * REACH_W + ni;
      if (ni < 0 || nj < 0 || ni >= REACH_W || nj >= REACH_H || seen[n] || !ok(ni, nj)) continue;
      seen[n] = 1; queue.push(n);
    }
  }
  return seen;
})();

/** Can a crew member walk from the hold to (x, y)? (Nearest flood-fill grid point.) */
export function reachable(x: number, y: number) {
  const i = Math.round((x - REACH_X0) / REACH_STEP), j = Math.round((y - REACH_Y0) / REACH_STEP);
  if (i < 0 || j < 0 || i >= REACH_W || j >= REACH_H) return false;
  return REACHABLE[j * REACH_W + i] === 1 && walkable(x, y);
}

/** Floor points where damage (fires, breaches) can appear: a coarse grid of spots crew can reach. */
export const DAMAGE_SPOTS: Pt[] = (() => {
  const out: Pt[] = [];
  for (let y = 230; y <= 860; y += 22) for (let x = 716; x <= 1046; x += 22) if (reachable(x, y)) out.push({ x, y });
  return out;
})();

/** The nearest walkable point to (x, y), searching outward in rings. */
export function nearestWalkable(x: number, y: number): Pt {
  if (walkable(x, y)) return { x, y };
  for (let r = 4; r < 400; r += 4) for (let a = 0; a < 24; a++) {
    const px = x + Math.cos((a / 24) * Math.PI * 2) * r, py = y + Math.sin((a / 24) * Math.PI * 2) * r;
    if (walkable(px, py)) return { x: px, y: py };
  }
  return { x: 880, y: 600 };
}
