// The host page (game.html): runs on the PC and is shown on the TV. Runs the rules at a fixed
// 60 Hz (an accumulator, independent of the render rate), fills empty crew slots with bots,
// takes phones' thumbs through the dev-server relay, plays the sound, and draws the state with
// the inked-storybook renderer at 1920x1080 scaled to fit.
//
// URL:   game.html                     the title, then the character select; phones join there
//        &intro=0                      skip the title and the story
//        ?bots=4                       four bots play a whole run by themselves (no phones needed)
//        &level=easy|normal|hard       their skill        &seed=7     a fixed run
//        &at=build|system1|break|system2|port|boss|moth|fork|won|lost   start straight there
//        &speed=2                      run the game faster     &shake=0   no screen shake
//        &helpers=0                    no helper trails on the floor    &tips=0   no tips
//        &labels=1                     name labels for bots too (to look at them)
//        &people=1                     stand-ins drawn as people, not robots (to look at them)
// Hooks: window.hs.step(seconds)       advance the game by hand and draw one frame (the built-in
//                                      browser pane doesn't animate while it's hidden); after
//                                      that the page holds still until hs.play()
//        window.hs.state               the game state         hs.at("boss")  jump to a phase
//        hs.crop(x, y, w)              magnify part of the stage            hs.restart(seed)
// Keys:  in the character select B adds a bot, Backspace removes one; arrows/WASD + Space (+ E to shout,
//        R ready, Q to step off a station) let someone at the PC play too.
// Pads:  game controllers join like phones (net/gamepads.ts); the controller app joins through the
//        dev server's /hs-ws bridge (vite.config.ts) and looks just like a phone here.
import { giftFor, placeBoxAt, suggestTile } from "./sim/build.ts";
import "@fontsource/im-fell-english-sc/400.css";
import "@fontsource/fredoka/600.css";
import * as THREE from "three";
import { InkPipeline } from "../three/ink";
import { CREW_VOICES, GameAudio, babble } from "./audio/index.ts";
import { makeBrain, makeTeam, skipTo, teamInputs } from "./bots.ts";
import type { SkipTarget, Team } from "./bots.ts";
import { Gamepads } from "./net/gamepads.ts";
import { Host } from "./net/host.ts";
import { afterRun, optionsFrom, readSaved, wayToNext } from "./saved.ts";
import type { Opened, Saved } from "./saved.ts";
import { chooseShip } from "./sim/state.ts";
import { addCrew, newGame, setControl, startRun, step } from "./sim/index.ts";
import { end, jump } from "./sim/flow.ts";
import { attachModule, suggestAttach } from "./sim/hull.ts";
import { T } from "./sim/tuning.ts";
import { NO_INPUT } from "./sim/types.ts";
import type { SceneKind } from "./view/intro.ts";
import type { BotLevel, Crew, CrewSpec, GameState, Input, ModuleKind, ThingKind } from "./sim/types.ts";
import { actionWords } from "./ui/words.ts";
import { CAST, castOf } from "./view/cast.ts";
import { Guide } from "./view/guide.ts";
import { Hangar } from "./view/hangar.ts";
import type { Found } from "./view/hud";
import { GameView } from "./view/index";
import { Intro } from "./view/intro.ts";
import { SUITS, Select } from "./view/select.ts";

const W = 1920, H = 1080;
const params = new URLSearchParams(location.search);
const LEVELS: BotLevel[] = ["easy", "normal", "hard"];
const add = (spec: Partial<CrewSpec>) => {
  const id = addCrew(s, { color: SUITS[s.crew.length], ...spec });
  if (spec.cast === undefined) select?.seat(s, id);
  return id;
};
const num = (k: string, d: number) => { const v = Number(params.get(k)); return Number.isFinite(v) && params.has(k) ? v : d; };

