import { round2, type Rng } from "@/lib/rng";

export function integerPick(value: unknown, max: number): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max ? value : null;
}

export function estimationScore(error: number, tolerance: number): number {
  if (error === 0) return 10;
  return Math.min(9.99, round2(10 * Math.exp(-((error / tolerance) ** 2))));
}

export const MAX_POSITION = 1000;

export function positionPercent(position: number): number {
  return position / 10;
}

/**
 * A seeded integer in [min, max] at least `gap` away from `answer`, for a round's
 * starting pick: submitting without moving must never land on (or near) the answer.
 */
export function startAwayFrom(rng: Rng, answer: number, min: number, max: number, gap: number): number {
  const below = Math.max(0, Math.min(max, answer - gap) - min + 1);
  const above = Math.max(0, max - Math.max(min, answer + gap) + 1);
  if (below + above === 0) return answer - min > max - answer ? min : max;
  const r = rng.int(0, below + above - 1);
  return r < below ? min + r : Math.max(min, answer + gap) + (r - below);
}
