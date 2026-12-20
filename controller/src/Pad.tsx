// The controller, held sideways (design §4): a floating stick under the left thumb, one big
// context button under the right (its icon says what it will do, a ring fills while you hold),
// Shout in the top corner, your crew member and what you're holding in the middle, the Devourer
// timer and jump gauge small at the top, Ready between stops. All touches go through one
// react-native-gesture-handler surface, so every finger is tracked natively and nothing on
// screen can be selected, highlighted or zoomed.
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, AppState, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { GestureDetector, GestureStateManager, useManualGesture } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, Path, RadialGradient, Rect, Stop, SvgXml } from "react-native-svg";
import { FULL, INK, LOST_SHIP, NIGHT, NO_SIGNAL, PAPER, SHOUT, check, hex, lineIcon, mix, portrait, stationIcon } from "./art";
import { shortAddr } from "./address";
import * as feel from "./haptics";
import { Link } from "./link";
import type { LinkStatus } from "./link";
import type { PadState } from "./protocol";
import { Thumbs, geometry } from "./thumbs";
import type { Layout } from "./thumbs";
import { font } from "./fonts";

const BASE = 132, KNOB = 68;
const DEFAULT_COLOR = 0xff6fae;

export function Pad({ url, id, debug, onLeave }: { url: string; id: string; debug: boolean; onLeave: () => void }) {
  const win = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const layout: Layout = useMemo(() => ({
    w: win.width, h: win.height,
    top: insets.top, right: Math.max(insets.right, 8), bottom: insets.bottom, left: insets.left,
  }), [win.width, win.height, insets.top, insets.right, insets.bottom, insets.left]);
  const g = geometry(layout);

  const [st, setSt] = useState<PadState | null>(null);
  const [status, setStatus] = useState<LinkStatus>("connecting");
  const [rtt, setRtt] = useState(0);
  const [btnDown, setBtnDown] = useState(false);
  const [shoutDown, setShoutDown] = useState(false);
  const [readyFlash, setReadyFlash] = useState<boolean | null>(null);
  const [lost, setLost] = useState(false);

  // The stick moves without re-rendering anything: Animated values set straight from the touches.
  const stickPos = useRef(new Animated.ValueXY(g.stickRest)).current;
  const knob = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const stickOn = useRef(new Animated.Value(0)).current;

  // ------------------------------------------------------------ the line to the ship
  const link = useRef<Link | null>(null);
  const carry = useRef<string | null | undefined>(undefined);
  const wasReady = useRef<boolean | null>(null);
  useEffect(() => {
    let l: Link | null = null;
    const start = () => {
      l = new Link(url, id, {
        status: (s) => { setStatus(s); if (s === "full") feel.refused(); },
        rtt: setRtt,
        buzz: feel.buzz,
        state: (s) => {
          if (carry.current !== undefined && s.carry !== carry.current) (s.carry ? feel.grab : feel.drop)();
          carry.current = s.carry;
          if (s.ready && s.ready !== wasReady.current) feel.tap();
          wasReady.current = s.ready;
          setReadyFlash(null);
          setSt(s);
        },
      });
      link.current = l;
    };
    const stop = () => { thumbs.current?.cancelAll(); l?.close(); l = null; link.current = null; };
    start();
    // In the background iOS freezes the app: say goodbye (a bot minds your crew member) and come
    // back with the same id, which gets the same crew member back.
    const sub = AppState.addEventListener("change", (a) => {
      if (a === "active" && !l) start();
      else if (a !== "active" && l) stop();
    });
    return () => { sub.remove(); stop(); };
  }, [url, id]);

  // "Can't find the ship": only after a moment, so a blip never flashes it.
  useEffect(() => {
    if (status === "aboard" || status === "full") { setLost(false); return; }
    const t = setTimeout(() => setLost(true), 2500);
    return () => clearTimeout(t);
  }, [status]);

  // ------------------------------------------------------------ thumbs
  const thumbs = useRef<Thumbs | null>(null);
  if (!thumbs.current) {
    thumbs.current = new Thumbs(layout, {
      stick: (cx, cy, dx, dy, on) => {
        stickPos.setValue({ x: cx, y: cy });
        knob.setValue({ x: dx, y: dy });
        stickOn.setValue(on ? 1 : 0);
      },
      thumbs: (sx, sy, btn) => link.current?.thumbs(sx, sy, btn),
      btnDown: (d) => { setBtnDown(d); if (d) feel.press(); },
      shout: (d) => { setShoutDown(d); if (d) { feel.tap(); link.current?.tapShout(); } },
      ready: () => { feel.tap(); setReadyFlash((r) => !(r ?? wasReady.current ?? false)); link.current?.tapReady(); },
    });
  }
  useEffect(() => { thumbs.current?.setLayout(layout); }, [layout]);
  if (thumbs.current) thumbs.current.readyShown = st?.ready !== null && st?.ready !== undefined && !st.pick;

  const gesture = useManualGesture(useMemo(() => ({
    disableReanimated: true,
    runOnJS: true,
    onTouchesDown: (e) => {
      GestureStateManager.activate(e.handlerTag);
      for (const t of e.changedTouches) thumbs.current?.down(t.id, t.x, t.y);
    },
    onTouchesMove: (e) => { for (const t of e.changedTouches) thumbs.current?.move(t.id, t.x, t.y); },
    onTouchesUp: (e) => { for (const t of e.changedTouches) thumbs.current?.up(t.id); },
    onTouchesCancel: (e) => { for (const t of e.changedTouches) thumbs.current?.up(t.id); },
    onFinalize: () => thumbs.current?.cancelAll(),
  }), []));

  // ------------------------------------------------------------ drawing
  const pc = hex(st?.color ?? DEFAULT_COLOR);
  const icon = st?.icon ?? "hand";
  const hold = Math.max(0, Math.min(1, st?.hold ?? 0));
  const R = 56, C = 2 * Math.PI * R;
  const ready = readyFlash ?? st?.ready ?? null;
  const bs = g.btn.size;
  const portraitXml = useMemo(() => portrait(st?.color ?? DEFAULT_COLOR, st?.acc ?? "antenna", st?.head), [st?.color, st?.acc, st?.head]);
  // (An older TV says "leave" at a station: the step-off badge, as before. A newer one sends
  // canLeave: the big button always acts there, and stepping off is its own small button.)
  const leave = st?.action === "leave";
  const iconXml = useMemo(() => (leave ? stationIcon : lineIcon)(icon, PAPER, 6, 1.25), [icon, leave]);
  const stepOffXml = useMemo(() => lineIcon("leave", PAPER, 6, 0.9), []);
  const [stepDown, setStepDown] = useState(false);
  const carryXml = useMemo(() => (st?.carry ? lineIcon(st.carry, INK, 6) : null), [st?.carry]);
  const meH = win.height * 0.26, meW = win.height * 0.22, meTop = win.height * 0.14;

  return (
    <View style={styles.root}>
    <GestureDetector gesture={gesture}>
      <View style={StyleSheet.absoluteFill} collapsable={false}>
        {/* A soft glow of your color from below. */}
        <Svg style={StyleSheet.absoluteFill} width={win.width} height={win.height} pointerEvents="none">
          <Defs>
            <RadialGradient id="glow" cx="50%" cy="120%" rx="60%" ry="75%">
              <Stop offset="0" stopColor={pc} stopOpacity={0.2} />
              <Stop offset="1" stopColor={pc} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={win.width} height={win.height} fill="url(#glow)" />
        </Svg>

        {/* You, and what you're holding. */}
        <View pointerEvents="none" style={{ position: "absolute", left: win.width / 2 - meW / 2, top: meTop, width: meW, height: meH }}>
          <SvgXml xml={portraitXml} width="100%" height="100%" />
        </View>
        {st?.name ? (
          <Text pointerEvents="none" selectable={false} style={[styles.name, { left: win.width / 2 - 100, top: meTop + meH - 2 }]}>{st.name}</Text>
        ) : null}
        {st?.pick ? (
          // Choosing a character: what the stick does.
          <Text pointerEvents="none" selectable={false} style={[styles.how, { left: win.width / 2 - 120, bottom: insets.bottom + 18 }]}>
            {"◄ ► who you are\n▲ ▼ your color"}
          </Text>
        ) : (
          <View pointerEvents="none" style={[styles.holding, { left: win.width / 2 - 28, top: meTop + meH + (st?.name ? 28 : 8) },
            st?.carry ? styles.holdingOn : null]}>
            {carryXml ? <SvgXml xml={carryXml} width="100%" height="100%" /> : null}
          </View>
        )}

        {/* The Devourer's timer and the jump gauge, small, during a stop. */}
        {st && st.timer !== null ? (
          <View pointerEvents="none" style={[styles.mini, { top: insets.top + 10, left: win.width / 2 - 92 }]}>
            <Svg width={26} height={26} viewBox="-13 -13 26 26">
              <Circle r={11.5} fill="rgba(0,0,0,.5)" stroke="#e8dcc0" strokeWidth={2} />
              <Path d={pie(st.timer, 10)} fill="#b07cff" />
            </Svg>
            <View style={styles.gauge}>
              <View style={{ width: `${Math.round((st.gauge ?? 0) * 100)}%`, height: "100%",
                backgroundColor: st.full ? "#b8fbff" : "#5fd6e6" }} />
            </View>
          </View>
        ) : null}

        {/* The floating stick. */}
        <Animated.View pointerEvents="none" style={[styles.sbase, {
          opacity: stickOn.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }),
          transform: [{ translateX: Animated.subtract(stickPos.x, BASE / 2) }, { translateY: Animated.subtract(stickPos.y, BASE / 2) }],
        }]}>
          <Animated.View style={[styles.sknob, {
            backgroundColor: stickOn.interpolate({ inputRange: [0, 1], outputRange: ["rgba(232,220,192,0.16)", mix(pc, PAPER, 0.3)] }),
            borderColor: stickOn.interpolate({ inputRange: [0, 1], outputRange: ["rgba(232,220,192,0.35)", INK] }),
            transform: [{ translateX: knob.x }, { translateY: knob.y }],
          }]} />
        </Animated.View>

        {/* What the button does right now, in words, just above it. */}
        {st?.say ? (
          <Text pointerEvents="none" selectable={false} numberOfLines={1}
            style={[styles.say, { left: g.btn.x - 130, top: g.btn.y - bs / 2 - 36 }]}>{st.say}</Text>
        ) : null}

        {/* The big button. */}
        <View pointerEvents="none" style={{ position: "absolute", left: g.btn.x - bs / 2, top: g.btn.y - bs / 2, width: bs, height: bs + 8 }}>
          <View style={[styles.btnShadow, { width: bs, height: bs, borderRadius: bs / 2, top: btnDown ? 1 : 7, backgroundColor: mix(pc, "#000000", 0.55) }]} />
          <View style={[styles.btnFace, { width: bs, height: bs, borderRadius: bs / 2, top: btnDown ? 6 : 0,
            backgroundColor: btnDown ? mix(pc, PAPER, 0.12) : mix(pc, "#000000", 0.15) }]}>
            <Svg width={bs} height={bs} viewBox="-60 -60 120 120" style={StyleSheet.absoluteFill}>
              {hold > 0.01 ? (
                <Circle r={R - 2} fill="none" stroke={PAPER} strokeWidth={7} strokeLinecap="round"
                  strokeDasharray={`${C * hold} ${C}`} transform="rotate(-90)" />
              ) : null}
            </Svg>
            <SvgXml xml={iconXml} width={bs} height={bs} style={StyleSheet.absoluteFill} />
          </View>
        </View>

        {/* Shout. */}
        <View pointerEvents="none" style={[styles.shout, { left: g.shout.x - 26, top: g.shout.y - 26 },
          shoutDown ? { backgroundColor: mix(pc, NIGHT, 0.4) } : null]}>
          <SvgXml xml={SHOUT} width={30} height={30} />
        </View>

        {/* Ready, between stops. */}
        {ready !== null && !st?.pick ? (
          <View pointerEvents="none" style={[styles.ready, { left: g.ready.x - 48, top: g.ready.y - 28 }, ready ? styles.readyOk : null]}>
            <SvgXml xml={check(ready ? INK : PAPER)} width={40} height={40} />
          </View>
        ) : null}

        {debug ? (
          <Text pointerEvents="none" selectable={false} style={[styles.debug, { top: insets.top + 8, left: insets.left + 14 }]}>
            {status === "aboard" ? `${Math.round(rtt)} ms` : status}
          </Text>
        ) : null}
      </View>
    </GestureDetector>

      {/* Step off a station: a small button of its own (outside the touch surface, so it gets the
          tap), never the big one, so tapping to shoot never walks you off the gun. */}
      {st?.canLeave ? (
        <Pressable
          onPressIn={() => { feel.tap(); setStepDown(true); link.current?.tapLeave(); }}
          onPressOut={() => setStepDown(false)}
          hitSlop={10}
          style={[styles.stepOff, { right: insets.right + 18, bottom: insets.bottom + 14 }, stepDown ? { backgroundColor: mix(pc, NIGHT, 0.4) } : null]}>
          <SvgXml xml={stepOffXml} width={34} height={34} />
        </Pressable>
      ) : null}

      {/* Cards over the pad sit outside the touch surface, so their one button gets the tap. */}
        {/* The ship's full. */}
        {status === "full" ? (
          <View style={styles.over}>
            <SvgXml xml={FULL} width={300} height={92} />
            <Leave onLeave={onLeave} />
          </View>
        ) : null}

        {/* Can't find the ship. */}
        {lost && status !== "full" ? (
          <View style={styles.over}>
            <SvgXml xml={LOST_SHIP} width={200} height={125} />
            <View style={styles.lostRow}>
              <SvgXml xml={NO_SIGNAL} width={30} height={30} />
              <Text selectable={false} style={styles.lostAddr}>{shortAddr(url)}</Text>
            </View>
            <Text selectable={false} style={styles.lostHint}>
              {status === "noship"
                ? "The PC answers, but the game isn't open. Open game.html on the PC."
                : "Can't reach the PC. Is the game running (npm run dev), and is this phone on the same Wi-Fi?"}
            </Text>
            <Leave onLeave={onLeave} />
          </View>
        ) : null}
    </View>
  );
}

