// THE ROOMS' MACHINES (Ethan, 23 Dec: "Fill the back rooms"). Every room bolted on has one big machine in
// the middle of it, and they all follow one rule: hold the button beside it to wind it up, and it does its
// room's job by itself until it runs down. A helper arm beside one keeps it wound. So a bigger ship has
// more to do at the back, and a well laid out one runs itself.
//
//   gun room: guns in the room fire themselves     magazine: shells go to the emptiest gun
//   airlock:  hatches in the room work themselves  workshop: damage gets fixed, wherever it is
//   engine room: the ship flies faster             bunk room: everyone walks and works faster
//   lookout:  little moths slow down in its light
import { ARM, addBead } from "./power.ts";
import { finishRepair, holdFor } from "./damage.ts";
import { hatchWork } from "./ferry.ts";
import { T } from "./tuning.ts";
import type { GameState, ModuleKind, Thing } from "./types.ts";

/** How many machines of this kind are running right now. */
export const running = (s: GameState, kind: ModuleKind) => s.things.reduce((n, t) => n + (t.kind === "machine" && t.room === kind && t.load > 0 ? 1 : 0), 0);
/** Everyone's speed at walking and working, x (the bunk room's stove; a second one adds half as much). */
export const wellFed = (s: GameState) => { const n = running(s, "lounge"); return n ? 1 + T.stove * (n > 1 ? 1.5 : 1) : 1; };
/** How fast the little moths come, x (the lookouts' lights; two at most count). */
export const mothPace = (s: GameState) => T.searchlight ** Math.min(2, running(s, "mast"));

/** The room a thing stands in, or in whose wall it is: the machine of it, if it's one of this kind. */
export function machineOver(s: Pick<GameState, "hull" | "things">, t: { tx: number; ty: number }, kind: ModuleKind): Thing | null {
  const m = s.hull.modules.find((x) => x.kind === kind && t.tx >= x.tx && t.tx < x.tx + x.w && t.ty >= x.ty && t.ty < x.ty + x.h);
  return m ? s.things.find((x) => x.kind === "machine" && x.tx === m.tx + 2 && x.ty === m.ty + 2) ?? null : null;
}

/** Is there something for it to do right now? (What makes a stopped one call for hands.) */
export function machineWanted(s: GameState, t: Thing): boolean {
  switch (t.room) {
    case "gunBay": return s.things.some((g) => g.gun && g.gun.ammo > 0 && g.hot && machineOver(s, g, "gunBay") === t);
    case "hold": return s.things.some((g) => g.gun && g.gun.ammo < g.gun.maxAmmo * 0.4);
    case "hatchBay": return s.things.some((h) => h.kind === "hatch" && machineOver(s, h, "hatchBay") === t && hatchWork(s, h) !== null);
    case "deck": return s.damage.length > 0;
    case "mast": return !!s.system?.waves.some((w) => w.state === "warn" || w.state === "on");
    default: return false;
  }
}

/** Someone (or an arm) winds it a little. Full from low, it feeds the Hearth like any good work. */
export function wind(s: GameState, t: Thing, maker: number, k: number) {
  if (t.load <= 0.5) t.progress = 1; // (wound from low: this one counts)
  t.load = Math.min(1, t.load + k / T.machineWind);
  if (t.load >= 1 && t.progress > 0) { t.progress = 0; addBead(s, "tune", maker, t.x, t.y); s.events.push({ type: "wound", thing: t.id, crew: maker === ARM ? -1 : maker }); }
}

/** The ones whose work is a tick of doing: shells and repairs (guns and hatches: arms.ts). Then they run down. */
export function updateMachines(s: GameState, dt: number) {
  const fixing = new Set(s.crew.filter((c) => c.job && c.working).map((c) => c.job!.id));
  const runs = T.machineRun[Math.max(1, Math.min(8, s.crew.length))];
  for (const t of s.things) {
    if (t.kind !== "machine" || t.load <= 0) continue;
    if (t.room === "hold") {
      const g = s.things.filter((x) => x.gun && x.gun.ammo < x.gun.maxAmmo).sort((a, b) => a.gun!.ammo / a.gun!.maxAmmo - b.gun!.ammo / b.gun!.maxAmmo)[0]?.gun;
      // (Whole shells: they come up one at a time.)
      t.feed = (t.feed ?? 0) + (g ? dt * T.hoist : 0);
      if (g && t.feed >= 1) { t.feed -= 1; g.ammo = Math.min(g.maxAmmo, g.ammo + 1); }
    } else if (t.room === "deck") {
      const d = s.damage.filter((x) => !fixing.has(x.id)).sort((a, b) => b.age - a.age)[0];
      if (d) { fixing.add(d.id); d.progress += (dt * T.mender) / holdFor(d.kind); if (d.progress >= 1) finishRepair(s, d, -1); }
    }
    t.load = Math.max(0, t.load - dt / runs);
    if (t.load === 0) s.events.push({ type: "stopped", thing: t.id });
  }
}
