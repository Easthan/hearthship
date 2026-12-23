// Power: beads fly to the Core, the Core banks them and sends surges up the power line, parts act
// on each surge in order, and the surge lands in the jump gauge (or, in the boss system once she's
// here, the Lance fires it into her). Design §6.1–6.3. All in the SHIP FRAME. Rules v2: the power
// line is the column of line tiles from the Core up to the helm; parts are placed on it.

import { CORE, JUMP_DRIVE, PART_SLOTS } from "./layout.ts";
import type { PartId } from "./parts.ts";
import { T, crewFactor } from "./tuning.ts";
import { POWER_KINDS } from "./types.ts";
import type { GameState, PowerKind, Surge, SurgeStep } from "./types.ts";

/** Make a bead of power at (x, y), credited to a crew member (-1: automation or the ship). */
/** Who made it, when it was a helper arm. (Their work is worth less than a person's.) */
export const ARM = -2;
export function addBead(s: GameState, kind: PowerKind, maker: number, x: number, y: number, value = T.value[kind]) {
  if (maker === ARM) value = Math.max(1, Math.round(value * T.armPower));
  // In a nebula power goes further.
  if (s.ship.inNebula) value = Math.round(value * T.nebulaPower);
  // ...and in an ion storm.
  if (s.ship.inStorm) value = Math.round(value * T.stormPower);
  s.beads.push({ id: s.nextId++, kind, value, maker, fromX: x, fromY: y, t: 0 });
  const c = s.crew[maker];
  if (c) { c.stats.power[kind] += value; c.stats.beads++; }
  s.events.push({ type: "bead", kind, value, maker, x, y });
}

const hasPart = (s: GameState, p: PartId) => s.parts.includes(p);

/** THE HEARTH: power landing in the Core warms it (what's missing, so it never quite tops out)... */
function warm(s: GameState, value: number) {
  const people = s.crew.filter((c) => c.control === "human").length;
  const h = s.ship.heat ?? T.heatStart;
  s.ship.heat = h + (1 - h) * (1 - Math.exp((-value * T.heatGain) / crewFactor(people, s.crew.length - people)));
}
/** ...and time cools it. */
export function coolHearth(s: GameState, dt: number) {
  const h = s.ship.heat ?? T.heatStart;
  s.ship.heat = h * Math.exp(-dt / T.heatCool);
  if (h >= T.heatLow && s.ship.heat < T.heatLow) s.events.push({ type: "hearthLow" });
}
/** What it does for the ship's speed (x): cold is slow, never stopped; hot is full speed. */
export const hearthSpeed = (s: GameState) => T.heatCold + (1 - T.heatCold) * Math.min(1, (s.ship.heat ?? T.heatStart) / T.heatFull);

/** Each tick in a stop: beads fly, the Core counts down to its auto-surge, surges travel. */
export function updatePower(s: GameState, dt: number) {
  if ((s.stop?.t ?? 0) >= T.arrival) coolHearth(s, dt);
  // Beads in flight.
  for (const b of s.beads) b.t += dt / T.beadFlight;
  for (const b of s.beads) if (b.t >= 1) { s.core.bank.push({ kind: b.kind, value: b.value, maker: b.maker }); warm(s, b.value); }
  s.beads = s.beads.filter((b) => b.t < 1);

  // The Core: auto-surge every 15 s, or 25 s while someone minds it (stands at it).
  const core = s.core;
  const minded = s.crew.some((c) => Math.hypot(c.x - CORE.x, c.y - CORE.y) < CORE.r + 60 && !c.station);
  // (Once the jump gauge is full there's nothing to bank for: it goes on the usual 15 s.)
  const banking = minded && !(s.jump.full && s.stop?.system !== "boss");
  core.autoAt = hasPart(s, "bigBattery") ? T.bigBatteryAuto : banking ? T.bankMax : T.autoSurge;
  core.cap = T.coreCap * (hasPart(s, "bigBattery") ? 2 : 1);
  core.sinceSurge += dt;
  if (core.sinceSurge >= core.autoAt && !s.surge) {
    if (core.bank.length) startSurge(s, true);
    else core.sinceSurge = 0;
  }
  // Full: it can't hold more, so it surges by itself.
  if (!s.surge && core.bank.length && core.bank.reduce((a, b) => a + b.value, 0) >= core.cap) startSurge(s, true);

  // A surge on its way up the line.
  const sg = s.surge;
  if (sg) {
    sg.t += dt / sg.dur;
    while (sg.reached < sg.steps.length && sg.t >= slotT(sg.steps[sg.reached].slot)) {
      const st = sg.steps[sg.reached++];
      s.events.push({ type: "partFired", surge: sg.id, slot: st.slot, part: st.part });
    }
    if (sg.t >= 1) landSurge(s, sg);
  }
}

