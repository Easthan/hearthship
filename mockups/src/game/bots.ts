// Bots: crew robots that play through exactly the input a phone sends ({ sx, sy, btn, shout,
// ready }). They read the game state the way a player reads the TV, pick a job with a small
// utility score (what's hot, how far, who's already on it), walk there and use it. Skill changes
// how often they think again (reaction), how well they aim, fly and choose.
//
//   const team = makeTeam(state, seed);        // one brain per crew member it should drive
//   const inputs = teamInputs(state, team);     // each tick, before step()
//
// Bots coordinate through `team.claims` (standing in for players calling out "I've got the
// fire") and `team.plan` (the pilot's goal, standing in for "pull up to the pod, get the hatch!").
// skipTo() fast-forwards a game with bots to a phase, for reviewing the TV.

import { PARTS } from "./sim/parts.ts";
import type { PartId } from "./sim/parts.ts";
import { canPut, gunsWanted, isWallKind, nearThing, suggestTile, worthMoving } from "./sim/build.ts";
import { waveOn } from "./sim/waves.ts";
import { contextOf } from "./sim/crew.ts";
import type { Act } from "./sim/crew.ts";
import { gunWork } from "./sim/director.ts";
import { hatchPoint, hatchWork } from "./sim/ferry.ts";
import { HULL_REACH, NEIGHBORS4, SHIP_CENTER, TILE, hullGap, tileAt, tileCenter, tileOpen, toShip, wallSpot } from "./sim/grid.ts";
import { cruiseVel } from "./sim/flight.ts";
import { suggestAttach } from "./sim/hull.ts";
import { openMission } from "./sim/missions.ts";
import { navStep, pathLength } from "./sim/nav.ts";
import { besideRoute, laneHalf, onRoute } from "./sim/route.ts";
import { derelictHatch, paceRange } from "./sim/places.ts";
import { gauss, rand, seedRng } from "./sim/rng.ts";
import { step } from "./sim/step.ts";
import { gunCanAim, gunMuzzle, gunTargets, leadAngle } from "./sim/threats.ts";
import { T } from "./sim/tuning.ts";
import type { BotLevel, Box, Crew, GameState, Input, MapNode, Phase, Place, Thing, ThingKind, Vec } from "./sim/types.ts";

// ------------------------------------------------------------------ skill profiles

export interface BotProfile {
  /** Seconds between fresh looks at the situation. */
  reaction: number;
  /** Aim error, radians (standard deviation). */
  aimErr: number;
  /** Chance a helm decision against the Moth is right. */
  dodge: number;
  /** Noise added to task scores (bigger = worse choices). */
  noise: number;
  /** Chance of ignoring scores and picking any job (Toddler). */
  random: number;
  /** Times surges into the boss's eye windows. */
  timesSurges: number;
  /** Piloting: how tidily it lines things up (0..1), and (a last resort: the goal already steers
   *  clear of the front) how many seconds ahead of the Devourer it bolts. */
  pilot: number;
  flee: number;
  /** Buying: "random" buys anything affordable; "value" uses a value table. */
  shop: "random" | "value";
}

export const PROFILES: Record<BotLevel, BotProfile> = {
  toddler: { reaction: 1.5, aimErr: 0.4, dodge: 0.3, noise: 30, random: 0.5, timesSurges: 0, pilot: 0.2, flee: 3, shop: "random" },
  easy: { reaction: 0.8, aimErr: 0.22, dodge: 0.7, noise: 14, random: 0.05, timesSurges: 0.35, pilot: 0.65, flee: 5, shop: "random" },
  normal: { reaction: 0.45, aimErr: 0.1, dodge: 0.78, noise: 6, random: 0, timesSurges: 0.6, pilot: 0.85, flee: 7, shop: "value" },
  hard: { reaction: 0.3, aimErr: 0.05, dodge: 0.93, noise: 5, random: 0, timesSurges: 0.95, pilot: 1, flee: 8, shop: "value" },
};

// ------------------------------------------------------------------ brains

type Task =
  | { k: "helm" } | { k: "gun"; id: number } | { k: "hatch"; id: number } | { k: "crank" } | { k: "wind"; id: number } | { k: "core" } | { k: "lever" }
  | { k: "ammo"; id: number } | { k: "snack"; id: number } | { k: "patch"; id: number } | { k: "repair"; id: number }
  | { k: "prise"; id: number } | { k: "buy"; id: number } | { k: "place" } | { k: "idle" }
  /** Cargo: fetch crate `id` (or, -1, feed the one in hand to the Core). */
  | { k: "cargo"; id: number }
  /** A second pair of hands on a hatch's line (it comes in faster). */
  | { k: "haul"; id: number };

const keyOf = (t: Task) => ("id" in t ? `${t.k}:${t.id}` : t.k);

/** The pilot's current goal, shared with the team. */
export interface Plan { kind: Place["kind"] | "dropoff" | "derelict" | "flee" | "none"; place: number; hatch: number; near: boolean }

export interface Brain {
  crew: number;
  level: BotLevel;
  p: BotProfile;
  /** Own generator, so bots never disturb the game's randomness. */
  rng: number;
  task: Task;
  think: number;
  holdFor: number;
  tap: number;
  aimNoise: number;
  /** Helm: the Moth attack read (0 none, 1 right, 2 fumbled); the goal place and when to re-pick. */
  helmPlan: number;
  goal: number;
  goalT: number;
  /** Unsticking. */
  lastX: number; lastY: number; stuckT: number; jiggle: number; jx: number; jy: number;
  /** Build: the box it's after, the tile it'll place on, and whether it's said Ready. */
  boxGoal: number;
  /** Seconds it's been after that box (give up on it after a while). */
  boxFor: number;
  placeAt: { tx: number; ty: number } | null;
  readySent: boolean;
  /** Boxes this bot gave up on this break (it couldn't get at them). */
  skipBox: number[];
  lane: number;
  t: number;
  /** The pilot getting unstuck (critic v4 §1): seconds the ship has been stalled (pressed on a
   *  solid body, or sitting still with nothing to do there), a detour in progress (seconds left),
   *  and a goal it gave up on for a while (place id, or -2 for the derelict) and for how long. */
  stall?: number; detour?: number; skipGoal?: number; skipT?: number;
}

export interface Team { brains: Brain[]; claims: Map<string, number>; plan: Plan }

/** Make brains for the given crew (default: every crew member with control "bot"). */
export function makeTeam(s: GameState, seed: number, crewIds?: number[], level?: BotLevel): Team {
  const ids = crewIds ?? s.crew.filter((c) => c.control === "bot").map((c) => c.id);
  return {
    brains: ids.map((id) => makeBrain(s.crew[id], seed, level ?? s.crew[id].botLevel ?? "normal")),
    claims: new Map(), plan: { kind: "none", place: -1, hatch: -1, near: false },
  };
}

export function makeBrain(c: Crew, seed: number, level: BotLevel): Brain {
  const rng = seedRng(seed * 977 + c.id * 131 + 7);
  const b: Brain = {
    crew: c.id, level, p: PROFILES[level], rng, task: { k: "idle" }, think: 0, holdFor: 0, tap: 0, aimNoise: 0,
    helmPlan: 0, goal: -1, goalT: 0, lastX: c.x, lastY: c.y, stuckT: 0, jiggle: 0, jx: 0, jy: 0,
    boxGoal: -1, boxFor: 0, placeAt: null, readySent: false, skipBox: [], lane: -1, t: 0,
  };
  b.think = rand(b) * b.p.reaction;
  return b;
}

/** All bot inputs for this tick, as an array indexed by crew id (non-bot entries are undefined). */
export function teamInputs(s: GameState, team: Team, dt = T.dt): Input[] {
  const out: Input[] = [];
  team.claims.clear();
  for (const b of team.brains) team.claims.set(keyOf(b.task), b.crew);
  // (Marked as a bot's: a person can take a station from it, whatever its `control`.)
  for (const b of team.brains) out[b.crew] = { ...botInput(s, b, team, dt), bot: true };
  return out;
}

// ------------------------------------------------------------------ one bot, one tick

const IDLE: Input = { sx: 0, sy: 0, btn: false, shout: false };
const press: Input = { sx: 0, sy: 0, btn: true, shout: false };

export function botInput(s: GameState, b: Brain, team: Team, dt: number): Input {
  const c = s.crew[b.crew];
  if (!c) return IDLE;
  b.t += dt;
  if (s.phase !== "build") { b.readySent = false; b.boxGoal = -1; b.skipBox.length = 0; }
  switch (s.phase) {
    case "system": return shipInput(s, b, team, c, dt);
    case "build": return buildInput(s, b, team, c, dt);
    case "fork": return forkInput(s, b);
    case "twist": { const want = (s.seed + s.log.stopsCleared) % 2 ? 0.6 : -0.6; return { sx: Math.max(-1, Math.min(1, (want - s.twist!.nose) * 4)), sy: 0, btn: false, shout: false }; }
    case "jump": case "launch": b.task = { k: "idle" }; return c.station ? tapOut(b) : IDLE;
    default: return IDLE;
  }
}

/** Step off the station (the phone's separate "step off" button: Input.leave). */
function tapOut(b: Brain): Input {
  if (b.tap === 0) { b.tap = 2; return { ...IDLE, leave: true }; }
  b.tap = Math.max(0, b.tap - 1);
  return IDLE;
}

