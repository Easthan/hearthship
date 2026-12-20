// The phone controller, held sideways: a floating stick for the left thumb, one big context
// button for the right, and Shout. It only sends thumbs; the PC runs the game.
//   pad.html         joins the game on the TV (game.html): your crew member's color and
//                    accessory, the button's icon for what you'd do now, what you're carrying, a
//                    small timer and gauge, buzzes, and a Ready button between stops.
//   pad.html?lag=1   the lag test (index.html's live mode), as before.
import "@fontsource/fredoka/600.css";
import "@fontsource/im-fell-english-sc/400.css";
import { CREW } from "./live/protocol";
import type { PadMsg as LagPad, TvMsg as LagTv, Who } from "./live/protocol";
import { ICONS, portrait } from "./three/icons";
import type { Icon } from "./three/icons";
import { PAD_CHANNEL, TV_CHANNEL } from "./game/net/protocol";
import type { Buzz, PadMsg as GamePad, TvMsg as GameTv } from "./game/net/protocol";
import { BUTTON_ICONS, portraitSvg, stationIcon } from "./game/ui/icons";

const $ = (id: string) => document.getElementById(id)!;
const hot = import.meta.hot;
const params = new URLSearchParams(location.search);
const LAG = params.has("lag");
/** The delay readout shows on the game pad only with ?debug=1 (players never need it). */
const DEBUG = params.has("debug");
const id = sessionStorage.getItem("hs-id") ?? Math.random().toString(36).slice(2, 10);
sessionStorage.setItem("hs-id", id);
document.body.classList.toggle("game", !LAG);
if (LAG) $("lag").textContent = "connecting…";

/** "The ship's full": eight crew in a row and a crossed-out ninth. */
const FULL_ICON = `<svg class="pict" viewBox="-130 -40 260 80">${Array.from({ length: 8 }, (_, i) =>
  `<g transform="translate(${-112 + i * 26} 6)"><path d="M-9 14 V-4 A9 10 0 0 1 9 -4 V14 Z" fill="#f6ecd2" opacity=".85"/></g>`).join("")}
  <g transform="translate(112 6)"><path d="M-9 14 V-4 A9 10 0 0 1 9 -4 V14 Z" fill="none" stroke="#f6ecd2" stroke-width="3" stroke-dasharray="4 3"/>
  <path d="M-15 -14 L15 20 M15 -14 L-15 20" stroke="#e2483c" stroke-width="5" stroke-linecap="round"/></g></svg>`;

// ------------------------------------------------------------------ haptics
// Android: the vibration API. iPhone (iOS 18+): Safari has no vibration API, but toggling a
// native switch control plays the system tick, so we toggle a hidden one.
function tick(ms: number | number[] = 12) {
  if (navigator.vibrate) { navigator.vibrate(ms); return; }
  const label = document.createElement("label");
  label.ariaHidden = "true";
  label.style.display = "none";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.setAttribute("switch", "");
  label.appendChild(input);
  document.head.appendChild(label);
  label.click();
  label.remove();
}
const tickOnRelease = params.get("tick") === "up"; // in case a press-down tick doesn't fire on some iPhones
const BUZZ: Record<Buzz, number | number[]> = { tick: 12, hit: 45, big: [70, 50, 90], buy: [20, 40, 20], jump: [30, 30, 120] };

// ------------------------------------------------------------------ sending
let seq = Date.now();
let sx = 0, sy = 0, btn = false, shout = 0, ready = 0, leave = 0;
let lastSend = 0, pending = 0;
const send = (m: LagPad | GamePad) => hot?.send(LAG ? "hs:pad" : PAD_CHANNEL, m);
function sendIn() {
  const now = performance.now();
  if (now - lastSend < 15) { if (!pending) pending = window.setTimeout(() => { pending = 0; sendIn(); }, 16); return; }
  lastSend = now;
  const base = { k: "in" as const, id, seq: seq++, sx: +sx.toFixed(3), sy: +sy.toFixed(3), btn, shout };
  send(LAG ? base : { ...base, ready, leave });
}
// Keep-alive, so the TV knows you're still here even with thumbs still.
setInterval(() => { if (joined && performance.now() - lastSend > (sx || sy || btn ? 100 : 1000)) sendIn(); }, 50);

