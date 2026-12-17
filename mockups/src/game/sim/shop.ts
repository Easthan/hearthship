// Shopping without votes (design §6.6): everyone steers a pointer over the shelf with the stick;
// holding the button 1.5 s on an item buys it with the shared scrap. A Ready item ends it: the
// hyperspace shelf counts down 10 s once half the crew is ready; the port waits for everyone.
// Filler bots don't shop or vote (§3.7), so they don't count.

import { PARTS, PART_IDS, RARITY_WEIGHT } from "./parts.ts";
import type { PartId } from "./parts.ts";
import { pickWeighted } from "./rng.ts";
import { T } from "./tuning.ts";
import type { GameState, Input, Shop, ShopItem } from "./types.ts";

/** Pick n different parts for a shelf. */
function drawParts(s: GameState, n: number): PartId[] {
  const pool = PART_IDS.filter((p) => s.opts.legendaries || PARTS[p].rarity !== "legendary");
  const out: PartId[] = [];
  while (out.length < n) {
    const p = pickWeighted(s, pool.filter((x) => !out.includes(x)), (x) => RARITY_WEIGHT[PARTS[x].rarity] / 10);
    out.push(p);
  }
  for (const p of out) s.log.offered.push(p);
  return out;
}

export function makeShop(s: GameState, kind: Shop["kind"]): Shop {
  const n = kind === "port" ? 6 : 3;
  const items: ShopItem[] = drawParts(s, n).map((part, i) => ({
    kind: "part", part, price: PARTS[part].price, sold: false,
    x: kind === "port" ? 0.2 + (i % 3) * 0.3 : 0.25 + i * 0.25, y: kind === "port" ? 0.3 + Math.floor(i / 3) * 0.25 : 0.42,
  }));
  if (kind === "port") {
    items.push({ kind: "repair", price: T.repairPrice, amount: 10, sold: false, x: 0.2, y: 0.82 });
    items.push({ kind: "fuel", price: T.fuelPrice, sold: false, x: 0.4, y: 0.82 });
  }
  items.push({ kind: "reroll", price: T.rerollBase, sold: false, x: kind === "port" ? 0.6 : 0.3, y: kind === "port" ? 0.82 : 0.8 });
  items.push({ kind: "ready", price: 0, sold: false, x: 0.85, y: kind === "port" ? 0.82 : 0.8 });
  const c = s.crew.length;
  for (const m of s.crew) m.pointer = { x: 0.5, y: 0.6 };
  return { kind, items, over: new Array(c).fill(-1), hold: new Array(c).fill(0), ready: new Array(c).fill(false), countdown: null, rerolls: 0, t: 0 };
}

const OVER_R = 0.1;

/** One tick of shopping. Returns true when the shop is done. */
export function updateShop(s: GameState, inputs: readonly Input[], dt: number): boolean {
  const shop = s.shop!;
  shop.t += dt;
  for (const c of s.crew) {
    const inp = inputs[c.id];
    const i = c.id;
    if (!inp) continue;
    if (inp.ready) {
      shop.ready[i] = !shop.ready[i];
      if (shop.ready[i]) s.events.push({ type: "ready", crew: i });
    }
    c.pointer.x = Math.max(0, Math.min(1, c.pointer.x + inp.sx * T.pointerSpeed * dt));
    c.pointer.y = Math.max(0, Math.min(1, c.pointer.y + inp.sy * T.pointerSpeed * dt));
    let over = -1, bd = OVER_R;
    shop.items.forEach((it, k) => { const d = Math.hypot(it.x - c.pointer.x, (it.y - c.pointer.y) * 0.8); if (d < bd) { bd = d; over = k; } });
    if (over !== shop.over[i]) shop.hold[i] = 0;
    shop.over[i] = over;
    if (!inp.btn) { shop.hold[i] = 0; c.btnPrev = false; continue; }
    c.btnPrev = true;
    if (over < 0 || shop.hold[i] < 0) continue; // nothing, or waiting for a release after a buy
    shop.hold[i] += dt;
    const it = shop.items[over];
    if (it.kind === "ready") {
      if (shop.hold[i] >= T.readyHold) {
        shop.ready[i] = !shop.ready[i];
        shop.hold[i] = -1;
        if (shop.ready[i]) s.events.push({ type: "ready", crew: i });
      }
    } else if (shop.hold[i] >= T.buyHold) {
      shop.hold[i] = -1;
      buy(s, shop, it, i);
    }
  }

  // Who has to be ready: the people (filler bots never shop).
  const voters = s.crew.filter((c) => c.control === "human").map((c) => c.id);
  if (!voters.length) return true;
  const ready = voters.filter((i) => shop.ready[i]).length;
  if (ready === voters.length) return true;
  if (shop.kind === "shelf" && ready * 2 >= voters.length) {
    shop.countdown = shop.countdown === null ? T.shelfCountdown : shop.countdown - dt;
    if (shop.countdown <= 0) return true;
  } else shop.countdown = null;
  return false;
}

/** Can the crew afford this item right now (and is it still for sale)? */
export function canBuy(s: GameState, it: ShopItem) {
  if (it.sold || s.ship.scrap < it.price) return false;
  if (it.kind === "repair") return s.ship.hull < s.ship.maxHull;
  if (it.kind === "fuel") return s.ship.fuel < 6;
  return it.kind !== "ready";
}

function buy(s: GameState, shop: Shop, it: ShopItem, crew: number) {
  if (!canBuy(s, it)) return;
  s.ship.scrap -= it.price;
  switch (it.kind) {
    case "part": {
      it.sold = true;
      installPart(s, it.part);
      s.log.bought.push(it.part);
      s.events.push({ type: "buy", crew, item: "part", part: it.part, price: it.price });
      return;
    }
    case "repair":
      s.ship.hull = Math.min(s.ship.maxHull, s.ship.hull + it.amount);
      break;
    case "fuel":
      s.ship.fuel++;
      break;
    case "reroll": {
      shop.rerolls++;
      const parts = shop.items.filter((x) => x.kind === "part");
      const fresh = drawParts(s, parts.length);
      parts.forEach((x, k) => { if (x.kind === "part") { x.part = fresh[k]; x.price = PARTS[fresh[k]].price; x.sold = false; } });
      it.price = T.rerollBase + shop.rerolls;
      break;
    }
    case "ready": return;
  }
  s.events.push({ type: "buy", crew, item: it.kind, price: it.price });
}

/**
 * Bolt a part onto the power line: the first empty slot from the Core up. If the line is full,
 * the cheapest part there (nearest the Core on ties) is sold for half its price to make room.
 */
export function installPart(s: GameState, part: PartId) {
  let slot = s.parts.indexOf(null);
  if (slot < 0) {
    slot = 0;
    s.parts.forEach((p, k) => { if (p && PARTS[p].price < PARTS[s.parts[slot]!].price) slot = k; });
    const old = s.parts[slot]!;
    const refund = Math.floor(PARTS[old].price / 2);
    s.ship.scrap += refund;
    s.events.push({ type: "sold", part: old, refund });
  }
  s.parts[slot] = part;
}
