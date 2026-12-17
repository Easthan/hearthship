// The sound test bench (sound.html): a button for every sound, the surge with a size slider,
// the loops with their controls, every voice, the music moods, a live bot game to hear it all
// together, and a level check that renders each sound offline and reports its peak.

import { makeTeam, teamInputs } from "../bots.ts";
import { enterNode, startRun } from "../sim/flow.ts";
import { CREW_COLORS, CREW_NAMES, newGame } from "../sim/state.ts";
import { step } from "../sim/step.ts";
import { T } from "../sim/tuning.ts";
import { POWER_KINDS } from "../sim/types.ts";
import type { GameState, MothAttack } from "../sim/types.ts";
import { CREW_VOICES, SPECIES_VOICES, babble, type Mood } from "./babble.ts";
import { Engine } from "./engine.ts";
import { GameAudio } from "./game-audio.ts";
import { Loop, breachLoop, devourerLoop, fireLoop, grabLoop, hearthLoop, holdLoop, leverLoop, raiderLoop, warnLoop, windLoop } from "./loops.ts";
import { Music, type MusicMood } from "./music.ts";
import { Sfx, surgeSize } from "./sfx.ts";

const audio = new GameAudio();
audio.unlockOn(window);
const sfx = audio.sfx!, eng = audio.eng!, loops = audio.loops!, music = audio.music!;

// ------------------------------------------------------------------ page scaffolding

const app = document.getElementById("app")!;
function el(tag: "input", props?: Record<string, unknown>, kids?: (Node | string)[]): HTMLInputElement;
function el(tag: "select", props?: Record<string, unknown>, kids?: (Node | string)[]): HTMLSelectElement;
function el(tag: string, props?: Record<string, unknown>, kids?: (Node | string)[]): HTMLElement;
function el(tag: string, props: Record<string, unknown> = {}, kids: (Node | string)[] = []): HTMLElement {
  const n = document.createElement(tag);
  Object.assign(n, props);
  for (const k of kids) n.append(k);
  return n;
}
function section(title: string, note = "") {
  const box = el("section", {}, [el("h2", { textContent: title })]);
  if (note) box.append(el("p", { className: "note", textContent: note }));
  const row = el("div", { className: "row" });
  box.append(row);
  app.append(box);
  return row;
}
function button(row: HTMLElement, label: string, fn: () => void, cls = "") {
  const b = el("button", { textContent: label, className: cls });
  b.addEventListener("click", () => { audio.unlock(); fn(); });
  row.append(b);
  return b;
}
function slider(row: HTMLElement, label: string, min: number, max: number, value: number, stepv: number, on: (v: number) => void, fmt = (v: number) => v.toFixed(2)) {
  const out = el("span", { className: "val", textContent: fmt(value) });
  const input = el("input", { type: "range", min: String(min), max: String(max), step: String(stepv), value: String(value) });
  input.addEventListener("input", () => { const v = Number(input.value); out.textContent = fmt(v); on(v); });
  row.append(el("label", { className: "slider" }, [label, input, out]));
  on(value);
  return input;
}
function toggle(row: HTMLElement, label: string, on: (v: boolean) => void) {
  const input = el("input", { type: "checkbox" });
  input.addEventListener("change", () => { audio.unlock(); on(input.checked); });
  row.append(el("label", { className: "toggle" }, [input, label]));
  return input;
}

// ------------------------------------------------------------------ the one-shot catalogue

type Play = (x: Sfx, e: Engine) => void;
interface Entry { group: string; name: string; play: Play; dur: number }

let surgeTotal = 120, surgeKinds = 3, surgeParts = 3, surgeTarget = 390;

/** A whole surge as the game plays it: sweep, a ding per part as it passes, then the gauge leap. */
const fullSurge: Play = (x) => {
  x.surge(surgeTotal, surgeKinds);
  const size = surgeSize(surgeTotal);
  const slots = [0.13, 0.43, 0.62, 0.68];
  for (let i = 0; i < surgeParts; i++) setTimeout(() => x.partDing(i + 1, size, i !== 1 || surgeParts < 3), slots[i] * T.surgeDur * 1000);
  setTimeout(() => x.gaugeLeap(surgeTotal, surgeTotal / surgeTarget), T.surgeDur * 1000);
};

