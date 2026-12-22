// Crew: walking, and what the big button does where you stand (PlateUp-style context), in the
// SHIP FRAME.
//
// - Stick walks you. Carrying slows you a little; you carry one thing at a time (a box, or a
//   shell box / patch plate / snack).
// - Tap near the helm or a gun to take it; your stick then flies / aims and holding the button
//   burns / fires. A quick tap lets go.
// - Tap near things to grab what they give (shells, patch, snack), tap again to use or drop it
//   (load a gun, serve a passenger, put it back).
// - Hold near a job to work it: crank, Core (surge now), lever (jump), hatch, fire (hold and
//   sweep), breach (weld), short.
// - Boxes: tap to take one (a free pick or yours), hold to buy one, tap facing a free tile to
//   place it. In a build break, tap facing a placed thing to pick it up and move it.
// - Cargo crates (in through a hatch): tap one to pick it up, tap at the Core to feed it in.

import { attachFor, attachModule, fitsKind, maxShells } from "./hull.ts";
import { canPlace, dropBox, isWallKind, nearThing, pickUpThing, placeBoxAt, placeTileFor, takeBox, roomChosen } from "./build.ts";
import { finishRepair, holdFor } from "./damage.ts";
import { hatchWork, doHatch, serve } from "./ferry.ts";
import { HELM_SEAT, NEIGHBORS4, nearestWalkable, tileAt, tileCenter, walkable, wallBetween } from "./grid.ts";
import { addBead, startSurge } from "./power.ts";
import { T } from "./tuning.ts";
import type { Box, ButtonAction, ButtonIcon, Crew, GameState, Input, ItemKind, Job, Thing } from "./types.ts";

/** What pressing the button would do right now. */
export type Act =
  | { k: "none" }
  | { k: "take"; thing: number }
  | { k: "load"; thing: number }
  | { k: "serve"; id: number }
  | { k: "return" }
  | { k: "drop" }
  | { k: "pickItem"; id: number }
  | { k: "grab"; item: Exclude<ItemKind, "cell"> }
  | { k: "job"; job: Job }
  | { k: "pickBox"; box: number; how: "free" | "owned" }
  | { k: "buy"; box: number }
  | { k: "place" }
  | { k: "dropBox" }
  | { k: "pickThing"; thing: number }
  | { k: "pickCargo"; id: number }
  | { k: "feed" }
  | { k: "dropCargo" };

const BOX_REACH = 42;

/** Which thing a carried item comes from (tapping there puts it back). */
const SOURCE: Partial<Record<ItemKind, Thing["kind"]>> = { shells: "ammo", patch: "patches", snack: "snacks" };

const JOB_ICON: Record<Job["kind"], ButtonIcon> = {
  crank: "crank", core: "bolt", lever: "lever", crack: "crate", hatch: "hatch", fire: "fire", breach: "weld", short: "wrench", ready: "ready",
};
const JOB_ACTION: Record<Job["kind"], ButtonAction> = {
  crank: "crank", core: "surge", lever: "lever", crack: "none", hatch: "hatch", fire: "fire", breach: "weld", short: "fix", ready: "none",
};

const inSystem = (s: GameState) => s.phase === "system";
const inBuild = (s: GameState) => s.phase === "build";

