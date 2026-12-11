import { rngFor, round2, type Rng } from "@/lib/rng";
import { ESTIMATION_LINES } from "../estimation/copy";
import { estimationScore, integerPick, MAX_POSITION } from "../estimation/score";
import type { GameLogic, Mode } from "../types";

/**
 * spot: a dot flashes inside a frame. Put it back where it was, in a new frame.
 *
 * The answer frame is a different size and sits somewhere else (on hard and brutal it
 * is also a different shape), so holding a finger over the dot does not help: only
 * the dot's place within its frame counts.
 */

/** Where a frame is drawn. Display only. */
export type SpotFrame = {
  /** width : height */
  aspect: number;
  /** share of the available space the frame fills, 55–100 */
  size: number;
  /** -1 … 1, where the frame sits in the space left over, across and down */
  shiftX: number;
  shiftY: number;
};

/** x and y are 0–1000 across and down the frame. */
export type SpotPoint = { x: number; y: number };
export type SpotTarget = SpotPoint & { shown: SpotFrame; answer: SpotFrame };

export const SPOT_ACCENT = "#5B8CFF";
/** Score tolerance in percentage points of the frame: a miss this far scores 3.68. */
export const SPOT_TOLERANCE = 11;

const ASPECTS = [0.62, 0.8, 1, 1.25, 1.6] as const;

function frame(rng: Rng, aspect: number): SpotFrame {
  return { aspect, size: rng.int(55, 100), shiftX: round2(rng.range(-1, 1)), shiftY: round2(rng.range(-1, 1)) };
}

export function spotLayout(rng: Rng, mode: Mode): { shown: SpotFrame; answer: SpotFrame } {
  const shownAspect = rng.pick(ASPECTS);
  const shown = frame(rng, shownAspect);
  const others = ASPECTS.filter((a) => a !== shownAspect);
  const answer = frame(rng, mode === "easy" ? shownAspect : rng.pick(others));
  // at least 20 points apart in size, and on the other side of the stage
  if (Math.abs(answer.size - shown.size) < 20) answer.size = shown.size >= 78 ? shown.size - 22 : shown.size + 22;
  answer.size = Math.max(55, Math.min(100, answer.size));
  answer.shiftX = round2(-(shown.shiftX < 0 ? -1 : 1) * Math.max(0.4, Math.abs(answer.shiftX)));
  return { shown, answer };
}

/** The distance between two points, in percentage points of the frame. */
export function spotGap(a: SpotPoint, b: SpotPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y) / 10;
}

function describe({ x, y }: SpotPoint): string {
  return `${Math.round(x / 10)}% across, ${Math.round(y / 10)}% down`;
}

export const spotLogic: GameLogic<SpotTarget, SpotPoint> = {
  id: "spot",
  name: "spot",
  tagline: "a dot flashes in a frame. put it back in the same place.",
  intro: [
    "a dot appears somewhere in a frame, then disappears.",
    "tap where it was. the frame comes back a different size, in a different place, so remember where the dot sat inside it.",
  ],
  accent: SPOT_ACCENT,
  modes: ["easy", "hard", "brutal"],
  modeHint: (mode) => ({
    easy: "1.4 seconds to look. the frame keeps its shape.",
    hard: "0.9 seconds to look. the frame changes shape too.",
    brutal: "0.5 seconds to look, a changed frame, and 5 seconds to answer.",
  })[mode],
  stimulusLabel: "seconds to remember",
  stimulusMs: (_target, mode) => ({ easy: 1400, hard: 900, brutal: 500 })[mode],
  inputTimerMs: (mode) => mode === "brutal" ? 5000 : null,
  targets(seed, mode, rounds) {
    const rng = rngFor(seed, "spot:targets");
    const layout = rngFor(seed, `spot:layout:${mode}`);
    return Array.from({ length: rounds }, () => ({
      x: rng.int(80, 920),
      y: rng.int(80, 920),
      ...spotLayout(layout, mode),
    }));
  },
  // the dot starts in the far corner from the answer, where it scores nothing
  initialPick(seed, round, target) {
    const rng = rngFor(seed, `spot:start:${round}`);
    return {
      x: target.x < 500 ? rng.int(860, 980) : rng.int(20, 140),
      y: target.y < 500 ? rng.int(860, 980) : rng.int(20, 140),
    };
  },
  parsePick(raw) {
    if (!raw || typeof raw !== "object") return null;
    const { x, y } = raw as Record<string, unknown>;
    const px = integerPick(x, MAX_POSITION);
    const py = integerPick(y, MAX_POSITION);
    return px === null || py === null ? null : { x: px, y: py };
  },
  score: (target, pick) => estimationScore(spotGap(target, pick), SPOT_TOLERANCE),
  describeTarget: describe,
  describePick: describe,
  noun: "places",
  challengePrompt: "can you remember where the dots were better than me?",
  roundLines: ESTIMATION_LINES,
};
