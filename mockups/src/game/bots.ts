// Bots: crew robots that play through exactly the input a phone sends ({ sx, sy, btn, shout }).
// They read the game state the way a player reads the TV, pick a job with a small utility score
// (what's hot, how far, who's already on it), walk there and hold the button. Skill changes how
// often they think again (reaction), how well they aim and dodge, and how well they choose.
//
//   const team = makeTeam(state, seed);        // one brain per crew member it should drive
//   const inputs = teamInputs(state, team);     // each tick, before step()
//
// Bots coordinate through `team.claims`, standing in for players calling out "I've got the fire".

import { PARTS } from "./sim/parts.ts";
import type { PartId } from "./sim/parts.ts";
import { USE, SOCKETS, SHIP_CENTER, GUN, HATCH, nearArea, distToRect, hullDistance, nearestWalkable, walkable } from "./sim/layout.ts";
import type { UseId } from "./sim/layout.ts";
import { navStep, pathLength } from "./sim/nav.ts";
import { gauss, rand, seedRng } from "./sim/rng.ts";
import { canBuy } from "./sim/shop.ts";
import { contextOf } from "./sim/crew.ts";
import { T } from "./sim/tuning.ts";
import { gunCanAim, gunTargets, leadAngle } from "./sim/threats.ts";
import { WAIT_SPOTS, hatchHasWork } from "./sim/ferry.ts";
import { SOCKET_IDS } from "./sim/types.ts";
import type { BotLevel, Crew, GameState, Input, SocketId, ShopItem } from "./sim/types.ts";

// ------------------------------------------------------------------ skill profiles

export interface BotProfile {
  /** Seconds between fresh looks at the situation (design §16: 1.5 / 0.8 / 0.45 / 0.3). */
  reaction: number;
  /** Aim error, radians (standard deviation). */
  aimErr: number;
  /** Chance a helm decision picks the right way to dodge. */
  dodge: number;
  /** Noise added to task scores (bigger = worse choices). */
  noise: number;
  /** Chance of ignoring scores and picking any job (Toddler). */
  random: number;
  /** Times surges into the boss's eye windows and to top off the gauge. */
  timesSurges: number;
  /** Moves power cells to suit the stop. */
  movesCells: boolean;
  /** Shopping: "random" buys anything affordable; "value" uses a value table; "synergy" also reads the build. */
  shop: "random" | "value" | "synergy";
}

export const PROFILES: Record<BotLevel, BotProfile> = {
  toddler: { reaction: 1.5, aimErr: 0.4, dodge: 0.3, noise: 30, random: 0.5, timesSurges: 0, movesCells: false, shop: "random" },
  easy: { reaction: 0.8, aimErr: 0.2, dodge: 0.55, noise: 14, random: 0.05, timesSurges: 0.2, movesCells: false, shop: "random" },
  normal: { reaction: 0.45, aimErr: 0.1, dodge: 0.78, noise: 6, random: 0, timesSurges: 0.6, movesCells: true, shop: "value" },
  // (Hard keeps some noise in its choices: with almost none, two Hard bots make the same call
  // every time and starve the same jobs, and lost more boss fights than Normal.)
  hard: { reaction: 0.3, aimErr: 0.05, dodge: 0.93, noise: 8, random: 0, timesSurges: 0.95, movesCells: true, shop: "synergy" },
};

// ------------------------------------------------------------------ brains

type Task =
  | { k: "helm" } | { k: "gun" } | { k: "crank" } | { k: "core" } | { k: "lever" } | { k: "hatch" } | { k: "cutter"; slot: number }
  | { k: "crack" } | { k: "reload" } | { k: "idle" } | { k: "catch" }
  /** Two-person jobs: one task per pair of hands (slot 0 and 1), so two bots claim one each. */
  | { k: "heavy"; slot: number }
  | { k: "repair"; id: number; slot?: number } | { k: "patch"; id: number } | { k: "snack"; id: number } | { k: "prise"; id: number }
  | { k: "cell"; cell: number; to: SocketId };

const keyOf = (t: Task) => ("id" in t ? `${t.k}:${t.id}${"slot" in t && t.slot ? `:${t.slot}` : ""}`
  : t.k === "heavy" || t.k === "cutter" ? `${t.k}:${t.slot}` : t.k === "cell" ? "cell" : t.k);

export interface Brain {
  crew: number;
  level: BotLevel;
  p: BotProfile;
  /** Own generator, so bots never disturb the game's randomness. */
  rng: number;
  task: Task;
  think: number;
  /** Button bookkeeping: hold the trigger at least this much longer; a tap in progress. */
  holdFor: number;
  tap: number;
  /** Slowly wandering aim error and the current gun target. */
  aimNoise: number;
  /** Helm: this attack's read (0 none yet, 1 right, 2 fumbled), the chosen stick and when to re-decide. */
  helmPlan: number;
  helmStick: number;
  helmT: number;
  /** Unsticking: where we were a moment ago. */
  lastX: number; lastY: number; stuckT: number; jiggle: number; jx: number; jy: number;
  /** Shopping: chosen item and how long since the shop opened. */
  shopGoal: number;
  /** Preferred fork lane. */
  lane: number;
  t: number;
}

export interface Team { brains: Brain[]; claims: Map<string, number> }

/** Make brains for the given crew (default: every crew member with control "bot", plus any listed). */
export function makeTeam(s: GameState, seed: number, crewIds?: number[], level?: BotLevel): Team {
  const ids = crewIds ?? s.crew.filter((c) => c.control === "bot").map((c) => c.id);
  return { brains: ids.map((id) => makeBrain(s.crew[id], seed, level ?? s.crew[id].botLevel ?? "normal")), claims: new Map() };
}

