"use client";

import { positionPercent } from "../estimation/score";
import { EstimateComparison, EstimateReveal, INK, PositionInput } from "../estimation/ui";
import type { GameUI, GhostProps, InputProps, RevealProps, StimulusProps, TileProps } from "../types";
import { describeRod, ROD_ACCENT, type RodTarget } from "./logic";

const GHOST = "#F17680";
const CENTER = "absolute inset-0 grid place-items-center px-8";

function Rod({ pick, answer }: { pick?: number; answer?: number }) {
  return (
    <div className="relative h-14" aria-hidden>
      <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-ink/36" />
      <div className="absolute top-1/2 left-0 h-4 w-px -translate-y-1/2 bg-ink/72" />
      <div className="absolute top-1/2 right-0 h-4 w-px -translate-y-1/2 bg-ink/72" />
      {answer !== undefined ? (
        <div
          className="absolute top-1/2 h-7 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ left: describeRod(answer), background: ROD_ACCENT }}
        />
      ) : null}
      {pick !== undefined ? (
        <span
          className="absolute top-1/2 mt-2 h-2 w-2 -translate-x-1/2 rotate-45 rounded-[1px]"
          style={{ left: describeRod(pick), background: answer === undefined ? ROD_ACCENT : INK }}
        />
      ) : null}
    </div>
  );
}

function Prompt({ target }: { target: RodTarget }) {
  return (
    <p className="absolute inset-x-0 bottom-full mb-5 text-center">
      <span className="display num text-[54px]" style={{ color: ROD_ACCENT }}>{describeRod(target.position)}</span>
      <span className="mt-1 block text-[13px] ink-56">from the left end</span>
    </p>
  );
}

function Stimulus({ target }: StimulusProps<RodTarget>) {
  return (
    <div className={CENTER}>
      <div className="relative w-full max-w-[330px]">
        <Prompt target={target} />
        <div className="mx-auto" style={{ width: `${target.width}%` }}><Rod /></div>
      </div>
    </div>
  );
}

function Ghost({ target, durationMs }: GhostProps<RodTarget>) {
  return (
    <div className={CENTER} aria-hidden>
      <div className="w-full max-w-[330px]">
        <div
          className="anim-ghost mx-auto h-2 rounded-full"
          style={{ width: `${target.width}%`, background: GHOST, animationDuration: `${durationMs}ms` }}
        />
      </div>
    </div>
  );
}

function Input({ target, pick, setPick, disabled }: InputProps<RodTarget, number>) {
  return (
    <div className={CENTER}>
      <div className="relative w-full max-w-[330px]">
        <Prompt target={target} />
        <div className="relative mx-auto" style={{ width: `${target.width}%` }}>
          <Rod pick={pick} />
          <PositionInput label="mark on the rod" value={pick} onChange={setPick} disabled={disabled} className="inset-0 h-full w-full" />
        </div>
        <p className="absolute inset-x-0 top-full mt-3 text-center text-[13px] ink-72">tap or drag to place the mark.</p>
      </div>
    </div>
  );
}

function Reveal({ target, pick, scoreSlot }: RevealProps<RodTarget, number>) {
  const gap = positionPercent(Math.abs(target.position - pick));
  return (
    <EstimateReveal scoreSlot={scoreSlot}>
      <div className="mx-auto" style={{ width: `${target.width}%` }}><Rod pick={pick} answer={target.position} /></div>
      <EstimateComparison
        originalLabel="target"
        original={describeRod(target.position)}
        pick={describeRod(pick)}
        error={gap === 0 ? "exact placement" : `${gap} percentage ${gap === 1 ? "point" : "points"} off`}
      />
    </EstimateReveal>
  );
}

function Tile({ target, pick }: TileProps<RodTarget, number>) {
  return (
    <svg className="block h-full w-full" viewBox="0 0 56 56" aria-hidden>
      <path d="M6 28h44" stroke={INK} strokeOpacity="0.4" strokeWidth="2" strokeLinecap="round" />
      <path d={`M${6 + 0.044 * target.position} 19v12`} stroke={ROD_ACCENT} strokeWidth="2" strokeLinecap="round" />
      <circle cx={6 + 0.044 * pick} cy="34" r="2.3" fill={INK} />
    </svg>
  );
}

function Glyph({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M3 12h18M3 9v6m18-6v6m-13-8v10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export const rodUI: GameUI<RodTarget, number> = { Stimulus, Ghost, Input, Reveal, Tile, Glyph };
