// Crew: walking, and what the big button does where you stand (PlateUp-style context).
//
// - Stick walks you. Carrying something slows you 20%; you carry one thing at a time.
// - Tap near the helm or the gun stool to take it; your stick then steers / aims and holding the
//   button burns / fires. A quick tap (shorter than T.tapMax) lets go.
// - Tap near things to grab them (shell box, patch plate, snack, a power cell, something on the
//   floor) and tap again to use or drop what you carry (load the gun, plate a breach, serve a
//   passenger, plug a cell into a socket, put it back, or drop it).
// - Hold near a job to work it: crank, Core (surge now), lever (jump), crates (crack one), hatch,
//   fire (hold and sweep the stick), welded breach, short. While working you stand still.

import { CORE, SOCKETS, USE, distToRect, nearArea, walkable } from "./layout.ts";
import type { UseId } from "./layout.ts";
import { finishRepair, holdFor, powered } from "./damage.ts";
import { hatchHasDockWork, hatchHasWork, openHatch, serve } from "./ferry.ts";
import { addBead, clutch, startSurge } from "./power.ts";
import { chance } from "./rng.ts";
import { T } from "./tuning.ts";
import { SOCKET_IDS } from "./types.ts";
import type { ButtonIcon, Crew, GameState, Input, ItemKind, Job, SocketId, StickStation } from "./types.ts";

/** What pressing the button would do right now. */
export type Act =
  | { k: "none" }
  | { k: "take"; st: StickStation }
  | { k: "load" }
  | { k: "plate"; id: number }
  | { k: "serve"; id: number }
  | { k: "socket"; socket: SocketId }
  | { k: "return" }
  | { k: "drop" }
  | { k: "pickItem"; id: number }
  | { k: "pickCell"; id: number }
  | { k: "grab"; item: "shells" | "patch" | "snack" }
  | { k: "job"; job: Job };


const REPAIR_REACH = 50; // crew stand 48 px apart, so two can work one breach from either side
const SERVE_REACH = 58;
const near = (c: Crew, id: UseId) => nearArea(c.x, c.y, USE[id]);
const SOCKET_REACH = 26;
const nearSocket = (c: Crew, id: SocketId) => distToRect(c.x, c.y, SOCKETS[id].rect) <= SOCKET_REACH;

/** Where a carried item came from (tapping there puts it back). */
const SOURCE: Record<Exclude<ItemKind, "cell">, UseId> = { shells: "ammo", patch: "patches", snack: "snacks" };

const JOB_ICON: Record<Job["kind"], ButtonIcon> = {
  crank: "crank", core: "bolt", lever: "lever", crack: "crate", hatch: "hatch", fire: "fire", breach: "weld", short: "wrench", ready: "ready",
};

