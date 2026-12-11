"use client";

import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { clamp } from "@/lib/rng";
import { AnswerKey } from "../estimation/ui";
import { ANSWER_COLOR, GAP_COLOR, answerDash, yoursColor } from "../marks";
import type { GameUI, GhostProps, InputProps, RevealProps, StimulusProps, TileProps } from "../types";
import { SPLIT_ACCENT, type BarView, type SplitPick, type SplitTarget } from "./logic";

const GHOST = "#79FFBF";
/** The box every bar is placed in. Upright bars use its height. */
const BOX = "relative w-full max-w-[320px]";
const UPRIGHT_HEIGHT = "min(300px, 44dvh)";

/** The lit share of a bar, anchored at the start (left / bottom) or the far end (right / top). */
function Fill({ percent, color, view }: { percent: number; color: string; view: Pick<BarView, "vertical" | "fromEnd"> }) {
  const style: CSSProperties = view.vertical
    ? { left: 0, right: 0, height: `${percent}%`, ...(view.fromEnd ? { top: 0 } : { bottom: 0 }) }
    : { top: 0, bottom: 0, width: `${percent}%`, ...(view.fromEnd ? { right: 0 } : { left: 0 }) };
  return <div aria-hidden className="absolute" style={{ ...style, background: color }} />;
}

/** Position and size of a bar inside its box. */
function barStyle(view: BarView): CSSProperties {
  const along = `${((100 - view.size) * (view.shift + 1)) / 2}%`;
  if (view.vertical) {
    return {
      position: "absolute",
      height: `${view.size}%`,
      top: along,
      width: view.thickness,
      left: `calc(${((view.shift + 1) / 2) * 100}% - ${((view.shift + 1) / 2) * view.thickness}px)`,
    };
  }
  return { position: "relative", width: `${view.size}%`, marginLeft: along, height: view.thickness };
}

/** A bar placed per its view; children go inside the rounded track. */
function PlacedBar({ view, children, glow }: { view: BarView; children: ReactNode; glow?: boolean }) {
  const track = (
    <div
      className="overflow-hidden rounded-full bg-ink/12"
      style={{ ...barStyle(view), filter: glow ? `drop-shadow(0 0 12px ${SPLIT_ACCENT}55)` : undefined }}
    >
      {children}
    </div>
  );
  return view.vertical ? <div className={BOX} style={{ height: UPRIGHT_HEIGHT }}>{track}</div> : <div className={BOX}>{track}</div>;
}

function Stimulus({ target }: StimulusProps<SplitTarget>) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 px-8">
      <PlacedBar view={target.shown} glow>
        <Fill percent={target.percent} color={SPLIT_ACCENT} view={target.shown} />
      </PlacedBar>
      <p className="text-[13px] ink-56">remember what share is lit.</p>
    </div>
  );
}

function Ghost({ target, durationMs }: GhostProps<SplitTarget>) {
  return (
    <div aria-hidden className="absolute inset-0 flex items-center justify-center px-8">
      <PlacedBar view={target.shown}>
        <div className="anim-ghost h-full w-full" style={{ background: GHOST, animationDuration: `${durationMs}ms` }} />
      </PlacedBar>
    </div>
  );
}

function directionWord(view: BarView): string {
  if (view.vertical) return view.fromEnd ? "this bar fills from the top." : "this bar fills from the bottom.";
  return view.fromEnd ? "this bar fills from the right." : "this bar fills from the left.";
}

