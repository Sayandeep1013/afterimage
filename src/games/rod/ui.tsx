"use client";

import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { clamp } from "@/lib/rng";
import { MAX_POSITION, positionPercent } from "../estimation/score";
import { AnswerKey, EstimateReveal, INK, MarkTag } from "../estimation/ui";
import { ANSWER_COLOR, GAP_COLOR, answerDash, yoursColor } from "../marks";
import type { GameUI, GhostProps, InputProps, RevealProps, StimulusProps, TileProps } from "../types";
import { describeRod, ROD_ACCENT, type RodTarget } from "./logic";

/** While answering, your cut is white. In the reveal the answer is dashed green, yours solid red or green. */
const YOURS = INK;
const GHOST = "#F17680";
const CENTER = "absolute inset-0 grid place-items-center px-8";

/** CSS left for a position 0…1000 along the rod. */
const at = (position: number) => describeRod(position);

/** A cut: an "I" standing on the rod, with an optional word above or below it. */
function Cut({ position, color, label, below, dashed }: {
  position: number;
  color: string;
  label?: string;
  below?: boolean;
  dashed?: boolean;
}) {
  return (
    <div className="pointer-events-none absolute inset-y-0 -translate-x-1/2" style={{ left: at(position) }}>
      <div className="absolute top-1/2 left-1/2 flex h-10 -translate-x-1/2 -translate-y-1/2 flex-col items-center">
        <span className="h-[3px] w-3 rounded-full" style={{ background: color }} />
        <span
          className="w-[3px] flex-1"
          style={{
            background: dashed ? `repeating-linear-gradient(${color} 0 4px, transparent 4px 7px)` : color,
          }}
        />
        <span className="h-[3px] w-3 rounded-full" style={{ background: color }} />
      </div>
      {label ? (
        <span
          className={`absolute left-1/2 -translate-x-1/2 ${below ? "top-[calc(50%+24px)]" : "bottom-[calc(50%+24px)]"}`}
        >
          <MarkTag color={color}>{label}</MarkTag>
        </span>
      ) : null}
    </div>
  );
}

/** The bar, the lit share from the left end up to `fill`, and the 0% / 100% end labels. */
function Rod({ fill, fillColor = YOURS, fillOpacity = 0.85, children, ends = true }: {
  fill?: number;
  fillColor?: string;
  fillOpacity?: number;
  children?: ReactNode;
  ends?: boolean;
}) {
  return (
    <div className="relative h-16">
      <div className="absolute inset-x-0 top-1/2 h-3 -translate-y-1/2 overflow-hidden rounded-full bg-ink/14">
        {fill !== undefined ? (
          <div className="h-full" style={{ width: at(fill), background: fillColor, opacity: fillOpacity }} />
        ) : null}
      </div>
      {ends ? (
        <>
          <span className="num absolute top-[calc(50%+16px)] left-0 -translate-x-1/2 text-[11px] ink-36">0%</span>
          <span className="num absolute top-[calc(50%+16px)] right-0 translate-x-1/2 text-[11px] ink-36">100%</span>
        </>
      ) : null}
      {children}
    </div>
  );
}

function Prompt({ target }: { target: RodTarget }) {
  return (
    <p className="absolute inset-x-0 bottom-full mb-6 text-center">
      <span className="display num text-[54px]" style={{ color: ROD_ACCENT }}>{describeRod(target.position)}</span>
      <span className="mt-1 block text-[13px] ink-56">of the rod, from the left end</span>
    </p>
  );
}

// Rod is a direct game: the engine skips these. They stay for the GameUI contract.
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
          className="anim-ghost mx-auto h-3 rounded-full"
          style={{ width: `${target.width}%`, background: GHOST, animationDuration: `${durationMs}ms` }}
        />
      </div>
    </div>
  );
}

