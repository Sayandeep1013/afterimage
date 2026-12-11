"use client";
/**
 * Synthesized sound. No audio files: short sine/triangle blips for UI,
 * plus a controllable tone for the sound game.
 * UI sounds respect the mute toggle; game tones (the stimulus itself) do not.
 */
import { isMuted } from "./device";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function context(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended" && !paused) void ctx.resume();
  return ctx;
}

let paused = false;

/** Silences everything while an ad break plays (the ad has its own sound). */
export function setAudioPaused(v: boolean): void {
  paused = v;
  if (!ctx) return;
  if (v && ctx.state === "running") void ctx.suspend();
  if (!v && ctx.state === "suspended") void ctx.resume();
}

/** Call from a user gesture (tap/click) so browsers allow audio later. */
export function unlockAudio(): void {
  context();
}

function blip(freq: number, opts: { type?: OscillatorType; gain?: number; dur?: number; delay?: number; glideTo?: number } = {}) {
  if (isMuted()) return;
  const c = context();
  if (!c || !master) return;
  const { type = "sine", gain = 0.12, dur = 0.09, delay = 0, glideTo } = opts;
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur = 0.05, gain = 0.06, freq = 2400) {
  if (isMuted()) return;
  const c = context();
  if (!c || !master) return;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const bp = c.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = freq;
  bp.Q.value = 1.2;
  const g = c.createGain();
  g.gain.value = gain;
  src.connect(bp).connect(g).connect(master);
  src.start();
}

export const sfx = {
  tap: () => blip(620, { dur: 0.06, gain: 0.08 }),
  back: () => blip(420, { dur: 0.07, gain: 0.07 }),
  tick: () => noise(0.025, 0.05, 3200),
  count: (i: number) => blip([392, 440, 523.25][i] ?? 523.25, { type: "triangle", dur: 0.12, gain: 0.1 }),
  go: () => {
    blip(659.25, { type: "triangle", dur: 0.18, gain: 0.11 });
    blip(987.77, { type: "sine", dur: 0.22, gain: 0.05, delay: 0.03 });
  },
  vanish: () => blip(880, { dur: 0.5, gain: 0.05, glideTo: 220 }),
  submit: () => {
    blip(523.25, { dur: 0.08, gain: 0.09 });
    blip(783.99, { dur: 0.12, gain: 0.08, delay: 0.06 });
  },
  /** a short motif whose brightness follows the score */
  reveal: (score: number) => {
    const steps = score >= 9 ? [523.25, 659.25, 783.99, 1046.5] : score >= 7 ? [523.25, 659.25, 783.99] : score >= 4.5 ? [440, 523.25] : [311.13, 233.08];
    steps.forEach((f, i) => blip(f, { type: "triangle", dur: 0.16, gain: 0.08, delay: i * 0.075 }));
  },
  glitch: () => {
    noise(0.12, 0.08, 900);
    blip(140, { type: "square", dur: 0.12, gain: 0.03, glideTo: 70 });
  },
  final: () =>
    [392, 523.25, 659.25, 783.99].forEach((f, i) =>
      blip(f, { type: "sine", dur: 0.35, gain: 0.06, delay: i * 0.09 }),
    ),
};

export type ToneHandle = { setFreq(hz: number): void; stop(fadeMs?: number): void };

/**
 * A sustained sine tone for the sound game. Ignores mute: the tone *is* the game.
 * Returns null when audio is unavailable.
 */
export function startTone(hz: number, gain = 0.22): ToneHandle | null {
  const c = context();
  if (!c || !master) return null;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = "sine";
  osc.frequency.value = hz;
  g.gain.setValueAtTime(0.0001, c.currentTime);
  g.gain.exponentialRampToValueAtTime(gain, c.currentTime + 0.04);
  osc.connect(g).connect(master);
  osc.start();
  let stopped = false;
  return {
    setFreq(next) {
      if (stopped) return;
      osc.frequency.setTargetAtTime(next, c.currentTime, 0.015);
    },
    stop(fadeMs = 60) {
      if (stopped) return;
      stopped = true;
      const t = c.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(Math.max(g.gain.value, 0.0001), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + fadeMs / 1000);
      osc.stop(t + fadeMs / 1000 + 0.02);
    },
  };
}

/** One percussive click on the audio clock. Ignores mute: in tempo the clicks are the game. */
function clickAt(c: AudioContext, out: AudioNode, t: number, accent: boolean, gain = 0.5): OscillatorNode {
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(accent ? 1760 : 1320, t);
  osc.frequency.exponentialRampToValueAtTime(accent ? 880 : 660, t + 0.05);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + 0.08);
  return osc;
}

/**
 * A metronome: `count` clicks at `bpm`, scheduled on the audio clock (sample-accurate,
 * unlike timers). Returns a cancel function, or null when audio is unavailable.
 */
export function playClicks(bpm: number, count: number, startInMs = 0): (() => void) | null {
  const c = context();
  if (!c || !master) return null;
  const t0 = c.currentTime + 0.03 + startInMs / 1000;
  const beat = 60 / bpm;
  const oscs = Array.from({ length: count }, (_, i) => clickAt(c, master!, t0 + i * beat, i === 0));
  return () => {
    for (const o of oscs) {
      try {
        o.stop();
      } catch {
        /* already stopped */
      }
    }
  };
}

/** A single click now, for a tap. */
export function tapClick(): void {
  const c = context();
  if (!c || !master) return;
  clickAt(c, master, c.currentTime + 0.001, false, 0.35);
}
