// The audio engine under Hearthship's sound: one AudioContext, the mix buses, a voice limiter,
// ducking, a soft reverb, and small building blocks (tones, noise bursts, bells) the sounds are
// made from. Everything is synthesized; there are no audio files.
//
// Signal flow:
//
//   one-shot voices --+--> sfx bus ---------------------+
//   loops ------------+                                  |
//   tells -------------> tell bus (never stolen) ------+-+--> mix --> glue compressor --> limiter --> master --> out
//   music voices -------> music bus --> duck gain -----+ |
//   reverb sends -------> reverb (convolver) ------------+
//
// The glue compressor keeps the mix together; the limiter after it stops clipping when a lot
// happens at once. Loud moments call duck() to push the music down for a moment.

export type Ctx = BaseAudioContext;

/** How important a one-shot is when voices run out. Tells are never dropped (design §11:
 *  "tells > sound effects > voice"). */
export const PRI = { ui: 1, voice: 1, small: 2, normal: 3, big: 4, tell: 5 } as const;

const MAX_VOICES = 30;

interface Voice {
  key: string;
  pri: number;
  start: number;
  end: number;
  out: GainNode;
  sources: AudioScheduledSourceNode[];
}

/** Anything a sound builder needs: where to plug in, when to start, and a way to register
 *  sources so the voice can be stopped and cleaned up. */
export interface Build {
  ctx: Ctx;
  /** Connect your nodes here (it's the voice's own gain, panned and sent to reverb). */
  out: AudioNode;
  t: number;
  /** Register a source (oscillator / buffer) so it is stopped when the voice ends or is stolen. */
  src<T extends AudioScheduledSourceNode>(n: T): T;
}

export interface PlayOpts {
  /** Group name for per-sound caps and rate limiting. */
  key: string;
  pri?: number;
  /** Seconds the sound lasts (the voice is freed after this). */
  dur: number;
  gain?: number;
  /** -1..1 */
  pan?: number;
  /** 0..1 reverb send. */
  wet?: number;
  /** Start this many seconds from now. */
  delay?: number;
  /** Most voices of this key at once (older ones are stolen). */
  cap?: number;
  /** Skip if another voice of this key started less than this many seconds ago. */
  gap?: number;
  /** Send to the tell bus (never stolen, never dropped). */
  tell?: boolean;
}

export class Engine {
  readonly ctx: Ctx;
  readonly out: GainNode; // master (user volume)
  readonly mix: GainNode;
  readonly sfx: GainNode; // user sfx volume
  readonly tells: GainNode;
  readonly music: GainNode; // user music volume
  readonly musicDuck: GainNode;
  readonly reverb: ConvolverNode;
  readonly reverbIn: GainNode;
  readonly noise: AudioBuffer;
  readonly pink: AudioBuffer;
  readonly brown: AudioBuffer;
  private voices: Voice[] = [];
  private lastStart = new Map<string, number>();
  private duckLevel = 1;
  private duckUntil = 0;

  /** `bare`: no glue compressor or limiter (the test bench uses it to measure raw levels). */
  constructor(ctx: Ctx, opts: { bare?: boolean } = {}) {
    this.ctx = ctx;
    const c = ctx;
    this.out = c.createGain();
    this.out.gain.value = 0.8;
    // Limiter: fast, hard knee, high ratio, just under 0 dBFS.
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -4; limiter.knee.value = 0; limiter.ratio.value = 20;
    limiter.attack.value = 0.002; limiter.release.value = 0.12;
    // Glue: gentle.
    const glue = c.createDynamicsCompressor();
    glue.threshold.value = -20; glue.knee.value = 14; glue.ratio.value = 3;
    glue.attack.value = 0.01; glue.release.value = 0.3;
    this.mix = c.createGain();
    this.mix.gain.value = 0.9;
    if (opts.bare) this.mix.connect(this.out);
    else { this.mix.connect(glue); glue.connect(limiter); limiter.connect(this.out); }
    this.out.connect(c.destination);

    this.sfx = c.createGain(); this.sfx.connect(this.mix);
    this.tells = c.createGain(); this.tells.connect(this.sfx);
    this.music = c.createGain(); this.music.gain.value = 0.7;
    this.musicDuck = c.createGain();
    this.music.connect(this.musicDuck); this.musicDuck.connect(this.mix);

    this.noise = makeNoise(c, 2.5, "white");
    this.pink = makeNoise(c, 3, "pink");
    this.brown = makeNoise(c, 4, "brown");

    this.reverb = c.createConvolver();
    this.reverb.buffer = makeImpulse(c, 2.2);
    this.reverbIn = c.createGain();
    this.reverbIn.gain.value = 0.5;
    const revOut = c.createGain(); revOut.gain.value = 0.7;
    // Darken what goes into the reverb a little (warm, storybook, not a bright plate).
    const revLp = c.createBiquadFilter(); revLp.type = "lowpass"; revLp.frequency.value = 4200;
    this.reverbIn.connect(revLp); revLp.connect(this.reverb); this.reverb.connect(revOut); revOut.connect(this.mix);
  }

  get now() { return this.ctx.currentTime; }