/** Decide what the button does for this crew member here, and which icon the phone shows. */
export function contextOf(s: GameState, c: Crew): { icon: ButtonIcon; act: Act } {
  if (c.station) return { icon: c.station === "gun" ? "gun" : "wheel", act: { k: "none" } };

  if (c.carrying) {
    const it = c.carrying;
    if (it === "shells" && near(c, "gun") && s.ship.gun.ammo < s.ship.gun.maxAmmo) return { icon: "shells", act: { k: "load" } };
    if (it === "patch") {
      const b = nearestDamage(s, c, (d) => d.kind === "breach" && !d.plated);
      if (b) return { icon: "patch", act: { k: "plate", id: b.id } };
    }
    if (it === "snack") {
      const p = s.passengers.filter((p) => p.want === "snack" && p.mode === "seated")
        .find((p) => Math.hypot(p.x - c.x, p.y - c.y) < SERVE_REACH);
      if (p) return { icon: "snack", act: { k: "serve", id: p.id } };
    }
    if (it === "cell") {
      const free = SOCKET_IDS.filter((id) => s.sockets[id].cell === null && nearSocket(c, id));
      free.sort((a, b) => distToRect(c.x, c.y, SOCKETS[a].rect) - distToRect(c.x, c.y, SOCKETS[b].rect));
      if (free.length) return { icon: "cell", act: { k: "socket", socket: free[0] } };
    }
    if (it !== "cell" && near(c, SOURCE[it])) return { icon: "hand", act: { k: "return" } };
    return { icon: "hand", act: { k: "drop" } };
  }

  // Damage first: it's what matters most when you're standing on it.
  const d = nearestDamage(s, c, (d) => d.kind !== "breach" || d.plated);
  if (d) return { icon: JOB_ICON[d.kind], act: { k: "job", job: { kind: d.kind, id: d.id } } };

  // Something gnawing the hull right here: prise it off.
  for (const e of s.enemies) {
    if (e.mode === "latched" && e.hp > 0 && Math.hypot(e.insideX - c.x, e.insideY - c.y) <= T.priseReach)
      return { icon: "wrench", act: { k: "job", job: { kind: "short", id: e.id, prise: true } } };
  }

  // Otherwise the nearest thing in reach wins (stations sit close together in the hold).
  let best: { icon: ButtonIcon; act: Act } = { icon: "hand", act: { k: "none" } }, bestD = Infinity;
  const offer = (dist: number, reach: number, icon: ButtonIcon, act: Act) => {
    if (dist <= reach && dist < bestD) { bestD = dist; best = { icon, act }; }
  };
  const area = (id: UseId) => distToRect(c.x, c.y, USE[id].area);
  const job = (kind: Job["kind"]): Act => ({ k: "job", job: { kind, id: 0 } });
  if (s.jump.full && s.stop?.kind !== "boss") offer(area("lever"), USE.lever.reach, "lever", job("lever"));
  offer(area("core"), USE.core.reach, "bolt", job("core"));
  offer(area("crank"), USE.crank.reach, "crank", job("crank"));
  if (s.stations.helm.user === null) offer(area("helm"), USE.helm.reach, "wheel", { k: "take", st: "helm" });
  if (s.stations.gun.user === null) offer(area("gun"), USE.gun.reach, "gun", { k: "take", st: "gun" });
  if (hatchHasWork(s)) offer(area("hatch"), USE.hatch.reach, "hatch", job("hatch"));
  for (const id of SOCKET_IDS) {
    const cell = s.sockets[id].cell;
    if (cell !== null) offer(distToRect(c.x, c.y, SOCKETS[id].rect), SOCKET_REACH, "cell", { k: "pickCell", id: cell });
  }
  for (const x of s.cells) if (x.socket === null && x.carriedBy === null) offer(Math.hypot(x.x - c.x, x.y - c.y), 34, "cell", { k: "pickCell", id: x.id });
  for (const x of s.items) offer(Math.hypot(x.x - c.x, x.y - c.y), 34, x.kind, { k: "pickItem", id: x.id });
  offer(area("ammo"), USE.ammo.reach, "shells", { k: "grab", item: "shells" });
  if (s.ship.crates + s.ship.heavyCrates > 0) offer(area("crates"), USE.crates.reach, "crate", job("crack"));
  offer(area("patches"), USE.patches.reach, "patch", { k: "grab", item: "patch" });
  offer(area("snacks"), USE.snacks.reach, "snack", { k: "grab", item: "snack" });
  return best;
}

function nearestDamage(s: GameState, c: Crew, ok: (d: GameState["damage"][number]) => boolean) {
  let best = null as GameState["damage"][number] | null, bd = REPAIR_REACH;
  for (const d of s.damage) {
    if (!ok(d)) continue;
    const dd = Math.hypot(d.x - c.x, d.y - c.y);
    if (dd < bd) { bd = dd; best = d; }
  }
  return best;
}

/**
 * The icon a phone's big button should show for this crew member right now, in any phase.
 * (Ship phases use the context above; the shop shows a cart or Ready; the fork a wheel.)
 */
export function buttonIcon(s: GameState, crew: number): ButtonIcon {
  const c = s.crew[crew];
  if (!c) return "none";
  switch (s.phase) {
    case "lobby": return "ready";
    case "shop": case "port": {
      const over = s.shop?.over[crew] ?? -1;
      const it = s.shop?.items[over];
      return !it ? "hand" : it.kind === "ready" ? "ready" : it.sold ? "none" : "cart";
    }
    case "fork": return "wheel";
    case "won": case "lost": return "ready";
    default: return contextOf(s, c).icon;
  }
}

// ------------------------------------------------------------------ each tick

