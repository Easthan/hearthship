// Continuous sounds driven by the state each frame: fires crackling, breaches hissing, the
// Devourer's rumble and its warning swell, the jump lever's hum, raider engines, the Moth's grip,
// the fork's wind, the shop's hold-to-buy tone and the little ship's own hum.
//
// A Loop builds its nodes when it first gets a level above zero and tears them down after it
// has been silent for a while, so idle loops cost nothing.

import { type Ctx, type Engine, makeCrackle, mtof } from "./engine.ts";

interface Running {
  /** Set a 0..1 parameter (pitch, brightness...) smoothly. */
  set(p: number, t: number): void;
  stop(t: number): void;
}

type Maker = (eng: Engine, out: GainNode, t: number) => Running;

export class Loop {
  private run: Running | null = null;
  private out: GainNode | null = null;
  private pan: StereoPannerNode | null = null;
  private quiet = 0;
  private level = 0;

  constructor(private eng: Engine, private make: Maker, private dest: AudioNode, private smooth = 0.15) {}

  /** level: 0..1 loudness (already scaled by the caller); p: the loop's 0..1 parameter. */
  update(level: number, dt: number, p = 0, pan = 0) {
    const e = this.eng, t = e.now;
    if (level > 0.0005 && !this.run) {
      this.out = e.ctx.createGain();
      this.out.gain.value = 0;
      this.pan = e.ctx.createStereoPanner();
      this.out.connect(this.pan); this.pan.connect(this.dest);
      this.run = this.make(e, this.out, t);
    }
    if (!this.run || !this.out || !this.pan) return;
    if (Math.abs(level - this.level) > 0.0005) this.out.gain.setTargetAtTime(level, t, this.smooth);
    this.level = level;
    this.pan.pan.setTargetAtTime(pan, t, 0.2);
    this.run.set(p, t);
    if (level <= 0.0005) {
      this.quiet += dt;
      if (this.quiet > 2) this.stop();
    } else this.quiet = 0;
  }

  stop() {
    if (!this.run) return;
    const t = this.eng.now;
    this.out!.gain.setTargetAtTime(0, t, 0.05);
    this.run.stop(t + 0.3);
    const out = this.out!, pan = this.pan!;
    setTimeout(() => { try { out.disconnect(); pan.disconnect(); } catch { /* gone */ } }, 600);
    this.run = null; this.out = null; this.pan = null; this.level = 0; this.quiet = 0;
  }
}

// ------------------------------------------------------------------ helpers

function osc(c: Ctx, type: OscillatorType, f: number, t: number) {
  const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.start(t); return o;
}
function filter(c: Ctx, type: BiquadFilterType, f: number, q = 1) {
  const x = c.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x;
}
function gain(c: Ctx, g: number) { const x = c.createGain(); x.gain.value = g; return x; }
function noise(eng: Engine, kind: "white" | "pink" | "brown", t: number) {
  const n = eng.ctx.createBufferSource();
  n.buffer = kind === "white" ? eng.noise : kind === "pink" ? eng.pink : eng.brown;
  n.loop = true;
  n.start(t, Math.random() * (n.buffer.duration - 0.5));
  return n;
}
const stopAll = (srcs: AudioScheduledSourceNode[], t: number) => { for (const s of srcs) { try { s.stop(t); } catch { /* fine */ } } };

let crackleBuf: AudioBuffer | null = null;

// ------------------------------------------------------------------ the loops

/** Fires: a crackling loop. p = how many fires (0..1), it gets brighter and busier. */
export const fireLoop: Maker = (eng, out, t) => {
  const c = eng.ctx;
  crackleBuf ??= makeCrackle(c, 4);
  const a = c.createBufferSource(); a.buffer = crackleBuf; a.loop = true; a.start(t, Math.random() * 3);
  const b = c.createBufferSource(); b.buffer = crackleBuf; b.loop = true; b.playbackRate.value = 0.83; b.start(t, Math.random() * 3);
  const lp = filter(c, "lowpass", 1500, 0.7);
  const bg = gain(c, 0);
  a.connect(lp); b.connect(bg); bg.connect(lp);
  // A low roar under it.
  const roar = noise(eng, "brown", t);
  const rf = filter(c, "lowpass", 260);
  const rg = gain(c, 0.25);
  roar.connect(rf); rf.connect(rg); rg.connect(out);
  lp.connect(out);
  return {
    set(p, t) { lp.frequency.setTargetAtTime(1300 + 2200 * p, t, 0.3); bg.gain.setTargetAtTime(p * 0.9, t, 0.3); },
    stop(t) { stopAll([a, b, roar], t); },
  };
};

