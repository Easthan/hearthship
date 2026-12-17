// Quiet generative music, one mood per phase: a cozy, sparse pad and music-box loop for stops,
// calmer for the shop and port, tense for the boss. Nothing is a fixed recording; the melody is a
// gentle random walk over each chord, so it never quite repeats.
//
// The Devourer thins it (design §1: "the music thins"): `setThin(0..1)` drops notes, closes
// the filter and takes the bass away as time runs out.

import { type Ctx, type Engine, mtof } from "./engine.ts";

export type MusicMood = "none" | "lobby" | "stop" | "shop" | "port" | "fork" | "boss";

interface MoodDef {
  bpm: number;
  /** Chords as MIDI notes (pad voicing). */
  chords: number[][];
  barsPerChord: number;
  /** Notes the music box may play over each chord (same index as chords). */
  melody: number[][];
  /** Chance of a melody note on each eighth (on-beat; off-beats get half). */
  density: number;
  padGain: number;
  padCutoff: number;
  boxGain: number;
  /** Bass: "bar" (one soft note a bar), "pulse" (eighths, the boss) or none. */
  bass: "bar" | "pulse" | null;
  bassGain: number;
  /** A soft low drum on the first beat every N bars (0 = none). */
  drumEvery: number;
  level: number;
}

// D major for the light, D minor for the boss. MIDI: D3 = 50, D4 = 62, D5 = 74.
const MOODS: Record<Exclude<MusicMood, "none">, MoodDef> = {
  stop: {
    bpm: 76,
    chords: [[50, 57, 62, 66, 76], [55, 62, 67, 71, 74], [47, 54, 62, 66, 69], [57, 62, 64, 69, 73]],
    barsPerChord: 2,
    melody: [[74, 76, 78, 81, 83, 86], [74, 79, 81, 83, 86], [71, 74, 76, 78, 81, 83], [73, 76, 78, 81, 85]],
    density: 0.32, padGain: 0.05, padCutoff: 1100, boxGain: 0.11, bass: "bar", bassGain: 0.16, drumEvery: 0, level: 1,
  },
  lobby: {
    bpm: 66,
    chords: [[50, 57, 62, 66, 69], [55, 59, 62, 66, 71]],
    barsPerChord: 2,
    melody: [[74, 78, 81, 86], [74, 79, 83, 86]],
    density: 0.3, padGain: 0.045, padCutoff: 1000, boxGain: 0.12, bass: "bar", bassGain: 0.12, drumEvery: 0, level: 1,
  },
  shop: {
    bpm: 60,
    chords: [[50, 57, 61, 66, 69], [55, 59, 62, 66, 69]],
    barsPerChord: 2,
    melody: [[73, 74, 78, 81], [71, 74, 78, 83]],
    density: 0.18, padGain: 0.05, padCutoff: 900, boxGain: 0.1, bass: "bar", bassGain: 0.1, drumEvery: 0, level: 0.9,
  },
  fork: {
    bpm: 60,
    chords: [[50, 57, 62, 64, 69]],
    barsPerChord: 2,
    melody: [[74, 76, 81]],
    density: 0.1, padGain: 0.045, padCutoff: 800, boxGain: 0.08, bass: null, bassGain: 0, drumEvery: 0, level: 0.8,
  },
  port: {
    bpm: 58,
    chords: [[50, 57, 62, 66, 73], [55, 62, 66, 71], [52, 59, 62, 67, 71], [57, 61, 64, 69]],
    barsPerChord: 2,
    melody: [[74, 78, 81, 85], [74, 78, 79, 83], [71, 74, 76, 79], [73, 76, 81]],
    density: 0.22, padGain: 0.055, padCutoff: 1000, boxGain: 0.11, bass: "bar", bassGain: 0.13, drumEvery: 0, level: 1,
  },
  boss: {
    bpm: 84,
    chords: [[50, 57, 62, 65, 76], [46, 53, 62, 65, 69], [43, 55, 62, 67, 70], [45, 57, 61, 64, 69]],
    barsPerChord: 2,
    melody: [[74, 77, 79, 81, 84], [74, 77, 81, 82], [74, 79, 82, 86], [73, 76, 81, 85]],
    density: 0.2, padGain: 0.05, padCutoff: 800, boxGain: 0.08, bass: "pulse", bassGain: 0.11, drumEvery: 2, level: 1,
  },
};

