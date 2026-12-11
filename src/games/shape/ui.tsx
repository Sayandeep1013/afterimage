"use client";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import { clamp } from "@/lib/rng";
import { sfx } from "@/lib/client/audio";
import type { GameUI, GhostProps, InputProps, RevealProps, StimulusProps, TileProps } from "../types";
import { ANSWER_COLOR } from "../marks";
import {
  AREA_ASPECT,
  SCALE_MAX,
  SCALE_MIN,
  SYMMETRY_DEG,
  describePlacement,
  logicalCentre,
  measureShape,
  normDeg,
  shapePoints,
  type Placement,
  type Pt,
  type ShapeKind,
  type ShapePick,
  type ShapeTarget,
} from "./logic";

const ACCENT = "#F5C431";
/** the second hue blended into the fill */
const ACCENT_HOT = "#FF8A3D";
const ACCENT_PALE = "#FFE6A1";
/** complement of the accent (hue 45° → 225°): the afterimage */
const GHOST = "#4C6BFF";
const INK = "#F4F3EF";

// Measuring before paint avoids a one-frame jump; on the server fall back to useEffect.
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/* ───────────────────────── stage measuring + logical ↔ pixel mapping ───────────────────────── */

type Box = { w: number; h: number };

/** Layout size of the element (transform-independent), kept fresh with a ResizeObserver. */
function useBox(): [RefObject<HTMLDivElement | null>, Box | null] {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box | null>(null);
  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      setBox((prev) => (prev && prev.w === w && prev.h === h ? prev : { w, h }));
    };
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, box];
}

/** Where the 1 × 1.4 play area sits on the stage, in px. `unit` = px per logical unit (= area width). */
type Frame = { left: number; top: number; unit: number };
type Insets = { top: number; bottom: number; side: number; /** shrink insets on short stages */ elastic: boolean };

/**
 * Stimulus, ghost and input share these, so the area sits in exactly the same place
 * across the three phases. The top clears the round counter and the engine's big
 * stimulus countdown; the bottom clears the submit button and the hint line.
 */
const PLAY_INSETS: Insets = { top: 172, bottom: 108, side: 20, elastic: true };
/** The reveal shrinks the same area into the space above the (fixed-size) score block. */
const REVEAL_INSETS: Insets = { top: 76, bottom: 268, side: 24, elastic: false };

function fitArea(box: Box, ins: Insets): Frame {
  // short stages give the chrome proportionally less room
  const k = ins.elastic ? clamp(box.h / 700, 0.6, 1) : 1;
  const top = ins.top * k;
  const bottom = ins.bottom * k;
  const availW = Math.max(40, box.w - ins.side * 2);
  const availH = Math.max(40, box.h - top - bottom);
  const unit = Math.min(availW, availH / AREA_ASPECT);
  return { left: (box.w - unit) / 2, top: top + (availH - unit * AREA_ASPECT) / 2, unit };
}

/** normalised (x, y) → stage px */
function toPx(f: Frame, x: number, y: number): Pt {
  return [f.left + x * f.unit, f.top + y * AREA_ASPECT * f.unit];
}

function placedPx(f: Frame, kind: ShapeKind, p: Placement): Pt[] {
  const [cx, cy] = toPx(f, p.x, p.y);
  return shapePoints(kind, cx, cy, p.scale * f.unit, p.rot);
}

const svgPoints = (pts: readonly Pt[]) => pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
const cssPolygon = (pts: readonly Pt[]) =>
  `polygon(${pts.map(([x, y]) => `${x.toFixed(2)}px ${y.toFixed(2)}px`).join(", ")})`;

/** A conic sweep around the shape's centre. Fixed in screen space, so symmetric turns look identical. */
const conicFill = (cx: number, cy: number) =>
  `conic-gradient(from 215deg at ${cx.toFixed(1)}px ${cy.toFixed(1)}px, ${ACCENT_PALE}, ${ACCENT} 22%, ${ACCENT_HOT} 50%, ${ACCENT} 78%, ${ACCENT_PALE})`;

