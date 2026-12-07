import { describe, expect, it } from "vitest";
import { GAME_LOGIC, GAME_ORDER } from "./registry";
import { splitLogic } from "./split/logic";
import { traceLogic } from "./trace/logic";
import { MODES, ROUNDS, isGameId } from "./types";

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
      const perfectPick = logic.parsePick(target);
      expect(perfectPick).toEqual(target);
      expect(logic.score(target, perfectPick, mode)).toBe(10);
      expect(logic.parsePick(logic.initialPick(seed, round, target, mode))).not.toBeNull();
    }
  });
});

it("split scores percentage-point misses symmetrically and checks slider bounds", () => {
  const target = { percent: 31 };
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
