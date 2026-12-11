import { rngFor, round2, type Rng } from "@/lib/rng";
import { startAwayFrom } from "../estimation/score";
import type { GameLogic, Mode } from "../types";
import { SPLIT_LINES } from "./copy";

export type SplitPick = { percent: number };

/**
 * Where and how big a bar is drawn. Display only: the score depends on `percent` alone.
 *
 * The bar you look at and the bar you answer on never share a size or a place, so you
 * cannot hold a finger (or the cursor) on the lit edge and drag the answer back to it.
 * On hard and brutal the answer bar may stand upright; on brutal it may fill from the far end.
 */
export type BarView = {
  /** length as a share of the space available, 40–100 */
  size: number;
  /** -1 … 1: where the bar sits in the space left over (−1 start, 1 end) */
  shift: number;
  /** thickness in px */
  thickness: number;
  vertical: boolean;
  /** fills from the right (or the top) instead of the left (or the bottom) */
  fromEnd: boolean;
};

export type SplitTarget = { percent: number; shown: BarView; answer: BarView };

export const SPLIT_ACCENT = "#FF79B9";

/** The answer bar's length differs from the shown bar's by at least this many points. */
export const MIN_SIZE_GAP = 20;

function sign(x: number): number {
  return x < 0 ? -1 : 1;
}

/** The shown bar and a deliberately different answer bar for one round. */
export function splitLayout(rng: Rng, mode: Mode): { shown: BarView; answer: BarView } {
  const shown: BarView = {
    size: rng.int(48, 100),
    shift: round2(rng.range(-1, 1)),
    thickness: rng.int(40, 64),
    vertical: false,
    fromEnd: false,
  };
  const vertical = mode !== "easy" && rng.next() < 0.5;
  const fromEnd = mode === "brutal" && rng.next() < 0.5;
  let size = rng.int(40, 100);
  if (!vertical && Math.abs(size - shown.size) < MIN_SIZE_GAP) {
    size = shown.size >= 70 ? shown.size - MIN_SIZE_GAP - rng.int(0, 8) : shown.size + MIN_SIZE_GAP + rng.int(0, 8);
  }
  const answer: BarView = {
    size: Math.max(40, Math.min(100, size)),
    // the other side of the stage from the shown bar
    shift: round2(-sign(shown.shift) * rng.range(0.35, 1)),
    thickness: rng.int(40, 64),
    vertical,
    fromEnd,
  };
  return { shown, answer };
}

export const splitLogic: GameLogic<SplitTarget, SplitPick> = {
  id: "split",
  name: "split",
  tagline: "remember how much of the bar was lit. rebuild the split.",
  intro: [
    "a bar lights up partway along. remember what share of it was lit.",
    "then rebuild that share on a new bar. it will be a different size, in a different place, so judge the proportion, not the spot.",
  ],
  accent: SPLIT_ACCENT,
  modes: ["easy", "hard", "brutal"],
  modeHint: (mode) => ({
    easy: "3 seconds to look. your bar shows the percentage.",
    hard: "2 seconds to look. the new bar may stand upright.",
    brutal: "1.2 seconds to look. it may fill from the far end. 5 seconds to answer.",
  })[mode],
  stimulusLabel: "seconds to remember",
  stimulusMs: (_target, mode) => ({ easy: 3000, hard: 2000, brutal: 1200 })[mode],
  inputTimerMs: (mode) => mode === "brutal" ? 5000 : null,
  targets(seed, mode, rounds) {
    // percentages keep their own stream, so changing the layout never changes the answers
    const rng = rngFor(seed, "split:targets");
    const layout = rngFor(seed, `split:layout:${mode}`);
    return Array.from({ length: rounds }, () => ({ percent: rng.int(12, 88), ...splitLayout(layout, mode) }));
  },
  initialPick: (seed, round, target) => ({
    percent: startAwayFrom(rngFor(seed, `split:start:${round}`), target.percent, 0, 100, 20),
  }),
  parsePick(raw) {
    if (!raw || typeof raw !== "object" || !("percent" in raw)) return null;
    const { percent } = raw;
    if (typeof percent !== "number" || !Number.isInteger(percent) || percent < 0 || percent > 100) return null;
    return { percent };
  },
  score(target, pick) {
    const gap = (pick.percent - target.percent) / 12;
    return round2(10 * Math.exp(-(gap ** 2)));
  },
  describeTarget: ({ percent }) => `${percent}%`,
  describePick: ({ percent }) => `${percent}%`,
  noun: "proportions",
  roundLines: SPLIT_LINES,
};