/** Back to the join screen (a different address). */
function Leave({ onLeave }: { onLeave: () => void }) {
  return (
    <Pressable onPress={onLeave} style={({ pressed }) => [styles.leave, pressed ? { opacity: 0.6 } : null]} hitSlop={12}>
      <Text selectable={false} style={styles.leaveText}>Change address</Text>
    </Pressable>
  );
}

/** A pie slice from 12 o'clock, clockwise, for the fraction k of a circle of radius r. */
function pie(k: number, r: number) {
  const f = Math.max(0, Math.min(1, k));
  if (f >= 0.999) return `M0 ${-r} A${r} ${r} 0 1 1 0 ${r} A${r} ${r} 0 1 1 0 ${-r} Z`;
  if (f <= 0.001) return "";
  const a = f * Math.PI * 2;
  return `M0 0 L0 ${-r} A${r} ${r} 0 ${f > 0.5 ? 1 : 0} 1 ${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)} Z`;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: NIGHT, overflow: "hidden" },
  sbase: { position: "absolute", left: 0, top: 0, width: BASE, height: BASE, borderRadius: BASE / 2, borderWidth: 3,
    borderColor: "rgba(232,220,192,0.5)", backgroundColor: "rgba(255,255,255,0.05)", alignItems: "center", justifyContent: "center" },
  sknob: { width: KNOB, height: KNOB, borderRadius: KNOB / 2, borderWidth: 3 },
  btnShadow: { position: "absolute", left: 0 },
  btnFace: { position: "absolute", left: 0, borderWidth: 4, borderColor: INK, overflow: "visible" },
  shout: { position: "absolute", width: 52, height: 52, borderRadius: 26, backgroundColor: "rgba(21,18,26,0.9)",
    borderWidth: 2.5, borderColor: "rgba(232,220,192,0.75)", alignItems: "center", justifyContent: "center" },
  ready: { position: "absolute", width: 96, height: 56, borderRadius: 28, backgroundColor: "rgba(21,18,26,0.9)",
    borderWidth: 3, borderColor: "rgba(232,220,192,0.7)", alignItems: "center", justifyContent: "center" },
  readyOk: { backgroundColor: "#63d97a", borderColor: INK },
  stepOff: { position: "absolute", width: 68, height: 52, borderRadius: 26, backgroundColor: "rgba(21,18,26,0.9)",
    borderWidth: 2.5, borderColor: "rgba(232,220,192,0.75)", alignItems: "center", justifyContent: "center" },
  holding: { position: "absolute", width: 56, height: 56, borderRadius: 14, borderWidth: 2.5, borderStyle: "dashed",
    borderColor: "rgba(232,220,192,0.22)" },
  holdingOn: { borderStyle: "solid", borderColor: INK, backgroundColor: PAPER },
  mini: { position: "absolute", width: 184, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10,
    paddingVertical: 6, paddingHorizontal: 12, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.35)" },
  gauge: { width: 130, height: 12, borderRadius: 6, borderWidth: 2, borderColor: "rgba(232,220,192,0.7)",
    backgroundColor: "rgba(0,0,0,0.5)", overflow: "hidden" },
  name: { position: "absolute", width: 200, textAlign: "center", color: PAPER, opacity: 0.9, fontSize: 19, fontFamily: font.body },
  how: { position: "absolute", width: 240, textAlign: "center", color: PAPER, opacity: 0.9, fontSize: 17, lineHeight: 25, fontFamily: font.body },
  say: { position: "absolute", width: 260, textAlign: "center", color: PAPER, fontSize: 21, fontFamily: font.body },
  debug: { position: "absolute", color: PAPER, opacity: 0.7, fontSize: 13, fontFamily: font.body },
  over: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: "rgba(21,18,26,0.94)", alignItems: "center", justifyContent: "center", padding: 24 },
  lostRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 6 },
  lostAddr: { color: PAPER, fontSize: 20, fontFamily: font.body },
  lostHint: { color: PAPER, opacity: 0.7, fontSize: 15, marginTop: 8, textAlign: "center", maxWidth: 460, fontFamily: font.body },
  leave: { marginTop: 18, paddingVertical: 10, paddingHorizontal: 22, borderRadius: 999, borderWidth: 2, borderColor: "rgba(232,220,192,0.5)" },
  leaveText: { color: PAPER, fontSize: 16, fontFamily: font.body },
});