/** Decide what the button does for this crew member here, which icon the phone shows, and the action's name. */
export function contextOf(s: GameState, c: Crew): { icon: ButtonIcon; act: Act; action: ButtonAction } {
  const none = { icon: "hand" as ButtonIcon, act: { k: "none" } as Act, action: "none" as ButtonAction };
  if (s.phase === "lobby" || s.phase === "won" || s.phase === "lost" || s.phase === "fork") return none;
  // At a station: the stick flies / aims, the button burns / fires (a tap too); stepping off is
  // the phone's separate small button (Input.leave, critic v4 §9).
  if (c.station) return { icon: c.station === "gun" ? "gun" : "wheel", act: { k: "none" }, action: c.station === "gun" ? "aim" : "steer" };
  // (A person can take a station from any bot, a filler bot or a ?bots= stand-in: it steps off.)
  const free = (t: Thing) => t.user === null || (t.user !== c.id && canTakeOver(c, s.crew[t.user]));

  if (c.carryCargo !== null) {
    const core = s.things.find((t) => t.kind === "core" && !t.shorted && nearThing(c, t));
    if (core && inSystem(s)) return { icon: "crate", act: { k: "feed" }, action: "feed" };
    return { icon: "crate", act: { k: "dropCargo" }, action: "drop" };
  }

  if (c.carryBox !== null) {
    if (c.placeTile?.ok) return { icon: "hand", act: { k: "place" }, action: "place" };
    return { icon: "crate", act: { k: "dropBox" }, action: "drop-box" };
  }

  if (c.carrying) {
    const it = c.carrying;
    if (it === "shells" && inSystem(s)) {
      const g = s.things.find((t) => t.kind === "gun" && t.gun && t.gun.ammo < t.gun.maxAmmo && nearThing(c, t));
      if (g) return { icon: "shells", act: { k: "load", thing: g.id }, action: "load" };
    }
    if (it === "patch" && inSystem(s)) {
      const b = nearestDamage(s, c, (d) => d.kind === "breach");
      if (b) return { icon: "weld", act: { k: "job", job: { kind: "breach", id: b.id } }, action: "weld" };
    }
    if (it === "snack" && inSystem(s)) {
      const p = s.passengers.find((p) => p.want === "snack" && p.mode === "seated" && Math.hypot(p.x - c.x, p.y - c.y) < T.serveReach);
      if (p) return { icon: "snack", act: { k: "serve", id: p.id }, action: "serve" };
    }
    if (it !== "cell" && s.things.some((t) => t.kind === SOURCE[it] && nearThing(c, t))) return { icon: "hand", act: { k: "return" }, action: "return" };
    return { icon: "hand", act: { k: "drop" }, action: "drop" };
  }

  if (inSystem(s)) {
    // Damage first: it's what matters most when you're standing on it.
    const d = nearestDamage(s, c, () => true);
    if (d) return { icon: JOB_ICON[d.kind], act: { k: "job", job: { kind: d.kind, id: d.id } }, action: JOB_ACTION[d.kind] };
    // A larva gnawing the hull right here: prise it off.
    for (const e of s.enemies) {
      if (e.mode === "latched" && e.hp > 0 && Math.hypot(e.insideX - c.x, e.insideY - c.y) <= T.priseReach)
        return { icon: "wrench", act: { k: "job", job: { kind: "short", id: e.id, prise: true } }, action: "prise" };
    }
  }

  // Boxes in reach: take one (free pick or yours), or hold to buy.
  let bestBox: Box | null = null, bb = BOX_REACH;
  for (const b of s.boxes) {
    if (b.carriedBy !== null) continue;
    if (b.item === "module" && !inBuild(s)) continue; // modules are bolted on in build breaks
    const d = Math.hypot(b.x - c.x, b.y - c.y);
    if (d < bb && !wallBetween(c.x, c.y, b.x, b.y)) { bb = d; bestBox = b; }
  }
  if (bestBox) {
    const b = bestBox;
    if (b.state === "owned" || b.from === "pick") return { icon: "crate", act: { k: "pickBox", box: b.id, how: "owned" }, action: "pick-box" };
    if (b.from !== "trader" && (s.build?.freeLeft ?? 0) > 0) return { icon: "crate", act: { k: "pickBox", box: b.id, how: "free" }, action: "pick-box" };
    if (s.ship.scrap >= b.price) return { icon: "cart", act: { k: "buy", box: b.id }, action: "buy" };
    return { icon: "none", act: { k: "none" }, action: "none" };
  }

  if (inBuild(s)) {
    const t = facedThing(s, c);
    if (t) return { icon: "crate", act: { k: "pickThing", thing: t.id }, action: "pick-up-thing" };
    return none;
  }
  if (!inSystem(s)) return none;

  // Otherwise the thing in reach you're facing most (then the nearest) wins.
  let best = none, bestD = Infinity;
  const offer = (t: Thing, icon: ButtonIcon, act: Act, action: ButtonAction) => {
    if (!nearThing(c, t)) return;
    const a = Math.atan2(t.y - c.y, t.x - c.x);
    const turn = Math.abs(Math.atan2(Math.sin(a - c.facing), Math.cos(a - c.facing)));
    const d = Math.hypot(t.ax - c.x, t.ay - c.y) + turn * 30;
    if (d < bestD) { bestD = d; best = { icon, act, action }; }
  };
  const job = (kind: Job["kind"], t: Thing): Act => ({ k: "job", job: { kind, id: t.id } });
  for (const t of s.things) {
    if (t.shorted) continue;
    switch (t.kind) {
      case "lever": if (s.system?.leverOpen) offer(t, "lever", job("lever", t), "lever"); break;
      case "core": offer(t, "bolt", job("core", t), "surge"); break;
      case "crank": offer(t, "crank", job("crank", t), "crank"); break;
      case "helm": if (free(t)) offer(t, "wheel", { k: "take", thing: t.id }, "take-helm"); break;
      case "gun": if (free(t)) offer(t, "gun", { k: "take", thing: t.id }, "take-gun"); break;
      case "hatch": if (hatchWork(s, t) !== null) offer(t, "hatch", job("hatch", t), "hatch"); break;
      case "ammo": offer(t, "shells", { k: "grab", item: "shells" }, "grab"); break;
      case "snacks": offer(t, "snack", { k: "grab", item: "snack" }, "grab"); break;
      case "patches": offer(t, "patch", { k: "grab", item: "patch" }, "grab"); break;
      default: break;
    }
  }
  for (const x of s.items) {
    const d = Math.hypot(x.x - c.x, x.y - c.y);
    if (d <= 34 && d < bestD && !wallBetween(c.x, c.y, x.x, x.y)) { bestD = d; best = { icon: x.kind, act: { k: "pickItem", id: x.id }, action: "pick-item" }; }
  }
  // (Cargo crates ride the overhead rail to the Core by themselves: nothing to pick up.)
  return best;
}

