/**
 * The contract between the engine and each game.
 *
 * GameLogic is pure (no React, no DOM): the server imports it to regenerate
 * targets from a seed and re-score submitted picks.
 * GameUI is client-only and renders the phases of a round.
 * The engine never branches on game id.
 */
import type { ComponentType, ReactNode } from "react";

export const GAME_IDS = [
  "color", "sound", "time", "shape", "split", "trace", "flight", "dots", "rod", "angle", "spot", "size", "tempo",
] as const;
export type GameId = (typeof GAME_IDS)[number];

export const MODES = ["easy", "hard", "brutal"] as const;
export type Mode = (typeof MODES)[number];

export const RUN_KINDS = ["solo", "daily", "challenge"] as const;
export type RunKind = (typeof RUN_KINDS)[number];

export const ROUNDS = 5;
export const MAX_ROUND_SCORE = 10;

/** Copy for round results: 20 bands of 0.5 points (band i = [i/2, i/2 + 0.5)), 2+ variants each. */
export type RoundLines = readonly (readonly string[])[];

export interface GameLogic<T, P> {
  id: GameId;
  /** lowercase display name, e.g. "color" */
  name: string;
  /** one line for the home grid */
  tagline: string;
  /** 1–2 short intro paragraphs */
  intro: readonly string[];
  /** hex accent for icon/identity */
  accent: string;
  /** modes this game supports, in display order */
  modes: readonly Mode[];
  /** short explanation of a mode, shown under the mode switch */
  modeHint(mode: Mode): string;
  /** the label above the countdown during the stimulus, e.g. "seconds to remember" (null hides the timer) */
  stimulusLabel: string | null;
  /** how long the stimulus is shown/played */
  stimulusMs(target: T, mode: Mode): number;
  /** time limit for input, or null for no limit */
  inputTimerMs(mode: Mode): number | null;
  /** deterministic targets for a run */
  targets(seed: string, mode: Mode, rounds: number): T[];
  /** deterministic starting pick for a round */
  initialPick(seed: string, round: number, target: T, mode: Mode): P;
  /** validate untrusted input (from the network); null if invalid */
  parsePick(raw: unknown): P | null;
  /** 0–10, rounded to 2 decimals */
  score(target: T, pick: P, mode: Mode): number;
  describeTarget(target: T): string;
  describePick(pick: P): string;
  /** emoji-free word for the share text, e.g. "colour" in "can you remember colour…" */
  noun: string;
  /**
   * The round is a prompt shown with the controls (angle, rod): no countdown, stimulus
   * or afterimage. Each round opens straight into input, which shows the prompt.
   */
  direct?: boolean;
  /** Optional challenge wording for games about prediction or construction. */
  challengePrompt?: string;
  roundLines: RoundLines;
}

export type StimulusProps<T> = {
  target: T;
  mode: Mode;
  round: number;
  /** total stimulus duration in ms */
  durationMs: number;
};

export type GhostProps<T> = { target: T; durationMs: number; mode: Mode };

export type InputProps<T, P> = {
  /** Round context, such as the shape kind or a stated prompt. Keep the correct placement hidden. */
  target: T;
  pick: P;
  setPick: (next: P) => void;
  /** submit the current pick (used by games with ownsSubmit, e.g. release-to-submit) */
  submit: (finalPick?: P) => void;
  mode: Mode;
  round: number;
  disabled: boolean;
};

export type RevealProps<T, P> = {
  target: T;
  pick: P;
  score: number;
  mode: Mode;
  /**
   * The engine's score block (round label, big count-up score, line).
   * The reveal decides where it goes and sets `color` so it reads on the background.
   */
  scoreSlot: ReactNode;
};

export type TileProps<T, P> = { target: T; pick: P; score: number; size: number };

export interface GameUI<T, P> {
  Stimulus: ComponentType<StimulusProps<T>>;
  /** the complementary "afterimage" shown for ~700ms after the stimulus disappears */
  Ghost: ComponentType<GhostProps<T>>;
  Input: ComponentType<InputProps<T, P>>;
  Reveal: ComponentType<RevealProps<T, P>>;
  /** small summary tile for the results screen and share card */
  Tile: ComponentType<TileProps<T, P>>;
  /** square glyph for the game icon (drawn in black on the accent squircle) */
  Glyph: ComponentType<{ size?: number }>;
  /** true when Input submits by itself (e.g. hold-and-release); the engine then hides its submit button */
  ownsSubmit?: boolean;
  /**
   * Ink for the engine's overlays (round counter, timers, buttons) when the game paints
   * a bright full-screen background. Defaults to "light" (white ink on dark).
   */
  inkFor?: (target: T, pick: P | null, phase: "stimulus" | "input" | "reveal") => "light" | "dark";
}

// Erased helpers for registries that hold heterogeneous games.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGameLogic = GameLogic<any, any>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGameUI = GameUI<any, any>;

export function isGameId(x: unknown): x is GameId {
  return typeof x === "string" && (GAME_IDS as readonly string[]).includes(x);
}
export function isMode(x: unknown): x is Mode {
  return typeof x === "string" && (MODES as readonly string[]).includes(x);
}
export function isRunKind(x: unknown): x is RunKind {
  return typeof x === "string" && (RUN_KINDS as readonly string[]).includes(x);
}