function shipInput(s: GameState, b: Brain, team: Team, c: Crew, dt: number): Input {
  b.think -= dt;
  if (!valid(s, b.task, c) && b.think > b.p.reaction * 0.5) b.think = b.p.reaction * 0.5;
  if (b.think <= 0) {
    b.think = b.p.reaction * (0.7 + 0.6 * rand(b));
    const next = choose(s, b, team, c);
    if (keyOf(next) !== keyOf(b.task)) { team.claims.delete(keyOf(b.task)); team.claims.set(keyOf(next), b.crew); }
    b.task = next;
    b.aimNoise = gauss(b) * b.p.aimErr;
  }
  const want = b.task.k === "helm" ? "helm" : b.task.k === "gun" ? "gun" : null;
  const wantThing = b.task.k === "gun" ? b.task.id : null;
  if (c.station && (c.station !== want || (wantThing !== null && c.stationThing !== wantThing))) return tapOut(b);
  b.tap = 0;
  const inp = act(s, b, team, c, dt);
  if (c.station) {
    b.holdFor = Math.max(0, b.holdFor - dt);
    if (inp.btn && !c.btnPrev) b.holdFor = 0.35;
    if (b.holdFor > 0) return { ...inp, btn: true };
  }
  return inp;
}

// ------------------------------------------------------------------ choosing a job

const thing = (s: GameState, id: number) => s.things.find((t) => t.id === id) ?? null;

function valid(s: GameState, t: Task, c: Crew): boolean {
  switch (t.k) {
    case "repair": return s.damage.some((d) => d.id === t.id);
    case "patch": return s.damage.some((d) => d.id === t.id) && (c.carrying === "patch" || s.things.some((x) => x.kind === "patches"));
    case "snack": return s.passengers.some((p) => p.id === t.id && p.want === "snack");
    case "prise": return s.enemies.some((e) => e.id === t.id && e.mode === "latched" && e.hp > 0);
    case "lever": return !!s.system && (s.system.leverOpen || s.system.goalFor === "jump");
    case "crank": return s.ship.needle > 0.03 && !!s.things.find((x) => x.kind === "crank" && !x.shorted);
    case "wind": { const m = thing(s, t.id); return !!m && (m.load < 0.5 || m.progress > 0); } // (till it's full)
    case "ammo": { const g = thing(s, t.id); return !!g?.gun && g.gun.ammo < g.gun.maxAmmo; }
    case "buy": return s.boxes.some((x) => x.id === t.id && x.state === "offered" && s.ship.scrap >= x.price);
    case "place": return c.carryBox !== null;
    case "helm": { const h = s.things.find((x) => x.kind === "helm"); return !!h && !h.shorted && (h.user === null || h.user === c.id); }
    case "gun": { const g = thing(s, t.id); return !!g && !g.shorted && (g.user === null || g.user === c.id); }
    case "hatch": { const h = thing(s, t.id); return !!h && !h.shorted; }
    case "haul": return canHaul(s, t.id, c);
    case "cargo": return t.id < 0 ? c.carryCargo !== null : s.cargo.some((x) => x.id === t.id && (x.carriedBy === null || x.carriedBy === c.id));
    default: return true;
  }
}

/** Can this gun swing to a side the wave on now comes from? */
const gunFacesWave = (s: GameState, g: Thing) => !!s.system?.waves.some((w) => (w.state === "warn" || w.state === "on") && w.dirs.some((d) => gunCanAim(g, d)));

/** Every job worth doing now, with a base score (before distance and noise). */
function candidates(s: GameState, c: Crew, b: Brain, team: Team): [Task, number][] {
  const out: [Task, number][] = [];
  const m = s.moth, ship = s.ship;
  if (c.carryBox !== null) return [[{ k: "place" }, 100]];
  // (Cargo rides the overhead rail to the Core by itself: nothing to haul.)
  if (c.carryCargo !== null) out.push([{ k: "cargo", id: -1 }, 70]);

  // The jump: be at the lever as the ship reaches the beacon (or right away if it's open).
  const sysJ = s.system;
  if (sysJ && (sysJ.leverOpen || (sysJ.goalFor === "jump" && Math.hypot(sysJ.beacon.x - s.ship.pos.x, sysJ.beacon.y - s.ship.pos.y) < sysJ.beacon.r + 1800)))
    out.push([{ k: "lever" }, 95]);
  const helm = s.things.find((t) => t.kind === "helm");
  if (helm && !helm.shorted) out.push([{ k: "helm" }, 80]);

  const guns = gunWork(s) || !!(m?.here), wave = waveOn(s);
  for (const g of s.things.filter((t) => t.kind === "gun" && !t.shorted)) {
    let v = 0;
    // (Mining for the job: the gun comes before the hatch. An empty gun is no use: fetch shells.)
    const mining = team.plan.near && team.plan.kind === "rock" && !!openMission(s, "mine");
    const empty = !!g.gun && g.gun.ammo === 0 && s.things.some((t) => t.kind === "ammo");
    if (empty) v = 0;
    // (A wave comes before everything but a full jump: be on a gun as it arrives.)
    else if (wave && gunFacesWave(s, g)) v = 86;
    else if (guns && gunHasTarget(s, g)) v = mining ? 82 : 62;
    else if (team.plan.near && (team.plan.kind === "rock" || team.plan.kind === "pirates")) v = 50;
    else if (s.enemies.some((e) => e.kind === "raider" && e.mode === "chase")) v = 45;
    else if (wave) v = 56;
    if (v) out.push([{ k: "gun", id: g.id }, g.arm !== null ? v - 18 : v]); // (an arm has it)
    if (g.gun && g.gun.ammo < g.gun.maxAmmo * 0.4 && s.things.some((t) => t.kind === "ammo")) out.push([{ k: "ammo", id: g.id }, g.gun.ammo === 0 ? (wave ? 88 : mining || guns ? 78 : 58) : wave ? 50 : 44]);
  }
  for (const h of s.things.filter((t) => t.kind === "hatch" && !t.shorted)) {
    const w = hatchWork(s, h);
    let v = 0;
    if (w) v = w.kind === "cut" ? 85 : 66;
    else if (team.plan.near && team.plan.hatch === h.id && HATCH_PLANS.includes(team.plan.kind)) v = 52;
    else {
      // Something coming up on this side: be ready. (Behind the hatch it's no use.)
      const p = hatchPoint(s, h), fx = Math.cos(h.facing), fy = Math.sin(h.facing);
      if (s.flotsam.some((f) => Math.hypot(f.x - p.x, f.y - p.y) < T.reelReach * 1.6 && (f.x - p.x) * fx + (f.y - p.y) * fy > -40)) v = 28;
    }
    if (v) out.push([{ k: "hatch", id: h.id }, h.arm !== null ? v - 18 : v]);
    if (canHaul(s, h.id, c)) out.push([{ k: "haul", id: h.id }, 30]);
  }
  if (s.things.some((t) => t.kind === "crank" && !t.shorted) && ship.needle > 0.3) out.push([{ k: "crank" }, 18 + ship.needle * 55 - (s.things.some((t) => t.kind === "crank" && t.arm !== null) ? 25 : 0)]);
  for (const t of s.things) if (t.kind === "machine" && t.load < 0.3 && c.job?.id !== t.id && t.arm === null) out.push([{ k: "wind", id: t.id }, t.hot ? 70 : t.load > 0 ? 34 : 60]);
    // (Started one: finish it.)
    else if (t.kind === "machine" && t.progress > 0 && b.task.k === "wind" && b.task.id === t.id && c.job?.id === t.id) out.push([{ k: "wind", id: t.id }, 70]);
  if (m?.here && m.eyesOpen > 0 && s.core.bank.length && rand(b) < b.p.timesSurges) out.push([{ k: "core" }, 55]);
  for (const p of s.passengers) if (p.want === "snack" && p.mode === "seated" && s.things.some((t) => t.kind === "snacks")) out.push([{ k: "snack", id: p.id }, 44]);
  for (const d of s.damage) {
    const t = d.thing >= 0 ? thing(s, d.thing) : null;
    // (Ahead of catching, 66: a job the arrow points at gets someone right away, critic v4 §3.)
    const v = d.kind === "fire" ? 80 : d.kind === "breach" ? 74 : t?.kind === "helm" ? 92 : t?.kind === "gun" && guns ? 80 : 72;
    if (d.kind === "breach" && s.things.some((x) => x.kind === "patches") && !s.crew.some((x) => x.carrying === "patch" && x.id !== c.id)) out.push([{ k: "patch", id: d.id }, v + 2]);
    out.push([{ k: "repair", id: d.id }, v]);
  }
  for (const e of s.enemies) if (e.mode === "latched" && e.hp > 0) out.push([{ k: "prise", id: e.id }, 56]);
  // A trader's wares on the pad: one bot buys the best.
  const ware = bestWare(s, b);
  if (ware) out.push([{ k: "buy", id: ware.id }, 34]);
  out.push([{ k: "idle" }, 0]);
  return out;
}