function Input({ target, pick, setPick, disabled }: InputProps<RodTarget, number>) {
  const track = useRef<HTMLDivElement>(null);

  function place(clientX: number) {
    const rect = track.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    setPick(Math.round(clamp((clientX - rect.left) / rect.width, 0, 1) * MAX_POSITION));
  }

  function onPointer(event: PointerEvent<HTMLDivElement>, starting: boolean) {
    if (disabled) return;
    if (starting) {
      if (!event.isPrimary || event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
    } else if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
      return;
    }
    place(event.clientX);
  }

  function key(event: KeyboardEvent<HTMLDivElement>) {
    // a tenth of a point per press, one point with shift
    const step = event.shiftKey ? 10 : 1;
    const byKey: Record<string, number> = {
      ArrowRight: pick + step, ArrowUp: pick + step,
      ArrowLeft: pick - step, ArrowDown: pick - step,
      Home: 0, End: MAX_POSITION,
    };
    const next = byKey[event.key];
    if (disabled || typeof next !== "number") return;
    event.preventDefault();
    setPick(clamp(next, 0, MAX_POSITION));
  }

  return (
    <div className={CENTER} style={{ animation: "fade-in 220ms var(--ease) both" }}>
      <div className="relative w-full max-w-[330px]">
        <Prompt target={target} />
        <div className="mx-auto" style={{ width: `${target.width}%` }}>
          <div
            ref={track}
            role="slider"
            tabIndex={disabled ? -1 : 0}
            aria-disabled={disabled}
            aria-label="cut on the rod"
            aria-valuemin={0}
            aria-valuemax={MAX_POSITION}
            aria-valuenow={pick}
            aria-valuetext="cut placed"
            onKeyDown={key}
            onPointerDown={(event) => onPointer(event, true)}
            onPointerMove={(event) => onPointer(event, false)}
            className="relative cursor-ew-resize touch-none rounded-lg focus-visible:outline-offset-8"
          >
            <Rod fill={pick}>
              <Cut position={pick} color={YOURS} />
            </Rod>
          </div>
        </div>
        <p className="absolute inset-x-0 top-full mt-5 text-center text-[13px] ink-72">
          drag the cut along the rod, or use the arrow keys.
        </p>
      </div>
    </div>
  );
}

function Reveal({ target, pick, score, scoreSlot }: RevealProps<RodTarget, number>) {
  const gap = positionPercent(Math.abs(target.position - pick));
  const mine = yoursColor(score);
  const lo = Math.min(target.position, pick);
  const hi = Math.max(target.position, pick);
  return (
    <EstimateReveal scoreSlot={scoreSlot}>
      <div className="mx-auto pt-8 pb-8" style={{ width: `${target.width}%` }}>
        <Rod fill={target.position} fillColor={ANSWER_COLOR} fillOpacity={0.3} ends={false}>
          {/* the stretch you were off by */}
          {gap > 0 ? (
            <div
              aria-hidden
              className="absolute top-1/2 h-3 -translate-y-1/2"
              style={{ left: at(lo), width: `${positionPercent(hi - lo)}%`, background: GAP_COLOR, opacity: 0.55 }}
            />
          ) : null}
          <Cut position={target.position} color={ANSWER_COLOR} label={`answer ${describeRod(target.position)}`} dashed />
          <Cut position={pick} color={mine} label={`you ${describeRod(pick)}`} below />
        </Rod>
      </div>
      <AnswerKey
        vertical
        score={score}
        answer={describeRod(target.position)}
        yours={describeRod(pick)}
        note={gap === 0 ? "exact cut" : `${gap} percentage ${gap === 1 ? "point" : "points"} off`}
      />
    </EstimateReveal>
  );
}

function Tile({ target, pick, score }: TileProps<RodTarget, number>) {
  const x = (position: number) => 6 + 0.044 * position;
  return (
    <svg className="block h-full w-full" viewBox="0 0 56 56" aria-hidden>
      <path d="M6 28h44" stroke={INK} strokeOpacity="0.25" strokeWidth="3" strokeLinecap="round" />
      <path d={`M${x(Math.min(target.position, pick))} 28H${x(Math.max(target.position, pick))}`} stroke={GAP_COLOR} strokeOpacity="0.7" strokeWidth="3" />
      <path d={`M${x(target.position)} 19v18`} stroke={ANSWER_COLOR} strokeWidth="1.8" strokeLinecap="round" strokeDasharray={answerDash(0.8)} />
      <path d={`M${x(pick)} 21v14`} stroke={yoursColor(score)} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function Glyph({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M3 12h18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeOpacity="0.5" />
      <path d="M3 12h11" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <path d="M14 6v12M12 6h4M12 18h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export const rodUI: GameUI<RodTarget, number> = { Stimulus, Ghost, Input, Reveal, Tile, Glyph };
