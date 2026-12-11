"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { clamp } from "@/lib/rng";
import { AnswerKey, EstimateReveal, INK } from "../estimation/ui";
import { ANSWER_COLOR, yoursColor } from "../marks";
import type { GameUI, GhostProps, InputProps, RevealProps, StimulusProps, TileProps } from "../types";
import { MAX_SIZE, MIN_SIZE, SIZE_ACCENT, type Centre, type SizePick, type SizeShape, type SizeTarget } from "./logic";

const GHOST = "#A4FF9B";
const CENTER = "absolute inset-0 grid place-items-center px-7";
/** The square play area. Sizes are thousandths of its side. */
const AREA = "relative aspect-square w-full max-w-[min(330px,48dvh)]";

function useSide() {
  const ref = useRef<HTMLDivElement>(null);
  const [side, setSide] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setSide(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, side] as const;
}

/** A shape `size` thousandths across, centred at `at`, positioned in % of the area. */
function Shape({ shape, size, at, style }: { shape: SizeShape; size: number; at: Centre; style: CSSProperties }) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
      style={{
        left: `${at.x / 10}%`,
        top: `${at.y / 10}%`,
        width: `${size / 10}%`,
        height: `${size / 10}%`,
        borderRadius: shape === "circle" ? "9999px" : "8%",
        ...style,
      }}
    />
  );
}

function Stimulus({ target }: StimulusProps<SizeTarget>) {
  return (
    <div className={CENTER}>
      <div className="flex w-full flex-col items-center gap-4">
        <div className={AREA}>
          <Shape shape={target.shape} size={target.size} at={target.shown} style={{ background: SIZE_ACCENT, boxShadow: `0 0 24px ${SIZE_ACCENT}55` }} />
        </div>
        <p className="text-[13px] ink-56">remember how big it is.</p>
      </div>
    </div>
  );
}

function Ghost({ target, durationMs }: GhostProps<SizeTarget>) {
  return (
    <div className={CENTER} aria-hidden>
      <div className={AREA}>
        <Shape
          shape={target.shape}
          size={target.size}
          at={target.shown}
          style={{ border: `3px solid ${GHOST}`, animation: `ghost-bloom ${durationMs}ms var(--ease) both`, filter: "blur(2px)" }}
        />
      </div>
    </div>
  );
}

function Input({ target, pick, setPick, disabled }: InputProps<SizeTarget, SizePick>) {
  const [ref, side] = useSide();

  function point(event: PointerEvent<HTMLDivElement>) {
    if (!side) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const dx = event.clientX - rect.left - (target.answer.x / 1000) * side;
    const dy = event.clientY - rect.top - (target.answer.y / 1000) * side;
    // circles grow with the distance from the centre; squares with the larger offset, so an edge or a corner both work
    const half = target.shape === "circle" ? Math.hypot(dx, dy) : Math.max(Math.abs(dx), Math.abs(dy));
    setPick({ size: Math.round(clamp((2 * half * 1000) / side, MIN_SIZE, MAX_SIZE)) });
  }

  function key(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 25 : 5;
    const byKey: Record<string, number> = {
      ArrowUp: pick.size + step, ArrowRight: pick.size + step,
      ArrowDown: pick.size - step, ArrowLeft: pick.size - step,
    };
    const next = byKey[event.key];
    if (disabled || typeof next !== "number") return;
    event.preventDefault();
    setPick({ size: clamp(next, MIN_SIZE, MAX_SIZE) });
  }

  return (
    <div className={CENTER} style={{ animation: "fade-in 220ms var(--ease) both" }}>
      <div className="flex w-full flex-col items-center gap-4">
        <div
          ref={ref}
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label={`${target.shape} size`}
          aria-valuemin={MIN_SIZE}
          aria-valuemax={MAX_SIZE}
          aria-valuenow={pick.size}
          aria-valuetext={`${(pick.size / 10).toFixed(1)} percent of the area`}
          onKeyDown={key}
          onPointerDown={(event) => {
            if (disabled || !event.isPrimary || event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            point(event);
          }}
          onPointerMove={(event) => {
            if (!disabled && event.currentTarget.hasPointerCapture(event.pointerId)) point(event);
          }}
          className={`${AREA} cursor-nwse-resize touch-none rounded-[18px] bg-ink/4`}
        >
          <Shape shape={target.shape} size={pick.size} at={target.answer} style={{ background: "rgb(244 243 239 / 0.14)", border: `2px solid ${INK}` }} />
          {/* the fixed centre you drag out from */}
          <span
            aria-hidden
            className="pointer-events-none absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink"
            style={{ left: `${target.answer.x / 10}%`, top: `${target.answer.y / 10}%` }}
          />
        </div>
        <p className="text-[13px] ink-72">drag out from the dot to set the size, or use the arrow keys.</p>
      </div>
    </div>
  );
}

function Reveal({ target, pick, score, scoreSlot }: RevealProps<SizeTarget, SizePick>) {
  const mine = yoursColor(score);
  const ratio = pick.size / target.size;
  const pct = Math.round(Math.abs(ratio - 1) * 100);
  const middle = { x: 500, y: 500 };
  return (
    <EstimateReveal scoreSlot={scoreSlot}>
      <div className="mx-auto aspect-square w-full max-w-[min(240px,34dvh)]">
        <div className="relative h-full w-full">
          <Shape shape={target.shape} size={pick.size} at={middle} style={{ background: `${mine}22`, border: `2.5px solid ${mine}` }} />
          <Shape shape={target.shape} size={target.size} at={middle} style={{ border: `2.5px dashed ${ANSWER_COLOR}` }} />
        </div>
      </div>
      <AnswerKey
        score={score}
        answer={`${(target.size / 10).toFixed(1)}%`}
        yours={`${(pick.size / 10).toFixed(1)}%`}
        note={pct === 0 ? "exactly the size" : `${pct}% too ${ratio > 1 ? "big" : "small"}`}
      />
    </EstimateReveal>
  );
}

function Tile({ target, pick, score }: TileProps<SizeTarget, SizePick>) {
  const scale = 40 / Math.max(target.size, pick?.size ?? 0);
  const shape = (size: number, props: { fill: string; stroke: string; strokeWidth: number; strokeDasharray?: string }) => {
    const s = size * scale;
    return target.shape === "circle"
      ? <circle cx="28" cy="28" r={s / 2} {...props} />
      : <rect x={28 - s / 2} y={28 - s / 2} width={s} height={s} rx={s * 0.08} {...props} />;
  };
  return (
    <svg className="block h-full w-full bg-black" viewBox="0 0 56 56" aria-hidden>
      {pick ? shape(pick.size, { fill: "none", stroke: yoursColor(score), strokeWidth: 1.8 }) : null}
      {shape(target.size, { fill: "none", stroke: ANSWER_COLOR, strokeWidth: 1.6, strokeDasharray: "3 2.4" })}
    </svg>
  );
}

function Glyph({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" strokeDasharray="3 2.6" />
      <circle cx="12" cy="12" r="5" fill="currentColor" />
    </svg>
  );
}

export const sizeUI: GameUI<SizeTarget, SizePick> = { Stimulus, Ghost, Input, Reveal, Tile, Glyph };