/** Where on the line (0 = Core, 1 = jump drive) a part slot sits. */
export function slotT(slot: number) {
  const y = PART_SLOTS[slot]?.y ?? (CORE.y + JUMP_DRIVE.y) / 2;
  return Math.max(0.05, Math.min(0.95, (CORE.y - y) / (CORE.y - JUMP_DRIVE.y)));
}

/** Send everything in the bank up the line now. Returns false if there's nothing to send. */
export function startSurge(s: GameState, auto: boolean): boolean {
  if (s.surge || !s.core.bank.length) return false;
  const counts = {} as Record<PowerKind, number>, pw = {} as Record<PowerKind, number>;
  for (const k of POWER_KINDS) { counts[k] = 0; pw[k] = 0; }
  const makers = new Set<number>();
  for (const b of s.core.bank) { counts[b.kind]++; pw[b.kind] += b.value; if (b.maker >= 0) makers.add(b.maker); }
  let basePower = POWER_KINDS.reduce((a, k) => a + pw[k], 0);
  // A kind counts toward the mix only if it's a real strand of the braid: at least T.kindShare of
  // the surge's power. (A stray bead doesn't make a surge "mixed"; this keeps 3+ kinds a feat
  // for small and big crews alike instead of automatic with 8 people.)
  const kinds = POWER_KINDS.filter((k) => counts[k] > 0 && pw[k] >= T.kindShare * basePower);
  // Overcharge Furnace: last stop's leftover joins the first surge here.
  if (s.ship.furnace > 0) { basePower += s.ship.furnace; s.ship.furnace = 0; }
  const baseBoost = T.kindBoost[kinds.length];

  const ctx: Ctx = { s, power: basePower, boost: baseBoost, counts, pw, kinds, everyone: s.crew.every((c) => makers.has(c.id)) };
  const steps: SurgeStep[] = [];
  const line = s.parts;
  line.forEach((part, slot) => {
    if (!part) return;
    let active: boolean;
    if (part === "echoChamber") {
      const before = line.slice(0, slot).reverse().find((p) => p && p !== "echoChamber" && p !== "mirrorLine");
      active = !!before && applyPart(ctx, before);
    } else if (part === "mirrorLine") {
      const last = [...line].reverse().find((p) => p && p !== "mirrorLine" && p !== "echoChamber");
      active = !!last && applyPart(ctx, last);
    } else active = applyPart(ctx, part);
    steps.push({ slot, part, power: ctx.power, boost: ctx.boost, active });
  });

  const total = Math.round(ctx.power * ctx.boost);
  const surge: Surge = {
    id: s.nextId++, t: 0, dur: T.surgeDur, kinds, counts, basePower, baseBoost, steps, reached: 0,
    power: ctx.power, boost: ctx.boost, total, lance: !!s.moth?.here,
  };
  s.surge = surge;
  s.core.bank = [];
  s.core.sinceSurge = 0;
  s.log.surges++;
  if (kinds.length >= 3) s.log.surges3++;
  s.log.biggestSurge = Math.max(s.log.biggestSurge, total);
  // Scrap Magnet: +1 scrap for a busy surge (3+ kinds).
  if (kinds.length >= 3) for (const p of line) if (p === "scrapMagnet" && s.stop && (s.stop.magnet ?? 0) < T.magnetMax) {
    s.stop.magnet = (s.stop.magnet ?? 0) + 1; s.ship.scrap++; s.log.scrapEarned++;
  }
  s.events.push({ type: "surge", id: surge.id, total, kinds: kinds.length, power: ctx.power, boost: ctx.boost, auto });
  const share = total / Math.max(1, s.jump.target);
  if (share >= T.bigSurge) s.events.push({ type: "bigSurge", id: surge.id, total, share });
  return true;
}