export function makeBrain(c: Crew, seed: number, level: BotLevel): Brain {
  const rng = seedRng(seed * 977 + c.id * 131 + 7);
  const b: Brain = {
    crew: c.id, level, p: PROFILES[level], rng, task: { k: "idle" }, think: 0, holdFor: 0, tap: 0, aimNoise: 0,
    helmPlan: 0, helmStick: 0, helmT: 0, lastX: c.x, lastY: c.y, stuckT: 0, jiggle: 0, jx: 0, jy: 0, shopGoal: -1, lane: -1, t: 0,
  };
  b.think = rand(b) * b.p.reaction;
  return b;
}

/** All bot inputs for this tick, as an array indexed by crew id (non-bot entries are undefined). */
export function teamInputs(s: GameState, team: Team, dt = T.dt): Input[] {
  const out: Input[] = [];
  team.claims.clear();
  for (const b of team.brains) team.claims.set(keyOf(b.task), b.crew);
  for (const b of team.brains) out[b.crew] = botInput(s, b, team, dt);
  return out;
}

// ------------------------------------------------------------------ one bot, one tick

const IDLE: Input = { sx: 0, sy: 0, btn: false, shout: false };

export function botInput(s: GameState, b: Brain, team: Team, dt: number): Input {
  const c = s.crew[b.crew];
  if (!c) return IDLE;
  b.t += dt;
  switch (s.phase) {
    case "stop": return shipInput(s, b, team, c, dt);
    case "shop": case "port": return shopInput(s, b, c);
    case "fork": return forkInput(s, b);
    case "jump": case "launch": b.task = { k: "idle" }; return c.station ? tapOut(b) : IDLE;
    default: return IDLE;
  }
}

function tapOut(b: Brain): Input {
  // A one-tick press lets go of a stick station.
  if (b.tap === 0) { b.tap = 2; return { ...IDLE, btn: true }; }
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
  // Wrong stick station for the job: let go first.
  const wantStation = b.task.k === "helm" || b.task.k === "gun" ? b.task.k : null;
  if (c.station && c.station !== wantStation) return tapOut(b);
  b.tap = 0;
  const inp = act(s, b, c, dt);
  // On a stick station a quick tap lets go, so once the button goes down keep it down a while.
  if (c.station) {
    b.holdFor = Math.max(0, b.holdFor - dt);
    if (inp.btn && !c.btnPrev) b.holdFor = 0.35;
    if (b.holdFor > 0) return { ...inp, btn: true };
  }
  return inp;
}

// ------------------------------------------------------------------ choosing a job

function valid(s: GameState, t: Task, c: Crew): boolean {
  switch (t.k) {
    case "repair": case "patch": return s.damage.some((d) => d.id === t.id);
    case "snack": return s.passengers.some((p) => p.id === t.id && p.want === "snack");
    case "prise": return s.enemies.some((e) => e.id === t.id && e.mode === "latched" && e.hp > 0);
    case "lever": return s.jump.full;
    case "hatch": return s.dock !== null || s.passengers.some((p) => p.mode === "leaving");
    case "cutter": return !!s.moth?.grab;
    case "reload": return s.ship.gun.ammo < s.ship.gun.maxAmmo;
    case "crank": return s.ship.needle > 0.03 && !s.stations.crank.shorted;
    case "crack": return s.ship.crates > 0;
    case "heavy": return s.ship.heavyCrates > 0;
    case "catch": return catchable(s) !== null;
    case "cell": return s.cells[t.cell] !== undefined && s.cells[t.cell].socket !== t.to; // done once it's in
    // A shorted station does nothing: fix it first.
    case "helm": return !s.stations.helm.shorted && (s.stations.helm.user === null || s.stations.helm.user === c.id);
    case "gun": return !s.stations.gun.shorted && (s.stations.gun.user === null || s.stations.gun.user === c.id);
    default: return true;
  }
}

