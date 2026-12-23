// GameAudio: all of Hearthship's sound, driven by the game state. It only reads the state and
// its per-tick `events`; it never changes anything.
//
//   const audio = new GameAudio();          // once, when the TV page starts
//   audio.unlockOn(window);                 // or call audio.unlock() in your first click/key handler
//   // after EVERY sim step (events are cleared at the start of each step):
//   step(state, inputs); audio.frame(state, T.dt);
//   audio.setVolume(0.8, 0.6, 1);
//
// Safe to construct anywhere: without Web Audio (Node, the headless runner) it does nothing.

import { SHIP_CENTER } from "../sim/layout.ts";
import { canBuy } from "../sim/shop.ts";
import { T } from "../sim/tuning.ts";
import type { GameEvent, GameState, Phase, PowerKind } from "../sim/types.ts";
import { CREW_VOICES, SPECIES_VOICES, babble, type Mood } from "./babble.ts";
import { Engine, clamp01, panX } from "./engine.ts";
import { Loop, breachLoop, devourerLoop, fireLoop, grabLoop, hearthLoop, holdLoop, leverLoop, raiderLoop, warnLoop, windLoop } from "./loops.ts";
import { Music, type MusicMood } from "./music.ts";
import { Sfx, surgeSize } from "./sfx.ts";

export interface Loops {
  fire: Loop; breach: Loop; devourer: Loop; warn: Loop; lever: Loop; raider: Loop; grab: Loop; wind: Loop; hearth: Loop;
  hold: Loop[];
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const CORE_PAN = panX(880);

export class GameAudio {
  /** False when there is no Web Audio here (then every method is a no-op). */
  readonly enabled: boolean;
  readonly eng: Engine | null = null;
  readonly sfx: Sfx | null = null;
  readonly music: Music | null = null;
  readonly loops: Loops | null = null;

  private lastTick = -1;
  private phase: Phase | null = null;
  private beads = new Map<number, { kind: PowerKind; t: number }>();
  private aiming = new Set<number>();
  private chew = new Map<number, number>();
  private shortT = new Map<number, number>();
  private crankT = 0;
  private wingT = 0;
  private creakT = 8;
  private heartT = 0;
  private chatterT = 10;
  private surgeSz = 0;
  private dings = 0;
  private shopOver: number[] = [];
  private shopHold: number[] = [];
  private countdown: number | null = null;
  private forkLeft = 99;
  private unlocked = false;

  constructor(opts: { context?: AudioContext } = {}) {
    const AC: typeof AudioContext | undefined = typeof window !== "undefined"
      ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
      : undefined;
    const ctx = opts.context ?? (AC ? new AC({ latencyHint: "interactive" }) : null);
    this.enabled = !!ctx;
    if (!ctx) return;
    const eng = new Engine(ctx);
    this.eng = eng;
    this.sfx = new Sfx(eng);
    this.music = new Music(eng);
    const L = (m: ConstructorParameters<typeof Loop>[1], smooth?: number) => new Loop(eng, m, eng.sfx, smooth);
    this.loops = {
      fire: L(fireLoop, 0.4), breach: L(breachLoop, 0.4), devourer: L(devourerLoop, 0.8), warn: L(warnLoop, 0.5),
      lever: L(leverLoop, 0.2), raider: L(raiderLoop, 0.5), grab: L(grabLoop, 0.2), wind: L(windLoop, 0.12), hearth: L(hearthLoop, 0.6),
      hold: Array.from({ length: 8 }, () => L(holdLoop, 0.03)),
    };
  }

  /** Call from the first user gesture (click, key, tap): browsers keep audio off until then. */
  unlock() {
    const e = this.eng;
    if (!e) return;
    const ctx = e.ctx as AudioContext;
    if (ctx.state !== "running" && typeof ctx.resume === "function") void ctx.resume();
    if (!this.unlocked) {
      this.unlocked = true;
      // A silent blip some browsers need before they'll play anything.
      const b = ctx.createBuffer(1, 1, ctx.sampleRate);
      const s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start();
    }
    this.music!.start();
  }

