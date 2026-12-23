// Every word the game says about its things, in one place: names, what each one is for, what the
// button does, the jobs and their rewards. Short and plain (docs/redesign.md, "Making sense of
// it"). The TV (view/guide.ts) and the phones (net/host.ts sends `say`) both read from here.
import { PARTS } from "../sim/parts.ts";
import type { PartId } from "../sim/parts.ts";
import type { HappeningKind, HullStyle, TwistKind, TwistReward, Box, ButtonAction, ItemKind, MissionKind, MissionOffer, MissionReward, ModuleKind, PowerKind, Thing, ThingKind } from "../sim/types.ts";

export interface Words { name: string; what: string }

export const THING_WORDS: Record<ThingKind, Words> = {
  helm: { name: "Helm", what: "Flies the ship. Hold the button to burn." },
  core: { name: "The Hearth", what: "The ship's fire. It flies her and charges the jump." },
  lever: { name: "Jump lever", what: "Pull it at the gate, once the jump is charged." },
  gun: { name: "Gun", what: "Shoots what's on its side of the ship. Needs shells." },
  hatch: { name: "Hatch", what: "Hooks in scrap and crates, and lets people aboard." },
  crank: { name: "Cooling crank", what: "Engines run hot. Crank to cool them." },
  ammo: { name: "Shell crate", what: "Carry shells from here to a gun." },
  snacks: { name: "Snack shelf", what: "Passengers get hungry. Bring them one." },
  patches: { name: "Patch bin", what: "A patch closes a hole much faster." },
  socket: { name: "Power socket", what: "Speeds up everything right next to it." },
  lamp: { name: "Lamp", what: "Lights the room and shows more of what's outside." },
  bunk: { name: "Bunk", what: "A bed for a passenger. They tip more." },
  arm: { name: "Helper arm", what: "Works whatever is right next to it, all by itself." },
  machine: { name: "Machine", what: "Hold the button to wind it up. Then it works by itself." },
  module: { name: "Room", what: "Bolts on to the outside of the ship." },
  part: { name: "Part", what: "Goes on the power line above the Hearth." },
};

export const MODULE_WORDS: Record<ModuleKind, Words> = {
  deck: { name: "Workshop", what: "Comes with a helper arm. Its mender fixes damage by itself." },
  gunBay: { name: "Gun room", what: "Comes with a gun. Wound up, guns in here fire themselves." },
  hatchBay: { name: "Airlock", what: "Comes with a hatch. Wound up, hatches in here work themselves." },
  hold: { name: "Magazine", what: "Comes with a shell crate. Its hoist fills the guns by itself." },
  lounge: { name: "Bunk room", what: "Comes with a bunk. Its stove makes everyone quicker." },
  engine: { name: "Engine room", what: "The ship flies faster, and faster still while it's wound up." },
  mast: { name: "Lookout", what: "Comes with a lamp. Moths slow down in its searchlight." },
};

/** The machine in each room (sim/machines.ts). */
export const MACHINE_WORDS: Record<ModuleKind, Words> = {
  gunBay: { name: "Gun works", what: "Wind it up and the guns in this room fire themselves." },
  hold: { name: "Shell hoist", what: "Wind it up and it fills the guns for you." },
  hatchBay: { name: "Winch", what: "Wind it up and the hatches in this room work themselves." },
  deck: { name: "Mender", what: "Wind it up and it fixes damage, wherever it is." },
  engine: { name: "Big engine", what: "Wind it up and the ship flies faster." },
  lounge: { name: "Stove", what: "Wind it up: a hot meal makes everyone quicker." },
  mast: { name: "Searchlight", what: "Wind it up and moths slow down in its light." },
};
/** The words for a thing aboard. */
export const wordsOf = (t: Pick<Thing, "kind" | "room">): Words => (t.kind === "machine" && t.room ? MACHINE_WORDS[t.room] : THING_WORDS[t.kind]);

/** What's in a box. */
export function boxWords(b: Pick<Box, "item" | "part" | "module">): Words {
  if (b.item === "repair") return { name: "Hull repair", what: "Mends the hull. If it's already whole, makes it thicker." };
  if (b.item === "module" && b.module) return MODULE_WORDS[b.module];
  if (b.item === "part" && b.part) return { name: PARTS[b.part as PartId].name, what: `${PARTS[b.part as PartId].line}.` };
  return THING_WORDS[b.item as ThingKind];
}

const ITEM: Record<ItemKind, string> = { shells: "shells", patch: "a patch", snack: "a snack", cell: "a cell" };

