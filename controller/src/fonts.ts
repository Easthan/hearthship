// The game's two faces: Fredoka for everything, IM Fell English SC for the name.
import { Fredoka_600SemiBold } from "@expo-google-fonts/fredoka/600SemiBold";
import { IMFellEnglishSC_400Regular } from "@expo-google-fonts/im-fell-english-sc/400Regular";
import { useFonts } from "expo-font";

export const font = { body: "Fredoka_600SemiBold", title: "IMFellEnglishSC_400Regular" };

/** Loads both (the app draws straight away with the system font until they're in). */
export const useGameFonts = () => useFonts({ Fredoka_600SemiBold, IMFellEnglishSC_400Regular });
