// TWISTS (like PlateUp's cards): at some stops the crew lean toward one of two cards. Each makes the
// rest of the run harder in one plain way, for good, and pays for it right now, on the pad.
import { shuffle } from "./rng.ts";
import { T } from "./tuning.ts";
import type { GameState, Input, TwistCard, TwistKind, TwistReward } from "./types.ts";

export const TWISTS: TwistKind[] = ["swarm", "swift", "sides", "hungry", "hot", "rocky", "dear"];
const REWARDS: TwistReward[] = ["gun", "arm", "scrap", "room", "part", "plate"];

/** Is there a twist to choose after the stretch just jumped from? */
export const twistDue = (s: GameState) => T.twistAfter.includes(s.log.stopsCleared) && s.twists.length < TWISTS.length - 1;

export function startTwist(s: GameState) {
  const harder = shuffle(s, TWISTS.filter((k) => !s.twists.includes(k))).slice(0, 2);
  const pay = shuffle(s, REWARDS.filter((r) => r !== "room" || s.hull.attach.some((a) => a.ok))).slice(0, 2);
  s.twist = { cards: harder.map((h, i): TwistCard => ({ harder: h, reward: pay[i] })), nose: 0, noseVel: 0, timeLeft: T.twistTime };
  for (const c of s.crew) c.pointer = { x: 0, y: 0 };
}

/** Everyone leans; the heavier side wins when the time's up. Returns true once it's chosen. */
export function updateTwist(s: GameState, inputs: readonly Input[], dt: number): boolean {
  const f = s.twist!;
  let pull = 0;
  const people = s.crew.some((c) => c.control === "human");
  for (const c of s.crew) {
    const inp = inputs[c.id];
    if (!inp || (people && c.control !== "human")) continue;
    c.pointer = { x: inp.sx, y: inp.sy };
    pull += inp.sx;
  }
  f.noseVel += (pull * T.forkPull - f.nose * T.forkSpring * 0.5 - f.noseVel * T.forkDamp) * dt;
  f.nose = Math.max(-0.9, Math.min(0.9, f.nose + f.noseVel * dt));
  f.timeLeft -= dt;
  if (f.timeLeft > 0) return false;
  const card = f.cards[f.nose > 0 ? 1 : 0] ?? f.cards[0];
  s.twists.push(card.harder);
  s.twistPay = card.reward;
  s.twist = null;
  s.events.push({ type: "twist", harder: card.harder, reward: card.reward });
  return true;
}
