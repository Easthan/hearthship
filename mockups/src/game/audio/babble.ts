// Babble voices (design §10.1): short gibberish made from a buzzing oscillator through three
// formant filters that glide from vowel to vowel, with little noise bursts for consonants.
// Every crew member and every alien species has its own pitch, vowel color, tempo and timbre.
// Size sets the pitch, mouth sets the vowels, trait sets tempo and mood. Kept cute: high-ish
// formants, bouncy pitch, rounded vowels, soft attacks, nothing growly.

import { type Build, type Engine, PRI, softClip } from "./engine.ts";

type Vowel = "a" | "e" | "i" | "o" | "u";
type Consonant = "p" | "b" | "t" | "d" | "k" | "m" | "n" | "l" | "s" | "w" | "";

export interface VoiceSpec {
  /** Base pitch (Hz). */
  pitch: number;
  /** Formant scale: 1 = grown-up, 1.3+ = small and cute. */
  formant: number;
  /** Syllables per second. */
  tempo: number;
  wave: OscillatorType;
  /** Vowels this mouth makes. */
  vowels: Vowel[];
  consonants: Consonant[];
  /** How much the pitch hops between syllables (0..1). */
  bounce: number;
  /** Vibrato depth (fraction of pitch). */
  wobble: number;
  /** Breathiness (noise mixed into the voice), 0..1. */
  breath: number;
}

export type Mood = "plain" | "happy" | "grumpy" | "question" | "shout" | "sleepy";

const FORMANTS: Record<Vowel, [number, number, number]> = {
  a: [730, 1090, 2440],
  e: [530, 1840, 2480],
  i: [300, 2200, 2950],
  o: [520, 860, 2410],
  u: [330, 870, 2240],
};

/** One voice per crew slot: Mia, Dad, Grandma, Theo, Ada, Juno, Pip, Rook (state.ts order). */
export const CREW_VOICES: VoiceSpec[] = [
  { pitch: 430, formant: 1.42, tempo: 11, wave: "triangle", vowels: ["a", "i", "u", "e"], consonants: ["b", "p", "m", "d"], bounce: 0.5, wobble: 0.012, breath: 0.05 },
  { pitch: 165, formant: 1.08, tempo: 8, wave: "sawtooth", vowels: ["a", "o", "u"], consonants: ["b", "d", "m", "w"], bounce: 0.3, wobble: 0.008, breath: 0.04 },
  { pitch: 270, formant: 1.2, tempo: 7, wave: "triangle", vowels: ["e", "o", "a"], consonants: ["m", "n", "l", "w"], bounce: 0.35, wobble: 0.03, breath: 0.12 },
  { pitch: 340, formant: 1.33, tempo: 12.5, wave: "square", vowels: ["i", "e", "a"], consonants: ["t", "k", "p", "d"], bounce: 0.55, wobble: 0.01, breath: 0.03 },
  { pitch: 390, formant: 1.38, tempo: 10, wave: "sawtooth", vowels: ["e", "i", "a"], consonants: ["l", "n", "d", "s"], bounce: 0.45, wobble: 0.015, breath: 0.06 },
  { pitch: 230, formant: 1.18, tempo: 9, wave: "triangle", vowels: ["o", "u", "a"], consonants: ["w", "m", "b", "l"], bounce: 0.4, wobble: 0.02, breath: 0.08 },
  { pitch: 540, formant: 1.6, tempo: 13, wave: "triangle", vowels: ["i", "e"], consonants: ["p", "t", "k", ""], bounce: 0.6, wobble: 0.01, breath: 0.02 },
  { pitch: 130, formant: 0.98, tempo: 7, wave: "sawtooth", vowels: ["o", "a", "u"], consonants: ["d", "b", "m", "n"], bounce: 0.25, wobble: 0.01, breath: 0.05 },
];

