// Hearthship's controller app, run through Expo Go: a join screen, then the two-thumb pad.
// Landscape, full screen, dark, and the screen stays awake while you play.
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { useKeepAwake } from "expo-keep-awake";
import * as NavigationBar from "expo-navigation-bar";
import * as ScreenOrientation from "expo-screen-orientation";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { guessFromHostUri } from "./src/address";
import { NIGHT } from "./src/art";
import { useGameFonts } from "./src/fonts";
import { Join } from "./src/Join";
import { Pad } from "./src/Pad";

const KEY = { id: "hs-id", addr: "hs-addr", debug: "hs-debug" };

interface Saved { id: string; addr: string; debug: boolean }

export default function App() {
  useKeepAwake();
  useGameFonts();
  const [saved, setSaved] = useState<Saved | null>(null);
  const [joined, setJoined] = useState<string | null>(null);

  useEffect(() => {
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => undefined);
    if (Platform.OS === "android") NavigationBar.setVisibilityAsync("hidden").catch(() => undefined);
    (async () => {
      const [id, addr, debug] = await Promise.all([KEY.id, KEY.addr, KEY.debug].map((k) => AsyncStorage.getItem(k).catch(() => null)));
      const myId = id ?? `app-${Math.random().toString(36).slice(2, 10)}`;
      if (!id) AsyncStorage.setItem(KEY.id, myId).catch(() => undefined);
      setSaved({ id: myId, addr: addr ?? guessFromHostUri(Constants.expoConfig?.hostUri) ?? "", debug: debug === "1" });
    })();
  }, []);

  const join = (url: string) => {
    AsyncStorage.setItem(KEY.addr, url).catch(() => undefined);
    setSaved((s) => (s ? { ...s, addr: url } : s));
    setJoined(url);
  };
  const setDebug = (on: boolean) => {
    AsyncStorage.setItem(KEY.debug, on ? "1" : "0").catch(() => undefined);
    setSaved((s) => (s ? { ...s, debug: on } : s));
  };

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: NIGHT }}>
      <SafeAreaProvider>
        <StatusBar hidden style="light" />
        {!saved ? <View style={{ flex: 1, backgroundColor: NIGHT }} />
          : joined ? <Pad url={joined} id={saved.id} debug={saved.debug} onLeave={() => setJoined(null)} />
          : <Join initial={saved.addr} debug={saved.debug} onDebug={setDebug} onJoin={join} />}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