  /** Unlock on the first pointer or key press on `target` (e.g. window). */
  unlockOn(target: EventTarget) {
    const go = () => {
      this.unlock();
      target.removeEventListener("pointerdown", go);
      target.removeEventListener("keydown", go);
      target.removeEventListener("touchend", go);
    };
    target.addEventListener("pointerdown", go);
    target.addEventListener("keydown", go);
    target.addEventListener("touchend", go);
  }

  /** 0..1 each. Music and sfx are under master. */
  setVolume(master: number, music: number, sfx: number) {
    this.eng?.setVolumes(master, music, sfx);
  }

  /** The "Less spooky" setting (design §1): softer Devourer, bite and boss. */
  setLessSpooky(on: boolean) { if (this.sfx) this.sfx.lessSpooky = on; }

  /** Stop everything (page teardown). */
  dispose() {
    this.music?.stop();
    if (this.loops) for (const l of Object.values(this.loops).flat()) l.stop();
    void (this.eng?.ctx as AudioContext | undefined)?.close?.();
  }

  /**
   * Play this tick's sounds and drive the loops. Call once after each sim step with that step's
   * dt. Calling it again for the same tick does nothing, so it is also safe to call per render
   * frame as long as you never step the sim more than once between calls.
   */
  frame(s: GameState, dt: number) {
    const e = this.eng;
    if (!e || !this.sfx || !this.loops || !this.music) return;
    if (s.tick === this.lastTick) return;
    if (s.tick < this.lastTick) this.reset();
    this.lastTick = s.tick;
    e.tidy();
    const live = (e.ctx as AudioContext).state === "running";

    if (s.phase !== this.phase) {
      const was = this.phase;
      this.phase = s.phase;
      if (live && was !== null && s.phase === "launch") this.sfx.launch();
      this.music.setMood(moodOf(s));
    } else if (s.phase === "stop" && this.music.current !== moodOf(s)) this.music.setMood(moodOf(s));

    if (live) for (const ev of s.events) this.event(ev, s);
    this.track(s, dt, live);
    this.drive(s, dt, live);
  }

  private reset() {
    this.beads.clear(); this.aiming.clear(); this.chew.clear(); this.shortT.clear();
    this.phase = null; this.shopOver = []; this.shopHold = []; this.countdown = null; this.forkLeft = 99;
  }

  // ---------------------------------------------------------------- events

