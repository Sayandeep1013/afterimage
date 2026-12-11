import { clamp, rngFor, round2 } from "@/lib/rng";
import { ESTIMATION_LINES } from "../estimation/copy";
import type { GameLogic, Mode } from "../types";

/**
 * tempo: hear a beat, it stops, tap it back.
 *
 * Your tempo is worked out from the gaps between your taps (the median gap, so one
 * stray tap does not sink you). Scoring uses the log of the ratio between your tempo
 * and the original, so rushing by 5% costs the same as dragging by 5%.
 */

export type TempoTarget = { bpm: number };
export type TempoPick = { bpm: number };

export const TEMPO_ACCENT = "#FFD166";
/** Beats played before it stops. */
export const TEMPO_BEATS: Record<Mode, number> = { easy: 8, hard: 6, brutal: 4 };
/** Taps needed for a tempo (gaps = taps − 1). */
export const MIN_TAPS = 4;
/** Only the latest taps count, so you can settle in. */
export const MAX_TAPS = 12;
/** Gaussian sharpness on the log-ratio error: 5% off ≈ 9.0, 10% ≈ 6.6, 20% ≈ 2.6. */
export const TEMPO_K = 45;
export const MAX_BPM = 400;

const RANGE: Record<Mode, readonly [number, number]> = { easy: [70, 130], hard: [56, 160], brutal: [46, 190] };

/** A tempo from tap times (ms): 60000 / the median gap between consecutive taps. 0 if too few. */
export function tempoFromTaps(times: readonly number[]): number {
  const recent = times.slice(-MAX_TAPS);
  if (recent.length < MIN_TAPS) return 0;
  const gaps = recent.slice(1).map((t, i) => t - recent[i]!).filter((g) => g > 0).sort((a, b) => a - b);
  if (gaps.length === 0) return 0;
  const mid = gaps.length / 2;
  const median = gaps.length % 2 ? gaps[Math.floor(mid)]! : (gaps[mid - 1]! + gaps[mid]!) / 2;
  return round2(clamp(60000 / median, 0, MAX_BPM));
}

export function scoreTempo(target: TempoTarget, pick: TempoPick): number {
  if (!(pick.bpm > 0)) return 0;
  const err = Math.log(pick.bpm / target.bpm);
  return round2(clamp(10 * Math.exp(-TEMPO_K * err * err), 0, 10));
}

const describe = (bpm: number) => (bpm > 0 ? `${Math.round(bpm)} bpm` : "no tempo");

export const tempoLogic: GameLogic<TempoTarget, TempoPick> = {
  id: "tempo",
  name: "tempo",
  tagline: "hear a beat. it stops. tap it back at the same speed.",
  intro: [
    "a click track plays for a few beats, then goes silent.",
    "tap the pad at the speed you heard: at least four taps. your tempo comes from the gaps between them.",
  ],
  accent: TEMPO_ACCENT,
  modes: ["easy", "hard", "brutal"],
  modeHint: (mode) => ({
    easy: "8 beats to listen, with a pulse to watch. 70–130 bpm.",
    hard: "6 beats, sound only. 56–160 bpm.",
    brutal: "4 beats, sound only. 46–190 bpm. 8 seconds to answer.",
  })[mode],
  stimulusLabel: null,
  // the clicks plus one more beat of silence, so the last click is heard in full
  stimulusMs: (target, mode) => Math.round(((TEMPO_BEATS[mode] + 0.6) * 60000) / target.bpm),
  inputTimerMs: (mode) => mode === "brutal" ? 8000 : null,
  targets(seed, mode, rounds) {
    const rng = rngFor(seed, "tempo:targets");
    const [lo, hi] = RANGE[mode];
    return Array.from({ length: rounds }, () => ({ bpm: rng.int(lo, hi) }));
  },
  initialPick: () => ({ bpm: 0 }),
  parsePick(raw) {
    if (!raw || typeof raw !== "object") return null;
    const { bpm } = raw as Record<string, unknown>;
    if (typeof bpm !== "number" || !Number.isFinite(bpm) || bpm < 0 || bpm > MAX_BPM) return null;
    return { bpm };
  },
  score: (target, pick) => scoreTempo(target, pick),
  describeTarget: (t) => describe(t.bpm),
  describePick: (p) => describe(p.bpm),
  noun: "rhythm",
  challengePrompt: "can you keep the beat better than me?",
  roundLines: ESTIMATION_LINES,
};
