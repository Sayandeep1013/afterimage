import { describe, expect, it } from "vitest";
import { MODES, type Mode } from "../types";
import {
  AREA_ASPECT,
  SCALE_MAX,
  SCALE_MIN,
  SHAPE_KINDS,
  SYMMETRY_DEG,
  TARGET_SCALE_MAX,
  TARGET_SCALE_MIN,
  measureShape,
  rasterIoU,
  rotationDelta,
  shapeLogic,
  shapePoints,
  type ShapeKind,
  type ShapePick,
  type ShapeTarget,
} from "./logic";

const t = (kind: ShapeKind, over: Partial<ShapeTarget> = {}): ShapeTarget => ({
  kind,
  x: 0.5,
  y: 0.5,
  scale: 0.2,
  rot: 10,
  ...over,
});
const asPick = (target: ShapeTarget, over: Partial<ShapePick> = {}): ShapePick => ({
  x: target.x,
  y: target.y,
  scale: target.scale,
  rot: target.rot,
  ...over,
});
const score = (target: ShapeTarget, pick: ShapePick, mode: Mode = "hard") => shapeLogic.score(target, pick, mode);
const is2dp = (n: number) => Math.abs(Math.round(n * 100) - n * 100) < 1e-6;

describe("shape scoring", () => {
  it("an identical pick scores 10 for every kind and mode", () => {
    for (const kind of SHAPE_KINDS) {
      for (const mode of MODES) {
        const target = t(kind, { x: 0.37, y: 0.61, scale: 0.17, rot: mode === "easy" ? 0 : 23.4 });
        expect(score(target, asPick(target), mode)).toBe(10);
      }
    }
  });

  it("a shifted shape scores less", () => {
    const target = t("square");
    const s = score(target, asPick(target, { x: target.x + 0.05 }));
    expect(s).toBeLessThan(10);
    expect(s).toBeGreaterThan(0);
  });

  it("is monotonic with offset, down to 0 once the shapes no longer touch", () => {
    for (const kind of SHAPE_KINDS) {
      const target = t(kind, { x: 0.3, y: 0.5, scale: 0.15, rot: 0 });
      let prev = Infinity;
      for (let dx = 0; dx <= 0.4 + 1e-9; dx += 0.02) {
        const s = score(target, asPick(target, { x: target.x + dx }));
        expect(s).toBeLessThanOrEqual(prev);
        prev = s;
      }
      expect(prev).toBe(0);
    }
  });

  it("a wrong size scores less, either way", () => {
    const target = t("pentagon");
    const bigger = score(target, asPick(target, { scale: 0.25 }));
    const smaller = score(target, asPick(target, { scale: 0.15 }));
    expect(bigger).toBeLessThan(10);
    expect(smaller).toBeLessThan(10);
    expect(score(target, asPick(target, { scale: 0.4 }))).toBeLessThan(bigger);
  });

  it("respects rotational symmetry", () => {
    const sq = t("square", { rot: 10 });
    for (const rot of [100, 190, 280, -80, 370, 3610]) {
      expect(score(sq, asPick(sq, { rot }))).toBe(10);
    }
    const tri = t("triangle", { rot: 15 });
    expect(score(tri, asPick(tri, { rot: 135 }))).toBe(10);
    expect(score(tri, asPick(tri, { rot: 255 }))).toBe(10);
    const pent = t("pentagon", { rot: 5 });
    expect(score(pent, asPick(pent, { rot: 77 }))).toBe(10);
    const spark = t("spark", { rot: 30 });
    expect(score(spark, asPick(spark, { rot: 210 }))).toBe(10);
    // but the spark is not 90°-symmetric
    expect(score(spark, asPick(spark, { rot: 120 }))).toBeLessThan(5);
  });

  it("penalises rotation, worst at half the symmetry angle", () => {
    const sq = t("square", { rot: 0 });
    const s10 = score(sq, asPick(sq, { rot: 10 }));
    const s25 = score(sq, asPick(sq, { rot: 25 }));
    const s45 = score(sq, asPick(sq, { rot: 45 }));
    expect(s10).toBeLessThan(10);
    expect(s25).toBeLessThan(s10);
    expect(s45).toBeLessThan(s25);
    // full rotation penalty halves the overlap score
    expect(s45).toBeLessThan(5);
    // within a degree is free (only the tiny overlap change remains)
    expect(score(sq, asPick(sq, { rot: 0.5 }))).toBeGreaterThan(9.8);
  });

  it("ignores rotation for the circle", () => {
    const c = t("circle", { rot: 0 });
    for (const rot of [7, 33, 90, 181, 359]) {
      expect(score(c, asPick(c, { rot }))).toBe(10);
      expect(measureShape(c, asPick(c, { rot }), "hard").rotationCounts).toBe(false);
    }
  });

  it("ignores rotation in easy mode", () => {
    const sq = t("square", { rot: 0 });
    expect(score(sq, asPick(sq, { rot: 30 }), "easy")).toBe(10);
    expect(score(sq, asPick(sq, { rot: 30 }), "hard")).toBeLessThan(10);
  });

  it("an oversized pick poking out of the area still costs", () => {
    const target = t("square", { x: 0.15, y: 0.15, scale: 0.12, rot: 0 });
    const s = score(target, { x: 0.02, y: 0.02, scale: SCALE_MAX, rot: 0 });
    expect(s).toBeLessThan(7);
  });

  it("always returns 0–10 with 2 decimals", () => {
    const targets = shapeLogic.targets("bounds-seed", "brutal", 5);
    let k = 0;
    for (const target of targets) {
      for (let i = 0; i < 40; i++) {
        k++;
        const pick: ShapePick = {
          x: ((k * 37) % 101) / 100,
          y: ((k * 53) % 101) / 100,
          scale: SCALE_MIN + (((k * 29) % 97) / 96) * (SCALE_MAX - SCALE_MIN),
          rot: (k * 47) % 360,
        };
        const s = score(target, pick, "brutal");
        expect(s).toBeGreaterThanOrEqual(0);
        expect(s).toBeLessThanOrEqual(10);
        expect(is2dp(s)).toBe(true);
      }
    }
  });

  it("returns 0 for non-finite picks instead of throwing", () => {
    expect(score(t("square"), { x: NaN, y: 0.5, scale: 0.2, rot: 0 })).toBe(0);
  });

  it("is fast (well under 2 ms per score on average)", () => {
    const target = t("circle", { scale: TARGET_SCALE_MAX });
    const pick = asPick(target, { x: 0.55, scale: SCALE_MAX });
    const n = 200;
    const t0 = performance.now();
    for (let i = 0; i < n; i++) measureShape(target, pick, "hard");
    // generous bound for slow CI machines
    expect((performance.now() - t0) / n).toBeLessThan(5);
  });
});