let seed = num("seed", Math.floor(Math.random() * 1e6));
let botLevel: BotLevel = LEVELS.includes(params.get("level") as BotLevel) ? params.get("level") as BotLevel : "normal";
const autoBots = Math.max(0, Math.min(8, num("bots", 0)));
const speed = Math.max(0.1, Math.min(8, num("speed", 1)));

// ------------------------------------------------------------------ the game and who drives whom

let s: GameState;
/** What's on before the flight: the title scene, choosing characters, then the story (once a page
 *  load). The rules stand still while one is up. null = the game itself. */
let screen: "title" | "select" | "hangar" | "story" | "scene" | "found" | null = null;
let hangar: Hangar | null = null;
let select: Select | null = null;
let intro: Intro | null = null;
let guide: Guide | null = null;
let toldStory = params.get("intro") === "0";
/** The story's scenes this page has shown (those in mid-run play once a sitting) and this run's. */
const seen = new Set<SceneKind>();
let ended = false;
const staged = autoBots > 0 || params.has("at"); // bots-only runs and reviews go straight in
/** Scenes along the way and at the end (docs/story.md): off for bots-only runs and reviews. */
const scenes = (params.get("scenes") ?? (staged ? "0" : "1")) !== "0";
let team: Team;
/** Crew drawn as crew robots: filler bots and the stand-ins of a ?bots= run. */
const robots = new Set<number>();
/** &people=1: draw the stand-ins as people (to look at a full human crew). */
const drawPeople = new URLSearchParams(location.search).get("people") === "1";
/** Crew that belong to a person (a phone or the keyboard), even while a bot minds them. */
const people = new Set<number>();
let kbCrew = -1;
let againHold = 0;
let fastForward = false;

function brainFor(id: number, level = botLevel) {
  team.brains = team.brains.filter((b) => b.crew !== id);
  team.brains.push(makeBrain(s.crew[id], seed + id, level));
}
const dropBrain = (id: number) => { team.brains = team.brains.filter((b) => b.crew !== id); };

/** What the last lost ship left for the next one (kept on this computer until a run ends). */
const GIFT = "hearthship-gift";
let gift = 0, kept = false;
try { gift = Number(localStorage.getItem(GIFT)) || 0; } catch { /* no storage: just this page's */ }
// (Pictures and reviews that start partway through always start clean.)
const readGift = () => (new URLSearchParams(location.search).has("at") ? 0 : gift);
function keepGift(n: number) { gift = n; try { localStorage.setItem(GIFT, String(n)); } catch { /* as above */ } }

/** What the runs so far have opened (saved.ts), kept on this computer. ?open=N is for reviews: as if
 *  N stretches had been flown (and &trips=N opened), saving nothing. */
const SAVED = "hearthship-saved";
const pretend = params.has("open");
let saved = pretend ? readSaved(JSON.stringify({ far: num("open", 0), trip: num("trips", 1), at: num("trips", 1), home: num("trips", 1) > 1 ? { barge: num("trips", 1) - 1 } : {} })) : readSaved(null);
if (!pretend) try { saved = readSaved(localStorage.getItem(SAVED)); } catch { /* no storage: just this page's */ }
function keepSaved(v: Saved) { saved = v; if (!pretend) try { localStorage.setItem(SAVED, JSON.stringify(v)); } catch { /* as above */ } }
/** What the run that just ended opened (told one at a time before the next), and how far along it got us. */
let news: Opened[] = [], way: Found["way"] = null;

/** A fresh game. `specs` keeps the same crew (colors, people, bots) for "fly again". */
function newRun(specs?: CrewSpec[]) {
  s = newGame({ seed, crew: specs ?? [], gift: readGift(), ...(staged && !pretend ? {} : optionsFrom(saved)) });
  kept = false;
  way = null;
  team = makeTeam(s, seed, []);
  if (!specs) {
    robots.clear();
    // ?bots=N: stand-ins that play like people (they shop and steer the fork) but look like robots.
    for (let i = 0; i < autoBots; i++) {
      const id = add({ control: "human", botLevel });
      robots.add(id);
    }
  }
  for (const c of s.crew) if (robots.has(c.id) || (c.control === "bot")) brainFor(c.id, c.botLevel ?? botLevel);
  againHold = 0;
}