/** The button, in two or three words ("" = it does nothing here). */
export function actionWords(a: ButtonAction, ctx: { item?: ItemKind | null; price?: number; grab?: boolean } = {}): string {
  switch (a) {
    case "take-helm": return "Fly";
    case "take-gun": return "Take the gun";
    case "steer": return "Hold to burn";
    case "aim": return "Fire";
    case "load": return "Load the gun";
    case "serve": return "Hand it over";
    case "return": return "Put it back";
    case "drop": case "drop-box": return "Put it down";
    case "pick-item": return "Pick it up";
    case "grab": return ctx.item ? `Take ${ITEM[ctx.item]}` : "Take one";
    case "crank": return "Hold to cool";
    case "wind": return "Hold to wind it up";
    case "surge": return "Hold to send";
    case "lever": return "Hold to jump";
    case "hatch": return ctx.grab ? "Hold to cut her off" : "Hold to reel in";
    case "fire": return "Hold: put it out";
    case "weld": return "Hold: close it";
    case "fix": return "Hold to fix";
    case "prise": return "Hold: pull it off";
    case "pick-box": return "Pick up";
    case "buy": return ctx.price !== undefined ? `Hold: buy for ${ctx.price}` : "Hold to buy";
    case "place": return "Place it here";
    case "pick-up-thing": return "Move it";
    case "feed": return "Feed the Hearth";
    default: return "";
  }
}

/** Why the Hearth just got fed, at the spot it happened. */
export const FED_WORDS: Record<PowerKind, string> = {
  hit: "Good shot", dodge: "Close one", repair: "Fixed", delivery: "Delivered", tune: "Cooled", catch: "Caught", clutch: "Together",
};

const N = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** A job as an order: "Rescue 2 people". */
export function missionWords(m: Pick<MissionOffer, "kind" | "need">): string {
  switch (m.kind) {
    case "rescue": return `Rescue ${N(m.need, "person", "people")}`;
    case "hunt": return `Shoot down ${N(m.need, "raider", "raiders")}`;
    case "salvage": return m.need > 12 ? "Haul in crates" : `Haul in ${N(m.need, "crate", "crates")}`;
    case "mine": return `Break open ${N(m.need, "rock", "rocks")}`;
    case "catch": return m.need > 12 ? "Hook drifting scrap" : `Hook ${N(m.need, "piece", "pieces")} of scrap`;
    case "outrun": return `Jump within ${m.need} seconds`;
  }
}
/** How to do it, the first time each kind comes up. */
export const MISSION_HOW: Record<MissionKind, string> = {
  rescue: "Fly beside a drifting pod, then hold the hatch on that side.",
  hunt: "Turn a loaded gun on them. The helm can bring them into reach.",
  salvage: "Fly beside the wreck or loose crates, then hold the hatch.",
  mine: "Stay near an ore rock and shoot it apart.",
  catch: "Hold a hatch while scrap drifts past.",
  outrun: "Feed the Hearth fast and don't stop for anything.",
};
export const REWARD_WORDS: Record<MissionReward, string> = {
  room: "New room", gun: "New gun", hatch: "New hatch", part: "New part", repair: "Hull repair", scrap: "Extra scrap",
};

/** The ships: what each is good at, and what it isn't (sim/ships.ts). */
export const SHIP_WORDS: Record<HullStyle, { name: string; good: string; bad: string }> = {
  barge: { name: "Barge", good: "Steady and plain", bad: "" },
  dart: { name: "Dart", good: "Flies faster", bad: "Thinner hull" },
  hauler: { name: "Hauler", good: "Much thicker hull", bad: "Flies slower" },
  round: { name: "Tinker", good: "Starts with a helper arm", bad: "Guns hold fewer shells" },
  winged: { name: "Gunship", good: "Starts with a gun room", bad: "Bigger swarms" },
};
/** The other things a run can open (saved.ts). */
export const FOUND_WORDS: Record<"scatter" | "boom" | "parts" | "trip", { new: string; name: string; what: string }> = {
  scatter: { new: "New kind of gun", name: "Scatter gun", what: "Shoots wide, up close. Look for one at the stops." },
  boom: { new: "New kind of gun", name: "Mortar", what: "Slow, with a big blast. Look for one at the stops." },
  parts: { new: "New parts", name: "Rare parts", what: "Four powerful ones can turn up at the stops." },
  trip: { new: "A harder trip", name: "", what: "The same way home, with more twists and more moths." },
};

/** What a lost ship leaves for the next one (`GameOptions.gift`). */
export const GIFT_WORDS = ["", "a bag of scrap", "a helper arm", "a helper arm and a bag of scrap"];


/** The little moths' names, and Mother Moth's. */
export const TWIST_WORDS: Record<TwistKind, string> = {
  swarm: "Bigger swarms", swift: "Faster moths", sides: "They come from more sides", hungry: "The dark flies faster",
  hot: "The engine runs hotter", rocky: "More rocks ahead", dear: "Everything costs 1 more",
};
export const TWIST_PAY: Record<TwistReward, string> = {
  gun: "A new gun", arm: "A helper arm", scrap: "10 scrap", room: "A new room", part: "A new part", plate: "A thicker hull",
};
export const HAPPENING_WORDS: Record<HappeningKind, string> = {
  shadow: "Something huge just passed over. It wants our fire.", parcels: "Lost post! Hook it in with a hatch.",
  stars: "Shooting stars! Hook them for power.", gravity: "The floor's tipping. Hold on!",
  tailwind: "A tailwind! We're flying.", hiccup: "The Hearth hiccupped. Fix what tripped out.",
};