function Input({ target, pick, setPick, disabled, mode }: InputProps<SplitTarget, SplitPick>) {
  const view = target.answer;
  const bar = useRef<HTMLDivElement>(null);

  function place(clientX: number, clientY: number) {
    const rect = bar.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    let share = view.vertical ? (rect.bottom - clientY) / rect.height : (clientX - rect.left) / rect.width;
    if (view.fromEnd) share = 1 - share;
    setPick({ percent: Math.round(clamp(share, 0, 1) * 100) });
  }

  function onPointer(event: PointerEvent<HTMLDivElement>, starting: boolean) {
    if (disabled) return;
    if (starting) {
      if (!event.isPrimary || event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
    } else if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
      return;
    }
    place(event.clientX, event.clientY);
  }

  function key(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 10 : 1;
    const byKey: Record<string, number> = {
      ArrowRight: pick.percent + step, ArrowUp: pick.percent + step,
      ArrowLeft: pick.percent - step, ArrowDown: pick.percent - step,
      Home: 0, End: 100,
    };
    const next = byKey[event.key];
    if (disabled || typeof next !== "number") return;
    event.preventDefault();
    setPick({ percent: clamp(next, 0, 100) });
  }

  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 px-8">
      <div className="flex w-full max-w-[320px] justify-between text-[15px]">
        <span>rebuild the split.</span>
        {mode === "easy" ? <span aria-hidden className="num ink-72">{pick.percent}%</span> : null}
      </div>
      <PlacedBar view={view}>
        <div
          ref={bar}
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label="lit share of the bar"
          aria-orientation={view.vertical ? "vertical" : "horizontal"}
          aria-disabled={disabled}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pick.percent}
          aria-valuetext={`${pick.percent} percent lit`}
          onKeyDown={key}
          onPointerDown={(event) => onPointer(event, true)}
          onPointerMove={(event) => onPointer(event, false)}
          className={`absolute inset-0 touch-none ${view.vertical ? "cursor-ns-resize" : "cursor-ew-resize"} focus-visible:-outline-offset-2`}
        >
          {/* yours is white while you answer */}
          <Fill percent={pick.percent} color="var(--color-ink)" view={view} />
        </div>
      </PlacedBar>
      <p className="w-full max-w-[320px] text-[13px] ink-56">
        {directionWord(view)} drag on it or use the arrow keys.
      </p>
    </div>
  );
}

/** A plain horizontal bar for the reveal, where both are drawn at the same size. */
function Track({ percent, color, children }: { percent: number; color: string; children?: ReactNode }) {
  return (
    <div aria-hidden className="relative h-full overflow-hidden rounded-full bg-ink/12">
      <div className="h-full" style={{ width: `${percent}%`, background: color }} />
      {children}
    </div>
  );
}

function Reveal({ target, pick, score, scoreSlot }: RevealProps<SplitTarget, SplitPick>) {
  const difference = Math.abs(target.percent - pick.percent);
  const mine = yoursColor(score);
  const lo = Math.min(target.percent, pick.percent);
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-8 px-6 pb-20">
      <div className="anim-tile mx-auto grid w-full max-w-[320px] gap-3">
        <p className="text-[12px] ink-56">both bars at the same size</p>
        <div className="flex justify-between text-[13px]"><span style={{ color: ANSWER_COLOR }}>answer</span><span className="num">{target.percent}%</span></div>
        <div className="relative h-8">
          <Track percent={target.percent} color={`${ANSWER_COLOR}55`} />
          <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            <line x1={`${target.percent}%`} x2={`${target.percent}%`} y1="0" y2="100%" stroke={ANSWER_COLOR} strokeWidth="2.4" strokeDasharray={answerDash(1.2)} />
          </svg>
        </div>
        <div className="flex justify-between text-[13px]"><span style={{ color: mine }}>you</span><span className="num">{pick.percent}%</span></div>
        <div className="relative h-8">
          <Track percent={pick.percent} color={mine}>
            {difference > 0 ? (
              <div
                className="absolute inset-y-0"
                style={{ left: `${lo}%`, width: `${difference}%`, background: GAP_COLOR, opacity: 0.45, mixBlendMode: "screen" }}
              />
            ) : null}
          </Track>
          {/* where the answer sits, drawn across your bar too */}
          <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            <line x1={`${target.percent}%`} x2={`${target.percent}%`} y1="0" y2="100%" stroke={ANSWER_COLOR} strokeWidth="2.4" strokeDasharray={answerDash(1.2)} />
          </svg>
        </div>
        <AnswerKey
          score={score}
          answer={`${target.percent}%`}
          yours={`${pick.percent}%`}
          vertical
          note={difference === 0 ? "exact split" : `${difference} percentage ${difference === 1 ? "point" : "points"} off`}
        />
      </div>
      <div>{scoreSlot}</div>
    </div>
  );
}

function Tile({ target, pick, score }: TileProps<SplitTarget, SplitPick>) {
  return (
    <div className="flex h-full flex-col justify-center gap-[9%] bg-black px-[12%]" aria-hidden>
      <div className="h-1/5"><Track percent={target.percent} color={ANSWER_COLOR} /></div>
      {pick ? <div className="h-1/5"><Track percent={pick.percent} color={yoursColor(score)} /></div> : null}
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

export const splitUI: GameUI<SplitTarget, SplitPick> = { Stimulus, Ghost, Input, Reveal, Tile, Glyph };