function landSurge(s: GameState, sg: Surge) {
  s.surge = null;
  const moth = s.moth;
  if (sg.lance && moth) {
    const eyes = moth.eyesOpen > 0;
    // (No crew burns her down in a few huge lances: at most the room built up so far.)
    const room = moth.lanceRoom ?? Infinity;
    const dmg = Math.min(sg.total * (eyes ? 2 : 1), room);
    if (moth.lanceRoom !== undefined) moth.lanceRoom = Math.max(0, room - dmg);
    moth.hp = Math.max(0, moth.hp - dmg);
    s.jump.gauge = moth.maxHp - moth.hp;
    s.events.push({ type: "lance", damage: dmg, eyes });
    s.events.push({ type: "surgeLanded", id: sg.id, total: dmg, lance: true, eyes });
  } else {
    const wasFull = s.jump.full;
    // (The gauge holds a little over its target; overflow past that is lost.)
    s.jump.gauge = Math.min(s.jump.gauge + sg.total, Math.max(s.jump.gauge, s.jump.target * T.gaugeMax));
    s.jump.full = s.jump.gauge >= s.jump.target;
    s.events.push({ type: "surgeLanded", id: sg.id, total: sg.total, lance: false, eyes: false });
    if (s.jump.full && !wasFull) s.events.push({ type: "gaugeFull" });
  }
  s.ship.streak++;
}

interface Ctx {
  s: GameState;
  power: number;
  boost: number;
  counts: Record<PowerKind, number>;
  pw: Record<PowerKind, number>;
  kinds: PowerKind[];
  everyone: boolean;
}

/** One part acting on a surge as it passes. Returns whether it did anything. */
function applyPart(c: Ctx, part: PartId): boolean {
  switch (part) {
    case "sparkPlug": c.power += 12; return true;
    case "luckyRivet": c.boost += 0.6; return true;
    case "fireBucket": c.power += 0.75 * c.pw.repair; return c.pw.repair > 0;
    case "gunOil": c.power += 0.75 * c.pw.hit; return c.pw.hit > 0;
    case "swerveBell": c.power += 0.75 * c.pw.dodge; return c.pw.dodge > 0;
    case "fireDrill": c.power += 1.0 * c.pw.repair; return c.pw.repair > 0;
    case "cupholder": c.boost += Math.min(1.6, 0.2 * c.counts.delivery); return c.counts.delivery > 0;
    case "busyBee": if (c.everyone) c.boost += 1.5; return c.everyone;
    case "penPal": {
      const species = new Set(c.s.passengers.filter((p) => p.mode !== "gone").map((p) => p.species)).size;
      c.boost += 0.4 * species;
      return species > 0;
    }
    case "tuningFork": if (c.kinds.length === 3) c.boost *= 1.6; return c.kinds.length === 3;
    case "hatTrick": {
      const ok = c.counts.hit > 0 && c.counts.repair > 0 && c.counts.delivery > 0;
      if (ok) c.boost *= 2;
      return ok;
    }
    case "hotStreak": c.boost += 0.25 * c.s.ship.streak; return c.s.ship.streak > 0;
    case "hoarder": c.boost += Math.min(2, 0.1 * c.s.ship.scrap); return c.s.ship.scrap > 0;
    case "bigBattery": c.boost *= 3; return true;
    case "fullHouse": {
      const rooms = new Set(c.s.crew.map((m) => (m.y < 492 ? 0 : 1))).size;
      c.boost *= rooms;
      return rooms > 1;
    }
    // Parts that act elsewhere (automation, dodges, scrap at the jump, the furnace's carry-over).
    case "scrapMagnet": case "autopilot": case "patchDrone": case "closeShave": case "furnace":
    case "echoChamber": case "mirrorLine":
      return false;
  }
}

/** Reset the Core and gauge for a new stop. */
export function resetPower(s: GameState, target: number) {
  s.beads = [];
  s.core.bank = [];
  s.core.sinceSurge = 0;
  s.surge = null;
  s.jump = { gauge: 0, target, full: false };
}

/** A two-person job done together: a Clutch heart for each partner (design §6.1). */
export function clutch(s: GameState, job: "breach" | "crate" | "grab" | "board" | "dropoff" | "comet", by: number[], x: number, y: number) {
  for (const id of by) {
    addBead(s, "clutch", id, x, y);
    const c = s.crew[id];
    if (c) c.stats.clutches++;
  }
  s.log.clutches++;
  s.events.push({ type: "clutch", job, by, x, y });
}