  private event(ev: GameEvent, s: GameState) {
    const x = this.sfx!;
    const crewPan = (id: number) => panX(s.crew[id]?.x ?? 880);
    switch (ev.type) {
      case "surge":
        this.surgeSz = surgeSize(ev.total); this.dings = 0;
        x.surge(ev.total, ev.kinds);
        return;
      case "partFired": {
        this.dings++;
        const st = s.surge?.steps.find((k) => k.slot === ev.slot);
        x.partDing(this.dings, this.surgeSz, st ? st.active : true);
        return;
      }
      case "surgeLanded": x.gaugeLeap(ev.total, ev.total / Math.max(1, s.jump.target)); return;
      case "gaugeFull": x.gaugeFull(); return;
      case "lance": x.lance(ev.damage, ev.eyes); return;
      case "shot": x.shot(panX(ev.x)); return;
      case "enemyShot": x.enemyShot(panX(ev.x)); return;
      case "hit":
        if (ev.source === "gnaw") { x.gnaw(panX(ev.x), true); x.hullHit(ev.damage * 0.6, panX(ev.x)); }
        else x.hullHit(ev.damage, panX(ev.x));
        return;
      case "shieldBlock": x.shieldBlock(panX(ev.x)); return;
      case "enemyHit": x.enemyHit(panX(ev.x)); return;
      case "kill": x.kill(ev.kind, panX(ev.x)); return;
      case "latch": x.latch(panX(ev.x)); return;
      case "dodge": x.dodge(panX(ev.x), ev.close); return;
      case "fireStarted": x.fireStarted(panX(ev.x)); return;
      case "fireSpread": x.fireStarted(panX(ev.x), true); return;
      case "breachOpened": x.breachOpened(panX(ev.x)); return;
      case "shortStarted": x.zap(panX(ev.x), 1); return;
      case "repaired": x.repaired(ev.kind, crewPan(ev.by)); return;
      case "plated": x.plated(crewPan(ev.by)); return;
      case "pickup": x.pickup(crewPan(ev.crew)); return;
      case "drop": x.drop(crewPan(ev.crew)); return;
      case "loaded": x.loaded(crewPan(ev.crew)); return;
      case "take": x.seat(true, crewPan(ev.crew)); return;
      case "leave": x.seat(false, crewPan(ev.crew)); return;
      case "cellMoved": x.cellMoved(ev.socket !== null, panX(s.cells[ev.cell]?.x ?? 880)); return;
      case "cellDark": x.cellDark(); return;
      case "docked": x.docked(); return;
      case "hatchOpened": x.hatchOpened(); return;
      case "board": this.passenger(s, ev.passenger, "question", 2 + Math.floor(Math.random() * 2)); return;
      case "served":
        this.passenger(s, ev.passenger, "happy", 3);
        if (ev.tip) x.tip(ev.tip);
        return;
      case "dropoff":
        this.passenger(s, ev.passenger, "happy", 4);
        if (ev.tip) x.tip(ev.tip);
        return;
      case "grumpy": this.passenger(s, ev.passenger, "grumpy", 3); return;
      case "crateCracked": x.crateCracked(ev.scrap, crewPan(ev.by)); return;
      case "shout": {
        const v = CREW_VOICES[ev.crew % CREW_VOICES.length];
        babble(this.eng!, v, { mood: "shout", syllables: 2 + Math.floor(Math.random() * 3), pan: crewPan(ev.crew), key: "shout", gain: 1 });
        return;
      }
      case "tell": x.mothTell(ev.attack, s.moth?.attack?.dur ?? T.mothTell); return;
      case "mothAttack": x.mothAttack(ev.attack, ev.countered); return;
      case "mothPhase": x.mothPhase(ev.phase); return;
      case "eyesOpen": x.eyesOpen(); return;
      case "grabFree": x.grabFree(); return;
      case "bite": x.bite(ev.damage); return;
      case "jump": x.jump(ev.overcharge); return;
      case "arrive": x.arrive(ev.kind); return;
      case "buy": x.buy(ev.item === "part"); return;
      case "sold": x.sold(); return;
      case "ready": x.ready(ev.crew); return;
      // The job: a coin for each step, a fanfare when it's done; and the Hearth burning low.
      case "missionStep": x.tip(1); return;
      case "missionDone": x.tip(3); x.buy(true); return;
      case "missionFailed": x.nope(); return;
      case "hearthLow": x.creak(1); return;
      case "lane": x.lane(); return;
      // A wave: wings coming in and an alarm, then a coin or two when it's seen off.
      case "waveWarn": x.countdown(true); x.wing(1, Math.cos(ev.dirs[0] ?? 0) * 0.7); return;
      case "swarmBite": x.gnaw(panX(ev.x), ev.kind !== "mite"); return;
      case "waveDone": if (ev.bitten) x.tip(1); else { x.tip(3); x.buy(false); } return;
      case "boom": x.hullHit(1.5, panX(ev.x)); return;
      case "wound": x.plated(panX(s.things.find((t) => t.id === ev.thing)?.x ?? 880)); return;
      case "stopped": x.windDown(panX(s.things.find((t) => t.id === ev.thing)?.x ?? 880)); return;
      case "gunUp": x.buy(true); x.plated(crewPan(ev.crew)); return;
      case "happening": if (ev.kind === "shadow") x.wing(1, 0); else if (ev.kind === "hiccup") x.zap(0, 1); else if (ev.kind === "gravity") x.creak(1); else x.lane(); return;
      case "twist": x.buy(true); return;
      case "won": this.music!.setMood("none"); x.won(); return;
      case "lost": this.music!.setMood("none"); x.lost(); return;
      default: return; // bead (its sound plays when it lands), surge bookkeeping etc.
    }
  }