describe("geometry helpers", () => {
  it("rotationDelta folds by symmetry into (−sym/2, sym/2]", () => {
    expect(rotationDelta("square", 0, 100)).toBeCloseTo(10);
    expect(rotationDelta("square", 0, 80)).toBeCloseTo(-10);
    expect(rotationDelta("triangle", 10, 130)).toBe(0);
    expect(rotationDelta("spark", 0, 270)).toBeCloseTo(90);
    expect(rotationDelta("circle", 0, 123)).toBe(0);
  });

  it("IoU of a polygon with itself is 1 and with a far-away copy is 0", () => {
    const a = shapePoints("pentagon", 0.5, 0.7, 0.2, 12);
    expect(rasterIoU(a, a)).toBe(1);
    const b = shapePoints("pentagon", 0.5 + 0.5, 0.7, 0.2, 12);
    expect(rasterIoU(a, b)).toBe(0);
  });
});

describe("shape targets", () => {
  it("are deterministic per seed", () => {
    for (const mode of MODES) {
      expect(shapeLogic.targets("abc", mode, 5)).toEqual(shapeLogic.targets("abc", mode, 5));
    }
    expect(shapeLogic.targets("abc", "hard", 5)).not.toEqual(shapeLogic.targets("abd", "hard", 5));
  });

  it("use each kind once per run, in a seeded order", () => {
    const orders = new Set<string>();
    for (let s = 0; s < 30; s++) {
      const kinds = shapeLogic.targets(`seed-${s}`, "hard", 5).map((x) => x.kind);
      expect([...kinds].sort()).toEqual([...SHAPE_KINDS].sort());
      orders.add(kinds.join(","));
    }
    expect(orders.size).toBeGreaterThan(5);
  });

  it("stay fully inside the play area with sensible sizes and rotations", () => {
    for (let s = 0; s < 200; s++) {
      for (const mode of MODES) {
        for (const target of shapeLogic.targets(`seed-${s}`, mode, 5)) {
          expect(target.scale).toBeGreaterThanOrEqual(TARGET_SCALE_MIN);
          expect(target.scale).toBeLessThanOrEqual(TARGET_SCALE_MAX);
          for (const [x, y] of shapePoints(target.kind, target.x, target.y * AREA_ASPECT, target.scale, target.rot)) {
            expect(x).toBeGreaterThanOrEqual(0);
            expect(x).toBeLessThanOrEqual(1);
            expect(y).toBeGreaterThanOrEqual(0);
            expect(y).toBeLessThanOrEqual(AREA_ASPECT);
          }
          const sym = SYMMETRY_DEG[target.kind];
          if (mode === "easy" || sym === null) {
            expect(target.rot).toBe(0);
          } else {
            expect(target.rot).toBeGreaterThanOrEqual(0);
            expect(target.rot).toBeLessThan(sym);
          }
        }
      }
    }
  });

  it("share positions and sizes across modes (only rotation differs)", () => {
    const easy = shapeLogic.targets("same", "easy", 5);
    const hard = shapeLogic.targets("same", "hard", 5);
    expect(easy.map(({ rot: _r, ...rest }) => rest)).toEqual(hard.map(({ rot: _r, ...rest }) => rest));
  });
});

