import { describe, expect, it } from "vitest";
import { MODES, ROUNDS } from "../types";
import { MAX_PICK_MS, TIME_RANGE, describeDelta, holdCapMs, scoreTime, timeLogic } from "./logic";

const SEEDS = ["alpha", "daily:time:2026-12-06", "0f3a9c51d2e47b8a", ""];

describe("time scoring", () => {
  it("scores an exact match as 10", () => {
    for (const mode of MODES) {
      for (const ms of [400, 1000, 2310, 8000]) {
        expect(timeLogic.score({ ms }, { ms }, mode)).toBe(10);
      }
    }
  });

  it("is symmetric in ratio: twice as long costs the same as half as long", () => {
    for (const mode of MODES) {
      for (const r of [1.05, 1.2, 1.5, 2, 3]) {
        const long = scoreTime({ ms: 2000 }, { ms: 2000 * r }, mode);
        const short = scoreTime({ ms: 2000 }, { ms: 2000 / r }, mode);
        expect(long).toBeCloseTo(short, 2);
      }
    }
  });

  it("falls monotonically as the hold drifts away, in both directions", () => {
    for (const mode of MODES) {
      for (const target of [500, 1800, 5000]) {
        for (const dir of [1, -1]) {
          let prev = 10;
          for (let step = 0; step <= 100; step++) {
            const ratio = Math.pow(1.02, dir * step);
            const s = scoreTime({ ms: target }, { ms: target * ratio }, mode);
            expect(s).toBeLessThanOrEqual(prev);
            prev = s;
          }
          expect(prev).toBeLessThan(1);
        }
      }
    }
  });

  it("is stricter in harder modes", () => {
    const t = { ms: 2000 };
    const p = { ms: 2400 };
    const easy = scoreTime(t, p, "easy");
    const hard = scoreTime(t, p, "hard");
    const brutal = scoreTime(t, p, "brutal");
    expect(easy).toBeGreaterThan(hard);
    expect(hard).toBeGreaterThan(brutal);
  });

  it("lands where the curve says it should", () => {
    // 10% long on easy: 10·exp(−12·ln(1.1)²) ≈ 8.97
    expect(scoreTime({ ms: 2000 }, { ms: 2200 }, "easy")).toBeCloseTo(8.97, 2);
    expect(scoreTime({ ms: 2000 }, { ms: 0 }, "easy")).toBe(0);
  });

  it("stays within 0–10 with at most 2 decimals", () => {
    for (const mode of MODES) {
      for (let i = 1; i < 200; i++) {
        const s = scoreTime({ ms: 300 + i * 37 }, { ms: 100 + ((i * 7919) % 9000) }, mode);
        expect(s).toBeGreaterThanOrEqual(0);
        expect(s).toBeLessThanOrEqual(10);
        expect(Math.round(s * 100)).toBeCloseTo(s * 100, 6);
      }
    }
  });
});

describe("time targets", () => {
  it("are deterministic for a seed", () => {
    for (const mode of MODES) {
      for (const seed of SEEDS) {
        expect(timeLogic.targets(seed, mode, ROUNDS)).toEqual(timeLogic.targets(seed, mode, ROUNDS));
      }
    }
  });

  it("differ between seeds", () => {
    expect(timeLogic.targets("alpha", "hard", ROUNDS)).not.toEqual(timeLogic.targets("beta", "hard", ROUNDS));
  });

  it("stay within the mode's range, rounded to 10 ms", () => {
    for (const mode of MODES) {
      const [lo, hi] = TIME_RANGE[mode];
      for (let k = 0; k < 40; k++) {
        const targets = timeLogic.targets(`seed-${k}`, mode, ROUNDS);
        expect(targets).toHaveLength(ROUNDS);
        for (const t of targets) {
          expect(t.ms).toBeGreaterThanOrEqual(lo);
          expect(t.ms).toBeLessThanOrEqual(hi);
          expect(t.ms % 10).toBe(0);
          expect(timeLogic.stimulusMs(t, mode)).toBe(t.ms);
        }
      }
    }
  });

  it("start every round from nothing", () => {
    expect(timeLogic.initialPick("alpha", 0, { ms: 1500 }, "easy")).toEqual({ ms: 0 });
  });
});

describe("time picks", () => {
  it("accepts a positive duration up to a minute", () => {
    expect(timeLogic.parsePick({ ms: 1 })).toEqual({ ms: 1 });
    expect(timeLogic.parsePick({ ms: 2310.4 })).toEqual({ ms: 2310.4 });
    expect(timeLogic.parsePick({ ms: MAX_PICK_MS, extra: true })).toEqual({ ms: MAX_PICK_MS });
  });

  it("rejects garbage", () => {
    const bad: unknown[] = [
      null,
      undefined,
      1000,
      "1000",
      [],
      {},
      { ms: "1000" },
      { ms: NaN },
      { ms: Infinity },
      { ms: -1 },
      { ms: 0 },
      { ms: 60001 },
      { seconds: 1 },
    ];
    for (const raw of bad) expect(timeLogic.parsePick(raw)).toBeNull();
  });

  it("describes durations in seconds", () => {
    expect(timeLogic.describeTarget({ ms: 2310 })).toBe("2.31 s");
    expect(timeLogic.describePick({ ms: 580 })).toBe("0.58 s");
    expect(describeDelta(2310, 2580)).toBe("+0.27 s");
    expect(describeDelta(2580, 2310)).toBe("−0.27 s");
    expect(describeDelta(2310, 2312)).toBe("±0.00 s");
  });
});

describe("time config", () => {
  it("has no input clock, but caps a hold at 2.5× the longest target", () => {
    for (const mode of MODES) expect(timeLogic.inputTimerMs(mode)).toBeNull();
    expect(holdCapMs("easy")).toBe(8750);
    expect(holdCapMs("hard")).toBe(15000);
    expect(holdCapMs("brutal")).toBe(20000);
    expect(timeLogic.stimulusLabel).toBeNull();
  });

  it("has 20 bands of lowercase round lines, two or more each", () => {
    expect(timeLogic.roundLines).toHaveLength(20);
    for (const band of timeLogic.roundLines) {
      expect(band.length).toBeGreaterThanOrEqual(2);
      for (const line of band) expect(line).toBe(line.toLowerCase());
    }
  });
});