/** One voice per alien species (ferry.ts SPECIES: Plobbit, Zirra, Mmkt, Oolo, Fennik, Quib). */
export const SPECIES_VOICES: VoiceSpec[] = [
  // Plobbit: big, round and slow.
  { pitch: 120, formant: 0.95, tempo: 6, wave: "triangle", vowels: ["o", "u"], consonants: ["b", "p", "w", ""], bounce: 0.3, wobble: 0.025, breath: 0.05 },
  // Zirra: quick, high, buzzy.
  { pitch: 480, formant: 1.55, tempo: 14, wave: "sawtooth", vowels: ["i", "e"], consonants: ["s", "t", "k", "d"], bounce: 0.6, wobble: 0.008, breath: 0.04 },
  // Mmkt: hums and nasal clicks.
  { pitch: 260, formant: 1.25, tempo: 9, wave: "square", vowels: ["u", "e", "a"], consonants: ["m", "m", "n", "k"], bounce: 0.4, wobble: 0.01, breath: 0.02 },
  // Oolo: sleepy and slurred.
  { pitch: 200, formant: 1.15, tempo: 5, wave: "triangle", vowels: ["o", "u", "a"], consonants: ["l", "w", "m", ""], bounce: 0.25, wobble: 0.035, breath: 0.15 },
  // Fennik: bright and chatty.
  { pitch: 360, formant: 1.42, tempo: 12, wave: "sawtooth", vowels: ["a", "e", "i"], consonants: ["p", "t", "k", "l"], bounce: 0.55, wobble: 0.012, breath: 0.05 },
  // Quib: tiny and bubbly.
  { pitch: 620, formant: 1.7, tempo: 11, wave: "triangle", vowels: ["u", "i", "o"], consonants: ["b", "p", "w", ""], bounce: 0.7, wobble: 0.02, breath: 0.03 },
];

const CONS_NOISE: Partial<Record<Consonant, { f: number; q: number; d: number; g: number; type: BiquadFilterType }>> = {
  s: { f: 6500, q: 1, d: 0.06, g: 0.22, type: "highpass" },
  t: { f: 4200, q: 1.2, d: 0.018, g: 0.25, type: "bandpass" },
  k: { f: 2200, q: 1.5, d: 0.022, g: 0.25, type: "bandpass" },
  p: { f: 900, q: 1, d: 0.016, g: 0.25, type: "bandpass" },
  d: { f: 3000, q: 1.5, d: 0.012, g: 0.12, type: "bandpass" },
  b: { f: 600, q: 1, d: 0.012, g: 0.14, type: "bandpass" },
};
/** How far the voice dips between syllables for each consonant (1 = full stop). */
const CONS_DIP: Record<Consonant, number> = { p: 1, b: 0.9, t: 1, d: 0.85, k: 1, m: 0.55, n: 0.55, l: 0.4, s: 0.95, w: 0.45, "": 0.3 };

export interface BabbleOpts {
  syllables?: number;
  mood?: Mood;
  gain?: number;
  pan?: number;
  /** Extra pitch multiplier (e.g. a child of the species). */
  pitchMul?: number;
  key?: string;
  delay?: number;
}

const pick = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

/** Speak a burst of gibberish. Returns its length in seconds (0 if it couldn't play). */
export function babble(eng: Engine, v: VoiceSpec, o: BabbleOpts = {}): number {
  const mood = o.mood ?? "plain";
  const n = o.syllables ?? 2 + Math.floor(Math.random() * 4);
  const tempo = v.tempo * (mood === "shout" ? 1.15 : mood === "sleepy" ? 0.7 : mood === "grumpy" ? 0.9 : 1);
  const syl = 1 / tempo;
  const dur = n * syl + 0.18;
  const pitchMul = (o.pitchMul ?? 1) * (mood === "shout" ? 1.18 : mood === "grumpy" ? 0.82 : mood === "happy" ? 1.08 : 1);
  const ok = eng.play({ key: o.key ?? "babble", pri: PRI.voice, dur, gain: o.gain ?? 1, pan: o.pan, wet: 0.12, cap: 3, delay: o.delay },
    (b) => speak(eng, b, v, n, syl, pitchMul, mood));
  return ok ? dur : 0;
}