  private passenger(s: GameState, id: number, mood: Mood, syllables: number, gain = 0.9) {
    const p = s.passengers.find((q) => q.id === id);
    const v = SPECIES_VOICES[(p?.species ?? id) % SPECIES_VOICES.length];
    // Each passenger sounds a little different from others of its species.
    const pitchMul = 0.92 + ((id * 37) % 17) / 100;
    babble(this.eng!, v, { mood, syllables, pan: panX(p?.x ?? 760), key: "pbabble", gain, pitchMul });
  }

  // ---------------------------------------------------------------- things to watch each tick

  private track(s: GameState, dt: number, live: boolean) {
    const x = this.sfx!;
    // Beads landing in the Core.
    const now = new Set<number>();
    let landed = 0;
    for (const b of s.beads) { now.add(b.id); this.beads.set(b.id, { kind: b.kind, t: b.t }); }
    for (const [id, b] of this.beads) {
      if (now.has(id)) continue;
      this.beads.delete(id);
      if (live && s.phase === "stop" && b.t > 0.6) {
        const fill = Math.max(0, s.core.bank.length - 1);
        if (landed < 4) setTimeout(() => x.bead(b.kind, fill, CORE_PAN), landed * 35);
        landed++;
      }
    }

    // Raiders aiming (the barrel glows before a shot).
    const aimingNow = new Set<number>();
    for (const en of s.enemies) {
      if (!en.aiming) continue;
      aimingNow.add(en.id);
      if (live && !this.aiming.has(en.id)) x.aim(panX(en.x));
    }
    this.aiming = aimingNow;

    if (s.phase !== "stop") return;

    // Latched things chewing.
    const latched = new Set<number>();
    for (const en of s.enemies) {
      if (en.mode !== "latched") continue;
      latched.add(en.id);
      const t = (this.chew.get(en.id) ?? rnd(0, 0.4)) - dt;
      if (t <= 0) { if (live) x.gnaw(panX(en.x)); this.chew.set(en.id, rnd(0.32, 0.6)); }
      else this.chew.set(en.id, t);
    }
    for (const id of this.chew.keys()) if (!latched.has(id)) this.chew.delete(id);

    // Shorts fizzing now and then.
    const shorts = new Set<number>();
    for (const d of s.damage) {
      if (d.kind !== "short") continue;
      shorts.add(d.id);
      const t = (this.shortT.get(d.id) ?? rnd(0.6, 1.5)) - dt;
      if (t <= 0) { if (live) x.zap(panX(d.x), 0.3); this.shortT.set(d.id, rnd(0.8, 2.2)); }
      else this.shortT.set(d.id, t);
    }
    for (const id of this.shortT.keys()) if (!shorts.has(id)) this.shortT.delete(id);

    // The reactor crank: ratchet clicks while someone is cranking.
    const cranker = s.crew.find((c) => c.job?.kind === "crank" && c.working);
    if (cranker) {
      this.crankT -= dt;
      if (this.crankT <= 0) {
        this.crankT = 0.11;
        const at = s.things.find((t) => t.id === cranker.job?.id && t.kind === "machine");
        if (live) x.crankClick(at ? at.load : clamp01(1 - s.ship.needle / 0.6), panX(at ? at.x : s.stations.crank.x));
      }
    } else this.crankT = 0;

    // The Moth's wings.
    const m = s.moth;
    if (m && !m.grab) {
      this.wingT -= dt;
      if (this.wingT <= 0) {
        const a = m.attack;
        this.wingT = a ? (a.stage === "tell" ? 0.38 : 0.3) : 0.8;
        const d = Math.hypot(m.x - SHIP_CENTER.x, m.y - SHIP_CENTER.y);
        if (live) x.wing(clamp01(1 - (d - 200) / 900), panX(m.x));
      }
    }

    // The Devourer: creaks as it gets close, a heartbeat in the last 15 s.
    const dv = s.devourer;
    if (s.stop && s.stop.t >= T.arrival && dv.total > 0) {
      const i = 1 - dv.timeLeft / dv.total;
      if (i > 0.45) {
        this.creakT -= dt;
        if (this.creakT <= 0) { if (live) x.creak(0.5 + 0.5 * i); this.creakT = rnd(6, 13) * (1.3 - i); }
      }
      if (dv.timeLeft > 0 && dv.timeLeft < 15) {
        const p = 1 - dv.timeLeft / 15;
        this.heartT -= dt;
        if (this.heartT <= 0) { if (live) x.heartbeat(p); this.heartT = 1.05 - 0.45 * p; }
      } else this.heartT = 0;
    }

    // Passengers chatter quietly now and then.
    const seated = s.passengers.filter((p) => p.mode === "seated");
    if (seated.length) {
      this.chatterT -= dt;
      if (this.chatterT <= 0) {
        this.chatterT = rnd(7, 16) / Math.sqrt(seated.length);
        const p = seated[Math.floor(Math.random() * seated.length)];
        if (live) this.passenger(s, p.id, p.happy ? "plain" : "sleepy", 2 + Math.floor(Math.random() * 2), 0.5);
      }
    }
  }