const ATTACKS: MothAttack[] = ["gust", "lunge", "dust", "larvae", "grab"];
const MOODS: Mood[] = ["plain", "happy", "grumpy", "question", "shout", "sleepy"];
const SPECIES = ["Plobbit", "Zirra", "Mmkt", "Oolo", "Fennik", "Quib"];

const ENTRIES: Entry[] = [
  ...POWER_KINDS.map((k): Entry => ({ group: "Power beads landing in the Core", name: k, play: (x) => x.bead(k, 0), dur: 1.5 })),
  { group: "Power beads landing in the Core", name: "fill the Core (12)", play: (x) => { for (let i = 0; i < 12; i++) setTimeout(() => x.bead(POWER_KINDS[i % 7], i), i * 180); }, dur: 3.5 },
  { group: "Surge", name: "surge sweep only", play: (x) => x.surge(surgeTotal, surgeKinds), dur: 4 },
  { group: "Surge", name: "part ding (active)", play: (x) => x.partDing(1, surgeSize(surgeTotal), true), dur: 1.2 },
  { group: "Surge", name: "part ding (idle)", play: (x) => x.partDing(1, surgeSize(surgeTotal), false), dur: 1.2 },
  { group: "Surge", name: "gauge leap", play: (x) => x.gaugeLeap(surgeTotal, surgeTotal / surgeTarget), dur: 2 },
  { group: "Surge", name: "gauge full", play: (x) => x.gaugeFull(), dur: 2.5 },
  { group: "Surge", name: "Lance (boss)", play: (x) => x.lance(surgeTotal, false), dur: 2 },
  { group: "Surge", name: "Lance, eyes open x2", play: (x) => x.lance(surgeTotal * 2, true), dur: 2 },
  { group: "Jump", name: "jump", play: (x) => x.jump(0.2), dur: 3.5 },
  { group: "Jump", name: "Devourer bite", play: (x) => x.bite(20), dur: 2 },
  { group: "Jump", name: "launch (wreck starts)", play: (x) => x.launch(), dur: 3.2 },
  { group: "Guns and hits", name: "gun shot", play: (x) => x.shot(0), dur: 0.4 },
  { group: "Guns and hits", name: "enemy shot", play: (x) => x.enemyShot(0.5), dur: 0.5 },
  { group: "Guns and hits", name: "raider aims (tell)", play: (x) => x.aim(0.4), dur: 1 },
  { group: "Guns and hits", name: "enemy hit", play: (x) => x.enemyHit(0.3), dur: 0.3 },
  { group: "Guns and hits", name: "raider explodes", play: (x) => x.kill("raider", 0.3), dur: 1.6 },
  { group: "Guns and hits", name: "rock crumbles", play: (x) => x.kill("rock", -0.3), dur: 1 },
  { group: "Guns and hits", name: "leech pops", play: (x) => x.kill("leech", 0), dur: 0.5 },
  { group: "Guns and hits", name: "hull hit (small)", play: (x) => x.hullHit(2, 0), dur: 1.2 },
  { group: "Guns and hits", name: "hull hit (big)", play: (x) => x.hullHit(6, 0), dur: 1.2 },
  { group: "Guns and hits", name: "shield blocks", play: (x) => x.shieldBlock(0), dur: 1.2 },
  { group: "Guns and hits", name: "near miss", play: (x) => x.dodge(0.3, false), dur: 0.7 },
  { group: "Guns and hits", name: "close shave", play: (x) => x.dodge(-0.3, true), dur: 0.7 },
  { group: "Guns and hits", name: "leech latches", play: (x) => x.latch(-0.4), dur: 0.6 },
  { group: "Guns and hits", name: "gnaw (chew)", play: (x) => x.gnaw(-0.4), dur: 0.4 },
  { group: "Guns and hits", name: "gnaw (bite through)", play: (x) => x.gnaw(-0.4, true), dur: 0.4 },
  { group: "Trouble inside", name: "fire starts", play: (x) => x.fireStarted(0), dur: 1 },
  { group: "Trouble inside", name: "fire spreads", play: (x) => x.fireStarted(0.2, true), dur: 1 },
  { group: "Trouble inside", name: "breach opens", play: (x) => x.breachOpened(-0.2), dur: 1.2 },
  { group: "Trouble inside", name: "short (zap)", play: (x) => x.zap(0, 1), dur: 0.6 },
  { group: "Trouble inside", name: "short fizz", play: (x) => x.zap(0, 0.3), dur: 0.5 },
  { group: "Trouble inside", name: "fire out", play: (x) => x.repaired("fire", 0), dur: 1 },
  { group: "Trouble inside", name: "breach welded", play: (x) => x.repaired("breach", 0), dur: 1 },
  { group: "Trouble inside", name: "short fixed", play: (x) => x.repaired("short", 0), dur: 1 },
  { group: "Trouble inside", name: "patch plate on", play: (x) => x.plated(0), dur: 0.8 },
  { group: "Trouble inside", name: "cell goes dark", play: (x) => x.cellDark(), dur: 1.4 },
  { group: "Trouble inside", name: "hull creak", play: (x) => x.creak(1), dur: 1.4 },
  { group: "Trouble inside", name: "heartbeat (last 15 s)", play: (x) => x.heartbeat(0.7), dur: 0.8 },
  { group: "Hands and things", name: "pick up", play: (x) => x.pickup(0), dur: 0.2 },
  { group: "Hands and things", name: "drop", play: (x) => x.drop(0), dur: 0.2 },
  { group: "Hands and things", name: "ammo loaded", play: (x) => x.loaded(0.3), dur: 0.5 },
  { group: "Hands and things", name: "take station", play: (x) => x.seat(true, 0), dur: 0.2 },
  { group: "Hands and things", name: "leave station", play: (x) => x.seat(false, 0), dur: 0.2 },
  { group: "Hands and things", name: "crank click", play: (x) => { for (let i = 0; i < 12; i++) setTimeout(() => x.crankClick(i / 11, -0.3), i * 110); }, dur: 1.5 },
  { group: "Hands and things", name: "cell plugged in", play: (x) => x.cellMoved(true, 0), dur: 0.7 },
  { group: "Hands and things", name: "cell pulled", play: (x) => x.cellMoved(false, 0), dur: 0.7 },
  { group: "Hands and things", name: "docked", play: (x) => x.docked(), dur: 1.2 },
  { group: "Hands and things", name: "hatch opens", play: (x) => x.hatchOpened(), dur: 1.2 },
  { group: "Hands and things", name: "crate cracked", play: (x) => x.crateCracked(1, 0.3), dur: 1 },
  { group: "Hands and things", name: "tip", play: (x) => x.tip(2), dur: 1 },
  ...ATTACKS.map((a): Entry => ({ group: "Lantern Moth: tells (2 s before)", name: `${a} tell`, play: (x) => x.mothTell(a, a === "dust" ? 1.5 : 2), dur: 2.8 })),
  ...ATTACKS.map((a): Entry => ({ group: "Lantern Moth: attacks", name: a, play: (x) => x.mothAttack(a, false), dur: 1.8 })),
  { group: "Lantern Moth: attacks", name: "gust countered", play: (x) => x.mothAttack("gust", true), dur: 1.8 },
  { group: "Lantern Moth: attacks", name: "wing beat", play: (x) => x.wing(0.8, -0.4), dur: 0.7 },
  { group: "Lantern Moth: attacks", name: "eyes open", play: (x) => x.eyesOpen(), dur: 1.5 },
  { group: "Lantern Moth: attacks", name: "phase change", play: (x) => x.mothPhase(2), dur: 3.8 },
  { group: "Lantern Moth: attacks", name: "cut free", play: (x) => x.grabFree(), dur: 1.8 },
  { group: "Shop, fork, arrival", name: "pointer tick", play: (x) => x.tick(0), dur: 0.2 },
  { group: "Shop, fork, arrival", name: "can't buy", play: (x) => x.nope(), dur: 0.5 },
  { group: "Shop, fork, arrival", name: "buy part", play: (x) => x.buy(true), dur: 1.8 },
  { group: "Shop, fork, arrival", name: "buy repair", play: (x) => x.buy(false), dur: 1.8 },
  { group: "Shop, fork, arrival", name: "part sold", play: (x) => x.sold(), dur: 1 },
  { group: "Shop, fork, arrival", name: "ready", play: (x) => x.ready(0), dur: 1 },
  { group: "Shop, fork, arrival", name: "countdown tick", play: (x) => x.countdown(false), dur: 0.6 },
  { group: "Shop, fork, arrival", name: "lane chosen", play: (x) => x.lane(), dur: 1.6 },
  ...(["combat", "hazard", "ferry", "port", "boss"] as const).map((k): Entry => ({ group: "Shop, fork, arrival", name: `arrive: ${k}`, play: (x) => x.arrive(k), dur: k === "boss" ? 4.2 : 2.7 })),
  { group: "Endings", name: "won", play: (x) => x.won(), dur: 6.2 },
  { group: "Endings", name: "lost", play: (x) => x.lost(), dur: 6.2 },
  ...CREW_VOICES.map((v, i): Entry => ({ group: "Crew Shout", name: CREW_NAMES[i], play: (_x, e) => { babble(e, v, { mood: "shout", key: "shout" }); }, dur: 1 })),
  ...SPECIES_VOICES.map((v, i): Entry => ({ group: "Passengers", name: SPECIES[i], play: (_x, e) => { babble(e, v, { mood: "plain", key: "pbabble" }); }, dur: 1.4 })),
];

