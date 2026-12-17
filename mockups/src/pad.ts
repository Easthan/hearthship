// The phone controller for the lag test, held sideways: a floating stick for the left thumb,
// one big context button for the right, and Shout. It only sends thumbs; the PC runs the game.
import "@fontsource/fredoka/600.css";
import "@fontsource/im-fell-english-sc/400.css";
import { CREW, PadMsg, TvMsg, Who } from "./live/protocol";
import { Icon, ICONS, portrait } from "./three/icons";

const $ = (id: string) => document.getElementById(id)!;
const hot = import.meta.hot;
const params = new URLSearchParams(location.search);
const id = sessionStorage.getItem("hs-id") ?? Math.random().toString(36).slice(2, 10);
sessionStorage.setItem("hs-id", id);

// ------------------------------------------------------------------ haptics
// Android: the vibration API. iPhone (iOS 18+): Safari has no vibration API, but toggling a
// native switch control plays the system tick, so we toggle a hidden one.
function tick(ms = 12) {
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

// ------------------------------------------------------------------ sending
let seq = Date.now();
let sx = 0, sy = 0, btn = false, shout = 0;
let lastSend = 0, pending = 0;
const send = (m: PadMsg) => hot?.send("hs:pad", m);
function sendIn() {
  const now = performance.now();
  if (now - lastSend < 15) { if (!pending) pending = window.setTimeout(() => { pending = 0; sendIn(); }, 16); return; }
  lastSend = now;
  send({ k: "in", id, seq: seq++, sx: +sx.toFixed(3), sy: +sy.toFixed(3), btn, shout });
}
// Keep-alive, so the TV knows you're still here even with thumbs still.
setInterval(() => { if (joined && performance.now() - lastSend > (sx || sy || btn ? 100 : 1000)) sendIn(); }, 50);

// ------------------------------------------------------------------ delay readout
let n = 0, lastPong = 0;
const rtts: number[] = [];
const median = () => { const s = [...rtts].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
setInterval(() => {
  if (!joined) return;
  send({ k: "ping", id, n: n++, t0: performance.now(), rtt: median() });
  if (performance.now() - lastPong > 3000) $("lag").innerHTML = hot ? "looking for the TV…" : "needs the dev server";
}, 500);

// ------------------------------------------------------------------ what the TV tells us
let who: Who | null = null, icon: Icon | null = null, carry: Icon | null | undefined;
hot?.on("hs:tv", (m: TvMsg) => {
  if (m.to !== id) return;
  if (m.k === "pong") {
    lastPong = performance.now();
    rtts.push(lastPong - m.t0);
    if (rtts.length > 15) rtts.shift();
    $("lag").innerHTML = `delay <b>${Math.round(median())} ms</b> round trip`;
  } else if (m.k === "full") {
    $("full").classList.add("on");
  } else if (m.k === "state") {
    $("full").classList.remove("on");
    if (m.who && m.who !== who) {
      who = m.who;
      const c = CREW[who];
      $("pad").style.setProperty("--pc", `#${c.color.toString(16).padStart(6, "0")}`);
      $("me").innerHTML = portrait(c.color, c.acc);
      $("name").textContent = c.name;
    }
    if (m.icon !== icon) {
      icon = m.icon;
      $("btn").innerHTML = `<svg viewBox="-60 -60 120 120"><g class="cicon" transform="scale(1.25)">${ICONS[icon]}</g></svg>`;
    }
    if (m.carry !== carry) {
      carry = m.carry;
      $("holding").classList.toggle("on", !!carry);
      $("holding").innerHTML = carry ? `<svg viewBox="-34 -34 68 68"><g class="hicon" transform="scale(.85)">${ICONS[carry]}</g></svg>` : "";
      tick(20);
    }
  }
});
$("btn").innerHTML = `<svg viewBox="-60 -60 120 120"><g class="cicon" transform="scale(1.25)">${ICONS.hand}</g></svg>`;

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

const bigBtn = $("btn"), shoutBtn = $("shout");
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
const release = (e: PointerEvent) => {
  if (e.pointerId === stickId) { stickId = null; sx = 0; sy = 0; restStick(); sendIn(); }
  if (e.pointerId === btnId) { btnId = null; btn = false; bigBtn.classList.remove("down"); if (tickOnRelease) tick(); sendIn(); }
  if (e.pointerId === shoutId) { shoutId = null; shoutBtn.classList.remove("down"); if (tickOnRelease) tick(8); }
};
addEventListener("pointerup", release);
addEventListener("pointercancel", release);
// No rubber-banding, pinch zoom or text magnifier while you play.
document.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });
document.addEventListener("gesturestart", (e) => e.preventDefault());
document.addEventListener("contextmenu", (e) => e.preventDefault());

// ------------------------------------------------------------------ joining
let joined = false;
$("go").addEventListener("click", async () => {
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