function choose(s: GameState, b: Brain, team: Team, c: Crew): Task {
  const list = candidates(s, c, b, team);
  if (b.p.random > 0 && rand(b) < b.p.random) return list[Math.floor(rand(b) * list.length)][0];
  let best: Task = { k: "idle" }, bv = -Infinity;
  for (const [t, v0] of list) {
    const key = keyOf(t);
    const holder = team.claims.get(key);
    if (holder !== undefined && holder !== c.id) continue;
    // Someone (a person) already at that station.
    if (t.k === "helm" && s.things.some((x) => x.kind === "helm" && x.user !== null && x.user !== c.id)) continue;
    if (t.k === "gun" && thing(s, t.id)?.user !== null && thing(s, t.id)?.user !== c.id) continue;
    const g = goalOf(s, t, c);
    const dist = g ? pathLength(s, c.x, c.y, g.x, g.y) : 0;
    if (!Number.isFinite(dist)) continue;
    let v = v0 - dist / 40 + gauss(b) * b.p.noise;
    if (key === keyOf(b.task)) v += 12; // carry on with what you're doing
    if (c.station === "helm" && t.k !== "helm") v -= 8; // pilots don't hop off lightly
    if (v > bv) { bv = v; best = t; }
  }
  return best;
}

/** Plans the hatch is needed for. */
const HATCH_PLANS: Plan["kind"][] = ["pod", "cloud", "comet", "dropoff", "trader", "derelict"];

function gunHasTarget(s: GameState, g: Thing) {
  const from = gunMuzzle(s, g);
  return gunTargets(s).some((t) => Math.hypot(t.x - from.x, t.y - from.y) < T.shotSpeed * T.shotLife * 0.95 && gunCanAim(g, leadAngle(s, from, t)));
}

// ------------------------------------------------------------------ doing it

/** Where a task is done (SHIP FRAME). */
function goalOf(s: GameState, t: Task, c: Crew): Vec | null {
  const k = (kind: ThingKind) => s.things.find((x) => x.kind === kind && !x.shorted) ?? s.things.find((x) => x.kind === kind) ?? null;
  const spot = (x: Thing | null) => (x ? useSpot(s, x, c) : null);
  switch (t.k) {
    case "helm": return spot(k("helm"));
    case "gun": case "hatch": case "wind": return spot(thing(s, t.id));
    case "haul": { const h = thing(s, t.id); return h ? besideSpot(s, h) : null; }
    case "crank": return spot(k("crank"));
    case "core": return spot(k("core"));
    case "lever": return spot(k("lever"));
    case "ammo": return c.carrying === "shells" ? spot(thing(s, t.id)) : spot(k("ammo"));
    case "snack": { if (c.carrying !== "snack") return spot(k("snacks")); const p = s.passengers.find((x) => x.id === t.id); return p ? { x: p.x, y: p.y } : null; }
    case "patch": { if (c.carrying !== "patch") return spot(k("patches")); const d = s.damage.find((x) => x.id === t.id); return d ? { x: d.x, y: d.y } : null; }
    case "repair": { const d = s.damage.find((x) => x.id === t.id); return d ? { x: d.x, y: d.y } : null; }
    case "prise": { const e = s.enemies.find((x) => x.id === t.id); return e ? { x: e.insideX, y: e.insideY } : null; }
    case "buy": { const x = s.boxes.find((y) => y.id === t.id); return x ? { x: x.x, y: x.y } : null; }
    case "cargo": { if (t.id < 0) return spot(k("core")); const x = s.cargo.find((y) => y.id === t.id); return x ? { x: x.x, y: x.y } : null; }
    case "place": case "idle": return null;
  }
}