/** Breaches: air hissing out, with a slow wobble. */
export const breachLoop: Maker = (eng, out, t) => {
  const c = eng.ctx;
  const n = noise(eng, "pink", t);
  const bp = filter(c, "bandpass", 3000, 0.8);
  const lfo = osc(c, "sine", 0.31, t);
  const lg = gain(c, 700);
  lfo.connect(lg); lg.connect(bp.frequency);
  const whistle = osc(c, "sine", 1900, t);
  const wg = gain(c, 0.012);
  const wl = osc(c, "sine", 0.2, t);
  const wlg = gain(c, 40);
  wl.connect(wlg); wlg.connect(whistle.frequency);
  n.connect(bp); bp.connect(out); whistle.connect(wg); wg.connect(out);
  return {
    set(p, t) { bp.frequency.setTargetAtTime(2600 + 1200 * p, t, 0.4); },
    stop(t) { stopAll([n, lfo, whistle, wl], t); },
  };
};

/** The Devourer: a low rumble with slow beating. p = 0..1 how close it is (darker to deeper). */
export const devourerLoop: Maker = (eng, out, t) => {
  const c = eng.ctx;
  const n = noise(eng, "brown", t);
  const lp = filter(c, "lowpass", 140, 0.8);
  n.connect(lp); lp.connect(out);
  const s1 = osc(c, "sine", 36.7, t), s2 = osc(c, "sine", 37.4, t), s3 = osc(c, "triangle", 55, t);
  const sg = gain(c, 0.5), s3g = gain(c, 0.12);
  s3.connect(s3g); s3g.connect(out);
  // A slow swell in the rumble, like something breathing.
  const lfo = osc(c, "sine", 0.11, t);
  const lg = gain(c, 0.25);
  const breath = gain(c, 0.75);
  lfo.connect(lg); lg.connect(breath.gain);
  s1.connect(sg); s2.connect(sg); sg.connect(breath); breath.connect(out);
  return {
    set(p, t) { lp.frequency.setTargetAtTime(110 + 220 * p, t, 0.5); s3g.gain.setTargetAtTime(0.05 + 0.2 * p, t, 0.5); lfo.frequency.setTargetAtTime(0.08 + 0.25 * p, t, 0.5); },
    stop(t) { stopAll([n, s1, s2, s3, lfo], t); },
  };
};

/** The last 15 s: a warning swell, a soft dissonant cluster pulsing faster. p = 0..1 urgency. */
export const warnLoop: Maker = (eng, out, t) => {
  const c = eng.ctx;
  const lp = filter(c, "lowpass", 500, 1.5);
  const trem = gain(c, 0.6);
  const lfo = osc(c, "sine", 1, t);
  const lg = gain(c, 0.4);
  lfo.connect(lg); lg.connect(trem.gain);
  lp.connect(trem); trem.connect(out);
  const notes = [50, 51, 57, 62].map((m, i) => {
    const o = osc(c, i % 2 ? "triangle" : "sawtooth", mtof(m), t);
    o.detune.value = (Math.random() - 0.5) * 12;
    const g = gain(c, i === 1 ? 0.05 : 0.09);
    o.connect(g); g.connect(lp);
    return o;
  });
  return {
    set(p, t) {
      lfo.frequency.setTargetAtTime(1 + 2.2 * p, t, 0.3);
      lp.frequency.setTargetAtTime(350 + 1100 * p, t, 0.3);
      notes.forEach((o, i) => o.frequency.setTargetAtTime(mtof([50, 51, 57, 62][i] + 2 * p), t, 0.5));
    },
    stop(t) { stopAll([lfo, ...notes], t); },
  };
};

/** The jump lever is ready: a gentle pulsing hum. p = pull progress (it rises as you pull). */
export const leverLoop: Maker = (eng, out, t) => {
  const c = eng.ctx;
  const trem = gain(c, 0.65);
  const lfo = osc(c, "sine", 1.6, t);
  const lg = gain(c, 0.35);
  lfo.connect(lg); lg.connect(trem.gain);
  trem.connect(out);
  const base = [50, 57, 62];
  const os = base.map((m, i) => {
    const o = osc(c, i === 2 ? "triangle" : "sine", mtof(m), t);
    const g = gain(c, [0.35, 0.22, 0.08][i]);
    o.connect(g); g.connect(trem);
    return o;
  });
  return {
    set(p, t) {
      os.forEach((o, i) => o.frequency.setTargetAtTime(mtof(base[i] + 7 * p), t, 0.08));
      lfo.frequency.setTargetAtTime(1.6 + 6 * p, t, 0.1);
    },
    stop(t) { stopAll([lfo, ...os], t); },
  };
};

