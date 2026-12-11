import { describe, expect, it } from "vitest";
import { GAME_LOGIC } from "./registry";
import { MODES, ROUNDS } from "./types";
import { MIN_SHIFT, scoreSize, sizeLogic } from "./size/logic";
import { spotGap, spotLogic } from "./spot/logic";
import { MIN_TAPS, scoreTempo, tempoFromTaps, tempoLogic } from "./tempo/logic";

/** The pick that matches each new game's target exactly. */
const PERFECT = {
  spot: (t: { x: number; y: number }) => ({ x: t.x, y: t.y }),
  size: (t: { size: number }) => ({ size: t.size }),
  tempo: (t: { bpm: number }) => ({ bpm: t.bpm }),
} as const;

describe.each(["spot", "size", "tempo"] as const)("%s", (game) => {
  const logic = GAME_LOGIC[game];

  it.each(MODES)("replays the same targets on %s, scores a perfect pick 10 and the start low", (mode) => {
    for (const seed of [`daily:${game}:2026-12-11`, "0f3a9c51d2e47b8a", "x"]) {
      const targets = logic.targets(seed, mode, ROUNDS);
      expect(targets).toHaveLength(ROUNDS);
      expect(targets).toEqual(logic.targets(seed, mode, ROUNDS));
      for (const [round, target] of targets.entries()) {
        const perfect = logic.parsePick((PERFECT[game] as unknown as (t: unknown) => unknown)(target));
        expect(perfect).not.toBeNull();
        expect(logic.score(target, perfect, mode)).toBe(10);
        const start = logic.initialPick(seed, round, target, mode);
        expect(logic.parsePick(start)).toEqual(start);
        expect(logic.score(target, start, mode)).toBeLessThan(1);
      }
    }
    expect(logic.targets("a", mode, ROUNDS)).not.toEqual(logic.targets("b", mode, ROUNDS));
  });

  it("rejects malformed picks", () => {
    for (const raw of [null, undefined, 5, "5", [], {}, { x: "1" }, { size: -1 }, { bpm: Infinity }, { x: 1.5, y: 2 }]) {
      expect(logic.parsePick(raw)).toBeNull();
    }
  });
});

describe("spot", () => {
  it("measures the gap inside the frame, in percentage points", () => {
    expect(spotGap({ x: 100, y: 100 }, { x: 130, y: 140 })).toBe(5);
    const t = spotLogic.targets("s", "hard", 1)[0]!;
    expect(spotLogic.score(t, { x: t.x + 50, y: t.y }, "hard")).toBeCloseTo(8.13, 2);
  });

  it("brings the frame back at another size, on the other side", () => {
    for (const mode of MODES) {
      for (let k = 0; k < 50; k++) {
        for (const t of spotLogic.targets(`frames-${k}`, mode, ROUNDS)) {
          expect(Math.abs(t.answer.size - t.shown.size)).toBeGreaterThanOrEqual(20);
          expect(Math.sign(t.answer.shiftX)).not.toBe(Math.sign(t.shown.shiftX) || 1);
          if (mode === "easy") expect(t.answer.aspect).toBe(t.shown.aspect);
          else expect(t.answer.aspect).not.toBe(t.shown.aspect);
        }
      }
    }
  });
});

describe("size", () => {
  it("scores too big and too small by the same ratio alike", () => {
    const t = sizeLogic.targets("z", "easy", 1)[0]!;
    t.size = 400;
    expect(scoreSize(t, { size: 440 })).toBeCloseTo(scoreSize(t, { size: Math.round(400 / 1.1) }), 1);
    expect(scoreSize(t, { size: 440 })).toBeGreaterThan(8.5);
    expect(scoreSize(t, { size: 480 })).toBeGreaterThan(5.5);
    expect(scoreSize(t, { size: 480 })).toBeLessThan(6.5);
  });

  it("puts the answer shape well away from where it was shown, inside the area", () => {
    for (const mode of MODES) {
      for (let k = 0; k < 50; k++) {
        for (const t of sizeLogic.targets(`centres-${k}`, mode, ROUNDS)) {
          expect(Math.hypot(t.answer.x - t.shown.x, t.answer.y - t.shown.y)).toBeGreaterThanOrEqual(MIN_SHIFT);
          for (const c of [t.shown, t.answer]) {
            expect(c.x - t.size / 2).toBeGreaterThanOrEqual(0);
            expect(c.x + t.size / 2).toBeLessThanOrEqual(1000);
            expect(c.y - t.size / 2).toBeGreaterThanOrEqual(0);
            expect(c.y + t.size / 2).toBeLessThanOrEqual(1000);
          }
          if (mode === "easy") expect(t.shape).toBe("circle");
        }
      }
    }
  });
});

describe("tempo", () => {
  it("works out a tempo from the median gap between taps", () => {
    const at = (gaps: number[]) => gaps.reduce<number[]>((ts, g) => [...ts, ts[ts.length - 1]! + g], [1000]);
    expect(tempoFromTaps(at([500, 500, 500]))).toBe(120);
    // one stray gap barely moves it
    expect(tempoFromTaps(at([500, 500, 900, 500, 500]))).toBe(120);
    expect(tempoFromTaps(at([600, 600]))).toBe(0);
    expect(tempoFromTaps([])).toBe(0);
    expect(MIN_TAPS).toBe(4);
  });

  it("scores rushing and dragging by the same ratio alike, and no tempo as zero", () => {
    const t = { bpm: 100 };
    expect(scoreTempo(t, { bpm: 105 })).toBeCloseTo(scoreTempo(t, { bpm: 100 / 1.05 }), 1);
    expect(scoreTempo(t, { bpm: 105 })).toBeGreaterThan(8.7);
    expect(scoreTempo(t, { bpm: 110 })).toBeGreaterThan(6);
    expect(scoreTempo(t, { bpm: 120 })).toBeLessThan(3.5);
    expect(scoreTempo(t, { bpm: 0 })).toBe(0);
    expect(tempoLogic.parsePick({ bpm: 0 })).toEqual({ bpm: 0 });
  });
});
