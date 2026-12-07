"use client";

import type { ReactNode } from "react";
import { MAX_POSITION } from "./score";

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
export function Legend({ items, note }: {
  items: { swatch: ReactNode; label: string; value: string }[];
  note?: string;
}) {
  return (
    <div className="mt-3">
      <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-[13px]">
        {items.map((item) => (
          <span key={item.label} className="inline-flex items-center gap-2">
            {item.swatch}
            <span className="ink-72">{item.label}</span> <span className="num">{item.value}</span>
          </span>
        ))}
      </div>
      {note ? <p className="num mt-1.5 text-[12px] ink-56">{note}</p> : null}
    </div>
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

export function EstimateComparison({ originalLabel, original, pick, error }: {
  originalLabel: string;
  original: string;
  pick: string;
  error: string;
}) {
  return (
    <div className="mt-3">
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
        <span><span className="ink-56">{originalLabel}</span> <span className="num">{original}</span></span>
        <span><span className="ink-56">yours</span> <span className="num">{pick}</span></span>
      </div>
      <p className="num mt-1 text-[12px] ink-56">{error}</p>
    </div>
  );
}
