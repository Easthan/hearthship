// Heat, idle hands, and the helper arrow (redesign §3).
//
// - Heat: each tick every thing works out whether it matters right now ("hot"), and whether it
//   needs someone who isn't there (`needsYou`: the TV pulses it). Problems count too.
// - Idle hands: if someone has had nothing to do for a while and there's less going on than
//   there are people, a small spare chore turns up (a short at a station nobody's using).
// - Helper: for each crew member, the most useful job for them right now (an arrow on the TV and
//   a hint on their phone), worked out a few times a second by a greedy assignment.
// Places, pirates and the Devourer are the real events now (places.ts, threats.ts, flow.ts).

import { canPut, nearThing, placeTileFor, suggestTile } from "./build.ts";
import { hatchWork } from "./ferry.ts";
import { tileCenter } from "./grid.ts";
import { machineWanted } from "./machines.ts";
import { gunTargets } from "./threats.ts";
import { T } from "./tuning.ts";
import type { Crew, GameState, Helper, HelperKind, Thing } from "./types.ts";

/** Is something out there for the guns (in sight)? */
export const gunWork = (s: GameState) => gunTargets(s).some((t) => Math.hypot(t.x - s.ship.pos.x, t.y - s.ship.pos.y) < Math.min(s.ship.sight, 1500));

export function updateHeat(s: GameState) {
  const ship = s.ship, m = s.moth;
  const guns = gunWork(s);
  const shellsLow = s.things.some((t) => t.gun && t.gun.ammo < t.gun.maxAmmo * 0.3);
  const snack = s.passengers.some((p) => p.want === "snack" && p.mode === "seated");
  const breach = s.damage.some((d) => d.kind === "breach") && !s.crew.some((c) => c.carrying === "patch");
  let hot = 0;
  for (const t of s.things) {
    let h = 0;
    switch (t.kind) {
      case "helm": h = s.phase === "system" ? 1 : 0; break;
      case "gun": h = guns || (m?.here && m.eyesOpen > 0) ? 1 : 0; break;
      case "hatch": h = hatchWork(s, t) !== null ? 1 : s.flotsam.some((f) => f.inReach) ? 0.4 : 0; break;
      case "crank": h = ship.needle >= T.needleGreen ? 1 : ship.needle * 0.8; break;
      case "core": h = m?.here && m.eyesOpen > 0 && s.core.bank.length > 0 ? 1 : s.crew.some((c) => c.carryCargo !== null) ? 0.6 : 0; break;
      case "lever": h = s.jump.full && s.stop?.system !== "boss" ? 1 : 0; break;
      case "ammo": h = shellsLow && guns ? 1 : 0; break;
      case "snacks": h = snack ? 1 : 0; break;
      case "patches": h = breach ? 1 : 0; break;
      case "lamp": h = ((m?.dust ?? 0) > 0 || ship.inNebula) ? 0.6 : 0; break;
      default: h = 0;
    }
    if (t.kind === "machine") h = t.load > 0 ? 0 : machineWanted(s, t) ? 1 : 0.4;
    if (t.shorted) h = 1;
    t.heat = h;
    t.hot = h >= 0.5;
    if (t.hot && !t.shorted) hot++; // (a short counts as its problem)
    const tended = t.user !== null || t.arm !== null || s.crew.some((c) => !c.station && nearThing(c, t) && (c.working || c.job?.id === t.id));
    t.needsYou = t.hot && !tended;
  }
  s.director.hotNow = hot + s.damage.length;
}

/**
 * Each tick in a system. (The "idle hands" chores are gone, 17 Dec critic pass: nothing breaks
 * unless something visibly hits the ship. Hands are filled by real work outside instead: loose
 * scrap at the hatch, passengers, pirates who come out to meet you, traders.)
 */
export function updateDirector(s: GameState, dt: number) {
  const d = s.director;
  d.hotTarget = T.hotTarget(s.crew.length);
  // The trouble budget's running average decays (hurt() in damage.ts adds each hit).
  d.trouble = Math.max(0, d.trouble - (d.trouble * dt) / T.troubleWindow);
  d.troubleCap = T.troubleCap(s.crew.length);
}

export function startDirector(s: GameState) {
  const d = s.director;
  d.trouble = 0;
  d.troubleCap = T.troubleCap(s.crew.length);
  d.choreIn = 4;
  d.hotTarget = T.hotTarget(s.crew.length);
  d.hotNow = 0;
}

// ------------------------------------------------------------------ the helper arrow

interface JobSpot { kind: HelperKind; x: number; y: number; thing: number | null; value: number; hands: number }

