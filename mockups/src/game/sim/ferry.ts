// The hatch and its jobs (redesign §2): hold a hatch to
// - catch floating pieces in reach outside it (Catch power, some scrap),
// - take a distress pod's passenger aboard (pull alongside first),
// - dock with a trader (its wares appear on the pad),
// - drop a passenger off at the planet they point to (Delivery power, a tip),
// - cut a crate loose from a derelict alongside (it comes aboard as cargo),
// - and with nothing in reach, fire the grapple at a piece further out and reel it in.
// Ore, salvage and loot come aboard as CARGO crates (GameState.cargo): they hook onto the overhead
// cargo rail inside the hatch and ride to the Core by themselves (no floor clutter, no hauling).
// Passengers get hungry again now and then.
// Passengers sit on a bunk (or stand near the hatch), want a snack if there's a shelf, then want
// to go to their planet. Nothing here can fail: grumpy passengers just tip less.
// Flotsam is WORLD FRAME; hatches, passengers and beads are SHIP FRAME.

import { makeOffers, putOnPad, thingsOf } from "./build.ts";
import { GRID_H, GRID_W, HULL_REACH, SHIP_CENTER, TILE, clearOfHull, idx, tileAt, tileCenter, tileKind, tileOpen, toShip, toWorld } from "./grid.ts";
import { roomsOf } from "./hull.ts";
import { missionStep } from "./missions.ts";
import { navStep } from "./nav.ts";
import { finishPlace, markActive } from "./places.ts";
import { ARM, addBead, clutch } from "./power.ts";
import { chance, int } from "./rng.ts";
import { T } from "./tuning.ts";
import type { Cargo, Flotsam, GameState, Passenger, Place, Thing, Vec } from "./types.ts";

export const SPECIES = ["Plobbit", "Zirra", "Mmkt", "Oolo", "Fennik", "Quib"];
const WALK = 85;

/** A hatch's outside point (WORLD FRAME): where it catches and docks. */
export function hatchPoint(s: GameState, h: Thing): Vec {
  return toWorld(s, h.x + Math.cos(h.facing) * TILE * 0.8, h.y + Math.sin(h.facing) * TILE * 0.8);
}
/** How far a hatch reaches to catch (a socket beside it stretches the arm). */
export const hatchReach = (h: Thing) => T.catchReach * (h.powered ? T.hatchSocketReach : 1);

export type HatchWork =
  | { kind: "cut"; hold: number }
  | { kind: "drop"; hold: number; passenger: number }
  | { kind: "board"; hold: number; place: number }
  | { kind: "dock"; hold: number; place: number }
  | { kind: "catch"; hold: number; piece: number }
  | { kind: "salvage"; hold: number }
  | { kind: "reel"; hold: number; piece: number };

const shipSpeed = (s: GameState) => Math.hypot(s.ship.vel.x, s.ship.vel.y);

