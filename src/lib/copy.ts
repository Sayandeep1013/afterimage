import { hashString } from "./rng";
import type { RoundLines } from "@/games/types";

/** Pick a line deterministically, so the same result always gets the same words. */
export function pickVariant(variants: readonly string[], key: string): string {
  if (variants.length === 0) return "";
  return variants[hashString(key) % variants.length] ?? variants[0]!;
}

export function roundLine(lines: RoundLines, score: number, key: string): string {
  const band = Math.min(lines.length - 1, Math.max(0, Math.floor(score * 2)));
  return pickVariant(lines[band] ?? [], `${key}:${score.toFixed(2)}`);
}

/** Total-score lines, 10 bands of 5 points (band i = [5i, 5i+5)); 50 is its own line. */
const TOTAL_LINES: readonly (readonly string[])[] = [
  ["the memory left the building early.", "five rounds. zero survivors."],
  ["something stayed with you. not much.", "a faint trace. very faint."],
  ["you were in the room. mostly.", "your memory took the scenic route."],
  ["below average, with conviction.", "the gist arrived. the details did not."],
  ["a coin flip with good posture.", "half there. half somewhere else."],
  ["respectable. in a quiet way.", "middle of the pack, front of the queue."],
  ["solid. your brain kept the receipts.", "more right than wrong. noted."],
  ["sharp. not perfect, but sharp.", "your recall has good taste."],
  ["that is an unreasonably good memory.", "close enough to be suspicious."],
  ["near-photographic. we checked twice.", "you saw it once and kept it."],
];
const PERFECT = ["fifty. the afterimage never faded.", "perfect. please stop."];

export function totalLine(total: number, max: number, key: string): string {
  const pct = (total / max) * 50;
  if (pct >= 49.995) return pickVariant(PERFECT, key);
  const band = Math.min(TOTAL_LINES.length - 1, Math.max(0, Math.floor(pct / 5)));
  return pickVariant(TOTAL_LINES[band] ?? [], `${key}:${total.toFixed(2)}`);
}

/** Share emoji for one round. */
export function roundEmoji(score: number): string {
  if (score >= 9) return "🟢";
  if (score >= 7.5) return "🟡";
  if (score >= 5) return "🟠";
  return "🔴";
}