  // ---------------------------------------------------------------- loops and music

  private drive(s: GameState, dt: number, live: boolean) {
    const L = this.loops!, x = this.sfx!, spook = x.lessSpooky ? 0.55 : 1;
    const g = live ? 1 : 0;
    const inStop = s.phase === "stop";

    // Fires and breaches.
    const fires = inStop ? s.damage.filter((d) => d.kind === "fire") : [];
    const breaches = inStop ? s.damage.filter((d) => d.kind === "breach") : [];
    L.fire.update(g * (fires.length ? 0.35 * Math.sqrt(fires.length / 3) : 0), dt, clamp01(fires.length / 6), avgPan(fires));
    const leaking = breaches.reduce((a, d) => a + (d.plated ? 0.4 : 1), 0);
    L.breach.update(g * (leaking ? 0.22 * Math.min(1.6, Math.sqrt(leaking)) : 0), dt, clamp01(leaking / 4), avgPan(breaches));

    // The Devourer.
    const dv = s.devourer;
    let near = 0;
    if (inStop && s.stop && dv.total > 0) near = s.stop.t < T.arrival ? 0 : 1 - dv.timeLeft / dv.total;
    L.devourer.update(g * spook * (inStop ? 0.05 + 0.17 * near * near : 0), dt, near);
    const warn = inStop && dv.timeLeft > 0 && dv.timeLeft < 15 ? 1 - dv.timeLeft / 15 : 0;
    L.warn.update(g * spook * 0.35 * warn, dt, warn);
    this.music!.setThin(inStop ? clamp01((near - 0.35) / 0.65) : 0);

    // The lever, ready to pull.
    const leverReady = inStop && s.jump.full && s.stop?.kind !== "boss";
    L.lever.update(g * (leverReady ? 0.15 : 0), dt, s.stations.lever.progress, panX(s.stations.lever.x));

    // Raider engines.
    const raiders = inStop ? s.enemies.filter((en) => en.kind === "raider") : [];
    let close = 0;
    for (const r of raiders) close = Math.max(close, clamp01(1 - (Math.hypot(r.x - SHIP_CENTER.x, r.y - SHIP_CENTER.y) - 300) / 900));
    L.raider.update(g * (raiders.length ? 0.16 * Math.min(1.5, Math.sqrt(raiders.length)) * (0.4 + 0.6 * close) : 0), dt,
      clamp01(raiders.length / 4), avgPan(raiders));

    // The Moth's grip.
    const grab = s.moth?.grab;
    const cutting = !!grab && s.crew.some((c) => c.job?.kind === "hatch" && c.working);
    L.grab.update(g * (grab ? 0.2 * spook : 0), dt, cutting ? Math.max(0.05, grab!.progress) : 0);

    // The fork: wind as the nose swings.
    const f = s.phase === "fork" ? s.fork : null;
    L.wind.update(g * (f ? 0.05 + 0.35 * clamp01(Math.abs(f.noseVel) * 1.5) : 0), dt, f ? clamp01((f.nose + 0.9) / 1.8) : 0, f ? f.nose * 0.8 : 0);
    if (f) {
      if (live && f.timeLeft < 3.5 && Math.ceil(f.timeLeft) !== Math.ceil(this.forkLeft)) x.countdown(f.timeLeft < 1);
      this.forkLeft = f.timeLeft;
    } else this.forkLeft = 99;

    // The ship's hum.
    const hum = inStop || s.phase === "lobby" || s.phase === "launch";
    L.hearth.update(g * (hum ? 0.06 : 0), dt, s.ship.burning ? 1 : Math.abs(s.ship.steer) * 0.4);

    // The shop: pointer ticks, the hold-to-buy tone, "nope", the countdown.
    this.shop(s, dt, live);
  }