/** What holding this hatch would do right now, or null if nothing. */
export function hatchWork(s: GameState, h: Thing): HatchWork | null {
  if (s.phase !== "system" || h.shorted) return null;
  if (s.moth?.grab) return { kind: "cut", hold: 1 };
  const sys = s.system;
  if (!sys) return null;
  const p = hatchPoint(s, h);
  const slow = shipSpeed(s) < 160;
  for (const ps of s.passengers) {
    if (ps.want === null || ps.mode !== "seated") continue;
    const dest = sys.places.find((x) => x.id === ps.dest);
    if (dest && Math.hypot(dest.x - p.x, dest.y - p.y) <= dest.r + T.dropReach && slow) return { kind: "drop", hold: T.hatchHold, passenger: ps.id };
  }
  for (const pl of sys.places) {
    if (pl.state !== "waiting" || !slow) continue;
    if (pl.kind === "pod" && Math.hypot(pl.x - p.x, pl.y - p.y) <= T.boardReach) return { kind: "board", hold: T.hatchHold, place: pl.id };
    if (pl.kind === "trader" && Math.hypot(pl.x - p.x, pl.y - p.y) <= pl.r + T.dockReach) return { kind: "dock", hold: T.hatchHold, place: pl.id };
  }
  const sp = sys.setpiece;
  if (sp.kind === "derelict" && (sp.state === "waiting" || sp.state === "active") && sp.caught < sp.count && slow
    && Math.hypot(sp.x - p.x, sp.y - p.y) <= sp.r + T.salvageReach) return { kind: "salvage", hold: T.salvageHold };
  const reach = hatchReach(h);
  let best: Flotsam | null = null, bd = reach;
  for (const f of s.flotsam) {
    const d = Math.hypot(f.x - p.x, f.y - p.y);
    if (d > bd) continue;
    if (Math.hypot(f.vx - s.ship.vel.x, f.vy - s.ship.vel.y) > T.catchSpeed) continue;
    bd = d; best = f;
  }
  if (best) return { kind: "catch", hold: T.catchHold, piece: best.id };
  // The grapple: the nearest piece further out, in front of the hatch, not racing past.
  const fx = Math.cos(h.facing), fy = Math.sin(h.facing);
  let far: Flotsam | null = null, fd = T.reelReach * (h.powered ? T.hatchSocketReach : 1);
  for (const f of s.flotsam) {
    if (f.reel >= 0 && f.reel !== h.id) continue;
    const dx = f.x - p.x, dy = f.y - p.y, d = Math.hypot(dx, dy);
    if (d > fd || dx * fx + dy * fy < -40) continue;
    if (Math.hypot(f.vx - s.ship.vel.x, f.vy - s.ship.vel.y) > T.catchSpeed * 1.5) continue;
    fd = d; far = f;
  }
  return far ? { kind: "reel", hold: Infinity, piece: far.id } : null;
}

/**
 * A cargo crate caught through a hatch hooks onto the overhead cargo rail just inside it and rides
 * to the Core by itself (updateCargo): no crates on the floor, no hauling. The catch is the work.
 */
export function cargoAboard(s: GameState, kind: Cargo["kind"], h: Thing, by = -1): Cargo | null {
  const core = s.things.find((t) => t.kind === "core");
  const to = core ? { x: core.x, y: core.y } : { x: h.ax, y: h.ay };
  const c: Cargo = {
    id: s.nextId++, kind, x: h.ax, y: h.ay, carriedBy: null, look: int(s, 1, 0x7fffffff),
    ride: 0, fromX: h.ax, fromY: h.ay, toX: to.x, toY: to.y, by,
  };
  s.cargo.push(c);
  s.events.push({ type: "cargoAboard", cargo: c.id, kind, x: c.x, y: c.y });
  const at = hatchPoint(s, h);
  missionStep(s, "salvage", at.x, at.y);
  return c;
}

/** Crates ride the rail to the Core and drop in: Delivery power (for whoever caught it) and fuel. */
export function updateCargo(s: GameState, dt: number) {
  if (!s.cargo.length) return;
  const sl = s.log.systems[s.log.systems.length - 1];
  for (const c of s.cargo) {
    const len = Math.max(TILE, Math.hypot(c.toX - c.fromX, c.toY - c.fromY));
    c.ride = Math.min(1, c.ride + (dt * T.railSpeed) / len);
    c.x = c.fromX + (c.toX - c.fromX) * c.ride;
    c.y = c.fromY + (c.toY - c.fromY) * c.ride;
    if (c.ride < 1) continue;
    addBead(s, "delivery", c.by, c.toX, c.toY, T.cargoPower);
    s.ship.fuel = Math.min(T.fuelMax, s.ship.fuel + T.cargoFuel);
    if (sl && s.phase === "system") sl.fed++;
    s.events.push({ type: "fed", crew: c.by, x: c.toX, y: c.toY });
  }
  s.cargo = s.cargo.filter((c) => c.ride < 1);
}

/** The helm is holding the ship steady while someone works the hatch (a two-person moment). */
function steadyHelm(s: GameState, by: number) {
  if (by < 0) return -1; // (a helper arm)
  const helm = s.things.find((t) => t.kind === "helm");
  return helm && helm.user !== null && helm.user !== by && shipSpeed(s) < T.steadySpeed ? helm.user : -1;
}

