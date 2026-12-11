/**
 * Production store: plain Postgres over a connection string (server only).
 *
 * In production this is Supabase Postgres, reached through Supabase's transaction pooler
 * as the least-privilege role `afterimage_app` (supabase/migrations/0002_app_role.sql):
 * select + insert on runs and challenges, nothing else. device_id never leaves this
 * module except as the isMe flag.
 *
 * Constraint names used for duplicate detection come from 0001_init.sql.
 */
import postgres from "postgres";
import type { GameId, Mode, RunKind } from "@/games/types";
import type { LeaderboardEntry } from "@/lib/api-types";
import {
  DuplicateError,
  type Board,
  type ChallengeRecord,
  type DailyRunSummary,
  type GameSummary,
  type LeaderboardQuery,
  type NewChallenge,
  type NewRun,
  type RankQuery,
  type RunRecord,
  type Store,
} from "./types";

type Sql = postgres.Sql;
type Row = Record<string, unknown>;

function str(x: unknown): string {
  return typeof x === "string" ? x : String(x ?? "");
}

function num(x: unknown): number {
  const n = typeof x === "number" ? x : Number(x);
  return Number.isFinite(n) ? n : 0;
}

function numArray(x: unknown): number[] {
  return Array.isArray(x) ? x.map(num) : [];
}

function iso(x: unknown): string {
  return x instanceof Date ? x.toISOString() : str(x);
}

function nullableStr(x: unknown): string | null {
  return x === null || x === undefined ? null : str(x);
}

function toRun(row: Row): RunRecord {
  return {
    id: str(row.id),
    game: str(row.game) as GameId,
    mode: str(row.mode) as Mode,
    kind: str(row.kind) as RunKind,
    seed: str(row.seed),
    token_hash: str(row.token_hash),
    device_id: str(row.device_id),
    initials: str(row.initials),
    picks: Array.isArray(row.picks) ? (row.picks as unknown[]) : [],
    round_scores: numArray(row.round_scores),
    total: num(row.total),
    daily_date: nullableStr(row.daily_date),
    challenge_code: nullableStr(row.challenge_code),
    created_at: iso(row.created_at),
  };
}

function toChallenge(row: Row): ChallengeRecord {
  return {
    code: str(row.code),
    game: str(row.game) as GameId,
    mode: str(row.mode) as Mode,
    seed: str(row.seed),
    creator_run_id: str(row.creator_run_id),
    creator_initials: str(row.creator_initials),
    created_at: iso(row.created_at),
  };
}

/**
 * A numeric[] literal such as {9.12,8.5}. Built by hand because with prepare: false the driver
 * cannot infer an array parameter's type. Values are server-computed scores, so this is safe.
 */
function pgNumericArray(xs: number[]): string {
  return `{${xs.map((x) => (Number.isFinite(x) ? String(x) : "0")).join(",")}}`;
}

/** The constraint a unique violation (23505) tripped, or null for any other error. */
function uniqueViolation(e: unknown): string | null {
  if (e instanceof postgres.PostgresError && e.code === "23505") return e.constraint_name ?? "";
  return null;
}

export class PgStore implements Store {
  private readonly sql: Sql;

  constructor(url: string) {
    this.sql = postgres(url, {
      // Supabase's transaction pooler does not support prepared statements
      prepare: false,
      ssl: url.includes("localhost") || url.includes("127.0.0.1") ? false : "require",
      max: 3,
      idle_timeout: 20,
      connect_timeout: 10,
    });
  }

  // daily_date is selected as text so it stays "YYYY-MM-DD" instead of becoming a Date
  private runColumns() {
    return this.sql`id, game, mode, kind, seed, token_hash, device_id, initials, picks, round_scores,
      total, daily_date::text as daily_date, challenge_code, created_at`;
  }

  /**
   * The WHERE clause for a board, or null when a challenge board's code does not exist.
   * Wrapped in an object: a fragment is a thenable, so returning it bare from an async
   * function would run it as a query of its own.
   */
  private async boardWhere(board: Board): Promise<{ where: postgres.PendingQuery<Row[]> } | null> {
    const sql = this.sql;
    switch (board.kind) {
      case "solo":
        return { where: sql`game = ${board.game} and mode = ${board.mode} and kind in ('solo', 'challenge')` };
      case "daily":
        return { where: sql`game = ${board.game} and kind = 'daily' and daily_date = ${board.dailyDate}::date` };
      case "challenge": {
        const ch = await this.getChallenge(board.challengeCode);
        if (!ch) return null;
        return {
          where: sql`game = ${board.game} and (challenge_code = ${ch.code} or id = ${ch.creator_run_id}::uuid)`,
        };
      }
    }
  }

  async insertRun(run: NewRun): Promise<RunRecord> {
    const sql = this.sql;
    try {
      const [row] = await sql<Row[]>`
        insert into public.runs (game, mode, kind, seed, token_hash, device_id, initials, picks,
          round_scores, total, daily_date, challenge_code)
        values (${run.game}, ${run.mode}, ${run.kind}, ${run.seed}, ${run.token_hash}, ${run.device_id},
          ${run.initials}, ${sql.json(run.picks as postgres.JSONValue)}, ${pgNumericArray(run.round_scores)}::numeric[],
          ${run.total}::numeric, ${run.daily_date}::date, ${run.challenge_code})
        returning ${this.runColumns()}`;
      return toRun(row!);
    } catch (e) {
      const constraint = uniqueViolation(e);
      if (constraint === "runs_daily_device_key") {
        throw new DuplicateError("daily", "this device already played this daily");
      }
      if (constraint !== null) throw new DuplicateError("token", "this session token was already used");
      throw e;
    }
  }