/** Every job worth doing now, with a base score (before distance and noise). */
function candidates(s: GameState, c: Crew, b: Brain): [Task, number][] {
  const out: [Task, number][] = [];
  const m = s.moth, ship = s.ship, stop = s.stop!;
  const enemies = s.enemies.filter((e) => e.seen);
  const rocks = s.rocks.filter((r) => r.seen);
  const incoming = s.shots.some((x) => x.from === "enemy") || rocks.length > 0;

  // Leaving: the lever.
  if (s.jump.full && stop.kind !== "boss" && wantsToLeave(s, b)) out.push([{ k: "lever" }, 100]);

  // The helm.
  let helm = 0;
  if (stop.kind === "hazard") helm = 72;
  else if (stop.kind === "boss") helm = m && (m.attack || m.grab) ? 85 : 45;
  else if (incoming) helm = 38;
  if (helm) out.push([{ k: "helm" }, helm]);
  if (m?.grab) for (let slot = 0; slot < T.grabCutters(s.crew.length); slot++) out.push([{ k: "cutter", slot }, 92]);

  // The gun (only for what's in its forward arc).
  const shootable = enemies.filter((e) => gunCanAim(leadAngle(e.x, e.y, e.vx, e.vy)));
  const latched = shootable.filter((e) => e.mode === "latched").length;
  let gun = shootable.length ? 62 + 4 * shootable.length + 6 * latched : 0;
  if (stop.kind === "boss") gun = Math.max(gun, m && m.eyesOpen > 0 ? 60 : 40);
  if (!gun && rocks.length) gun = 25;
  if (gun && ship.gun.ammo > 0) out.push([{ k: "gun" }, gun]);
  // Ammo.
  const shellsCarried = s.crew.some((x) => x.carrying === "shells" && x.id !== c.id);
  if (!shellsCarried && ship.gun.ammo < ship.gun.maxAmmo * 0.35) {
    out.push([{ k: "reload" }, ship.gun.ammo === 0 ? (gun ? 74 : 30) : gun ? 58 : 20]);
  }

  // Leeches and larvae gnawing where the gun can't reach: prise them off from inside.
  for (const e of s.enemies) {
    if (e.mode !== "latched" || e.hp <= 0) continue;
    if (gun && gunCanAim(leadAngle(e.x, e.y, 0, 0))) continue;
    out.push([{ k: "prise", id: e.id }, 64]);
  }

  // Damage.
  for (const d of s.damage) {
    if (d.kind === "breach" && !d.plated) out.push([{ k: "patch", id: d.id }, 60 + Math.min(15, d.age * 1.5)]);
    else {
      let v = d.kind === "breach" ? 62 : d.kind === "fire" ? 52 + 3 * s.damage.length : 50;
      if (d.station === "helm" || d.station === "gun") v += 12;
      if (d.station === "crank" && ship.needle > T.needleGreen) v += 8;
      v += Math.min(15, d.age * 1.5); // the longer it's left, the worse it gets (fires spread, breaches leak)
      if (d.hands === 2) for (const slot of [0, 1]) out.push([{ k: "repair", id: d.id, slot }, v + 4]);
      else out.push([{ k: "repair", id: d.id }, v]);
    }
  }

  // Passengers and the hatch.
  for (const p of s.passengers) if (p.want === "snack" && p.mode === "seated") out.push([{ k: "snack", id: p.id }, 48 + (1 - p.patience) * 20]);
  const waiting = s.passengers.some((p) => p.mode === "leaving" && Math.hypot(p.x - WAIT_SPOTS[p.seat].x, p.y - WAIT_SPOTS[p.seat].y) < 30);
  if ((s.dock && s.dock.arrive > 0.8) || waiting) out.push([{ k: "hatch" }, s.dock?.kind === "shuttle" || waiting ? 58 : 42]);

  // Floating scrap coming past the hatch: worth catching if we can get there in time.
  const fl = catchable(s);
  if (fl) {
    // Go when it'll be there about when we are (standing at the hatch for ages isn't a job).
    const walk = pathLength(c.x, c.y, USE.hatch.spot.x, USE.hatch.spot.y) / T.walkSpeed;
    if (walk < fl.leaveIn && fl.arriveIn < walk + 1.5) out.push([{ k: "catch" }, fl.kind === "salvage" ? 46 : 40]);
  }

  // Heavy crates: two hands at once, once the ordinary ones are cracked.
  if (ship.heavyCrates > 0 && ship.crates === 0) for (const slot of [0, 1]) out.push([{ k: "heavy", slot }, 44]);

  // The reactor.
  if (ship.needle >= T.needleGreen) out.push([{ k: "crank" }, 42 + ship.needle * 30]);
  else if (ship.needle > 0.15) out.push([{ k: "crank" }, 18]);

  // The Core: top off the gauge, or hit her open eyes.
  if (s.core.bank.length && !s.surge && rand(b) < b.p.timesSurges + 0.05) {
    if (m) {
      if (m.eyesOpen > 1.2) out.push([{ k: "core" }, 80]);
    } else {
      const est = bankEstimate(s);
      if (!s.jump.full && s.jump.gauge + est >= s.jump.target) out.push([{ k: "core" }, 70]);
      else if (s.jump.full && b.level === "hard" && !wantsToLeave(s, b)) out.push([{ k: "core" }, 72]); // the next overcharge step is in the bank
      else if (s.devourer.timeLeft < 5) out.push([{ k: "core" }, 75]);
    }
  }

  // Cells.
  if (b.p.movesCells) {
    // Carrying a cell to its socket: keep at it. (cellPlan only sees cells lying about, so without
    // this the bot forgot the cell in its hands, plugged it back where it came from, and picked it
    // up again: hundreds of moves a run.)
    const t = b.task;
    if (t.k === "cell" && c.carrying === "cell" && c.carryCell === t.cell && s.sockets[t.to].cell === null) out.push([t, 60]);
    else { const plan = cellPlan(s); if (plan) out.push([plan, 34]); }
  }

  // Filler.
  if (s.ship.crates > 0) out.push([{ k: "crack" }, 16]);
  out.push([{ k: "idle" }, 0]);
  return out;
}

function choose(s: GameState, b: Brain, team: Team, c: Crew): Task {
  const cands = candidates(s, c, b).filter(([t]) => valid(s, t, c));
  // Taken by someone else (a bot's claim, or a person already at it)?
  const taken = (t: Task) => {
    const who = team.claims.get(keyOf(t));
    if (who !== undefined && who !== b.crew && t.k !== "idle" && t.k !== "crack") return true;
    if (t.k === "helm" && s.stations.helm.user !== null && s.stations.helm.user !== c.id) return true;
    if (t.k === "gun" && s.stations.gun.user !== null && s.stations.gun.user !== c.id) return true;
    // A person (not one of this team's bots) already working that damage / job: a two-hand job
    // still wants a second pair.
    if ("id" in t) {
      const people = s.crew.filter((o) => o.id !== c.id && !team.brains.some((x) => x.crew === o.id) && o.job?.id === t.id && o.working).length;
      return people >= ("slot" in t && t.slot !== undefined ? 2 : 1);
    }
    return false;
  };
  const free = cands.filter(([t]) => !taken(t));
  if (rand(b) < b.p.random) return free[Math.floor(rand(b) * free.length)][0];
  let best: Task = { k: "idle" }, bestV = -Infinity;
  for (const [t, base] of free) {
    const g = goalOf(s, t, c);
    const dist = g ? pathLength(c.x, c.y, g.x, g.y) : 0;
    let v = base - (Number.isFinite(dist) ? dist : 999) / T.walkSpeed * 6 + gauss(b) * b.p.noise;
    if (keyOf(t) === keyOf(b.task)) v += 25; // finish what you started
    if (v > bestV) { bestV = v; best = t; }
  }
  return best;
}