/** A hatch job finished. */
export function doHatch(s: GameState, h: Thing, by: number, w: HatchWork) {
  s.events.push({ type: "hatchOpened", by });
  const sys = s.system!;
  switch (w.kind) {
    case "cut": case "reel": return;
    case "salvage": {
      const sp = sys.setpiece;
      if (sp.kind !== "derelict" || sp.caught >= sp.count) return;
      if (sp.state === "waiting") { sp.state = "active"; }
      sp.caught++;
      sp.progress = sp.caught / Math.max(1, sp.count);
      addBead(s, "catch", by, h.ax, h.ay, T.cargoCatch);
      cargoAboard(s, sp.crate, h, by);
      if (sp.caught >= sp.count) finishDerelict(s);
      return;
    }
    case "catch": {
      const f = s.flotsam.find((x) => x.id === w.piece);
      if (f) catchPiece(s, f, by, h);
      return;
    }
    case "board": {
      const pl = sys.places.find((x) => x.id === w.place);
      if (!pl || pl.state !== "waiting") return;
      for (let i = 0; i < Math.max(1, pl.count); i++) {
        const pax = board(s, pl, h);
        if (i === 0) pl.passenger = pax.id;
        addBead(s, "delivery", by, h.ax, h.ay);
        s.events.push({ type: "board", passenger: pax.id });
        missionStep(s, "rescue", pl.x, pl.y);
      }
      pl.state = "active"; pl.progress = 0.5;
      markActive(s, pl);
      const helm = steadyHelm(s, by);
      if (helm >= 0) clutch(s, "board", [helm, by], h.ax, h.ay);
      return;
    }
    case "dock": {
      const pl = sys.places.find((x) => x.id === w.place);
      if (!pl || pl.state !== "waiting") return;
      pl.state = "active"; pl.pacing = true; pl.timer = 0;
      s.ship.hull = Math.min(s.ship.maxHull, s.ship.hull + T.traderRepair);
      const wares = makeOffers(s, T.traderWares, "trader");
      for (const b of wares) b.trader = pl.id;
      putOnPad(s, wares);
      // (Owned boxes already on the pad stay; wares sit in front of them.)
      s.boxes.push(...wares);
      markActive(s, pl);
      return;
    }
    case "drop": {
      const pax = s.passengers.find((x) => x.id === w.passenger);
      if (!pax) return;
      pax.mode = "gone";
      const bunk = pax.bunk >= 0 ? 1 : 0;
      const tip = pax.happy ? T.tip + (pax.fed || bunk || pax.aboard < 60 ? 1 : 0) + T.bunkTip * roomsOf(s, "lounge") : 0;
      s.ship.scrap += tip;
      s.log.scrapEarned += tip;
      addBead(s, "delivery", by, h.ax, h.ay, pax.happy ? T.happyDropoff : T.value.delivery);
      s.log.passengersServed++;
      s.events.push({ type: "dropoff", passenger: pax.id, tip });
      const helm = steadyHelm(s, by);
      if (helm >= 0) clutch(s, "dropoff", [helm, by], h.ax, h.ay);
      s.passengers = s.passengers.filter((x) => x.mode !== "gone");
      const pod = sys.places.find((x) => x.id === pax.pod);
      const left = s.passengers.filter((x) => x.pod === pax.pod).length;
      if (pod) { pod.progress = 1 - 0.5 * left / Math.max(1, pod.count); if (!left) finishPlace(s, pod); }
      return;
    }
  }
}

/** The derelict is emptied: scrap and a cheer (rooms are earned by missions or bought: build.ts). */
function finishDerelict(s: GameState) {
  const sp = s.system!.setpiece;
  sp.state = "done"; sp.progress = 1; sp.goal = false; sp.needsYou = false;
  const pay = T.derelictScrap + T.salvageScrap;
  s.ship.scrap += pay; s.log.scrapEarned += pay; s.log.placesDone++;
  const sl = s.log.systems[s.log.systems.length - 1];
  if (sl) { sl.scrap += pay; sl.setpieceDone = true; }
  const helm = s.things.find((t) => t.kind === "helm");
  addBead(s, "delivery", helm?.user ?? -1, helm?.x ?? 880, helm?.y ?? 300, T.placePower);
  s.events.push({ type: "derelictDone", x: sp.x, y: sp.y, scrap: pay });
}

