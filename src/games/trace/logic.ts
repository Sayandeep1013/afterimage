import { rngFor, round2 } from "@/lib/rng";
import type { GameLogic } from "../types";
import { TRACE_LINES } from "./copy";

export type TracePath = number[];

export const TRACE_ACCENT = "#72C2FF";
export const TRACE_SIDE = 4;
export const TRACE_CELLS = TRACE_SIDE ** 2;

const LENGTH = { easy: 4, hard: 5, brutal: 7 };
const STEP_MS = { easy: 780, hard: 600, brutal: 440 };

export function correctSteps(target: TracePath, pick: TracePath): number {
  return target.reduce((correct, cell, i) => correct + Number(pick[i] === cell), 0);
}

function describe(path: TracePath): string {
  return path.map((cell) => cell + 1).join(" → ") || "no steps";
}

export const traceLogic: GameLogic<TracePath, TracePath> = {
  id: "trace",
  name: "trace",
  tagline: "follow a trail of lights. tap it back in order.",
  intro: [
    "lights blink across a grid, one cell at a time. each cell lights up once.",
    "tap the cells in the same order. you can undo a step before you lock it in.",
  ],
  accent: TRACE_ACCENT,
  modes: ["easy", "hard", "brutal"],
  modeHint: (mode) => ({
    easy: "4 lights at a steady pace.",
    hard: "5 lights at a quicker pace.",
    brutal: "7 quick lights. 9 seconds to answer.",
  })[mode],
  stimulusLabel: null,
  stimulusMs: (target, mode) => target.length * STEP_MS[mode],
  inputTimerMs: (mode) => mode === "brutal" ? 9000 : null,
  targets(seed, mode, rounds) {
    const rng = rngFor(seed, "trace:targets");
    return Array.from({ length: rounds }, () => {
      const cells = Array.from({ length: TRACE_CELLS }, (_, cell) => cell);
      return Array.from({ length: LENGTH[mode] }, () => cells.splice(rng.int(0, cells.length - 1), 1)[0]!);
    });
  },
  initialPick: () => [],
  parsePick(raw) {
    if (!Array.isArray(raw) || raw.length > LENGTH.brutal) return null;
    const cells: TracePath = [];
    for (const cell of raw) {
      if (!Number.isInteger(cell) || cell < 0 || cell >= TRACE_CELLS || cells.includes(cell)) return null;
      cells.push(cell);
    }
    return cells;
  },
  score(target, pick) {
    if (pick.length > target.length) return 0;
    return round2(10 * correctSteps(target, pick) / target.length);
  },
  describeTarget: describe,
  describePick: describe,
  noun: "light sequences",
  roundLines: TRACE_LINES,
};