/** When to pull the lever once the gauge is full. */
function wantsToLeave(s: GameState, b: Brain) {
  const over = s.jump.gauge / s.jump.target - 1, t = s.devourer.timeLeft;
  const hurt = s.ship.hull < s.ship.maxHull * 0.4 || s.damage.length >= 3;
  if (b.level === "toddler" || b.level === "easy") return true;
  // Overcharge pays 1 scrap per 25% and waiting costs 1 per 10 s (and hull), so pull promptly;
  // wait only on a healthy, quiet ship for power that's already coming and crosses the next
  // 25% step: a surge on the line (Normal), or what's in the Core too (Hard, who surges it now).
  const threats = s.enemies.some((e) => e.seen) || s.rocks.some((r) => r.seen && r.vy > 0) || s.shots.some((x) => x.from === "enemy");
  if (hurt || threats || t < 20 || s.ship.hull < s.ship.maxHull * 0.7 || s.damage.length >= 1 || over >= 0.75) return true;
  const coming = (s.surge ? s.surge.total : 0) + (b.level === "hard" && s.core.bank.length ? bankEstimate(s) : 0);
  return Math.floor((s.jump.gauge + coming) / s.jump.target / 0.25) <= Math.floor(s.jump.gauge / s.jump.target / 0.25);
}

/** The next piece of floating scrap that can still be caught, and seconds until it's past. */
function catchable(s: GameState): { kind: "scrap" | "salvage"; leaveIn: number; arriveIn: number } | null {
  let best: { kind: "scrap" | "salvage"; leaveIn: number; arriveIn: number } | null = null;
  for (const f of s.flotsam) {
    if (!f.seen || Math.abs(f.x - HATCH.outside.x) > T.catchReach * 0.8) continue;
    const vy = Math.max(1, f.vy);
    const leaveIn = (HATCH.outside.y + T.catchReach * 0.7 - f.y) / vy;
    if (leaveIn <= 0.3) continue;
    const arriveIn = Math.max(0, (HATCH.outside.y - T.catchReach * 0.7 - f.y) / vy);
    if (!best || leaveIn < best.leaveIn) best = { kind: f.kind, leaveIn, arriveIn };
  }
  return best;
}

/** Roughly what the Core's bank would add as a surge right now. */
function bankEstimate(s: GameState) {
  const kinds = new Set(s.core.bank.map((x) => x.kind)).size;
  const power = s.core.bank.reduce((a, x) => a + x.value, 0) + s.beads.reduce((a, x) => a + x.value, 0);
  return power * T.kindBoost[kinds] * (s.parts.some((p) => p) ? 1.3 : 1);
}

/** Where each socket's cell should be for this stop; returns a move to make, or null. */
function cellPlan(s: GameState): Task | null {
  const stop = s.stop!, m = s.moth;
  let want: SocketId[];
  if (m) want = (m.dark.cockpit > 0 || m.dark.hold > 0) ? ["lamps", "guns"] : m.phase === 3 ? ["engines", "guns"] : ["guns", "shields"];
  else if (stop.kind === "hazard") want = ["lamps", "engines"];
  else if (stop.kind === "combat") want = ["guns", "shields"];
  else want = ["guns", "lamps"];
  const n = s.cells.length;
  want = want.slice(0, n);
  const free = s.cells.find((cl) => cl.carriedBy === null && cl.socket === null);
  const misplaced = s.cells.find((cl) => cl.carriedBy === null && cl.socket !== null && !want.includes(cl.socket));
  const empty = want.find((w) => s.sockets[w].cell === null);
  const cell = free ?? misplaced;
  if (!cell || !empty) return null;
  return { k: "cell", cell: cell.id, to: empty };
}

// ------------------------------------------------------------------ doing the job

/** Where to walk for a task. */
function goalOf(s: GameState, t: Task, c: Crew): { x: number; y: number } | null {
  switch (t.k) {
    case "helm": case "gun": case "crank": case "core": case "lever": case "hatch":
      return USE[t.k].spot;
    case "crack": return USE.crates.spot;
    case "heavy": return t.slot ? SECOND_SPOT.crates : USE.crates.spot;
    case "catch": return USE.hatch.spot;
    case "cutter": return t.slot ? SECOND_SPOT.hatch : USE.hatch.spot;
    case "reload": return c.carrying === "shells" ? USE.gun.spot : USE.ammo.spot;
    case "repair": { const d = s.damage.find((x) => x.id === t.id); return d ? besideDamage(d, c) : null; }
    case "prise": { const e = s.enemies.find((x) => x.id === t.id); return e ? { x: e.insideX, y: e.insideY } : null; }
    case "patch": {
      if (c.carrying !== "patch") return USE.patches.spot;
      const d = s.damage.find((x) => x.id === t.id);
      return d ? standNear(d.x, d.y, c) : null;
    }
    case "snack": {
      if (c.carrying !== "snack") return USE.snacks.spot;
      const p = s.passengers.find((x) => x.id === t.id);
      return p ? standNear(p.x, p.y, c) : null;
    }
    case "cell": {
      const cell = s.cells[t.cell];
      if (c.carrying === "cell" && c.carryCell === t.cell) return SOCKETS[t.to].spot;
      if (cell.socket) return SOCKETS[cell.socket].spot;
      return { x: cell.x, y: cell.y };
    }
    case "idle": return null;
  }
}