/** Pull one piece in through a hatch. */
function catchPiece(s: GameState, f: Flotsam, by: number, h: Thing) {
  s.flotsam = s.flotsam.filter((x) => x !== f);
  const got = s.stop?.catchScrap ?? 0;
  const scrap = chance(s, T.catchScrap[f.kind] ?? 0.3) && got < T.catchScrapMax ? 1 : 0;
  if (s.stop && scrap) s.stop.catchScrap = got + 1;
  s.ship.scrap += scrap;
  s.log.scrapEarned += scrap;
  const log = s.log.systems[s.log.systems.length - 1];
  if (log) log.scrap += scrap;
  // Ore, salvage and loot come aboard as cargo (most of their power comes when it's fed to the
  // Core); loose junk is worth a little less than a place's pieces.
  const cargo = f.kind === "ore" || f.kind === "salvage" || f.kind === "loot";
  addBead(s, "catch", by, h.ax, h.ay, cargo ? T.cargoCatch : f.place < 0 ? T.looseCatch : T.value.catch);
  if (cargo) cargoAboard(s, f.kind as Cargo["kind"], h, by);
  s.log.catches++;
  const c = s.crew[by];
  if (c) c.stats.catches++;
  s.events.push({ type: "caught", id: f.id, kind: f.kind, by, x: f.x, y: f.y, scrap });
  missionStep(s, "catch", f.x, f.y);
  const pl = s.system?.places.find((x) => x.id === f.place);
  if (!pl) return;
  pl.caught++;
  if (pl.kind === "cloud") {
    pl.progress = pl.caught / Math.max(1, pl.count);
    if (pl.state === "waiting") markActive(s, pl);
    // Most of it caught: done (stragglers drift on as loose junk).
    if (pl.progress >= T.cloudDone || !s.flotsam.some((x) => x.place === pl.id)) {
      for (const x of s.flotsam) if (x.place === pl.id) { x.place = -1; x.life = Math.min(x.life, T.junkLife); }
      finishPlace(s, pl);
    }
  }
  if (pl.kind === "comet" && pl.caught === T.bigHaul) {
    // Chasing a comet with the helm and catching at the hatch: a two-person moment.
    const helm = steadyHelmAny(s, by);
    if (helm >= 0) clutch(s, "comet", [helm, by], h.ax, h.ay);
  }
}
function steadyHelmAny(s: GameState, by: number) {
  if (by < 0) return -1;
  const helm = s.things.find((t) => t.kind === "helm");
  return helm && helm.user !== null && helm.user !== by ? helm.user : -1;
}

/** A passenger comes aboard from a pod through a hatch. */
function board(s: GameState, pl: Place, h: Thing): Passenger {
  const species = int(s, 0, SPECIES.length - 1);
  const seat = seatFor(s, h);
  const p: Passenger = {
    id: s.nextId++, species, name: SPECIES[species], x: h.ax, y: h.ay, seatX: seat.x, seatY: seat.y, bunk: seat.bunk, seat: 0,
    mode: "boarding", want: null, dest: pl.dest, pod: pl.id, patience: 1, happy: true, fed: false, aboard: 0, rideLeft: 0, hungryIn: -1,
  };
  s.passengers.push(p);
  return p;
}

/** A free bunk, or else an open floor spot out of the way: away from the Hearth and from where people
 *  work, and not far from the hatch. (Guests in the middle of the deck hid the crew.) */
