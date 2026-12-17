// @deprecated v1 shelf. Rules v2 has no shelf: things and parts arrive as boxes on the delivery
// pad in build breaks (build.ts), bought by holding the button on a box. Kept only so the v1
// renderer and sound compile; `s.shop` is always null now.

import type { Box, GameState, ShopItem } from "./types.ts";

/** @deprecated v1: could this shelf item be bought? */
export function canBuy(s: GameState, it: ShopItem) {
  if (it.sold || s.ship.scrap < it.price) return false;
  if (it.kind === "repair") return s.ship.hull < s.ship.maxHull;
  if (it.kind === "fuel") return false;
  return it.kind !== "ready";
}

/** Can this box on the pad be bought right now (offered, and enough scrap)? */
export const canBuyBox = (s: GameState, b: Box) => b.state === "offered" && b.carriedBy === null && s.ship.scrap >= b.price;
