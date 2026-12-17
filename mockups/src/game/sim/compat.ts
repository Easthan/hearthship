// Keeps the v1 fields (marked @deprecated in types.ts) roughly in sync from the v2 state, so the
// v1 renderer and sound still compile and don't fall over. Nothing in the rules reads them.

import type { GameState, StationId, ThingKind } from "./types.ts";

const STATION_OF: Partial<Record<StationId, ThingKind>> = {
  helm: "helm", gun: "gun", crank: "crank", core: "core", lever: "lever", ammo: "ammo", hatch: "hatch",
  patches: "patches", snacks: "snacks", sockets: "socket",
};

export function syncCompat(s: GameState) {
  for (const [id, kind] of Object.entries(STATION_OF) as [StationId, ThingKind][]) {
    const st = s.stations[id], t = s.things.find((x) => x.kind === kind);
    if (!t) { st.x = -999; st.y = -999; st.user = null; st.hot = false; st.heat = 0; st.progress = 0; st.shorted = false; continue; }
    st.x = t.x; st.y = t.y; st.user = t.user; st.heat = t.heat; st.hot = t.hot; st.progress = t.progress; st.shorted = t.shorted;
  }
  s.stations.repairs.hot = s.damage.length > 0;
  const g = s.things.find((x) => x.kind === "gun")?.gun;
  if (g) Object.assign(s.ship.gun, g);
  s.ship.vx = s.ship.vel.x;
  s.ship.steer = s.ship.stick.x;
  s.ship.cruise = Math.hypot(s.ship.vel.x, s.ship.vel.y);
  s.ship.drift = s.ship.pos.x;
  if (s.moth) { s.moth.dark.cockpit = s.moth.dust; s.moth.dark.hold = s.moth.dust; }
}
