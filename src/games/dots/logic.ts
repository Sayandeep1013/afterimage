import { clamp, rngFor } from "@/lib/rng";
import { ESTIMATION_LINES } from "../estimation/copy";
import { estimationScore, integerPick } from "../estimation/score";
import type { GameLogic } from "../types";

export type Dot = { x: number; y: number; radius: number };

export const DOTS_ACCENT = "#BBF777";
export const MAX_DOT_GUESS = 100;
const RANGE = { easy: [8, 24], hard: [14, 42], brutal: [22, 64] } as const;
const SIDE = 10;

function describe(count: number): string {
  return `${count} ${count === 1 ? "dot" : "dots"}`;
}

export const dotsLogic: GameLogic<Dot[], number> = {
  id: "dots",
  name: "dots",
  tagline: "glimpse a field of dots. guess how many were there.",
  intro: [
    "a field of dots flashes up, then clears completely.",
    "estimate how many were on screen and type your answer.",
  ],
  accent: DOTS_ACCENT,
  modes: ["easy", "hard", "brutal"],
  modeHint: (mode) => ({
    easy: "8–24 dots for 1.8 seconds.",
    hard: "14–42 dots for 1.1 seconds.",
    brutal: "22–64 dots for 0.7 seconds. 8 seconds to answer.",
  })[mode],
  stimulusLabel: "seconds to count",
  stimulusMs: (_target, mode) => ({ easy: 1800, hard: 1100, brutal: 700 })[mode],
  inputTimerMs: (mode) => mode === "brutal" ? 8000 : null,
  targets(seed, mode, rounds) {
    const rng = rngFor(seed, "dots:targets");
    const [min, max] = RANGE[mode];
    return Array.from({ length: rounds }, () => {
      const count = rng.int(min, max);
      const cells = Array.from({ length: SIDE ** 2 }, (_, cell) => cell);
      const size = clamp(Math.sqrt(24 / count), 0.68, 1.23) * rng.range(0.9, 1.1);
      return Array.from({ length: count }, () => {
        const [cell] = cells.splice(rng.int(0, cells.length - 1), 1);
        return {
          x: 8 + (cell! % SIDE) * 9.3 + rng.range(-2, 2),
          y: 8 + Math.floor(cell! / SIDE) * 9.3 + rng.range(-2, 2),
          radius: size * rng.range(1.15, 1.65),
        };
      });
    });
  },
  initialPick: () => 0,
  parsePick: (raw) => integerPick(raw, MAX_DOT_GUESS),
  score: (target, pick) => estimationScore(pick - target.length, target.length * 0.35),
  describeTarget: (dots) => describe(dots.length),
  describePick: describe,
  noun: "dot counts",
  challengePrompt: "can you estimate the dot counts better than me?",
  roundLines: ESTIMATION_LINES,
};