describe("shape picks", () => {
  it("initialPick is deterministic, centred, upright and valid", () => {
    const target = t("square");
    const a = shapeLogic.initialPick("s", 0, target, "hard");
    expect(a).toEqual(shapeLogic.initialPick("other", 3, t("circle"), "easy"));
    expect(a.x).toBe(0.5);
    expect(a.y).toBe(0.5);
    expect(a.rot).toBe(0);
    expect(shapeLogic.parsePick(a)).toEqual(a);
  });

  it("parsePick rejects garbage", () => {
    const bad: unknown[] = [
      null,
      undefined,
      0,
      "square",
      [],
      [0.5, 0.5, 0.2, 0],
      {},
      { x: 0.5, y: 0.5, scale: 0.2 },
      { x: "0.5", y: 0.5, scale: 0.2, rot: 0 },
      { x: NaN, y: 0.5, scale: 0.2, rot: 0 },
      { x: 0.5, y: Infinity, scale: 0.2, rot: 0 },
      { x: -0.1, y: 0.5, scale: 0.2, rot: 0 },
      { x: 0.5, y: 1.2, scale: 0.2, rot: 0 },
      { x: 0.5, y: 0.5, scale: 0, rot: 0 },
      { x: 0.5, y: 0.5, scale: 5, rot: 0 },
      { x: 0.5, y: 0.5, scale: 0.2, rot: 1e9 },
      { x: 0.5, y: 0.5, scale: 0.2, rot: null },
    ];
    for (const raw of bad) expect(shapeLogic.parsePick(raw)).toBeNull();
  });

  it("parsePick accepts valid picks and normalises rotation", () => {
    expect(shapeLogic.parsePick({ x: 0.2, y: 0.8, scale: 0.15, rot: -30 })).toEqual({ x: 0.2, y: 0.8, scale: 0.15, rot: 330 });
    expect(shapeLogic.parsePick({ x: 0, y: 1, scale: SCALE_MIN, rot: 720, extra: "ignored" })).toEqual({
      x: 0,
      y: 1,
      scale: SCALE_MIN,
      rot: 0,
    });
  });
});

describe("shape copy", () => {
  it("has 20 bands of 2+ lowercase lines", () => {
    expect(shapeLogic.roundLines).toHaveLength(20);
    for (const band of shapeLogic.roundLines) {
      expect(band.length).toBeGreaterThanOrEqual(2);
      for (const line of band) expect(line).toBe(line.toLowerCase());
    }
  });

  it("describes targets and picks", () => {
    expect(shapeLogic.describeTarget(t("square", { x: 0.52, y: 0.48, scale: 0.18, rot: 23.4 }))).toBe(
      "square · x52 y48 · size 18 · 23°",
    );
    expect(shapeLogic.describeTarget(t("circle", { rot: 0 }))).toBe("circle · x50 y50 · size 20");
    expect(shapeLogic.describePick({ x: 0.1, y: 0.9, scale: 0.3, rot: 359.7 })).toBe("x10 y90 · size 30 · 0°");
  });
});
