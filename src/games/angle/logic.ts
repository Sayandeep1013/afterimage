import { rngFor } from "@/lib/rng";
import { ESTIMATION_LINES } from "../estimation/copy";
import { estimationScore, integerPick, startAwayFrom } from "../estimation/score";
import type { GameLogic } from "../types";

export type AngleTarget = { degrees: number; base: number };
export const ANGLE_ACCENT = "#B7A0FF";
export const FULL_SWEEP = 360;
/** The ray starts at least this many degrees from the answer. */
const START_GAP = 60;

export function sweepAt(x: number, y: number, base: number): number {
  const heading = Math.atan2(y, x) * 180 / Math.PI;
  return Math.round((heading - base + FULL_SWEEP * 2) % FULL_SWEEP);
}

const describe = (degrees: number) => `${degrees}°`;

export const angleLogic: GameLogic<AngleTarget, number> = {
  id: "angle",
  name: "angle",
  tagline: "given a number of degrees, draw the clockwise angle.",
  intro: [
    "two rays share a joint. one stays still and the other turns.",
    "draw the requested clockwise sweep, including angles bigger than 180°.",
  ],
  accent: ANGLE_ACCENT,
  modes: ["easy", "hard", "brutal"],
  modeHint: (mode) => ({
    easy: "the base ray points right. prompts come in steps of 15°.",
    hard: "the base ray turns and the prompt can be any whole degree in range.",
    brutal: "a wider range of angles. 7 seconds to answer.",
  })[mode],
  stimulusLabel: null,
  stimulusMs: () => 650,
  inputTimerMs: (mode) => mode === "brutal" ? 7000 : null,
  targets(seed, mode, rounds) {
    const rng = rngFor(seed, "angle:targets");
    return Array.from({ length: rounds }, () => {
      if (mode === "easy") return { degrees: rng.int(2, 22) * 15, base: 0 };
      return { degrees: mode === "hard" ? rng.int(20, 340) : rng.int(10, 350), base: rng.int(0, 359) };
    });
  },
  initialPick: (seed, round, target) =>
    startAwayFrom(rngFor(seed, `angle:start:${round}`), target.degrees, 0, FULL_SWEEP, START_GAP),
  parsePick: (raw) => integerPick(raw, FULL_SWEEP),
  score: (target, pick) => estimationScore(pick - target.degrees, 25),
  describeTarget: (target) => describe(target.degrees),
  describePick: describe,
  noun: "angles",
  challengePrompt: "can you draw these angles better than me?",
  roundLines: ESTIMATION_LINES,
};