/** SVG ids must be plain: strip the punctuation React puts in useId(). */
function useSvgId(prefix: string): string {
  return `${prefix}${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

/* ───────────────────────── shared pieces ───────────────────────── */

/** Faint dotted grid over the play area plus corner brackets: the positional anchor in every phase. */
function AreaGrid({ frame, strength = 1 }: { frame: Frame; strength?: number }) {
  const { left, top, unit } = frame;
  const dots = useMemo(() => {
    const out: Pt[] = [];
    const step = unit / 10;
    for (let j = 0; j <= 14; j++) for (let i = 0; i <= 10; i++) out.push([left + i * step, top + j * step]);
    return out;
  }, [left, top, unit]);
  const right = left + unit;
  const bottom = top + unit * AREA_ASPECT;
  const L = Math.min(16, unit * 0.06);
  const corners =
    `M${left} ${top + L}V${top}H${left + L}` +
    `M${right - L} ${top}H${right}V${top + L}` +
    `M${right} ${bottom - L}V${bottom}H${right - L}` +
    `M${left + L} ${bottom}H${left}V${bottom - L}`;
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
      <g fill={INK} opacity={0.14 * strength}>
        {dots.map(([x, y], k) => (
          <circle key={k} cx={x} cy={y} r={1.1} />
        ))}
      </g>
      <path d={corners} fill="none" stroke={INK} strokeOpacity={0.3 * strength} strokeWidth={1.25} strokeLinecap="round" />
    </svg>
  );
}

/** The shape body: a stage-sized layer clipped to the polygon, painted with the conic sweep. */
function ShapeFill({
  pts,
  cx,
  cy,
  opacity = 1,
  glow = false,
}: {
  pts: readonly Pt[];
  cx: number;
  cy: number;
  opacity?: number;
  glow?: boolean;
}) {
  return (
    <div
      className="pointer-events-none absolute inset-0"
      style={glow ? { filter: "drop-shadow(0 0 26px rgb(245 196 49 / 0.32))" } : undefined}
    >
      <div className="absolute inset-0" style={{ clipPath: cssPolygon(pts), background: conicFill(cx, cy), opacity }} />
    </div>
  );
}

/* ───────────────────────── stimulus ───────────────────────── */

function Stimulus({ target }: StimulusProps<ShapeTarget>) {
  const [ref, box] = useBox();
  const frame = box ? fitArea(box, PLAY_INSETS) : null;
  const [cx, cy] = frame ? toPx(frame, target.x, target.y) : ([0, 0] as Pt);
  return (
    <div ref={ref} className="absolute inset-0 bg-black">
      {frame ? (
        <>
          <AreaGrid frame={frame} />
          <div className="absolute inset-0" style={{ animation: "fade-in 160ms var(--ease) both" }}>
            <ShapeFill pts={placedPx(frame, target.kind, target)} cx={cx} cy={cy} glow />
          </div>
        </>
      ) : null}
    </div>
  );
}

/* ───────────────────────── ghost: the complementary outline blooms and fades ───────────────────────── */

function Ghost({ target, durationMs }: GhostProps<ShapeTarget>) {
  const [ref, box] = useBox();
  const frame = box ? fitArea(box, PLAY_INSETS) : null;
  return (
    <div ref={ref} className="absolute inset-0 bg-black">
      {frame ? (
        <>
          <AreaGrid frame={frame} />
          <div className="anim-ghost pointer-events-none absolute inset-0" style={{ animationDuration: `${durationMs}ms` }}>
            <svg className="absolute inset-0 h-full w-full" aria-hidden>
              <polygon
                points={svgPoints(placedPx(frame, target.kind, target))}
                fill={GHOST}
                fillOpacity={0.16}
                stroke={GHOST}
                strokeWidth={Math.max(3, target.scale * frame.unit * 0.07)}
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </>
      ) : null}
    </div>
  );
}

/* ───────────────────────── input: one-pointer zones ───────────────────────── */

type Zone = "move" | "rotate" | "scale";
type Radii = { body: number; ring: number; outer: number; canRotate: boolean };
type Drag = {
  zone: Zone;
  id: number;
  start: ShapePick;
  /** pointer position at the start (px) */
  sx: number;
  sy: number;
  /** shape centre at the start (px) */
  cx: number;
  cy: number;
  /** pointer angle around the centre at the start (rad) */
  a0: number;
  /** pointer distance from the centre at the start (px) */
  d0: number;
};

/**
 * Zones, as radii from the shape's centre (px). Body ≈ inner 70 % of the circumradius,
 * ring ≈ 70–135 %, scale ≈ 135–230 %. Minimums keep small shapes grabbable by a finger.
 * When rotation is off (circle, easy) the ring zone resizes instead.
 */
function radiiFor(rPx: number, canRotate: boolean): Radii {
  const body = Math.max(rPx * 0.7, 22);
  const ring = Math.max(rPx * 1.35, body + 26);
  const outer = Math.max(rPx * 2.3, ring + 48);
  return { body, ring, outer, canRotate };
}

function zoneAt(dist: number, r: Radii): Zone | null {
  if (dist <= r.body) return "move";
  if (dist <= r.ring) return r.canRotate ? "rotate" : "scale";
  if (dist <= r.outer) return "scale";
  return null;
}

const TICK_MS = 45;

function Input({ target, pick, setPick, mode, disabled }: InputProps<ShapeTarget, ShapePick>) {
  const [ref, box] = useBox();
  const frame = box ? fitArea(box, PLAY_INSETS) : null;
  const kind = target.kind;
  const canRotate = mode !== "easy" && SYMMETRY_DEG[kind] !== null;

  // latest values for event handlers that outlive a render
  const pickRef = useRef(pick);
  const frameRef = useRef(frame);
  useIsoLayoutEffect(() => {
    pickRef.current = pick;
    frameRef.current = frame;
  });

  const drag = useRef<Drag | null>(null);
  const lastTick = useRef(0);
  const [active, setActive] = useState<Zone | null>(null);
  const [hover, setHover] = useState<Zone | null>(null);
  const [touched, setTouched] = useState(false);

  const emit = useCallback(
    (next: ShapePick) => {
      const now = performance.now();
      if (now - lastTick.current > TICK_MS) {
        sfx.tick();
        lastTick.current = now;
      }
      pickRef.current = next;
      setPick(next);
    },
    [setPick],
  );

  const geometryOf = (f: Frame, p: ShapePick) => {
    const [cx, cy] = toPx(f, p.x, p.y);
    const rPx = p.scale * f.unit;
    return { cx, cy, rPx, radii: radiiFor(rPx, canRotate) };
  };

  const localPoint = (e: ReactPointerEvent<HTMLDivElement>): Pt => {
    const r = e.currentTarget.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled || drag.current) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const f = frameRef.current;
    const p = pickRef.current;
    if (!f || !p) return;
    const [x, y] = localPoint(e);
    const g = geometryOf(f, p);
    const dist = Math.hypot(x - g.cx, y - g.cy);
    const zone = zoneAt(dist, g.radii);
    if (!zone) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      zone,
      id: e.pointerId,
      start: p,
      sx: x,
      sy: y,
      cx: g.cx,
      cy: g.cy,
      a0: Math.atan2(y - g.cy, x - g.cx),
      d0: Math.max(dist, 12),
    };
    setActive(zone);
    setHover(zone);
    setTouched(true);
    sfx.tick();
    lastTick.current = performance.now();
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const f = frameRef.current;
    if (!f) return;
    const [x, y] = localPoint(e);
    const d = drag.current;
    if (!d) {
      // hover only drives the cursor and the affordance highlight
      if (e.pointerType === "touch" || disabled) return;
      const p = pickRef.current;
      if (!p) return;
      const g = geometryOf(f, p);
      setHover(zoneAt(Math.hypot(x - g.cx, y - g.cy), g.radii));
      return;
    }
    if (e.pointerId !== d.id) return;
    const s = d.start;
    let next: ShapePick;
    if (d.zone === "move") {
      next = {
        ...s,
        x: clamp(s.x + (x - d.sx) / f.unit, 0, 1),
        y: clamp(s.y + (y - d.sy) / (f.unit * AREA_ASPECT), 0, 1),
      };
    } else if (d.zone === "rotate") {
      const turned = ((Math.atan2(y - d.cy, x - d.cx) - d.a0) * 180) / Math.PI;
      next = { ...s, rot: normDeg(s.rot + turned) };
    } else {
      const dist = Math.max(1, Math.hypot(x - d.cx, y - d.cy));
      next = { ...s, scale: clamp((s.scale * dist) / d.d0, SCALE_MIN, SCALE_MAX) };
    }
    emit(next);
  };

  const endDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    setActive(null);
    if (e.pointerType === "touch") setHover(null);
  };

  // keyboard: arrows move, [ ] rotate, - = resize (shift for bigger steps)
  useEffect(() => {
    if (disabled) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const p = pickRef.current;
      if (!p) return;
      const big = e.shiftKey;
      const step = big ? 0.05 : 0.01; // logical units, both axes
      const turn = big ? 15 : 3;
      const grow = big ? 1.12 : 1.03;
      let next: ShapePick | null = null;
      switch (e.key) {
        case "ArrowLeft":
          next = { ...p, x: clamp(p.x - step, 0, 1) };
          break;
        case "ArrowRight":
          next = { ...p, x: clamp(p.x + step, 0, 1) };
          break;
        case "ArrowUp":
          next = { ...p, y: clamp(p.y - step / AREA_ASPECT, 0, 1) };
          break;
        case "ArrowDown":
          next = { ...p, y: clamp(p.y + step / AREA_ASPECT, 0, 1) };
          break;
        case "[":
        case "{":
          if (canRotate) next = { ...p, rot: normDeg(p.rot - turn) };
          break;
        case "]":
        case "}":
          if (canRotate) next = { ...p, rot: normDeg(p.rot + turn) };
          break;
        case "-":
        case "_":
          next = { ...p, scale: clamp(p.scale / grow, SCALE_MIN, SCALE_MAX) };
          break;
        case "=":
        case "+":
          next = { ...p, scale: clamp(p.scale * grow, SCALE_MIN, SCALE_MAX) };
          break;
      }
      if (!next) return;
      e.preventDefault();
      setTouched(true);
      emit(next);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [disabled, canRotate, emit]);

  const shown = active ?? hover;
  const cursor = disabled
    ? "default"
    : active === "rotate"
      ? "grabbing"
      : shown === "move"
        ? "move"
        : shown === "rotate"
          ? "grab"
          : shown === "scale"
            ? "nwse-resize"
            : "default";

  const g = frame && pick ? geometryOf(frame, pick) : null;
  const hint = canRotate
    ? "drag the body to move · the ring to rotate · outside to resize"
    : "drag the body to move · outside to resize";

  return (
    <div
      ref={ref}
      className="no-touch-scroll absolute inset-0 bg-black"
      style={{ cursor }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
      onPointerLeave={() => {
        if (!drag.current) setHover(null);
      }}
    >
      <p className="sr-only">
        rebuild the shape. drag it to move it, drag the ring around it to rotate, drag further out to resize. keyboard:
        arrow keys move, square brackets rotate, minus and equals resize, enter locks it in.
      </p>
      {frame && g && pick ? (
        <>
          <AreaGrid frame={frame} />
          <div className="absolute inset-0" style={{ animation: "fade-in 240ms var(--ease) both" }}>
            <ShapeFill pts={placedPx(frame, kind, pick)} cx={g.cx} cy={g.cy} />
            <Affordances
              cx={g.cx}
              cy={g.cy}
              rPx={g.rPx}
              radii={g.radii}
              rot={pick.rot}
              zone={disabled ? null : shown}
              dragging={active !== null}
            />
          </div>
        </>
      ) : null}

      <div className="pointer-events-none absolute right-[104px] bottom-9 left-6 text-[12px] leading-snug" style={{ color: INK }}>
        <span
          className="absolute bottom-0 left-0"
          style={{ opacity: touched ? 0 : 0.56, transition: "opacity 480ms var(--ease)" }}
        >
          {hint}
        </span>
        {pick ? (
          <span
            className="num absolute bottom-0 left-0 whitespace-nowrap"
            style={{ opacity: touched ? 0.56 : 0, transition: "opacity 480ms var(--ease)" }}
          >
            {describePlacement(pick, canRotate)}
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** Subtle zone hints: a dashed rotate ring with a handle dot, a resize handle, and a centre mark while moving. */
function Affordances({
  cx,
  cy,
  rPx,
  radii,
  rot,
  zone,
  dragging,
}: {
  cx: number;
  cy: number;
  rPx: number;
  radii: Radii;
  rot: number;
  zone: Zone | null;
  dragging: boolean;
}) {
  const idle = { color: INK, opacity: 0.3 };
  const hot = { color: ACCENT, opacity: 0.95 };
  const ringStyle = zone === "rotate" ? hot : idle;
  const scaleStyle = zone === "scale" ? hot : idle;

  // rotate ring: in the middle of the rotate zone, just outside the shape
  const ringR = (Math.max(rPx, radii.body) + radii.ring) / 2;
  const handleA = ((rot - 90) * Math.PI) / 180; // points "up" at rot 0
  const hx = cx + ringR * Math.cos(handleA);
  const hy = cy + ringR * Math.sin(handleA);

  // resize handle: at 45° (bottom-right), just inside the scale zone
  const scaleD = radii.canRotate ? radii.ring + 22 : Math.max(rPx, radii.body) + 18;
  const sx = cx + scaleD * Math.SQRT1_2;
  const sy = cy + scaleD * Math.SQRT1_2;

  const fade = "opacity 240ms var(--ease), stroke 240ms var(--ease), fill 240ms var(--ease)";
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
      {radii.canRotate ? (
        <g style={{ transition: fade }} opacity={ringStyle.opacity}>
          <circle
            cx={cx}
            cy={cy}
            r={ringR}
            fill="none"
            stroke={ringStyle.color}
            strokeWidth={1.25}
            strokeDasharray="2 6"
            strokeLinecap="round"
          />
          <circle cx={hx} cy={hy} r={zone === "rotate" ? 6 : 4.5} fill={ringStyle.color} />
        </g>
      ) : null}

      {zone === "scale" ? (
        <circle
          cx={cx}
          cy={cy}
          r={radii.outer}
          fill="none"
          stroke={ACCENT}
          strokeOpacity={dragging ? 0.28 : 0.16}
          strokeWidth={1}
          strokeDasharray="1 7"
          strokeLinecap="round"
        />
      ) : null}
      <path
        transform={`translate(${sx.toFixed(2)} ${sy.toFixed(2)})`}
        d="M-5 -5L5 5M-5 -5h4M-5 -5v4M5 5h-4M5 5v-4"
        fill="none"
        stroke={scaleStyle.color}
        opacity={scaleStyle.opacity}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ transition: fade }}
      />

      {zone === "move" && dragging ? (
        <path
          transform={`translate(${cx.toFixed(2)} ${cy.toFixed(2)})`}
          d="M-7 0H7M0 -7V7"
          stroke="#0a0a0a"
          strokeOpacity={0.55}
          strokeWidth={1.5}
          strokeLinecap="round"
        />
      ) : null}
    </svg>
  );
}

/* ───────────────────────── reveal: the original as a dashed outline over yours ───────────────────────── */

function Reveal({ target, pick, mode, scoreSlot }: RevealProps<ShapeTarget, ShapePick>) {
  const [ref, box] = useBox();
  const frame = box ? fitArea(box, REVEAL_INSETS) : null;
  const metrics = useMemo(() => (pick ? measureShape(target, pick, mode) : null), [target, pick, mode]);

  const pickPts = frame && pick ? placedPx(frame, target.kind, pick) : null;
  const [pcx, pcy] = frame && pick ? toPx(frame, pick.x, pick.y) : ([0, 0] as Pt);
  const targetPts = frame ? svgPoints(placedPx(frame, target.kind, target)) : "";

  const summary = metrics
    ? `overlap ${Math.round(metrics.iou * 100)}%${metrics.rotationCounts ? ` · off by ${Math.round(metrics.rotErr)}°` : ""}`
    : "";

  return (
    <div ref={ref} className="absolute inset-0 bg-black" style={{ color: INK }}>
      {frame ? (
        <>
          <AreaGrid frame={frame} strength={0.8} />
          {pickPts ? (
            <div className="absolute inset-0" style={{ animation: "fade-in 240ms var(--ease) both" }}>
              <ShapeFill pts={pickPts} cx={pcx} cy={pcy} opacity={0.5} />
            </div>
          ) : null}
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden
            style={{ animation: "fade-in 360ms var(--ease) 260ms both" }}
          >
            {/* a dark halo keeps the dashes legible where they cross your shape */}
            <polygon points={targetPts} fill="none" stroke="#000" strokeOpacity={0.55} strokeWidth={4.5} strokeLinejoin="round" />
            <polygon
              points={targetPts}
              fill="none"
              stroke={ANSWER_COLOR}
              strokeWidth={2.2}
              strokeDasharray="7 5"
              strokeLinejoin="round"
            />
          </svg>
        </>
      ) : null}

      <div className="absolute right-6 bottom-[96px] left-6">{scoreSlot}</div>
      <p className="absolute bottom-9 left-6 text-[12px] leading-tight">
        <span style={{ opacity: 0.6 }}>{target.kind} · </span>
        <span style={{ color: ANSWER_COLOR }}>dashed green is the answer</span>
        <span style={{ opacity: 0.6 }}> · filled is yours</span>
        <br />
        <span className="num">{summary}</span>
      </p>
    </div>
  );
}

/* ───────────────────────── tile: the reveal in miniature, cropped to both shapes ───────────────────────── */

function Tile({ target, pick, size }: TileProps<ShapeTarget, ShapePick>) {
  const gid = useSvgId("shape-tile-");
  const [tx, ty] = logicalCentre(target);
  const tPts = shapePoints(target.kind, tx, ty, target.scale, target.rot);
  let pPts: Pt[] | null = null;
  if (pick) {
    const [px, py] = logicalCentre(pick);
    pPts = shapePoints(target.kind, px, py, pick.scale, pick.rot);
  }

  // a square view around both shapes, with some air
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of pPts ? [...tPts, ...pPts] : tPts) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const side = Math.max(maxX - minX, maxY - minY) * 1.3 + 0.02;
  const vx = (minX + maxX) / 2 - side / 2;
  const vy = (minY + maxY) / 2 - side / 2;
  const onePx = side / Math.max(24, size); // one tile pixel in view units

  return (
    <svg className="block h-full w-full" viewBox={`${vx} ${vy} ${side} ${side}`} aria-hidden>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={ACCENT_PALE} />
          <stop offset="0.45" stopColor={ACCENT} />
          <stop offset="1" stopColor={ACCENT_HOT} />
        </linearGradient>
      </defs>
      {pPts ? <polygon points={svgPoints(pPts)} fill={`url(#${gid})`} fillOpacity={0.6} /> : null}
      <polygon
        points={svgPoints(tPts)}
        fill="none"
        stroke={ANSWER_COLOR}
        strokeWidth={1.4 * onePx}
        strokeDasharray={`${3 * onePx} ${2.4 * onePx}`}
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** a square turned inside a circle, with a handle dot on the rim */
function Glyph({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9.25" stroke="currentColor" strokeWidth="1.75" />
      <rect x="7.4" y="7.4" width="9.2" height="9.2" rx="1" fill="currentColor" transform="rotate(22 12 12)" />
      <circle cx="15.47" cy="3.42" r="2.1" fill="currentColor" />
    </svg>
  );
}

export const shapeUI: GameUI<ShapeTarget, ShapePick> = {
  Stimulus,
  Ghost,
  Input,
  Reveal,
  Tile,
  Glyph,
};
