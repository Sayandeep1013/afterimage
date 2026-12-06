import { clamp, rngFor, round2 } from "@/lib/rng";
import type { GameLogic, Mode } from "../types";
import { SOUND_LINES } from "./copy";

/**
 * sound: hear a pure tone, lose it, retune a live tone to match it.
 *
 * Scoring works on the ERB-rate scale (equivalent rectangular bandwidths),
 * which tracks how the ear spaces pitches better than raw hertz. The distance is
 * normalised by a fixed span (so a semitone costs the same in every mode; harder
 * modes are harder through shorter tones and wider ranges), then fed through two
 * Gaussians: a narrow one that rewards precision and a wide, low one that keeps
 * "right register, wrong note" from scoring zero.
 *
 * Calibration at 440 Hz: quarter tone ≈ 8.8 · semitone ≈ 6.0 · whole tone ≈ 3.3.
 */

export type SoundTarget = { hz: number };
export type SoundPick = { hz: number };

/** [low, high] in Hz for each mode. */
export const SOUND_RANGE: Record<Mode, readonly [number, number]> = {
  easy: [110, 1100],
  hard: [80, 1400],
  brutal: [55, 1760],
};
const TONE_MS: Record<Mode, number> = { easy: 2500, hard: 1500, brutal: 1000 };
const INPUT_MS: Record<Mode, number | null> = { easy: null, hard: null, brutal: 6000 };

/** Targets sit in the middle 80% of the range (in log space), away from the edges. */
const TARGET_MARGIN = 0.1;
/** The starting pick is at least this far from the target, as a fraction of the log range. */
const START_MIN_GAP = 0.25;
const START_MAX_GAP = 0.55;
/** Starting picks stay this far inside the range ends. */
const START_EDGE = 0.02;

/** Anything a browser oscillator can plausibly produce and an ear can hear. */
const PICK_MIN_HZ = 20;
const PICK_MAX_HZ = 20000;

/** ERB-rate (Glasberg & Moore): number of ERBs below frequency f. */
export function erbRate(hz: number): number {
  return 21.4 * Math.log10(1 + 0.00437 * hz);
}

/** Position of a frequency within the mode's range on a log scale, 0 (low) … 1 (high). */
export function logPos(hz: number, mode: Mode): number {
  const [lo, hi] = SOUND_RANGE[mode];
  return Math.log(hz / lo) / Math.log(hi / lo);
}

/** Inverse of logPos. */
export function fromLogPos(pos: number, mode: Mode): number {
  const [lo, hi] = SOUND_RANGE[mode];
  return lo * Math.pow(hi / lo, pos);
}

/** Signed difference in semitones from target to pick (positive = pick is higher). */
export function semitonesBetween(targetHz: number, pickHz: number): number {
  return 12 * Math.log2(pickHz / targetHz);
}

/** ERB span used to normalise distances (≈ the easy range, 110–1100 Hz). */
const ERB_SPAN = 12.7;

export function scoreSound(target: SoundTarget, pick: SoundPick, _mode?: Mode): number {
  if (!(pick.hz > 0) || !(target.hz > 0)) return 0;
  const d = Math.abs(erbRate(target.hz) - erbRate(pick.hz)) / ERB_SPAN;
  const d2 = d * d;
  const s = Math.max(10 * Math.exp(-650 * d2), 4 * Math.exp(-60 * d2));
  return round2(clamp(s, 0, 10));
}

/** Round a frequency to 2 decimals for storage. */
export function tidyHz(hz: number): number {
  return Math.round(hz * 100) / 100;
}

export function describeHz(hz: number): string {
  return `${Math.round(hz)} Hz`;
}

function isNum(x: unknown, lo: number, hi: number): x is number {
  return typeof x === "number" && Number.isFinite(x) && x >= lo && x <= hi;
}

export const soundLogic: GameLogic<SoundTarget, SoundPick> = {
  id: "sound",
  name: "sound",
  tagline: "hear a tone for a moment. hum it back with your thumb.",
  intro: [
    "most people can't name a note. almost nobody can hold one in their head for long.",
    "five tones. each one plays, then stops. drag up or down to retune yours until it matches.",
  ],
  accent: "#2EE6C5",
  modes: ["easy", "hard", "brutal"],
  modeHint: (mode) =>
    ({
      easy: "2.5 seconds of tone. 110 to 1100 Hz.",
      hard: "1.5 seconds of tone. 80 to 1400 Hz.",
      brutal: "1 second of tone. 55 to 1760 Hz. 6 seconds to answer.",
    })[mode],
  // The waveform is the timer: a seconds counter would compete with listening.
  stimulusLabel: null,
  stimulusMs: (_t, mode) => TONE_MS[mode],
  inputTimerMs: (mode) => INPUT_MS[mode],
  targets(seed, mode, rounds) {
    const rng = rngFor(seed, "sound:targets");
    const out: SoundTarget[] = [];
    for (let i = 0; i < rounds; i++) {
      const pos = rng.range(TARGET_MARGIN, 1 - TARGET_MARGIN);
      out.push({ hz: Math.round(fromLogPos(pos, mode) * 10) / 10 });
    }
    return out;
  },
  initialPick(seed, round, target, mode) {
    // Start clearly elsewhere: a quarter of the range or more, in whichever direction has room.
    const rng = rngFor(seed, `sound:start:${round}`);
    const t = clamp(logPos(target.hz, mode), 0, 1);
    const roomUp = 1 - START_EDGE - t;
    const roomDown = t - START_EDGE;
    const coin = rng.next();
    const up = roomUp >= START_MIN_GAP && roomDown >= START_MIN_GAP ? coin < 0.5 : roomUp >= roomDown;
    const room = up ? roomUp : roomDown;
    const gap = rng.range(START_MIN_GAP, Math.max(START_MIN_GAP, Math.min(START_MAX_GAP, room)));
    const pos = clamp(up ? t + gap : t - gap, 0, 1);
    return { hz: tidyHz(fromLogPos(pos, mode)) };
  },
  parsePick(raw) {
    if (!raw || typeof raw !== "object") return null;
    const { hz } = raw as Record<string, unknown>;
    if (!isNum(hz, PICK_MIN_HZ, PICK_MAX_HZ)) return null;
    return { hz };
  },
  score: (target, pick, mode) => scoreSound(target, pick, mode),
  describeTarget: (t) => describeHz(t.hz),
  describePick: (p) => describeHz(p.hz),
  noun: "pitch",
  roundLines: SOUND_LINES,
};