// ------------------------------------------------------------------ build the page

const top = section("Volume", "Click anything to turn sound on. Headphones or TV speakers both fine.");
let vm = 0.8, vmu = 0.6, vs = 1;
slider(top, "master", 0, 1, vm, 0.01, (v) => { vm = v; audio.setVolume(vm, vmu, vs); });
slider(top, "music", 0, 1, vmu, 0.01, (v) => { vmu = v; audio.setVolume(vm, vmu, vs); });
slider(top, "sfx", 0, 1, vs, 0.01, (v) => { vs = v; audio.setVolume(vm, vmu, vs); });
toggle(top, "less spooky", (v) => audio.setLessSpooky(v));

const surgeRow = section("The surge (the Balatro moment)", "Sweep up the line, a ding for each part it passes (the second is idle and dim), then the jump gauge leaps.");
slider(surgeRow, "surge size", Math.log(8), Math.log(2000), Math.log(surgeTotal), 0.01, (v) => { surgeTotal = Math.round(Math.exp(v)); }, (v) => String(Math.round(Math.exp(v))));
slider(surgeRow, "kinds", 1, 7, surgeKinds, 1, (v) => { surgeKinds = v; }, (v) => String(v));
slider(surgeRow, "parts", 0, 4, surgeParts, 1, (v) => { surgeParts = v; }, (v) => String(v));
slider(surgeRow, "jump target", 100, 1500, surgeTarget, 10, (v) => { surgeTarget = v; }, (v) => String(v));
button(surgeRow, "Play whole surge", () => fullSurge(sfx, eng), "big");

