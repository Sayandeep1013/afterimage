"use client";

import { useEffect, useRef } from "react";
import { positionPercent } from "../estimation/score";
import { AnswerKey, EstimateReveal, INK, PositionInput } from "../estimation/ui";
import { ANSWER_COLOR, GAP_COLOR, yoursColor } from "../marks";
import type { GameUI, GhostProps, InputProps, RevealProps, StimulusProps, TileProps } from "../types";
import { FLIGHT_ACCENT, FLIGHT_CUTOFF, flightPoint, runwayX, type FlightTarget } from "./logic";

const BOARD = "aspect-[100/72] w-full";
const CENTER = "absolute inset-0 grid place-items-center px-7";
const GHOST = "#63BFFF";

function Runway() {
  return <path d="M6 60H94M6 57.5v5M94 57.5v5" stroke={INK} strokeOpacity={0.33} strokeWidth="0.85" fill="none" />;
}

/** While answering your landing mark is white. In the reveal the answer is green, yours red or green. */
const YOURS = INK;

/** The real landing: a green dot with a dashed post. */
function AnswerMark({ position, label }: { position: number; label?: string }) {
  const x = runwayX(position);
  return (
    <g>
      <path d={`M${x} 50V60`} stroke={ANSWER_COLOR} strokeWidth="0.8" strokeDasharray="1.6 1.2" />
      <circle cx={x} cy="60" r="2.3" fill={ANSWER_COLOR} stroke="black" strokeWidth="0.7" />
      {label ? <Tag x={x} y={47.5} color={ANSWER_COLOR}>{label}</Tag> : null}
    </g>
  );
}

/** Your landing: a solid pointer under the runway. */
function YourMark({ position, color = YOURS, label }: { position: number; color?: string; label?: string }) {
  const x = runwayX(position);
  return (
    <g>
      <path d={`M${x - 2.5} 65.5H${x + 2.5}L${x} 61.5Z`} fill={color} />
      {label ? <Tag x={x} y={70.5} color={color}>{label}</Tag> : null}
    </g>
  );
}

/** A label with a dark halo so it reads over lines. */
function Tag({ x, y, color, children }: { x: number; y: number; color: string; children: string }) {
  return (
    <text
      x={x} y={y} fill={color} fontSize="3.6" textAnchor="middle"
      stroke="black" strokeWidth="1.1" strokeOpacity="0.85" paintOrder="stroke"
      style={{ fontFamily: "inherit" }}
    >
      {children}
    </text>
  );
}

/** Where the ball took off: a small ring on the runway. */
function Launch({ target }: { target: FlightTarget }) {
  return <circle cx={runwayX(target.start)} cy="60" r="1.6" fill="none" stroke={FLIGHT_ACCENT} strokeWidth="0.7" />;
}

