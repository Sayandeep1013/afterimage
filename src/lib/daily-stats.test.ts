import { describe, expect, it } from "vitest";
import { addDays, computeStreak, summarizeDailies, type DailyRunLite } from "./daily-stats";

describe("addDays", () => {
  it("crosses month, year and leap-day boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(addDays("2026-12-11", -13)).toBe("2026-11-28");
  });
});

describe("computeStreak", () => {
  const today = "2026-12-11";

  it("is zero with no dailies", () => {
    expect(computeStreak([], today)).toEqual({ current: 0, best: 0, playedToday: false });
  });

  it("counts consecutive days ending today", () => {
    expect(computeStreak(["2026-12-09", "2026-12-10", "2026-12-11"], today)).toEqual({ current: 3, best: 3, playedToday: true });
  });

  it("keeps yesterday's streak alive until today ends", () => {
    expect(computeStreak(["2026-12-09", "2026-12-10"], today)).toEqual({ current: 2, best: 2, playedToday: false });
  });

  it("breaks on a missed day but remembers the best run", () => {
    const dates = ["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-12-08", "2026-12-11"];
    expect(computeStreak(dates, today)).toEqual({ current: 1, best: 4, playedToday: true });
    expect(computeStreak(["2026-12-08", "2026-12-09"], today).current).toBe(0);
  });

  it("ignores duplicates and dates after today", () => {
    expect(computeStreak(["2026-12-11", "2026-12-11", "2026-12-12"], today)).toEqual({ current: 1, best: 1, playedToday: true });
  });
});

describe("summarizeDailies", () => {
  const run = (game: DailyRunLite["game"], date: string, total: number): DailyRunLite => ({ game, date, total, roundScores: [total / 5] });

  it("gathers today's results, totals and the last 14 days", () => {
    const runs = [
      run("rod", "2026-12-11", 40),
      run("angle", "2026-12-11", 30),
      run("rod", "2026-12-10", 35),
      run("rod", "2026-12-09", 45),
      run("time", "2026-12-01", 20),
    ];
    const s = summarizeDailies(runs, "2026-12-11");
    expect(Object.keys(s.today).sort()).toEqual(["angle", "rod"]);
    expect(s.today.rod?.total).toBe(40);
    expect(s.streak).toEqual({ current: 3, best: 3, playedToday: true });
    expect(s.totals).toEqual({ days: 4, runs: 5, average: 34, best: 45, strongest: "rod" });
    expect(s.recent).toHaveLength(14);
    expect(s.recent[13]).toEqual({ date: "2026-12-11", games: 2, total: 70 });
    expect(s.recent[0]!.date).toBe("2026-11-28");
    expect(s.recent[3]).toEqual({ date: "2026-12-01", games: 1, total: 20 });
  });

  it("names no strongest game before three dailies of one game", () => {
    const s = summarizeDailies([run("rod", "2026-12-11", 40), run("rod", "2026-12-10", 40)], "2026-12-11");
    expect(s.totals.strongest).toBeNull();
  });
});
