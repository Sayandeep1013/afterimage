/**
 * One visual language for every reveal that puts the answer and your mark side by side
 * (rod, angle, flight, split, spot, size, tempo, dots, time, sound, shape).
 *
 * - The answer is green and drawn dashed (an outline of where it should have been).
 * - Your mark is drawn solid: green when you hit it, red when you missed.
 * - Both carry a written label ("answer", "you"), so nobody has to guess from line style alone.
 *
 * Players read a solid line as "the real one" and a dashed line as "the guess" only when
 * told; labels and a red/green verdict make it unambiguous.
 */

export const ANSWER_COLOR = "#7EE0A1";
export const MISS_COLOR = "#FF6B6B";
/** The colour of the stretch between the two marks. */
export const GAP_COLOR = "#FF6B6B";

/** A round at or above this score counts as "on the answer": your mark turns green. */
export const HIT_SCORE = 9.5;

export function isHit(score: number): boolean {
  return score >= HIT_SCORE;
}

/** Colour of your mark in a reveal. */
export function yoursColor(score: number): string {
  return isHit(score) ? ANSWER_COLOR : MISS_COLOR;
}

/** SVG dash pattern for the answer, scaled to a stroke width. */
export function answerDash(unit = 1): string {
  return `${3 * unit} ${2.4 * unit}`;
}