/** Inputs for ship phases (lobby, launch, stop, jump): walking, stations, carrying, jobs. */
export function updateCrew(s: GameState, inputs: readonly Input[], dt: number) {
  const action = s.phase === "stop";
  for (const st of Object.values(s.stations)) if (st.id !== "helm" && st.id !== "gun") st.user = null;
  s.ship.steer = 0;
  s.ship.burning = false;
  s.ship.gun.trigger = false;
  for (const d of s.damage) d.holders = 0;
  // Two-person jobs: who's holding on which this tick (worked out after everyone has moved).
  const pairs = new Map<number, Crew[]>();

  for (const c of s.crew) {
    const inp = inputs[c.id] ?? { sx: 0, sy: 0, btn: false, shout: false };
    const pressed = inp.btn && !c.btnPrev, released = !inp.btn && c.btnPrev;
    const pressLen = c.btnHeld; // how long the press that may just have ended lasted
    c.btnHeld = inp.btn ? c.btnHeld + dt : 0;
    c.working = false;
    shout(s, c, inp, dt);

    // Stick deadzone, rescaled so just past the deadzone is slow.
    let sx = inp.sx, sy = inp.sy;
    const m = Math.hypot(sx, sy);
    if (m < T.deadZone) { sx = 0; sy = 0; } else { const k = Math.min(1, (m - T.deadZone) / (1 - T.deadZone)) / m; sx *= k; sy *= k; }

    if (s.phase === "lobby") { walk(s, c, sx, sy, dt); c.btnPrev = inp.btn; continue; }

    if (pressed) {
      c.tookThisPress = false;
      if (!c.station) press(s, c);
    }
    if (released && c.station && !c.tookThisPress && pressLen < T.tapMax) leave(s, c);

    if (c.station === "helm") {
      const st = s.stations.helm;
      c.x = USE.helm.spot.x; c.y = USE.helm.spot.y; c.walking = false; c.facing = -Math.PI / 2;
      if (!st.shorted) {
        s.ship.steer = sx;
        s.ship.burning = inp.btn;
        c.working = Math.abs(sx) > 0.2 || st.hot;
      }
    } else if (c.station === "gun") {
      const st = s.stations.gun;
      c.x = USE.gun.spot.x; c.y = USE.gun.spot.y; c.walking = false;
      if (Math.hypot(sx, sy) > 0.3) s.ship.gun.want = Math.atan2(sy, sx);
      c.facing = s.ship.gun.yaw;
      if (!st.shorted) {
        s.ship.gun.trigger = inp.btn;
        c.working = st.hot || inp.btn;
      }
    } else if (c.job && inp.btn) {
      work(s, c, sx, sy, dt, pairs);
      c.walking = false;
    } else {
      c.job = null;
      walk(s, c, sx, sy, dt);
    }
    c.btnPrev = inp.btn;

    // Busy or idle (action phases only): working, carrying, walking somewhere, or on a hot station.
    if (action) {
      const busy = c.working || c.walking || (c.carrying !== null) || (c.station !== null && s.stations[c.station].hot);
      c.stats.activeTime += dt;
      if (busy) { c.stats.busyTime += dt; c.stats.idleNow = 0; }
      else { c.stats.idleNow += dt; c.stats.longestIdle = Math.max(c.stats.longestIdle, c.stats.idleNow); }
    }
  }
  workPairs(s, pairs, dt);
  separate(s);
  // Pulls, openings and cracks reset when nobody is holding them.
  for (const id of ["lever", "hatch", "crates", "core"] as const) if (s.stations[id].user === null) s.stations[id].progress = 0;
  // Carried cells follow their carrier.
  for (const cell of s.cells) if (cell.carriedBy !== null) { cell.x = s.crew[cell.carriedBy].x; cell.y = s.crew[cell.carriedBy].y; }
}

function shout(s: GameState, c: Crew, inp: Input, dt: number) {
  c.sinceShout += dt;
  if (inp.shout && c.hop === 0) { c.hopV = 260; c.sinceShout = 0; s.events.push({ type: "shout", crew: c.id }); }
  if (c.hopV || c.hop) {
    c.hop += c.hopV * dt; c.hopV -= 1400 * dt;
    if (c.hop <= 0) { c.hop = 0; c.hopV = 0; }
  }
}

function walk(s: GameState, c: Crew, sx: number, sy: number, dt: number) {
  const speed = T.walkSpeed * (c.carrying ? T.carrySlow : 1);
  c.walking = sx !== 0 || sy !== 0;
  if (!c.walking) return;
  c.facing = Math.atan2(sy, sx);
  const nx = c.x + sx * speed * dt, ny = c.y + sy * speed * dt;
  if (walkable(nx, ny)) { c.x = nx; c.y = ny; }
  else if (walkable(nx, c.y)) c.x = nx;
  else if (walkable(c.x, ny)) c.y = ny;
  else c.walking = false;
  void s;
}