  async getRun(id: string): Promise<RunRecord | null> {
    const [row] = await this.sql<Row[]>`select ${this.runColumns()} from public.runs where id = ${id}::uuid`;
    return row ? toRun(row) : null;
  }

  async hasDailyRun(game: GameId, date: string, deviceId: string): Promise<boolean> {
    const rows = await this.sql`
      select 1 from public.runs
      where kind = 'daily' and game = ${game} and daily_date = ${date}::date and device_id = ${deviceId}
      limit 1`;
    return rows.length > 0;
  }

  async leaderboard(q: LeaderboardQuery): Promise<{ entries: LeaderboardEntry[]; count: number }> {
    const board = await this.boardWhere(q);
    if (!board) return { entries: [], count: 0 };
    const { where } = board;
    const limit = Math.max(0, Math.floor(q.limit));
    if (limit === 0) {
      const [row] = await this.sql<Row[]>`select count(*)::int as n from public.runs where ${where}`;
      return { entries: [], count: num(row?.n) };
    }
    // count(*) over () is computed before the limit, so it is the full board size
    const rows = await this.sql<Row[]>`
      select id, initials, total, round_scores, created_at, device_id, count(*) over ()::int as n
      from public.runs where ${where}
      order by total desc, created_at asc
      limit ${limit}`;
    const entries: LeaderboardEntry[] = rows.map((row) => ({
      runId: str(row.id),
      initials: str(row.initials),
      total: num(row.total),
      roundScores: numArray(row.round_scores),
      createdAt: iso(row.created_at),
      isMe: q.deviceId !== undefined && str(row.device_id) === q.deviceId,
    }));
    return { entries, count: num(rows[0]?.n) };
  }

  async rank(q: RankQuery): Promise<{ rank: number; count: number }> {
    const board = await this.boardWhere(q);
    if (!board) return { rank: 1, count: 0 };
    const { where } = board;
    const [row] = await this.sql<Row[]>`
      select count(*) filter (where total > ${q.total}::numeric)::int as better, count(*)::int as n
      from public.runs where ${where}`;
    return { rank: num(row?.better) + 1, count: num(row?.n) };
  }

  async createChallenge(c: NewChallenge): Promise<ChallengeRecord> {
    try {
      const [row] = await this.sql<Row[]>`
        insert into public.challenges (code, game, mode, seed, creator_run_id, creator_initials)
        values (${c.code}, ${c.game}, ${c.mode}, ${c.seed}, ${c.creator_run_id}::uuid, ${c.creator_initials})
        returning code, game, mode, seed, creator_run_id, creator_initials, created_at`;
      return toChallenge(row!);
    } catch (e) {
      const constraint = uniqueViolation(e);
      if (constraint === "challenges_creator_run_id_key") throw new DuplicateError("challenge_run");
      if (constraint !== null) throw new DuplicateError("challenge_code");
      throw e;
    }
  }

  async getChallenge(code: string): Promise<ChallengeRecord | null> {
    const [row] = await this.sql<Row[]>`
      select code, game, mode, seed, creator_run_id, creator_initials, created_at
      from public.challenges where code = ${code}`;
    return row ? toChallenge(row) : null;
  }

  async getChallengeByRun(runId: string): Promise<ChallengeRecord | null> {
    const [row] = await this.sql<Row[]>`
      select code, game, mode, seed, creator_run_id, creator_initials, created_at
      from public.challenges where creator_run_id = ${runId}::uuid`;
    return row ? toChallenge(row) : null;
  }

  async runsForDevice(deviceId: string, limit: number): Promise<RunRecord[]> {
    const rows = await this.sql<Row[]>`
      select ${this.runColumns()} from public.runs
      where device_id = ${deviceId}
      order by created_at desc
      limit ${Math.max(0, Math.floor(limit))}`;
    return rows.map(toRun);
  }

  async dailyRuns(deviceId: string, limit: number): Promise<DailyRunSummary[]> {
    // served by runs_device_daily_idx (0004)
    const rows = await this.sql<Row[]>`
      select game, daily_date::text as daily_date, total, round_scores
      from public.runs
      where device_id = ${deviceId} and kind = 'daily'
      order by daily_date desc, created_at desc
      limit ${Math.max(0, Math.floor(limit))}`;
    return rows.map((row) => ({
      game: str(row.game) as GameId,
      date: str(row.daily_date),
      total: num(row.total),
      roundScores: numArray(row.round_scores),
    }));
  }

  async gameSummaries(deviceId: string, recentPerGame: number): Promise<GameSummary[]> {
    const keep = Math.max(0, Math.floor(recentPerGame));
    // Aggregates cover every run of the device; only the sparkline is capped, per game.
    const rows = await this.sql<Row[]>`
      with mine as (
        select game, kind, total, daily_date, created_at,
          row_number() over (partition by game order by created_at desc) as recency
        from public.runs where device_id = ${deviceId}
      )
      select game,
        count(*)::int as runs,
        max(total) as best,
        avg(total)::float8 as average,
        coalesce(array_agg(distinct daily_date::text) filter (where kind = 'daily' and daily_date is not null),
          '{}') as daily_dates,
        coalesce(array_agg(total order by created_at) filter (where recency <= ${keep}), '{}') as recent_totals
      from mine
      group by game`;
    return rows.map((row) => ({
      game: str(row.game) as GameId,
      runs: num(row.runs),
      best: num(row.best),
      average: num(row.average),
      dailyDates: (Array.isArray(row.daily_dates) ? row.daily_dates.map(str) : []).sort().reverse(),
      recentTotals: numArray(row.recent_totals),
    }));
  }
}
