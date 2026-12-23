// Every one-shot sound in Hearthship, synthesized. Warm, cozy, storybook: soft attacks, rounded
// filters, pentatonic pitches in D so things that happen together sound good together, and
// a little reverb. Loud moments duck the music.
//
// The pitch world: D major pentatonic (D E F# A B). `deg(n)` walks up that scale from D4, so
// "climbing the scale" is just counting up.

import { type Build, type Engine, PRI, bell, burst, clamp01, env, mtof, tone } from "./engine.ts";
import type { EnemyKind, MothAttack, PowerKind, StopKind } from "../sim/types.ts";

const PENT = [0, 2, 4, 7, 9];
/** MIDI note of pentatonic degree n above D4 (degree 0 = D4, 5 = D5, 10 = D6). */
export const deg = (n: number) => 62 + 12 * Math.floor(n / 5) + PENT[((n % 5) + 5) % 5];
export const degHz = (n: number) => mtof(deg(n));

/** How big a surge feels, 0..1, from its total (about 8 = tiny, 1000+ = huge). */
export const surgeSize = (total: number) => clamp01(Math.log(Math.max(1, total) / 8) / Math.log(1000 / 8));

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Sfx {
  /** Softer Devourer, bite and boss sounds (the "Less spooky" setting, design §1). */
  lessSpooky = false;

  constructor(readonly eng: Engine) {}

  private get spook() { return this.lessSpooky ? 0.55 : 1; }

  // ================================================================ power

  /** A bead of power lands in the Core. `fill` = beads already banked (the pitch climbs). */
  bead(kind: PowerKind, fill = 0, pan = 0) {
    const e = this.eng;
    const step = Math.min(fill, 9);
    const o = { key: "bead", pri: PRI.small, cap: 6, gap: 0.025, pan, wet: 0.25 };
    switch (kind) {
      case "hit": // gold: a small metallic tick
        e.play({ ...o, dur: 0.25, gain: 0.5 }, (b) => {
          const f = 2350 * Math.pow(2, step / 24);
          tone(b, b.out, { f, d: 0.08, g: 0.16 });
          tone(b, b.out, { f: f * 1.483, d: 0.05, g: 0.08 });
          tone(b, b.out, { f: f * 2.13, d: 0.03, g: 0.04 });
          burst(e, b, b.out, { type: "highpass", f: 5000, d: 0.012, g: 0.08 });
        });
        return;
      case "tune": // teal: a bell
        e.play({ ...o, dur: 1.4, gain: 0.55, wet: 0.4 }, (b) => {
          bell(b, b.out, { f: degHz(5 + step), d: 1.3, g: 0.2, ratio: 3.5, index: 0.9 });
          bell(b, b.out, { f: degHz(5 + step) * 2, d: 0.5, g: 0.04, ratio: 2, index: 0.3 });
        });
        return;
      case "delivery": // green: a woody thunk
        e.play({ ...o, dur: 0.35, gain: 0.42 }, (b) => {
          const f = degHz(step) * 1.5;
          tone(b, b.out, { f: 210, to: 120, glide: 0.1, d: 0.14, g: 0.3 });
          tone(b, b.out, { f, type: "triangle", d: 0.08, g: 0.16 });
          tone(b, b.out, { f: f * 2.76, d: 0.035, g: 0.05 });
          burst(e, b, b.out, { f: 1100, q: 2, d: 0.03, g: 0.12 });
        });
        return;
      case "repair": // orange: a ratchet
        e.play({ ...o, dur: 0.5, gain: 0.95 }, (b) => {
          for (let i = 0; i < 4; i++) {
            const t = b.t + i * 0.038;
            burst(e, b, b.out, { t, f: 2000 + i * 260 + step * 40, q: 7, d: 0.02, g: 0.3 });
            tone(b, b.out, { t, f: 700 + i * 80, type: "triangle", d: 0.018, g: 0.05 });
          }
          bell(b, b.out, { t: b.t + 0.17, f: degHz(7 + step), d: 0.35, g: 0.07, ratio: 2.4, index: 0.8 });
        });
        return;
      case "dodge": // sky blue: a whoosh
        e.play({ ...o, dur: 0.6, gain: 1.0 }, (b) => {
          burst(e, b, b.out, { color: "pink", f: 450, to: 2600 + step * 100, glide: 0.32, q: 1.6, a: 0.12, d: 0.35, g: 0.6 });
          tone(b, b.out, { f: degHz(3 + step), to: degHz(5 + step), glide: 0.25, a: 0.08, d: 0.3, g: 0.035 });
        });
        return;
      case "catch": // white: a glassy chime
        e.play({ ...o, dur: 1.1, gain: 0.5, wet: 0.45 }, (b) => {
          bell(b, b.out, { f: degHz(10 + step), d: 0.9, g: 0.12, ratio: 2, index: 0.4 });
          bell(b, b.out, { t: b.t + 0.07, f: degHz(11 + step), d: 0.9, g: 0.1, ratio: 2, index: 0.4 });
          tone(b, b.out, { t: b.t + 0.07, f: degHz(13 + step), d: 0.5, g: 0.025 });
        });
        return;
      case "clutch": // a heart: lub-dub, two warm notes
        e.play({ ...o, dur: 1.2, gain: 0.45, wet: 0.35, pri: PRI.normal }, (b) => {
          for (const [i, d] of [[0, 5], [0.17, 7]] as const) {
            const t = b.t + i;
            const lp = b.ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1800; lp.connect(b.out);
            tone(b, lp, { t, f: degHz(d + step), type: "triangle", a: 0.01, d: 0.45, g: 0.22 });
            tone(b, lp, { t, f: degHz(d + step) * 2, a: 0.01, d: 0.25, g: 0.05 });
            tone(b, b.out, { t, f: 95, to: 55, glide: 0.12, d: 0.16, g: 0.32 });
          }
          for (let k = 0; k < 4; k++) bell(b, b.out, { t: b.t + 0.32 + k * 0.05, f: degHz(10 + k + step), d: 0.4, g: 0.035, ratio: 2, index: 0.3 });
        });
        return;
    }
  }

  /** The surge leaves the Core: a rising sweep whose pitch and length grow with its size, the
   *  colors braided as a chord of `kinds` notes. */
  surge(total: number, kinds: number) {
    const e = this.eng, size = surgeSize(total);
    const len = 0.9 + 1.5 * size;
    const tail = 0.5 + 1.2 * size;
    e.duck(0.25 + 0.45 * size, len);
    e.play({ key: "surge", pri: PRI.big, dur: len + tail, gain: 0.85, wet: 0.35, cap: 2 }, (b) => {
      const c = b.ctx, t = b.t;
      const from = 50; // D3
      const rise = 12 + 24 * size; // one to three octaves
      const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 2.5;
      lp.frequency.setValueAtTime(350, t);
      lp.frequency.exponentialRampToValueAtTime(1400 + 5200 * size, t + len);
      lp.frequency.setTargetAtTime(600, t + len, tail / 3);
      const amp = c.createGain();
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(0.4, t + 0.08);
      amp.gain.linearRampToValueAtTime(0.6 + 0.25 * size, t + len);
      amp.gain.setTargetAtTime(0, t + len, tail / 3.5);
      lp.connect(amp); amp.connect(b.out);
      const offsets = [0, 7, 12, 16, 19, 24, 28].slice(0, Math.max(1, Math.min(7, kinds)));
      const per = 0.12 / Math.sqrt(offsets.length);
      for (const off of offsets) {
        for (const det of [-7, 7]) {
          const o = b.src(c.createOscillator());
          o.type = "sawtooth";
          o.detune.value = det;
          o.frequency.setValueAtTime(mtof(from + off), t);
          o.frequency.exponentialRampToValueAtTime(mtof(from + off + rise), t + len);
          const g = c.createGain(); g.gain.value = per;
          o.connect(g); g.connect(lp);
          o.start(t);
        }
      }
      // Air rushing up the line.
      burst(e, b, b.out, { color: "pink", f: 300, to: 1500 + 3000 * size, glide: len, q: 1.2, a: len * 0.7, d: len * 0.5 + tail * 0.5, g: 0.18 + 0.2 * size });
      // A soft push at the start.
      tone(b, b.out, { f: 73, to: 110, glide: 0.25, d: 0.35, g: 0.35 });
    });
  }

  /** A part on the line acts as the surge passes: a ding that climbs the scale. `n` = how
   *  many parts the surge has passed (1, 2, 3...), `active` = it did something. */
  partDing(n: number, size: number, active: boolean) {
    const e = this.eng;
    const d = 5 + Math.round(size * 3) + n * (active ? 1 : 0) + (active ? 0 : n);
    e.play({ key: "ding", pri: PRI.big, dur: 1.0, gain: active ? 0.9 : 0.4, wet: 0.4, cap: 4 }, (b) => {
      if (active) {
        bell(b, b.out, { f: degHz(d), d: 0.9, g: 0.22, ratio: 3, index: 1.1 });
        tone(b, b.out, { f: degHz(d) * 2, d: 0.35, g: 0.05 });
        burst(e, b, b.out, { type: "highpass", f: 6000, d: 0.04, g: 0.04 });
      } else {
        bell(b, b.out, { f: degHz(d), d: 0.25, g: 0.1, ratio: 2, index: 0.3 });
      }
    });
  }

  /** The jump gauge leaps by a surge: an arpeggio that climbs higher the bigger it is.
   *  `frac` = how much of the gauge this surge filled. */
  gaugeLeap(total: number, frac: number) {
    const e = this.eng, size = surgeSize(total);
    const k = clamp01(0.45 * size + 0.8 * Math.min(1, frac));
    const n = 3 + Math.round(5 * k);
    const start = 5 + Math.round(k * 3);
    e.duck(0.2 + 0.4 * k, 0.5 + n * 0.05);
    e.play({ key: "leap", pri: PRI.big, dur: n * 0.05 + 1.4, gain: 0.85, wet: 0.4, cap: 2 }, (b) => {
      tone(b, b.out, { f: 70, to: 150 + 120 * k, glide: 0.2, d: 0.35, g: 0.35 });
      for (let i = 0; i < n; i++) {
        const t = b.t + i * 0.05;
        const last = i === n - 1;
        bell(b, b.out, { t, f: degHz(start + i), d: last ? 1.2 : 0.4, g: last ? 0.2 : 0.13, ratio: 3, index: 0.8 });
        if (last) {
          bell(b, b.out, { t, f: degHz(start + i + 5), d: 1, g: 0.06, ratio: 2, index: 0.3 });
          tone(b, b.out, { t, f: degHz(start + i - 5), type: "triangle", d: 0.8, g: 0.06 });
        }
      }
    });
  }

  /** The gauge is full: the lever lights up. */
  gaugeFull() {
    const e = this.eng;
    e.duck(0.4, 1);
    e.play({ key: "full", pri: PRI.big, dur: 2.2, gain: 0.85, wet: 0.5 }, (b) => {
      const notes = [5, 7, 8, 10];
      notes.forEach((d, i) => bell(b, b.out, { t: b.t + i * 0.09, f: degHz(d), d: 1.6, g: 0.16, ratio: 3, index: 0.9 }));
      const lp = b.ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1200; lp.connect(b.out);
      for (const m of [50, 57, 62, 66]) tone(b, lp, { f: mtof(m), type: "sawtooth", a: 0.3, d: 1.6, g: 0.04 });
    });
  }

  /** The Lance fires a surge into the boss (x2 if her eyes are open). */
  lance(damage: number, eyes: boolean) {
    const e = this.eng, size = surgeSize(damage);
    e.duck(0.5, 0.8);
    e.play({ key: "lance", pri: PRI.big, dur: 1.6, gain: 0.85, wet: 0.35 }, (b) => {
      const c = b.ctx, t = b.t;
      const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 4;
      lp.frequency.setValueAtTime(5000, t); lp.frequency.exponentialRampToValueAtTime(400, t + 0.6);
      lp.connect(b.out);
      for (const m of [62, 69, 74]) tone(b, lp, { f: mtof(m + 12 * size), to: mtof(m - 5), glide: 0.5, type: "sawtooth", d: 0.6, g: 0.07 });
      burst(e, b, b.out, { color: "pink", f: 4000, to: 500, glide: 0.4, q: 1, d: 0.4, g: 0.3 });
      tone(b, b.out, { t: t + 0.12, f: 120, to: 40, glide: 0.5, d: 0.6, g: 0.5 });
      burst(e, b, b.out, { t: t + 0.12, type: "lowpass", f: 900, to: 150, d: 0.6, g: 0.4, color: "brown" });
      if (eyes) for (let i = 0; i < 6; i++) bell(b, b.out, { t: t + 0.05 + i * 0.045, f: degHz(10 + i * 2), d: 0.6, g: 0.07, ratio: 2, index: 0.4 });
    });
  }

  /** The jump: a big whoosh and a bass drop. */
  jump(overcharge: number) {
    const e = this.eng;
    e.duck(0.95, 2.6);
    e.play({ key: "jump", pri: PRI.big, dur: 3.2, gain: 0.7, wet: 0.35 }, (b) => {
      const c = b.ctx, t = b.t;
      // Hyperspace sparkle running up.
      for (let i = 0; i < 8; i++) bell(b, b.out, { t: t + i * 0.035, f: degHz(5 + i), d: 0.5, g: 0.06, ratio: 2, index: 0.4 });
      // The whoosh: noise opening up then closing.
      const n = e.noiseSrc(b, "pink");
      const f = c.createBiquadFilter(); f.type = "lowpass"; f.Q.value = 1.5;
      f.frequency.setValueAtTime(200, t);
      f.frequency.exponentialRampToValueAtTime(7000, t + 0.9);
      f.frequency.exponentialRampToValueAtTime(300, t + 2.6);
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.6, t + 0.8);
      g.gain.setTargetAtTime(0, t + 0.95, 0.5);
      n.connect(f); f.connect(g); g.connect(b.out);
      // The bass drop.
      tone(b, b.out, { t: t + 0.75, f: 180, to: 32, glide: 1.4, a: 0.02, d: 1.8, g: 0.6 });
      tone(b, b.out, { t: t + 0.75, f: 90, to: 28, glide: 1.4, type: "triangle", a: 0.02, d: 1.6, g: 0.25 });
      // A warm chord as you leave (brighter with overcharge).
      const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = overcharge > 0 ? 2400 : 1300; lp.connect(b.out);
      for (const m of [50, 57, 62, 66, 69]) tone(b, lp, { t: t + 0.8, f: mtof(m), type: "sawtooth", a: 0.05, d: 2.2, g: 0.035 });
    });
  }

  // ================================================================ guns and hits

  shot(pan: number) {
    const e = this.eng;
    e.play({ key: "shot", pri: PRI.normal, dur: 0.25, gain: 0.6, pan, cap: 4, gap: 0.04, wet: 0.12 }, (b) => {
      const lp = b.ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2600; lp.connect(b.out);
      tone(b, lp, { f: rnd(820, 900), to: 190, glide: 0.09, type: "square", d: 0.11, g: 0.12 });
      tone(b, b.out, { f: 230, to: 65, glide: 0.1, d: 0.14, g: 0.35 });
      burst(e, b, b.out, { type: "highpass", f: 3000, d: 0.025, g: 0.1 });
    });
  }

  enemyShot(pan: number) {
    const e = this.eng;
    e.play({ key: "eshot", pri: PRI.normal, dur: 0.3, gain: 0.5, pan, cap: 3, gap: 0.05, wet: 0.35 }, (b) => {
      const lp = b.ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1600; lp.connect(b.out);
      tone(b, lp, { f: 560, to: 150, glide: 0.14, type: "triangle", d: 0.16, g: 0.2 });
      burst(e, b, b.out, { f: 900, q: 1.5, d: 0.08, g: 0.1 });
    });
  }

  /** A raider's barrel glows before it fires (the tell). */
  aim(pan: number) {
    this.eng.play({ key: "aim", pri: PRI.big, dur: 0.9, gain: 0.5, pan, cap: 3, wet: 0.3 }, (b) => {
      tone(b, b.out, { f: 520, to: 1250, glide: 0.75, a: 0.5, d: 0.6, g: 0.06 });
      tone(b, b.out, { f: 523, to: 1256, glide: 0.75, type: "triangle", a: 0.5, d: 0.6, g: 0.03 });
    });
  }

  enemyHit(pan: number) {
    const e = this.eng;
    e.play({ key: "ehit", pri: PRI.small, dur: 0.15, gain: 0.5, pan, cap: 3, gap: 0.03 }, (b) => {
      tone(b, b.out, { f: rnd(1300, 1500), to: 850, glide: 0.05, type: "triangle", d: 0.06, g: 0.14 });
      burst(e, b, b.out, { f: 2600, q: 2, d: 0.02, g: 0.08 });
    });
  }

  /** The hull takes a hit: thud plus rattle, bigger with more damage. */
  hullHit(damage: number, pan: number) {
    const e = this.eng, k = clamp01(damage / 6);
    e.duck(0.35 + 0.35 * k, 0.5);
    e.play({ key: "hull", pri: PRI.big, dur: 1.0, gain: 0.8, pan, cap: 3, gap: 0.05, wet: 0.25 }, (b) => {
      const t = b.t;
      tone(b, b.out, { f: 120, to: 42, glide: 0.25, d: 0.4, g: 0.45 + 0.3 * k });
      burst(e, b, b.out, { type: "lowpass", f: 700, to: 150, glide: 0.25, d: 0.3, g: 0.45, color: "brown" });
      burst(e, b, b.out, { f: 1600, q: 1, d: 0.05, g: 0.15 });
      // Rattle: loose bits shaking.
      const n = 5 + Math.round(6 * k);
      for (let i = 0; i < n; i++) {
        const at = t + 0.04 + Math.random() * (0.25 + 0.2 * k);
        burst(e, b, b.out, { t: at, f: rnd(1800, 4200), q: 9, d: 0.018, g: rnd(0.12, 0.3) });
      }
      // A little creak of the hull.
      this.creakInto(b, t + 0.1, 0.5, 0.03 + 0.03 * k);
    });
  }

  shieldBlock(pan: number) {
    const e = this.eng;
    e.play({ key: "shield", pri: PRI.big, dur: 1, gain: 0.7, pan, wet: 0.4 }, (b) => {
      tone(b, b.out, { f: 260, to: 620, glide: 0.2, a: 0.01, d: 0.35, g: 0.22 });
      tone(b, b.out, { f: 390, to: 930, glide: 0.2, type: "triangle", a: 0.01, d: 0.3, g: 0.08 });
      bell(b, b.out, { t: b.t + 0.06, f: degHz(9), d: 0.8, g: 0.12, ratio: 1.5, index: 1.2 });
      burst(e, b, b.out, { type: "highpass", f: 3500, to: 9000, d: 0.25, g: 0.06 });
    });
  }

  /** Something outside goes pop: a raider (puffy boom), a rock (crumble), a leech or larva (splut). */
  kill(kind: EnemyKind | "rock", pan: number) {
    const e = this.eng;
    if (kind === "rock") {
      e.play({ key: "kill", pri: PRI.normal, dur: 0.9, gain: 0.7, pan, cap: 3, wet: 0.3 }, (b) => {
        burst(e, b, b.out, { type: "lowpass", f: 1500, to: 200, glide: 0.5, d: 0.6, g: 0.5, color: "brown" });
        for (let i = 0; i < 7; i++) burst(e, b, b.out, { t: b.t + Math.random() * 0.4, f: rnd(500, 1500), q: 4, d: 0.04, g: rnd(0.1, 0.25) });
        tone(b, b.out, { f: 90, to: 45, d: 0.3, g: 0.3 });
      });
      return;
    }
    if (kind === "raider") {
      e.duck(0.3, 0.4);
      e.play({ key: "kill", pri: PRI.big, dur: 1.4, gain: 0.8, pan, cap: 3, wet: 0.35 }, (b) => {
        tone(b, b.out, { f: 130, to: 34, glide: 0.5, d: 0.7, g: 0.55 });
        burst(e, b, b.out, { color: "pink", type: "lowpass", f: 3200, to: 250, glide: 0.6, d: 0.8, g: 0.55 });
        for (let i = 0; i < 5; i++) bell(b, b.out, { t: b.t + 0.08 + i * 0.06, f: degHz(8 + Math.floor(Math.random() * 6)), d: 0.3, g: 0.04, ratio: 2, index: 0.5 });
      });
      return;
    }
    e.play({ key: "kill", pri: PRI.normal, dur: 0.4, gain: 0.7, pan, cap: 3, wet: 0.2 }, (b) => {
      tone(b, b.out, { f: 480, to: 90, glide: 0.12, d: 0.14, g: 0.25 });
      burst(e, b, b.out, { f: 700, to: 250, q: 3, d: 0.15, g: 0.25 });
    });
  }

  /** A leech or larva sticks to the hull. */
  latch(pan: number) {
    const e = this.eng;
    e.play({ key: "latch", pri: PRI.big, dur: 0.5, gain: 0.7, pan, cap: 3, wet: 0.2 }, (b) => {
      tone(b, b.out, { f: 320, to: 110, glide: 0.15, d: 0.18, g: 0.22 });
      burst(e, b, b.out, { f: 600, to: 200, q: 4, d: 0.14, g: 0.28 });
      bell(b, b.out, { t: b.t + 0.05, f: 340, d: 0.25, g: 0.06, ratio: 2.4, index: 1.5 });
    });
  }

  /** A chew from something latched on (quiet, rhythmic). */
  gnaw(pan: number, big = false) {
    const e = this.eng;
    e.play({ key: "gnaw", pri: big ? PRI.big : PRI.small, dur: 0.3, gain: big ? 0.9 : 0.45, pan, cap: 4, gap: 0.06 }, (b) => {
      burst(e, b, b.out, { f: rnd(500, 800), q: 3, d: 0.06, g: 0.25 });
      tone(b, b.out, { f: 190, to: 120, glide: 0.06, d: 0.07, g: 0.12 });
      if (big) for (let i = 0; i < 4; i++) burst(e, b, b.out, { t: b.t + 0.03 + i * 0.03, f: rnd(1500, 3000), q: 6, d: 0.02, g: 0.2 });
    });
  }

  /** A near miss whizzes past. */
  dodge(pan: number, close: boolean) {
    const e = this.eng;
    e.play({ key: "whizz", pri: PRI.normal, dur: 0.6, gain: 1.0, pan, cap: 3, gap: 0.05, wet: 0.2 }, (b) => {
      burst(e, b, b.out, { f: 2000, to: 500, glide: 0.35, q: 3, a: 0.06, d: 0.35, g: 0.25 });
      if (close) bell(b, b.out, { t: b.t + 0.1, f: degHz(12), d: 0.4, g: 0.06, ratio: 2, index: 0.3 });
    });
  }

  // ================================================================ trouble inside

  fireStarted(pan: number, small = false) {
    const e = this.eng;
    e.play({ key: "fire", pri: PRI.big, dur: 0.8, gain: small ? 0.5 : 0.8, pan, cap: 3, wet: 0.2 }, (b) => {
      burst(e, b, b.out, { color: "pink", type: "lowpass", f: 200, to: 2500, glide: 0.15, a: 0.08, d: 0.5, g: 0.5 });
      tone(b, b.out, { f: 70, to: 120, glide: 0.2, a: 0.05, d: 0.4, g: 0.25 });
    });
  }

  breachOpened(pan: number) {
    const e = this.eng;
    e.duck(0.3, 0.4);
    e.play({ key: "breach", pri: PRI.big, dur: 1, gain: 0.75, pan, cap: 3, wet: 0.25 }, (b) => {
      burst(e, b, b.out, { type: "highpass", f: 1400, d: 0.08, g: 0.35 });
      bell(b, b.out, { f: 300, d: 0.3, g: 0.1, ratio: 2.4, index: 1.5 });
      tone(b, b.out, { t: b.t + 0.05, f: 2300, to: 1500, glide: 0.6, a: 0.05, d: 0.6, g: 0.04 });
      burst(e, b, b.out, { t: b.t + 0.05, color: "pink", f: 3000, q: 0.8, a: 0.05, d: 0.7, g: 0.2 });
    });
  }

  /** A crackly electrical zap. k = 0..1 size. */
  zap(pan: number, k = 0.5) {
    const e = this.eng;
    const dur = 0.12 + 0.25 * k;
    e.play({ key: "zap", pri: k > 0.7 ? PRI.big : PRI.small, dur: dur + 0.1, gain: 0.35 + 0.4 * k, pan, cap: 3, gap: 0.08 }, (b) => {
      const c = b.ctx, t = b.t;
      const o = b.src(c.createOscillator()); o.type = "square"; o.frequency.value = rnd(95, 130);
      const chop = b.src(c.createOscillator()); chop.type = "square"; chop.frequency.value = rnd(28, 45);
      const cg = c.createGain(); cg.gain.value = 0.5;
      const amp = c.createGain(); amp.gain.value = 0.5;
      chop.connect(cg); cg.connect(amp.gain);
      const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1500; bp.Q.value = 1.5;
      const g = c.createGain(); env(g.gain, t, 0.22, 0.003, dur);
      o.connect(amp); amp.connect(bp); bp.connect(g); g.connect(b.out);
      o.start(t); chop.start(t);
      burst(e, b, b.out, { type: "highpass", f: 4500, d: dur * 0.6, g: 0.1 });
    });
  }

  repaired(kind: "fire" | "breach" | "short", pan: number) {
    const e = this.eng;
    e.play({ key: "fixed", pri: PRI.normal, dur: 0.9, gain: 0.7, pan, cap: 3, wet: 0.3 }, (b) => {
      if (kind === "fire") {
        burst(e, b, b.out, { color: "pink", f: 3200, q: 0.7, a: 0.02, d: 0.5, g: 0.25 });
        bell(b, b.out, { t: b.t + 0.25, f: degHz(7), d: 0.4, g: 0.06, ratio: 2, index: 0.4 });
      } else if (kind === "breach") {
        tone(b, b.out, { f: 260, type: "triangle", d: 0.12, g: 0.22 });
        bell(b, b.out, { t: b.t + 0.04, f: 1750, d: 0.6, g: 0.08, ratio: 2.76, index: 1 });
      } else {
        tone(b, b.out, { f: 300, to: 900, glide: 0.2, type: "triangle", d: 0.25, g: 0.12 });
        bell(b, b.out, { t: b.t + 0.18, f: degHz(9), d: 0.5, g: 0.08, ratio: 3, index: 0.7 });
      }
    });
  }

  plated(pan: number) {
    const e = this.eng;
    e.play({ key: "plate", pri: PRI.normal, dur: 0.6, gain: 0.7, pan, cap: 2, wet: 0.2 }, (b) => {
      tone(b, b.out, { f: 220, type: "triangle", d: 0.15, g: 0.25 });
      bell(b, b.out, { f: 640, d: 0.45, g: 0.1, ratio: 2.4, index: 2 });
      burst(e, b, b.out, { f: 1200, q: 2, d: 0.05, g: 0.2 });
    });
  }

  // ================================================================ hands and things

  pickup(pan: number) {
    this.eng.play({ key: "carry", pri: PRI.ui, dur: 0.15, gain: 0.4, pan, cap: 2, gap: 0.05 }, (b) => {
      tone(b, b.out, { f: 520, to: 800, glide: 0.06, d: 0.08, g: 0.12 });
    });
  }

  drop(pan: number) {
    this.eng.play({ key: "carry", pri: PRI.ui, dur: 0.15, gain: 0.45, pan, cap: 2, gap: 0.05 }, (b) => {
      tone(b, b.out, { f: 220, to: 110, glide: 0.07, d: 0.09, g: 0.2 });
    });
  }

  loaded(pan: number) {
    const e = this.eng;
    e.play({ key: "load", pri: PRI.normal, dur: 0.4, gain: 0.7, pan, cap: 2 }, (b) => {
      burst(e, b, b.out, { f: 900, q: 2, d: 0.05, g: 0.3 });
      tone(b, b.out, { f: 170, type: "triangle", d: 0.06, g: 0.2 });
      burst(e, b, b.out, { t: b.t + 0.09, f: 2400, q: 4, d: 0.02, g: 0.25 });
      tone(b, b.out, { t: b.t + 0.09, f: 1100, type: "triangle", d: 0.03, g: 0.06 });
    });
  }

  /** Taking or leaving the helm / gun: a tiny click. */
  seat(take: boolean, pan: number) {
    const e = this.eng;
    e.play({ key: "seat", pri: PRI.ui, dur: 0.1, gain: 0.4, pan, cap: 2, gap: 0.03 }, (b) => {
      burst(e, b, b.out, { f: 3000, q: 4, d: 0.01, g: 0.2 });
      tone(b, b.out, { f: take ? 1200 : 900, d: 0.04, g: 0.06 });
    });
  }

  /** A room's machine runs down: a small falling whirr. */
  windDown(pan: number) {
    const e = this.eng;
    e.play({ key: "winddown", pri: PRI.normal, dur: 0.8, gain: 0.5, pan, cap: 2, wet: 0.15 }, (b) => {
      tone(b, b.out, { f: 420, to: 110, glide: 0.6, type: "triangle", d: 0.7, g: 0.16 });
      burst(e, b, b.out, { f: 900, q: 4, d: 0.03, g: 0.15 });
    });
  }

  /** A crank click (while cranking the reactor). k = 0..1, higher as the needle comes back. */
  crankClick(k: number, pan: number) {
    const e = this.eng;
    e.play({ key: "crank", pri: PRI.small, dur: 0.08, gain: 1.3, pan, cap: 3 }, (b) => {
      burst(e, b, b.out, { f: 1700 + 900 * k + rnd(-100, 100), q: 8, d: 0.016, g: 0.35 });
      tone(b, b.out, { f: 440 + 220 * k, type: "triangle", d: 0.02, g: 0.04 });
    });
  }

  cellMoved(plugged: boolean, pan: number) {
    const e = this.eng;
    e.play({ key: "cell", pri: PRI.normal, dur: 0.6, gain: 0.6, pan, cap: 2, wet: 0.2 }, (b) => {
      burst(e, b, b.out, { f: 1400, q: 3, d: 0.025, g: 0.25 });
      if (plugged) {
        tone(b, b.out, { t: b.t + 0.03, f: 220, to: 440, glide: 0.25, d: 0.35, g: 0.1 });
        tone(b, b.out, { t: b.t + 0.03, f: 330, to: 660, glide: 0.25, type: "triangle", d: 0.3, g: 0.04 });
      } else tone(b, b.out, { f: 700, to: 320, glide: 0.1, d: 0.12, g: 0.08 });
    });
  }

  /** A cell goes dark (the reactor ran hot too long): a power-down whine. */
  cellDark() {
    this.eng.play({ key: "dark", pri: PRI.big, dur: 1.2, gain: 0.7, wet: 0.3 }, (b) => {
      const lp = b.ctx.createBiquadFilter(); lp.type = "lowpass";
      lp.frequency.setValueAtTime(1500, b.t); lp.frequency.exponentialRampToValueAtTime(200, b.t + 0.9);
      lp.connect(b.out);
      tone(b, lp, { f: 440, to: 55, glide: 0.9, type: "sawtooth", d: 1, g: 0.15 });
    });
  }

  docked() {
    const e = this.eng;
    e.play({ key: "dock", pri: PRI.normal, dur: 1, gain: 0.7, pan: -0.15, wet: 0.3 }, (b) => {
      tone(b, b.out, { f: 95, to: 70, d: 0.3, g: 0.4 });
      bell(b, b.out, { f: 420, d: 0.5, g: 0.12, ratio: 1.41, index: 2 });
      burst(e, b, b.out, { t: b.t + 0.15, type: "highpass", f: 2500, a: 0.05, d: 0.5, g: 0.1 });
    });
  }

  hatchOpened() {
    const e = this.eng;
    e.play({ key: "hatch", pri: PRI.normal, dur: 1, gain: 0.7, pan: -0.15, wet: 0.3 }, (b) => {
      burst(e, b, b.out, { color: "pink", f: 400, to: 1600, glide: 0.4, q: 1.2, a: 0.1, d: 0.6, g: 0.3 });
      tone(b, b.out, { t: b.t + 0.45, f: 180, type: "triangle", d: 0.12, g: 0.2 });
      bell(b, b.out, { t: b.t + 0.45, f: 500, d: 0.3, g: 0.06, ratio: 2.4, index: 1.5 });
    });
  }

  crateCracked(scrap: number, pan: number) {
    const e = this.eng;
    e.play({ key: "crate", pri: PRI.normal, dur: 0.9, gain: 0.75, pan, wet: 0.25 }, (b) => {
      burst(e, b, b.out, { f: 1400, q: 3, d: 0.04, g: 0.4 });
      tone(b, b.out, { f: 380, type: "triangle", d: 0.06, g: 0.15 });
      for (let i = 0; i < 4; i++) burst(e, b, b.out, { t: b.t + 0.03 + Math.random() * 0.12, f: rnd(1800, 3500), q: 5, d: 0.02, g: 0.15 });
      if (scrap > 0) this.coinsInto(b, b.t + 0.18, 3);
    });
  }

  // ================================================================ the Devourer

  /** The Devourer bites a chunk off the hull as you jump with the gauge short. */
  bite(damage: number) {
    const e = this.eng, k = clamp01(damage / 30) * this.spook;
    e.duck(0.9, 1.2);
    e.play({ key: "bite", pri: PRI.big, dur: 1.6, gain: 0.8, wet: 0.35 }, (b) => {
      // A dark inhale, then two chomps.
      burst(e, b, b.out, { color: "brown", type: "lowpass", f: 200, to: 600, glide: 0.25, a: 0.2, d: 0.1, g: 0.3 * k + 0.1 });
      for (const at of [0.22, 0.5]) {
        const t = b.t + at;
        tone(b, b.out, { t, f: 85, to: 36, glide: 0.3, d: 0.4, g: 0.35 + 0.35 * k });
        burst(e, b, b.out, { t, color: "brown", type: "lowpass", f: 900, to: 160, glide: 0.25, d: 0.35, g: 0.6 });
        burst(e, b, b.out, { t: t + 0.02, f: 2600, q: 5, d: 0.03, g: 0.25 });
        for (let i = 0; i < 4; i++) burst(e, b, b.out, { t: t + 0.05 + Math.random() * 0.25, f: rnd(1800, 4000), q: 9, d: 0.02, g: 0.15 });
      }
      this.creakInto(b, b.t + 0.6, 0.9, 0.05);
    });
  }

  /** The hull creaks (the dark is close). */
  creak(gain = 1) {
    this.eng.play({ key: "creak", pri: PRI.small, dur: 1.2, gain: gain * this.spook, pan: rnd(-0.5, 0.5), wet: 0.5, cap: 1 }, (b) => {
      this.creakInto(b, b.t, rnd(0.6, 1.1), 0.25);
    });
  }

  /** A heartbeat thump for the last seconds before the Devourer arrives. */
  heartbeat(k: number) {
    const e = this.eng;
    e.play({ key: "heart", pri: PRI.tell, tell: true, dur: 0.6, gain: (0.5 + 0.5 * k) * this.spook }, (b) => {
      tone(b, b.out, { f: 70, to: 45, glide: 0.1, d: 0.16, g: 0.45 });
      tone(b, b.out, { t: b.t + 0.2, f: 62, to: 42, glide: 0.1, d: 0.2, g: 0.32 });
      burst(e, b, b.out, { type: "lowpass", f: 220, d: 0.1, g: 0.2, color: "brown" });
    });
  }

  private creakInto(b: Build, t: number, dur: number, g: number) {
    const c = b.ctx;
    const o = b.src(c.createOscillator()); o.type = "sawtooth";
    const f0 = rnd(55, 85);
    o.frequency.setValueAtTime(f0, t);
    o.frequency.linearRampToValueAtTime(f0 * rnd(0.85, 1.25), t + dur);
    const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 12;
    bp.frequency.setValueAtTime(rnd(350, 600), t);
    bp.frequency.linearRampToValueAtTime(rnd(500, 900), t + dur);
    const amp = c.createGain();
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(g, t + dur * 0.3);
    amp.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(bp); bp.connect(amp); amp.connect(b.out);
    o.start(t);
  }

  /** A passenger tips: a few coins. */
  tip(n = 2) {
    this.eng.play({ key: "tip", pri: PRI.normal, dur: 0.8, gain: 0.6, wet: 0.3, cap: 2 }, (b) => this.coinsInto(b, b.t, Math.min(4, 1 + n)));
  }

  private coinsInto(b: Build, t: number, n: number) {
    for (let i = 0; i < n; i++) bell(b, b.out, { t: t + i * 0.07, f: degHz(12 + i) * rnd(0.99, 1.01), d: 0.35, g: 0.09, ratio: 2.4, index: 0.6 });
  }

  // ================================================================ the Lantern Moth

  /** One wing beat: a soft, low whuff. `k` = 0..1 how close she is. */
  wing(k: number, pan: number) {
    const e = this.eng;
    e.play({ key: "wing", pri: PRI.normal, dur: 0.6, gain: (0.25 + 0.6 * k) * this.spook, pan, cap: 2, wet: 0.35 }, (b) => {
      burst(e, b, b.out, { color: "pink", type: "lowpass", f: 250, to: 900, glide: 0.15, q: 1.5, a: 0.12, d: 0.3, g: 0.6 });
      tone(b, b.out, { f: 48, to: 40, a: 0.08, d: 0.3, g: 0.12 });
    });
  }

  /** Every boss attack's tell has a sound (§14: and a visual). Tells are never dropped. */
  mothTell(attack: MothAttack, dur: number) {
    const e = this.eng, s = this.spook;
    const o = { key: "tell", tell: true, wet: 0.4 } as const;
    switch (attack) {
      case "gust": // wings fold back: a rising whoosh for the whole tell
        e.play({ ...o, dur: dur + 0.4, gain: 0.9 }, (b) => {
          burst(e, b, b.out, { color: "pink", f: 180, to: 1800, glide: dur, q: 2, a: dur * 0.9, d: 0.4, g: 0.55 });
          tone(b, b.out, { f: mtof(50), to: mtof(62), glide: dur, a: dur * 0.8, d: 0.4, g: 0.07, type: "triangle" });
          for (let i = 0; i < 3; i++) burst(e, b, b.out, { t: b.t + i * 0.25, color: "pink", type: "lowpass", f: 300, to: 900, glide: 0.12, a: 0.1, d: 0.2, g: 0.3 });
        });
        return;
      case "lunge": // she draws back, then her eyes are about to open: a rising, shimmering "eee"
        e.play({ ...o, dur: dur + 0.4, gain: 0.8 * s + 0.2 }, (b) => {
          const lp = b.ctx.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 6;
          lp.frequency.setValueAtTime(400, b.t); lp.frequency.exponentialRampToValueAtTime(3000, b.t + dur);
          lp.connect(b.out);
          tone(b, lp, { f: mtof(57), to: mtof(69), glide: dur, type: "sawtooth", a: dur * 0.85, d: 0.3, g: 0.07 });
          tone(b, lp, { f: mtof(57) * 1.006, to: mtof(69) * 1.006, glide: dur, type: "sawtooth", a: dur * 0.85, d: 0.3, g: 0.07 });
          burst(e, b, b.out, { color: "brown", type: "lowpass", f: 150, to: 400, glide: dur, a: dur * 0.7, d: 0.3, g: 0.4 });
        });
        return;
      case "dust": // a grey shimmer: soft sparkles drifting down
        e.play({ ...o, dur: dur + 0.8, gain: 0.8 }, (b) => {
          const n = 12;
          for (let i = 0; i < n; i++) bell(b, b.out, { t: b.t + (i / n) * dur, f: degHz(14 - i) * rnd(0.995, 1.005), d: 0.6, g: 0.05, ratio: 1.5, index: 0.6 });
          burst(e, b, b.out, { type: "highpass", f: 5000, to: 2000, glide: dur, a: dur * 0.6, d: 0.5, g: 0.12 });
        });
        return;
      case "larvae": // wet gurgles rising
        e.play({ ...o, dur: dur + 0.4, gain: 0.8 }, (b) => {
          for (let i = 0; i < 9; i++) {
            const t = b.t + (i / 9) * dur;
            tone(b, b.out, { t, f: 180 + i * 40, to: 320 + i * 60, glide: 0.06, d: 0.08, g: 0.12 });
            burst(e, b, b.out, { t, f: 500 + i * 60, q: 5, d: 0.06, g: 0.12 });
          }
        });
        return;
      case "grab": // a deep groan rising, her legs reaching
        e.play({ ...o, dur: dur + 0.5, gain: 0.85 * s + 0.15 }, (b) => {
          this.creakInto(b, b.t, dur, 0.09);
          const lp = b.ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 500; lp.connect(b.out);
          tone(b, lp, { f: 45, to: 70, glide: dur, type: "sawtooth", a: dur * 0.8, d: 0.4, g: 0.18 });
          tone(b, lp, { f: 67, to: 104, glide: dur, type: "sawtooth", a: dur * 0.8, d: 0.4, g: 0.1 });
        });
        return;
    }
  }

  /** An attack lands (the hull-hit sound comes from its "hit" event if it connects). */
  mothAttack(attack: MothAttack, countered: boolean) {
    const e = this.eng;
    switch (attack) {
      case "gust":
        e.duck(0.4, 1);
        e.play({ key: "matk", pri: PRI.big, dur: 1.6, gain: 0.8, wet: 0.3 }, (b) => {
          burst(e, b, b.out, { color: "pink", type: "lowpass", f: 2500, to: 300, glide: 1.2, a: 0.05, d: 1.2, g: 0.55 });
          if (countered) for (let i = 0; i < 3; i++) bell(b, b.out, { t: b.t + 0.2 + i * 0.08, f: degHz(7 + i * 2), d: 0.5, g: 0.08, ratio: 2, index: 0.4 });
        });
        return;
      case "lunge":
        e.play({ key: "matk", pri: PRI.big, dur: 1, gain: 0.8, wet: 0.3 }, (b) => {
          burst(e, b, b.out, { color: "pink", f: 2500, to: 400, glide: 0.4, q: 2, a: 0.03, d: 0.45, g: 0.45 });
          if (countered) bell(b, b.out, { t: b.t + 0.2, f: degHz(10), d: 0.5, g: 0.1, ratio: 2, index: 0.4 });
        });
        return;
      case "dust": // the lights go out
        e.duck(0.5, 1.5);
        e.play({ key: "matk", pri: PRI.big, dur: 1.6, gain: 0.8 * this.spook + 0.2, wet: 0.5 }, (b) => {
          const lp = b.ctx.createBiquadFilter(); lp.type = "lowpass";
          lp.frequency.setValueAtTime(2000, b.t); lp.frequency.exponentialRampToValueAtTime(120, b.t + 0.8);
          lp.connect(b.out);
          tone(b, lp, { f: 220, to: 55, glide: 0.8, type: "sawtooth", d: 1, g: 0.18 });
          tone(b, b.out, { f: 60, to: 40, d: 0.8, g: 0.3 });
        });
        return;
      case "larvae": // pods flung at the hull
        e.play({ key: "matk", pri: PRI.big, dur: 0.9, gain: 0.7, wet: 0.3 }, (b) => {
          for (let i = 0; i < 3; i++) {
            const t = b.t + i * 0.12;
            tone(b, b.out, { t, f: 600, to: 200, glide: 0.08, d: 0.1, g: 0.15 });
            burst(e, b, b.out, { t, f: 800, q: 3, d: 0.08, g: 0.2 });
          }
        });
        return;
      case "grab": // she clamps on
        e.duck(0.6, 1.5);
        e.play({ key: "matk", pri: PRI.big, dur: 1.6, gain: 0.55 * this.spook + 0.1, wet: 0.35 }, (b) => {
          tone(b, b.out, { f: 110, to: 40, glide: 0.3, d: 0.5, g: 0.55 });
          bell(b, b.out, { f: 180, d: 1, g: 0.18, ratio: 2.4, index: 2.5 });
          burst(e, b, b.out, { color: "brown", type: "lowpass", f: 800, to: 150, d: 0.5, g: 0.5 });
          this.creakInto(b, b.t + 0.2, 1.2, 0.09);
        });
        return;
    }
  }

  /** Her eyes open: the x2 window. A bright gleam everyone should hear. */
  eyesOpen() {
    this.eng.play({ key: "eyes", tell: true, dur: 1.4, gain: 0.9, wet: 0.45 }, (b) => {
      for (let i = 0; i < 5; i++) bell(b, b.out, { t: b.t + i * 0.05, f: degHz(9 + i), d: 0.9, g: 0.08, ratio: 2, index: 0.5 });
      tone(b, b.out, { f: degHz(14), to: degHz(16), glide: 0.3, a: 0.02, d: 1, g: 0.04 });
      burst(this.eng, b, b.out, { type: "highpass", f: 6000, to: 9000, d: 0.4, g: 0.06 });
    });
  }

  /** She changes phase: a big low swell. */
  mothPhase(phase: number) {
    const e = this.eng;
    e.duck(0.8, 2.5);
    e.play({ key: "mphase", pri: PRI.big, dur: 3.5, gain: 0.85 * this.spook + 0.15, wet: 0.5 }, (b) => {
      const lp = b.ctx.createBiquadFilter(); lp.type = "lowpass";
      lp.frequency.setValueAtTime(200, b.t); lp.frequency.linearRampToValueAtTime(900, b.t + 1.5); lp.frequency.linearRampToValueAtTime(250, b.t + 3.2);
      lp.connect(b.out);
      const root = phase === 3 ? 36 : 38;
      for (const m of [root, root + 7, root + 13]) {
        tone(b, lp, { f: mtof(m), type: "sawtooth", a: 1.2, d: 2, g: 0.12 });
        tone(b, lp, { f: mtof(m) * 1.007, type: "sawtooth", a: 1.2, d: 2, g: 0.1 });
      }
      for (let i = 0; i < 4; i++) this.wingInto(b, b.t + 0.3 + i * 0.5);
    });
  }

  private wingInto(b: Build, t: number) {
    burst(this.eng, b, b.out, { t, color: "pink", type: "lowpass", f: 250, to: 900, glide: 0.15, q: 1.5, a: 0.12, d: 0.3, g: 0.35 });
  }

  grabFree() {
    const e = this.eng;
    e.play({ key: "free", pri: PRI.big, dur: 1.6, gain: 0.85, wet: 0.4 }, (b) => {
      tone(b, b.out, { f: 300, to: 80, glide: 0.2, d: 0.25, g: 0.3 });
      burst(e, b, b.out, { color: "pink", f: 800, to: 3000, glide: 0.3, q: 1, d: 0.4, g: 0.25 });
      [5, 7, 9, 10, 12].forEach((d, i) => bell(b, b.out, { t: b.t + 0.15 + i * 0.07, f: degHz(d), d: 0.8, g: 0.11, ratio: 3, index: 0.8 }));
    });
  }

  // ================================================================ shop, fork, arrival

  /** The shop pointer moves onto an item. */
  tick(pitch = 0) {
    this.eng.play({ key: "tick", pri: PRI.ui, dur: 0.1, gain: 0.45, cap: 3, gap: 0.02 }, (b) => {
      tone(b, b.out, { f: degHz(10 + pitch), type: "triangle", d: 0.04, g: 0.12 });
      burst(this.eng, b, b.out, { f: 4000, q: 3, d: 0.008, g: 0.08 });
    });
  }

  /** Holding on something you can't buy: a soft "nope". */
  nope() {
    this.eng.play({ key: "nope", pri: PRI.ui, dur: 0.4, gain: 0.5, cap: 1, gap: 0.2 }, (b) => {
      tone(b, b.out, { f: 260, to: 200, type: "triangle", d: 0.12, g: 0.15 });
      tone(b, b.out, { t: b.t + 0.13, f: 220, to: 170, type: "triangle", d: 0.15, g: 0.15 });
    });
  }

  buy(big: boolean) {
    const e = this.eng;
    e.duck(0.3, 0.6);
    e.play({ key: "buy", pri: PRI.big, dur: 1.6, gain: 0.8, wet: 0.45 }, (b) => {
      this.coinsInto(b, b.t, big ? 4 : 2);
      const notes = big ? [5, 7, 9, 10] : [7, 10];
      notes.forEach((d, i) => bell(b, b.out, { t: b.t + 0.12 + i * 0.08, f: degHz(d), d: 1, g: 0.14, ratio: 3, index: 0.9 }));
      if (big) tone(b, b.out, { t: b.t + 0.12, f: degHz(0), type: "triangle", d: 1, g: 0.08 });
    });
  }

  sold() {
    this.eng.play({ key: "sold", pri: PRI.normal, dur: 0.8, gain: 0.7, wet: 0.3 }, (b) => {
      for (let i = 0; i < 3; i++) bell(b, b.out, { t: b.t + i * 0.09, f: degHz(12 - i) * rnd(0.99, 1.01), d: 0.35, g: 0.09, ratio: 2.4, index: 0.6 });
    });
  }

  ready(crew = 0) {
    this.eng.play({ key: "ready", pri: PRI.normal, dur: 0.9, gain: 0.75, wet: 0.35, cap: 3 }, (b) => {
      const base = 5 + (crew % 4);
      bell(b, b.out, { f: degHz(base), d: 0.5, g: 0.13, ratio: 3, index: 0.7 });
      bell(b, b.out, { t: b.t + 0.11, f: degHz(base + 3), d: 0.8, g: 0.15, ratio: 3, index: 0.7 });
    });
  }

  /** A soft clock tick for the last seconds of a countdown. */
  countdown(last: boolean) {
    this.eng.play({ key: "count", pri: PRI.normal, dur: 0.5, gain: 0.6, wet: 0.2 }, (b) => {
      bell(b, b.out, { f: last ? degHz(10) : degHz(5), d: last ? 0.5 : 0.2, g: 0.1, ratio: 2, index: 0.4 });
      burst(this.eng, b, b.out, { f: 2500, q: 4, d: 0.012, g: 0.12 });
    });
  }

  /** The fork is decided: the ship swings onto its lane. */
  lane() {
    const e = this.eng;
    e.play({ key: "lane", pri: PRI.big, dur: 1.4, gain: 0.8, wet: 0.4 }, (b) => {
      burst(e, b, b.out, { color: "pink", f: 400, to: 2200, glide: 0.5, q: 1.2, a: 0.25, d: 0.6, g: 0.35 });
      [0, 4, 7].forEach((d, i) => bell(b, b.out, { t: b.t + 0.3 + i * 0.06, f: degHz(d + 5), d: 0.9, g: 0.1, ratio: 3, index: 0.7 }));
    });
  }

  /** Arriving at a stop: a music-box hello (ports warmer, the boss ominous). */
  arrive(kind: StopKind) {
    const e = this.eng;
    if (kind === "boss") {
      e.duck(0.7, 3);
      e.play({ key: "arrive", pri: PRI.big, dur: 4, gain: 0.9 * this.spook + 0.1, wet: 0.55 }, (b) => {
        const lp = b.ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 600; lp.connect(b.out);
        for (const m of [38, 45, 50]) {
          tone(b, lp, { f: mtof(m), type: "sawtooth", a: 0.8, d: 3, g: 0.12 });
          tone(b, lp, { f: mtof(m) * 1.005, type: "sawtooth", a: 0.8, d: 3, g: 0.1 });
        }
        for (let i = 0; i < 3; i++) this.wingInto(b, b.t + 1.2 + i * 0.7);
      });
      return;
    }
    e.play({ key: "arrive", pri: PRI.normal, dur: 2.5, gain: 0.7, wet: 0.5 }, (b) => {
      const seq = kind === "port" ? [0, 2, 4, 5, 7] : kind === "hazard" ? [5, 4, 2, 4] : [0, 2, 3, 5];
      seq.forEach((d, i) => bell(b, b.out, { t: b.t + i * 0.16, f: degHz(d + 5), d: 1.2, g: 0.1, ratio: 4, index: 0.6 }));
      if (kind === "port") for (const m of [50, 57, 62, 66]) tone(b, b.out, { f: mtof(m), type: "triangle", a: 0.4, d: 1.8, g: 0.03 });
    });
  }

  /** The wreck sputters to life (launch). */
  launch() {
    const e = this.eng;
    e.play({ key: "launch", pri: PRI.big, dur: 3, gain: 0.8, wet: 0.3 }, (b) => {
      for (let i = 0; i < 9; i++) {
        const t = b.t + i * (0.22 - i * 0.015);
        tone(b, b.out, { t, f: 60 + i * 6, to: 40 + i * 5, glide: 0.08, type: "triangle", d: 0.12, g: 0.25 });
        burst(e, b, b.out, { t, type: "lowpass", f: 500 + i * 80, d: 0.08, g: 0.2, color: "brown" });
      }
      const lp = b.ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 500; lp.connect(b.out);
      tone(b, lp, { t: b.t + 1.3, f: 55, to: 82, glide: 1.2, type: "sawtooth", a: 0.5, d: 1.3, g: 0.2 });
    });
  }

  // ================================================================ endings

  won() {
    const e = this.eng;
    e.duck(1, 6);
    e.play({ key: "end", pri: PRI.big, dur: 6, gain: 0.95, wet: 0.5 }, (b) => {
      const arp = [0, 2, 4, 5, 7, 9, 10, 12];
      arp.forEach((d, i) => bell(b, b.out, { t: b.t + i * 0.11, f: degHz(d + 3), d: 0.9, g: 0.13, ratio: 4, index: 0.6 }));
      const t1 = b.t + arp.length * 0.11;
      const lp = b.ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1800; lp.connect(b.out);
      for (const m of [38, 50, 57, 62, 66, 69, 76]) {
        tone(b, lp, { t: t1, f: mtof(m), type: "sawtooth", a: 0.15, d: 4, g: 0.04 });
        tone(b, lp, { t: t1, f: mtof(m) * 1.004, type: "triangle", a: 0.15, d: 4, g: 0.05 });
      }
      [10, 12, 14, 15].forEach((d, i) => bell(b, b.out, { t: t1 + 0.4 + i * 0.25, f: degHz(d), d: 1.5, g: 0.08, ratio: 3, index: 0.6 }));
    });
  }

  lost() {
    const e = this.eng;
    e.duck(1, 6);
    e.play({ key: "end", pri: PRI.big, dur: 6, gain: 0.9, wet: 0.55 }, (b) => {
      // A gentle descending phrase in D minor, then a low swell.
      const notes = [74, 72, 69, 65, 62];
      notes.forEach((m, i) => bell(b, b.out, { t: b.t + i * 0.42, f: mtof(m), d: 1.6, g: 0.13, ratio: 4, index: 0.5 }));
      const lp = b.ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 700; lp.connect(b.out);
      for (const m of [38, 50, 53, 57]) tone(b, lp, { t: b.t + 0.8, f: mtof(m), type: "sawtooth", a: 1.5, d: 3.5, g: 0.05 });
      tone(b, b.out, { t: b.t + 2, f: 55, to: 36, glide: 2, a: 0.6, d: 3, g: 0.25 * this.spook });
    });
  }
}