/**
 * Nobody overlaps (design §3.1 "you can always find yourself"; nothing clips): crew and walking
 * passengers are kept T.crewSpacing apart, center to center, about the width they're drawn;
 * while one of a pair is walking, T.passSpacing (they brush shoulders squeezing past: the wreck's
 * aisles beside the sockets and crates are only about 54 px wide).
 * Someone at a station or holding a job stands firm and the other one moves; seated passengers
 * stand firm too. A push that would go into a wall slides along it, or waits for the next tick.
 */
export function separate(s: GameState) {
  type Body = { x: number; y: number; firm: boolean; free: boolean; moving: boolean };
  const bodies: Body[] = s.crew.map((c) => ({ x: c.x, y: c.y, firm: c.station !== null || c.job !== null, free: false, moving: c.walking }));
  const pax = s.passengers.filter((p) => p.mode !== "gone");
  // Passengers are pushed only while walking between seats and the hatch (and then off walls freely: their path follows the floor).
  for (const p of pax) bodies.push({ x: p.x, y: p.y, firm: p.mode === "seated", free: true, moving: p.mode !== "seated" });
  const move = (b: Body, dx: number, dy: number) => {
    if (b.free || walkable(b.x + dx, b.y + dy)) { b.x += dx; b.y += dy; }
    else if (walkable(b.x + dx, b.y)) b.x += dx;
    else if (walkable(b.x, b.y + dy)) b.y += dy;
  };
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j];
      if (a.firm && b.firm) continue;
      // Someone walking may squeeze past (the hold's aisles are barely two crew wide), and closer
      // still past someone busy at a job, who can't step aside.
      const gap = (a.moving && b.firm) || (b.moving && a.firm) ? T.squeezeSpacing
        : a.moving || b.moving ? T.passSpacing : T.crewSpacing;
      if (i >= s.crew.length && j >= s.crew.length && (a.firm || b.firm)) continue; // passengers mind their own seats
      let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d >= gap) continue;
      if (d < 0.01) { dx = (i + j) % 2 ? 1 : -1; dy = 0.3; d = Math.hypot(dx, dy); } // exactly on top: a fixed nudge (deterministic)
      const over = gap - d;
      let ux = dx / d, uy = dy / d;
      // Two walking into each other: push them apart sideways as well (each keeps to its right),
      // so they slide past instead of shoving head-on in an aisle.
      if (a.moving && b.moving) { const rx = (ux - uy) * Math.SQRT1_2, ry = (uy + ux) * Math.SQRT1_2; ux = rx; uy = ry; }
      if (a.firm) move(b, ux * over, uy * over);
      else if (b.firm) move(a, -ux * over, -uy * over);
      else { move(a, -ux * over / 2, -uy * over / 2); move(b, ux * over / 2, uy * over / 2); }
    }
  }
  s.crew.forEach((c, i) => { if (!c.station) { c.x = bodies[i].x; c.y = bodies[i].y; } });
  pax.forEach((p, k) => { if (p.mode !== "seated") { const b = bodies[s.crew.length + k]; p.x = b.x; p.y = b.y; } });
}

