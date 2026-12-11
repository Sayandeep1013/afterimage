/**
 * Development store: a single JSON file (default `.data/store.json`).
 * Server only. Reads the file once, keeps an in-memory copy, and persists every
 * mutation atomically (write temp file, then rename). Mutations are serialized
 * through a promise chain so check-then-insert is race-free within one process.
 */
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { GameId } from "@/games/types";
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

type Data = { version: 1; runs: RunRecord[]; challenges: ChallengeRecord[] };

function emptyData(): Data {
  return { version: 1, runs: [], challenges: [] };
}

function clone<T>(x: T): T {
  return structuredClone(x);
}

function errCode(e: unknown): string | undefined {
  if (e && typeof e === "object" && "code" in e) {
    const c = (e as { code: unknown }).code;
    return typeof c === "string" ? c : undefined;
  }
  return undefined;
}

/** Newest-first order with a monotonic timestamp so runs in the same ms still sort. */
let lastStamp = 0;
function nowIso(): string {
  const t = Math.max(Date.now(), lastStamp + 1);
  lastStamp = t;
  return new Date(t).toISOString();
}

export class FileStore implements Store {
  private readonly filePath: string;
  private data: Data | null = null;
  private loading: Promise<Data> | null = null;
  private queue: Promise<void> = Promise.resolve();

  constructor(filePath: string = path.join(process.cwd(), ".data", "store.json")) {
    this.filePath = filePath;
  }

  // ---------- persistence ----------

  private load(): Promise<Data> {
    if (this.data) return Promise.resolve(this.data);
    if (!this.loading) {
      this.loading = (async () => {
        let parsed: Data = emptyData();
        try {
          const raw = await readFile(this.filePath, "utf8");
          const json: unknown = JSON.parse(raw);
          if (json && typeof json === "object") {
            const o = json as Partial<Data>;
            parsed = {
              version: 1,
              runs: Array.isArray(o.runs) ? o.runs : [],
              challenges: Array.isArray(o.challenges) ? o.challenges : [],
            };
          }
        } catch (e) {
          if (errCode(e) !== "ENOENT") throw e;
        }
        this.data = parsed;
        return parsed;
      })();
      // allow a retry if loading failed
      this.loading.catch(() => {
        this.loading = null;
      });
    }
    return this.loading;
  }

  private async persist(d: Data): Promise<void> {
    await mkdir(path.dirname(this.filePath), { recursive: true });
    const tmp = `${this.filePath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`;
    await writeFile(tmp, JSON.stringify(d), "utf8");
    // Windows can briefly lock the target (antivirus, indexer): retry a few times.
    for (let attempt = 0; ; attempt++) {
      try {
        await rename(tmp, this.filePath);
        return;
      } catch (e) {
        const code = errCode(e);
        if (attempt < 5 && (code === "EPERM" || code === "EBUSY" || code === "EACCES")) {
          await new Promise((r) => setTimeout(r, 20 * (attempt + 1)));
          continue;
        }
        await rm(tmp, { force: true }).catch(() => undefined);
        throw e;
      }
    }
  }