/** Raider engines: a soft putter. p = 0..1 how many and how fast. */
export const raiderLoop: Maker = (eng, out, t) => {
  const c = eng.ctx;
  const lp = filter(c, "lowpass", 600, 2);
  const amp = gain(c, 0.5);
  const putt = osc(c, "square", 14, t);
  const pg = gain(c, 0.4);
  putt.connect(pg); pg.connect(amp.gain);
  const a = osc(c, "sawtooth", 62, t), b = osc(c, "sawtooth", 63.7, t);
  const g = gain(c, 0.4);
  a.connect(g); b.connect(g); g.connect(lp); lp.connect(amp); amp.connect(out);
  return {
    set(p, t) {
      a.frequency.setTargetAtTime(58 + 20 * p, t, 0.3); b.frequency.setTargetAtTime(60 + 21 * p, t, 0.3);
      putt.frequency.setTargetAtTime(12 + 8 * p, t, 0.3); lp.frequency.setTargetAtTime(500 + 500 * p, t, 0.3);
    },
    stop(t) { stopAll([putt, a, b], t); },
  };
};

/** The Moth holds the ship: a low purr and straining hull; p = cut-free progress (a cutter grinds). */
export const grabLoop: Maker = (eng, out, t) => {
  const c = eng.ctx;
  const purr = osc(c, "sawtooth", 46, t);
  const lp = filter(c, "lowpass", 220, 2);
  const amp = gain(c, 0.5);
  const flutter = osc(c, "sine", 21, t);
  const fg = gain(c, 0.45);
  flutter.connect(fg); fg.connect(amp.gain);
  purr.connect(lp); lp.connect(amp); amp.connect(out);
  // The cutter at the airlock.
  const n = noise(eng, "white", t);
  const bp = filter(c, "bandpass", 2400, 3);
  const cg = gain(c, 0);
  const grind = osc(c, "square", 9, t);
  const gg = gain(c, 0.5);
  grind.connect(gg); gg.connect(cg.gain);
  n.connect(bp); bp.connect(cg); cg.connect(out);
  return {
    set(p, t) {
      cg.gain.setTargetAtTime(p > 0 ? 0.08 : 0, t, 0.1);
      bp.frequency.setTargetAtTime(2000 + 2000 * p, t, 0.2);
      purr.frequency.setTargetAtTime(46 - 8 * p, t, 0.3);
    },
    stop(t) { stopAll([purr, flutter, n, grind], t); },
  };
};

/** The fork: wind as the nose turns. p = -1..1 where the nose points (mapped 0..1). */
export const windLoop: Maker = (eng, out, t) => {
  const c = eng.ctx;
  const n = noise(eng, "pink", t);
  const bp = filter(c, "bandpass", 600, 1.4);
  n.connect(bp); bp.connect(out);
  return {
    set(p, t) { bp.frequency.setTargetAtTime(400 + 1800 * p, t, 0.15); },
    stop(t) { stopAll([n], t); },
  };
};

/** Hold-to-buy: a tone rising as the hold fills (p = 0..1). */
export const holdLoop: Maker = (eng, out, t) => {
  const c = eng.ctx;
  const o = osc(c, "triangle", mtof(62), t);
  const o2 = osc(c, "sine", mtof(74), t);
  const vib = osc(c, "sine", 7, t);
  const vg = gain(c, 4);
  vib.connect(vg); vg.connect(o.frequency);
  const g2 = gain(c, 0.3);
  o.connect(out); o2.connect(g2); g2.connect(out);
  return {
    set(p, t) {
      o.frequency.setTargetAtTime(mtof(62 + 12 * p), t, 0.03);
      o2.frequency.setTargetAtTime(mtof(74 + 12 * p), t, 0.03);
      vib.frequency.setTargetAtTime(7 + 8 * p, t, 0.05);
    },
    stop(t) { stopAll([o, o2, vib], t); },
  };
};

/** The little ship's own warm hum (the hearth), under everything in a stop. p = engines burning. */
export const hearthLoop: Maker = (eng, out, t) => {
  const c = eng.ctx;
  const a = osc(c, "sine", 55, t), b = osc(c, "sine", 110.4, t);
  const ga = gain(c, 0.6), gb = gain(c, 0.25);
  a.connect(ga); b.connect(gb); ga.connect(out); gb.connect(out);
  const n = noise(eng, "brown", t);
  const lp = filter(c, "lowpass", 180);
  const ng = gain(c, 0.3);
  n.connect(lp); lp.connect(ng); ng.connect(out);
  return {
    set(p, t) { lp.frequency.setTargetAtTime(180 + 700 * p, t, 0.2); ng.gain.setTargetAtTime(0.3 + 0.9 * p, t, 0.2); },
    stop(t) { stopAll([a, b, n], t); },
  };
};
