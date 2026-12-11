"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { clamp } from "@/lib/rng";
import { AnswerKey, EstimateReveal, INK } from "../estimation/ui";
import { MAX_POSITION } from "../estimation/score";
import { ANSWER_COLOR, GAP_COLOR, yoursColor } from "../marks";
import type { GameUI, GhostProps, InputProps, RevealProps, StimulusProps, TileProps } from "../types";
import { SPOT_ACCENT, spotGap, type SpotFrame, type SpotPoint, type SpotTarget } from "./logic";

const GHOST = "#FFD35B";
const CENTER = "absolute inset-0 grid place-items-center px-7";
/** The space frames are placed in. */
const BOX = "relative w-full max-w-[330px]";
const BOX_HEIGHT = "min(360px, 50dvh)";

type Size = { w: number; h: number };

/** The size of an element, kept up to date. */
function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState<Size | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/** A frame's rectangle inside the box, in px. */
function frameRect(box: Size, f: SpotFrame) {
  const fit = Math.min(box.w, box.h * f.aspect);
  const w = (fit * f.size) / 100;
  const h = w / f.aspect;
  return { left: ((box.w - w) * (f.shiftX + 1)) / 2, top: ((box.h - h) * (f.shiftY + 1)) / 2, w, h };
}

/** The box, with a frame drawn in it and children placed in frame coordinates (0–1000). */
function Framed({ frame, children, onPointer, slider, height = BOX_HEIGHT }: {
  frame: SpotFrame;
  height?: string;
  children?: (at: (p: SpotPoint) => { left: number; top: number }) => ReactNode;
  onPointer?: (p: SpotPoint) => void;
  slider?: { value: SpotPoint; onKey: (e: KeyboardEvent<HTMLDivElement>) => void; disabled: boolean };
}) {
  const [ref, box] = useSize<HTMLDivElement>();
  const rect = box ? frameRect(box, frame) : null;
  const at = (p: SpotPoint) => (rect ? { left: rect.left + (p.x / MAX_POSITION) * rect.w, top: rect.top + (p.y / MAX_POSITION) * rect.h } : { left: 0, top: 0 });

  function point(event: PointerEvent<HTMLDivElement>) {
    if (!rect || !onPointer) return;
    const r = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - r.left - rect.left) / rect.w) * MAX_POSITION;
    const y = ((event.clientY - r.top - rect.top) / rect.h) * MAX_POSITION;
    onPointer({ x: Math.round(clamp(x, 0, MAX_POSITION)), y: Math.round(clamp(y, 0, MAX_POSITION)) });
  }

  return (
    <div
      ref={ref}
      className={`${BOX} ${onPointer ? "cursor-crosshair touch-none" : ""}`}
      style={{ height }}
      {...(slider
        ? {
            role: "slider",
            tabIndex: slider.disabled ? -1 : 0,
            "aria-label": "dot position",
            "aria-valuetext": `${Math.round(slider.value.x / 10)}% across, ${Math.round(slider.value.y / 10)}% down`,
            onKeyDown: slider.onKey,
          }
        : {})}
      onPointerDown={onPointer ? (event) => {
        if (!event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        point(event);
      } : undefined}
      onPointerMove={onPointer ? (event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) point(event);
      } : undefined}
    >
      {rect ? (
        <>
          <div
            aria-hidden
            className="absolute rounded-[14px] border-[1.5px] border-ink/35 bg-ink/4"
            style={{ left: rect.left, top: rect.top, width: rect.w, height: rect.h }}
          />
          {children?.(at)}
        </>
      ) : null}
    </div>
  );
}

function Dot({ left, top, color, ring, label, below }: {
  left: number;
  top: number;
  color: string;
  /** dashed ring instead of a filled dot (the answer in the reveal) */
  ring?: boolean;
  label?: string;
  below?: boolean;
}) {
  return (
    <div aria-hidden className="pointer-events-none absolute" style={{ left, top }}>
      <span
        className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={ring ? { border: `2px dashed ${color}` } : { background: color, boxShadow: `0 0 12px ${color}88` }}
      />
      {label ? (
        <span
          className={`num absolute left-1/2 -translate-x-1/2 rounded-full px-1.5 text-[11px] whitespace-nowrap ${below ? "top-3" : "bottom-3"}`}
          style={{ color, background: "rgb(0 0 0 / 0.72)" }}
        >
          {label}
        </span>
      ) : null}
    </div>
  );
}

