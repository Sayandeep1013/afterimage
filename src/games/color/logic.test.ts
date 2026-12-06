import { describe, expect, it } from "vitest";
import { ciede2000, type Lab } from "@/lib/color-math";
import { colorLogic, scoreColor } from "./logic";

/**
 * Test pairs from Sharma, Wu & Dalal (2005), "The CIEDE2000 color-difference formula:
 * implementation notes, supplementary test data, and mathematical observations", Table 1.
 * [pair #, Lab1, Lab2, ΔE00]
 */
const SHARMA: [number, [number, number, number], [number, number, number], number][] = [
  [1, [50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
  [2, [50, 3.1571, -77.2803], [50, 0, -82.7485], 2.8615],
  [3, [50, 2.8361, -74.02], [50, 0, -82.7485], 3.4412],
  [4, [50, -1.3802, -84.2814], [50, 0, -82.7485], 1.0],
  [7, [50, 0, 0], [50, -1, 2], 2.3669],
  [9, [50, 2.49, -0.001], [50, -2.49, 0.0009], 7.1792],
  [11, [50, 2.49, -0.001], [50, -2.49, 0.0011], 7.2195],
  [13, [50, -0.001, 2.49], [50, 0.0009, -2.49], 4.8045],
  [15, [50, -0.001, 2.49], [50, 0.0011, -2.49], 4.7461],
  [16, [50, 2.5, 0], [50, 0, -2.5], 4.3065],
  [17, [50, 2.5, 0], [73, 25, -18], 27.1492],
  [18, [50, 2.5, 0], [61, -5, 29], 22.8977],
  [19, [50, 2.5, 0], [56, -27, -3], 31.903],
  [20, [50, 2.5, 0], [58, 24, 15], 19.4535],
  [21, [50, 2.5, 0], [50, 3.1736, 0.5854], 1.0],
  [25, [60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644],
  [26, [63.0109, -31.0961, -5.8663], [62.8187, -29.7946, -4.0864], 1.263],
  [27, [61.2901, 3.7196, -5.3901], [61.4292, 2.248, -4.962], 1.8731],
  [28, [35.0831, -44.1164, 3.7933], [35.0232, -40.0716, 1.5901], 1.8645],
  [29, [22.7233, 20.0904, -46.694], [23.0331, 14.973, -42.5619], 2.0373],
  [30, [36.4612, 47.858, 18.3852], [36.2715, 50.5065, 21.2231], 1.4146],
  [31, [90.8027, -2.0831, 1.441], [91.1528, -1.6435, 0.0447], 1.4441],
  [32, [90.9257, -0.5406, -0.9208], [88.6381, -0.8985, -0.7239], 1.5381],
  [33, [6.7747, -0.2908, -2.4247], [5.8714, -0.0985, -2.2286], 0.6377],
  [34, [2.0776, 0.0795, -1.135], [0.9033, -0.0636, -0.5514], 0.9082],
];

const lab = ([L, a, b]: [number, number, number]): Lab => ({ L, a, b });

describe("ciede2000 (Sharma et al. 2005 test data)", () => {
  for (const [n, x, y, expected] of SHARMA) {
    it(`pair ${n}: ΔE00 = ${expected}`, () => {
      expect(Math.abs(ciede2000(lab(x), lab(y)) - expected)).toBeLessThan(1e-4);
      // symmetric
      expect(Math.abs(ciede2000(lab(y), lab(x)) - expected)).toBeLessThan(1e-4);
    });
  }

  it("is zero for identical colours", () => {
    expect(ciede2000(lab([50, 10, -10]), lab([50, 10, -10]))).toBe(0);
  });
});

describe("colorLogic", () => {
  it("scores identical colours 10", () => {
    for (const t of colorLogic.targets("seed-identical", "hard", 5)) {
      expect(colorLogic.score(t, { ...t }, "hard")).toBe(10);
    }
    expect(scoreColor({ h: 0, s: 0, b: 0 }, { h: 0, s: 0, b: 0 })).toBe(10);
  });

  it("scores within 0–10 with 2 decimals, lower for worse picks", () => {
    const t = { h: 200, s: 70, b: 60 };
    const near = scoreColor(t, { h: 205, s: 68, b: 62 });
    const far = scoreColor(t, { h: 20, s: 90, b: 20 });
    for (const s of [near, far]) {
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(10);
      expect(Math.round(s * 100) / 100).toBe(s);
    }
    expect(near).toBeGreaterThan(far);
  });

  it("generates deterministic targets for a seed", () => {
    const a = colorLogic.targets("abc123", "hard", 5);
    const b = colorLogic.targets("abc123", "hard", 5);
    expect(a).toEqual(b);
    expect(a).toHaveLength(5);
    expect(colorLogic.targets("abc124", "hard", 5)).not.toEqual(a);
    for (const t of a) {
      expect(Number.isInteger(t.h) && t.h >= 0 && t.h <= 359).toBe(true);
      expect(t.s >= 15 && t.s <= 100).toBe(true);
      expect(t.b >= 18 && t.b <= 100).toBe(true);
    }
  });

  it("generates deterministic initial picks that parse", () => {
    const [t] = colorLogic.targets("abc123", "easy", 1);
    expect(t).toBeDefined();
    if (!t) return;
    const p1 = colorLogic.initialPick("abc123", 0, t, "easy");
    expect(colorLogic.initialPick("abc123", 0, t, "easy")).toEqual(p1);
    expect(colorLogic.parsePick(p1)).toEqual(p1);
  });

  it("parsePick rejects garbage", () => {
    const bad: unknown[] = [
      null,
      undefined,
      0,
      42,
      "h:1 s:2 b:3",
      true,
      [],
      [1, 2, 3],
      {},
      { h: 1, s: 2 },
      { h: "1", s: 2, b: 3 },
      { h: Number.NaN, s: 2, b: 3 },
      { h: Number.POSITIVE_INFINITY, s: 2, b: 3 },
      { h: -1, s: 2, b: 3 },
      { h: 361, s: 2, b: 3 },
      { h: 1, s: 101, b: 3 },
      { h: 1, s: 2, b: -0.5 },
    ];
    for (const raw of bad) expect(colorLogic.parsePick(raw)).toBeNull();
  });

  it("parsePick accepts valid picks and wraps hue 360", () => {
    expect(colorLogic.parsePick({ h: 120.5, s: 0, b: 100 })).toEqual({ h: 120.5, s: 0, b: 100 });
    expect(colorLogic.parsePick({ h: 360, s: 50, b: 50 })).toEqual({ h: 0, s: 50, b: 50 });
  });
});
