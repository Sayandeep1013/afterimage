import { rngFor } from "@/lib/rng";
import { ESTIMATION_LINES } from "../estimation/copy";
import { estimationScore, integerPick, MAX_POSITION, positionPercent, startAwayFrom } from "../estimation/score";
import type { GameLogic, Mode } from "../types";

export type FlightTarget = { start: number; landing: number; height: number };

export const FLIGHT_ACCENT = "#FFA263";
export const FLIGHT_CUTOFF: Record<Mode, number> = { easy: 0.7, hard: 0.58, brutal: 0.48 };

export function runwayX(position: number): number {
  return 6 + 88 * position / MAX_POSITION;
}

export function flightPoint({ start, landing, height }: FlightTarget, progress: number): [number, number] {
  return [runwayX(start + (landing - start) * progress), 60 - 4 * height * progress * (1 - progress)];
}

function describe(position: number): string {
  return `${positionPercent(position).toFixed(1)}% across the runway`;
}

export const flightLogic: GameLogic<FlightTarget, number> = {
  id: "flight",
  name: "flight",
  tagline: "watch the ball disappear midair. mark where it would land.",
  intro: [
    "a ball takes off. part of the way through its flight, it vanishes.",
    "mark where you think it would touch down on the runway.",
  ],
  accent: FLIGHT_ACCENT,
  modes: ["easy", "hard", "brutal"],
  modeHint: (mode) => ({
    easy: "see the rise and some of the descent.",
    hard: "the ball disappears just after its highest point.",
    brutal: "the ball vanishes on the way up. 6 seconds to answer.",
  })[mode],
  stimulusLabel: null,
  stimulusMs: (target, mode) => Math.round(2800 * Math.sqrt(target.height / 27) * FLIGHT_CUTOFF[mode]),
  inputTimerMs: (mode) => mode === "brutal" ? 6000 : null,
  targets(seed, _mode, rounds) {
    const rng = rngFor(seed, "flight:targets");
    const initialDirection = rng.int(0, 1);
    return Array.from({ length: rounds }, (_, round) => {
      const start = rng.int(60, 250);
      const landing = rng.int(570, 940);
      const height = rng.int(19, 35);
      return (round + initialDirection) % 2 === 0
        ? { start, landing, height }
        : { start: MAX_POSITION - start, landing: MAX_POSITION - landing, height };
    });
  },
  // A fixed middle start sits 7–44 points from every landing and would earn free points.
  initialPick: (seed, round, target) =>
    startAwayFrom(rngFor(seed, `flight:start:${round}`), target.landing, 0, MAX_POSITION, 250),
  parsePick: (raw) => integerPick(raw, MAX_POSITION),
  score: (target, pick) => estimationScore(positionPercent(pick - target.landing), 13),
  describeTarget: (target) => describe(target.landing),
  describePick: describe,
  noun: "landings",
  challengePrompt: "can you predict where the ball lands better than me?",
  roundLines: ESTIMATION_LINES,
};