/** Jobs open right now, with how much each matters. */
export function openJobs(s: GameState): JobSpot[] {
  const out: JobSpot[] = [];
  const add = (kind: HelperKind, x: number, y: number, thing: number | null, value: number, hands = 1) => out.push({ kind, x, y, thing, value, hands });
  if (s.phase === "build") {
    const b = s.build;
    for (const box of s.boxes) {
      if (box.carriedBy !== null) continue;
      if (box.state === "owned") add("box", box.x, box.y, box.id, 8);
      else if ((b?.freeLeft ?? 0) > 0 && box.from !== "trader") add("box", box.x, box.y, box.id, 6);
      else if (s.ship.scrap >= box.price) add("buy", box.x, box.y, box.id, 2);
    }
    return out;
  }
  if (s.phase !== "system") return out;
  for (const d of s.damage) add("repair", d.x, d.y, d.id, d.kind === "fire" ? 9 : 8);
  for (const e of s.enemies) if (e.mode === "latched") add("prise", e.insideX, e.insideY, e.id, 6);
  for (const t of s.things) {
    if (t.shorted) continue;
    const v = (t.hot ? 7 : t.heat * 5);
    switch (t.kind) {
      case "helm": add("helm", t.ax, t.ay, t.id, 10); break;
      case "gun": if (t.hot) add("gun", t.ax, t.ay, t.id, 7.5); break;
      // (Two can hold a hatch's line: it comes in faster. The second only once nothing better's open.)
      case "hatch": if (t.heat > 0) add("hatch", t.ax, t.ay, t.id, v + 0.5, t.heat >= 1 ? 2 : 1); break;
      case "crank": if (s.ship.needle > 0.25) add("crank", t.x, t.y, t.id, 2 + s.ship.needle * 6); break;
      case "machine": if (t.load < 0.25) add("crank", t.x, t.y, t.id, t.hot ? 6 : 3); break;
      case "core": if (t.hot) add("core", t.x, t.y, t.id, 6); break;
      case "lever": if (t.hot) add("lever", t.x, t.y, t.id, 9.5); break;
      case "ammo": if (t.hot) add("ammo", t.x, t.y, t.id, 6); break;
      case "snacks": if (t.hot) add("snack", t.x, t.y, t.id, 5); break;
      case "patches": if (t.hot) add("patch", t.x, t.y, t.id, 4); break;
      default: break;
    }
  }
  for (const b of s.boxes) if (b.carriedBy === null && b.from === "trader" && s.ship.scrap >= b.price) add("buy", b.x, b.y, b.id, 3);
  for (const b of s.boxes) if (b.carriedBy === null && b.state === "owned") add("box", b.x, b.y, b.id, 3);
  return out;
}

/** What a crew member is in the middle of, as a helper (they should carry on). */
function ongoing(s: GameState, c: Crew): Helper | null {
  if (c.station) {
    const t = s.things.find((x) => x.id === c.stationThing);
    return t ? { kind: c.station === "gun" ? "gun" : "helm", x: t.ax, y: t.ay, thing: t.id } : null;
  }
  if (c.carryBox !== null) {
    const box = s.boxes.find((b) => b.id === c.carryBox);
    if (!box || box.item === "repair") return null;
    const tile = suggestTile(s, box.item, null);
    if (!tile) return null;
    const p = tileCenter(tile.tx, tile.ty);
    return { kind: "place", x: p.x, y: p.y, thing: null };
  }
  if (c.carryCargo !== null) {
    const core = s.things.find((t) => t.kind === "core");
    if (core) return { kind: "cargo", x: core.x, y: core.y, thing: core.id };
  }
  if (c.carrying === "shells") {
    const g = s.things.filter((t) => t.gun).sort((a, b) => a.gun!.ammo - b.gun!.ammo)[0];
    if (g) return { kind: "load", x: g.ax, y: g.ay, thing: g.id };
  }
  if (c.carrying === "snack") {
    const p = s.passengers.find((x) => x.want === "snack" && x.mode === "seated");
    if (p) return { kind: "serve", x: p.x, y: p.y, thing: null };
  }
  if (c.carrying === "patch") {
    const d = s.damage.find((x) => x.kind === "breach");
    if (d) return { kind: "repair", x: d.x, y: d.y, thing: d.id };
  }
  if (c.job && c.working) {
    const t = s.things.find((x) => x.id === c.job!.id);
    const d = s.damage.find((x) => x.id === c.job!.id);
    if (d) return { kind: "repair", x: d.x, y: d.y, thing: d.id };
    if (t) return { kind: (t.kind === "hatch" ? "hatch" : t.kind === "crank" || t.kind === "machine" ? "crank" : t.kind === "lever" ? "lever" : "core") as HelperKind, x: t.x, y: t.y, thing: t.id };
  }
  return null;
}

/** Recompute everyone's helper (a few times a second). */
export function updateHelpers(s: GameState) {
  if (s.phase !== "system" && s.phase !== "build") { for (const c of s.crew) c.helper = null; return; }
  const jobs = openJobs(s);
  const taken = new Map<JobSpot, number>();
  const free: Crew[] = [];
  for (const c of s.crew) {
    const h = ongoing(s, c);
    c.helper = h;
    if (h) {
      const j = jobs.find((x) => x.kind === h.kind && x.thing === h.thing) ?? jobs.find((x) => x.thing === h.thing && h.thing !== null);
      if (j) taken.set(j, (taken.get(j) ?? 0) + 1);
    } else free.push(c);
  }
  // Greedy: the best (value minus walking distance) pair first.
  while (free.length) {
    let best: { c: Crew; j: JobSpot; v: number } | null = null;
    for (const c of free) for (const j of jobs) {
      if ((taken.get(j) ?? 0) >= j.hands) continue;
      const v = j.value - Math.hypot(j.x - c.x, j.y - c.y) / 120 - ((taken.get(j) ?? 0) > 0 ? 6 : 0);
      if (!best || v > best.v) best = { c, j, v };
    }
    if (!best) break;
    taken.set(best.j, (taken.get(best.j) ?? 0) + 1);
    best.c.helper = { kind: best.j.kind, x: best.j.x, y: best.j.y, thing: best.j.thing };
    free.splice(free.indexOf(best.c), 1);
  }
  // Build break: nothing left to carry? Ready up.
  if (s.phase === "build") for (const c of free) if (!c.helper && !s.build?.ready[c.id]) c.helper = { kind: "ready", x: c.x, y: c.y, thing: null };
}

/** For bots: would placing this box kind on the tile the crew member faces be fine? */
export const facingOk = (s: GameState, c: Crew, kind: Thing["kind"]) => {
  const p = placeTileFor(s, c, kind, null);
  return p.ok && canPut(s, kind, p.tx, p.ty);
};
