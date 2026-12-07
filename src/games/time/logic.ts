import { clamp, rngFor, round2 } from "@/lib/rng";
import type { GameLogic, Mode } from "../types";
import { TIME_LINES } from "./copy";

/**
 * time: a light stays on for a while; hold to keep it on for the same length.
 *
 * Scoring uses the log of the ratio between your hold and the original, so
 * holding twice as long costs the same as holding half as long, and a 100 ms
 * miss matters more on a short interval than a long one (timing error grows
 * with the interval, so this is the fair yardstick). The error goes through a
 * Gaussian that tightens per mode.
 */

export type TimeTarget = { ms: number };
export type TimePick = { ms: number };

/** [shortest, longest] target duration in ms for each mode. */
export const TIME_RANGE: Record<Mode, readonly [number, number]> = {
  easy: [1000, 3500],
  hard: [500, 6000],
  brutal: [400, 8000],
};
/** Gaussian sharpness on the log-ratio error. */
export const TIME_K: Record<Mode, number> = { easy: 12, hard: 16, brutal: 20 };

/** Hard upper bound on any pick, from the network or the UI. */
export const MAX_PICK_MS = 60000;
/** Holds past this multiple of the mode's longest target submit by themselves. */
const HOLD_CAP_FACTOR = 2.5;

/** How long a hold may last before the input submits it on its own. */
export function holdCapMs(mode: Mode): number {
  return Math.min(MAX_PICK_MS, TIME_RANGE[mode][1] * HOLD_CAP_FACTOR);
}

export function scoreTime(target: TimeTarget, pick: TimePick, mode: Mode): number {
  if (!(pick.ms > 0) || !(target.ms > 0)) return 0;
  const logErr = Math.abs(Math.log(pick.ms / target.ms));
  const s = 10 * Math.exp(-TIME_K[mode] * logErr * logErr);
  return round2(clamp(s, 0, 10));
}

/** "2.31 s" */
export function describeMs(ms: number): string {
  return `${(ms / 1000).toFixed(2)} s`;
}

/** Signed difference, "+0.27 s" / "−0.40 s" / "±0.00 s". */
export function describeDelta(targetMs: number, pickMs: number): string {
  const d = (pickMs - targetMs) / 1000;
  const abs = Math.abs(d).toFixed(2);
  if (abs === "0.00") return `±${abs} s`;
  return `${d > 0 ? "+" : "−"}${abs} s`;
}

export const timeLogic: GameLogic<TimeTarget, TimePick> = {
  id: "time",
  name: "time",
  tagline: "a light stays on for a while. keep it on for exactly as long.",
  intro: [
    "your sense of a second stretches when you're bored and shrinks when you're busy. let's measure it.",
    "a light turns on, stays on for a while, then goes off. then it's yours: press and hold to turn it on, and let go when it has been on just as long.",
  ],
  accent: "#8A7CFF",
  modes: ["easy", "hard", "brutal"],
  modeHint: (mode) =>
    ({
      easy: "1 to 3.5 seconds. a seconds counter while you hold.",
      hard: "half a second to 6. no numbers.",
      brutal: "0.4 to 8 seconds. no numbers. stricter scoring.",
    })[mode],
  // Nothing may reveal the duration: no countdown during the stimulus.
  stimulusLabel: null,
  stimulusMs: (target) => target.ms,
  inputTimerMs: () => null,
  targets(seed, mode, rounds) {
    const rng = rngFor(seed, "time:targets");
    const [lo, hi] = TIME_RANGE[mode];
    const out: TimeTarget[] = [];
    for (let i = 0; i < rounds; i++) {
      const ms = Math.exp(rng.range(Math.log(lo), Math.log(hi)));
      out.push({ ms: clamp(Math.round(ms / 10) * 10, lo, hi) });
    }
    return out;
  },
  initialPick: () => ({ ms: 0 }),
  parsePick(raw) {
    if (!raw || typeof raw !== "object") return null;
    const { ms } = raw as Record<string, unknown>;
    if (typeof ms !== "number" || !Number.isFinite(ms) || ms <= 0 || ms > MAX_PICK_MS) return null;
    return { ms };
  },
  score: (target, pick, mode) => scoreTime(target, pick, mode),
  describeTarget: (t) => describeMs(t.ms),
  describePick: (p) => describeMs(p.ms),
  noun: "time",
  roundLines: TIME_LINES,
};
