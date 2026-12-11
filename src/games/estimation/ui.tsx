"use client";

import type { ReactNode } from "react";
import { MAX_POSITION } from "./score";
import { ANSWER_COLOR, MISS_COLOR, isHit, yoursColor } from "../marks";

export const INK = "var(--color-ink)";

export function PositionInput({
  label, value, onChange, disabled, className,
}: {
  label: string;
  value: number;
  onChange: (position: number) => void;
  disabled: boolean;
  className: string;
}) {
  return (
    <input
      type="range"
      aria-label={label}
      min={0}
      max={MAX_POSITION}
      step={1}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
      className={`split-slider absolute m-0 cursor-ew-resize appearance-none bg-transparent focus-visible:-outline-offset-2 ${className}`}
    />
  );
}

export function EstimateReveal({ children, scoreSlot }: { children: ReactNode; scoreSlot: ReactNode }) {
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-5 px-6 pb-16">
      <div className="anim-tile mx-auto w-full max-w-[320px]">{children}</div>
      <div>{scoreSlot}</div>
    </div>
  );
}

/** A key under a reveal: which mark is the answer and which is yours, with values. */
export function Legend({ items, note, noteColor }: {
  items: { swatch: ReactNode; label: string; value: string; color?: string }[];
  note?: string;
  /** colour of the note (the size of the miss), usually your mark's verdict colour */
  noteColor?: string;
}) {
  return (
    <div className="mt-3">
      <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-[13px]">
        {items.map((item) => (
          <span key={item.label} className="inline-flex items-center gap-2">
            {item.swatch}
            <span style={{ color: item.color }} className={item.color ? undefined : "ink-72"}>{item.label}</span>{" "}
            <span className="num">{item.value}</span>
          </span>
        ))}
      </div>
      {note ? <p className="num mt-1.5 text-[12.5px]" style={{ color: noteColor, opacity: noteColor ? 1 : 0.56 }}>{note}</p> : null}
    </div>
  );
}

/** The standard two-entry key: a dashed green answer and your solid mark in its verdict colour. */
export function AnswerKey({ answer, yours, score, note, vertical, answerLabel = "answer" }: {
  answer: string;
  yours: string;
  score: number;
  note?: string;
  vertical?: boolean;
  answerLabel?: string;
}) {
  const mine = yoursColor(score);
  return (
    <Legend
      items={[
        { swatch: <LineSwatch color={ANSWER_COLOR} dashed vertical={vertical} />, label: answerLabel, value: answer, color: ANSWER_COLOR },
        { swatch: <LineSwatch color={mine} vertical={vertical} />, label: "you", value: yours, color: mine },
      ]}
      note={note}
      noteColor={isHit(score) ? ANSWER_COLOR : MISS_COLOR}
    />
  );
}

/** A short line sample for a legend: solid or dashed, in the mark's colour. */
export function LineSwatch({ color, dashed, vertical }: { color: string; dashed?: boolean; vertical?: boolean }) {
  return vertical ? (
    <svg width="6" height="14" viewBox="0 0 6 14" aria-hidden>
      <path d="M3 1v12" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeDasharray={dashed ? "2 2.5" : undefined} />
    </svg>
  ) : (
    <svg width="20" height="6" viewBox="0 0 20 6" aria-hidden>
      <path d="M1 3h18" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeDasharray={dashed ? "3 3" : undefined} />
    </svg>
  );
}

/** A word on a dark chip, so labels stay legible over lines and fills. */
export function MarkTag({ children, color }: { children: ReactNode; color: string }) {
  return (
    <span
      className="num inline-flex items-center rounded-full px-1.5 py-[1px] text-[11px] leading-[1.35] whitespace-nowrap"
      style={{ color, background: "rgb(0 0 0 / 0.72)", boxShadow: `0 0 0 1px ${color}55` }}
    >
      {children}
    </span>
  );
}

export function EstimateComparison({ originalLabel = "answer", original, pick, error, score }: {
  originalLabel?: string;
  original: string;
  pick: string;
  error: string;
  score: number;
}) {
  const mine = yoursColor(score);
  return (
    <div className="mt-3">
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
        <span><span style={{ color: ANSWER_COLOR }}>{originalLabel}</span> <span className="num">{original}</span></span>
        <span><span style={{ color: mine }}>you</span> <span className="num">{pick}</span></span>
      </div>
      <p className="num mt-1 text-[12.5px]" style={{ color: mine }}>{error}</p>
    </div>
  );
}