// ------------------------------------------------------------------ delay readout
const NO_SIGNAL = `<svg class="nosig" viewBox="-20 -20 40 40"><path d="M-14 -2 A20 20 0 0 1 14 -2 M-8 5 A11 11 0 0 1 8 5" fill="none" stroke="#f6ecd2" stroke-width="3.5" stroke-linecap="round"/><circle cy="12" r="3" fill="#f6ecd2"/><path d="M-16 -16 L16 16" stroke="#e2483c" stroke-width="4" stroke-linecap="round"/></svg>`;
let n = 0, lastPong = 0;
const rtts: number[] = [];
const median = () => { const s = [...rtts].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
setInterval(() => {
  if (!joined) return;
  send({ k: "ping", id, n: n++, t0: performance.now(), rtt: median() });
  // Lost the TV: a pulsing "no signal" mark (the lag test still says it in words).
  if (performance.now() - lastPong > 3000) $("lag").innerHTML = LAG ? (hot ? "looking for the TV…" : "needs the dev server") : NO_SIGNAL;
}, 500);
function pong(t0: number) {
  lastPong = performance.now();
  rtts.push(lastPong - t0);
  if (rtts.length > 15) rtts.shift();
  $("lag").innerHTML = LAG ? `delay <b>${Math.round(median())} ms</b> round trip` : DEBUG ? `<b>${Math.round(median())}</b> ms` : "";
}

// ------------------------------------------------------------------ drawing the button
const R = 56, C = 2 * Math.PI * R;
let shown = "", holdK = 0;
function drawBtn(body: string) {
  if (body === shown) return;
  shown = body;
  $("btn").innerHTML = `<svg viewBox="-60 -60 120 120"><circle class="hold" r="${R}" stroke-dasharray="0 ${C}" transform="rotate(-90)"/><g class="cicon" transform="scale(1.25)">${body}</g></svg>`;
  setHold(holdK);
}
function setHold(k: number) {
  holdK = k;
  const c = $("btn").querySelector(".hold");
  c?.setAttribute("stroke-dasharray", `${C * Math.max(0, Math.min(1, k))} ${C}`);
  if (c) (c as SVGElement).style.opacity = k > 0.01 ? "1" : "0";
}
drawBtn(ICONS.hand);

// ------------------------------------------------------------------ what the TV tells us
// Lag test.
let who: Who | null = null, icon: Icon | null = null, carry: Icon | null | undefined;
function onLag(m: LagTv) {
  if (m.to !== id) return;
  if (m.k === "pong") pong(m.t0);
  else if (m.k === "full") $("full").classList.add("on");
  else if (m.k === "state") {
    $("full").classList.remove("on");
    if (m.who && m.who !== who) {
      who = m.who;
      const c = CREW[who];
      $("pad").style.setProperty("--pc", `#${c.color.toString(16).padStart(6, "0")}`);
      $("me").innerHTML = portrait(c.color, c.acc);
      $("name").textContent = c.name;
    }
    if (m.icon !== icon) { icon = m.icon; drawBtn(ICONS[icon]); }
    if (m.carry !== carry) {
      carry = m.carry;
      $("holding").classList.toggle("on", !!carry);
      $("holding").innerHTML = carry ? `<svg viewBox="-34 -34 68 68"><g class="hicon" transform="scale(.85)">${ICONS[carry]}</g></svg>` : "";
      tick(20);
    }
  }
}

// The game.
let me = "", gCarry: string | null | undefined, wasReady: boolean | null = null;
function onGame(m: GameTv) {
  if (m.k === "hello") { if (joined) sendIn(); return; }
  if (m.to !== id) return;
  if (m.k === "pong") { pong(m.t0); return; }
  if (m.k === "full") { $("full").classList.add("on"); return; }
  if (m.k === "buzz") { tick(BUZZ[m.kind]); return; }
  if (m.k !== "state") return;
  $("full").classList.remove("on");
  const hex = `#${m.color.toString(16).padStart(6, "0")}`;
  const looks = `${hex}/${m.acc}/${m.head}/${m.name}`;
  if (me !== looks) {
    me = looks;
    $("pad").style.setProperty("--pc", hex);
    $("me").innerHTML = portraitSvg(hex, m.acc, false, m.head);
    $("name").textContent = m.name ?? "";
  }
  const say = m.say ?? "";
  if ($("say").textContent !== say) $("say").textContent = say;
  document.body.classList.toggle("pick", !!m.pick);
  // At a station the big button always acts (a tap fires / gives a short burn); stepping off is
  // its own small button (critic v4 §9). (An older TV still says "leave": the badge, as before.)
  const body = BUTTON_ICONS[m.icon] ?? BUTTON_ICONS.hand;
  drawBtn(m.action === "leave" ? stationIcon(body) : body);
  stepOff.classList.toggle("on", !!m.canLeave);
  stepOff.style.display = m.canLeave ? "grid" : "none";
  setHold(m.hold);
  if (m.carry !== gCarry) {
    if (gCarry !== undefined) tick(20);
    gCarry = m.carry;
    $("holding").classList.toggle("on", !!m.carry);
    $("holding").innerHTML = m.carry ? `<svg viewBox="-60 -60 120 120"><g class="hicon">${BUTTON_ICONS[m.carry]}</g></svg>` : "";
  }
  // The Devourer's timer and the jump gauge, small, during a stop.
  $("mini").classList.toggle("on", m.timer !== null);
  if (m.timer !== null) {
    $("mtimer").style.background = `conic-gradient(#b07cff 0 ${m.timer * 360}deg, rgba(0,0,0,.5) 0)`;
    ($("mgauge").firstElementChild as HTMLElement).style.width = `${(m.gauge ?? 0) * 100}%`;
    $("mini").classList.toggle("full", m.full);
  }
  // Ready, between stops.
  $("ready").classList.toggle("on", m.ready !== null);
  $("ready").classList.toggle("ok", !!m.ready);
  if (m.ready !== wasReady && m.ready) tick([15, 30, 15]);
  wasReady = m.ready;
}
if (LAG) hot?.on("hs:tv", onLag);
else hot?.on(TV_CHANNEL, onGame);

// ------------------------------------------------------------------ thumbs
const RAD = 52;
const base = $("sbase"), knob = $("sknob"), zone = $("stickZone");
let stickId: number | null = null, ox = 0, oy = 0;
const restStick = () => {
  const r = zone.getBoundingClientRect();
  base.style.left = `${r.width * 0.42}px`;
  base.style.top = `${r.height * 0.62}px`;
  knob.style.transform = "";
  base.classList.remove("on");
};
restStick();
addEventListener("resize", restStick);

zone.addEventListener("pointerdown", (e) => {
  if (stickId !== null) return;
  stickId = e.pointerId;
  const r = zone.getBoundingClientRect();
  ox = e.clientX - r.left; oy = e.clientY - r.top;
  base.style.left = `${ox}px`; base.style.top = `${oy}px`;
  base.classList.add("on");
});
addEventListener("pointermove", (e) => {
  if (e.pointerId !== stickId) return;
  const r = zone.getBoundingClientRect();
  let dx = e.clientX - r.left - ox, dy = e.clientY - r.top - oy;
  const len = Math.hypot(dx, dy);
  if (len > RAD) {
    // The stick follows a thumb that wanders too far, so it never "runs out".
    ox += (dx / len) * (len - RAD); oy += (dy / len) * (len - RAD);
    base.style.left = `${ox}px`; base.style.top = `${oy}px`;
    dx = (dx / len) * RAD; dy = (dy / len) * RAD;
  }
  knob.style.transform = `translate(${dx}px, ${dy}px)`;
  sx = dx / RAD; sy = dy / RAD;
  sendIn();
});

// The small "step off" button (at a station only): leaving is a deliberate tap of its own, away
// from the big button, so tapping to shoot never walks you off the gun.
const stepOff = document.createElement("div");
stepOff.id = "stepoff";
stepOff.setAttribute("style", [
  "position:absolute", "right:calc(env(safe-area-inset-right) + 18px)", "bottom:calc(env(safe-area-inset-bottom) + 14px)",
  "width:68px", "height:52px", "border-radius:26px", "background:rgba(21,18,26,.9)", "border:2.5px solid rgba(246,236,210,.75)",
  "display:none", "place-items:center", "touch-action:none", "user-select:none", "-webkit-user-select:none", "z-index:5",
].join(";"));
stepOff.innerHTML = `<svg viewBox="-34 -34 68 68" style="width:34px;height:34px;pointer-events:none"><g fill="none" stroke="#f6ecd2" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" transform="scale(.9)">${BUTTON_ICONS.leave}</g></svg>`;
$("pad").appendChild(stepOff);
stepOff.addEventListener("pointerdown", () => {
  leave++;
  stepOff.style.background = "color-mix(in srgb, var(--pc) 60%, #15121a)";
  setTimeout(() => { stepOff.style.background = "rgba(21,18,26,.9)"; }, 120);
  tick(10);
  sendIn();
});

const bigBtn = $("btn"), shoutBtn = $("shout"), readyBtn = $("ready");
let btnId: number | null = null, shoutId: number | null = null;
bigBtn.addEventListener("pointerdown", (e) => {
  if (btnId !== null) return;
  btnId = e.pointerId;
  btn = true;
  bigBtn.classList.add("down");
  if (!tickOnRelease) tick();
  sendIn();
});
shoutBtn.addEventListener("pointerdown", (e) => {
  shoutId = e.pointerId;
  shout++;
  shoutBtn.classList.add("down");
  if (!tickOnRelease) tick(8);
  sendIn();
});
readyBtn.addEventListener("pointerdown", () => {
  ready++;
  readyBtn.classList.toggle("ok"); // the TV confirms a moment later
  tick(10);
  sendIn();
});
const release = (e: PointerEvent) => {
  if (e.pointerId === stickId) { stickId = null; sx = 0; sy = 0; restStick(); sendIn(); }
  if (e.pointerId === btnId) { btnId = null; btn = false; bigBtn.classList.remove("down"); if (tickOnRelease) tick(); sendIn(); }
  if (e.pointerId === shoutId) { shoutId = null; shoutBtn.classList.remove("down"); if (tickOnRelease) tick(8); }
};
addEventListener("pointerup", release);
addEventListener("pointercancel", release);
// No rubber-banding, pinch or double-tap zoom, text selection, magnifier or callouts while you
// play. iOS Safari ignores user-scalable=no and starts a selection on a long press, so the touch
// itself is cancelled: pointer events (which everything here uses) still arrive, clicks don't.
const quiet = (e: Event) => { if (e.cancelable) e.preventDefault(); };
for (const ev of ["touchstart", "touchmove", "touchend"]) document.addEventListener(ev, quiet, { passive: false });
for (const ev of ["gesturestart", "gesturechange", "contextmenu", "selectstart", "dblclick", "dragstart"]) document.addEventListener(ev, quiet);
document.addEventListener("selectionchange", () => { const sel = getSelection(); if (sel && !sel.isCollapsed) sel.removeAllRanges(); });

// ------------------------------------------------------------------ joining
let joined = false;
if (!LAG) $("full").innerHTML = `<div>${FULL_ICON}</div>`;
// pointerup, not click: touches are cancelled above, so iOS never makes a click from them.
$("go").addEventListener("pointerup", async () => {
  if (joined) return;
  tick(); // the first tick from a real tap also wakes up iPhone haptics
  joined = true;
  $("join").classList.remove("on");
  sendIn();
  // Android: go full screen and lock sideways. (iPhone Safari can't; the "turn" card covers it.)
  try {
    await document.documentElement.requestFullscreen?.({ navigationUI: "hide" });
    await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.("landscape");
  } catch { /* not supported here */ }
});
addEventListener("pagehide", () => send({ k: "bye", id }));
// Reviews: pad.html?auto=1 joins without the tap.
if (params.has("auto")) $("go").dispatchEvent(new PointerEvent("pointerup"));