function seatFor(s: GameState, h: Thing): { x: number; y: number; bunk: number } {
  const taken = new Set(s.passengers.filter((p) => p.mode !== "gone").map((p) => p.bunk));
  const bunk = thingsOf(s, "bunk").find((b) => !taken.has(b.id));
  if (bunk) return { x: bunk.x, y: bunk.y, bunk: bunk.id };
  const used = s.passengers.filter((p) => p.mode !== "gone").map((p) => tileAt(p.seatX, p.seatY));
  const access = new Set(s.things.map((t) => { const a = tileAt(t.ax, t.ay); return idx(a.tx, a.ty); }));
  let best = { x: h.ax, y: h.ay }, bd = Infinity;
  for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++) {
    if (!tileOpen(s, tx, ty) || tileKind(tx, ty) !== "floor" || access.has(idx(tx, ty))) continue;
    if (used.some((u) => u.tx === tx && u.ty === ty)) continue;
    const c = tileCenter(tx, ty), near = Math.hypot(c.x - h.ax, c.y - h.ay);
    const busy = s.things.reduce((a, t) => a + Math.max(0, TILE * 2.5 - Math.hypot(c.x - t.ax, c.y - t.ay)), 0);
    const d = near * 0.25 + busy;
    if (near > TILE * 0.9 && d < bd) { bd = d; best = c; }
  }
  return { ...best, bunk: -1 };
}

/** Hand a snack to a passenger who wants one. */
export function serve(s: GameState, p: Passenger, by: number) {
  p.want = "dropoff";
  p.fed = true;
  p.happy = true;
  p.patience = 1;
  p.hungryIn = T.hungerEvery;
  addBead(s, "delivery", by, p.x, p.y);
  const c = s.crew[by];
  if (c) c.stats.served++;
  s.events.push({ type: "served", passenger: p.id });
}

/** Passengers walk to their seat, want a snack (if there's a shelf), then their planet. */
export function updatePassengers(s: GameState, dt: number) {
  const shelf = s.things.some((t) => t.kind === "snacks");
  for (const p of s.passengers) {
    p.aboard += dt;
    const dist = Math.hypot(p.seatX - p.x, p.seatY - p.y);
    if (p.mode === "boarding") {
      if (dist > 2) {
        const st = dist < 60 ? { dx: (p.seatX - p.x) / dist, dy: (p.seatY - p.y) / dist } : navStep(s, p.x, p.y, p.seatX, p.seatY);
        const step = Math.min(dist, WALK * dt);
        p.x += st.dx * step; p.y += st.dy * step;
      } else {
        p.mode = "seated";
        p.want = shelf ? "snack" : "dropoff";
        p.patience = 1;
      }
      continue;
    }
    if (p.want === "snack") {
      p.patience -= dt / (T.podPatience * (p.bunk >= 0 ? 2 : 1));
      if (p.patience <= 0) {
        p.happy = false; p.patience = 0; p.want = "dropoff"; p.hungryIn = T.hungerEvery;
        s.events.push({ type: "grumpy", passenger: p.id });
      }
    } else if (shelf && p.mode === "seated" && p.hungryIn >= 0) {
      // Hungry again after a while aboard.
      p.hungryIn -= dt;
      if (p.hungryIn <= 0) { p.hungryIn = -1; p.want = "snack"; p.patience = 1; s.events.push({ type: "hungry", passenger: p.id }); }
    }
  }
}

/** A system ends: passengers still aboard get off at the next port (no tip); pieces drift away. */
export function clearFerry(s: GameState) {
  s.passengers = [];
  s.flotsam = [];
}

// ------------------------------------------------------------------ flotsam (WORLD FRAME)

export function spawnPiece(s: GameState, kind: Flotsam["kind"], x: number, y: number, vx: number, vy: number, place: number, life = 9999): Flotsam {
  const f: Flotsam = { id: s.nextId++, kind, x, y, vx, vy, spin: (x * 0.013 + y * 0.007) % (Math.PI * 2), inReach: false, seen: true, place, life, reel: -1 };
  s.flotsam.push(f);
  return f;
}

/** Pieces drift (a held-open hatch pulls near ones in); what's in reach of a hatch is catchable.
 *  Loose junk turns up ahead of the ship now and then (more with more hatches). */
