import { describe, expect, it } from "vitest";
import { angleLogic, sweepAt } from "../angle/logic";
import { dotsLogic, type Dot } from "../dots/logic";
import { FLIGHT_CUTOFF, flightLogic, flightPoint, runwayX } from "../flight/logic";
import { GAME_LOGIC, GAME_ORDER } from "../registry";
import { rodLogic } from "../rod/logic";
import { rngFor } from "@/lib/rng";
import { startAwayFrom } from "./score";
import { MODES, ROUNDS } from "../types";

const GAMES = ["flight", "dots", "rod", "angle"] as const;

describe.each(GAMES)("%s registration", (game) => {
  it.each(MODES)("generates replayable %s targets and accepts the initial guess", (mode) => {
    const logic = GAME_LOGIC[game];
    const seed = `daily:${game}:2026-12-08`;
    const targets = logic.targets(seed, mode, ROUNDS);
    expect(GAME_ORDER).toContain(game);
    expect(targets).toHaveLength(ROUNDS);
    expect(targets).toEqual(logic.targets(seed, mode, ROUNDS));
    expect(targets).not.toEqual(logic.targets("different", mode, ROUNDS));
    for (const [round, target] of targets.entries()) {
      const pick = logic.initialPick(seed, round, target, mode);
      expect(logic.parsePick(pick)).toEqual(pick);
      expect(logic.score(target, pick, mode)).toBeGreaterThanOrEqual(0);
      expect(logic.score(target, pick, mode)).toBeLessThanOrEqual(10);
    }
  });
});

it("lands exactly where the simulation and scoring agree, with a hidden final segment in every mode", () => {
  const targets = flightLogic.targets("flight test", "hard", ROUNDS);
  // every flight runs left to right
  for (const mode of MODES) {
    for (const target of flightLogic.targets(`flight ${mode}`, mode, 20)) expect(target.start).toBeLessThan(target.landing);
  }
  for (const target of targets) {
    expect(flightPoint(target, 0)).toEqual([runwayX(target.start), 60]);
    expect(flightPoint(target, 1)).toEqual([runwayX(target.landing), 60]);
    for (const mode of MODES) expect(flightPoint(target, FLIGHT_CUTOFF[mode])[1]).toBeLessThan(60);
    expect(flightLogic.score(target, target.landing, "hard")).toBe(10);
  }
  expect(flightLogic.score(targets[0]!, targets[0]!.landing - 100, "hard")).toBe(3.68);
});

it("produces readable dot fields and scores count errors relatively", () => {
  for (const dots of dotsLogic.targets("dense", "brutal", 30)) {
    expect(dots.length).toBeGreaterThanOrEqual(22);
    expect(dots.length).toBeLessThanOrEqual(64);
    for (const [index, dot] of dots.entries()) {
      expect(Math.min(dot.x, dot.y) - dot.radius).toBeGreaterThan(0);
      expect(Math.max(dot.x, dot.y) + dot.radius).toBeLessThan(100);
      for (const other of dots.slice(index + 1)) {
        expect(Math.hypot(dot.x - other.x, dot.y - other.y)).toBeGreaterThan(dot.radius + other.radius);
      }
    }
  }
  const field = (size: number): Dot[] => Array.from({ length: size }, () => ({ x: 0, y: 0, radius: 1 }));
  expect(dotsLogic.score(field(20), 24, "hard")).toBe(dotsLogic.score(field(40), 48, "hard"));
  expect(dotsLogic.score(field(20), 20, "hard")).toBe(10);
});

it("scores a decimal rod prompt on its own scale and reserves 10 for an exact answer", () => {
  expect(rodLogic.describeTarget({ position: 225, width: 74 })).toBe("22.5%");
  expect(rodLogic.score({ position: 225, width: 74 }, 225, "hard")).toBe(10);
  expect(rodLogic.score({ position: 225, width: 100 }, 226, "hard")).toBe(9.99);
  expect(rodLogic.score({ position: 225, width: 74 }, 315, "hard")).toBe(3.68);
  expect(rodLogic.score({ position: 225, width: 100 }, 135, "hard")).toBe(3.68);
});

it("constructs clockwise reflex sweeps and keeps both ends of the sweep distinct", () => {
  // anticlockwise from the fixed ray, screen y pointing down: straight up is 90°
  expect(sweepAt(0, -10, 0)).toBe(90);
  expect(sweepAt(0, 10, 0)).toBe(270);
  expect(sweepAt(0, -10, 180)).toBe(270);
  expect(sweepAt(10, -10, 0)).toBe(45);
  expect(angleLogic.score({ degrees: 270, base: 0 }, 270, "easy")).toBe(10);
  expect(angleLogic.score({ degrees: 270, base: 0 }, 90, "easy")).toBe(0);
  expect(angleLogic.score({ degrees: 350, base: 0 }, 360, "brutal"))
    .toBeGreaterThan(angleLogic.score({ degrees: 350, base: 0 }, 0, "brutal"));
});

it.each([["flight", 1000], ["dots", 100], ["rod", 1000], ["angle", 360]] as const)(
  "%s rejects out-of-range and non-integer picks",
  (game, max) => {
    const { parsePick } = GAME_LOGIC[game];
    expect(parsePick(0)).toBe(0);
    expect(parsePick(max)).toBe(max);
    for (const value of [-1, max + 1, 0.1, "12", null, {}, NaN, Infinity]) expect(parsePick(value)).toBeNull();
  },
);

it("keeps a seeded start at least the gap away from the answer, inside the range", () => {
  for (let i = 0; i < 500; i++) {
    const rng = rngFor(`start-${i}`, "test");
    const answer = i % 101;
    const start = startAwayFrom(rng, answer, 0, 100, 20);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(start).toBeLessThanOrEqual(100);
    expect(Math.abs(start - answer)).toBeGreaterThanOrEqual(20);
  }
  // no room on either side: the farther end
  expect(startAwayFrom(rngFor("x", "y"), 4, 0, 10, 20)).toBe(10);
});

it.each(MODES)("never hands out points for submitting the starting pick (%s)", (mode) => {
  for (const game of ["split", "flight", "rod", "angle"] as const) {
    const logic = GAME_LOGIC[game];
    for (let s = 0; s < 40; s++) {
      const seed = `untouched-${game}-${s}`;
      for (const [round, target] of logic.targets(seed, mode, ROUNDS).entries()) {
        const start = logic.initialPick(seed, round, target, mode);
        expect(logic.parsePick(start)).toEqual(start);
        expect(logic.score(target, start, mode)).toBeLessThan(1);
      }
    }
  }
});
