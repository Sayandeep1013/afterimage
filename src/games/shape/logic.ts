import { clamp, rngFor, round2 } from "@/lib/rng";
import type { GameLogic, Mode } from "../types";
import { SHAPE_LINES } from "./copy";

/**
 * shape: see a shape somewhere on the stage, lose it, put it back.
 *
 * Coordinate system: the "play area".
 *   A fixed portrait rectangle, 1 logical unit wide × AREA_ASPECT (1.4) tall.
 *   - x, y: the shape's centre, normalised to the area. x ∈ [0,1] left → right,
 *     y ∈ [0,1] top → bottom. In logical units the centre is (x, y × 1.4).
 *   - scale: the circumradius in logical units (a fraction of the area's width).
 *   - rot: degrees, clockwise on screen (y points down), same sense as SVG/CSS rotate().
 *   The UI fits this rectangle into whatever stage it gets, so geometry is
 *   resolution-independent and the server can score it without knowing the screen.
 *
 * Scoring (pure, deterministic, server-safe):
 *   1. Both polygons (the circle is a 64-gon) are rasterised on a fixed lattice of
 *      72 × 100 cells laid over the play area (cell ≈ 0.0139 × 0.014 units). Each cell
 *      centre gets an even-odd point-in-polygon test. The lattice extends past the
 *      area if the pick pokes out, so oversizing off-screen still costs you.
 *   2. base = 10 · IoU^0.38
 *   3. Rotation error = smallest difference modulo the shape's symmetry angle,
 *      in [0, sym/2]. The first 1° is free, then it is normalised to [0, 1]
 *      over the rest of the half-symmetry range. Ignored for the circle and in easy.
 *   4. score = base × (1 − 0.5 · rotErrNorm), clamped to 0..10, 2 dp.
 *   The pick is rasterised at the symmetry-equivalent angle nearest the target,
 *   so a square turned 90° is exactly the same set of cells (a perfect 10).
 *   The same 0.5 weight applies to every shape: the normalisation by half the
 *   symmetry angle already scales the tolerance to how much each shape can turn.
 */

export const SHAPE_KINDS = ["triangle", "square", "pentagon", "circle", "spark"] as const;
export type ShapeKind = (typeof SHAPE_KINDS)[number];

export type ShapeTarget = { kind: ShapeKind; x: number; y: number; scale: number; rot: number };
export type ShapePick = { x: number; y: number; scale: number; rot: number };
/** Anything with a placement: a target or a pick. */
export type Placement = { x: number; y: number; scale: number; rot: number };
export type Pt = readonly [number, number];

/** play area height / width */
export const AREA_ASPECT = 1.4;

/** The range a pick may take (also what parsePick accepts). */
export const SCALE_MIN = 0.05;
export const SCALE_MAX = 0.45;
/** Targets: circumradius range and the gap kept between the shape and the area edge. */
export const TARGET_SCALE_MIN = 0.11;
export const TARGET_SCALE_MAX = 0.24;
const TARGET_MARGIN = 0.03;
/** Starting pick: centred, medium, upright. */
export const INITIAL_SCALE = 0.17;

/**
 * Rotational symmetry in degrees: the shape looks identical when turned by this much.
 * null = rotation is meaningless (circle). Five shapes, five different symmetries.
 */
export const SYMMETRY_DEG: Record<ShapeKind, number | null> = {
  triangle: 120,
  square: 90,
  pentagon: 72,
  circle: null,
  spark: 180,
};

export const GRID_COLS = 72;
export const GRID_ROWS = 100;
const CELL_W = 1 / GRID_COLS;
const CELL_H = AREA_ASPECT / GRID_ROWS;

export const IOU_EXPONENT = 0.38;
export const ROT_WEIGHT = 0.5;
/** rotation errors up to this many degrees cost nothing */
export const ROT_FREE_DEG = 1;

const MEMORIZE_MS: Record<Mode, number> = { easy: 4000, hard: 2000, brutal: 1500 };
const INPUT_MS: Record<Mode, number | null> = { easy: null, hard: null, brutal: 6000 };

/* ───────────────────────── geometry ───────────────────────── */

const CIRCLE_SEGMENTS = 64;
/** the spark: a 4-point star, long arms vertical, short arms horizontal, pinched waist */
const SPARK_LONG = 1;
const SPARK_SHORT = 0.62;
const SPARK_WAIST = 0.27;

/** n points around the unit circle starting at startDeg (0° = right, −90° = up), clockwise on screen. */
function ring(n: number, startDeg: number, radius: (i: number) => number = () => 1): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = ((startDeg + (360 * i) / n) * Math.PI) / 180;
    const r = radius(i);
    out.push([r * Math.cos(a), r * Math.sin(a)]);
  }
  return out;
}