/** A bot is at the controls of this crew member (a filler bot, or a stand-in driven by bots.ts). */
export const botDriven = (c: Crew) => c.control === "bot" || c.byBot;
/** May person `c` take a station from crew member `o`? (People take over from bots, never the other way.) */
export const canTakeOver = (c: Crew, o: Crew | undefined) => !!o && o.id !== c.id && !botDriven(c) && botDriven(o);

/** The placed (movable) thing on a neighboring tile this crew member faces, if any. */
export function facedThing(s: GameState, c: Crew): Thing | null {
  const me = tileAt(c.x, c.y);
  let best: Thing | null = null, bd = 1.3;
  for (const [dx, dy] of [...NEIGHBORS4, [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    const t = s.things.find((x) => x.tx === me.tx + dx && x.ty === me.ty + dy && !x.fixed && !wallBetween(c.x, c.y, x.x, x.y));
    if (!t) continue;
    const cc = tileCenter(t.tx, t.ty), a = Math.atan2(cc.y - c.y, cc.x - c.x);
    const diff = Math.abs(Math.atan2(Math.sin(a - c.facing), Math.cos(a - c.facing)));
    if (diff < bd) { bd = diff; best = t; }
  }
  return best;
}

function nearestDamage(s: GameState, c: Crew, ok: (d: GameState["damage"][number]) => boolean) {
  let best = null as GameState["damage"][number] | null, bd = T.repairReach;
  for (const d of s.damage) {
    if (!ok(d)) continue;
    const dd = Math.hypot(d.x - c.x, d.y - c.y);
    if (dd < bd && !wallBetween(c.x, c.y, d.x, d.y)) { bd = dd; best = d; }
  }
  return best;
}

/** The icon a phone's big button should show for this crew member right now, in any phase. */
export function buttonIcon(s: GameState, crew: number): ButtonIcon {
  const c = s.crew[crew];
  if (!c) return "none";
  switch (s.phase) {
    case "lobby": return "ready";
    case "fork": return "wheel";
    case "won": case "lost": return "ready";
    default: return contextOf(s, c).icon;
  }
}

// ------------------------------------------------------------------ each tick

/** Inputs in the ship phases (lobby, launch, build, system, jump): walking, stations, carrying, jobs. */
export function updateCrew(s: GameState, inputs: readonly Input[], dt: number) {
  const action = s.phase === "system";
  for (const t of s.things) if (t.kind !== "helm" && t.kind !== "gun") t.user = null;
  s.ship.stick = { x: 0, y: 0 };
  s.ship.burning = false;
  for (const t of s.things) if (t.gun) t.gun.trigger = false;
  for (const d of s.damage) d.holders = 0;

  for (const c of s.crew) {
    const inp = inputs[c.id] ?? { sx: 0, sy: 0, btn: false, shout: false };
    c.byBot = !!inp.bot;
    const pressed = inp.btn && !c.btnPrev;
    c.btnHeld = inp.btn ? c.btnHeld + dt : 0;
    c.working = false;
    shout(s, c, inp, dt);

    let sx = inp.sx, sy = inp.sy;
    const m = Math.hypot(sx, sy);
    if (m < T.deadZone) { sx = 0; sy = 0; } else { const k = Math.min(1, (m - T.deadZone) / (1 - T.deadZone)) / m; sx *= k; sy *= k; }

    if (s.phase === "lobby") { walk(s, c, sx, sy, dt); c.btnPrev = inp.btn; continue; }

    // A station that's gone (moved) or a phase without stations: let go.
    if (c.station && (!action || !s.things.some((t) => t.id === c.stationThing))) leave(s, c);

    if (pressed) {
      c.tookThisPress = false;
      if (!c.station) press(s, c, sx, sy);
    }
    // Stepping off a station is its own deliberate action (a tap of the big button always acts).
    if (inp.leave && c.station) leave(s, c);

    const st = c.station ? s.things.find((t) => t.id === c.stationThing) ?? null : null;
    if (st && c.station === "helm") {
      c.x = st.ax; c.y = st.ay; c.walking = false; c.facing = -Math.PI / 2;
      if (!st.shorted) {
        s.ship.stick = { x: sx, y: sy };
        s.ship.burning = inp.btn && Math.hypot(sx, sy) > 0.1;
        c.working = Math.hypot(sx, sy) > 0.2 || st.hot;
      }
    } else if (st && c.station === "gun" && st.gun) {
      c.x = st.ax; c.y = st.ay; c.walking = false;
      if (Math.hypot(sx, sy) > 0.3) st.gun.want = Math.atan2(sy, sx);
      c.facing = st.gun.yaw;
      if (!st.shorted) {
        st.gun.trigger = inp.btn;
        c.working = st.hot || inp.btn;
      }
    } else if (c.buying !== null && inp.btn && c.carryCargo === null) {
      buyTick(s, c, dt);
      c.walking = false;
    } else if (c.job && inp.btn) {
      work(s, c, sx, sy, dt);
      c.walking = false;
    } else {
      c.job = null;
      c.buying = null;
      walk(s, c, sx, sy, dt);
    }
    c.btnPrev = inp.btn;

    // Carrying cargo: it goes where you go.
    if (c.carryCargo !== null) {
      const cg = s.cargo.find((x) => x.id === c.carryCargo);
      if (cg) { cg.x = c.x; cg.y = c.y; } else c.carryCargo = null;
    }
    // Carrying a box: where would it go?
    c.placeAttach = null;
    if (c.carryBox !== null) {
      const box = s.boxes.find((b) => b.id === c.carryBox);
      if (box && box.item === "module") {
        box.x = c.x; box.y = c.y;
        // A module: the attach point whose doorway you stand by (its ghost shows there).
        // (Red where its kind doesn't belong: engines at the stern, rooms in pairs on the sides.)
        const a = attachFor(s, c.x, c.y, box.module ?? undefined);
        c.placeAttach = a ? a.id : null;
        c.placeTile = a ? { ...tileAt(a.x, a.y), ok: a.ok && (!box.module || fitsKind(a, box.module)) && s.phase === "build" } : null;
      } else if (box && box.item !== "repair") { box.x = c.x; box.y = c.y; c.placeTile = placeTileFor(s, c, box.item, null); }
      else c.placeTile = null;
    } else c.placeTile = null;

    if (action) {
      const doing = c.working || c.carrying !== null || c.carryBox !== null || c.carryCargo !== null || c.job !== null || (st !== null && (st.hot || st.kind === "helm"));
      c.stats.lull = doing ? 0 : c.stats.lull + dt;
      const busy = doing || c.walking;
      c.stats.activeTime += dt;
      if (busy) { c.stats.busyTime += dt; c.stats.idleNow = 0; }
      else { c.stats.idleNow += dt; c.stats.longestIdle = Math.max(c.stats.longestIdle, c.stats.idleNow); }
    }
    c.action = contextOf(s, c).action;
    c.leave = c.station !== null;
  }
  separate(s);
  // Pulls and holds reset when nobody is holding them.
  for (const t of s.things) if (t.user === null && (t.kind === "lever" || t.kind === "hatch" || t.kind === "core")) t.progress = 0;
  for (const b of s.boxes) if (!s.crew.some((c) => c.buying === b.id)) b.buy = 0;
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
  const loaded = c.carrying !== null || c.carryBox !== null;
  const speed = T.walkSpeed * (loaded ? T.carrySlow : 1);
  c.walking = sx !== 0 || sy !== 0;
  if (!c.walking) return;
  c.facing = Math.atan2(sy, sx);
  const nx = c.x + sx * speed * dt, ny = c.y + sy * speed * dt;
  // (Something was just placed half over you: you can always step out.)
  if (walkable(s, nx, ny) || (!walkable(s, c.x, c.y) && !wallBetween(c.x, c.y, nx, ny))) { c.x = nx; c.y = ny; return; }
  const okX = walkable(s, nx, c.y), okY = walkable(s, c.x, ny);
  if (okX && Math.abs(sx) > 0.35) { c.x = nx; return; }
  if (okY && Math.abs(sy) > 0.35) { c.y = ny; return; }
  // Bumped into the side of a doorway (or the corner of a thing): if it's clear a little to one
  // side, slip that way, so nobody has to line up with a door by hand.
  const wide = Math.abs(sx) >= Math.abs(sy), step = speed * dt * 0.8;
  for (const off of [10, 20, 30]) for (const d of [-1, 1]) {
    const ax = wide ? c.x + Math.sign(sx) * 9 : c.x + d * off, ay = wide ? c.y + d * off : c.y + Math.sign(sy) * 9;
    if (!walkable(s, ax, ay)) continue;
    const px = wide ? c.x : c.x + d * step, py = wide ? c.y + d * step : c.y;
    if (walkable(s, px, py)) { c.x = px; c.y = py; return; }
  }
  if (okX) c.x = nx; else if (okY) c.y = ny; else c.walking = false;
}

/**
 * Nobody overlaps: crew and walking passengers are kept apart (less while one squeezes past).
 * Someone at a station or holding a job stands firm; seated passengers too.
 */
export function separate(s: GameState) {
  type Body = { x: number; y: number; firm: boolean; free: boolean; moving: boolean };
  const bodies: Body[] = s.crew.map((c) => ({ x: c.x, y: c.y, firm: c.station !== null || c.job !== null, free: false, moving: c.walking }));
  const pax = s.passengers.filter((p) => p.mode !== "gone");
  for (const p of pax) bodies.push({ x: p.x, y: p.y, firm: p.mode === "seated", free: true, moving: p.mode !== "seated" });
  const move = (b: Body, dx: number, dy: number) => {
    if (b.free ? !wallBetween(b.x, b.y, b.x + dx, b.y + dy) : walkable(s, b.x + dx, b.y + dy)) { b.x += dx; b.y += dy; }
    else if (walkable(s, b.x + dx, b.y)) b.x += dx;
    else if (walkable(s, b.x, b.y + dy)) b.y += dy;
  };
  // Two walking into each other where there's no room to pass (a doorway): after a moment they
  // squeeze through one another instead of blocking each other for good.
  const jammed = s.crew.map(() => false);
  for (let i = 0; i < s.crew.length; i++) for (let j = i + 1; j < s.crew.length; j++) {
    const a = s.crew[i], b = s.crew[j];
    if (!bodies[i].moving || !bodies[j].moving || bodies[i].firm || bodies[j].firm) continue;
    if (Math.hypot(b.x - a.x, b.y - a.y) < T.passSpacing + 3 && Math.cos(a.facing - b.facing) < 0) jammed[i] = jammed[j] = true;
  }
  s.crew.forEach((c, i) => { c.jam = Math.max(0, Math.min(T.jamAfter + 0.4, (c.jam ?? 0) + (jammed[i] ? T.dt : -T.dt))); });
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j];
      if (a.firm && b.firm) {
        // Two at jobs side by side (never at stations): a gentle nudge apart, never stacked.
        if (i >= s.crew.length || j >= s.crew.length || s.crew[i].station || s.crew[j].station) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01;
        if (d >= T.passSpacing) continue;
        const k = Math.min(T.passSpacing - d, 1.2) / 2, ux = d > 0.01 ? dx / d : (i + j) % 2 ? 1 : -1, uy = d > 0.01 ? dy / d : 0.3;
        move(a, -ux * k, -uy * k); move(b, ux * k, uy * k);
        continue;
      }
      if (i >= s.crew.length && j >= s.crew.length) continue; // passengers mind each other's business
      if (i < s.crew.length && j < s.crew.length && a.moving && b.moving && (s.crew[i].jam ?? 0) > T.jamAfter && (s.crew[j].jam ?? 0) > T.jamAfter) continue;
      const gap = (a.moving && b.firm) || (b.moving && a.firm) ? T.squeezeSpacing
        : a.moving || b.moving ? T.passSpacing : T.crewSpacing;
      let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d >= gap) continue;
      if (d < 0.01) { dx = (i + j) % 2 ? 1 : -1; dy = 0.3; d = Math.hypot(dx, dy); }
      const over = gap - d;
      let ux = dx / d, uy = dy / d;
      if (a.moving && b.moving) { const rx = (ux - uy) * Math.SQRT1_2, ry = (uy + ux) * Math.SQRT1_2; ux = rx; uy = ry; }
      if (a.firm) move(b, ux * over, uy * over);
      else if (b.firm) move(a, -ux * over, -uy * over);
      else { move(a, -ux * over / 2, -uy * over / 2); move(b, ux * over / 2, uy * over / 2); }
    }
  }
  s.crew.forEach((c, i) => { if (!c.station) { c.x = bodies[i].x; c.y = bodies[i].y; } });
  pax.forEach((p, k) => { if (p.mode !== "seated") { const b = bodies[s.crew.length + k]; p.x = b.x; p.y = b.y; } });
}

