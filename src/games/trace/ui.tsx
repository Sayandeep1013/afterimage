"use client";

import { Pill } from "@/components/ui";
import type { GameUI, GhostProps, InputProps, RevealProps, StimulusProps, TileProps } from "../types";
import { ANSWER_COLOR, MISS_COLOR } from "../marks";
import { correctSteps, TRACE_ACCENT, TRACE_CELLS, TRACE_SIDE, type TracePath } from "./logic";

const CELLS = Array.from({ length: TRACE_CELLS }, (_, cell) => cell);
const GHOST = "#FFAD72";
const GRID = "grid aspect-square w-full grid-cols-4 grid-rows-4 gap-[3%]";
const CELL = "relative grid min-w-0 place-items-center rounded-[22%] bg-ink/8";

function Stimulus({ target, durationMs }: StimulusProps<TracePath>) {
  const stepMs = durationMs / target.length;
  return (
    <div className="absolute inset-0 grid place-items-center px-8">
      <div className={`${GRID} max-w-[min(280px,44dvh)]`} aria-hidden>
        {CELLS.map((cell) => {
          const step = target.indexOf(cell);
          return (
            <span key={cell} className={CELL}>
              {step >= 0 ? (
                <span
                  className="absolute inset-0 rounded-[inherit]"
                  style={{
                    background: TRACE_ACCENT,
                    boxShadow: `0 0 14px ${TRACE_ACCENT}80`,
                    animation: `trace-step ${stepMs}ms step-end ${step * stepMs}ms both`,
                  }}
                />
              ) : null}
            </span>
          );
        })}
      </div>
      <p className="absolute inset-x-6 bottom-9 text-center text-[13px] ink-56">follow the lights in order.</p>
    </div>
  );
}

function Ghost({ durationMs }: GhostProps<TracePath>) {
  return (
    <div className="absolute inset-0 flex items-center justify-center px-8" aria-hidden>
      <div className={`${GRID} anim-ghost max-w-[min(280px,44dvh)]`} style={{ animationDuration: `${durationMs}ms` }}>
        {CELLS.map((cell) => <span key={cell} className="rounded-[22%]" style={{ background: GHOST }} />)}
      </div>
    </div>
  );
}

function Input({ target, pick, setPick, submit, disabled }: InputProps<TracePath, TracePath>) {
  const full = pick.length >= target.length;
  return (
    <div className="absolute inset-0 grid place-items-center px-8">
      <div className="relative w-full max-w-[min(280px,44dvh)]">
        <p role="status" className="num absolute inset-x-0 bottom-full mb-3 text-center text-[13px] ink-72">
          {pick.length} / {target.length} steps
        </p>
        <div className={GRID} role="group" aria-label="trace cells">
          {CELLS.map((cell) => {
            const step = pick.indexOf(cell);
            const selected = step >= 0;
            const row = Math.floor(cell / TRACE_SIDE) + 1;
            const column = cell % TRACE_SIDE + 1;
            return (
              <button
                type="button"
                key={cell}
                className={`${CELL} num text-[15px] ${selected ? "text-black" : "hover:bg-ink/16"}`}
                style={selected ? { background: "var(--color-ink)" } : undefined}
                aria-label={`row ${row}, column ${column}${selected ? `, step ${step + 1}` : ""}`}
                aria-pressed={selected}
                aria-disabled={disabled || selected || full}
                onClick={() => {
                  if (!disabled && !selected && !full) setPick([...pick, cell]);
                }}
              >
                {selected ? step + 1 : null}
              </button>
            );
          })}
        </div>
        <div className="absolute inset-x-0 top-full mt-3 flex justify-center gap-2 whitespace-nowrap">
          <Pill variant="ghost" onClick={() => setPick(pick.slice(0, -1))} disabled={disabled || pick.length === 0}>
            undo
          </Pill>
          <Pill onClick={() => submit(pick)} disabled={disabled || pick.length === 0}>
            lock it in
          </Pill>
        </div>
      </div>
    </div>
  );
}

function AnswerGrid({ path, target, label }: { path: TracePath; target?: TracePath; label: string }) {
  return (
    <div className="min-w-0">
      <p className="mb-2 text-[13px] ink-56">{label}</p>
      <div className={GRID} aria-hidden>
        {CELLS.map((cell) => {
          const step = path.indexOf(cell);
          const correct = !target || target[step] === cell;
          return (
            <span
              key={cell}
              className={`${CELL} num text-[12px]`}
              style={step >= 0 ? {
                background: !target ? ANSWER_COLOR : correct ? ANSWER_COLOR : MISS_COLOR,
                color: "black",
              } : undefined}
            >
              {step >= 0 ? step + 1 : null}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function Reveal({ target, pick, scoreSlot }: RevealProps<TracePath, TracePath>) {
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-6 px-6 pb-20">
      <div className="anim-tile mx-auto w-full max-w-[min(290px,65dvh)]">
        <div className="grid grid-cols-2 gap-4">
          <AnswerGrid path={target} label="answer" />
          <AnswerGrid path={pick} target={target} label="you" />
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] ink-72">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: ANSWER_COLOR }} /> right cell, right step
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: MISS_COLOR }} /> wrong step
          </span>
        </div>
        <p className="num mt-1.5 text-[12px] ink-56">{correctSteps(target, pick)} / {target.length} steps in the right place</p>
      </div>
      <div>{scoreSlot}</div>
    </div>
  );
}

function cellCenter(cell: number): [number, number] {
  return [(cell % TRACE_SIDE) * 12 + 10, Math.floor(cell / TRACE_SIDE) * 12 + 10];
}

function Tile({ target, pick }: TileProps<TracePath, TracePath>) {
  return (
    <svg viewBox="0 0 56 56" className="block h-full w-full bg-black" aria-hidden>
      {CELLS.map((cell) => {
        const [x, y] = cellCenter(cell);
        return <circle key={cell} cx={x} cy={y} r="1.4" fill="var(--color-ink)" opacity="0.2" />;
      })}
      <polyline points={target.map((cell) => cellCenter(cell).join(",")).join(" ")} fill="none" stroke={ANSWER_COLOR} strokeWidth="2.4" strokeLinejoin="round" strokeDasharray="3 2.4" />
      {pick?.length ? (
        <>
          <polyline points={pick.map((cell) => cellCenter(cell).join(",")).join(" ")} fill="none" stroke="var(--color-ink)" strokeWidth="1.6" />
          <circle cx={cellCenter(pick[0]!)[0]} cy={cellCenter(pick[0]!)[1]} r="2" fill="var(--color-ink)" />
        </>
      ) : null}
    </svg>
  );
}

function Glyph({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M5 18V6h8l6 12" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <circle cx="5" cy="18" r="2.3" fill="currentColor" />
      <circle cx="5" cy="6" r="2.3" fill="currentColor" />
      <circle cx="13" cy="6" r="2.3" fill="currentColor" />
      <circle cx="19" cy="18" r="2.3" fill="currentColor" />
    </svg>
  );
}

export const traceUI: GameUI<TracePath, TracePath> = { Stimulus, Ghost, Input, Reveal, Tile, Glyph, ownsSubmit: true };