newRun();

// ------------------------------------------------------------------ phones

const host = new Host({
  state: () => s,
  join: (id) => joinCrew(id),
  dropped: (crew, gone) => {
    if (!s.crew[crew]) return;
    if (gone) { setControl(s, crew, "bot", botLevel); brainFor(crew); }
    else { setControl(s, crew, "human"); dropBrain(crew); }
  },
  look: (crew) => { const k = castOf(s.crew[crew]); return { acc: k.acc, head: k.head, name: k.name }; },
  say: (crew) => sayOf(crew),
  picking: (crew) => (screen === "select" ? select!.isReady(crew) : null),
  hold: (crew) => holdOf(crew),
});

const pads = new Gamepads(host);

/** A person wants to play: a new crew member in the lobby, or take over a bot's spot mid-run. */
function joinCrew(_who: string): number {
  if (s.phase === "lobby" && s.crew.length < 8) {
    const id = add({ control: "human" });
    people.add(id);
    return id;
  }
  const bot = s.crew.find((c) => robots.has(c.id));
  if (!bot) return -1;
  robots.delete(bot.id);
  people.add(bot.id);
  setControl(s, bot.id, "human");
  dropBrain(bot.id);
  return bot.id;
}

/** What a person's button does right now, in words (their phone shows it under the button). */
function sayOf(crew: number): string {
  const c = s.crew[crew];
  if (!c) return "";
  if (screen === "select") return select!.isReady(crew) ? "Ready!" : "I'm ready";
  if (screen === "hangar") return "This one";
  if (screen === "found") return "Carry on";
  if (screen) return "Hold to skip";
  if (s.phase === "won" || s.phase === "lost") return "Hold to fly again";
  if (s.phase === "fork") return "Pull toward a lane";
  if (s.phase === "twist") return "Lean toward a card";
  const near = s.boxes.filter((b) => b.carriedBy === null).sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
  return actionWords(c.action, { item: c.carrying, price: c.action === "buy" ? near?.price : undefined, grab: !!s.moth?.grab });
}

/** 0..1: the hold in progress that this crew member's phone should show. */
function holdOf(crew: number) {
  const c = s.crew[crew];
  if (!c) return 0;
  if (screen === "hangar" || screen === "found") return 0;
  if (screen && screen !== "select") return intro!.held;
  if (s.phase === "lobby") return 0;
  if (s.phase === "won" || s.phase === "lost") return againHold / 1.5;
  if (c.buying !== null) return s.boxes.find((b) => b.id === c.buying)?.buy ?? 0;
  const j = c.job;
  if (!j) return 0;
  if (j.kind === "fire" || j.kind === "breach" || j.kind === "short") {
    if (j.prise) return s.enemies.find((e) => e.id === j.id)?.prise ?? 0;
    return s.damage.find((d) => d.id === j.id)?.progress ?? 0;
  }
  return s.things.find((t) => t.id === j.id)?.progress ?? 0;
}

// ------------------------------------------------------------------ the keyboard (someone at the PC)

