"use client";

import { useEffect, useRef } from "react";
import { positionPercent } from "../estimation/score";
import { EstimateComparison, EstimateReveal, INK, PositionInput } from "../estimation/ui";
import type { GameUI, GhostProps, InputProps, RevealProps, StimulusProps, TileProps } from "../types";
import { FLIGHT_ACCENT, FLIGHT_CUTOFF, flightPoint, runwayX, type FlightTarget } from "./logic";

const BOARD = "aspect-[100/72] w-full";
const CENTER = "absolute inset-0 grid place-items-center px-7";
const GHOST = "#63BFFF";

function Runway() {
  return <path d="M6 60H94M6 57.5v5M94 57.5v5" stroke={INK} strokeOpacity={0.33} strokeWidth="0.85" fill="none" />;
}

function LandingMark({ position, color, actual }: { position: number; color: string; actual?: boolean }) {
  const x = runwayX(position);
  return actual
    ? <circle cx={x} cy="60" r="2.4" fill={color} stroke="black" strokeWidth="0.7" />
    : <path d={`M${x - 2.5} 65.5H${x + 2.5}L${x} 61.5Z`} fill={color} />;
}

function Stimulus({ target, mode, durationMs }: StimulusProps<FlightTarget>) {
  const ball = useRef<SVGCircleElement>(null);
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
          <circle ref={ball} cx={x} cy={y} r="2.8" fill={FLIGHT_ACCENT} className="motion-reduce:hidden" />
          <g className="hidden motion-reduce:block">
            {[0, 1, 2, 3, 4].map((sample) => {
              const [cx, cy] = flightPoint(target, sample * cutoff / 4);
              return <circle key={sample} cx={cx} cy={cy} r="2.1" fill={FLIGHT_ACCENT} opacity={0.36 + sample * 0.16} />;
            })}
          </g>
        </svg>
        <p className="absolute inset-x-0 top-full mt-2 text-center text-[13px] ink-56">watch the flight.</p>
      </div>
    </div>
  );
}

function Ghost({ durationMs }: GhostProps<FlightTarget>) {
  return (
    <div className={CENTER} aria-hidden>
      <svg className={`${BOARD} max-w-[340px]`} viewBox="0 0 100 72">
        <Runway />
        <path
          d="M6 60H94" stroke={GHOST} strokeWidth="2" strokeLinecap="round"
          className="anim-ghost" style={{ animationDuration: `${durationMs}ms` }}
        />
      </svg>
    </div>
  );
}

function Input({ pick, setPick, disabled }: InputProps<FlightTarget, number>) {
  return (
    <div className={CENTER}>
      <div className="relative w-full max-w-[340px]">
        <svg className={BOARD} viewBox="0 0 100 72" aria-hidden>
          <Runway />
          <LandingMark position={pick} color={FLIGHT_ACCENT} />
        </svg>
        <PositionInput label="landing mark" value={pick} onChange={setPick} disabled={disabled} className="top-[83.333%] left-[6%] h-14 w-[88%] -translate-y-1/2" />
        <p className="absolute inset-x-0 top-full mt-2 text-center text-[13px] ink-72">mark where the ball would land.</p>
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

function Trajectory({ target, pick, cutoff }: { target: FlightTarget; pick: number; cutoff: number }) {
  return (
    <svg className="block h-full w-full" viewBox="0 0 100 72" aria-hidden>
      <Runway />
      <path d={arc(target, 0, cutoff)} fill="none" stroke={FLIGHT_ACCENT} strokeWidth="1.2" />
      <path d={arc(target, cutoff, 1)} fill="none" stroke={FLIGHT_ACCENT} strokeWidth="1.2" strokeDasharray="2.5 2" />
      <LandingMark position={target.landing} color={FLIGHT_ACCENT} actual />
      <LandingMark position={pick} color={INK} />
    </svg>
  );
}

function Reveal({ target, pick, scoreSlot, mode }: RevealProps<FlightTarget, number>) {
  const gap = positionPercent(Math.abs(target.landing - pick));
  return (
    <EstimateReveal scoreSlot={scoreSlot}>
      <div className="mx-auto aspect-[100/72] max-w-[min(310px,42dvh)]">
        <Trajectory target={target} pick={pick} cutoff={FLIGHT_CUTOFF[mode]} />
      </div>
      <EstimateComparison
        originalLabel="landing"
        original={`${positionPercent(target.landing)}%`}
        pick={`${positionPercent(pick)}%`}
        error={gap === 0 ? "exact landing" : `${gap} percentage ${gap === 1 ? "point" : "points"} of runway off`}
      />
    </EstimateReveal>
  );
}

function Tile({ target, pick }: TileProps<FlightTarget, number>) {
  return <Trajectory target={target} pick={pick} cutoff={1} />;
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