export function updateFlotsam(s: GameState, dt: number) {
  // (Loose junk drifts across the route in streams now: conditions.ts.)
  const hatches = thingsOf(s, "hatch").filter((h) => !h.shorted).map((h) => ({ h, p: hatchPoint(s, h), r: hatchReach(h), open: h.user !== null || h.arm !== null }));
  const bumped: [Flotsam, Thing][] = [];
  for (const f of s.flotsam) {
    // Loose pieces slow down a little (cloud pieces barely move).
    const damp = f.kind === "spark" ? 0.25 : f.kind === "scrap" ? 0.6 : 0.1;
    f.vx -= f.vx * damp * dt; f.vy -= f.vy * damp * dt;
    f.inReach = false;
    // On a grapple line: reeled toward its hatch while someone holds it.
    if (f.reel >= 0) {
      const hh = hatches.find((x) => x.h.id === f.reel);
      if (!hh || !hh.open) f.reel = -1;
      else {
        const dx = hh.p.x - f.x, dy = hh.p.y - f.y, d = Math.hypot(dx, dy) || 1;
        const k = Math.min(1, dt * 4);
        // (Two on the line haul it in faster.)
        const pull = T.reelSpeed * (s.crew.filter((c) => c.working && c.job?.kind === "hatch" && c.job.id === f.reel).length > 1 ? T.reelTwo : 1);
        f.vx += ((dx / d) * pull + s.ship.vel.x - f.vx) * k;
        f.vy += ((dy / d) * pull + s.ship.vel.y - f.vy) * k;
      }
    }
    for (const { p, r, open } of hatches) {
      const dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy);
      if (d <= r) f.inReach = true;
      if (open && f.reel < 0 && d < r * T.catchPull && d > 1) {
        // Drift toward the open hatch, with the ship's motion.
        const k = Math.min(1, dt * 3);
        f.vx += ((dx / d) * T.catchPullSpeed + s.ship.vel.x - f.vx) * k;
        f.vy += ((dy / d) * T.catchPullSpeed + s.ship.vel.y - f.vy) * k;
      }
    }
    f.x += f.vx * dt; f.y += f.vy * dt;
    // Never through the hull: a piece the ship bumps into rolls along the outside, toward an
    // open hatch if there is one (so it's caught), else off to the side (no snowplough).
    {
      const q = toShip(s, f.x, f.y);
      if (Math.hypot(q.x - SHIP_CENTER.x, q.y - SHIP_CENTER.y) < HULL_REACH + T.pieceR + 4) {
        const c = clearOfHull(q.x, q.y, T.pieceR);
        if (c.x !== q.x || c.y !== q.y) {
          const nx = c.x - q.x, ny = c.y - q.y, l = Math.hypot(nx, ny) || 1;
          const w = toWorld(s, c.x, c.y); f.x = w.x; f.y = w.y;
          // Bumped by the hull: with a hatch held open it rolls along to it and in (caught by
          // whoever holds the hatch); otherwise it's pushed aside (not carried along).
          const hn = hatches.filter((h) => h.open).sort((a, b) => Math.hypot(a.p.x - f.x, a.p.y - f.y) - Math.hypot(b.p.x - f.x, b.p.y - f.y))[0];
          if (hn && Math.hypot(f.vx - s.ship.vel.x, f.vy - s.ship.vel.y) < T.catchSpeed * 2) bumped.push([f, hn.h]);
          else {
            const tx = -ny / l, ty = nx / l;
            const sgn = (f.vx - s.ship.vel.x) * tx + (f.vy - s.ship.vel.y) * ty >= 0 ? 1 : -1;
            const push = Math.max(0, (s.ship.vel.x * nx + s.ship.vel.y * ny) / l) + 10;
            f.vx = (nx / l) * push + tx * sgn * 60;
            f.vy = (ny / l) * push + ty * sgn * 60;
          }
        }
      }
    }
    f.spin += dt * 0.8;
    f.life -= dt;
    f.seen = Math.hypot(f.x - s.ship.pos.x, f.y - s.ship.pos.y) <= s.ship.sight;
  }
  for (const [f, h] of bumped) if (s.flotsam.includes(f)) { s.events.push({ type: "hatchOpened", by: h.user ?? ARM }); catchPiece(s, f, h.user ?? ARM, h); }
  const sys = s.system;
  s.flotsam = s.flotsam.filter((f) => f.life > 0 && (!sys || (f.x * sys.front.nx + f.y * sys.front.ny >= sys.front.edge)));
}

/** Hull point a piece would bump (unused by rules; for the renderer: the ship-frame spot). */
export const pieceInShip = (s: GameState, f: Flotsam) => toShip(s, f.x, f.y);