const keys = new Set<string>();
let kbShout = false, kbReady = false, kbLeave = false;
addEventListener("keydown", (e) => {
  if (e.repeat) return;
  keys.add(e.code);
  if (s.phase === "lobby" && e.code === "KeyB") { addRobot(); return; }
  if (s.phase === "lobby" && e.code === "Backspace") { removeLastBot(); return; }
  const play = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyW", "KeyA", "KeyS", "KeyD", "Space"].includes(e.code);
  if (play && kbCrew < 0) kbCrew = joinCrew("keyboard");
  if (e.code === "KeyE") kbShout = true;
  if (e.code === "KeyR") kbReady = true;
  if (e.code === "KeyQ") kbLeave = true; // step off a station
  if (play) e.preventDefault();
});
addEventListener("keyup", (e) => keys.delete(e.code));
function kbInput(): Input {
  const k = (a: string, b: string) => (keys.has(a) || keys.has(b) ? 1 : 0);
  let sx = k("ArrowRight", "KeyD") - k("ArrowLeft", "KeyA"), sy = k("ArrowDown", "KeyS") - k("ArrowUp", "KeyW");
  const m = Math.hypot(sx, sy); if (m > 1) { sx /= m; sy /= m; }
  const out = { sx, sy, btn: keys.has("Space"), shout: kbShout, ready: kbReady, leave: kbLeave };
  kbShout = kbReady = kbLeave = false;
  return out;
}
function addRobot() {
  if (s.phase !== "lobby" || s.crew.length >= 8) return;
  const id = add({ control: "bot", botLevel });
  robots.add(id);
  brainFor(id);
}
function removeLastBot() {
  const last = s.crew[s.crew.length - 1];
  if (!last || !robots.has(last.id)) return;
  s.crew.pop();
  robots.delete(last.id);
  dropBrain(last.id);
}

// ------------------------------------------------------------------ one tick

const audio = new GameAudio();
audio.unlockOn(window);
let view: GameView;

function tick() {
  const bots = teamInputs(s, team);
  const inputs: Input[] = s.crew.map((c) => host.input(c.id) ?? (c.id === kbCrew ? kbInput() : null) ?? bots[c.id] ?? NO_INPUT);
  if (screen) { screenTick(inputs); return; }
  // (In the lobby nobody's button starts the run: the character select does.)
  step(s, s.phase === "lobby" ? s.crew.map(() => NO_INPUT) : inputs);
  if (fastForward) return;
  audio.frame(s, T.dt);
  view.onEvents(s, s.events);
  if (scenes) watchStory();
  guide?.onEvents(s, s.events);
  for (const e of s.events) {
    if (e.type === "hit" || e.type === "shieldBlock") host.buzzAll("hit");
    else if (e.type === "bite" || e.type === "mothAttack" && !e.countered && e.attack !== "dust") host.buzzAll("big");
    else if (e.type === "pickup" || e.type === "loaded" || e.type === "placed" || e.type === "pickedUp") host.buzz(e.crew, "tick");
    else if (e.type === "plated" || e.type === "repaired") host.buzz(e.by, "tick");
    else if (e.type === "caught" && e.by >= 0) host.buzz(e.by, "tick");
    else if (e.type === "buy" || e.type === "boxTaken") host.buzz(e.crew, "buy");
    else if (e.type === "bigSurge" || e.type === "placeDone") host.buzzAll("buy");
    else if (e.type === "jump") host.buzzAll("jump");
  }
  // The lobby starts itself for a bots-only run; the end card waits for someone to hold the button.
  if (s.phase === "lobby" && autoBots && !people.size && s.phaseTime > 2.5) startRun(s);
  if (s.phase === "won" || s.phase === "lost") {
    const holding = inputs.some((inp, i) => inp.btn && people.has(i) && s.crew[i].control === "human");
    if (!kept) {
      kept = true;
      // (Only what people have flown counts.)
      if (people.size && !params.has("at")) keepGift(giftFor(s));
      if (pretend || (people.size && !params.has("at"))) {
        const before = saved.far, r = afterRun(saved, s);
        keepSaved(r.saved);
        news = r.opened;
        way = wayToNext(before, saved.far);
      }
    }
    againHold = holding && s.phaseTime > 3 ? againHold + T.dt : 0;
    if (againHold >= 1.5 || (autoBots && !people.size && s.phaseTime > 14)) flyAgain(); // bots alone fly again by themselves
  }
}

