import { describe, expect, it } from "vitest";
import { MODES, ROUNDS } from "../types";
import { SOUND_RANGE, logPos, scoreSound, semitonesBetween, soundLogic } from "./logic";

const SEEDS = ["alpha", "daily:sound:2026-12-06", "0f3a9c51d2e47b8a", ""];

describe("sound scoring", () => {
  it("scores an exact match as 10", () => {
    for (const mode of MODES) {
      for (const hz of [110, 261.63, 440, 987.77]) {
        expect(soundLogic.score({ hz }, { hz }, mode)).toBe(10);
      }
    }
  });

  it("is symmetric: swapping original and pick gives the same score", () => {
    for (const mode of MODES) {
      for (const [a, b] of [
        [440, 466.16],
        [180, 150],
        [700, 1000],
      ] as const) {
        expect(scoreSound({ hz: a }, { hz: b }, mode)).toBe(scoreSound({ hz: b }, { hz: a }, mode));
      }
    }
  });

  it("treats the same interval above and below the target alike", () => {
    for (const mode of MODES) {
      for (const semis of [0.25, 1, 3, 7]) {
        const up = scoreSound({ hz: 440 }, { hz: 440 * Math.pow(2, semis / 12) }, mode);
        const down = scoreSound({ hz: 440 }, { hz: 440 * Math.pow(2, -semis / 12) }, mode);
        expect(up).toBe(down);
      }
    }
  });

  it("falls monotonically as the pick drifts away, in both directions", () => {
    for (const mode of MODES) {
      const [lo, hi] = SOUND_RANGE[mode];
      for (const target of [lo * 1.5, 440, hi / 1.5]) {
        for (const dir of [1, -1]) {
          let prev = 10;
          let last = 10;
          for (let cents = 0; cents <= 2400; cents += 10) {
            const hz = target * Math.pow(2, (dir * cents) / 1200);
            const s = scoreSound({ hz: target }, { hz }, mode);
            expect(s).toBeLessThanOrEqual(prev);
            prev = s;
            last = s;
          }
          expect(last).toBeLessThan(1);
        }
      }
    }
  });

  it("lands where the curve says it should", () => {
    const at = (hz: number) => scoreSound({ hz: 440 }, { hz }, "easy");
    // 10 or 20 Hz off is good, but not perfect
    expect(at(450)).toBeGreaterThan(8.6);
    expect(at(450)).toBeLessThan(9.2);
    expect(at(460)).toBeGreaterThan(7.9);
    expect(at(460)).toBeLessThan(8.5);
    // a semitone out still scores well
    expect(at(440 * Math.pow(2, 1 / 12))).toBeGreaterThan(7.5);
    // 50 Hz off is rewarded, not punished
    expect(at(490)).toBeGreaterThan(6.2);
    expect(at(490)).toBeLessThan(7);
    expect(at(390)).toBeGreaterThan(5.8);
    // 100 Hz off is about half
    expect(at(540)).toBeGreaterThan(4.6);
    expect(at(540)).toBeLessThan(5.4);
    // closer always pays: 50 off beats 100 off beats 500 off by a wide margin
    expect(at(490) - at(540)).toBeGreaterThan(1);
    expect(at(540) - at(940)).toBeGreaterThan(3);
    expect(at(940)).toBeLessThan(2);
    // the same interval costs the same in every mode
    expect(scoreSound({ hz: 440 }, { hz: 466 }, "brutal")).toBe(scoreSound({ hz: 440 }, { hz: 466 }, "easy"));
    // three octaves out is next to nothing
    expect(scoreSound({ hz: 110 }, { hz: 880 }, "easy")).toBeLessThan(0.2);
  });

  it("stays within 0–10 with at most 2 decimals", () => {
    for (const mode of MODES) {
      for (let i = 0; i < 200; i++) {
        const t = 55 * Math.pow(2, (i % 50) / 10);
        const p = 55 * Math.pow(2, ((i * 7) % 50) / 10);
        const s = scoreSound({ hz: t }, { hz: p }, mode);
        expect(s).toBeGreaterThanOrEqual(0);
        expect(s).toBeLessThanOrEqual(10);
        expect(Math.round(s * 100)).toBeCloseTo(s * 100, 6);
      }
    }
  });

  it("measures intervals in semitones", () => {
    expect(semitonesBetween(440, 880)).toBeCloseTo(12, 10);
    expect(semitonesBetween(440, 220)).toBeCloseTo(-12, 10);
  });
});