/** Where to stand to use a thing: its access point (wall things, helm), else the nearest open tile beside it. */
function useSpot(s: GameState, t: Thing, c: Crew): Vec {
  if (isWallKind(t.kind) || t.kind === "helm") return { x: t.ax, y: t.ay };
  let best: Vec = { x: t.x, y: t.y }, bd = Infinity;
  for (const [dx, dy] of NEIGHBORS4) {
    if (!tileOpen(s, t.tx + dx, t.ty + dy)) continue;
    const p = tileCenter(t.tx + dx, t.ty + dy);
    const d = Math.hypot(p.x - c.x, p.y - c.y) + s.crew.filter((o) => o.id !== c.id && Math.hypot(o.x - p.x, o.y - p.y) < 20).length * 200;
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

/** Somebody else is at this hatch with work to do, and there's room for one more on the line. */
function canHaul(s: GameState, id: number, c: Crew): boolean {
  const h = thing(s, id);
  if (!h || h.shorted) return false;
  const w = hatchWork(s, h);
  if (!w || (w.kind !== "reel" && w.kind !== "salvage" && w.kind !== "cut")) return false;
  const on = s.crew.filter((o) => o.id !== c.id && o.working && o.job?.kind === "hatch" && o.job.id === id).length;
  return on === 1;
}

/** Where the second person on a hatch's line stands: beside its access point, along the wall. */
function besideSpot(s: GameState, h: Thing): Vec {
  const px = -Math.sin(h.facing), py = Math.cos(h.facing), off = T.useReach - 8;
  for (const sg of [1, -1]) {
    const p = { x: h.ax + px * off * sg, y: h.ay + py * off * sg };
    const t = tileAt(p.x, p.y);
    if (tileOpen(s, t.tx, t.ty)) return p;
  }
  return { x: h.ax, y: h.ay };
}

function walkTo(s: GameState, b: Brain, c: Crew, g: Vec, dt: number, slow = 1): Input {
  // Stuck: not got 6 px from where we last were in a while. (Measured from an anchor, not tick
  // to tick: two crew walking head-on can jostle a pixel each tick and never pass.)
  const moved = Math.hypot(c.x - b.lastX, c.y - b.lastY);
  if (moved < 6) b.stuckT += dt;
  else { b.lastX = c.x; b.lastY = c.y; b.stuckT = 0; }
  if (b.stuckT > 0.6 && b.jiggle <= 0) { b.jiggle = 0.4; const a = rand(b) * Math.PI * 2; b.jx = Math.cos(a); b.jy = Math.sin(a); b.stuckT = 0; b.lastX = c.x; b.lastY = c.y; }
  if (b.jiggle > 0) { b.jiggle -= dt; return { sx: b.jx, sy: b.jy, btn: false, shout: false }; }
  const st = navStep(s, c.x, c.y, g.x, g.y);
  const k = Math.min(1, Math.max(0.35, st.dist / 24)) * slow;
  return { sx: st.dx * k, sy: st.dy * k, btn: false, shout: false };
}

/** Near enough to a spot (or blocked from getting closer by someone standing there). */
const arrived = (c: Crew, g: Vec, b: Brain, r = 8) => Math.hypot(c.x - g.x, c.y - g.y) < r || (Math.hypot(c.x - g.x, c.y - g.y) < 34 && b.stuckT > 0.25);

const sweep = (b: Brain): Input => ({ sx: Math.cos(b.t * 9) * 0.8, sy: Math.sin(b.t * 9) * 0.8, btn: true, shout: false });

/**
 * A clean tap (press one tick, then release) when the button would do what we want here; if a
 * fire or short is on the spot, deal with it first; otherwise edge toward `toward`.
 */
function tapIn(s: GameState, b: Brain, c: Crew, want: (a: Act) => boolean, toward: Vec, dt: number): Input {
  const ctx = contextOf(s, c).act;
  if (ctx.k === "job" && (ctx.job.kind === "fire" || ctx.job.kind === "short" || ctx.job.kind === "breach")) return sweep(b);
  if (!want(ctx)) return walkTo(s, b, c, toward, dt, 0.35);
  if (c.btnPrev) return IDLE;
  return press;
}

/** Hold the button on a job at a thing (re-pressing if the job was dropped). */
function holdAt(s: GameState, b: Brain, c: Crew, t: Thing | null, dt: number, ok: boolean): Input {
  if (!t) return IDLE;
  const g = useSpot(s, t, c);
  if (!(arrived(c, g, b) || (nearThing(c, t) && Math.hypot(c.x - g.x, c.y - g.y) < 30))) return walkTo(s, b, c, g, dt);
  if (!ok) return IDLE;
  if (c.job && c.job.id === t.id) return press;
  const ctx = contextOf(s, c).act;
  if (ctx.k === "job" && ctx.job.id === t.id) return c.btnPrev ? IDLE : press;
  if (ctx.k === "job" && (ctx.job.kind === "fire" || ctx.job.kind === "short" || ctx.job.kind === "breach")) return sweep(b);
  // Not quite in reach of the right thing: step closer.
  return walkTo(s, b, c, { x: t.x, y: t.y }, dt, 0.4);
}

function act(s: GameState, b: Brain, team: Team, c: Crew, dt: number): Input {
  const t = b.task;
  // Cargo in hand but off to do something else: feed it if we're at the Core, else put it down.
  if (c.carryCargo !== null && t.k !== "cargo") return c.btnPrev ? IDLE : press;
  switch (t.k) {
    case "cargo": {
      if (c.carrying) return dropHere(s, b, c, dt);
      if (c.carryCargo !== null) {
        const core = s.things.find((x) => x.kind === "core");
        if (!core) return IDLE;
        if (nearThing(c, core)) return tapIn(s, b, c, (a) => a.k === "feed", { x: core.x, y: core.y }, dt);
        return walkTo(s, b, c, useSpot(s, core, c), dt);
      }
      const x = s.cargo.find((y) => y.id === t.id);
      if (!x) return IDLE;
      if (Math.hypot(x.x - c.x, x.y - c.y) > 22) return walkTo(s, b, c, { x: x.x, y: x.y }, dt);
      return tapIn(s, b, c, (a) => a.k === "pickCargo" && a.id === x.id, { x: x.x, y: x.y }, dt);
    }
    case "idle": {
      if (c.carrying) return dropHere(s, b, c, dt);
      const home = waitSpot(s, c);
      return Math.hypot(c.x - home.x, c.y - home.y) > 12 ? walkTo(s, b, c, home, dt, 0.6) : IDLE;
    }
    case "helm": {
      const h = s.things.find((x) => x.kind === "helm")!;
      if (c.station === "helm") return helmInput(s, b, team);
      if (c.carrying) return dropHere(s, b, c, dt);
      if (!arrived(c, { x: h.ax, y: h.ay }, b, 20)) return walkTo(s, b, c, { x: h.ax, y: h.ay }, dt);
      return tapIn(s, b, c, (a) => a.k === "take" && a.thing === h.id, { x: h.ax, y: h.ay }, dt);
    }
    case "gun": {
      const g = thing(s, t.id);
      if (!g) return IDLE;
      if (c.station === "gun" && c.stationThing === g.id) return gunInput(s, b, g, dt);
      if (c.carrying === "shells" && g.gun && g.gun.ammo < g.gun.maxAmmo && nearThing(c, g)) return tapIn(s, b, c, (a) => a.k === "load" && a.thing === g.id, { x: g.ax, y: g.ay }, dt);
      if (c.carrying) return dropHere(s, b, c, dt);
      if (!arrived(c, { x: g.ax, y: g.ay }, b, 20)) return walkTo(s, b, c, { x: g.ax, y: g.ay }, dt);
      return tapIn(s, b, c, (a) => a.k === "take" && a.thing === g.id, { x: g.ax, y: g.ay }, dt);
    }
    case "hatch": {
      const h = thing(s, t.id);
      if (c.carrying) return dropHere(s, b, c, dt);
      return holdAt(s, b, c, h, dt, !!h && hatchWork(s, h) !== null);
    }
    case "haul": {
      const h = thing(s, t.id);
      if (!h) return IDLE;
      if (c.carrying) return dropHere(s, b, c, dt);
      const g = besideSpot(s, h);
      if (!arrived(c, g, b, 10)) return walkTo(s, b, c, g, dt);
      if (c.job && c.job.id === h.id) return press;
      return tapIn(s, b, c, (a) => a.k === "job" && a.job.id === h.id, { x: h.ax, y: h.ay }, dt);
    }
    case "crank": return c.carrying ? dropHere(s, b, c, dt) : holdAt(s, b, c, s.things.find((x) => x.kind === "crank" && !x.shorted) ?? null, dt, s.ship.needle > 0.02);
    case "wind": return c.carrying ? dropHere(s, b, c, dt) : holdAt(s, b, c, thing(s, t.id), dt, true);
    case "core": return c.carrying ? dropHere(s, b, c, dt) : holdAt(s, b, c, s.things.find((x) => x.kind === "core") ?? null, dt, s.core.bank.length > 0 && !s.surge);
    case "lever": return c.carrying ? dropHere(s, b, c, dt) : holdAt(s, b, c, s.things.find((x) => x.kind === "lever") ?? null, dt, true);
    case "ammo": {
      const g = thing(s, t.id);
      if (!g) return IDLE;
      if (c.carrying === "shells") {
        const spot = { x: g.ax, y: g.ay };
        if (nearThing(c, g)) return tapIn(s, b, c, (a) => a.k === "load" && a.thing === g.id, spot, dt);
        return walkTo(s, b, c, spot, dt);
      }
      if (c.carrying) return dropHere(s, b, c, dt);
      return fetch(s, b, c, "ammo", dt);
    }
    case "snack": {
      const p = s.passengers.find((x) => x.id === t.id);
      if (!p) return IDLE;
      if (c.carrying === "snack") {
        if (Math.hypot(p.x - c.x, p.y - c.y) < T.serveReach - 8) return tapIn(s, b, c, (a) => a.k === "serve" && a.id === p.id, { x: p.x, y: p.y }, dt);
        return walkTo(s, b, c, { x: p.x, y: p.y }, dt);
      }
      if (c.carrying) return dropHere(s, b, c, dt);
      return fetch(s, b, c, "snacks", dt);
    }
    case "patch": {
      const d = s.damage.find((x) => x.id === t.id);
      if (!d) return IDLE;
      if (c.carrying !== "patch") { if (c.carrying) return dropHere(s, b, c, dt); return fetch(s, b, c, "patches", dt); }
      return repairInput(s, b, c, d, dt);
    }
    case "repair": {
      const d = s.damage.find((x) => x.id === t.id);
      if (!d) return IDLE;
      if (c.carrying && c.carrying !== "patch") return dropHere(s, b, c, dt);
      return repairInput(s, b, c, d, dt);
    }
    case "prise": {
      const e = s.enemies.find((x) => x.id === t.id);
      if (!e) return IDLE;
      if (Math.hypot(e.insideX - c.x, e.insideY - c.y) > T.priseReach - 10) return walkTo(s, b, c, { x: e.insideX, y: e.insideY }, dt);
      if (c.job?.id === e.id) return press;
      return c.btnPrev ? IDLE : press;
    }
    case "buy": {
      const x = s.boxes.find((y) => y.id === t.id);
      if (!x) return IDLE;
      if (c.carrying) return dropHere(s, b, c, dt);
      if (Math.hypot(x.x - c.x, x.y - c.y) > 30) return walkTo(s, b, c, { x: x.x, y: x.y }, dt);
      if (c.buying === x.id) return press;
      return c.btnPrev ? IDLE : press;
    }
    case "place": return placeInput(s, b, c, dt);
  }
}

function repairInput(s: GameState, b: Brain, c: Crew, d: GameState["damage"][number], dt: number): Input {
  const l = Math.hypot(d.x - c.x, d.y - c.y);
  // (In reach is enough: the spot itself may be too near a wall, or someone, to stand on.)
  if (l > 30 && !(l < T.repairReach - 4 && (b.stuckT > 0.2 || l < T.repairReach - 10))) return walkTo(s, b, c, { x: d.x, y: d.y }, dt);
  if (c.job && c.job.id !== d.id) return IDLE; // let go of the other one first
  return sweep(b);
}

/** Walk to a thing that hands something out and tap it. */
function fetch(s: GameState, b: Brain, c: Crew, kind: ThingKind, dt: number): Input {
  const t = s.things.find((x) => x.kind === kind);
  if (!t) return IDLE;
  const g = useSpot(s, t, c);
  const item = kind === "ammo" ? "shells" : kind === "snacks" ? "snack" : "patch";
  const want = (a: Act) => a.k === "grab" && a.item === item;
  if (!nearThing(c, t) || !arrived(c, g, b, 16)) {
    if (nearThing(c, t) && b.stuckT > 0.2) return tapIn(s, b, c, want, { x: t.x, y: t.y }, dt);
    return walkTo(s, b, c, g, dt);
  }
  return tapIn(s, b, c, want, { x: t.x, y: t.y }, dt);
}

function dropHere(s: GameState, b: Brain, c: Crew, dt: number): Input {
  // Put it back if its shelf is close, else drop it.
  void dt;
  if (c.btnPrev) return IDLE;
  return press;
}

/** A spot to wait at, out of the way (one per crew member, both halves of the ship): the open
 *  floor tile nearest a per-crew anchor round the ship's middle, away from things' use spots. */
function waitSpot(s: GameState, c: Crew): Vec {
  const side = c.id % 2 ? 1 : -1, row = Math.floor(c.id / 2) - 1.5;
  const ax = SHIP_CENTER.x + side * TILE * 1.6, ay = SHIP_CENTER.y + row * TILE * 1.2;
  let best: Vec = { x: c.x, y: c.y }, bd = Infinity;
  const me = tileAt(c.x, c.y);
  for (let ty = me.ty - 8; ty <= me.ty + 8; ty++) for (let tx = me.tx - 8; tx <= me.tx + 8; tx++) {
    if (!tileOpen(s, tx, ty)) continue;
    const p = tileCenter(tx, ty);
    if (s.things.some((t) => Math.hypot(t.ax - p.x, t.ay - p.y) < TILE * 0.7)) continue;
    const d = Math.hypot(p.x - ax, p.y - ay) + s.crew.filter((o) => o.id !== c.id && Math.hypot(o.x - p.x, o.y - p.y) < 30).length * 80;
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

// ------------------------------------------------------------------ placing a carried box

function placeInput(s: GameState, b: Brain, c: Crew, dt: number): Input {
  const box = s.boxes.find((x) => x.id === c.carryBox);
  if (!box || box.item === "repair") return IDLE;
  if (box.item === "module") {
    // A module: stand inside by the attach point's doorway, then tap.
    const a = box.module ? suggestAttach(s, box.module) : null;
    if (!a) { b.boxGoal = -1; return c.btnPrev ? IDLE : press; } // nowhere: put it down
    const mid = a.door[Math.floor(a.door.length / 2)];
    const dir = a.side === "right" ? [1, 0] : a.side === "left" ? [-1, 0] : [0, 1];
    const sp = tileCenter(mid.tx - dir[0], mid.ty - dir[1]);
    if (c.placeAttach !== a.id || !c.placeTile?.ok || Math.hypot(sp.x - c.x, sp.y - c.y) > 20) return walkTo(s, b, c, sp, dt);
    return c.btnPrev ? IDLE : press;
  }
  const kind = box.item;
  // (Somebody else's gun got there first: only stack them once there are enough to go round.)
  const stack = kind === "gun" && !!b.placeAt && s.things.some((t) => t.kind === "gun" && t.tx === b.placeAt!.tx && t.ty === b.placeAt!.ty) && s.things.filter((t) => t.kind === "gun").length < gunsWanted(s);
  if (!b.placeAt || stack || !canPut(s, kind, b.placeAt.tx, b.placeAt.ty, box?.level)) b.placeAt = suggestTile(s, kind, null);
  const at = b.placeAt;
  if (!at) { b.boxGoal = -1; return c.btnPrev ? IDLE : press; } // nowhere: drop it
  // Stand on a free tile beside it (a wall thing's inside tile) and face it.
  const stand = standFor(s, kind, at, c);
  if (!stand) { b.placeAt = null; return IDLE; }
  const sp = tileCenter(stand.tx, stand.ty);
  const here = tileAt(c.x, c.y), onStand = here.tx === stand.tx && here.ty === stand.ty;
  const off = Math.hypot(sp.x - c.x, sp.y - c.y);
  if (!onStand || (off > 12 && off > 22 - b.stuckT * 20)) return walkTo(s, b, c, sp, dt);
  const tc = tileCenter(at.tx, at.ty);
  const dx = tc.x - c.x, dy = tc.y - c.y, l = Math.hypot(dx, dy) || 1;
  if (c.btnPrev) return IDLE;
  return { sx: dx / l, sy: dy / l, btn: true, shout: false };
}

function standFor(s: GameState, kind: ThingKind, at: { tx: number; ty: number }, c: Crew) {
  if (isWallKind(kind)) { const w = wallSpot(at.tx, at.ty); return w && tileOpen(s, w.ix, w.iy) ? { tx: w.ix, ty: w.iy } : null; }
  let best: { tx: number; ty: number } | null = null, bd = Infinity;
  for (const [dx, dy] of NEIGHBORS4) {
    const tx = at.tx + dx, ty = at.ty + dy;
    if (!tileOpen(s, tx, ty)) continue;
    const p = tileCenter(tx, ty), d = Math.hypot(p.x - c.x, p.y - c.y);
    if (d < bd) { bd = d; best = { tx, ty }; }
  }
  return best;
}

// ------------------------------------------------------------------ the build break

/** What a box is worth to this crew (0 = don't want it). */
function boxValue(s: GameState, b: Brain, box: Box): number {
  const n = (k: ThingKind) => s.things.filter((t) => t.kind === k).length + s.boxes.filter((x) => x.state === "owned" && x.item === k).length;
  const crew = s.crew.length;
  if (box.item === "repair") return s.ship.hull < s.ship.maxHull * 0.75 ? 12 : s.ship.hull < s.ship.maxHull * 0.92 ? 7 : 3;
  if (box.item === "module") return box.module && suggestAttach(s, box.module) ? 9 : 0;
  if (box.item === "part") {
    if (!box.part) return 0;
    const free = s.parts.includes(null);
    return free ? partValue(s, box.part) : 0;
  }
  switch (box.item) {
    case "gun": return n("gun") < gunsWanted(s) ? 9 : s.things.some((t) => t.kind === "gun" && (t.level ?? 1) < 3) ? 7 : 0;
    case "hatch": return n("hatch") < (crew >= 6 ? 3 : 2) ? 7 : n("hatch") < Math.ceil(crew / 2) ? 4 : 0;
    case "socket": return n("socket") < 2 ? 6 : n("socket") < 4 ? 3 : 0;
    case "snacks": return n("snacks") ? 0 : 5;
    case "patches": return n("patches") ? 0 : 5;
    case "lamp": return n("lamp") ? 0 : 3;
    case "ammo": return n("ammo") < n("gun") ? 6 : 0;
    case "bunk": return n("bunk") < 2 ? 3 : 0;
    case "arm": return n("arm") < 3 ? 8 : 4;
    case "crank": return n("crank") ? 0 : 8;
    default: return 0;
  }
}

function partValue(s: GameState, part: PartId): number {
  const n = s.crew.length;
  const base: Record<PartId, number> = {
    sparkPlug: 6, luckyRivet: 7, fireBucket: 4, gunOil: 6, cupholder: 5, swerveBell: 4, busyBee: n <= 4 ? 7 : 4, penPal: 3,
    scrapMagnet: 3, autopilot: n <= 2 ? 5 : 2, patchDrone: n <= 3 ? 6 : 3, echoChamber: 5, tuningFork: 5, hatTrick: 6,
    hotStreak: 4, hoarder: 4, fireDrill: 3, closeShave: 3, bigBattery: 9, mirrorLine: 6, fullHouse: 5, furnace: 4,
  };
  return base[part] ?? 3;
}

/** The best trader ware this bot would buy now (one bot: the lowest id among bots). */
function bestWare(s: GameState, b: Brain): Box | null {
  let best: Box | null = null, bv = 2;
  for (const x of s.boxes) {
    if (x.from !== "trader" || x.state !== "offered" || x.carriedBy !== null || s.ship.scrap < x.price) continue;
    const v = boxValue(s, b, x) - x.price * 0.15;
    if (v > bv) { bv = v; best = x; }
  }
  return best;
}

function buildInput(s: GameState, b: Brain, team: Team, c: Crew, dt: number): Input {
  const build = s.build!;
  if (build.t < 0.6) return IDLE;
  if (c.carryBox !== null) return build.t > 60 ? (c.btnPrev ? IDLE : press) : placeInput(s, b, c, dt);
  // Pick a box: owned ones first (the kit, things picked up), then the free picks, then buys.
  // (Which room goes on is for people to choose, when there are any.)
  const picking = c.control === "human" || !s.crew.some((x) => x.control === "human");
  const taken = new Set(team.brains.filter((x) => x !== b).map((x) => x.boxGoal));
  const valid = (x: Box | undefined) => !!x && x.carriedBy === null && !taken.has(x.id) && !b.skipBox.includes(x.id)
    && (x.state === "owned" || (x.from === "pick" && picking && !team.brains.some((q) => q !== b && s.boxes.some((y) => y.id === q.boxGoal && y.from === "pick"))) || (x.from !== "pick" && ((build.freeLeft > 0 && x.from !== "trader") || s.ship.scrap >= x.price)));
  if (!valid(s.boxes.find((x) => x.id === b.boxGoal))) b.boxGoal = -1;
  b.boxFor = b.boxGoal < 0 ? 0 : b.boxFor + dt;
  if (b.boxFor > 12) { b.skipBox.push(b.boxGoal); b.boxGoal = -1; b.boxFor = 0; } // can't get at it
  // Taking too long (a person would give up and leave it to the auto-place): ready up.
  if ((build.t > 45 && b.boxGoal < 0) || build.t > 90) return build.ready[c.id] ? IDLE : { ...IDLE, ready: true };
  if (b.boxGoal < 0) {
    const owned = s.boxes.filter((x) => x.state === "owned" && valid(x)
      && (x.item === "repair" || (x.item === "module" ? !!x.module && suggestAttach(s, x.module) !== null : suggestTile(s, x.item) !== null)));
    const rooms = s.boxes.filter((x) => x.from === "pick" && build.t > 3 && valid(x) && suggestAttach(s, x.module!) !== null);
    if (rooms.length) b.boxGoal = rooms[Math.min(rooms.length - 1, Math.floor(Math.abs(gauss(b)) * 1.2))].id;
    else if (owned.length) b.boxGoal = owned[0].id;
    else {
      const offers = s.boxes.filter((x) => x.state === "offered" && x.from !== "pick" && valid(x));
      const free = build.freeLeft > 0;
      let best: Box | null = null, bv = free ? 0.5 : 2;
      for (const x of offers) {
        if (!free && s.ship.scrap < x.price) continue;
        if (boxValue(s, b, x) <= 0) continue;
        let v = boxValue(s, b, x) + gauss(b) * (b.p.shop === "random" ? 4 : 0.5);
        if (!free) v -= x.price * 0.15;
        if (x.item === "repair" && s.ship.hull < s.ship.maxHull * 0.92) v = boxValue(s, b, x) * 2; // always worth fixing the hull
        if (v > bv) { bv = v; best = x; }
      }
      // Only one bot spends scrap at a time.
      if (best && !free && team.brains.some((x) => x !== b && x.boxGoal >= 0 && s.boxes.find((y) => y.id === x.boxGoal)?.state === "offered")) best = null;
      if (best) b.boxGoal = best.id;
    }
  }
  const box = s.boxes.find((x) => x.id === b.boxGoal);
  // All put away: a spare gun or hatch at the front goes to a new room (people's own things stay put).
  if (!box && picking && team.brains[0] === b && build.t < 40 && !s.crew.some((x) => x.carryBox !== null)) {
    const t = worthMoving(s);
    if (t) {
      if (build.ready[c.id]) return { ...IDLE, ready: true };
      const a = contextOf(s, c).act;
      if (a.k === "pickThing" && a.thing === t.id) { b.placeAt = null; return c.btnPrev ? IDLE : press; }
      if (Math.hypot(t.ax - c.x, t.ay - c.y) > 24) return walkTo(s, b, c, { x: t.ax, y: t.ay }, dt);
      const l = Math.hypot(t.x - c.x, t.y - c.y) || 1;
      return { sx: ((t.x - c.x) / l) * 0.4, sy: ((t.y - c.y) / l) * 0.4, btn: false, shout: false }; // (turn to face it)
    }
  }
  if (!box) {
    if (!build.ready[c.id]) return { ...IDLE, ready: true };
    const home = waitSpot(s, c);
    return Math.hypot(c.x - home.x, c.y - home.y) > 12 ? walkTo(s, b, c, home, dt, 0.6) : IDLE;
  }
  if (build.ready[c.id]) return { ...IDLE, ready: true }; // un-ready while busy
  if (Math.hypot(box.x - c.x, box.y - c.y) > 28) return walkTo(s, b, c, { x: box.x, y: box.y }, dt);
  const ctx = contextOf(s, c).act;
  if (ctx.k === "pickBox" && ctx.box === box.id) return c.btnPrev ? IDLE : press;
  if (ctx.k === "buy" && ctx.box === box.id) return c.buying === box.id || !c.btnPrev ? press : IDLE;
  if (ctx.k === "pickBox" || ctx.k === "buy") return walkTo(s, b, c, { x: box.x, y: box.y }, dt, 0.3);
  // Something else is nearer to hand (a placed thing next to the box): step right onto the box,
  // and if that doesn't do it, leave this box be.
  if (Math.hypot(box.x - c.x, box.y - c.y) > 5) return walkTo(s, b, c, { x: box.x, y: box.y }, dt, 0.3);
  b.skipBox.push(box.id); b.boxGoal = -1;
  return IDLE;
}

// ------------------------------------------------------------------ flying

const angDiff = (a: number, bb: number) => Math.atan2(Math.sin(a - bb), Math.cos(a - bb));


/** The hatch to work a place with (the one a bot or person is at, else the first). */
function serviceHatch(s: GameState): Thing | null {
  const hs = s.things.filter((t) => t.kind === "hatch" && !t.shorted);
  return hs.find((h) => s.crew.some((c) => nearThing(c, h) && !c.station)) ?? hs[0] ?? null;
}

function helmInput(s: GameState, b: Brain, team: Team): Input {
  const m = s.moth, sys = s.system!, ship = s.ship;
  // The boss: burn during the grab, counter the gust, slip the lunge.
  if (m?.grab) return { sx: 0, sy: -1, btn: true, shout: false };
  const a = m?.attack;
  if (a && (a.kind === "gust" || a.kind === "lunge") && a.stage === "active") {
    if (b.helmPlan === 0) b.helmPlan = rand(b) < b.p.dodge ? 1 : 2;
    if (a.kind === "gust") return b.helmPlan === 1 ? { sx: -a.dir, sy: 0, btn: true, shout: false } : IDLE;
    return b.helmPlan === 1 ? { sx: a.dir > 0 ? 1 : -1, sy: 0.3, btn: true, shout: false } : IDLE;
  }
  if (!a) b.helmPlan = 0;

  // The jump: make for the beacon at the route's end and stop there.
  const tl = s.devourer.timeLeft;
  const leaving = sys.goalFor === "jump";
  const me = onRoute(sys, ship.pos.x, ship.pos.y);
  const onAhead = (dist: number, lat = me.lat * 0.6) => besideRoute(sys, Math.min(sys.route.length, me.d + dist), lat);
  if (leaving) {
    team.plan = { kind: "none", place: -1, hatch: -1, near: false };
    return fly(s, b, { x: sys.beacon.x, y: sys.beacon.y }, { x: 0, y: 0 }, tl < 20, 1);
  }
  // Run from the Devourer (last resort, when it's right behind us): on up the route, burning.
  if (tl < b.p.flee || s.devourer.warning) {
    team.plan = { kind: "flee", place: -1, hatch: -1, near: false };
    return fly(s, b, onAhead(2000), { x: 0, y: 0 }, true);
  }

  // Waiting at the beacon for the gauge: keep to the holding circle (what the ship does with the
  // stick let go), and let the hatches and guns work.
  if (sys.atBeacon && !s.jump.full && !s.moth && me.d > sys.route.length - 250) {
    const r = nearest(s.enemies.filter((e) => e.kind === "raider"), ship.pos);
    const junk = nearest(s.flotsam.filter((f) => f.place < 0), ship.pos);
    team.plan = { kind: r ? "pirates" : "none", place: r ? r.place : -1, hatch: -1, near: !!r };
    if (!junk || Math.hypot(junk.x - ship.pos.x, junk.y - ship.pos.y) > 900) return IDLE;
  }

  // Against the clock (an outrun mission): burn up the route whenever there's nothing to slow for.
  const race = !!openMission(s, "outrun") && ship.fuel > 2;

  // Pirates on our tail: fight them with the gun in front (moving, so their shots miss), or run.
  const chasers = s.enemies.filter((e) => e.kind === "raider" && e.mode === "chase");
  // (They come to us: the gun deals with them while we carry on. Hurt badly or no gun: run on.)
  if (chasers.length && (ship.hull < ship.maxHull * 0.4 || !s.things.some((t) => t.kind === "gun"))) {
    const r = nearest(chasers, ship.pos)!;
    team.plan = { kind: "pirates", place: r.place, hatch: -1, near: true };
    return fly(s, b, onAhead(1500), { x: 0, y: 0 }, true);
  }

  // Unsticking (critic v4 §1): pressed on a solid body, or sat still where there's nothing to do,
  // for about 3 s: give up on that goal for a while and fly on round it, toward the lane's middle.
  {
    const sp0 = sys.setpiece;
    const speed = Math.hypot(ship.vel.x, ship.vel.y);
    const cur = sys.places.find((x) => x.id === sys.goal) ?? null;
    // (Lingering at a place, alongside the derelict or at the beacon is the job, not a stall.)
    const doing = s.crew.some((c) => c.working && c.job?.kind === "hatch") || sys.atBeacon
      || (cur !== null && Math.hypot(cur.x - ship.pos.x, cur.y - ship.pos.y) < (cur.kind === "whale" ? paceRange(cur)[1] + 200 : cur.r + 450))
      || (sp0.goal && Math.hypot(sp0.x - ship.pos.x, sp0.y - ship.pos.y) < sp0.r + 450);
    const stalled = (ship.contact ?? 0) > 0.25 || (speed < 25 && !doing);
    b.stall = stalled ? (b.stall ?? 0) + T.dt : Math.max(0, (b.stall ?? 0) - T.dt * 2);
    b.skipT = Math.max(0, (b.skipT ?? 0) - T.dt);
    b.detour = Math.max(0, (b.detour ?? 0) - T.dt);
    if (b.stall >= T.botStall) {
      b.stall = 0; b.detour = T.botDetour;
      b.skipGoal = sp0.goal ? -2 : sys.goal; b.skipT = T.botSkipGoal;
    }
    if (b.detour > 0) {
      team.plan = { kind: "none", place: -1, hatch: -1, near: false };
      return fly(s, b, onAhead(1400, me.lat * 0.3), { x: 0, y: 0 }, true, 1);
    }
  }
  const skipping = (b.skipT ?? 0) > 0;
  // Head for the goal the rules picked (the one the TV shows), noticing a change after a moment.
  if (b.goal === sys.goal) b.goalT = b.p.reaction;
  else if ((b.goalT -= T.dt) <= 0 || !sys.places.some((p) => p.id === b.goal)) { b.goal = sys.goal; b.goalT = b.p.reaction; }
  const p = sys.places.find((x) => x.id === b.goal && x.state !== "eaten" && (x.state !== "done" || x.kind === "planet") && !(skipping && x.id === b.skipGoal));
  const h = serviceHatch(s);
  // The derelict set-piece: pull up with the hatch's side to its hull, and hold still there.
  const sp = sys.setpiece;
  if (sp.goal && !p && !(skipping && b.skipGoal === -2)) {
    // The hatch on the side facing it (the derelict's off the lane's edge: come at it from inside).
    const h = derelictHatch(s) ?? undefined;
    const hp = h ? hatchPoint(s, h) : ship.pos;
    const ho = { x: hp.x - ship.pos.x, y: hp.y - ship.pos.y };
    const fx = h ? Math.cos(h.facing) : 1, fy = h ? Math.sin(h.facing) : 0;
    const d = Math.hypot(sp.x - ship.pos.x, sp.y - ship.pos.y);
    team.plan = { kind: "derelict", place: -1, hatch: h?.id ?? -1, near: d < sp.r + 900 };
    return fly(s, b, { x: sp.x - fx * (sp.r + 130) - ho.x, y: sp.y - fy * (sp.r + 130) - ho.y }, { x: 0, y: 0 }, d > 2000, 0.8);
  }
  if (!p) {
    team.plan = { kind: "none", place: -1, hatch: -1, near: false };
    // Nothing to visit: on up the route, sweeping up loose scrap on the way.
    const junk = h ? nearest(s.flotsam.filter((f) => f.place < 0), hatchPoint(s, h)) : null;
    if (junk && Math.hypot(junk.x - ship.pos.x, junk.y - ship.pos.y) < 900) {
      const hp = hatchPoint(s, h!);
      return fly(s, b, { x: junk.x - (hp.x - ship.pos.x), y: junk.y - (hp.y - ship.pos.y) }, { x: 0, y: 0 }, false, 0.6);
    }
    return fly(s, b, onAhead(1200, 0), { x: 0, y: 0 }, tl < 40 || race, 1);
  }
  team.plan.kind = sys.goalFor === "dropoff" && p.kind === "planet" ? "dropoff" : p.kind;
  const hOff = h ? { x: hatchPoint(s, h).x - ship.pos.x, y: hatchPoint(s, h).y - ship.pos.y } : { x: 0, y: 0 };
  const d = Math.hypot(p.x - ship.pos.x, p.y - ship.pos.y);
  team.plan = { kind: team.plan.kind, place: p.id, hatch: h?.id ?? -1, near: d < p.r + 900 };
  const jitter = (1 - b.p.pilot) * 120;
  const wob = { x: Math.sin(b.t * 0.7 + b.crew) * jitter, y: Math.cos(b.t * 0.5) * jitter };
  switch (team.plan.kind) {
    case "dropoff": {
      // Pull up with the hatch's side to the planet, the hatch just off its surface.
      const fx = h ? Math.cos(h.facing) : 1, fy = h ? Math.sin(h.facing) : 0;
      const tgt = { x: p.x - fx * (p.r + 110) - hOff.x, y: p.y - fy * (p.r + 110) - hOff.y };
      return fly(s, b, add(tgt, { x: wob.x * 0.3, y: wob.y * 0.3 }), { x: 0, y: 0 }, false, 0.9);
    }
    case "cloud": {
      // The nearest piece to the hatch, slowly.
      const hp = h ? hatchPoint(s, h) : ship.pos;
      const pieces = s.flotsam.filter((f) => f.place === p.id);
      const f = nearest(pieces, hp);
      const tgt = f ? { x: f.x - hOff.x, y: f.y - hOff.y } : { x: p.x, y: p.y };
      return fly(s, b, add(tgt, wob), { x: 0, y: 0 }, false, d < p.r + 400 ? 0.45 : 1);
    }
    case "rock": {
      // Stand off at gun range with the rock in front of a gun, still; chunks drift to the hatch.
      const g = s.things.find((t) => t.kind === "gun" && t.user !== null) ?? s.things.find((t) => t.kind === "gun");
      const gOff = g ? { x: gunMuzzle(s, g).x - ship.pos.x, y: gunMuzzle(s, g).y - ship.pos.y } : { x: 0, y: 0 };
      // (The nearest spot round it that puts it well inside the gun's swing.)
      let tgt = { x: p.x, y: p.y }, bd = Infinity;
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2, at = { x: p.x - Math.cos(a) * (p.r + 420) - gOff.x, y: p.y - Math.sin(a) * (p.r + 420) - gOff.y };
        if (g && !(gunCanAim(g, a - 0.25) && gunCanAim(g, a + 0.25))) continue;
        const dd = Math.hypot(at.x - ship.pos.x, at.y - ship.pos.y);
        if (dd < bd) { bd = dd; tgt = at; }
      }
      // (Mining for the mission: keep the rock in the gun's sights till it breaks.)
      const chunk = openMission(s, "mine") ? null : nearest(s.flotsam.filter((f) => f.place === p.id), h ? hatchPoint(s, h) : ship.pos);
      if (chunk && Math.hypot(chunk.x - ship.pos.x, chunk.y - ship.pos.y) < 900) return fly(s, b, { x: chunk.x - hOff.x, y: chunk.y - hOff.y }, { x: 0, y: 0 }, false, 0.5);
      return fly(s, b, add(tgt, wob), { x: 0, y: 0 }, false, 0.8);
    }
    case "pod": case "trader": {
      // They move: catch up, then hold the hatch beside them at their speed.
      const tgt = { x: p.x - hOff.x * 1.25, y: p.y - hOff.y * 1.25 };
      return fly(s, b, add(tgt, { x: wob.x * 0.3, y: wob.y * 0.3 }), d < 900 ? p.vel : { x: 0, y: 0 }, d > 1600, 0.8);
    }
    case "comet": {
      const hp = h ? hatchPoint(s, h) : ship.pos;
      const spark = nearest(s.flotsam.filter((f) => f.place === p.id), hp);
      if (spark && Math.hypot(spark.x - hp.x, spark.y - hp.y) < 700) return fly(s, b, { x: spark.x - hOff.x, y: spark.y - hOff.y }, { x: spark.vx, y: spark.vy }, false, 1);
      // Get alongside its tail.
      const sp = Math.hypot(p.vel.x, p.vel.y) || 1;
      const tgt = { x: p.x - (p.vel.x / sp) * 220 - hOff.x, y: p.y - (p.vel.y / sp) * 220 - hOff.y };
      return fly(s, b, tgt, d < 900 ? p.vel : { x: 0, y: 0 }, d > 1500, 1);
    }
    case "whale": {
      // Fly alongside, off its flank (clear of its body), at its speed.
      const sp = Math.hypot(p.vel.x, p.vel.y) || 1;
      const nx = -p.vel.y / sp, ny = p.vel.x / sp;
      const pr = paceRange(p);
      const off = (pr[0] + pr[1]) / 2;
      // (The flank inside the lane: the outer one can lie past the lane's edge. Then the nearer.)
      const inLane = (sd: number) => Math.abs(onRoute(sys, p.x + nx * off * sd, p.y + ny * off * sd).lat) <= laneHalf(sys, me.d) - 250;
      const near = (ship.pos.x - p.x) * nx + (ship.pos.y - p.y) * ny >= 0 ? 1 : -1;
      const side = inLane(near) || !inLane(-near) ? near : -near;
      const tgt = { x: p.x + nx * off * side, y: p.y + ny * off * side };
      return fly(s, b, add(tgt, { x: wob.x * 0.5, y: wob.y * 0.5 }), d < 1200 ? p.vel : { x: 0, y: 0 }, d > 1500, 1);
    }
    case "nebula": return fly(s, b, add({ x: p.x, y: p.y }, wob), { x: 0, y: 0 }, false, 0.8);
    case "pirates": {
      // Hold off at the raiders' circling distance and let the gun work.
      const r = nearest(s.enemies.filter((e) => e.place === p.id), ship.pos) ?? p;
      const dx = ship.pos.x - r.x, dy = ship.pos.y - r.y, l = Math.hypot(dx, dy) || 1;
      return fly(s, b, { x: r.x + (dx / l) * 500, y: r.y + (dy / l) * 500 }, { x: 0, y: 0 }, false, 0.7);
    }
    default: return fly(s, b, { x: p.x, y: p.y }, { x: 0, y: 0 }, false);
  }
}

const add = (a: Vec, b: Vec) => ({ x: a.x + b.x, y: a.y + b.y });
function nearest<V extends { x: number; y: number }>(list: V[], p: Vec): V | null {
  let best: V | null = null, bd = Infinity;
  for (const x of list) { const d = Math.hypot(x.x - p.x, x.y - p.y); if (d < bd) { bd = d; best = x; } }
  return best;
}

/** Steer the ship's middle to a world point, matching a velocity there. */
function fly(s: GameState, b: Brain, tgt: Vec, match: Vec, burn: boolean, slow = 1): Input {
  const ship = s.ship, sys = s.system!;
  let dx = tgt.x - ship.pos.x, dy = tgt.y - ship.pos.y;
  const d = Math.hypot(dx, dy);
  // Steer round planets, the star, rocks, pods and traders (bumps don't hurt, but they waste time).
  const live = (p: Place) => p.state !== "done" && p.state !== "eaten";
  const bodies: { x: number; y: number; r: number }[] = [...sys.places.filter((p) => p.kind === "planet"
    || ((p.kind === "rock" || p.kind === "pod" || p.kind === "trader") && live(p))), ...sys.giants];
  if (sys.setpiece.kind === "derelict" && sys.setpiece.state !== "eaten") bodies.push(sys.setpiece);
  let ax = 0, ay = 0;
  for (const bo of bodies) {
    const ox = ship.pos.x - bo.x, oy = ship.pos.y - bo.y, od = Math.hypot(ox, oy) || 1;
    // (Big bodies, like giant rocks, are seen coming from further off.)
    const look = Math.max(250, bo.r * 0.8);
    if (od > bo.r + HULL_REACH + look + 10) continue;
    const q = toShip(s, bo.x, bo.y);
    const clear = hullGap(q.x, q.y).d - bo.r;
    // (The body we're pulling up to: steer round it on the way, not once we're nearly there.)
    if (clear > look || (Math.hypot(tgt.x - bo.x, tgt.y - bo.y) < bo.r + HULL_REACH && d < 350)) continue;
    // Only if it's roughly in the way.
    if ((dx * -ox + dy * -oy) / ((d || 1) * od) < 0.3) continue;
    const k = (look - Math.max(0, clear)) / look;
    // Sideways, the way that's closer to the target.
    const tx = -oy / od, ty = ox / od, sgn = tx * dx + ty * dy >= 0 ? 1 : -1;
    ax += (tx * sgn + ox / od * 0.5) * k * 300; ay += (ty * sgn + oy / od * 0.5) * k * 300;
  }
  // Hazards across the path: where will each be at its closest pass? Slide sideways out of the way.
  // (A better pilot notices more of them.)
  for (const hz of sys.hazards) {
    const rx = hz.x - ship.pos.x, ry = hz.y - ship.pos.y;
    if (Math.hypot(rx, ry) > HULL_REACH + hz.r + 1000) continue;
    if (((hz.id * 7919 + b.crew * 104729) % 1000) / 1000 > 0.25 + 0.75 * b.p.dodge) continue;
    const rvx = hz.vx - ship.vel.x, rvy = hz.vy - ship.vel.y, rv2 = rvx * rvx + rvy * rvy || 1;
    const look = 3.5, tc = Math.max(0, Math.min(look, -(rx * rvx + ry * rvy) / rv2));
    const px = rx + rvx * tc, py = ry + rvy * tc;
    const gap = hullGap(SHIP_CENTER.x + px, SHIP_CENTER.y + py).d - hz.r;
    const margin = 90;
    if (gap > margin) continue;
    // Away from the pass point, across the line it comes in on.
    const rl = Math.sqrt(rv2), ux = rvx / rl, uy = rvy / rl;
    let sx = -(px - ux * (px * ux + py * uy)), sy = -(py - uy * (px * ux + py * uy));
    let sl = Math.hypot(sx, sy);
    if (sl < 1) { sx = -uy; sy = ux; sl = 1; if ((sx * dx + sy * dy) < 0) { sx = -sx; sy = -sy; } }
    const k = Math.min(1.6, (margin - gap) / (margin + hz.r)) * (0.5 + 0.5 * (1 - tc / look));
    ax += (sx / sl) * k * 420; ay += (sy / sl) * k * 420;
  }
  const top = T.shipSpeed * (burn ? T.burnMult : 1) * slow;
  const brake = Math.sqrt(2 * T.shipAccel * Math.max(0, d - 10)) * 0.75;
  // Keeping pace with something moving: ease in (no overshooting back and forth).
  const sp = Math.min(top, brake, match.x || match.y ? d * 1.1 : Infinity);
  dx = d > 1 ? (dx / d) * sp : 0; dy = d > 1 ? (dy / d) * sp : 0;
  let vx = match.x + dx + ax, vy = match.y + dy + ay;
  const full = T.shipSpeed * (burn ? T.burnMult : 1);
  const vm = Math.hypot(vx, vy);
  if (vm > full) { vx *= full / vm; vy *= full / vm; }
  // The ship wants (its cruise along the route) + stick x top speed: ask for the difference.
  const c = cruiseVel(s);
  let sx = (vx - c.x) / full, sy = (vy - c.y) / full;
  const sm = Math.hypot(sx, sy);
  if (sm > 1) { sx /= sm; sy /= sm; }
  if (sm < 0.06) { sx = 0.06 * (sx / (sm || 1)); sy = 0.06 * (sy / (sm || 1)); } // keep a hand on the stick
  return { sx, sy, btn: burn && Math.hypot(sx, sy) > 0.8, shout: false };
}

// ------------------------------------------------------------------ the gun

function gunInput(s: GameState, b: Brain, g: Thing, dt: number): Input {
  const gun = g.gun!;
  const from = gunMuzzle(s, g);
  let best: { x: number; y: number; vx: number; vy: number } | null = null, bv = -Infinity;
  const m = s.moth;
  for (const t of gunTargets(s)) {
    const range = Math.hypot(t.x - from.x, t.y - from.y);
    if (range > T.shotSpeed * T.shotLife * 0.95 + t.r) continue;
    const a = leadAngle(s, from, t);
    if (!gunCanAim(g, a)) continue;
    let v = 10 - range / 150;
    if (t.kind === "larva") v += 40;
    if (t.kind === "raider") v += s.enemies.find((e) => e.id === t.id)?.aiming ? 25 : 18;
    if (t.kind === "moth") v += m && m.eyesOpen > 0 ? 30 : 8;
    if (t.kind === "rock") v += 4;
    if (t.kind === "hazard") {
      // Mines that woke up first, then whatever's in the way ahead.
      const hz = s.system?.hazards.find((x) => x.id === t.id);
      const ahead = s.system ? (t.x - s.ship.pos.x) * s.system.ahead.x + (t.y - s.ship.pos.y) * s.system.ahead.y : 0;
      v += hz?.armed ? 22 : hz?.kind === "meteor" ? 14 : ahead > 0 ? 6 : -4;
    }
    if (v > bv) { bv = v; best = t; }
  }
  if (!best) return { sx: Math.cos(g.facing), sy: Math.sin(g.facing), btn: false, shout: false };
  b.aimNoise += (gauss(b) * b.p.aimErr - b.aimNoise) * Math.min(1, dt * 2);
  const a = leadAngle(s, from, best) + b.aimNoise;
  const onTarget = Math.abs(angDiff(gun.yaw, a)) < 0.22;
  return { sx: Math.cos(a), sy: Math.sin(a), btn: onTarget && gun.ammo > 0, shout: false };
}

// ------------------------------------------------------------------ fork

function forkInput(s: GameState, b: Brain): Input {
  const f = s.fork!;
  if (b.lane < 0 || b.lane >= f.lanes.length) {
    // The lane whose job and reward suit the ship best, more or less (the toddler just picks one).
    let bv = -Infinity;
    f.lanes.forEach((l, i) => {
      const v = (b.p.random > 0.2 ? 0 : laneValue(s, s.map.nodes[l.node])) + rand(b) * 4;
      if (v > bv) { bv = v; b.lane = i; }
    });
  }
  const want = f.lanes[b.lane].angle;
  const sx = Math.max(-1, Math.min(1, (want - f.nose) * 4));
  return { sx, sy: 0, btn: false, shout: false };
}

/** What a lane's mission reward is worth to this ship. */
function laneValue(s: GameState, n: MapNode): number {
  const guns = s.things.filter((t) => t.kind === "gun").length, hatches = s.things.filter((t) => t.kind === "hatch").length;
  switch (n.mission?.reward) {
    case "room": return s.hull.attach.some((a) => a.ok) ? 3 : 0.5;
    case "gun": return guns < Math.ceil(s.crew.length / 2) ? 2.5 : 0.5;
    case "hatch": return hatches < Math.ceil(s.crew.length / 2) ? 2.5 : 0.5;
    case "part": return s.parts.includes(null) ? 2.5 : 0;
    case "repair": return s.ship.hull < s.ship.maxHull * 0.6 ? 4 : s.ship.hull < s.ship.maxHull * 0.85 ? 2 : 0.5;
    case "scrap": return 1.5;
    default: return 0;
  }
}

/** A part's display name (for reports). */
export const partName = (p: PartId) => PARTS[p].name;

// ------------------------------------------------------------------ review: skip ahead

export type SkipTarget = "build" | "system1" | "break" | "system2" | "port" | "boss" | "moth";

/**
 * Fast-forward a game to a point in the run with bots playing every seat (people's seats too),
 * for reviewing the TV. Hard bots fly it, and the hull never drops below 40% on the way (it's a
 * review tool: a skip never loses, whatever the crew size or ?level). Returns false if the run
 * ended first anyway. Deterministic for a given seed.
 *   build   the starter-kit build break         system1  just arrived in system 1
 *   break   the build break after system 1      system2  just arrived in system 2
 *   port    the first port (a build break)      boss     just arrived in the Moth's system
 *   moth    the Moth has just arrived
 */
export function skipTo(s: GameState, where: SkipTarget, seed = 1, maxSeconds = 2400): boolean {
  const team = makeTeam(s, seed, s.crew.map((c) => c.id), "hard");
  if (s.phase === "lobby") {
    // (Avoid importing flow.ts here: hold the button for the lobby's start instead.)
    for (let i = 0; i < 100 && s.phase === "lobby"; i++) step(s, s.crew.map(() => press));
  }
  const done = (): boolean => {
    const ph: Phase = s.phase;
    const kind = s.build?.kind;
    switch (where) {
      case "build": return ph === "build" && kind === "kit";
      case "system1": return ph === "system" && s.stop?.index === 1;
      case "break": return ph === "build" && kind === "break";
      case "system2": return ph === "system" && s.stop?.index === 2;
      case "port": return ph === "build" && kind === "port";
      case "boss": return ph === "system" && s.stop?.system === "boss";
      case "moth": return ph === "system" && !!s.moth?.here;
    }
  };
  let bestD = -Infinity, stuckFor = 0, sysNode = -1, hopped = false;
  for (let i = 0; i < maxSeconds * 60; i++) {
    if (done()) return true;
    if (s.phase === "won" || s.phase === "lost") return false;
    step(s, teamInputs(s, team));
    // (Wedged somewhere for 20 s, say between two giant rocks: hop ahead down the lane.)
    if (s.phase === "system" && s.system && s.stop) {
      if (s.stop.node !== sysNode) { sysNode = s.stop.node; bestD = -Infinity; stuckFor = 0; hopped = false; }
      // (The way to the second port, the Moth's system or her arrival is long: in each stretch
      // after the second, after a few seconds, straight on to the beacon with the gauge full and
      // about the scrap a stretch earns.)
      // (And a lone bot, who can't fly and fill the gauge at once, is helped along the same way.)
      if (!hopped && s.stop.system !== "boss" && ((s.stop.index > 2 && s.stop.t > 8) || s.stop.t > 200)) {
        hopped = true;
        s.jump.gauge = Math.max(s.jump.gauge, s.jump.target); s.jump.full = true;
        s.ship.pos = { x: s.system.beacon.x, y: s.system.beacon.y }; s.ship.vel = { x: 0, y: 0 };
        s.ship.scrap += 4;
      }
      const d = onRoute(s.system, s.ship.pos.x, s.ship.pos.y).d;
      if (d > bestD + 40) { bestD = d; stuckFor = 0; } else stuckFor += 1 / 60;
      if (stuckFor > 20) {
        const at = besideRoute(s.system, Math.min(s.system.route.length - 300, bestD + 700), 0);
        s.ship.pos = { x: at.x, y: at.y };
        s.ship.vel = { x: 0, y: 0 };
        bestD += 700; stuckFor = 0;
      }
    }
    if (s.ship.hull > 0 && s.ship.hull < s.ship.maxHull * 0.4) s.ship.hull = Math.ceil(s.ship.maxHull * 0.4);
    // (...and the Devourer never quite catches a skip.)
    const sys = s.system;
    if (sys && s.phase === "system") {
      const ahead = s.ship.pos.x * sys.front.nx + s.ship.pos.y * sys.front.ny - sys.front.edge;
      if (ahead < 4 * sys.front.speed) sys.front.edge -= 4 * sys.front.speed - ahead;
    }
  }
  return done();
}