// ------------------------------------------------------------------ the title, choosing, the story

function openScreen(to: typeof screen) {
  screen = to;
  if (to === "title") intro!.play("title", s, () => openScreen("select"));
  else if (to === "select") select!.open();
  else if (to === "hangar") { select!.close(); hangar!.open(); }
  else if (to === "story") { select!.close(); hangar!.close(); toldStory = true; intro!.play("story", s, setOff); }
}
/** Everyone's chosen and the story's told: the run begins. */
function setOff() {
  openScreen(null);
  select!.close();
  hangar!.close();
  startRun(s);
  view.settle();
}
/** Plays one of the story's scenes over the paused game, then carries on. */
function playScene(kind: SceneKind, then: () => void = () => undefined) {
  screen = "scene";
  seen.add(kind);
  intro!.play(kind, s, () => { screen = null; then(); });
}
/** Is it time for a scene? (docs/story.md has the list.) */
function watchStory() {
  const b = s.phase === "build" && s.phaseTime > 1.2 ? s.build : null;
  if (b?.kind === "port" && !seen.has("port")) playScene("port");
  else if (b && b.kind !== "port" && s.log.stopsCleared >= 4 && !seen.has("dream")) playScene("dream");
  else if (s.phase === "system" && s.stop?.system === "boss" && s.stop.t > 0.8 && !seen.has("moth")) playScene("moth");
  else if (!ended && s.phase === "won" && s.phaseTime > 3.4) { ended = true; playScene("home"); }
  else if (!ended && s.phase === "lost" && s.phaseTime > 3.6) { ended = true; playScene("lost"); }
}
function screenTick(inputs: readonly Input[]) {
  audio.frame(s, T.dt); // (the lobby's music and the ship's hum)
  const go = () => { if (toldStory) setOff(); else openScreen("story"); };
  if (screen === "select") { if (select!.tick(s, inputs, T.dt)) { if (Hangar.needed(saved)) openScreen("hangar"); else go(); } }
  else if (screen === "hangar") { if (hangar!.tick(s, inputs, T.dt)) { keepSaved({ ...saved, ship: s.opts.ship ?? "barge", at: s.opts.trip }); go(); } }
  else if (screen === "found") { if (hangar!.tick(s, inputs, T.dt)) { hangar!.close(); tellNews(); } }
  else intro!.tick(T.dt, inputs.some((i, k) => i.btn && people.has(k)) || keys.has("Space"));
}

function flyAgain() {
  const lost = s.phase === "lost";
  const specs: CrewSpec[] = s.crew.map((c) => ({
    name: c.name, color: c.color, cast: c.cast, botLevel: c.botLevel ?? botLevel,
    control: robots.has(c.id) && autoBots && c.control === "human" ? "human" : c.control,
  }));
  seed = (seed * 16807 + 11) % 2147483647 % 1e6;
  newRun(specs);
  ended = false;
  guide?.reset();
  const next = () => { if (!staged) openScreen("select"); };
  // Lost? The spark found another old ship (docs/story.md). Then what the last run opened, one at a time.
  afterNews = next;
  if (scenes && lost) playScene("again", tellNews); else tellNews();
}
let afterNews: () => void = () => undefined;
function tellNews() {
  const o = news.shift();
  screen = null;
  if (!o || (staged && !pretend)) { news = []; afterNews(); return; }
  screen = "found";
  hangar!.open(o);
  audio.sfx?.gaugeFull();
}

// ------------------------------------------------------------------ jumping straight to a phase (reviews)

const SKIPS: Record<string, SkipTarget> = {
  build: "build", system1: "system1", break: "break", system2: "system2", port: "port", boss: "boss", moth: "moth",
  stop: "system1", shop: "break", // the old names
};

