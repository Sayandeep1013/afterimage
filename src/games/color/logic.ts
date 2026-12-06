import { ciede2000, hsbToLab, hueDistance, type HSB } from "@/lib/color-math";
import { clamp, rngFor, round2 } from "@/lib/rng";
import type { GameLogic, Mode } from "../types";
import { COLOR_LINES } from "./copy";

/**
 * color: see a colour, lose it, rebuild it on Hue / Saturation / Brightness strips.
 *
 * Scoring: perceptual distance (CIEDE2000) through an S-curve, then a small
 * hue-family adjustment: getting the hue family right recovers a little,
 * landing in the wrong family costs a little. Saturation-weighted, because hue
 * barely matters for greys.
 */

const MEMORIZE_MS: Record<Mode, number> = { easy: 5000, hard: 2500, brutal: 1500 };
const INPUT_MS: Record<Mode, number | null> = { easy: null, hard: null, brutal: 4000 };

/** dE at which the curve gives 5/10, and how steep it is. */
const MIDPOINT = 25.25;
const STEEPNESS = 1.55;

export function scoreColor(target: HSB, pick: HSB): number {
  const dE = ciede2000(hsbToLab(target), hsbToLab(pick));
  const base = 10 / (1 + Math.pow(dE / MIDPOINT, STEEPNESS));
  const dh = hueDistance(target.h, pick.h);
  const avgSat = (target.s + pick.s) / 2;
  const recovery = (10 - base) * Math.max(0, 1 - Math.pow(dh / 25, 1.5)) * Math.min(1, avgSat / 30) * 0.25;
  const penalty = base * Math.max(0, (dh - 30) / 150) * Math.min(1, avgSat / 40) * 0.15;
  return round2(clamp(base + recovery - penalty, 0, 10));
}

function isNum(x: unknown, lo: number, hi: number): x is number {
  return typeof x === "number" && Number.isFinite(x) && x >= lo && x <= hi;
}

export const colorLogic: GameLogic<HSB, HSB> = {
  id: "color",
  name: "color",
  tagline: "see a colour for a moment. rebuild it from memory.",
  intro: [
    "colour memory is famously unreliable. you are about to find out how unreliable.",
    "five colours. each one fills the screen, then vanishes. rebuild it on three strips.",
  ],
  accent: "#FF5A4E",
  modes: ["easy", "hard", "brutal"],
  modeHint: (mode) =>
    ({
      easy: "5 seconds to look. no clock on the strips.",
      hard: "2.5 seconds to look.",
      brutal: "1.5 seconds to look. 4 seconds to answer.",
    })[mode],
  stimulusLabel: "seconds to remember",
  stimulusMs: (_t, mode) => MEMORIZE_MS[mode],
  inputTimerMs: (mode) => INPUT_MS[mode],
  targets(seed, _mode, rounds) {
    const rng = rngFor(seed, "color:targets");
    const out: HSB[] = [];
    for (let i = 0; i < rounds; i++) {
      out.push({ h: rng.int(0, 359), s: rng.int(15, 100), b: rng.int(18, 100) });
    }
    return out;
  },
  initialPick(seed, round, target) {
    // Start somewhere clearly different: hue at least 70° away, mid sat/brightness.
    const rng = rngFor(seed, `color:start:${round}`);
    const offset = rng.int(70, 290);
    return { h: (target.h + offset) % 360, s: rng.int(30, 85), b: rng.int(40, 88) };
  },
  parsePick(raw) {
    if (!raw || typeof raw !== "object") return null;
    const { h, s, b } = raw as Record<string, unknown>;
    if (!isNum(h, 0, 360) || !isNum(s, 0, 100) || !isNum(b, 0, 100)) return null;
    return { h: h % 360, s, b };
  },
  score: (target, pick) => scoreColor(target, pick),
  describeTarget: (c) => `H${Math.round(c.h)} S${Math.round(c.s)} B${Math.round(c.b)}`,
  describePick: (c) => `H${Math.round(c.h)} S${Math.round(c.s)} B${Math.round(c.b)}`,
  noun: "colour",
  roundLines: COLOR_LINES,
};
