import { describe, expect, it } from "vitest";
import { GAME_LOGIC, GAME_ORDER } from "./registry";
import { MIN_SIZE_GAP, splitLogic } from "./split/logic";
import { traceLogic } from "./trace/logic";
import { MODES, ROUNDS, isGameId } from "./types";

/** The pick that matches a target exactly. */
const PERFECT: Record<"split" | "trace", (target: never) => unknown> = {
  split: (target: { percent: number }) => ({ percent: target.percent }),
  trace: (target: number[]) => target,
};

describe.each(["split", "trace"] as const)("%s integration", (game) => {
  const logic = GAME_LOGIC[game];

  it.each(MODES)("replays the same valid targets on %s", (mode) => {
    const seed = `daily:${game}:2026-12-07`;
    const targets = logic.targets(seed, mode, ROUNDS);
    expect(isGameId(game)).toBe(true);
    expect(GAME_ORDER).toContain(game);
    expect(targets).toHaveLength(ROUNDS);
    expect(targets).toEqual(logic.targets(seed, mode, ROUNDS));
    expect(logic.targets("different-seed", mode, ROUNDS)).not.toEqual(targets);
    for (const [round, target] of targets.entries()) {
      const perfect = PERFECT[game](target as never);
      const perfectPick = logic.parsePick(perfect);
      expect(perfectPick).toEqual(perfect);
      expect(logic.score(target, perfectPick, mode)).toBe(10);
      expect(logic.parsePick(logic.initialPick(seed, round, target, mode))).not.toBeNull();
    }
  });
});

it("split never shows the answer bar at the size or place of the bar you saw", () => {
  for (const mode of ["easy", "hard", "brutal"] as const) {
    for (let k = 0; k < 60; k++) {
      for (const t of splitLogic.targets(`layout-${k}`, mode, ROUNDS)) {
        expect(t.percent).toBeGreaterThanOrEqual(12);
        expect(t.percent).toBeLessThanOrEqual(88);
        expect(t.answer.size).toBeGreaterThanOrEqual(40);
        expect(t.answer.size).toBeLessThanOrEqual(100);
        if (!t.answer.vertical) expect(Math.abs(t.answer.size - t.shown.size)).toBeGreaterThanOrEqual(MIN_SIZE_GAP);
        // the two bars sit on opposite sides of the stage
        expect(Math.sign(t.answer.shift)).not.toBe(Math.sign(t.shown.shift) || 1);
        if (mode === "easy") expect(t.answer.vertical || t.answer.fromEnd).toBe(false);
        if (mode === "hard") expect(t.answer.fromEnd).toBe(false);
      }
    }
  }
});

it("split keeps the same percentages whatever the layout", () => {
  const percents = (mode: "easy" | "hard" | "brutal") =>
    splitLogic.targets("daily:split:2026-12-11", mode, ROUNDS).map((t) => t.percent);
  expect(percents("hard")).toEqual(percents("easy"));
  expect(percents("brutal")).toEqual(percents("easy"));
});

it("split scores percentage-point misses symmetrically and checks slider bounds", () => {
  const target = splitLogic.targets("x", "hard", 1)[0]!;
  target.percent = 31;
  expect(splitLogic.score(target, { percent: 26 }, "hard")).toBe(8.41);
  expect(splitLogic.score(target, { percent: 36 }, "hard")).toBe(8.41);
  for (const percent of [0, 100]) expect(splitLogic.parsePick({ percent })).toEqual({ percent });
  for (const percent of [-1, 101, 22.5, "30", NaN]) expect(splitLogic.parsePick({ percent })).toBeNull();
});

it("trace accepts partial and empty plays and only credits cells at the right step", () => {
  const target = [3, 9, 4, 5, 11];
  expect(traceLogic.parsePick([])).toEqual([]);
  expect(traceLogic.parsePick([3, 9, 5])).toEqual([3, 9, 5]);
  expect(traceLogic.score(target, [], "hard")).toBe(0);
  expect(traceLogic.score(target, [3, 9, 5], "hard")).toBe(4);
  expect(traceLogic.score(target, [3, 9, 4, 5, 11, 10], "hard")).toBe(0);
  for (const invalid of [[3, 3], [16], [-1], [1.5], ["3"], [0, 1, 2, 3, 4, 5, 6, 7]]) {
    expect(traceLogic.parsePick(invalid)).toBeNull();
  }
});
