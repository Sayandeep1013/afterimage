/**
 * Production store backed by Supabase Postgres (server only: uses the service-role key).
 * Schema: supabase/migrations/0001_init.sql. RLS is on with no policies, so only
 * the service role can read or write; device_id never leaves this module except as isMe.
 */
import { createClient } from "@supabase/supabase-js";
import type { GameId, Mode, RunKind } from "@/games/types";
import type { LeaderboardEntry } from "@/lib/api-types";
import {
  DuplicateError,
  type Board,
  type ChallengeRecord,
  type LeaderboardQuery,
  type NewChallenge,
  type NewRun,
  type RankQuery,
  type RunRecord,
  type Store,
} from "./types";

function makeClient(url: string, serviceRoleKey: string) {
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Derived from a non-generic factory so the field type matches exactly what createClient returns. */
type Client = ReturnType<typeof makeClient>;

type DbError = { code?: string; message: string; details?: string | null };

const RUN_COLUMNS =
  "id, game, mode, kind, seed, token_hash, device_id, initials, picks, round_scores, total, daily_date, challenge_code, created_at";
const CHALLENGE_COLUMNS = "code, game, mode, seed, creator_run_id, creator_initials, created_at";
const ENTRY_COLUMNS = "id, initials, total, round_scores, created_at, device_id";

/** A board expressed as PostgREST filters: [column, operator, value] plus an optional or-clause. */
type FilterOp = "eq" | "in" | "gt";
type BoardFilter = { filters: [string, FilterOp, string][]; or?: string };

class StoreError extends Error {
  constructor(op: string, err: DbError) {
    super(`supabase ${op} failed: ${err.code ?? "?"} ${err.message}`);
    this.name = "StoreError";
  }
}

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

function nullableStr(x: unknown): string | null {
  return x === null || x === undefined ? null : str(x);
}

function toRun(row: Record<string, unknown>): RunRecord {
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
    created_at: str(row.created_at),
  };
}

function toChallenge(row: Record<string, unknown>): ChallengeRecord {
  return {
    code: str(row.code),
    game: str(row.game) as GameId,
    mode: str(row.mode) as Mode,
    seed: str(row.seed),
    creator_run_id: str(row.creator_run_id),
    creator_initials: str(row.creator_initials),
    created_at: str(row.created_at),
  };
}

function isUniqueViolation(err: DbError): boolean {
  return err.code === "23505";
}

function mentions(err: DbError, name: string): boolean {
  return err.message.includes(name) || (err.details ?? "").includes(name);
}

export class SupabaseStore implements Store {
  private readonly sb: Client;

  constructor(url: string, serviceRoleKey: string) {
    this.sb = makeClient(url, serviceRoleKey);
  }

  /** Values are validated by the routes (enums, YYYY-MM-DD, [A-Z0-9]{6}, uuid), so they are safe in filters. */
  private async boardFilter(board: Board): Promise<BoardFilter | null> {
    switch (board.kind) {
      case "solo":
        return {
          filters: [
            ["game", "eq", board.game],
            ["mode", "eq", board.mode],
            ["kind", "in", "(solo,challenge)"],
          ],
        };
      case "daily":
        return {
          filters: [
            ["game", "eq", board.game],
            ["kind", "eq", "daily"],
            ["daily_date", "eq", board.dailyDate],
          ],
        };
      case "challenge": {
        const ch = await this.getChallenge(board.challengeCode);
        if (!ch) return null;
        return {
          filters: [["game", "eq", board.game]],
          or: `challenge_code.eq.${ch.code},id.eq.${ch.creator_run_id}`,
        };
      }
    }
  }

  private async countWhere(f: BoardFilter, greaterThan?: number): Promise<number> {
    let q = this.sb.from("runs").select("id", { count: "exact", head: true });
    for (const [c, o, v] of f.filters) q = q.filter(c, o, v);
    if (f.or) q = q.or(f.or);
    if (greaterThan !== undefined) q = q.filter("total", "gt", String(greaterThan));
    const { count, error } = await q;
    if (error) throw new StoreError("count", error);
    return count ?? 0;
  }

  async insertRun(run: NewRun): Promise<RunRecord> {
    const { data, error } = await this.sb.from("runs").insert(run as never).select(RUN_COLUMNS).single();
    if (error) {
      if (isUniqueViolation(error)) {
        if (mentions(error, "runs_daily_device_key")) {
          throw new DuplicateError("daily", "this device already played this daily");
        }
        throw new DuplicateError("token", "this session token was already used");
      }
      throw new StoreError("insertRun", error);
    }
    return toRun(data as unknown as Record<string, unknown>);
  }