/** Start a short-lived voice: build nodes, then stop every source at `end`. */
function voice(c: Ctx, end: number, fn: (src: <T extends AudioScheduledSourceNode>(n: T) => T) => void) {
  const list: AudioScheduledSourceNode[] = [];
  fn((n) => { list.push(n); return n; });
  for (const s of list) s.stop(end);
}

export class Music {
  private mood: MusicMood = "none";
  private bus: GainNode | null = null;
  private lp: BiquadFilterNode | null = null;
  private step = 0;
  private nextAt = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private thin = 0;
  private lastNote = 3;
  private running = false;

  constructor(private eng: Engine) {}

  /** Start the scheduler (call after the context is running). */
  start() {
    if (this.running) return;
    this.running = true;
    this.timer = setInterval(() => this.schedule(), 90);
  }

  stop() {
    this.running = false;
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  get current() { return this.mood; }

  /** Change mood: the old one fades out over ~2 s while the new one fades in. */
  setMood(m: MusicMood) {
    if (m === this.mood) return;
    const e = this.eng, t = e.now;
    if (this.bus) {
      const old = this.bus;
      old.gain.cancelScheduledValues(t);
      old.gain.setValueAtTime(old.gain.value, t);
      old.gain.setTargetAtTime(0, t, 0.6);
      setTimeout(() => { try { old.disconnect(); } catch { /* gone */ } }, 6000);
    }
    this.mood = m;
    this.bus = null; this.lp = null;
    if (m === "none") return;
    const def = MOODS[m];
    const bus = e.ctx.createGain();
    bus.gain.setValueAtTime(0, t);
    bus.gain.setTargetAtTime(def.level, t + 0.2, 0.8);
    const lp = e.ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 9000;
    lp.connect(bus);
    bus.connect(e.music);
    const send = e.ctx.createGain(); send.gain.value = 0.45;
    bus.connect(send); send.connect(e.reverbIn);
    this.bus = bus; this.lp = lp;
    this.step = 0;
    this.nextAt = t + 0.3;
  }

  /** 0..1: how close the Devourer is. Thins the music out. */
  setThin(x: number) {
    this.thin = Math.max(0, Math.min(1, x));
    if (this.lp) this.lp.frequency.setTargetAtTime(9000 - 7800 * this.thin * this.thin, this.eng.now, 0.8);
  }

  /** Schedule notes up to `until` seconds (context time). The timer calls this with a short
   *  lookahead; the test bench calls it directly to render music offline. */
  scheduleUntil(until: number) {
    if (!this.bus || this.mood === "none") return;
    const def = MOODS[this.mood as Exclude<MusicMood, "none">];
    const eighth = 60 / def.bpm / 2;
    while (this.nextAt < until) {
      this.playStep(def, this.step, this.nextAt, eighth);
      this.step++;
      this.nextAt += eighth;
    }
  }

  private schedule() {
    const now = this.eng.now;
    if (this.nextAt < now - 0.25) this.nextAt = now + 0.05; // the tab slept: don't burst
    this.scheduleUntil(now + 0.45);
  }

  private playStep(def: MoodDef, step: number, t: number, eighth: number) {
    const bar = Math.floor(step / 8), pos = step % 8;
    const chordIdx = Math.floor(bar / def.barsPerChord) % def.chords.length;
    const chord = def.chords[chordIdx];
    const chordLen = eighth * 8 * def.barsPerChord;
    const thin = this.thin;
    const dest = this.lp!;

    // Pad at the start of each chord.
    if (pos === 0 && bar % def.barsPerChord === 0) this.pad(dest, chord, t, chordLen, def, thin);

    // Bass.
    if (def.bass === "bar" && pos === 0 && thin < 0.75) this.bassNote(dest, chord[0] - 12, t, eighth * 7, def.bassGain * (1 - thin));
    if (def.bass === "pulse") {
      const accent = pos === 0 ? 1 : pos % 2 === 0 ? 0.7 : 0.5;
      this.bassNote(dest, chord[0] - 12, t, eighth * 0.9, def.bassGain * accent);
    }
    if (def.drumEvery && pos === 0 && bar % def.drumEvery === 0) this.drum(dest, t);

    // Music box: a sparse random walk over the chord's notes. Phrases breathe: the last bar of
    // every four is quieter.
    const phraseEnd = bar % 4 === 3;
    let p = def.density * (pos % 2 === 0 ? 1 : 0.45) * (phraseEnd ? 0.4 : 1) * (1 - 0.85 * thin);
    if (pos === 0) p *= 1.3;
    if (Math.random() < p) {
      const pool = def.melody[chordIdx];
      const stepBy = Math.random() < 0.6 ? (Math.random() < 0.5 ? -1 : 1) : (Math.random() < 0.5 ? -2 : 2);
      this.lastNote = Math.max(0, Math.min(pool.length - 1, this.lastNote + stepBy));
      const m = pool[this.lastNote];
      const vel = 0.7 + Math.random() * 0.3;
      this.box(dest, m, t, def.boxGain * vel * (1 - 0.5 * thin));
      // Now and then a soft echo an octave down.
      if (Math.random() < 0.15) this.box(dest, m - 12, t + eighth, def.boxGain * 0.45);
    }
  }

  private pad(dest: AudioNode, chord: number[], t: number, len: number, def: MoodDef, thin: number) {
    const c = this.eng.ctx;
    const end = t + len + 2.5;
    voice(c, end, (src) => {
      const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 0.6;
      lp.frequency.setValueAtTime(def.padCutoff * 0.6, t);
      lp.frequency.linearRampToValueAtTime(def.padCutoff * (1 - 0.5 * thin), t + len * 0.5);
      lp.frequency.linearRampToValueAtTime(def.padCutoff * 0.6, t + len);
      const g = c.createGain();
      const peak = def.padGain * (1 - 0.4 * thin);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + Math.min(1.6, len * 0.3));
      g.gain.setValueAtTime(peak, t + len - 0.2);
      g.gain.setTargetAtTime(0, t + len - 0.2, 0.7);
      lp.connect(g); g.connect(dest);
      const notes = thin > 0.6 ? chord.slice(0, 3) : chord;
      for (const m of notes) {
        for (const det of [-6, 6]) {
          const o = src(c.createOscillator());
          o.type = m < 55 ? "triangle" : "sawtooth";
          o.frequency.value = mtof(m);
          o.detune.value = det + (Math.random() - 0.5) * 4;
          const og = c.createGain(); og.gain.value = 1 / notes.length;
          o.connect(og); og.connect(lp);
          o.start(t);
        }
      }
    });
  }

