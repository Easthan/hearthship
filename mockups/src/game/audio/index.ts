// Hearthship's sound: everything synthesized with Web Audio, driven by the game state.
//
//   import { GameAudio } from "./audio/index.ts";
//   const audio = new GameAudio();
//   audio.unlockOn(window);                       // first click / key / tap turns sound on
//   step(state, inputs); audio.frame(state, dt);  // after every sim step
//
// engine.ts  the context, buses, voice limiter, ducking, reverb, building blocks
// sfx.ts     every one-shot sound          loops.ts   continuous sounds (fires, Devourer...)
// babble.ts  crew and alien gibberish      music.ts   generative music per phase
// game-audio.ts  GameAudio: reads state + events, plays the above
// demo.ts    the sound.html test bench

export { GameAudio } from "./game-audio.ts";
export type { Loops } from "./game-audio.ts";
export { Sfx, surgeSize } from "./sfx.ts";
export { Music } from "./music.ts";
export type { MusicMood } from "./music.ts";
export { babble, CREW_VOICES, SPECIES_VOICES } from "./babble.ts";
export type { VoiceSpec, Mood } from "./babble.ts";
export { Engine } from "./engine.ts";
