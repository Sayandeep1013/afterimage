/**
 * Shapes exchanged between the client and the route handlers.
 * Server is authoritative for scores; the client sends raw picks.
 */
import type { GameId, Mode, RunKind } from "@/games/types";
import type { DailySummary } from "./daily-stats";

export type SessionRequest = {
  game: GameId;
  mode: Mode;
  kind: RunKind;
  /** challenge code, required when kind === "challenge" */
  code?: string;
  deviceId: string;
};

export type SessionResponse = {
  seed: string;
  token: string;
  issuedAt: number;
  /** the server may override the requested mode (daily is always "hard"; challenges use the creator's mode) */
  mode: Mode;
  /** YYYY-MM-DD when kind === "daily" */
  dailyDate?: string;
};

export type SessionError = {
  error: "already_played_daily" | "challenge_not_found" | "bad_request";
  message: string;
};

export type SubmitRequest = {
  game: GameId;
  mode: Mode;
  kind: RunKind;
  code?: string;
  seed: string;
  token: string;
  issuedAt: number;
  deviceId: string;
  /** 1–3 characters A–Z, uppercase */
  initials: string;
  picks: unknown[];
};

export type SubmitResponse = {
  runId: string;
  roundScores: number[];
  total: number;
  /** 1-based rank on the relevant board (mode board, daily board or challenge board) */
  rank: number;
  /** number of entries on that board */
  count: number;
};

export type LeaderboardEntry = {
  runId: string;
  initials: string;
  total: number;
  roundScores: number[];
  createdAt: string;
  /** true when the entry belongs to the requesting device */
  isMe: boolean;
};

export type LeaderboardResponse = { entries: LeaderboardEntry[]; count: number };

export type ChallengeCreateRequest = { runId: string; deviceId: string };
export type ChallengeCreateResponse = { code: string };

export type ChallengeResponse = {
  code: string;
  game: GameId;
  mode: Mode;
  creatorInitials: string;
  creatorTotal: number;
  createdAt: string;
  entries: LeaderboardEntry[];
};

export type StatsRun = {
  runId: string;
  game: GameId;
  mode: Mode;
  kind: RunKind;
  total: number;
  roundScores: number[];
  dailyDate: string | null;
  challengeCode: string | null;
  createdAt: string;
};

/** One game's numbers over every run this device has stored. */
export type StatsGame = {
  game: GameId;
  runs: number;
  best: number;
  average: number;
  /** distinct daily dates (YYYY-MM-DD), newest first */
  dailyDates: string[];
  /** latest totals, oldest first */
  recentTotals: number[];
};

export type StatsResponse = {
  /** games this device has played; absent games have no runs */
  games: StatsGame[];
  /** the device's most recent runs across all games, newest first */
  recent: StatsRun[];
};

/** GET /api/daily: today's dailies, streak and daily totals for a device. */
export type DailyResponse = DailySummary;
