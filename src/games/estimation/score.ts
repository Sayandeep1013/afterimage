import { round2 } from "@/lib/rng";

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
