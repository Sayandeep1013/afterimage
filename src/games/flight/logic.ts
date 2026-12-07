import { rngFor } from "@/lib/rng";
import { ESTIMATION_LINES } from "../estimation/copy";
import { estimationScore, integerPick, MAX_POSITION, positionPercent, startAwayFrom } from "../estimation/score";
import type { GameLogic, Mode } from "../types";

export type FlightTarget = { start: number; landing: number; height: number };

export const FLIGHT_ACCENT = "#FFA263";
/** Share of the flight shown before the ball vanishes. The path so far stays on screen. */
export const FLIGHT_CUTOFF: Record<Mode, number> = { easy: 0.62, hard: 0.5, brutal: 0.4 };
/** Score tolerance in percentage points of runway: a miss this size scores 3.68. */
export const FLIGHT_TOLERANCE = 10;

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
    "a ball takes off from the left and flies right. part of the way through its flight, it vanishes.",
    "its path so far stays drawn. mark where it would touch down on the runway.",
  ],
  accent: FLIGHT_ACCENT,
  modes: ["easy", "hard", "brutal"],
  modeHint: (mode) => ({
    easy: "see the rise and the start of the fall.",
    hard: "the ball vanishes at its highest point.",
    brutal: "the ball vanishes on the way up. 6 seconds to answer.",
  })[mode],
  stimulusLabel: null,
  stimulusMs: (target, mode) => Math.round(2800 * Math.sqrt(target.height / 27) * FLIGHT_CUTOFF[mode]),
  inputTimerMs: (mode) => mode === "brutal" ? 6000 : null,
  targets(seed, _mode, rounds) {
    // always left to right: launches from the left part of the runway, lands on the right
    const rng = rngFor(seed, "flight:targets");
    return Array.from({ length: rounds }, () => ({
      start: rng.int(60, 250),
      landing: rng.int(570, 940),
      height: rng.int(19, 35),
    }));
  },
  // A fixed middle start sits 7–44 points from every landing and would earn free points.
  initialPick: (seed, round, target) =>
    startAwayFrom(rngFor(seed, `flight:start:${round}`), target.landing, 0, MAX_POSITION, 250),
  parsePick: (raw) => integerPick(raw, MAX_POSITION),
  score: (target, pick) => estimationScore(positionPercent(pick - target.landing), FLIGHT_TOLERANCE),
  describeTarget: (target) => describe(target.landing),
  describePick: describe,
  noun: "landings",
  challengePrompt: "can you predict where the ball lands better than me?",
  roundLines: ESTIMATION_LINES,
};
