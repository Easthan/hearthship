// Real haptics (the iPhone's Taptic Engine, Android's vibrator) through expo-haptics: a light tick
// the moment a thumb presses, a firmer one when you grab something, heavy thumps when the hull is
// hit. Calls never wait and never throw.
import * as Haptics from "expo-haptics";
import type { Buzz } from "./protocol";

const { Light, Medium, Heavy, Rigid } = Haptics.ImpactFeedbackStyle;
let lastFirm = 0;

const impact = (s: Haptics.ImpactFeedbackStyle) => { Haptics.impactAsync(s).catch(() => undefined); };
const later = (ms: number, f: () => void) => setTimeout(f, ms);

/** A thumb just pressed something. */
export const press = () => impact(Light);
/** A smaller press (Shout, Ready). */
export const tap = () => { Haptics.selectionAsync().catch(() => undefined); };

/** You picked something up (the TV's "tick" and our own carry change both land here, once). */
export function grab() {
  const t = Date.now();
  if (t - lastFirm < 150) return;
  lastFirm = t;
  impact(Medium);
}
/** You put something down. */
export const drop = () => impact(Light);

/** Buzzes from the TV. */
export function buzz(kind: Buzz) {
  switch (kind) {
    case "tick": grab(); break;
    case "hit": impact(Heavy); break;
    case "big": impact(Heavy); later(110, () => impact(Heavy)); later(240, () => impact(Rigid)); break;
    case "buy": Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined); break;
    case "jump": impact(Medium); later(90, () => impact(Heavy)); later(200, () => impact(Heavy)); break;
  }
}
/** The ship's full. */
export const refused = () => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined); };