  /** A music-box tine: sine plus a quiet inharmonic partial, quick attack, long soft decay. */
  private box(dest: AudioNode, m: number, t: number, g: number) {
    const c = this.eng.ctx, f = mtof(m), d = 1.6;
    voice(c, t + d + 0.2, (src) => {
      const a = src(c.createOscillator()); a.frequency.value = f;
      const b = src(c.createOscillator()); b.frequency.value = f * 4.07;
      const h = src(c.createOscillator()); h.frequency.value = f * 2;
      const ga = c.createGain(), gb = c.createGain(), gh = c.createGain();
      ga.gain.setValueAtTime(0, t); ga.gain.linearRampToValueAtTime(g, t + 0.004); ga.gain.setTargetAtTime(0, t + 0.004, d / 4);
      gb.gain.setValueAtTime(0, t); gb.gain.linearRampToValueAtTime(g * 0.18, t + 0.002); gb.gain.setTargetAtTime(0, t + 0.002, 0.05);
      gh.gain.setValueAtTime(0, t); gh.gain.linearRampToValueAtTime(g * 0.12, t + 0.004); gh.gain.setTargetAtTime(0, t + 0.004, d / 8);
      a.connect(ga); b.connect(gb); h.connect(gh);
      ga.connect(dest); gb.connect(dest); gh.connect(dest);
      a.start(t); b.start(t); h.start(t);
    });
  }

  private bassNote(dest: AudioNode, m: number, t: number, len: number, g: number) {
    const c = this.eng.ctx;
    voice(c, t + len + 0.6, (src) => {
      const o = src(c.createOscillator()); o.type = "triangle"; o.frequency.value = mtof(m);
      const s = src(c.createOscillator()); s.type = "sine"; s.frequency.value = mtof(m);
      const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 420;
      const gg = c.createGain();
      gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(g, t + 0.02);
      gg.gain.setTargetAtTime(g * 0.5, t + 0.02, 0.25);
      gg.gain.setTargetAtTime(0, t + len, 0.12);
      o.connect(lp); s.connect(lp); lp.connect(gg); gg.connect(dest);
      o.start(t); s.start(t);
    });
  }

  /** A soft low drum (boss): a felt-mallet thump. */
  private drum(dest: AudioNode, t: number) {
    const c = this.eng.ctx;
    voice(c, t + 1, (src) => {
      const o = src(c.createOscillator()); o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.3);
      const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.3, t + 0.01); g.gain.setTargetAtTime(0, t + 0.01, 0.15);
      o.connect(g); g.connect(dest); o.start(t);
    });
  }
}
