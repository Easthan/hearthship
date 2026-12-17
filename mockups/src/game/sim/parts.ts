// The parts that bolt onto the power line (design §6.3). What each one does to a surge is in
// power.ts (applyPart); automation parts act in their own systems (helm.ts, damage.ts).

export type PartId =
  | "sparkPlug" | "luckyRivet" | "fireBucket" | "gunOil" | "cupholder" | "swerveBell" | "busyBee" | "penPal"
  | "scrapMagnet" | "autopilot" | "patchDrone" | "echoChamber" | "tuningFork" | "hatTrick" | "hotStreak"
  | "hoarder" | "fireDrill" | "closeShave" | "bigBattery" | "mirrorLine" | "fullHouse" | "furnace";

export type Rarity = "common" | "rare" | "legendary";

export interface PartDef {
  id: PartId;
  name: string;
  rarity: Rarity;
  price: number;
  /** What it looks like on the ship (for the renderer and the shop's hover line). */
  look: string;
  /** The shop's one-line description (design §6.2: an icon plus a short line). */
  line: string;
  /** Automation parts replace a power part for a station that runs itself. */
  automation?: boolean;
}

const P = (id: PartId, name: string, rarity: Rarity, price: number, look: string, line: string, automation = false): PartDef =>
  ({ id, name, rarity, price, look, line, automation });

/** All 22 example parts. Full House Lounge counts the wreck's two rooms (cockpit and hold). */
export const PARTS: Record<PartId, PartDef> = {
  sparkPlug: P("sparkPlug", "Spark Plug", "common", 4, "A big ceramic plug that crackles", "Adds power to every surge"),
  luckyRivet: P("luckyRivet", "Lucky Rivet", "common", 4, "A brass rivet that spins", "Adds boost"),
  fireBucket: P("fireBucket", "Fire Bucket", "common", 4, "A dented red bucket", "Repair power is worth more"),
  gunOil: P("gunOil", "Gun Oil", "common", 4, "An oil can that squirts", "Hit power is worth more"),
  cupholder: P("cupholder", "Cupholder", "common", 4, "A cup that sloshes", "Each Delivery adds boost"),
  swerveBell: P("swerveBell", "Swerve Bell", "common", 4, "A bell that dings", "Dodge power is worth more"),
  busyBee: P("busyBee", "Busy Bee", "common", 5, "A wind-up bee", "Big boost if every crew member made power this surge"),
  penPal: P("penPal", "Pen Pal Antenna", "common", 5, "A twitching antenna", "Boost for every different alien species aboard"),
  scrapMagnet: P("scrapMagnet", "Scrap Magnet", "common", 5, "A horseshoe magnet", "+1 scrap for every busy surge"),
  autopilot: P("autopilot", "Autopilot", "common", 5, "A little robot arm on the yoke", "The helm dodges obvious hazards when no one is there", true),
  patchDrone: P("patchDrone", "Patch Drone", "common", 5, "A buzzing drone dock", "Fixes damage no one is fixing, at half speed and half power", true),
  echoChamber: P("echoChamber", "Echo Chamber", "rare", 7, "A brass horn", "Repeats the part before it"),
  tuningFork: P("tuningFork", "Tuning Fork", "rare", 7, "A humming fork", "Multiplies boost when a surge has exactly 3 kinds of power"),
  hatTrick: P("hatTrick", "Hat Trick", "rare", 7, "Three tiny hats", "Doubles boost when a surge has Hit, Repair and Delivery"),
  hotStreak: P("hotStreak", "Hot Streak", "rare", 8, "A flame in a jar", "Grows with every surge in a row without hull damage"),
  hoarder: P("hoarder", "Hoarder's Pride", "rare", 7, "A jar of scrap", "More boost the more scrap you're holding"),
  fireDrill: P("fireDrill", "Fire Drill", "rare", 7, "A siren", "Fires start more often, but Repair power is worth much more"),
  closeShave: P("closeShave", "Close Shave", "rare", 8, "A razor on a spring", "Very close dodges count twice"),
  bigBattery: P("bigBattery", "Big Dumb Battery", "legendary", 14, "A huge, humming battery", "Triples boost, but auto-surges every 25 s"),
  mirrorLine: P("mirrorLine", "Mirror Line", "legendary", 15, "A mirrored coil", "Copies the last part on the line"),
  fullHouse: P("fullHouse", "Full House Lounge", "legendary", 14, "A tiny chandelier", "Multiplies boost by the number of occupied rooms"),
  furnace: P("furnace", "Overcharge Furnace", "legendary", 15, "A glowing stove", "Half of a stop's overcharge carries into the next stop's first surge"),
};
export const PART_IDS = Object.keys(PARTS) as PartId[];

/** Shop weights by rarity (design §6.4). Legendaries only when the game allows them. */
export const RARITY_WEIGHT: Record<Rarity, number> = { common: 70, rare: 25, legendary: 5 };