/** `&rooms=gunBay,lounge,...`: bolt these on first, what they bring put in place (reviews of a grown ship). */
function addRooms(list: string) {
  for (const k of list.split(",").filter(Boolean)) {
    const a = suggestAttach(s, k as ModuleKind), phase = s.phase, had = s.boxes.slice();
    s.phase = "build"; // (so they bring all they'd bring at a stop)
    if (a) attachModule(s, a.id, k as ModuleKind, seed + a.id * 7 + s.hull.modules.length, s.hull.modules.length % 3);
    for (const b of s.boxes.filter((x) => !had.includes(x))) { const at = suggestTile(s, b.item as ThingKind); if (at) placeBoxAt(s, b, at.tx, at.ty, -1); }
    s.phase = phase;
  }
}

function jumpTo(at: string) {
  fastForward = true;
  if (s.phase === "lobby") startRun(s);
  const play = (secs: number) => { for (let i = 0; i < secs * 60 && s.phase !== "won" && s.phase !== "lost"; i++) tick(); };
  const keepAlive = () => { if (s.ship.hull < s.ship.maxHull * 0.5) s.ship.hull = Math.round(s.ship.maxHull * 0.5); };
  const where = SKIPS[at];
  if (where) {
    skipTo(s, where, seed);
    addRooms(params.get("rooms") ?? "");
    keepAlive();
    // In a system, a few seconds in (so things are going on); in a build break, the boxes are down.
    play(where === "moth" ? 4 : where.startsWith("system") || where === "boss" ? 6 : 2.5);
    keepAlive();
  } else if (at === "fork") {
    skipTo(s, "break", seed);
    for (let i = 0; i < 60 * 120 && s.phase === "build"; i++) { for (const c of s.crew) if (s.build) s.build.ready[c.id] = true; tick(); }
    play(2);
  } else if (at === "twist") {
    skipTo(s, "system2", seed);
    addRooms(params.get("rooms") ?? "");
    s.jump.gauge = s.jump.target; s.log.stopsCleared = 1;
    jump(s, false);
    play(3.5);
  } else if (at === "won") {
    skipTo(s, "moth", seed);
    play(2);
    if (s.moth) s.moth.hp = 0;
    tick();
    if (s.phase !== "won") end(s, "won", "boss beaten");
  } else if (at === "lost") {
    skipTo(s, "system2", seed);
    play(10);
    s.ship.hull = 0;
    tick();
    if (s.phase !== "lost") end(s, "lost", "hull");
  }
  fastForward = false;
  view.settle(); // (no map flash: that belongs to a real arrival)
}

// ------------------------------------------------------------------ the page

let joinUrl = `${location.origin}${location.pathname.replace(/[^/]*$/, "")}pad.html`;
fetch("/hs-addr").then((r) => r.json()).then((urls: string[]) => {
  const lan = urls.filter((u) => !u.includes("//100.")); // skip Tailscale
  const u = lan[0] ?? urls[0];
  if (u) joinUrl = `${u.replace(/\/$/, "")}/pad.html`;
}).catch(() => undefined);