/** The path from take-off to `to` (a share of the whole flight), as a polyline. */
function pathTo(target: FlightTarget, to: number): string {
  const steps = Math.max(2, Math.ceil(48 * to));
  const points: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const [x, y] = flightPoint(target, (to * i) / steps);
    points.push(`${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  return `M${points.join("L")}`;
}

/** What stays on screen once the ball has gone: take-off, the path so far, and where it vanished. */
function SeenFlight({ target, cutoff }: { target: FlightTarget; cutoff: number }) {
  const [vx, vy] = flightPoint(target, cutoff);
  return (
    <>
      <Launch target={target} />
      <path d={pathTo(target, cutoff)} fill="none" stroke={FLIGHT_ACCENT} strokeOpacity="0.75" strokeWidth="1.1" strokeLinecap="round" />
      <circle cx={vx} cy={vy} r="2.8" fill="none" stroke={FLIGHT_ACCENT} strokeOpacity="0.6" strokeWidth="0.6" strokeDasharray="1.2 1" />
    </>
  );
}

function Stimulus({ target, mode, durationMs }: StimulusProps<FlightTarget>) {
  const ball = useRef<SVGCircleElement>(null);
  const trail = useRef<SVGPathElement>(null);
  const cutoff = FLIGHT_CUTOFF[mode];
  const [x, y] = flightPoint(target, 0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const started = performance.now();
    let frame = 0;
    const draw = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - started) / durationMs));
      const [ballX, ballY] = flightPoint(target, progress * cutoff);
      ball.current?.setAttribute("cx", String(ballX));
      ball.current?.setAttribute("cy", String(ballY));
      trail.current?.setAttribute("d", pathTo(target, progress * cutoff));
      if (progress < 1) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [target, durationMs, cutoff]);

  return (
    <div className={CENTER}>
      <div className="relative w-full max-w-[340px]">
        <svg className={BOARD} viewBox="0 0 100 72" aria-hidden>
          <Runway />
          <Launch target={target} />
          <g className="motion-reduce:hidden">
            <path ref={trail} d={`M${x} ${y}`} fill="none" stroke={FLIGHT_ACCENT} strokeOpacity="0.75" strokeWidth="1.1" strokeLinecap="round" />
            <circle ref={ball} cx={x} cy={y} r="2.8" fill={FLIGHT_ACCENT} />
          </g>
          <g className="hidden motion-reduce:block">
            <path d={pathTo(target, cutoff)} fill="none" stroke={FLIGHT_ACCENT} strokeOpacity="0.75" strokeWidth="1.1" />
            <circle cx={flightPoint(target, cutoff)[0]} cy={flightPoint(target, cutoff)[1]} r="2.8" fill={FLIGHT_ACCENT} />
          </g>
        </svg>
        <p className="absolute inset-x-0 top-full mt-2 text-center text-[13px] ink-56">watch the flight.</p>
      </div>
    </div>
  );
}

function Ghost({ target, mode, durationMs }: GhostProps<FlightTarget>) {
  // the path stays; the vanished ball leaves a brief afterimage along the runway
  return (
    <div className={CENTER} aria-hidden>
      <div className="relative w-full max-w-[340px]">
        <svg className={BOARD} viewBox="0 0 100 72">
          <Runway />
          <path
            d="M6 60H94" stroke={GHOST} strokeWidth="2" strokeLinecap="round"
            className="anim-ghost" style={{ animationDuration: `${durationMs}ms` }}
          />
          <SeenFlight target={target} cutoff={FLIGHT_CUTOFF[mode]} />
        </svg>
      </div>
    </div>
  );
}

function Input({ target, mode, pick, setPick, disabled }: InputProps<FlightTarget, number>) {
  return (
    <div className={CENTER}>
      <div className="relative w-full max-w-[340px]">
        <svg className={BOARD} viewBox="0 0 100 72" aria-hidden>
          <Runway />
          <SeenFlight target={target} cutoff={FLIGHT_CUTOFF[mode]} />
          <YourMark position={pick} />
        </svg>
        <PositionInput label="landing mark" value={pick} onChange={setPick} disabled={disabled} className="top-[83.333%] left-[6%] h-14 w-[88%] -translate-y-1/2" />
        <p className="absolute inset-x-0 top-full mt-2 text-center text-[13px] ink-72">
          tap or drag on the runway: where would it land?
        </p>
      </div>
    </div>
  );
}

/** A quadratic segment built from its start, midpoint, and end. */
function arc(target: FlightTarget, from: number, to: number): string {
  const [sx, sy] = flightPoint(target, from);
  const [mx, my] = flightPoint(target, (from + to) / 2);
  const [ex, ey] = flightPoint(target, to);
  return `M${sx} ${sy}Q${2 * mx - (sx + ex) / 2} ${2 * my - (sy + ey) / 2} ${ex} ${ey}`;
}

function Trajectory({ target, pick, cutoff, score, labelled }: {
  target: FlightTarget;
  pick: number;
  cutoff: number;
  score: number;
  labelled?: boolean;
}) {
  const lo = runwayX(Math.min(target.landing, pick));
  const hi = runwayX(Math.max(target.landing, pick));
  return (
    <svg className="block h-full w-full overflow-visible" viewBox="0 0 100 72" aria-hidden>
      <Runway />
      {hi - lo > 0.2 ? <path d={`M${lo} 60H${hi}`} stroke={GAP_COLOR} strokeOpacity="0.7" strokeWidth="2.2" /> : null}
      <Launch target={target} />
      {/* solid: the flight you saw. dashed green: the rest of it, which is the answer */}
      <path d={pathTo(target, cutoff)} fill="none" stroke={FLIGHT_ACCENT} strokeWidth="1.2" strokeLinecap="round" />
      <path d={arc(target, cutoff, 1)} fill="none" stroke={ANSWER_COLOR} strokeWidth="1.2" strokeDasharray="2.5 2" />
      <AnswerMark position={target.landing} label={labelled ? "answer" : undefined} />
      <YourMark position={pick} color={yoursColor(score)} label={labelled ? "you" : undefined} />
    </svg>
  );
}

function Reveal({ target, pick, score, scoreSlot, mode }: RevealProps<FlightTarget, number>) {
  const gap = positionPercent(Math.abs(target.landing - pick));
  return (
    <EstimateReveal scoreSlot={scoreSlot}>
      <div className="mx-auto aspect-[100/72] max-w-[min(310px,42dvh)]">
        <Trajectory target={target} pick={pick} cutoff={FLIGHT_CUTOFF[mode]} score={score} labelled />
      </div>
      <AnswerKey
        vertical
        score={score}
        answer={`${positionPercent(target.landing)}%`}
        yours={`${positionPercent(pick)}%`}
        note={gap === 0 ? "exact landing" : `${gap} percentage ${gap === 1 ? "point" : "points"} of runway off`}
      />
      <p className="mt-1 text-[11.5px] ink-36">orange: the flight you saw · dashed green: the rest of it</p>
    </EstimateReveal>
  );
}

function Tile({ target, pick, score }: TileProps<FlightTarget, number>) {
  return <Trajectory target={target} pick={pick} cutoff={1} score={score} />;
}

function Glyph({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M3 19h18M4 15Q12 0 20 16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="13" cy="7.5" r="2.6" fill="currentColor" />
    </svg>
  );
}

export const flightUI: GameUI<FlightTarget, number> = { Stimulus, Ghost, Input, Reveal, Tile, Glyph };