const groups = new Map<string, HTMLElement>();
for (const en of ENTRIES) {
  let row = groups.get(en.group);
  if (!row) { row = section(en.group); groups.set(en.group, row); }
  button(row, en.name, () => en.play(sfx, eng));
}

// Voices with moods.
const voiceRow = section("Voices with moods", "Pick a voice and a mood.");
let voiceIdx = 0, mood: Mood = "happy";
const sel = el("select");
CREW_VOICES.forEach((_v, i) => sel.append(el("option", { value: `c${i}`, textContent: `crew: ${CREW_NAMES[i]}` })));
SPECIES_VOICES.forEach((_v, i) => sel.append(el("option", { value: `s${i}`, textContent: `alien: ${SPECIES[i]}` })));
sel.addEventListener("change", () => { voiceIdx = sel.selectedIndex; });
voiceRow.append(sel);
for (const m of MOODS) button(voiceRow, m, () => {
  mood = m;
  const v = voiceIdx < 8 ? CREW_VOICES[voiceIdx] : SPECIES_VOICES[voiceIdx - 8];
  babble(eng, v, { mood });
});

// Loops: driven by this page while the live game is off.
const loopRow = section("Loops", "These run while their condition holds in the game. Here you drive them by hand.");
const L = { fires: 0, breaches: 0, devourer: false, devLeft: 60, lever: false, pull: 0, raiders: 0, crank: false, wings: false, grab: false, cut: 0, fork: false, nose: 0, hold: false, hum: false };
slider(loopRow, "fires", 0, 7, 0, 1, (v) => { L.fires = v; }, (v) => String(v));
slider(loopRow, "breaches", 0, 4, 0, 1, (v) => { L.breaches = v; }, (v) => String(v));
toggle(loopRow, "Devourer", (v) => { L.devourer = v; });
slider(loopRow, "Devourer seconds left (of 100)", 0, 100, 60, 1, (v) => { L.devLeft = v; }, (v) => String(v));
toggle(loopRow, "lever ready hum", (v) => { L.lever = v; });
slider(loopRow, "lever pull", 0, 1, 0, 0.01, (v) => { L.pull = v; });
slider(loopRow, "raiders", 0, 4, 0, 1, (v) => { L.raiders = v; }, (v) => String(v));
toggle(loopRow, "cranking", (v) => { L.crank = v; });
toggle(loopRow, "moth wings", (v) => { L.wings = v; });
toggle(loopRow, "moth grab", (v) => { L.grab = v; });
slider(loopRow, "cutting free", 0, 1, 0, 0.01, (v) => { L.cut = v; });
toggle(loopRow, "fork wind", (v) => { L.fork = v; });
slider(loopRow, "fork nose", -0.9, 0.9, 0, 0.01, (v) => { L.nose = v; });
toggle(loopRow, "ship hum", (v) => { L.hum = v; });
const holdBtn = el("button", { textContent: "hold to buy (press and hold)", className: "big" });
let holdT = -1;
holdBtn.addEventListener("pointerdown", () => { audio.unlock(); holdT = 0; });
const endHold = () => { if (holdT >= 0 && holdT < T.buyHold) sfx.nope(); holdT = -1; };
holdBtn.addEventListener("pointerup", endHold);
holdBtn.addEventListener("pointerleave", endHold);
loopRow.append(holdBtn);

