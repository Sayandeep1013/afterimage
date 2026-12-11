"use client";

import type { KeyboardEvent, PointerEvent } from "react";
import { clamp } from "@/lib/rng";
import { AnswerKey, EstimateReveal, INK } from "../estimation/ui";
import { ANSWER_COLOR, GAP_COLOR, yoursColor } from "../marks";
import type { GameUI, GhostProps, InputProps, RevealProps, StimulusProps, TileProps } from "../types";
import { ANGLE_ACCENT, FULL_SWEEP, sweepAt, type AngleTarget } from "./logic";

/**
 * While answering only your ray is on screen, in white. In the reveal the answer is a dashed
 * green ray, yours is solid (green on a hit, red on a miss) and the wedge between them is red.
 */
const YOURS = INK;
const GHOST = "#C6FFA0";
const CENTER = "absolute inset-0 grid place-items-center px-8";
const SIZE = "w-full max-w-[min(280px,42dvh)]";
/** Minimum angle between the "target" and "you" labels in the reveal. */
const LABEL_GAP = 30;

/** A point at `degrees` anticlockwise from "right", in the 100×100 diagram (y points down). */
function endpoint(degrees: number, radius: number): [number, number] {
  const radians = degrees * Math.PI / 180;
  return [50 + Math.cos(radians) * radius, 50 - Math.sin(radians) * radius];
}

function Sweep({ base, degrees, color, dashed, filled = true, label, labelAt = degrees }: {
  base: number;
  degrees: number;
  color: string;
  dashed?: boolean;
  /** shade the sweep from the fixed ray to this one */
  filled?: boolean;
  /** a word written just past the ray's tip */
  label?: string;
  /** where the label sits, in degrees from the base (defaults to the ray itself) */
  labelAt?: number;
}) {
  const [startX, startY] = endpoint(base, 29);
  const [sweepX, sweepY] = endpoint(base + degrees, 29);
  const [rayX, rayY] = endpoint(base + degrees, 43);
  const [labelX, labelY] = endpoint(base + labelAt, 51);
  return (
    <>
      {!filled ? null : degrees === FULL_SWEEP ? (
        <circle cx="50" cy="50" r="29" fill={color} fillOpacity="0.16" />
      ) : degrees > 0 ? (
        // sweep-flag 0: anticlockwise on screen
        <path
          d={`M50 50L${startX} ${startY}A29 29 0 ${degrees > 180 ? 1 : 0} 0 ${sweepX} ${sweepY}Z`}
          fill={color} fillOpacity="0.16"
        />
      ) : null}
      <line
        x1="50" y1="50" x2={rayX} y2={rayY} stroke={color}
        strokeWidth={dashed ? "2" : "2.4"} strokeLinecap="round"
        strokeDasharray={dashed ? "3 2.6" : undefined}
      />
      <circle cx={rayX} cy={rayY} r="2.4" fill={color} />
      {label ? (
        <text
          x={labelX} y={labelY} fill={color} fontSize="5.6" textAnchor="middle" dominantBaseline="middle"
          stroke="black" strokeWidth="1.6" strokeOpacity="0.8" paintOrder="stroke"
          style={{ fontFamily: "inherit" }}
        >
          {label}
        </text>
      ) : null}
    </>
  );
}

/** A small arrowhead arc near the joint showing which way the angle turns. */
function TurnHint({ base }: { base: number }) {
  const [sx, sy] = endpoint(base + 12, 13);
  const [ex, ey] = endpoint(base + 62, 13);
  const [tipX, tipY] = endpoint(base + 72, 13);
  const [inX, inY] = endpoint(base + 61, 10.4);
  const [outX, outY] = endpoint(base + 61, 15.6);
  return (
    <g opacity="0.45" aria-hidden>
      <path d={`M${sx} ${sy}A13 13 0 0 0 ${ex} ${ey}`} fill="none" stroke={INK} strokeWidth="0.9" />
      <path d={`M${inX} ${inY}L${tipX} ${tipY}L${outX} ${outY}Z`} fill={INK} />
    </g>
  );
}

/** The wedge between two sweeps: how far off you were. */
function GapWedge({ base, from, to }: { base: number; from: number; to: number }) {
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  if (hi - lo < 1) return null;
  const [sx, sy] = endpoint(base + lo, 36);
  const [ex, ey] = endpoint(base + hi, 36);
  return (
    <path
      d={`M50 50L${sx} ${sy}A36 36 0 ${hi - lo > 180 ? 1 : 0} 0 ${ex} ${ey}Z`}
      fill={GAP_COLOR} fillOpacity="0.28"
    />
  );
}