function press(s: GameState, c: Crew) {
  const { act } = contextOf(s, c);
  switch (act.k) {
    case "take":
      if (s.stations[act.st].user !== null) return;
      c.station = act.st; c.tookThisPress = true; c.job = null;
      s.stations[act.st].user = c.id;
      s.events.push({ type: "take", crew: c.id, station: act.st });
      return;
    case "load": {
      const gun = s.ship.gun;
      gun.ammo = gun.maxAmmo;
      c.carrying = null;
      addBead(s, "delivery", c.id, USE.gun.spot.x, USE.gun.spot.y);
      s.events.push({ type: "loaded", crew: c.id });
      return;
    }
    case "plate": {
      const d = s.damage.find((x) => x.id === act.id);
      if (d) { d.plated = true; c.carrying = null; s.events.push({ type: "plated", id: d.id, by: c.id }); }
      return;
    }
    case "serve": {
      const p = s.passengers.find((x) => x.id === act.id);
      if (p) { serve(s, p, c.id); c.carrying = null; }
      return;
    }
    case "socket": {
      const cell = s.cells[c.carryCell!];
      cell.socket = act.socket; cell.carriedBy = null;
      cell.x = s.sockets[act.socket].x; cell.y = s.sockets[act.socket].y;
      s.sockets[act.socket].cell = cell.id;
      c.carrying = null; c.carryCell = null;
      s.events.push({ type: "cellMoved", cell: cell.id, socket: act.socket });
      return;
    }
    case "return":
      s.events.push({ type: "drop", crew: c.id, item: c.carrying! });
      c.carrying = null;
      return;
    case "drop": {
      const it = c.carrying!;
      if (it === "cell") {
        const cell = s.cells[c.carryCell!];
        cell.carriedBy = null; cell.x = c.x; cell.y = c.y;
        c.carryCell = null;
        s.events.push({ type: "cellMoved", cell: cell.id, socket: null });
      } else s.items.push({ id: s.nextId++, kind: it, x: c.x, y: c.y });
      c.carrying = null;
      s.events.push({ type: "drop", crew: c.id, item: it });
      return;
    }
    case "pickItem": {
      const it = s.items.find((x) => x.id === act.id);
      if (!it) return;
      s.items = s.items.filter((x) => x !== it);
      c.carrying = it.kind;
      s.events.push({ type: "pickup", crew: c.id, item: it.kind });
      return;
    }
    case "pickCell": {
      const cell = s.cells[act.id];
      if (cell.socket) s.sockets[cell.socket].cell = null;
      cell.socket = null; cell.carriedBy = c.id;
      c.carrying = "cell"; c.carryCell = cell.id;
      s.events.push({ type: "pickup", crew: c.id, item: "cell" });
      s.events.push({ type: "cellMoved", cell: cell.id, socket: null });
      return;
    }
    case "grab":
      c.carrying = act.item;
      s.events.push({ type: "pickup", crew: c.id, item: act.item });
      return;
    case "job":
      c.job = act.job;
      return;
    case "none":
      return;
  }
}

function leave(s: GameState, c: Crew) {
  const st = c.station!;
  s.stations[st].user = null;
  c.station = null;
  s.events.push({ type: "leave", crew: c.id, station: st });
}

/** Let go of everything (phase changes): stations, jobs. Carried things stay carried. */
export function releaseAll(s: GameState) {
  for (const c of s.crew) { if (c.station) leave(s, c); c.job = null; }
}

/** How fast work goes where this crew member stands (the moth's dust darkens rooms). */
function workRate(s: GameState, c: Crew) {
  const m = s.moth;
  if (!m) return 1;
  const dark = c.y < 492 ? m.dark.cockpit > 0 : m.dark.hold > 0;
  return dark && !powered(s, "lamps") ? T.darkWorkMult : 1;
}

/** One tick of holding the button on a job. */
function work(s: GameState, c: Crew, sx: number, sy: number, dt: number, pairs: Map<number, Crew[]>) {
  const job = c.job!;
  const rate = workRate(s, c) * dt;
  switch (job.kind) {
    case "crank": {
      const st = s.stations.crank;
      if (!near(c, "crank") || st.shorted) return;
      st.user = c.id;
      if (s.ship.needle <= 0.02) return; // nothing to bring back
      s.ship.needle = Math.max(0, s.ship.needle - T.needleCrank * rate);
      st.progress += rate / T.tuneEvery;
      c.working = true;
      if (st.progress >= 1) { st.progress = 0; addBead(s, "tune", c.id, st.x, st.y); }
      return;
    }
    case "core": {
      const st = s.stations.core;
      if (!near(c, "core") || st.shorted || s.phase !== "stop") return;
      st.user = c.id;
      if (!s.core.bank.length || s.surge) return;
      st.progress += rate / T.coreHold;
      c.working = true;
      if (st.progress >= 1) { st.progress = 0; startSurge(s, false); c.job = null; }
      return;
    }
    case "lever": {
      const st = s.stations.lever;
      if (!near(c, "lever") || !s.jump.full || s.phase !== "stop") return;
      st.user = c.id;
      st.progress = Math.min(1, st.progress + dt / T.leverHold); // the lever ignores the dark
      c.working = true;
      return; // flow.ts sees progress 1 and jumps
    }
    case "crack": {
      const st = s.stations.crates;
      if (!near(c, "crates") || s.ship.crates + s.ship.heavyCrates <= 0) return;
      st.user = c.id;
      c.working = true;
      // Only heavy crates left: a two-person job (workPairs below).
      if (s.ship.crates <= 0) { join(pairs, HEAVY, c); return; }
      st.progress += rate / T.crackHold;
      c.working = true;
      if (st.progress >= 1) {
        st.progress = 0;
        s.ship.crates--;
        addBead(s, "delivery", c.id, st.x, st.y);
        const scrap = chance(s, 0.35) ? 1 : 0;
        s.ship.scrap += scrap; s.log.scrapEarned += scrap;
        s.events.push({ type: "crateCracked", by: c.id, scrap });
        c.job = null;
      }
      return;
    }
    case "hatch": {
      const st = s.stations.hatch;
      if (!near(c, "hatch") || st.shorted) return;
      st.user = c.id;
      if (s.moth?.grab) { c.working = true; return; } // holding the cutter at the airlock (boss.ts)
      if (!hatchHasWork(s)) return;
      // Pulling in floating scrap is quick; opening the whole door for a dock or passengers isn't.
      st.progress += rate / (hatchHasDockWork(s) ? T.hatchHold : T.catchHold);
      c.working = true;
      if (st.progress >= 1) { st.progress = 0; openHatch(s, c.id); c.job = null; }
      return;
    }
    case "fire": case "breach": case "short": {
      if (job.prise) { prise(s, c, job.id, rate); return; }
      const d = s.damage.find((x) => x.id === job.id);
      if (!d) { c.job = null; return; }
      if (Math.hypot(d.x - c.x, d.y - c.y) > REPAIR_REACH) return;
      if (d.kind === "fire" && Math.hypot(sx, sy) < T.sweepMin) return; // fires need the sweep
      c.working = true;
      c.facing = Math.atan2(d.y - c.y, d.x - c.x);
      d.holders++;
      // A big breach takes two welders at once (workPairs below).
      if (d.hands === 2) { join(pairs, d.id, c); return; }
      d.progress += rate / holdFor(d.kind);
      if (d.progress >= 1) { finishRepair(s, d, c.id); c.job = null; }
      return;
    }
    case "ready":
      return;
  }
}