async function start() {
  await document.fonts.load('400 64px "IM Fell English SC"').catch(() => undefined);
  const stage = document.getElementById("stage")!;
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.localClippingEnabled = true; // the wreck's halves (view/breakup.ts)
  renderer.shadowMap.type = THREE.PCFShadowMap;
  stage.appendChild(renderer.domElement);
  const ink = new InkPipeline(renderer);

  view = new GameView(stage, {
    robot: (c) => robots.has(c.id) && !drawPeople,
    minded: (c) => people.has(c.id) && c.control === "bot",
    joinUrl: () => joinUrl, online: () => host.online, again: () => againHold / 1.5,
    found: () => ({ way, news }), showing: () => hangar?.showing ?? null,
    shake: params.get("shake") !== "0",
    helpers: params.get("helpers") !== "0",
  });
  select = new Select(stage, {
    robot: (c) => robots.has(c.id) && !drawPeople, joinUrl: () => joinUrl, online: () => host.online, botLevel: () => botLevel,
    addRobot, removeRobot: removeLastBot, setLevel: (l) => { botLevel = l; },
    cycleRobot: (slot) => {
      const c = s.crew[slot];
      if (!c || !robots.has(slot)) return;
      c.botLevel = LEVELS[(LEVELS.indexOf(c.botLevel ?? "normal") + 1) % 3];
      brainFor(c.id, c.botLevel);
    },
    click: (crew, kind) => {
      host.buzz(crew, kind === "ready" ? "buy" : "tick");
      if (kind === "move") audio.sfx?.tick(CAST.indexOf(castOf(s.crew[crew])) % 5);
      else {
        audio.sfx?.ready(crew);
        if (audio.eng && select!.isReady(crew)) babble(audio.eng, CREW_VOICES[crew % CREW_VOICES.length], { mood: "happy" }); // "here!"
      }
    },
  });
  hangar = new Hangar(stage, {
    people, saved: () => saved, pick: (ship, trip) => chooseShip(s, ship, trip),
    click: (kind) => { if (kind === "move") audio.sfx?.tick(2); else audio.sfx?.ready(0); },
  });
  intro = new Intro(stage, view);
  intro.onShot = (kind, i) => {
    const x = audio.sfx;
    if (!x || kind !== "story") return;
    if (i === 1) { x.creak(1.4); x.heartbeat(1); } // the dark
    else if (i === 2) x.docked(); // the old ship
    else if (i === 3) x.gaugeFull(); // its fire
  };
  guide = new Guide(stage);
  guide.tips = params.get("tips") !== "0";
  const guideCtx = { person: (c: Crew) => people.has(c.id) && c.control === "human" || (params.get("labels") === "1"), shipPx: (x: number, y: number, h = 0) => view.shipPx(x, y, h) };
  /** One picture's worth of everything drawn. */
  const draw = (dt: number) => { view.update(s, dt); if (!screen) guide!.update(s, dt, guideCtx); };
  for (const c of s.crew) if (c.cast === undefined || c.cast < 0) select.seat(s, c.id);
  if (!staged) openScreen(toldStory ? "select" : "title");

  /** How sharp to draw, 1 = full. It steps down by itself on a computer that can't keep up. */
  let sharp = 1;
  let crop = params.get("crop")?.split(",").map(Number);
  const fit = () => {
    let k = Math.min(innerWidth / W, innerHeight / H), ox = (innerWidth - W * k) / 2, oy = (innerHeight - H * k) / 2;
    if (crop) { k = innerWidth / crop[2]; ox = -crop[0] * k; oy = -crop[1] * k; }
    stage.style.transform = `translate(${ox}px, ${oy}px) scale(${k})`;
    // Render at twice the shown size and let the browser scale it down: smooth ink edges.
    const pr = Math.min(crop ? 2.1 : 2, k * (devicePixelRatio || 1) * 2) * sharp; // the GPU tops out near 4096 px wide
    renderer.setPixelRatio(pr);
    view.scene.traverse((o) => { if (o instanceof THREE.Points && o.userData.base) (o.material as THREE.PointsMaterial).size = (o.userData.base as number) * pr; });
    renderer.setSize(W, H, false);
    const v = renderer.getDrawingBufferSize(new THREE.Vector2());
    ink.setSize(v.x, v.y);
    view.setScale(v.y / (2 * Math.tan(THREE.MathUtils.degToRad(15))));
  };
  addEventListener("resize", fit);
  fit();

  const at = params.get("at");
  if (at) jumpTo(at);

  const render = () => {
    view.hud.el.style.visibility = guide!.el.style.visibility = screen ? "hidden" : "";
    if (screen === "select") select!.draw(s, performance.now() / 1000);
    hangar!.draw(s);
    const f = screen ? intro!.frame() : null;
    ink.uniforms.devourAmt.value = f ? f.devour : view.devour;
    (ink.uniforms.devourDir.value as THREE.Vector2).copy(f ? f.dir : view.devourDir);
    ink.render(f ? f.scene : view.scene, f ? f.camera : view.camera, performance.now() / 1000);
  };
  // Slow for two seconds running (most frames late, not one hitch): draw a little less sharply. If
  // that didn't make it any faster (a 30 Hz TV, or the holdup is elsewhere), go back and leave it be.
  const late = { frames: 0, slow: 0, from: 0, was: 0, done: false };
  const easeOff = (now: number, took: number) => {
    if (late.done) return;
    if (document.hidden || took > 500) { late.from = now; late.frames = late.slow = 0; return; }
    late.frames++; if (took > 21) late.slow++;
    const span = now - late.from;
    if (span < 2000) return;
    const each = span / late.frames, bad = late.frames > 10 && late.slow > late.frames * 0.6;
    if (late.was && each > late.was * 0.94) { sharp = Math.min(1, sharp + 0.17); fit(); late.done = true; }
    else if (bad && sharp > 0.5) { sharp -= 0.17; fit(); late.was = each; }
    else late.was = 0;
    late.from = now; late.frames = late.slow = 0;
  };
  let acc = 0;
  let last = performance.now();
  /** Once a review steps by hand (hs.step), the page stops running by itself: frames only redraw,
   *  so a screenshot shows exactly the stepped moment. hs.play() hands it back to the clock. */
  let manual = false;
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    const took = now - last;
    last = now;
    if (manual) { render(); return; }
    easeOff(now, took);
    pads.poll();
    acc += dt * speed;
    let n = 0;
    while (acc >= T.dt && n < 30) { tick(); acc -= T.dt; n++; }
    host.frame(dt);
    draw(dt);
    render();
  });

  // Review hooks.
  (window as unknown as { hs: unknown }).hs = {
    get state() { return s; },
    view,
    /** Advance the game by `seconds` of game time (bots and phones keep playing), then draw a frame. */
    step(seconds = 1) {
      document.body.classList.add("manual");
      manual = true;
      pads.poll();
      const ticks = Math.round(seconds / T.dt);
      for (let i = 0; i < ticks; i++) { tick(); draw(T.dt); }
      host.frame(seconds);
      render();
      return { phase: s.phase, system: s.stop?.system ?? s.build?.kind ?? null, t: +(s.stop?.t ?? s.phaseTime).toFixed(1), hull: Math.round(s.ship.hull), gauge: Math.round(s.jump.gauge), target: s.jump.target };
    },
    /** Back to real time after stepping by hand. */
    play() { manual = false; document.body.classList.remove("manual"); last = performance.now(); },
    at(phase: string) { jumpTo(phase); view.update(s, T.dt); render(); return s.phase; },
    render,
    /** Magnify a part of the 1920x1080 stage to fill the window (x, y, width), or no args to fit. */
    crop(x?: number, y?: number, w?: number) { crop = x === undefined ? undefined : [x, y ?? 0, w ?? 640]; fit(); view.update(s, 0); render(); },
    restart(sd?: number) { if (sd !== undefined) seed = sd; newRun(); },
    /** Open the title, the character select or the story by hand. */
    /** Play one of the story's scenes by hand. */
    scene(kind: SceneKind) { playScene(kind); view.update(s, T.dt); render(); },
    /** What a run opened, as it's told (for pictures). */
    found(o: Opened) { hangar!.close(); if (o.kind === "ship") chooseShip(s, o.ship, 1); news = [o]; tellNews(); view.update(s, T.dt); render(); },
    screen(to: typeof screen) { openScreen(to); view.update(s, T.dt); render(); },
    key(code: string, down = true) { dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code })); },
    /** Where a WORLD FRAME point is on the stage (px). */
    screenOf(x: number, y: number) { return view.screenOf(x, y); },
  };
}

start();