function Diagram({ base, pick, answer, score = 0, showHint, labelled }: {
  base: number;
  pick?: number;
  answer?: number;
  /** the round's score: colours your ray in the reveal */
  score?: number;
  showHint?: boolean;
  /** write "answer" and "you" at the ray tips (the reveal; too small for a tile) */
  labelled?: boolean;
}) {
  const [x, y] = endpoint(base, 44);
  const revealing = answer !== undefined;
  // Rays less than LABEL_GAP apart: fan the two words out sideways, the larger sweep's word
  // further anticlockwise, so "answer" and "you" never sit on top of each other.
  let answerLabel = answer;
  let pickLabel = pick;
  if (answer !== undefined && pick !== undefined && Math.abs(answer - pick) < LABEL_GAP) {
    const middle = (answer + pick) / 2;
    const side = answer >= pick ? 1 : -1;
    answerLabel = middle + side * LABEL_GAP / 2;
    pickLabel = middle - side * LABEL_GAP / 2;
  }
  return (
    <svg viewBox="0 0 100 100" className="block h-full w-full overflow-visible" aria-hidden>
      <circle cx="50" cy="50" r="44" fill="none" stroke={INK} strokeOpacity="0.15" strokeWidth="0.65" />
      <line x1="50" y1="50" x2={x} y2={y} stroke={INK} strokeOpacity="0.55" strokeWidth="1.5" strokeLinecap="round" />
      {showHint ? <TurnHint base={base} /> : null}
      {answer !== undefined && pick !== undefined ? <GapWedge base={base} from={answer} to={pick} /> : null}
      {answer !== undefined ? (
        <Sweep
          base={base} degrees={answer} color={ANSWER_COLOR} dashed
          label={labelled ? "answer" : undefined} labelAt={answerLabel}
        />
      ) : null}
      {pick !== undefined ? (
        <Sweep
          base={base} degrees={pick} color={revealing ? yoursColor(score) : YOURS} filled={!revealing}
          label={labelled ? "you" : undefined} labelAt={pickLabel}
        />
      ) : null}
      <circle cx="50" cy="50" r="2.2" fill={INK} />
    </svg>
  );
}

function Prompt({ degrees }: { degrees: number }) {
  return (
    <p className="absolute inset-x-0 bottom-full mb-4 text-center">
      <span className="display num text-[52px]" style={{ color: ANGLE_ACCENT }}>{degrees}°</span>
      <span className="mt-1 block text-[13px] ink-56">anticlockwise from the fixed ray</span>
    </p>
  );
}

// Angle is a direct game: the engine skips these. They stay for the GameUI contract.
function Stimulus({ target }: StimulusProps<AngleTarget>) {
  return (
    <div className={CENTER}>
      <div className={`relative aspect-square ${SIZE}`}>
        <Prompt degrees={target.degrees} />
        <Diagram base={target.base} />
      </div>
    </div>
  );
}

function Ghost({ durationMs }: GhostProps<AngleTarget>) {
  return (
    <div className={CENTER} aria-hidden>
      <div
        className={`anim-ghost aspect-square rounded-full border-2 ${SIZE}`}
        style={{ borderColor: GHOST, animationDuration: `${durationMs}ms` }}
      />
    </div>
  );
}

function Input({ target, pick, setPick, disabled }: InputProps<AngleTarget, number>) {
  function point(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left - rect.width / 2;
    const y = event.clientY - rect.top - rect.height / 2;
    if (Math.hypot(x, y) < 8) return;
    setPick(sweepAt(x, y, target.base));
  }

  function key(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 10 : 1;
    const byKey: Record<string, number> = {
      ArrowRight: pick + step, ArrowUp: pick + step,
      ArrowLeft: pick - step, ArrowDown: pick - step,
      Home: 0, End: FULL_SWEEP,
    };
    const next = byKey[event.key];
    if (disabled || typeof next !== "number") return;
    event.preventDefault();
    setPick(clamp(next, 0, FULL_SWEEP));
  }

  return (
    <div className={CENTER} style={{ animation: "fade-in 220ms var(--ease) both" }}>
      <div className={`relative aspect-square ${SIZE}`}>
        <Prompt degrees={target.degrees} />
        <div
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-disabled={disabled}
          aria-label="anticlockwise angle"
          aria-valuemin={0}
          aria-valuemax={FULL_SWEEP}
          aria-valuenow={pick}
          aria-valuetext={`${pick} degrees anticlockwise`}
          onKeyDown={key}
          onPointerDown={(event) => {
            if (disabled || !event.isPrimary || event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            point(event);
          }}
          onPointerMove={(event) => {
            if (!disabled && event.currentTarget.hasPointerCapture(event.pointerId)) point(event);
          }}
          className="aspect-square touch-none cursor-crosshair rounded-full"
        >
          <Diagram base={target.base} pick={pick} showHint />
        </div>
        <p className="absolute inset-x-0 top-full mt-3 text-center text-[13px] ink-72">
          drag your white ray, or use the arrow keys.
        </p>
      </div>
    </div>
  );
}

function Reveal({ target, pick, score, scoreSlot }: RevealProps<AngleTarget, number>) {
  const gap = Math.abs(target.degrees - pick);
  return (
    <EstimateReveal scoreSlot={scoreSlot}>
      <div className="mx-auto aspect-square max-w-[min(225px,34dvh)]">
        <Diagram base={target.base} pick={pick} answer={target.degrees} score={score} labelled />
      </div>
      <AnswerKey
        score={score}
        answer={`${target.degrees}°`}
        yours={`${pick}°`}
        note={gap === 0 ? "exact angle" : `${gap}° off`}
      />
    </EstimateReveal>
  );
}

function Tile({ target, pick, score }: TileProps<AngleTarget, number>) {
  return <Diagram base={target.base} pick={pick} answer={target.degrees} score={score} />;
}

function Glyph({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M12 12h9M12 12V3" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M17.5 12A5.5 5.5 0 0 0 12 6.5" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="12" cy="12" r="1.9" fill="currentColor" />
    </svg>
  );
}

export const angleUI: GameUI<AngleTarget, number> = { Stimulus, Ghost, Input, Reveal, Tile, Glyph };