/** A walkable point near (x, y) on our side (damage sits on the floor; we stand beside it). */
function standNear(x: number, y: number, c: Crew) {
  const d = Math.hypot(c.x - x, c.y - y);
  if (d < 30) return { x: c.x, y: c.y };
  return { x, y };
}

function walkTo(b: Brain, c: Crew, g: { x: number; y: number }, dt: number, slow = 1): Input {
  // Unstick: if we haven't moved for a while, wiggle sideways briefly.
  const moved = Math.hypot(c.x - b.lastX, c.y - b.lastY);
  b.lastX = c.x; b.lastY = c.y;
  b.stuckT = moved < 0.5 ? b.stuckT + dt : 0;
  if (b.stuckT > 0.6 && b.jiggle <= 0) { b.jiggle = 0.4; const a = rand(b) * Math.PI * 2; b.jx = Math.cos(a); b.jy = Math.sin(a); b.stuckT = 0; }
  if (b.jiggle > 0) { b.jiggle -= dt; return { sx: b.jx, sy: b.jy, btn: false, shout: false }; }
  const st = navStep(c.x, c.y, g.x, g.y);
  const k = Math.min(1, Math.max(0.35, st.dist / 24)) * slow;
  return { sx: st.dx * k, sy: st.dy * k, btn: false, shout: false };
}

/** Standing on a station's spot (or in reach of it and blocked from getting closer). */
const at = (c: Crew, id: UseId, b?: Brain, spot = USE[id].spot) =>
  nearArea(c.x, c.y, USE[id]) && (Math.hypot(c.x - spot.x, c.y - spot.y) < 8 || (b?.stuckT ?? 1) > 0.25);

/** Where the second pair of hands stands for a two-person job at a station (crew can't share a spot). */
const SECOND_SPOT = { crates: { x: 956, y: 700 }, hatch: { x: 730, y: 704 } };

/** Where to stand to work a damage: beside it on our side (a partner stands on the other side). */
function besideDamage(d: { x: number; y: number }, c: Crew) {
  const dx = c.x - d.x, dy = c.y - d.y, l = Math.hypot(dx, dy);
  if (l < 1) return { x: d.x, y: d.y };
  const k = Math.min(l, 20) / l, g = { x: d.x + dx * k, y: d.y + dy * k };
  return walkable(g.x, g.y) ? g : { x: d.x, y: d.y };
}
/** Close enough to work a damage (the sim allows 50 px; others standing there can keep us a bit off). */
const nearDamage = (d: { x: number; y: number }, c: Crew, b: Brain) => {
  const l = Math.hypot(d.x - c.x, d.y - c.y);
  return l <= 26 || (l <= 46 && b.stuckT > 0.2);
};

/** Out-of-the-way places to wait when there's nothing to do, one per crew member (so idle crew
 *  don't pile up in the aisles or round the Core), each near something that may need doing. */
const WAIT_AT = [
  { x: 768, y: 612 }, { x: 930, y: 452 }, { x: 760, y: 744 }, { x: 1020, y: 712 },
  { x: 846, y: 300 }, { x: 880, y: 700 }, { x: 770, y: 540 }, { x: 960, y: 540 },
].map((p) => nearestWalkable(p.x, p.y));
const press: Input = { sx: 0, sy: 0, btn: true, shout: false };

/**
 * A clean tap: press for a tick, then release. If the phone's button says something else is in
 * the way here (a fire on the spot, say), deal with that first: hold and sweep.
 */
function tapIn(b: Brain, c: Crew, s?: GameState): Input {
  if (s) {
    const ctx = contextOf(s, c).act;
    if (ctx.k === "job" && (ctx.job.kind === "fire" || ctx.job.kind === "short" || ctx.job.kind === "breach")) return sweep(b);
  }
  if (c.btnPrev) return IDLE;
  return press;
}
/** Holding the button on a fire, breach or short. */
const onDamage = (c: Crew) => c.job !== null && (c.job.kind === "fire" || c.job.kind === "breach" || c.job.kind === "short");
/** Hold the button and sweep the stick in a circle (puts out fires; harmless for other holds). */
const sweep = (b: Brain): Input => ({ sx: Math.cos(b.t * 9) * 0.8, sy: Math.sin(b.t * 9) * 0.8, btn: true, shout: false });

