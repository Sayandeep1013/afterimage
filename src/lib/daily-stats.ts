/**
 * Daily streaks and stats, computed from a device's stored daily runs.
 * Pure and safe for client and server: the database stores the runs, this derives the rest,
 * so a streak can never drift out of step with the runs it counts.
 */
import type { GameId } from "@/games/types";

export type DailyRunLite = { game: GameId; date: string; total: number; roundScores: number[] };

export type DailyDay = {
  /** YYYY-MM-DD */
  date: string;
  /** games played that day */
  games: number;
  /** sum of that day's totals */
  total: number;
};

export type DailySummary = {
  /** today's daily date (YYYY-MM-DD) in the server's daily time zone */
  date: string;
  /** today's results by game */
  today: Partial<Record<GameId, { total: number; roundScores: number[] }>>;
  streak: {
    /** consecutive days with at least one daily, ending today (or yesterday, if today is still open) */
    current: number;
    best: number;
    /** a daily has been played today */
    playedToday: boolean;
  };
  totals: {
    /** distinct days with at least one daily */
    days: number;
    /** daily runs played */
    runs: number;
    /** mean of daily run totals (out of 50) */
    average: number;
    /** best daily run total */
    best: number;
    /** the game with the best average over at least 3 dailies, if any */
    strongest: GameId | null;
  };
  /** the last 14 days ending today, oldest first, including days with no dailies */
  recent: DailyDay[];
};

const DAY_MS = 86_400_000;

function toUtc(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y!, m! - 1, d!);
}

function fromUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** The calendar day `n` days after `date` (negative for before). */
export function addDays(date: string, n: number): string {
  return fromUtc(toUtc(date) + n * DAY_MS);
}

/** Current and best streak over a set of played dates. */
export function computeStreak(dates: Iterable<string>, today: string): { current: number; best: number; playedToday: boolean } {
  const played = new Set(dates);
  const sorted = [...played].filter((d) => d <= today).sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of sorted) {
    run = prev !== null && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  const playedToday = played.has(today);
  // a streak stays alive through today until the day ends
  let cursor = playedToday ? today : addDays(today, -1);
  let current = 0;
  while (played.has(cursor)) {
    current++;
    cursor = addDays(cursor, -1);
  }
  return { current, best, playedToday };
}

export function summarizeDailies(runs: readonly DailyRunLite[], today: string): DailySummary {
  const todayRuns: DailySummary["today"] = {};
  const byDay = new Map<string, DailyDay>();
  const byGame = new Map<GameId, number[]>();
  let sum = 0;
  let best = 0;
  for (const r of runs) {
    if (r.date === today) todayRuns[r.game] = { total: r.total, roundScores: [...r.roundScores] };
    const day = byDay.get(r.date) ?? { date: r.date, games: 0, total: 0 };
    day.games++;
    day.total = Math.round((day.total + r.total) * 100) / 100;
    byDay.set(r.date, day);
    byGame.set(r.game, [...(byGame.get(r.game) ?? []), r.total]);
    sum += r.total;
    best = Math.max(best, r.total);
  }

  let strongest: GameId | null = null;
  let strongestAvg = -1;
  for (const [game, totals] of byGame) {
    if (totals.length < 3) continue;
    const avg = totals.reduce((a, b) => a + b, 0) / totals.length;
    if (avg > strongestAvg) {
      strongestAvg = avg;
      strongest = game;
    }
  }

  const recent: DailyDay[] = [];
  for (let i = 13; i >= 0; i--) {
    const date = addDays(today, -i);
    recent.push(byDay.get(date) ?? { date, games: 0, total: 0 });
  }

  return {
    date: today,
    today: todayRuns,
    streak: computeStreak(byDay.keys(), today),
    totals: {
      days: byDay.size,
      runs: runs.length,
      average: runs.length ? Math.round((sum / runs.length) * 100) / 100 : 0,
      best,
      strongest,
    },
    recent,
  };
}
