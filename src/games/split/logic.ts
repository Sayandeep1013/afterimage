import { rngFor, round2 } from "@/lib/rng";
import { startAwayFrom } from "../estimation/score";
import type { GameLogic } from "../types";
import { SPLIT_LINES } from "./copy";

export type SplitPick = { percent: number };

export const SPLIT_ACCENT = "#FF79B9";

export const splitLogic: GameLogic<SplitPick, SplitPick> = {
  id: "split",
  name: "split",
  tagline: "remember how much of the bar was lit. rebuild the split.",
  intro: [
    "a bar lights up partway across. remember how much it filled.",
    "drag the slider to rebuild the split. five bars, five guesses.",
  ],
  accent: SPLIT_ACCENT,
  modes: ["easy", "hard", "brutal"],
  modeHint: (mode) => ({
    easy: "3 seconds to look. your slider shows the percentage.",
    hard: "2 seconds to look. judge your slider by eye.",
    brutal: "1.2 seconds to look. 5 seconds to answer.",
  })[mode],
  stimulusLabel: "seconds to remember",
  stimulusMs: (_target, mode) => ({ easy: 3000, hard: 2000, brutal: 1200 })[mode],
  inputTimerMs: (mode) => mode === "brutal" ? 5000 : null,
  targets(seed, _mode, rounds) {
    const rng = rngFor(seed, "split:targets");
    return Array.from({ length: rounds }, () => ({ percent: rng.int(12, 88) }));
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