function act(s: GameState, b: Brain, c: Crew, dt: number): Input {
  const t = b.task;
  switch (t.k) {
    case "idle": {
      if (c.carrying) return dropHere(s, b, c, dt);
      // Wait somewhere out of the way (each crew member has their own place).
      const home = WAIT_AT[c.id % WAIT_AT.length];
      return Math.hypot(c.x - home.x, c.y - home.y) > 12 ? walkTo(b, c, home, dt, 0.6) : IDLE;
    }
    case "helm": {
      if (c.station !== "helm") return at(c, "helm", b) ? tapIn(b, c, s) : walkTo(b, c, USE.helm.spot, dt);
      return helmInput(s, b);
    }
    case "gun": {
      if (c.station !== "gun") return at(c, "gun", b) ? tapIn(b, c, s) : walkTo(b, c, USE.gun.spot, dt);
      return gunInput(s, b, dt);
    }
    case "crank": case "core": case "lever": case "crack": case "heavy": case "hatch": case "cutter": case "catch": {
      const id: UseId = t.k === "cutter" || t.k === "catch" ? "hatch" : t.k === "crack" || t.k === "heavy" ? "crates" : t.k;
      if (c.carrying && t.k !== "cutter") return dropHere(s, b, c, dt);
      const spot = (t.k === "heavy" || t.k === "cutter") && t.slot ? SECOND_SPOT[t.k === "heavy" ? "crates" : "hatch"] : USE[id].spot;
      if (!at(c, id, b, spot)) return walkTo(b, c, spot, dt);
      // The hatch only takes a press once there's something there: wait with the button up.
      if (id === "hatch" && !hatchHasWork(s)) return IDLE;
      // Still holding from something else (cranking when a short hit the crank, say): let go and press again.
      const kind = id === "crates" ? "crack" : id;
      if (c.btnPrev && c.job?.kind !== kind && !onDamage(c)) return IDLE;
      return sweep(b); // a hold (the sweep also clears a fire that happens to be on the spot)
    }
    case "reload": {
      if (c.carrying === "shells") return at(c, "gun", b) ? tapIn(b, c) : walkTo(b, c, USE.gun.spot, dt);
      if (c.carrying) return dropHere(s, b, c, dt);
      return at(c, "ammo", b) ? tapIn(b, c, s) : walkTo(b, c, USE.ammo.spot, dt);
    }
    case "repair": {
      const d = s.damage.find((x) => x.id === t.id);
      if (!d) return IDLE;
      if (c.carrying) return dropHere(s, b, c, dt);
      if (!nearDamage(d, c, b)) return walkTo(b, c, besideDamage(d, c), dt);
      // Still holding from another job (the crank, say, when the short landed on it): let go first.
      if (c.btnPrev && !onDamage(c)) return IDLE;
      // Fires need the stick swept while holding.
      return sweep(b);
    }
    case "prise": {
      const e = s.enemies.find((x) => x.id === t.id);
      if (!e) return IDLE;
      if (c.carrying) return dropHere(s, b, c, dt);
      const g = { x: e.insideX, y: e.insideY }, l = Math.hypot(g.x - c.x, g.y - c.y);
      if (!(l <= 20 || (l <= T.priseReach - 4 && b.stuckT > 0.25))) return walkTo(b, c, g, dt);
      if (c.btnPrev && !(c.job?.prise && c.job.id === e.id)) return IDLE; // let go of whatever else first
      return sweep(b);
    }
    case "patch": {
      const d = s.damage.find((x) => x.id === t.id);
      if (!d) return IDLE;
      if (c.carrying !== "patch") {
        if (c.carrying) return dropHere(s, b, c, dt);
        return at(c, "patches", b) ? tapIn(b, c) : walkTo(b, c, USE.patches.spot, dt);
      }
      if (!nearDamage(d, c, b)) return walkTo(b, c, besideDamage(d, c), dt);
      if (!d.plated) return tapIn(b, c);
      return press;
    }
    case "snack": {
      const p = s.passengers.find((x) => x.id === t.id);
      if (!p) return IDLE;
      if (c.carrying !== "snack") {
        if (c.carrying) return dropHere(s, b, c, dt);
        return at(c, "snacks", b) ? tapIn(b, c) : walkTo(b, c, USE.snacks.spot, dt);
      }
      return Math.hypot(p.x - c.x, p.y - c.y) > 52 ? walkTo(b, c, { x: p.x, y: p.y }, dt) : tapIn(b, c);
    }
    case "cell": {
      const cell = s.cells[t.cell];
      if (c.carrying === "cell" && c.carryCell === t.cell) {
        // Tap only where the target is the nearest free socket: the button plugs the nearest one, and
        // the guns and engines sockets (and shields and lamps) are close enough to be confused.
        const d = distToRect(c.x, c.y, SOCKETS[t.to].rect);
        const nearer = SOCKET_IDS.some((id) => id !== t.to && s.sockets[id].cell === null && distToRect(c.x, c.y, SOCKETS[id].rect) <= d);
        return d <= 26 && !nearer ? tapIn(b, c) : walkTo(b, c, SOCKETS[t.to].spot, dt);
      }
      if (c.carrying) return dropHere(s, b, c, dt);
      if (cell.carriedBy !== null || cell.socket === t.to) return IDLE;
      const g = cell.socket ? SOCKETS[cell.socket].spot : { x: cell.x, y: cell.y };
      // (As when plugging in: tap only where this socket is the nearest one with a cell in it.)
      const from = cell.socket;
      const d = from ? distToRect(c.x, c.y, SOCKETS[from].rect) : 0;
      const near = from
        ? d <= 26 && !SOCKET_IDS.some((id) => id !== from && s.sockets[id].cell !== null && distToRect(c.x, c.y, SOCKETS[id].rect) <= d)
        : Math.hypot(cell.x - c.x, cell.y - c.y) < 28;
      return near ? tapIn(b, c) : walkTo(b, c, g, dt);
    }
  }
}

/** Put a carried thing back where it came from (or drop it here if it's a long way). */
function returnItem(s: GameState, b: Brain, c: Crew, dt: number): Input {
  const src: Record<string, UseId> = { shells: "ammo", patch: "patches", snack: "snacks" };
  const id = src[c.carrying!];
  if (at(c, id, b)) return tapIn(b, c);
  if (pathLength(c.x, c.y, USE[id].spot.x, USE[id].spot.y) > 160) return tapIn(b, c);
  void s;
  return walkTo(b, c, USE[id].spot, dt);
}

/** Get rid of what we carry before another job: put it back, or plug a cell into a free socket. */
function dropHere(s: GameState, b: Brain, c: Crew, dt: number): Input {
  if (c.carrying !== "cell") return returnItem(s, b, c, dt);
  const free = SOCKET_IDS.filter((id) => s.sockets[id].cell === null);
  if (!free.length) return tapIn(b, c);
  free.sort((p, q) => distToRect(c.x, c.y, SOCKETS[p].rect) - distToRect(c.x, c.y, SOCKETS[q].rect));
  const sock = free[0];
  return distToRect(c.x, c.y, SOCKETS[sock].rect) <= 26 ? tapIn(b, c) : walkTo(b, c, SOCKETS[sock].spot, dt);
}

