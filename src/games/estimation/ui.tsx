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