  /** Run `fn` exclusively. `fn` mutates the data and returns an undo function plus a result. */
  private mutate<T>(fn: (d: Data) => { result: T; undo: () => void }): Promise<T> {
    const run = this.queue.then(async () => {
      const d = await this.load();
      const { result, undo } = fn(d); // may throw DuplicateError before mutating
      try {
        await this.persist(d);
      } catch (e) {
        undo();
        throw e;
      }
      return result;
    });
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  // ---------- board helpers ----------

  private boardRuns(d: Data, board: Board): RunRecord[] {
    switch (board.kind) {
      case "solo":
        return d.runs.filter(
          (r) =>
            r.game === board.game &&
            r.mode === board.mode &&
            (r.kind === "solo" || r.kind === "challenge"),
        );
      case "daily":
        return d.runs.filter(
          (r) => r.game === board.game && r.kind === "daily" && r.daily_date === board.dailyDate,
        );
      case "challenge": {
        const ch = d.challenges.find((c) => c.code === board.challengeCode);
        return d.runs.filter(
          (r) =>
            r.game === board.game &&
            (r.challenge_code === board.challengeCode ||
              (ch !== undefined && r.id === ch.creator_run_id)),
        );
      }
    }
  }

  // ---------- Store ----------

  insertRun(run: NewRun): Promise<RunRecord> {
    return this.mutate((d) => {
      if (d.runs.some((r) => r.token_hash === run.token_hash)) {
        throw new DuplicateError("token", "this session token was already used");
      }
      if (
        run.kind === "daily" &&
        d.runs.some(
          (r) =>
            r.kind === "daily" &&
            r.game === run.game &&
            r.daily_date === run.daily_date &&
            r.device_id === run.device_id,
        )
      ) {
        throw new DuplicateError("daily", "this device already played this daily");
      }
      const rec: RunRecord = { ...clone(run), id: randomUUID(), created_at: nowIso() };
      d.runs.push(rec);
      return {
        result: clone(rec),
        undo: () => {
          const i = d.runs.indexOf(rec);
          if (i >= 0) d.runs.splice(i, 1);
        },
      };
    });
  }

  async getRun(id: string): Promise<RunRecord | null> {
    const d = await this.load();
    const r = d.runs.find((x) => x.id === id);
    return r ? clone(r) : null;
  }

  async hasDailyRun(game: GameId, date: string, deviceId: string): Promise<boolean> {
    const d = await this.load();
    return d.runs.some(
      (r) =>
        r.kind === "daily" && r.game === game && r.daily_date === date && r.device_id === deviceId,
    );
  }

  async leaderboard(q: LeaderboardQuery): Promise<{ entries: LeaderboardEntry[]; count: number }> {
    const d = await this.load();
    const runs = this.boardRuns(d, q);
    const sorted = [...runs].sort(
      (a, b) => b.total - a.total || a.created_at.localeCompare(b.created_at),
    );
    const limit = Math.max(0, Math.floor(q.limit));
    const entries: LeaderboardEntry[] = sorted.slice(0, limit).map((r) => ({
      runId: r.id,
      initials: r.initials,
      total: r.total,
      roundScores: [...r.round_scores],
      createdAt: r.created_at,
      isMe: q.deviceId !== undefined && r.device_id === q.deviceId,
    }));
    return { entries, count: runs.length };
  }

  async rank(q: RankQuery): Promise<{ rank: number; count: number }> {
    const d = await this.load();
    const runs = this.boardRuns(d, q);
    const better = runs.filter((r) => r.total > q.total).length;
    return { rank: better + 1, count: runs.length };
  }

  createChallenge(c: NewChallenge): Promise<ChallengeRecord> {
    return this.mutate((d) => {
      if (d.challenges.some((x) => x.code === c.code)) {
        throw new DuplicateError("challenge_code");
      }
      if (d.challenges.some((x) => x.creator_run_id === c.creator_run_id)) {
        throw new DuplicateError("challenge_run");
      }
      const rec: ChallengeRecord = { ...clone(c), created_at: nowIso() };
      d.challenges.push(rec);
      return {
        result: clone(rec),
        undo: () => {
          const i = d.challenges.indexOf(rec);
          if (i >= 0) d.challenges.splice(i, 1);
        },
      };
    });
  }

  async getChallenge(code: string): Promise<ChallengeRecord | null> {
    const d = await this.load();
    const c = d.challenges.find((x) => x.code === code);
    return c ? clone(c) : null;
  }

  async getChallengeByRun(runId: string): Promise<ChallengeRecord | null> {
    const d = await this.load();
    const c = d.challenges.find((x) => x.creator_run_id === runId);
    return c ? clone(c) : null;
  }

  async runsForDevice(deviceId: string, limit: number): Promise<RunRecord[]> {
    const d = await this.load();
    const mine = d.runs.filter((r) => r.device_id === deviceId).reverse();
    mine.sort((a, b) => b.created_at.localeCompare(a.created_at));
    return mine.slice(0, Math.max(0, Math.floor(limit))).map(clone);
  }

  async dailyRuns(deviceId: string, limit: number): Promise<DailyRunSummary[]> {
    const d = await this.load();
    return d.runs
      .filter((r) => r.device_id === deviceId && r.kind === "daily" && r.daily_date)
      .sort((a, b) => b.daily_date!.localeCompare(a.daily_date!) || b.created_at.localeCompare(a.created_at))
      .slice(0, Math.max(0, Math.floor(limit)))
      .map((r) => ({ game: r.game, date: r.daily_date!, total: r.total, roundScores: [...r.round_scores] }));
  }

  async gameSummaries(deviceId: string, recentPerGame: number): Promise<GameSummary[]> {
    const d = await this.load();
    const byGame = new Map<GameId, RunRecord[]>();
    for (const r of d.runs) {
      if (r.device_id === deviceId) byGame.set(r.game, [...(byGame.get(r.game) ?? []), r]);
    }
    const keep = Math.max(0, Math.floor(recentPerGame));
    return [...byGame].map(([game, runs]) => {
      const chrono = [...runs].sort((a, b) => a.created_at.localeCompare(b.created_at));
      const dailies = new Set(runs.filter((r) => r.kind === "daily" && r.daily_date).map((r) => r.daily_date!));
      return {
        game,
        runs: runs.length,
        best: Math.max(...runs.map((r) => r.total)),
        average: runs.reduce((sum, r) => sum + r.total, 0) / runs.length,
        dailyDates: [...dailies].sort().reverse(),
        recentTotals: keep ? chrono.slice(-keep).map((r) => r.total) : [],
      };
    });
  }
}