function Stimulus({ target }: StimulusProps<SpotTarget>) {
  return (
    <div className={CENTER}>
      <div className="flex w-full flex-col items-center gap-4">
        <Framed frame={target.shown}>{(at) => <Dot {...at(target)} color={SPOT_ACCENT} />}</Framed>
        <p className="text-[13px] ink-56">where is the dot, inside its frame?</p>
      </div>
    </div>
  );
}

function Ghost({ target, durationMs }: GhostProps<SpotTarget>) {
  return (
    <div className={CENTER} aria-hidden>
      <Framed frame={target.shown}>
        {(at) => (
          <div className="absolute" style={at(target)}>
            <span
              className="anim-ghost absolute h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full blur-[6px]"
              style={{ background: GHOST, animationDuration: `${durationMs}ms` }}
            />
          </div>
        )}
      </Framed>
    </div>
  );
}

function Input({ target, pick, setPick, disabled }: InputProps<SpotTarget, SpotPoint>) {
  function key(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 50 : 10;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step],
    };
    const move = moves[event.key];
    if (disabled || !move) return;
    event.preventDefault();
    setPick({ x: clamp(pick.x + move[0], 0, MAX_POSITION), y: clamp(pick.y + move[1], 0, MAX_POSITION) });
  }
  return (
    <div className={CENTER} style={{ animation: "fade-in 220ms var(--ease) both" }}>
      <div className="flex w-full flex-col items-center gap-4">
        <Framed
          frame={target.answer}
          onPointer={disabled ? undefined : setPick}
          slider={{ value: pick, onKey: key, disabled }}
        >
          {(at) => <Dot {...at(pick)} color={INK} />}
        </Framed>
        <p className="text-[13px] ink-72">tap or drag to put the dot back. a new frame: same place inside it.</p>
      </div>
    </div>
  );
}

function Reveal({ target, pick, score, scoreSlot }: RevealProps<SpotTarget, SpotPoint>) {
  const gap = Math.round(spotGap(target, pick) * 10) / 10;
  const mine = yoursColor(score);
  return (
    <EstimateReveal scoreSlot={scoreSlot}>
      <div className="mx-auto flex justify-center">
        <Framed frame={{ ...target.answer, shiftX: 0, shiftY: 0 }} height="min(250px, 34dvh)">
          {(at) => {
            const a = at(target);
            const b = at(pick);
            return (
              <>
                <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
                  <line x1={a.left} y1={a.top} x2={b.left} y2={b.top} stroke={GAP_COLOR} strokeWidth="2" strokeOpacity="0.8" />
                </svg>
                <Dot {...a} color={ANSWER_COLOR} ring label="answer" below={a.top < b.top} />
                <Dot {...b} color={mine} label="you" below={b.top <= a.top} />
              </>
            );
          }}
        </Framed>
      </div>
      <AnswerKey
        score={score}
        answer={`${Math.round(target.x / 10)}, ${Math.round(target.y / 10)}`}
        yours={`${Math.round(pick.x / 10)}, ${Math.round(pick.y / 10)}`}
        note={gap === 0 ? "exactly the spot" : `${gap} percentage points of frame off`}
      />
    </EstimateReveal>
  );
}

function Tile({ target, pick, score }: TileProps<SpotTarget, SpotPoint>) {
  const p = (v: number) => 8 + (v / MAX_POSITION) * 40;
  return (
    <svg className="block h-full w-full bg-black" viewBox="0 0 56 56" aria-hidden>
      <rect x="8" y="8" width="40" height="40" rx="5" fill="none" stroke={INK} strokeOpacity="0.3" />
      {pick ? <line x1={p(target.x)} y1={p(target.y)} x2={p(pick.x)} y2={p(pick.y)} stroke={GAP_COLOR} strokeOpacity="0.8" strokeWidth="1.4" /> : null}
      <circle cx={p(target.x)} cy={p(target.y)} r="3" fill="none" stroke={ANSWER_COLOR} strokeWidth="1.4" strokeDasharray="2 1.6" />
      {pick ? <circle cx={p(pick.x)} cy={p(pick.y)} r="2.6" fill={yoursColor(score)} /> : null}
    </svg>
  );
}

function Glyph({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="3" y="4" width="18" height="16" rx="3" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="15" cy="9.5" r="2.6" fill="currentColor" />
    </svg>
  );
}

export const spotUI: GameUI<SpotTarget, SpotPoint> = { Stimulus, Ghost, Input, Reveal, Tile, Glyph };
