/**
 * Persistence contract used by the route handlers (server only).
 * Implementations: FileStore (dev, .data/store.json) and PgStore (prod, Postgres).
 */
import type { GameId, Mode, RunKind } from "@/games/types";
import type { LeaderboardEntry } from "@/lib/api-types";

/** A stored run. Mirrors the `runs` table. */
export type RunRecord = {
  id: string;
  game: GameId;
  mode: Mode;
  kind: RunKind;
  seed: string;
  token_hash: string;
  device_id: string;
  initials: string;
  /** parsed (validated) picks, one per round */
  picks: unknown[];
  round_scores: number[];
  total: number;
  /** YYYY-MM-DD, set only for kind === "daily" */
  daily_date: string | null;
  /** set only for kind === "challenge" */
  challenge_code: string | null;
  /** ISO timestamp */
  created_at: string;
};

export type NewRun = Omit<RunRecord, "id" | "created_at">;

/** One game's totals for a device, computed over every run it has stored. */
export type GameSummary = {
  game: GameId;
  runs: number;
  best: number;
  average: number;
  /** distinct YYYY-MM-DD dates of this game's daily runs, newest first */
  dailyDates: string[];
  /** totals of the latest runs, oldest first (for the sparkline) */
  recentTotals: number[];
};

/** One daily run of a device, as the daily hub needs it. */
export type DailyRunSummary = {
  game: GameId;
  /** YYYY-MM-DD */
  date: string;
  total: number;
  roundScores: number[];
};

/** A challenge. Mirrors the `challenges` table. */
export type ChallengeRecord = {
  code: string;
  game: GameId;
  mode: Mode;
  seed: string;
  /** the creator's solo run; it is listed on the challenge board */
  creator_run_id: string;
  creator_initials: string;
  created_at: string;
};

export type NewChallenge = Omit<ChallengeRecord, "created_at">;

/**
 * A leaderboard.
 * - solo: every non-daily run (kind solo or challenge) of this game + mode
 * - daily: kind daily runs of this game on this date
 * - challenge: runs with this challenge code, plus the creator's own solo run
 */
export type Board =
  | { kind: "solo"; game: GameId; mode: Mode }
  | { kind: "daily"; game: GameId; dailyDate: string }
  | { kind: "challenge"; game: GameId; challengeCode: string };

export type LeaderboardQuery = Board & {
  limit: number;
  /** marks entries from this device with isMe */
  deviceId?: string;
};

export type RankQuery = Board & { total: number };

export type DuplicateReason =
  /** token_hash already used */
  | "token"
  /** this device already has a daily run for this game + date */
  | "daily"
  /** challenge code collision */
  | "challenge_code"
  /** a challenge already exists for this creator run */
  | "challenge_run";

export class DuplicateError extends Error {
  readonly reason: DuplicateReason;
  constructor(reason: DuplicateReason, message?: string) {
    super(message ?? `duplicate: ${reason}`);
    this.name = "DuplicateError";
    this.reason = reason;
  }
}

export function isDuplicateError(e: unknown): e is DuplicateError {
  return e instanceof DuplicateError;
}

export interface Store {
  /** Throws DuplicateError("token" | "daily"). */
  insertRun(run: NewRun): Promise<RunRecord>;
  getRun(id: string): Promise<RunRecord | null>;
  hasDailyRun(game: GameId, date: string, deviceId: string): Promise<boolean>;
  /** Entries ordered by total desc, then oldest first. `count` is the board size. */
  leaderboard(q: LeaderboardQuery): Promise<{ entries: LeaderboardEntry[]; count: number }>;
  /** rank = 1 + number of entries on the board with a strictly greater total. */
  rank(q: RankQuery): Promise<{ rank: number; count: number }>;
  /** Throws DuplicateError("challenge_code" | "challenge_run"). */
  createChallenge(c: NewChallenge): Promise<ChallengeRecord>;
  getChallenge(code: string): Promise<ChallengeRecord | null>;
  getChallengeByRun(runId: string): Promise<ChallengeRecord | null>;
  /** Most recent first. */
  runsForDevice(deviceId: string, limit: number): Promise<RunRecord[]>;
  /** Per-game totals over all of the device's runs; `recentTotals` holds at most `recentPerGame`. */
  gameSummaries(deviceId: string, recentPerGame: number): Promise<GameSummary[]>;
  /** The device's daily runs, newest date first, at most `limit`. */
  dailyRuns(deviceId: string, limit: number): Promise<DailyRunSummary[]>;
}