// Music.
const musicRow = section("Music", "Quiet and generative: a new walk every time. The Devourer slider thins it.");
const moods: MusicMood[] = ["none", "lobby", "stop", "shop", "port", "fork", "boss"];
for (const m of moods) button(musicRow, m, () => { liveStop(); music.setMood(m); });
let manualThin = 0;
slider(musicRow, "Devourer near (thins the music)", 0, 1, 0, 0.01, (v) => { manualThin = v; });

// Live bot game.
const liveRow = section("Live bot game", "Three bots play the real game (the sim) and GameAudio plays it, exactly as the TV page will. They shout now and then.");
const status = el("div", { className: "status", textContent: "not running" });
let game: GameState | null = null;
let team: ReturnType<typeof makeTeam> | null = null;
let speed = 1;
function liveStart(boss = false) {
  const seed = 1 + Math.floor(Math.random() * 9999);
  const s = newGame({ seed, crew: [0, 1, 2].map((i) => ({ name: CREW_NAMES[i], color: CREW_COLORS[i], control: "bot" as const, botLevel: "normal" as const })) });
  startRun(s);
  if (boss) { const b = s.map.nodes.find((n) => n.kind === "boss")!; enterNode(s, b.id); }
  game = s;
  team = makeTeam(s, seed);
}
function liveStop() { game = null; team = null; status.textContent = "not running"; }
button(liveRow, "Start a run", () => liveStart(false), "big");
button(liveRow, "Start at the boss", () => liveStart(true));
button(liveRow, "Stop", liveStop);
slider(liveRow, "speed", 1, 4, 1, 1, (v) => { speed = v; }, (v) => `x${v}`);
liveRow.append(status);