function press(s: GameState, c: Crew, sx: number, sy: number) {
  // A press with the stick held faces that way first (so you can aim where a box goes).
  if (Math.hypot(sx, sy) > 0) {
    c.facing = Math.atan2(sy, sx);
    if (c.carryBox !== null) {
      const box = s.boxes.find((b) => b.id === c.carryBox);
      if (box && box.item !== "repair" && box.item !== "module") c.placeTile = placeTileFor(s, c, box.item, null);
    }
  }
  const { act } = contextOf(s, c);
  switch (act.k) {
    case "take": {
      const t = s.things.find((x) => x.id === act.thing);
      if (!t) return;
      if (t.user !== null) {
        const bot = s.crew[t.user];
        if (!canTakeOver(c, bot)) return;
        leave(s, bot!); // the bot steps off for the person
      }
      c.station = t.kind === "gun" ? "gun" : "helm"; c.stationThing = t.id; c.tookThisPress = true; c.job = null;
      t.user = c.id;
      s.events.push({ type: "take", crew: c.id, station: c.station });
      return;
    }
    case "load": {
      const t = s.things.find((x) => x.id === act.thing);
      if (!t?.gun) return;
      t.gun.maxAmmo = maxShells(s);
      t.gun.ammo = t.gun.maxAmmo;
      c.carrying = null;
      addBead(s, "delivery", c.id, t.ax, t.ay);
      s.events.push({ type: "loaded", crew: c.id });
      return;
    }
    case "serve": {
      const p = s.passengers.find((x) => x.id === act.id);
      if (p) { serve(s, p, c.id); c.carrying = null; }
      return;
    }
    case "return":
      s.events.push({ type: "drop", crew: c.id, item: c.carrying! });
      c.carrying = null;
      return;
    case "drop": {
      const it = c.carrying!;
      if (it !== "cell") s.items.push({ id: s.nextId++, kind: it, x: c.x, y: c.y });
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
    case "grab":
      c.carrying = act.item;
      s.events.push({ type: "pickup", crew: c.id, item: act.item });
      return;
    case "job":
      c.job = act.job;
      return;
    case "buy":
      c.buying = act.box;
      return;
    case "pickBox": {
      const b = s.boxes.find((x) => x.id === act.box);
      if (b) takeBox(s, c, b, act.how);
      return;
    }
    case "place": {
      const b = s.boxes.find((x) => x.id === c.carryBox);
      const pt = c.placeTile;
      if (!b || !pt?.ok || b.item === "repair") return;
      if (b.item === "module") {
        if (c.placeAttach === null || !b.module || s.phase !== "build") return;
        if (!attachModule(s, c.placeAttach, b.module, b.look, b.look % 3)) return;
        s.boxes = s.boxes.filter((x) => x !== b);
        if (b.from === "pick") roomChosen(s); // (that's the choice made)
        c.carryBox = null; c.placeTile = null; c.placeAttach = null; c.stats.placed++;
        s.log.placed++;
        return;
      }
      if (!canPlace(s, b.item, pt.tx, pt.ty)) return;
      placeBoxAt(s, b, pt.tx, pt.ty, c.id);
      return;
    }
    case "dropBox": dropBox(s, c); return;
    case "pickCargo": {
      const x = s.cargo.find((y) => y.id === act.id);
      if (!x || x.carriedBy !== null) return;
      x.carriedBy = c.id; c.carryCargo = x.id;
      return;
    }
    case "feed": feedCore(s, c); return;
    case "dropCargo": {
      const x = s.cargo.find((y) => y.id === c.carryCargo);
      c.carryCargo = null;
      if (x) { x.carriedBy = null; const p = nearestWalkable(s, c.x, c.y); x.x = p.x; x.y = p.y; }
      return;
    }
    case "pickThing": {
      const t = s.things.find((x) => x.id === act.thing);
      if (t && s.phase === "build") pickUpThing(s, c, t);
      return;
    }
    case "none": return;
  }
}

/** Feed a carried cargo crate into the Core: Delivery power, and fuel for the engines. */
export function feedCore(s: GameState, c: Crew) {
  const x = s.cargo.find((y) => y.id === c.carryCargo);
  c.carryCargo = null;
  if (!x) return;
  s.cargo = s.cargo.filter((y) => y !== x);
  const core = s.things.find((t) => t.kind === "core");
  addBead(s, "delivery", c.id, core?.x ?? x.x, core?.y ?? x.y, T.cargoPower);
  s.ship.fuel = Math.min(T.fuelMax, s.ship.fuel + T.cargoFuel);
  const sl = s.log.systems[s.log.systems.length - 1];
  if (sl && s.phase === "system") sl.fed++;
  s.events.push({ type: "fed", crew: c.id, x: core?.x ?? x.x, y: core?.y ?? x.y });
}

function leave(s: GameState, c: Crew) {
  const t = s.things.find((x) => x.id === c.stationThing);
  if (t) t.user = null;
  const st = c.station!;
  c.station = null; c.stationThing = null;
  s.events.push({ type: "leave", crew: c.id, station: st });
}

/** Let go of everything (phase changes): stations, jobs. Carried things stay carried. */
export function releaseAll(s: GameState) {
  for (const c of s.crew) { if (c.station) leave(s, c); c.job = null; c.buying = null; }
}

/** Work goes slower in the dark (the Moth's dust, a nebula) away from a lamp. */
function workRate(s: GameState, c: Crew) {
  const dark = (s.moth?.dust ?? 0) > 0 || s.ship.inNebula;
  if (!dark) return 1;
  return s.things.some((t) => t.kind === "lamp" && Math.hypot(t.x - c.x, t.y - c.y) <= T.lampReach) ? 1 : T.darkWorkMult;
}

/** One tick of holding the button on a job. */
function work(s: GameState, c: Crew, sx: number, sy: number, dt: number) {
  const job = c.job!;
  const rate = workRate(s, c) * dt;
  const thing = () => s.things.find((t) => t.id === job.id) ?? null;
  switch (job.kind) {
    case "crank": {
      const t = thing();
      if (!t || !nearThing(c, t) || t.shorted || s.phase !== "system") return;
      t.user = c.id;
      if (s.ship.needle <= 0.02) return;
      s.ship.needle = Math.max(0, s.ship.needle - T.needleCrank * (t.trait === "smooth" ? 1.2 : 1) * rate);
      t.progress += rate / T.tuneEvery;
      c.working = true;
      if (t.progress >= 1) { t.progress = 0; addBead(s, "tune", c.id, t.x, t.y); }
      return;
    }
    case "core": {
      const t = thing();
      if (!t || !nearThing(c, t) || t.shorted || s.phase !== "system") return;
      t.user = c.id;
      if (!s.core.bank.length || s.surge) return;
      t.progress += rate / T.coreHold;
      c.working = true;
      if (t.progress >= 1) { t.progress = 0; startSurge(s, false); c.job = null; }
      return;
    }
    case "lever": {
      const t = thing();
      if (!t || !nearThing(c, t) || !s.system?.leverOpen || s.phase !== "system") return;
      t.user = c.id;
      t.progress = Math.min(1, t.progress + dt / T.leverHold);
      c.working = true;
      return; // flow.ts sees progress 1 and jumps
    }
    case "hatch": {
      const t = thing();
      if (!t || !nearThing(c, t) || t.shorted || s.phase !== "system") return;
      t.user = c.id;
      const w = hatchWork(s, t);
      if (w === null) return;
      c.working = true;
      if (w.kind === "cut") return; // holding the cutter in the Moth's grab (boss.ts)
      if (w.kind === "reel") {
        // The grapple line: reel that piece in (ferry.ts moves it) while the button's held.
        const f = s.flotsam.find((x) => x.id === w.piece);
        if (f && f.reel !== t.id) {
          for (const o of s.flotsam) if (o.reel === t.id) o.reel = -1;
          f.reel = t.id;
          s.events.push({ type: "reel", hatch: t.id, piece: f.id, x: f.x, y: f.y });
        }
        return;
      }
      t.progress += rate / w.hold;
      if (t.progress >= 1) { t.progress = 0; doHatch(s, t, c.id, w); }
      return;
    }
    case "fire": case "breach": case "short": {
      if (job.prise) { prise(s, c, job.id, rate); return; }
      const d = s.damage.find((x) => x.id === job.id);
      if (!d) { c.job = null; return; }
      if (Math.hypot(d.x - c.x, d.y - c.y) > T.repairReach) return;
      if (d.kind === "fire" && Math.hypot(sx, sy) < T.sweepMin) return; // fires need the sweep
      c.working = true;
      c.facing = Math.atan2(d.y - c.y, d.x - c.x);
      d.holders++;
      const plate = d.kind === "breach" && c.carrying === "patch";
      d.progress += (rate / holdFor(d.kind)) * (plate ? T.plateSpeed : 1);
      if (d.progress >= 1) {
        if (plate) c.carrying = null;
        finishRepair(s, d, c.id, plate);
        c.job = null;
      }
      return;
    }
    case "crack": case "ready": return;
  }
}

/** One tick of holding the button on a box to buy it. */
function buyTick(s: GameState, c: Crew, dt: number) {
  const b = s.boxes.find((x) => x.id === c.buying);
  if (!b || b.state !== "offered" || b.carriedBy !== null || Math.hypot(b.x - c.x, b.y - c.y) > BOX_REACH + 6 || s.ship.scrap < b.price) { c.buying = null; return; }
  c.working = true;
  b.buy = Math.min(1, b.buy + dt / T.buyHold);
  if (b.buy >= 1) { b.buy = 0; takeBox(s, c, b, "bought"); c.buying = null; }
}

/** Prising a latched larva off the hull from inside: Repair power, and it's gone. */
function prise(s: GameState, c: Crew, id: number, rate: number) {
  const e = s.enemies.find((x) => x.id === id);
  if (!e || e.mode !== "latched" || e.hp <= 0) { c.job = null; return; }
  if (Math.hypot(e.insideX - c.x, e.insideY - c.y) > T.priseReach) return;
  c.working = true;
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

/** The helm seat (SHIP FRAME), for bots and tests. */
export const HELM_SEAT_AT = tileCenter(HELM_SEAT.tx, HELM_SEAT.ty);
export { isWallKind };
