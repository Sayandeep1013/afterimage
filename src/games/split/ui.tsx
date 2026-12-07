"use client";

import type { GameUI, GhostProps, InputProps, RevealProps, StimulusProps, TileProps } from "../types";
import { SPLIT_ACCENT, type SplitPick } from "./logic";

const GHOST = "#79FFBF";

function Track({ percent, color = SPLIT_ACCENT }: { percent: number; color?: string }) {
  return (
    <div aria-hidden className="relative h-full overflow-hidden rounded-full bg-ink/12">
      <div className="h-full" style={{ width: `${percent}%`, background: color }} />
    </div>
  );
}

function Stimulus({ target }: StimulusProps<SplitPick>) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 px-8">
      <div className="h-14 w-full max-w-[320px]" style={{ filter: `drop-shadow(0 0 12px ${SPLIT_ACCENT}55)` }}>
        <Track percent={target.percent} />
      </div>
      <p className="text-[13px] ink-56">remember how much is lit.</p>
    </div>
  );
}

function Ghost({ durationMs }: GhostProps<SplitPick>) {
  return (
    <div aria-hidden className="absolute inset-0 flex items-center justify-center px-8">
      <div className="anim-ghost h-14 w-full max-w-[320px] rounded-full" style={{ background: GHOST, animationDuration: `${durationMs}ms` }} />
    </div>
  );
}

function Input({ pick, setPick, disabled, mode }: InputProps<SplitPick, SplitPick>) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center px-8">
      <div className="grid w-full max-w-[320px] gap-4">
        <label htmlFor="split-percent" className="flex justify-between text-[15px]">
          <span>rebuild the split.</span>
          {mode === "easy" ? <span aria-hidden className="num ink-72">{pick.percent}%</span> : null}
        </label>
        <div className="relative h-14 overflow-hidden rounded-full">
          {/* yours is white, as in the reveal; the accent is reserved for the original */}
          <Track percent={pick.percent} color="var(--color-ink)" />
          <input
            id="split-percent"
            className="split-slider absolute inset-0 h-full w-full cursor-ew-resize appearance-none bg-transparent focus-visible:-outline-offset-2"
            type="range"
            min={0}
            max={100}
            step={1}
            value={pick.percent}
            disabled={disabled}
            aria-valuetext={`${pick.percent} percent lit`}
            onChange={(event) => setPick({ percent: event.currentTarget.valueAsNumber })}
          />
        </div>
        <p className="text-[13px] ink-56">drag the slider or use the arrow keys.</p>
      </div>
    </div>
  );
}

function Reveal({ target, pick, scoreSlot }: RevealProps<SplitPick, SplitPick>) {
  const difference = Math.abs(target.percent - pick.percent);
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-8 px-6 pb-20">
      <div className="anim-tile mx-auto grid w-full max-w-[320px] gap-3">
        <div className="flex justify-between text-[13px]"><span className="ink-56">original</span><span className="num">{target.percent}%</span></div>
        <div className="h-8"><Track percent={target.percent} /></div>
        <div className="flex justify-between text-[13px]"><span className="ink-56">yours</span><span className="num">{pick.percent}%</span></div>
        <div className="h-8"><Track percent={pick.percent} color="var(--color-ink)" /></div>
        <p className="num text-[12px] ink-56">{difference === 0 ? "exact split" : `${difference} percentage ${difference === 1 ? "point" : "points"} off`}</p>
      </div>
      <div>{scoreSlot}</div>
    </div>
  );
}

function Tile({ target, pick }: TileProps<SplitPick, SplitPick>) {
  return (
    <div className="flex h-full flex-col justify-center gap-[9%] bg-black px-[12%]" aria-hidden>
      <div className="h-1/5"><Track percent={target.percent} /></div>
      {pick ? <div className="h-1/5"><Track percent={pick.percent} color="var(--color-ink)" /></div> : null}
    </div>
  );
}

function Glyph({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="2" y="7" width="20" height="10" rx="5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 7v10H7A5 5 0 0 1 7 7Z" fill="currentColor" />
    </svg>
  );
}

export const splitUI: GameUI<SplitPick, SplitPick> = { Stimulus, Ghost, Input, Reveal, Tile, Glyph };