  private shop(s: GameState, dt: number, live: boolean) {
    const L = this.loops!, x = this.sfx!;
    const shop = s.phase === "shop" || s.phase === "port" ? s.shop : null;
    for (let i = 0; i < L.hold.length; i++) {
      let level = 0, p = 0;
      if (shop && i < s.crew.length) {
        const over = shop.over[i] ?? -1, hold = shop.hold[i] ?? 0;
        const it = over >= 0 ? shop.items[over] : null;
        if (live && over >= 0 && over !== (this.shopOver[i] ?? -1)) x.tick(i % 5);
        const prevHold = this.shopHold[i] ?? 0;
        if (it && hold > 0) {
          const need = it.kind === "ready" ? T.readyHold : T.buyHold;
          const ok = it.kind === "ready" || canBuy(s, it);
          p = clamp01(hold / need);
          level = ok ? 0.12 : 0.04;
        }
        if (live && it && prevHold > 0 && hold === -1 && it.kind !== "ready") {
          const bought = s.events.some((ev) => ev.type === "buy" && ev.crew === i);
          if (!bought) x.nope();
        }
        if (live && it && prevHold > 0 && hold === -1 && it.kind === "ready" && !shop.ready[i]) x.tick(0);
        this.shopOver[i] = over;
        this.shopHold[i] = hold;
      }
      L.hold[i].update(live ? level : 0, dt, p, s.crew[i] ? (shop ? (s.crew[i].pointer.x - 0.5) * 0.8 : 0) : 0);
    }
    if (shop && shop.countdown !== null) {
      if (live && this.countdown !== null && shop.countdown < 5 && Math.ceil(shop.countdown) !== Math.ceil(this.countdown)) x.countdown(shop.countdown < 1);
      this.countdown = shop.countdown;
    } else this.countdown = null;
    if (!shop) { this.shopOver = []; this.shopHold = []; }
  }
}

function moodOf(s: GameState): MusicMood {
  switch (s.phase) {
    case "lobby": case "launch": return "lobby";
    case "stop": case "system": return s.stop?.kind === "boss" ? "boss" : "stop";
    case "shop": case "build": return "shop";
    case "port": return "port";
    case "fork": case "twist": return "fork";
    case "jump": return "none";
    case "won": case "lost": return "none";
  }
}

function avgPan(list: { x: number }[]) {
  if (!list.length) return 0;
  return panX(list.reduce((a, d) => a + d.x, 0) / list.length);
}