/** Prising a latched leech or larva off the hull from inside: Repair power, and it's gone. */
function prise(s: GameState, c: Crew, id: number, rate: number) {
  const e = s.enemies.find((x) => x.id === id);
  if (!e || e.mode !== "latched" || e.hp <= 0) { c.job = null; return; }
  if (Math.hypot(e.insideX - c.x, e.insideY - c.y) > T.priseReach) return;
  c.working = true;
  c.facing = Math.atan2(e.y - c.y, e.x - c.x);
  e.prise += rate / T.priseHold;
  if (e.prise < 1) return;
  e.hp = 0;
  addBead(s, "repair", c.id, e.insideX, e.insideY);
  s.log.kills++;
  s.log.prised++;
  c.stats.kills++;
  s.events.push({ type: "kill", id: e.id, kind: e.kind, x: e.x, y: e.y, by: c.id });
  c.job = null;
}

/** The pairs key for the heavy crate (damage ids are never negative). */
const HEAVY = -1;
function join(pairs: Map<number, Crew[]>, key: number, c: Crew) {
  const list = pairs.get(key);
  if (list) list.push(c); else pairs.set(key, [c]);
}

/** Two-person jobs move only while two crew hold on together; both get a Clutch heart. */
function workPairs(s: GameState, pairs: Map<number, Crew[]>, dt: number) {
  for (const [key, cs] of pairs) {
    if (cs.length < 2) continue;
    const [a, b] = cs;
    const rate = Math.min(workRate(s, a), workRate(s, b)) * dt;
    if (key === HEAVY) {
      const st = s.stations.crates;
      if (s.ship.heavyCrates <= 0) continue;
      st.progress += rate / T.heavyCrackHold;
      if (st.progress < 1) continue;
      st.progress = 0;
      s.ship.heavyCrates--;
      addBead(s, "delivery", a.id, st.x, st.y);
      addBead(s, "delivery", b.id, st.x, st.y);
      s.ship.scrap += 1; s.log.scrapEarned += 1;
      s.events.push({ type: "crateCracked", by: a.id, scrap: 1, heavy: true });
      clutch(s, "crate", [a.id, b.id], st.x, st.y);
      for (const m of cs) m.job = null;
      continue;
    }
    const d = s.damage.find((x) => x.id === key);
    if (!d) continue;
    d.progress += rate / holdFor(d.kind);
    if (d.progress >= 1) { finishRepair(s, d, a.id, b.id); for (const m of cs) m.job = null; }
  }
}

/** The Core's center, for bots and tests. */
export const CORE_AT = { x: CORE.x, y: CORE.y };
