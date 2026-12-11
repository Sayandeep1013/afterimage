import { clamp, rngFor, round2, type Rng } from "@/lib/rng";
import { ESTIMATION_LINES } from "../estimation/copy";
import { integerPick } from "../estimation/score";
import type { GameLogic, Mode } from "../types";

/**
 * size: a shape flashes up. Rebuild it at the same size, somewhere else.
 *
 * Sizes are diameters (or sides) in thousandths of the play area's side. The shape comes
 * back centred elsewhere, so holding a finger on its edge gives nothing away.
 *
 * Scoring uses the log of the ratio between your size and the original, like time:
 * 10% too big costs about the same as 10% too small.
 */

export type SizeShape = "circle" | "square";
export type Centre = { x: number; y: number };
export type SizeTarget = { size: number; shape: SizeShape; shown: Centre; answer: Centre };
export type SizePick = { size: number };

export const SIZE_ACCENT = "#F59BFF";
/** Gaussian sharpness on the log-ratio error: 10% off ≈ 8.7, 20% ≈ 5.9, 35% ≈ 2.4. */
export const SIZE_K = 16;
export const MIN_SIZE = 20;
export const MAX_SIZE = 1000;
/** Shown and answer centres are at least this far apart (thousandths of the side). */
export const MIN_SHIFT = 260;

/** Capped at 580 so there is always room to bring the shape back well away from where it was. */
const RANGE: Record<Mode, readonly [number, number]> = { easy: [200, 560], hard: [140, 580], brutal: [100, 580] };

function centre(rng: Rng, size: number): Centre {
  const half = size / 2 + 20;
  return { x: rng.int(Math.ceil(half), Math.floor(1000 - half)), y: rng.int(Math.ceil(half), Math.floor(1000 - half)) };
}

/** A second centre for the same size, well away from the first. Falls back to the far corner. */
function awayFrom(rng: Rng, size: number, from: Centre): Centre {
  for (let i = 0; i < 12; i++) {
    const c = centre(rng, size);
    if (Math.hypot(c.x - from.x, c.y - from.y) >= MIN_SHIFT) return c;
  }
  const half = Math.ceil(size / 2 + 20);
  return { x: from.x < 500 ? 1000 - half : half, y: from.y < 500 ? 1000 - half : half };
}

export function scoreSize(target: SizeTarget, pick: SizePick): number {
  if (!(pick.size > 0)) return 0;
  const err = Math.log(pick.size / target.size);
  return round2(clamp(10 * Math.exp(-SIZE_K * err * err), 0, 10));
}

const describe = (shape: SizeShape) => (size: number) =>
  `${(size / 10).toFixed(1)}% of the area's width${shape === "square" ? " (side)" : " (across)"}`;

export const sizeLogic: GameLogic<SizeTarget, SizePick> = {
  id: "size",
  name: "size",
  tagline: "a shape flashes up. rebuild it at exactly the same size.",
  intro: [
    "a circle or a square appears for a moment, then it's gone.",
    "it comes back somewhere else. drag out from its centre until it's the size you saw.",
  ],
  accent: SIZE_ACCENT,
  modes: ["easy", "hard", "brutal"],
  modeHint: (mode) => ({
    easy: "circles only, 1.5 seconds to look.",
    hard: "circles or squares, 1 second to look.",
    brutal: "tiny to huge, 0.6 seconds to look. 6 seconds to answer.",
  })[mode],
  stimulusLabel: "seconds to remember",
  stimulusMs: (_target, mode) => ({ easy: 1500, hard: 1000, brutal: 600 })[mode],
  inputTimerMs: (mode) => mode === "brutal" ? 6000 : null,
  targets(seed, mode, rounds) {
    const rng = rngFor(seed, "size:targets");
    const [lo, hi] = RANGE[mode];
    return Array.from({ length: rounds }, () => {
      const size = rng.int(lo, hi);
      const shape: SizeShape = mode === "easy" ? "circle" : rng.next() < 0.5 ? "circle" : "square";
      const shown = centre(rng, size);
      return { size, shape, shown, answer: awayFrom(rng, size, shown) };
    });
  },
  // well too big or well too small, whichever fits
  initialPick(seed, round, target) {
    const rng = rngFor(seed, `size:start:${round}`);
    const big = Math.round(target.size * rng.range(1.75, 2.1));
    const small = Math.round(target.size * rng.range(0.4, 0.5));
    const size = big <= MAX_SIZE && (rng.next() < 0.5 || small < MIN_SIZE) ? big : Math.max(MIN_SIZE, small);
    return { size };
  },
  parsePick(raw) {
    if (!raw || typeof raw !== "object") return null;
    const size = integerPick((raw as Record<string, unknown>).size, MAX_SIZE);
    return size === null || size < MIN_SIZE ? null : { size };
  },
  score: (target, pick) => scoreSize(target, pick),
  describeTarget: (t) => describe(t.shape)(t.size),
  describePick: (p) => `${(p.size / 10).toFixed(1)}% of the area's width`,
  noun: "sizes",
  challengePrompt: "can you remember sizes better than me?",
  roundLines: ESTIMATION_LINES,
};