  async getRun(id: string): Promise<RunRecord | null> {
    const { data, error } = await this.sb.from("runs").select(RUN_COLUMNS).eq("id", id).maybeSingle();
    if (error) throw new StoreError("getRun", error);
    return data ? toRun(data as unknown as Record<string, unknown>) : null;
  }

  async hasDailyRun(game: GameId, date: string, deviceId: string): Promise<boolean> {
    const { count, error } = await this.sb
      .from("runs")
      .select("id", { count: "exact", head: true })
      .filter("kind", "eq", "daily")
      .filter("game", "eq", game)
      .filter("daily_date", "eq", date)
      .filter("device_id", "eq", deviceId);
    if (error) throw new StoreError("hasDailyRun", error);
    return (count ?? 0) > 0;
  }

  async leaderboard(q: LeaderboardQuery): Promise<{ entries: LeaderboardEntry[]; count: number }> {
    const f = await this.boardFilter(q);
    if (!f) return { entries: [], count: 0 };
    const limit = Math.max(0, Math.floor(q.limit));
    if (limit === 0) return { entries: [], count: await this.countWhere(f) };

    let query = this.sb.from("runs").select(ENTRY_COLUMNS, { count: "exact" });
    for (const [c, o, v] of f.filters) query = query.filter(c, o, v);
    if (f.or) query = query.or(f.or);
    const { data, error, count } = await query
      .order("total", { ascending: false })
      .order("created_at", { ascending: true })
      .limit(limit);
    if (error) throw new StoreError("leaderboard", error);

    const rows = (data ?? []) as unknown as Record<string, unknown>[];
    const entries: LeaderboardEntry[] = rows.map((row) => ({
      runId: str(row.id),
      initials: str(row.initials),
      total: num(row.total),
      roundScores: numArray(row.round_scores),
      createdAt: str(row.created_at),
      isMe: q.deviceId !== undefined && str(row.device_id) === q.deviceId,
    }));
    return { entries, count: count ?? entries.length };
  }

  async rank(q: RankQuery): Promise<{ rank: number; count: number }> {
    const f = await this.boardFilter(q);
    if (!f) return { rank: 1, count: 0 };
    const [better, count] = await Promise.all([this.countWhere(f, q.total), this.countWhere(f)]);
    return { rank: better + 1, count };
  }

  async createChallenge(c: NewChallenge): Promise<ChallengeRecord> {
    const { data, error } = await this.sb
      .from("challenges")
      .insert(c as never)
      .select(CHALLENGE_COLUMNS)
      .single();
    if (error) {
      if (isUniqueViolation(error)) {
        if (mentions(error, "challenges_creator_run_id_key")) {
          throw new DuplicateError("challenge_run");
        }
        throw new DuplicateError("challenge_code");
      }
      throw new StoreError("createChallenge", error);
    }
    return toChallenge(data as unknown as Record<string, unknown>);
  }

  async getChallenge(code: string): Promise<ChallengeRecord | null> {
    const { data, error } = await this.sb
      .from("challenges")
      .select(CHALLENGE_COLUMNS)
      .eq("code", code)
      .maybeSingle();
    if (error) throw new StoreError("getChallenge", error);
    return data ? toChallenge(data as unknown as Record<string, unknown>) : null;
  }

  async getChallengeByRun(runId: string): Promise<ChallengeRecord | null> {
    const { data, error } = await this.sb
      .from("challenges")
      .select(CHALLENGE_COLUMNS)
      .eq("creator_run_id", runId)
      .maybeSingle();
    if (error) throw new StoreError("getChallengeByRun", error);
    return data ? toChallenge(data as unknown as Record<string, unknown>) : null;
  }

  async runsForDevice(deviceId: string, limit: number): Promise<RunRecord[]> {
    const { data, error } = await this.sb
      .from("runs")
      .select(RUN_COLUMNS)
      .eq("device_id", deviceId)
      .order("created_at", { ascending: false })
      .limit(Math.max(0, Math.floor(limit)));
    if (error) throw new StoreError("runsForDevice", error);
    return ((data ?? []) as unknown as Record<string, unknown>[]).map(toRun);
  }
}