  setVolumes(master: number, music: number, sfx: number) {
    const t = this.now;
    this.out.gain.setTargetAtTime(clamp01(master), t, 0.05);
    this.music.gain.setTargetAtTime(clamp01(music) * 0.7, t, 0.05);
    this.sfx.gain.setTargetAtTime(clamp01(sfx), t, 0.05);
  }

  /** Push the music down by `depth` (0..1) for `hold` seconds, then let it come back. */
  duck(depth: number, hold: number) {
    const t = this.now;
    const level = 1 - clamp01(depth) * 0.85;
    const active = t < this.duckUntil;
    const nextLevel = active ? Math.min(level, this.duckLevel) : level;
    const nextUntil = Math.max(active ? this.duckUntil : 0, t + hold);
    if (active && nextLevel === this.duckLevel && nextUntil === this.duckUntil) return;
    this.duckLevel = nextLevel;
    this.duckUntil = nextUntil;
    const g = this.musicDuck.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.setTargetAtTime(this.duckLevel, t, 0.04);
    g.setTargetAtTime(1, this.duckUntil, 0.6);
  }

  /** Called every frame: forget finished voices and reset the duck once it's over. */
  tidy() {
    const t = this.now;
    if (this.voices.length) this.voices = this.voices.filter((v) => v.end > t);
    if (t > this.duckUntil) this.duckLevel = 1;
  }

  activeVoices() { return this.voices.length; }

  /**
   * Play a one-shot sound. `build` wires up nodes into `b.out` starting at `b.t`. Returns false if
   * it was skipped (rate limit, or no voice free for its priority).
   */
  play(o: PlayOpts, build: (b: Build) => void): boolean {
    const t0 = this.now + (o.delay ?? 0) + 0.005;
    const pri = o.tell ? PRI.tell : o.pri ?? PRI.normal;
    this.tidy();
    if (o.gap) {
      const last = this.lastStart.get(o.key);
      if (last !== undefined && t0 - last < o.gap) return false;
    }
    // Per-key cap: steal the oldest of the same key.
    if (o.cap) {
      const same = this.voices.filter((v) => v.key === o.key);
      if (same.length >= o.cap) this.kill(same[0]);
    }
    // Global cap (tells never count against it and are never stolen).
    if (!o.tell) {
      const pool = this.voices.filter((v) => v.pri < PRI.tell);
      if (pool.length >= MAX_VOICES) {
        let victim: Voice | null = null;
        for (const v of pool) if (v.pri <= pri && (!victim || v.pri < victim.pri || (v.pri === victim.pri && v.start < victim.start))) victim = v;
        if (!victim) return false;
        this.kill(victim);
      }
    }
    this.lastStart.set(o.key, t0);

    const c = this.ctx;
    const out = c.createGain();
    out.gain.value = o.gain ?? 1;
    let tail: AudioNode = out;
    if (o.pan) {
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, o.pan));
      out.connect(p); tail = p;
    }
    tail.connect(o.tell ? this.tells : this.sfx);
    if (o.wet) {
      const w = c.createGain(); w.gain.value = o.wet;
      tail.connect(w); w.connect(this.reverbIn);
    }
    const v: Voice = { key: o.key, pri, start: t0, end: t0 + o.dur + 0.05, out, sources: [] };
    const b: Build = {
      ctx: c, out, t: t0,
      src: (n) => { v.sources.push(n); return n; },
    };
    build(b);
    for (const s of v.sources) { try { s.stop(v.end + 0.05); } catch { /* already stopped */ } }
    this.voices.push(v);
    // Disconnect when done so the graph doesn't grow.
    const last = v.sources[v.sources.length - 1];
    if (last) last.onended = () => { try { tail.disconnect(); } catch { /* gone */ } };
    return true;
  }

  private kill(v: Voice) {
    const t = this.now;
    v.out.gain.cancelScheduledValues(t);
    v.out.gain.setValueAtTime(v.out.gain.value, t);
    v.out.gain.linearRampToValueAtTime(0, t + 0.03);
    for (const s of v.sources) { try { s.stop(t + 0.04); } catch { /* fine */ } }
    v.end = t;
    this.voices = this.voices.filter((x) => x !== v);
  }

  // ---------------------------------------------------------------- building blocks

  /** A noise source (looping, random start). */
  noiseSrc(b: Build, kind: "white" | "pink" | "brown" = "white", rate = 1) {
    const n = b.src(this.ctx.createBufferSource());
    n.buffer = kind === "white" ? this.noise : kind === "pink" ? this.pink : this.brown;
    n.loop = true;
    n.playbackRate.value = rate;
    n.start(b.t, Math.random() * (n.buffer.duration - 0.5));
    return n;
  }
}

// ------------------------------------------------------------------ small helpers

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** MIDI note to Hz. */
export const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
/** TV-frame x (0..1920) to a gentle stereo pan. */
export const panX = (x: number) => Math.max(-0.7, Math.min(0.7, (x - 960) / 960 * 0.7));

/** An envelope: 0 -> peak in `a`, exponential-ish decay to silence over `d`. */
export function env(p: AudioParam, t: number, peak: number, a: number, d: number) {
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + a);
  p.setTargetAtTime(0, t + a, d / 4);
}

