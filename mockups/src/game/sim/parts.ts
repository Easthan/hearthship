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
  sparkPlug: P("sparkPlug", "Spark Plug", "common", 4, "A big ceramic plug that crackles", "Adds a little to every charge the Hearth sends"),
  luckyRivet: P("luckyRivet", "Lucky Rivet", "common", 4, "A brass rivet that spins", "Every charge the Hearth sends is stronger"),
  fireBucket: P("fireBucket", "Fire Bucket", "common", 4, "A dented red bucket", "Fixing things feeds the Hearth more"),
  gunOil: P("gunOil", "Gun Oil", "common", 4, "An oil can that squirts", "Good shots feed the Hearth more"),
  cupholder: P("cupholder", "Cupholder", "common", 4, "A cup that sloshes", "Deliveries make the next charge stronger"),
  swerveBell: P("swerveBell", "Swerve Bell", "common", 4, "A bell that dings", "Dodging feeds the Hearth more"),
  busyBee: P("busyBee", "Busy Bee", "common", 5, "A wind-up bee", "A much stronger charge when everyone helped feed it"),
  penPal: P("penPal", "Pen Pal Antenna", "common", 5, "A twitching antenna", "Stronger charges for each kind of alien aboard"),
  scrapMagnet: P("scrapMagnet", "Scrap Magnet", "common", 5, "A horseshoe magnet", "Mix three kinds of work in a charge: +1 scrap"),
  autopilot: P("autopilot", "Autopilot", "common", 5, "A little robot arm on the yoke", "Dodges the obvious things when no one's flying", true),
  patchDrone: P("patchDrone", "Patch Drone", "common", 5, "A buzzing drone dock", "Slowly fixes damage no one else is fixing", true),
  echoChamber: P("echoChamber", "Echo Chamber", "rare", 7, "A brass horn", "Does what the part before it does, again"),
  tuningFork: P("tuningFork", "Tuning Fork", "rare", 7, "A humming fork", "Stronger charges made from exactly 3 kinds of work"),
  hatTrick: P("hatTrick", "Hat Trick", "rare", 7, "Three tiny hats", "Double charge when it mixes shots, fixes and deliveries"),
  hotStreak: P("hotStreak", "Hot Streak", "rare", 8, "A flame in a jar", "Stronger with every charge in a row without hull damage"),
  hoarder: P("hoarder", "Hoarder's Pride", "rare", 7, "A jar of scrap", "The more scrap you hold, the stronger the charge"),
  fireDrill: P("fireDrill", "Fire Drill", "rare", 7, "A siren", "More fires, but fixing feeds the Hearth much more"),
  closeShave: P("closeShave", "Close Shave", "rare", 8, "A razor on a spring", "Very close dodges count twice"),
  bigBattery: P("bigBattery", "Big Dumb Battery", "legendary", 14, "A huge, humming battery", "Triple charges, but they send themselves every 25 seconds"),
  mirrorLine: P("mirrorLine", "Mirror Line", "legendary", 15, "A mirrored coil", "Copies the last part on the line"),
  fullHouse: P("fullHouse", "Full House Lounge", "legendary", 14, "A tiny chandelier", "Double charge when the crew is spread front and back"),
  furnace: P("furnace", "Overcharge Furnace", "legendary", 15, "A glowing stove", "Half of any extra charge carries into the next stretch"),
};
export const PART_IDS = Object.keys(PARTS) as PartId[];

/** Shop weights by rarity (design §6.4). Legendaries only when the game allows them. */
export const RARITY_WEIGHT: Record<Rarity, number> = { common: 70, rare: 25, legendary: 5 };
