import { rngFor } from "@/lib/rng";
import { ESTIMATION_LINES } from "../estimation/copy";
import { estimationScore, integerPick, MAX_POSITION, positionPercent, startAwayFrom } from "../estimation/score";
import type { GameLogic } from "../types";

export type RodTarget = { position: number; width: number };
export const ROD_ACCENT = "#76F1EA";

export function describeRod(position: number): string {
  return `${positionPercent(position)}%`;
}

export const rodLogic: GameLogic<RodTarget, number> = {
  id: "rod",
  name: "rod",
  tagline: "given a percentage, cut an unmarked rod at that point.",
  intro: [
    "you get a percentage and a rod with no markings.",
    "drag the cut along the rod until the lit part, from the left end, is that share of the whole.",
  ],
  accent: ROD_ACCENT,
  modes: ["easy", "hard", "brutal"],
  modeHint: (mode) => ({
    easy: "a full-length rod and prompts in steps of 5%.",
    hard: "varying lengths and percentages to a tenth.",
    brutal: "shorter rods and a wider range. 6 seconds to answer.",
  })[mode],
  stimulusLabel: null,
  direct: true,
  stimulusMs: () => 650,
  inputTimerMs: (mode) => mode === "brutal" ? 6000 : null,
  targets(seed, mode, rounds) {
    const rng = rngFor(seed, "rod:targets");
    return Array.from({ length: rounds }, () => {
      if (mode === "easy") return { position: rng.int(2, 18) * 50, width: 100 };
      if (mode === "hard") return { position: rng.int(80, 920), width: rng.int(74, 100) };
      return { position: rng.int(40, 960), width: rng.int(64, 100) };
    });
  },
  // The mark starts at least 20 points from the answer (easy prompts include 50%).
  initialPick: (seed, round, target) =>
    startAwayFrom(rngFor(seed, `rod:start:${round}`), target.position, 0, MAX_POSITION, 200),
  parsePick: (raw) => integerPick(raw, MAX_POSITION),
  score: (target, pick) => estimationScore(positionPercent(pick - target.position), 9),
  describeTarget: (target) => describeRod(target.position),
  describePick: describeRod,
  noun: "proportions",
  challengePrompt: "can you place the marks on the rod better than me?",
  roundLines: ESTIMATION_LINES,
};