/** A plain tone into `dest`, with an envelope and optional glide. */
export function tone(b: Build, dest: AudioNode, o: {
  f: number; type?: OscillatorType; t?: number; a?: number; d: number; g?: number; to?: number; glide?: number; detune?: number;
}) {
  const c = b.ctx, t = o.t ?? b.t;
  const osc = b.src(c.createOscillator());
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(o.f, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide ?? o.d));
  if (o.detune) osc.detune.value = o.detune;
  const g = c.createGain();
  env(g.gain, t, o.g ?? 0.3, o.a ?? 0.005, o.d);
  osc.connect(g); g.connect(dest);
  osc.start(t);
  return { osc, g };
}

/** A filtered noise burst into `dest`. */
export function burst(eng: Engine, b: Build, dest: AudioNode, o: {
  t?: number; a?: number; d: number; g?: number; type?: BiquadFilterType; f: number; to?: number; q?: number;
  color?: "white" | "pink" | "brown"; glide?: number;
}) {
  const c = b.ctx, t = o.t ?? b.t;
  const n = eng.noiseSrc({ ...b, t }, o.color ?? "white");
  const f = c.createBiquadFilter();
  f.type = o.type ?? "bandpass";
  f.frequency.setValueAtTime(o.f, t);
  if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide ?? o.d));
  f.Q.value = o.q ?? 1;
  const g = c.createGain();
  env(g.gain, t, o.g ?? 0.3, o.a ?? 0.003, o.d);
  n.connect(f); f.connect(g); g.connect(dest);
  return { n, f, g };
}

/** A soft FM bell (music-box tine, chime). */
export function bell(b: Build, dest: AudioNode, o: { f: number; t?: number; d: number; g?: number; ratio?: number; index?: number; a?: number }) {
  const c = b.ctx, t = o.t ?? b.t;
  const car = b.src(c.createOscillator());
  const mod = b.src(c.createOscillator());
  car.frequency.value = o.f;
  mod.frequency.value = o.f * (o.ratio ?? 3.5);
  const mg = c.createGain();
  const idx = (o.index ?? 1.2) * o.f;
  mg.gain.setValueAtTime(idx, t);
  mg.gain.setTargetAtTime(idx * 0.1, t, o.d / 5);
  mod.connect(mg); mg.connect(car.frequency);
  const g = c.createGain();
  env(g.gain, t, o.g ?? 0.25, o.a ?? 0.003, o.d);
  car.connect(g); g.connect(dest);
  car.start(t); mod.start(t);
  return g;
}

/** A gentle waveshaper curve for "slightly distorted" (shouts) and warm saturation. */
export function softClip(amount: number) {
  const n = 1024, curve = new Float32Array(n), k = Math.max(0.01, amount);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * (1 + k * 4)) / Math.tanh(1 + k * 4);
  }
  return curve;
}

// ------------------------------------------------------------------ buffers

function makeNoise(c: Ctx, seconds: number, kind: "white" | "pink" | "brown") {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === "white") d[i] = w * 0.5;
    else if (kind === "pink") {
      // Paul Kellet's pink filter.
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.09;
      b6 = w * 0.115926;
    } else {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3;
    }
  }
  // Fade the seam so loops don't click.
  const fade = Math.floor(c.sampleRate * 0.02);
  for (let i = 0; i < fade; i++) { const k = i / fade; d[i] *= k; d[len - 1 - i] *= k; }
  return buf;
}

/** A warm, small-hall impulse: stereo noise, darkening as it decays. */
function makeImpulse(c: Ctx, seconds: number) {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const k = i / len;
      const w = Math.random() * 2 - 1;
      // One-pole lowpass whose cutoff falls over the tail.
      const a = 0.55 - 0.45 * k;
      lp += a * (w - lp);
      const pre = i < c.sampleRate * 0.012 ? i / (c.sampleRate * 0.012) : 1;
      d[i] = lp * Math.pow(1 - k, 3.2) * pre * 0.6;
    }
  }
  return buf;
}

/** A looping crackle buffer for fires: soft roar plus sparse pops. */
export function makeCrackle(c: Ctx, seconds = 4) {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  let lp = 0;
  for (let i = 0; i < len; i++) { lp += 0.04 * ((Math.random() * 2 - 1) - lp); d[i] = lp * 1.4; }
  const pops = Math.floor(seconds * 22);
  for (let p = 0; p < pops; p++) {
    const at = Math.floor(Math.random() * (len - 2000));
    const amp = 0.15 + Math.random() ** 3 * 0.7;
    const decay = 40 + Math.random() * 300;
    let hp = 0;
    for (let i = 0; i < 900; i++) {
      const w = Math.random() * 2 - 1;
      hp = w - hp * 0.3;
      d[at + i] += hp * amp * Math.exp(-i / decay);
    }
  }
  const fade = Math.floor(c.sampleRate * 0.03);
  for (let i = 0; i < fade; i++) { const k = i / fade; d[i] *= k; d[len - 1 - i] *= k; }
  return buf;
}