function speak(eng: Engine, b: Build, v: VoiceSpec, n: number, syl: number, pitchMul: number, mood: Mood) {
  const c = b.ctx, t0 = b.t;
  const f0 = v.pitch * pitchMul;

  // The buzzing source, with vibrato.
  const osc = b.src(c.createOscillator());
  osc.type = v.wave;
  const vib = b.src(c.createOscillator());
  vib.frequency.value = 5.5 + Math.random() * 1.5;
  const vibG = c.createGain();
  vibG.gain.value = f0 * v.wobble;
  vib.connect(vibG); vibG.connect(osc.frequency);
  // A soft sine an octave down rounds the voice out (cuter, less reedy).
  const sub = b.src(c.createOscillator());
  sub.type = "sine";
  const subG = c.createGain(); subG.gain.value = 0.35;
  sub.connect(subG);

  const amp = c.createGain();
  amp.gain.value = 0;
  osc.connect(amp);
  // Breath noise into the same filters.
  if (v.breath > 0) {
    const nz = eng.noiseSrc(b, "pink");
    const ng = c.createGain(); ng.gain.value = v.breath * 2;
    nz.connect(ng); ng.connect(amp);
  }

  // Three formant filters in parallel.
  const fGain = [1, 0.55, 0.22];
  const filters = [0, 1, 2].map((i) => {
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = [5, 8, 10][i];
    const g = c.createGain(); g.gain.value = fGain[i] * (i === 0 ? 2.2 : 3);
    amp.connect(f); f.connect(g);
    return { f, g };
  });
  const mix = c.createGain();
  for (const { g } of filters) g.connect(mix);
  const subAmp = c.createGain(); subAmp.gain.value = 0;
  subG.connect(subAmp); subAmp.connect(mix);

  // Warmth: lowpass, and a little drive for shouts.
  const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = mood === "shout" ? 5200 : 4200;
  let tail: AudioNode = mix;
  if (mood === "shout") {
    const ws = c.createWaveShaper(); ws.curve = softClip(0.7); ws.oversample = "2x";
    const pre = c.createGain(); pre.gain.value = 0.6;
    mix.connect(pre); pre.connect(ws); tail = ws;
  }
  tail.connect(lp);
  const out = c.createGain(); out.gain.value = mood === "shout" ? 0.11 : 0.2;
  lp.connect(out); out.connect(b.out);

  // Syllables.
  let pitch = f0;
  let prevVowel: Vowel = pick(v.vowels);
  for (let i = 0; i < n; i++) {
    const t = t0 + i * syl;
    const last = i === n - 1;
    const cons = pick(v.consonants);
    let vowel = pick(v.vowels);
    if (vowel === prevVowel && v.vowels.length > 1) vowel = pick(v.vowels);
    prevVowel = vowel;

    // Pitch contour: hop around the base, plus the mood's shape.
    const along = n > 1 ? i / (n - 1) : 0;
    let target = f0 * (1 + (Math.random() - 0.5) * v.bounce * 0.5);
    if (mood === "happy") target *= 1 + along * 0.25;
    if (mood === "grumpy") target *= 1 - along * 0.2;
    if (mood === "sleepy") target *= 1 - along * 0.15;
    if (mood === "shout") target *= 1 + (i === 0 ? 0.1 : 0);
    if (i === 0) osc.frequency.setValueAtTime(target, t);
    else osc.frequency.setTargetAtTime(target, t, 0.02);
    if (last && (mood === "question" || mood === "happy")) {
      osc.frequency.setTargetAtTime(target * (mood === "question" ? 1.5 : 1.25), t + syl * 0.35, syl * 0.35);
    }
    if (last && mood === "grumpy") osc.frequency.setTargetAtTime(target * 0.8, t + syl * 0.3, syl * 0.4);
    pitch = target;
    sub.frequency.setTargetAtTime(pitch / 2, t, 0.02);

    // Formants glide to this syllable's vowel.
    const fm = FORMANTS[vowel];
    filters.forEach(({ f }, k) => {
      const hz = fm[k] * v.formant;
      if (i === 0) f.frequency.setValueAtTime(hz, t);
      else f.frequency.setTargetAtTime(hz, t + 0.01, 0.025);
    });

    // Loudness: dip for the consonant, swell on the vowel, ease off at the end.
    const dip = CONS_DIP[cons];
    const peak = (mood === "shout" ? 1 : 0.85) * (last ? 1 : 0.8 + Math.random() * 0.2);
    const g = amp.gain;
    if (i === 0) g.setValueAtTime(0, t);
    else g.setTargetAtTime(peak * (1 - dip), t, 0.008);
    g.setTargetAtTime(peak, t + 0.018, 0.018);
    g.setTargetAtTime(peak * 0.55, t + syl * 0.55, syl * 0.3);
    subAmp.gain.setTargetAtTime(peak * 0.6, t + 0.02, 0.03);

    // Consonant noise.
    const cn = CONS_NOISE[cons];
    if (cn) {
      const nz = eng.noiseSrc({ ...b, t }, "white");
      const f = c.createBiquadFilter(); f.type = cn.type; f.frequency.value = cn.f * Math.min(1.3, v.formant); f.Q.value = cn.q;
      const ng = c.createGain();
      ng.gain.setValueAtTime(0, t);
      ng.gain.linearRampToValueAtTime(cn.g, t + 0.004);
      ng.gain.setTargetAtTime(0, t + 0.004, cn.d / 3);
      nz.connect(f); f.connect(ng); ng.connect(out);
      nz.stop(t + cn.d + 0.08);
    }
  }
  const end = t0 + n * syl;
  amp.gain.setTargetAtTime(0, end - syl * 0.2, 0.03);
  subAmp.gain.setTargetAtTime(0, end - syl * 0.2, 0.03);
  osc.start(t0); vib.start(t0); sub.start(t0);
}