// Level check.
const levelRow = section("Level check", "Renders each sound offline with no compressor or limiter and reports its peak. Anything near 0 dBFS would clip on its own.");
const table = el("table", { className: "levels" });
button(levelRow, "Measure every sound", () => { void measureAll(); }, "big");
levelRow.append(table);

// ------------------------------------------------------------------ the frame loop

let last = performance.now(), acc = 0, crankT = 0, wingT = 0, heartT = 0;
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (game && team) {
    acc += dt * speed;
    let n = 0;
    while (acc >= T.dt && n < 8) { acc -= T.dt; n++; liveTick(); }
    const s = game;
    status.textContent = `${s.phase}${s.stop ? ` (${s.stop.kind})` : ""}  ·  Devourer ${s.devourer.timeLeft.toFixed(0)} s  ·  gauge ${Math.round(s.jump.gauge)}/${Math.round(s.jump.target)}  ·  hull ${s.ship.hull.toFixed(0)}  ·  voices ${eng.activeVoices()}`;
    if (s.phase === "won" || s.phase === "lost") status.textContent += "  ·  run over";
  } else {
    driveLoops(dt);
    music.setThin(manualThin);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/** One sim step of the live game, then its sounds. */
function liveTick() {
  if (!game || !team) return;
  const inputs = teamInputs(game, team);
  for (let i = 0; i < game.crew.length; i++) if (inputs[i] && Math.random() < 0.0015) inputs[i] = { ...inputs[i], shout: true };
  step(game, inputs);
  audio.frame(game, T.dt);
}

/** Step the live game by hand (the browser pane doesn't animate while hidden). Returns the
 *  event types seen, for checking. */
function runTicks(n: number) {
  const seen: Record<string, number> = {};
  for (let i = 0; i < n && game; i++) {
    liveTick();
    for (const ev of game.events) seen[ev.type] = (seen[ev.type] ?? 0) + 1;
  }
  return { seen, phase: game?.phase, voices: eng.activeVoices(), mood: music.current };
}

function driveLoops(dt: number) {
  const lo = loops, spook = sfx.lessSpooky ? 0.55 : 1;
  lo.fire.update(L.fires ? 0.35 * Math.sqrt(L.fires / 3) : 0, dt, L.fires / 6);
  lo.breach.update(L.breaches ? 0.22 * Math.min(1.6, Math.sqrt(L.breaches)) : 0, dt, L.breaches / 4);
  const near = 1 - L.devLeft / 100;
  lo.devourer.update(L.devourer ? spook * (0.05 + 0.17 * near * near) : 0, dt, near);
  const warn = L.devourer && L.devLeft < 15 && L.devLeft > 0 ? 1 - L.devLeft / 15 : 0;
  lo.warn.update(spook * 0.35 * warn, dt, warn);
  lo.lever.update(L.lever ? 0.15 : 0, dt, L.pull, -0.1);
  lo.raider.update(L.raiders ? 0.16 * Math.min(1.5, Math.sqrt(L.raiders)) * 0.8 : 0, dt, L.raiders / 4, 0.4);
  lo.grab.update(L.grab ? 0.2 * spook : 0, dt, L.cut);
  lo.wind.update(L.fork ? 0.05 + 0.35 * Math.min(1, Math.abs(L.nose)) : 0, dt, (L.nose + 0.9) / 1.8, L.nose * 0.8);
  lo.hearth.update(L.hum ? 0.06 : 0, dt, 0);
  // The hold-to-buy button.
  if (holdT >= 0) {
    holdT += dt;
    if (holdT >= T.buyHold) { sfx.buy(true); holdT = -1; }
  }
  lo.hold[0].update(holdT >= 0 ? 0.12 : 0, dt, Math.max(0, holdT) / T.buyHold);
  // Clicks and beats.
  if (L.crank) { crankT -= dt; if (crankT <= 0) { crankT = 0.11; sfx.crankClick(Math.random(), -0.3); } }
  if (L.wings) { wingT -= dt; if (wingT <= 0) { wingT = 0.8; sfx.wing(0.7, -0.3); } }
  if (L.devourer && warn > 0) { heartT -= dt; if (heartT <= 0) { heartT = 1.05 - 0.45 * warn; sfx.heartbeat(warn); } }
}

// ------------------------------------------------------------------ offline level check

type LoopMaker = ConstructorParameters<typeof Loop>[1];
const LOOP_CHECKS: [string, LoopMaker, number, number][] = [
  ["loop: fires x7", fireLoop, 0.35 * Math.sqrt(7 / 3), 1],
  ["loop: breaches x4", breachLoop, 0.22 * 1.6, 1],
  ["loop: Devourer (close)", devourerLoop, 0.22, 1],
  ["loop: warning swell", warnLoop, 0.35, 1],
  ["loop: lever hum", leverLoop, 0.15, 0.5],
  ["loop: raiders x4", raiderLoop, 0.16 * 1.5, 1],
  ["loop: moth grab + cutter", grabLoop, 0.2, 0.5],
  ["loop: fork wind", windLoop, 0.4, 0.5],
  ["loop: hold to buy", holdLoop, 0.12, 0.8],
  ["loop: ship hum", hearthLoop, 0.06, 1],
];

async function render(dur: number, fn: (x: Sfx, e: Engine) => void) {
  const sr = 44100;
  const off = new OfflineAudioContext(2, Math.ceil(sr * dur), sr);
  const e = new Engine(off, { bare: true });
  e.setVolumes(1, 1, 1);
  const x = new Sfx(e);
  fn(x, e);
  const buf = await off.startRendering();
  let peak = 0, sum = 0, nan = false;
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < d.length; i++) {
      const v = d[i];
      if (Number.isNaN(v)) { nan = true; continue; }
      const a = Math.abs(v);
      if (a > peak) peak = a;
      sum += v * v;
    }
  }
  const rms = Math.sqrt(sum / (buf.length * 2));
  return { peak, rms, nan };
}