describe("sound targets", () => {
  it("are deterministic for a seed", () => {
    for (const mode of MODES) {
      for (const seed of SEEDS) {
        expect(soundLogic.targets(seed, mode, ROUNDS)).toEqual(soundLogic.targets(seed, mode, ROUNDS));
      }
    }
  });

  it("differ between seeds", () => {
    expect(soundLogic.targets("alpha", "hard", ROUNDS)).not.toEqual(soundLogic.targets("beta", "hard", ROUNDS));
  });

  it("sit in the middle 80% of the mode's range on a log scale", () => {
    for (const mode of MODES) {
      for (let k = 0; k < 40; k++) {
        const targets = soundLogic.targets(`seed-${k}`, mode, ROUNDS);
        expect(targets).toHaveLength(ROUNDS);
        for (const t of targets) {
          const pos = logPos(t.hz, mode);
          expect(pos).toBeGreaterThanOrEqual(0.1 - 1e-3);
          expect(pos).toBeLessThanOrEqual(0.9 + 1e-3);
        }
      }
    }
  });

  it("start the pick deterministically, inside the range and well away from the target", () => {
    for (const mode of MODES) {
      const [lo, hi] = SOUND_RANGE[mode];
      for (let k = 0; k < 20; k++) {
        const seed = `start-${k}`;
        soundLogic.targets(seed, mode, ROUNDS).forEach((t, round) => {
          const p = soundLogic.initialPick(seed, round, t, mode);
          expect(p).toEqual(soundLogic.initialPick(seed, round, t, mode));
          expect(p.hz).toBeGreaterThanOrEqual(lo);
          expect(p.hz).toBeLessThanOrEqual(hi);
          expect(Math.abs(logPos(p.hz, mode) - logPos(t.hz, mode))).toBeGreaterThanOrEqual(0.42 - 1e-3);
          expect(soundLogic.score(t, p, mode)).toBeLessThan(1);
        });
      }
    }
  });
});

describe("sound picks", () => {
  it("accepts a plain frequency", () => {
    expect(soundLogic.parsePick({ hz: 440 })).toEqual({ hz: 440 });
    expect(soundLogic.parsePick({ hz: 61.27, extra: "ignored" })).toEqual({ hz: 61.27 });
  });

  it("rejects garbage", () => {
    const bad: unknown[] = [
      null,
      undefined,
      440,
      "440",
      [],
      {},
      { hz: "440" },
      { hz: NaN },
      { hz: Infinity },
      { hz: -440 },
      { hz: 0 },
      { hz: 5 },
      { hz: 1e6 },
      { freq: 440 },
    ];
    for (const raw of bad) expect(soundLogic.parsePick(raw)).toBeNull();
  });

  it("describes frequencies in whole hertz", () => {
    expect(soundLogic.describeTarget({ hz: 440 })).toBe("440 Hz");
    expect(soundLogic.describePick({ hz: 452.4 })).toBe("452 Hz");
  });
});

describe("sound config", () => {
  it("uses the spec's timings", () => {
    expect(soundLogic.stimulusMs({ hz: 440 }, "easy")).toBe(2500);
    expect(soundLogic.stimulusMs({ hz: 440 }, "hard")).toBe(1500);
    expect(soundLogic.stimulusMs({ hz: 440 }, "brutal")).toBe(1000);
    expect(soundLogic.inputTimerMs("easy")).toBeNull();
    expect(soundLogic.inputTimerMs("hard")).toBeNull();
    expect(soundLogic.inputTimerMs("brutal")).toBe(6000);
  });

  it("has 20 bands of lowercase round lines, two or more each", () => {
    expect(soundLogic.roundLines).toHaveLength(20);
    for (const band of soundLogic.roundLines) {
      expect(band.length).toBeGreaterThanOrEqual(2);
      for (const line of band) expect(line).toBe(line.toLowerCase());
    }
  });
});