/** Unit shapes: centred on the origin, circumradius 1, rotation 0. */
export const UNIT_SHAPES: Record<ShapeKind, readonly Pt[]> = {
  triangle: ring(3, -90), // point up
  square: ring(4, -45), // axis-aligned
  pentagon: ring(5, -90), // point up
  circle: ring(CIRCLE_SEGMENTS, -90),
  // 8 vertices every 45°: tip, waist, tip, waist… (top/bottom tips long, left/right short)
  spark: ring(8, -90, (i) => (i % 2 === 1 ? SPARK_WAIST : i % 4 === 0 ? SPARK_LONG : SPARK_SHORT)),
};

/**
 * Vertices of a shape centred at (cx, cy) with circumradius r, turned rotDeg clockwise.
 * Linear, so it works in logical units and in pixels alike.
 */
export function shapePoints(kind: ShapeKind, cx: number, cy: number, r: number, rotDeg: number): Pt[] {
  const a = (rotDeg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return UNIT_SHAPES[kind].map(([ux, uy]) => [cx + r * (ux * c - uy * s), cy + r * (ux * s + uy * c)] as const);
}

/** A placement's centre in logical units. */
export function logicalCentre(p: { x: number; y: number }): Pt {
  return [p.x, p.y * AREA_ASPECT];
}

/** Degrees into [0, 360). */
export function normDeg(d: number): number {
  return ((d % 360) + 360) % 360;
}

/**
 * Signed rotation from target to pick, folded by the shape's symmetry into (−sym/2, sym/2].
 * 0 for the circle.
 */
export function rotationDelta(kind: ShapeKind, targetRot: number, pickRot: number): number {
  const sym = SYMMETRY_DEG[kind];
  if (sym === null) return 0;
  let d = (((pickRot - targetRot) % sym) + sym) % sym;
  if (d > sym / 2) d -= sym;
  // float dust (e.g. 90.00000000000001 % 90) must not break an exact match
  if (Math.abs(d) < 1e-9) d = 0;
  return d;
}

/* ───────────────────────── rasterised IoU ───────────────────────── */

type Poly = { xs: number[]; ys: number[]; minY: number; maxY: number; minX: number; maxX: number };

function toPoly(pts: readonly Pt[]): Poly {
  const xs: number[] = [];
  const ys: number[] = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of pts) {
    xs.push(x);
    ys.push(y);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { xs, ys, minX, maxX, minY, maxY };
}

/**
 * Where the horizontal line y = py crosses the polygon's edges (even-odd rule).
 * Writes into `out`, returns how many. Per-row precomputation of the classic
 * point-in-polygon test: a point (px, py) is inside iff an odd number of these are > px.
 */
function rowCrossings(p: Poly, py: number, out: number[]): number {
  if (py < p.minY || py > p.maxY) return 0;
  const { xs, ys } = p;
  const len = xs.length;
  let n = 0;
  for (let i = 0, j = len - 1; i < len; j = i++) {
    const yi = ys[i]!;
    const yj = ys[j]!;
    if ((yi > py) !== (yj > py)) {
      const xi = xs[i]!;
      const xj = xs[j]!;
      out[n++] = ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    }
  }
  return n;
}

function insideRow(cross: readonly number[], n: number, px: number): boolean {
  let inside = false;
  for (let k = 0; k < n; k++) if (px < cross[k]!) inside = !inside;
  return inside;
}

/** Intersection over union of two polygons (logical units), counted on the fixed cell lattice. */
export function rasterIoU(a: readonly Pt[], b: readonly Pt[]): number {
  const pa = toPoly(a);
  const pb = toPoly(b);
  const i0 = Math.floor(Math.min(pa.minX, pb.minX) / CELL_W);
  const i1 = Math.ceil(Math.max(pa.maxX, pb.maxX) / CELL_W);
  const j0 = Math.floor(Math.min(pa.minY, pb.minY) / CELL_H);
  const j1 = Math.ceil(Math.max(pa.maxY, pb.maxY) / CELL_H);
  const ca: number[] = [];
  const cb: number[] = [];
  let inter = 0;
  let union = 0;
  for (let j = j0; j <= j1; j++) {
    const py = (j + 0.5) * CELL_H;
    const na = rowCrossings(pa, py, ca);
    const nb = rowCrossings(pb, py, cb);
    if (na === 0 && nb === 0) continue;
    for (let i = i0; i <= i1; i++) {
      const px = (i + 0.5) * CELL_W;
      const ia = na > 0 && insideRow(ca, na, px);
      const ib = nb > 0 && insideRow(cb, nb, px);
      if (ia || ib) {
        union++;
        if (ia && ib) inter++;
      }
    }
  }
  return union === 0 ? 0 : inter / union;
}

/* ───────────────────────── scoring ───────────────────────── */

export type ShapeMetrics = {
  /** 0..1 */
  iou: number;
  /** absolute rotation error in degrees after folding by symmetry (0 when rotation doesn't count) */
  rotErr: number;
  /** false for the circle and in easy mode */
  rotationCounts: boolean;
  score: number;
};

/** Everything the reveal shows, and the score. */
export function measureShape(target: ShapeTarget, pick: ShapePick, mode: Mode): ShapeMetrics {
  const sym = SYMMETRY_DEG[target.kind];
  const rotationCounts = mode !== "easy" && sym !== null;
  if (![pick.x, pick.y, pick.scale, pick.rot].every((n) => Number.isFinite(n))) {
    return { iou: 0, rotErr: 0, rotationCounts, score: 0 };
  }
  // Bound the work even if an unparsed pick slips through.
  const px = clamp(pick.x, -1, 2);
  const py = clamp(pick.y, -1, 2);
  const scale = clamp(pick.scale, 0, SCALE_MAX);

  const delta = rotationCounts ? rotationDelta(target.kind, target.rot, pick.rot) : 0;
  const [tcx, tcy] = logicalCentre(target);
  const [pcx, pcy] = logicalCentre({ x: px, y: py });
  const iou = rasterIoU(
    shapePoints(target.kind, tcx, tcy, target.scale, target.rot),
    // rasterise the pick at its symmetry-equivalent angle nearest the target
    shapePoints(target.kind, pcx, pcy, scale, target.rot + delta),
  );

  const rotErr = Math.abs(delta);
  const half = sym === null ? 1 : sym / 2;
  const rotNorm = rotationCounts ? clamp((rotErr - ROT_FREE_DEG) / (half - ROT_FREE_DEG), 0, 1) : 0;
  const base = 10 * Math.pow(iou, IOU_EXPONENT);
  const score = round2(clamp(base * (1 - ROT_WEIGHT * rotNorm), 0, 10));
  return { iou, rotErr, rotationCounts, score };
}

/* ───────────────────────── labels ───────────────────────── */

const pct = (n: number) => Math.round(n * 100);

/** e.g. "x52 y48 · size 18 · 23°" */
export function describePlacement(p: Placement, showRot: boolean): string {
  const base = `x${pct(p.x)} y${pct(p.y)} · size ${pct(p.scale)}`;
  return showRot ? `${base} · ${Math.round(normDeg(p.rot)) % 360}°` : base;
}

function isNum(x: unknown, lo: number, hi: number): x is number {
  return typeof x === "number" && Number.isFinite(x) && x >= lo && x <= hi;
}

/* ───────────────────────── the module ───────────────────────── */

export const shapeLogic: GameLogic<ShapeTarget, ShapePick> = {
  id: "shape",
  name: "shape",
  tagline: "see a shape for a moment. put it back where it was.",
  intro: [
    "a shape appears somewhere, at some size, at some angle. then it doesn't.",
    "five shapes. drag each one back into place: move it, turn it, resize it. from memory.",
  ],
  accent: "#F5C431",
  modes: ["easy", "hard", "brutal"],
  modeHint: (mode) =>
    ({
      easy: "4 seconds to look. position and size only.",
      hard: "2 seconds to look. the angle counts too.",
      brutal: "1.5 seconds to look. 6 seconds to rebuild.",
    })[mode],
  stimulusLabel: "seconds to remember",
  stimulusMs: (_t, mode) => MEMORIZE_MS[mode],
  inputTimerMs: (mode) => INPUT_MS[mode],
  targets(seed, mode, rounds) {
    const rng = rngFor(seed, "shape:targets");
    // one of each kind per five rounds, in a seeded order (Fisher–Yates)
    const order: ShapeKind[] = [...SHAPE_KINDS];
    for (let i = order.length - 1; i > 0; i--) {
      const j = rng.int(0, i);
      const tmp = order[i]!;
      order[i] = order[j]!;
      order[j] = tmp;
    }
    const out: ShapeTarget[] = [];
    for (let i = 0; i < rounds; i++) {
      const kind = order[i % order.length]!;
      const scale = rng.range(TARGET_SCALE_MIN, TARGET_SCALE_MAX);
      // the circumcircle (plus a margin) stays fully inside the area
      const m = scale + TARGET_MARGIN;
      const x = rng.range(m, 1 - m);
      const y = rng.range(m, AREA_ASPECT - m) / AREA_ASPECT;
      // always drawn, so every mode sees the same positions and sizes for a seed
      const spin = rng.next();
      const sym = SYMMETRY_DEG[kind];
      const rot = mode === "easy" || sym === null ? 0 : spin * sym;
      out.push({ kind, x, y, scale, rot });
    }
    return out;
  },
  initialPick: () => ({ x: 0.5, y: 0.5, scale: INITIAL_SCALE, rot: 0 }),
  parsePick(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const { x, y, scale, rot } = raw as Record<string, unknown>;
    if (!isNum(x, 0, 1) || !isNum(y, 0, 1) || !isNum(scale, SCALE_MIN, SCALE_MAX) || !isNum(rot, -3600, 3600)) {
      return null;
    }
    return { x, y, scale, rot: normDeg(rot) };
  },
  score: (target, pick, mode) => measureShape(target, pick, mode).score,
  describeTarget: (t) => `${t.kind} · ${describePlacement(t, SYMMETRY_DEG[t.kind] !== null)}`,
  describePick: (p) => describePlacement(p, true),
  noun: "shapes",
  roundLines: SHAPE_LINES,
};