const db = (v: number) => (v <= 0 ? "-inf" : (20 * Math.log10(v)).toFixed(1));

export interface LevelRow { name: string; peakDb: string; rmsDb: string; nan: boolean }

async function measureAll(): Promise<LevelRow[]> {
  table.textContent = "";
  table.append(el("tr", {}, [el("th", { textContent: "sound" }), el("th", { textContent: "peak dBFS" }), el("th", { textContent: "RMS dB" })]));
  const rows: LevelRow[] = [];
  const add = (name: string, r: { peak: number; rms: number; nan: boolean }) => {
    const row: LevelRow = { name, peakDb: db(r.peak), rmsDb: db(r.rms), nan: r.nan };
    rows.push(row);
    const tr = el("tr", { className: r.nan || r.peak > 0.89 ? "bad" : r.peak < 0.01 ? "quiet" : "" },
      [el("td", { textContent: name }), el("td", { textContent: row.peakDb + (r.nan ? " NaN!" : "") }), el("td", { textContent: row.rmsDb })]);
    table.append(tr);
  };
  for (const en of ENTRIES) {
    // Entries that use setTimeout can't render offline; play their first part only.
    add(en.name, await render(en.dur, en.play));
  }
  // The whole surge, offline (dings and leap scheduled by delay instead of timers).
  add("whole surge (biggest)", await render(5, (x) => {
    x.surge(2000, 7);
    for (let i = 0; i < 4; i++) x.partDing(i + 1, 1, true);
    x.gaugeLeap(2000, 1);
  }));
  for (const [name, mk, level, p] of LOOP_CHECKS) {
    add(name, await render(3, (_x, e) => { const l = new Loop(e, mk, e.sfx, 0.01); l.update(level, 0.016, p); }));
  }
  for (const m of ["stop", "boss", "shop", "port", "lobby"] as MusicMood[]) {
    add(`music: ${m}`, await render(12, (_x, e) => { const mu = new Music(e); mu.setMood(m); mu.scheduleUntil(11); }));
  }
  (window as unknown as { levels: LevelRow[] }).levels = rows;
  return rows;
}

// For automated checks from a console: `await hsSound.measureAll()`.
(window as unknown as { hsSound: unknown }).hsSound = { audio, measureAll, ENTRIES, liveStart, liveStop, runTicks };