// ------------------------------------------------------------------ helm and gun

const angDiff = (a: number, bb: number) => Math.atan2(Math.sin(a - bb), Math.cos(a - bb));

function helmInput(s: GameState, b: Brain): Input {
  const m = s.moth;
  // The boss: counter the gust, slip the lunge, burn during the grab.
  if (m?.grab) return { sx: 0, sy: 0, btn: true, shout: false };
  const a = m?.attack;
  if (a && (a.kind === "gust" || a.kind === "lunge")) {
    // One read of the tell per attack: right (1) or fumbled (2).
    if (b.helmPlan === 0) b.helmPlan = rand(b) < b.p.dodge ? 1 : 2;
    if (a.kind === "gust") {
      if (a.stage !== "active") return IDLE;
      return b.helmPlan === 1 ? { sx: -a.dir, sy: 0, btn: true, shout: false } : { sx: a.dir * 0.3, sy: 0, btn: false, shout: false };
    }
    const side = (a.dir > 0 ? 1 : -1);
    return b.helmPlan === 1 ? { sx: side, sy: 0, btn: true, shout: false } : IDLE;
  }
  b.helmPlan = 0;

  // Rocks and shots: pick the sideways stick whose predicted paths miss, re-deciding on reaction.
  b.helmT -= T.dt;
  if (b.helmT <= 0) {
    b.helmT = b.p.reaction * (0.5 + 0.4 * rand(b));
    const options = [-1, -0.5, 0, 0.5, 1];
    let best = 0, bestV = -Infinity;
    for (const o of options) {
      const v = scoreSteer(s, o) - Math.abs(o) * 0.2 + (o === b.helmStick ? 0.3 : 0);
      if (v > bestV) { bestV = v; best = o; }
    }
    if (rand(b) > b.p.dodge) best = options[Math.floor(rand(b) * options.length)];
    b.helmStick = best;
  }
  return { sx: b.helmStick, sy: 0, btn: Math.abs(b.helmStick) > 0.9, shout: false };
}

/** How good a sideways stick would be over the next 2.5 s: big penalty for hits, a bonus for near misses. */
function scoreSteer(s: GameState, stick: number) {
  const vx = stick * T.helmSpeed * (Math.abs(stick) > 0.9 ? T.burnMult : 1);
  let score = 0;
  const things: [number, number, number, number, number][] = [];
  for (const r of s.rocks) if (r.seen && r.y < 900) things.push([r.x, r.y, r.vx, r.vy, r.r]);
  for (const sh of s.shots) if (sh.from === "enemy") things.push([sh.x, sh.y, sh.vx, sh.vy, 3]);
  for (const [x0, y0, tvx, tvy, r] of things) {
    let closest = 999;
    for (let k = 1; k <= 25; k++) {
      const t = k * 0.1;
      // Ship slides by vx (ramping up), so the thing slides the other way relative to it.
      const slide = vx * Math.max(0, t - 0.15);
      const x = x0 + tvx * t - slide, y = y0 + tvy * t;
      if (y < 120 || y > 980) continue;
      closest = Math.min(closest, hullDistance(x, y) - r);
      if (closest <= 0) break;
    }
    if (closest <= 0) score -= 10;
    else if (closest <= T.nearMiss) score += 1;
  }
  return score;
}

function gunInput(s: GameState, b: Brain, dt: number): Input {
  const gun = s.ship.gun;
  // Pick a target: things on the hull first, then aiming raiders, then anything, then rocks.
  let best: [number, number, number, number, number] | null = null, bestV = -Infinity;
  const m = s.moth;
  for (const e of s.enemies) {
    if (!e.seen || !gunCanAim(leadAngle(e.x, e.y, e.vx, e.vy))) continue; // behind the gun's arc
    const v = (e.mode === "latched" ? 50 : 0) + (e.aiming ? 20 : 0) + (e.kind === "raider" ? 10 : 15) - Math.hypot(e.x - GUN.x, e.y - GUN.y) / 50;
    if (v > bestV) { bestV = v; best = [e.x, e.y, e.mode === "latched" ? 0 : e.vx, e.mode === "latched" ? 0 : e.vy, 20]; }
  }
  if (!best) for (const [x, y, vx, vy, r] of gunTargets(s)) {
    if (!gunCanAim(leadAngle(x, y, vx, vy))) continue;
    const isMoth = m && x === m.x && y === m.y;
    const v = isMoth ? (m.eyesOpen > 0 ? 30 : 5) : 10 - Math.hypot(x - SHIP_CENTER.x, y - SHIP_CENTER.y) / 100;
    if (v > bestV) { bestV = v; best = [x, y, vx, vy, r]; }
  }
  if (!best) return { sx: 0, sy: -1, btn: false, shout: false };
  b.aimNoise += (gauss(b) * b.p.aimErr - b.aimNoise) * Math.min(1, dt * 2);
  const a = leadAngle(best[0], best[1], best[2], best[3]) + b.aimNoise;
  const onTarget = Math.abs(angDiff(gun.yaw, a)) < 0.25;
  return { sx: Math.cos(a), sy: Math.sin(a), btn: onTarget && gun.ammo > 0, shout: false };
}

// ------------------------------------------------------------------ shop and fork

