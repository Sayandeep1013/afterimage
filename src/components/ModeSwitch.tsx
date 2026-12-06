"use client";
import type { Mode } from "@/games/types";
import { sfx } from "@/lib/client/audio";

/** Segmented mode picker. The active segment is a sliding ink pill. */
export function ModeSwitch({
  modes,
  value,
  onChange,
  hint,
}: {
  modes: readonly Mode[];
  value: Mode;
  onChange: (m: Mode) => void;
  hint?: string;
}) {
  const idx = Math.max(0, modes.indexOf(value));
  return (
    <div className="flex flex-col gap-2.5">
      <div
        role="radiogroup"
        aria-label="difficulty"
        className="relative grid h-9 w-full max-w-[280px] rounded-full bg-ink/8 p-1"
        style={{ gridTemplateColumns: `repeat(${modes.length}, 1fr)` }}
      >
        <span
          aria-hidden
          className="absolute top-1 bottom-1 left-1 rounded-full bg-ink transition-transform duration-[360ms] ease-[var(--ease-pop)]"
          style={{
            width: `calc((100% - 8px) / ${modes.length})`,
            transform: `translateX(${idx * 100}%)`,
          }}
        />
        {modes.map((m) => (
          <button
            key={m}
            role="radio"
            aria-checked={m === value}
            onClick={() => {
              if (m !== value) sfx.tap();
              onChange(m);
            }}
            className={`relative z-10 text-[13px] transition-colors duration-200 ${m === value ? "text-black" : "ink-56 hover:text-ink"}`}
          >
            {m}
          </button>
        ))}
      </div>
      {hint ? (
        <p key={value} className="anim-fade text-[13px] ink-56">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
