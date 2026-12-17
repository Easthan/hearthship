// Getting aboard: scan the code on the TV (or type the PC's address), then Join. The address is
// remembered for next time, and on first launch it's guessed from where Expo Go loaded the app.
import { CameraView, useCameraPermissions } from "expo-camera";
import type { BarcodeScanningResult } from "expo-camera";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SvgXml } from "react-native-svg";
import { INK, NIGHT, PAPER, SCAN, check } from "./art";
import { shortAddr, toWsUrl } from "./address";
import { font } from "./fonts";
import * as feel from "./haptics";

interface Props {
  initial: string;
  debug: boolean;
  onDebug: (on: boolean) => void;
  onJoin: (wsUrl: string) => void;
}

export function Join({ initial, debug, onDebug, onJoin }: Props) {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState(initial ? shortAddr(initial) : "");
  const [bad, setBad] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [perm, askPerm] = useCameraPermissions();
  const done = useRef(false);

  const join = (raw: string) => {
    const url = toWsUrl(raw);
    if (!url) { setBad(true); feel.refused(); return; }
    feel.press();
    onJoin(url);
  };

  const scan = async () => {
    feel.tap();
    const p = perm?.granted ? perm : await askPerm();
    if (!p.granted) { setBad(true); return; }
    done.current = false;
    setScanning(true);
  };
  const scanned = (r: BarcodeScanningResult) => {
    if (done.current) return;
    const url = toWsUrl(r.data);
    if (!url) return; // some other code: keep looking
    done.current = true;
    setScanning(false);
    setText(shortAddr(url));
    join(url);
  };

  if (scanning) {
    return (
      <View style={styles.root}>
        <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          onBarcodeScanned={scanned} />
        <View pointerEvents="none" style={styles.frame} />
        <Text selectable={false} style={[styles.scanHint, { top: insets.top + 16 }]}>Point at the code on the TV</Text>
        <Pressable onPress={() => setScanning(false)} hitSlop={12}
          style={({ pressed }) => [styles.small, styles.cancel, { bottom: insets.bottom + 18 }, pressed ? styles.pressed : null]}>
          <Text selectable={false} style={styles.smallText}>Cancel</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top + 14, paddingLeft: insets.left + 28, paddingRight: insets.right + 28 }]}>
      <Text selectable={false} style={styles.title}>Hearthship</Text>
      <View style={styles.row}>
        <View style={styles.col}>
          <Text selectable={false} style={styles.label}>The PC's address (on the TV)</Text>
          <TextInput
            value={text}
            onChangeText={(t) => { setText(t); setBad(false); }}
            onSubmitEditing={() => join(text)}
            placeholder="192.168.1.20"
            placeholderTextColor="rgba(246,236,210,0.3)"
            autoCapitalize="none" autoCorrect={false} spellCheck={false} keyboardType="url"
            returnKeyType="go" keyboardAppearance="dark" selectionColor="#ff6fae"
            style={[styles.input, bad ? styles.inputBad : null]}
          />
          <Text selectable={false} style={styles.hint}>Phone and PC on the same Wi-Fi.</Text>
        </View>
        <Pressable onPress={() => join(text)} style={({ pressed }) => [styles.go, pressed ? styles.pressed : null]}>
          <SvgXml xml={check(INK)} width={46} height={46} />
        </Pressable>
        <Pressable onPress={scan} style={({ pressed }) => [styles.scan, pressed ? styles.pressed : null]}>
          <SvgXml xml={SCAN} width={46} height={46} />
        </Pressable>
      </View>
      <Pressable onPress={() => onDebug(!debug)} hitSlop={10}
        style={({ pressed }) => [styles.small, styles.debug, { bottom: insets.bottom + 12, left: insets.left + 24 }, pressed ? styles.pressed : null]}>
        <Text selectable={false} style={[styles.smallText, { opacity: debug ? 1 : 0.5 }]}>{debug ? "Delay readout: on" : "Delay readout: off"}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: NIGHT },
  title: { color: PAPER, fontSize: 40, fontFamily: font.title, marginBottom: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 18 },
  col: { flex: 1, maxWidth: 420 },
  label: { color: PAPER, opacity: 0.75, fontSize: 15, marginBottom: 6, fontFamily: font.body },
  input: { color: PAPER, fontSize: 24, fontFamily: font.body, borderWidth: 2.5, borderColor: "rgba(232,220,192,0.5)", borderRadius: 14,
    paddingHorizontal: 16, paddingVertical: 10, backgroundColor: "rgba(255,255,255,0.04)" },
  inputBad: { borderColor: "#e2483c" },
  hint: { color: PAPER, opacity: 0.55, fontSize: 14, marginTop: 8, fontFamily: font.body },
  go: { width: 92, height: 92, borderRadius: 46, backgroundColor: "#ff6fae", borderWidth: 3, borderColor: INK,
    alignItems: "center", justifyContent: "center" },
  scan: { width: 92, height: 92, borderRadius: 46, backgroundColor: PAPER, borderWidth: 3, borderColor: INK,
    alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.7, transform: [{ translateY: 3 }] },
  small: { position: "absolute", paddingVertical: 8, paddingHorizontal: 16, borderRadius: 999, borderWidth: 2,
    borderColor: "rgba(232,220,192,0.4)", backgroundColor: "rgba(21,18,26,0.8)" },
  smallText: { color: PAPER, fontSize: 14, fontFamily: font.body },
  debug: {},
  cancel: { alignSelf: "center" },
  frame: { position: "absolute", alignSelf: "center", top: "18%", width: "34%", aspectRatio: 1, borderWidth: 4, borderColor: PAPER,
    borderRadius: 22, opacity: 0.8 },
  scanHint: { position: "absolute", alignSelf: "center", color: PAPER, fontSize: 18, fontFamily: font.body,
    backgroundColor: "rgba(21,18,26,0.7)", paddingHorizontal: 14, paddingVertical: 6, borderRadius: 12, overflow: "hidden" },
});