/** What a part is worth to this crew (Normal: a table; Hard: the table plus the build). */
function partValue(s: GameState, b: Brain, part: PartId): number {
  const n = s.crew.length;
  const base: Record<PartId, number> = {
    sparkPlug: 6, luckyRivet: 7, fireBucket: 4, gunOil: 6, cupholder: 5, swerveBell: 4, busyBee: n <= 4 ? 7 : 4, penPal: 2,
    scrapMagnet: 3, autopilot: n <= 2 ? 5 : 2, patchDrone: n <= 3 ? 6 : 3, echoChamber: 5, tuningFork: 5, hatTrick: 6,
    hotStreak: 4, hoarder: 4, fireDrill: 3, closeShave: 3, bigBattery: 9, mirrorLine: 6, fullHouse: 6, furnace: 4,
  };
  let v = base[part];
  if (b.p.shop === "synergy") {
    const pw = { hit: 0, dodge: 0, repair: 0, delivery: 0 };
    for (const c of s.crew) { pw.hit += c.stats.power.hit; pw.dodge += c.stats.power.dodge; pw.repair += c.stats.power.repair; pw.delivery += c.stats.power.delivery; }
    const total = pw.hit + pw.dodge + pw.repair + pw.delivery + 1;
    if (part === "gunOil") v += 6 * pw.hit / total;
    if (part === "fireBucket") v += 6 * pw.repair / total;
    if (part === "swerveBell") v += 6 * pw.dodge / total;
    if (part === "cupholder") v += 5 * pw.delivery / total;
    if (part === "echoChamber" && s.parts.some((p) => p && p !== "echoChamber")) v += 2;
    if (part === "hatTrick" && pw.repair > 0 && pw.delivery > 0) v += 2;
    if (s.parts.includes(part) && (part === "luckyRivet" || part === "sparkPlug")) v -= 1;
  }
  return v;
}

function shopInput(s: GameState, b: Brain, c: Crew): Input {
  const shop = s.shop!;
  // Choose a goal a moment after opening (only the first bot shops; the rest go ready).
  const shopper = b.crew === Math.min(...s.crew.filter((x) => x.control === "human").map((x) => x.id), b.crew);
  const readyIdx = shop.items.findIndex((x) => x.kind === "ready");
  if (shop.t < 1.5) { b.shopGoal = -1; b.think = 0; return IDLE; }
  // Decide what to buy now and then (a person doesn't change their mind every frame).
  if (shopper && shop.t > 2 && (b.think -= T.dt) <= 0) {
    b.think = 1.2 + rand(b);
    b.shopGoal = shopGoal(s, b);
  }
  if (b.shopGoal >= 0 && !canBuy(s, shop.items[b.shopGoal])) b.shopGoal = -1;
  const goal = shopper && b.shopGoal >= 0 ? b.shopGoal : readyIdx;
  if (goal === readyIdx && shop.ready[b.crew]) return IDLE;
  const it = shop.items[goal];
  const dx = it.x - c.pointer.x, dy = it.y - c.pointer.y, d = Math.hypot(dx, dy);
  if (d > 0.04 || shop.over[b.crew] !== goal) {
    const k = Math.min(1, d / 0.1);
    return { sx: (dx / (d || 1)) * k, sy: (dy / (d || 1)) * k, btn: false, shout: false };
  }
  // Holding: a buy, or Ready. Release after it lands (hold goes negative), then press again.
  return { sx: 0, sy: 0, btn: shop.hold[b.crew] >= 0, shout: false };
}

/** The item this bot wants to buy next, or -1. */
function shopGoal(s: GameState, b: Brain): number {
  const shop = s.shop!, ship = s.ship;
  const items = shop.items;
  const find = (k: ShopItem["kind"]) => items.findIndex((x) => x.kind === k && canBuy(s, x));
  if (shop.kind === "port") {
    const fuel = find("fuel");
    if (fuel >= 0 && ship.fuel < 2 && (b.level !== "easy" || rand(b) < 0.5)) return fuel;
    const rep = find("repair");
    if (rep >= 0 && ship.hull < ship.maxHull * (b.level === "toddler" ? 1 : 0.8)) return rep;
  }
  const affordable = items.map((x, i) => [x, i] as const).filter(([x]) => x.kind === "part" && canBuy(s, x));
  if (!affordable.length) return -1;
  if (b.p.shop === "random") {
    if (b.level === "easy" && rand(b) < 0.5 && s.parts.indexOf(null) < 0) return -1;
    return affordable[Math.floor(rand(b) * affordable.length)][1];
  }
  // Value shoppers: best value per the table; only replace a worse part when the line is full.
  let bi = -1, bv = 0;
  for (const [x, i] of affordable) {
    if (x.kind !== "part") continue;
    const v = partValue(s, b, x.part) - (shop.kind === "port" && ship.hull < ship.maxHull * 0.6 ? 2 : 0);
    if (v > bv) { bv = v; bi = i; }
  }
  if (bi < 0) return -1;
  if (s.parts.indexOf(null) < 0) {
    const worst = Math.min(...s.parts.map((p) => (p ? partValue(s, b, p) : 0)));
    if (bv < worst + 2) return -1;
  }
  // Keep a little scrap for interest and fuel (Hard thinks ahead).
  const it = items[bi];
  if (b.p.shop === "synergy" && s.ship.scrap - it.price < 2 && bv < 6) return -1;
  return bi;
}

function forkInput(s: GameState, b: Brain): Input {
  const f = s.fork!;
  if (b.lane < 0 || b.lane >= f.lanes.length) b.lane = Math.floor(rand(b) * f.lanes.length);
  const want = f.lanes[b.lane].angle;
  const sx = Math.max(-1, Math.min(1, (want - f.nose) * 4));
  return { sx, sy: 0, btn: false, shout: false };
}

/** A part's display name (for reports). */
export const partName = (p: PartId) => PARTS[p].name;
