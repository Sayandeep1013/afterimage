"use client";

import { useState } from "react";
import { EstimateComparison, EstimateReveal } from "../estimation/ui";
import { ANSWER_COLOR, yoursColor } from "../marks";
import type { GameUI, GhostProps, InputProps, RevealProps, StimulusProps, TileProps } from "../types";
import { DOTS_ACCENT, MAX_DOT_GUESS, type Dot } from "./logic";

const GHOST = "#C577F7";
const CENTER = "absolute inset-0 grid place-items-center px-7";

function Field({ dots }: { dots: Dot[] }) {
  return (
    <svg viewBox="0 0 100 100" className="block h-full w-full" aria-hidden>
      {dots.map(({ x, y, radius }) => <circle key={`${x},${y}`} cx={x} cy={y} r={radius} fill={DOTS_ACCENT} />)}
    </svg>
  );
}

function Stimulus({ target }: StimulusProps<Dot[]>) {
  return (
    <div className={CENTER}>
      <div className="aspect-square w-full max-w-[min(315px,58dvh)] rounded-[22px] bg-ink/4">
        <Field dots={target} />
      </div>
      <p className="absolute inset-x-6 bottom-9 text-center text-[13px] ink-56">how many?</p>
    </div>
  );
}

function Ghost({ durationMs }: GhostProps<Dot[]>) {
  return (
    <div className={CENTER} aria-hidden>
      <div
        className="anim-ghost aspect-square w-full max-w-[min(315px,58dvh)] rounded-[22px] opacity-40"
        style={{ background: GHOST, animationDuration: `${durationMs}ms` }}
      />
    </div>
  );
}

function Input({ pick, setPick, submit, disabled }: InputProps<Dot[], number>) {
  const [draft, setDraft] = useState("");
  return (
    <div className={CENTER}>
      <div className="flex flex-col items-center gap-5 text-center">
        <label htmlFor="dots-count" className="text-[17px]">how many dots did you see?</label>
        <input
          id="dots-count"
          // the field is the only control: focus it so typing (or the phone keypad) works at once
          autoFocus
          type="text"
          inputMode="numeric"
          enterKeyHint="done"
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
          placeholder="–"
          value={draft}
          onChange={(event) => {
            const value = event.currentTarget.value;
            if (!/^\d{0,3}$/.test(value) || Number(value) > MAX_DOT_GUESS) return;
            setDraft(value);
            setPick(Number(value));
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && draft !== "") {
              event.preventDefault();
              submit(pick);
            }
          }}
          className="num w-[4.2ch] rounded-2xl border border-ink/16 bg-ink/8 py-2 text-center text-[52px] placeholder:text-ink/32"
          style={{ caretColor: DOTS_ACCENT }}
        />
        <p className="text-[13px] ink-56">enter a count from 0 to {MAX_DOT_GUESS}.</p>
      </div>
    </div>
  );
}

function Reveal({ target, pick, score, scoreSlot }: RevealProps<Dot[], number>) {
  const gap = Math.abs(pick - target.length);
  return (
    <EstimateReveal scoreSlot={scoreSlot}>
      <div className="mx-auto aspect-square w-full max-w-[min(235px,38dvh)] rounded-[20px] bg-ink/4">
        <Field dots={target} />
      </div>
      <EstimateComparison
        score={score}
        original={String(target.length)}
        pick={String(pick)}
        error={gap === 0 ? "exact count" : `${gap} ${gap === 1 ? "dot" : "dots"} off`}
      />
    </EstimateReveal>
  );
}

function Tile({ target, pick, score }: TileProps<Dot[], number>) {
  return (
    <div className="flex h-full flex-col items-center justify-center bg-black" aria-hidden>
      <div className="min-h-0 w-3/4 flex-1"><Field dots={target} /></div>
      <span className="num pb-1 text-[10px]">
        <span style={{ color: ANSWER_COLOR }}>{target.length}</span>
        <span className="ink-36"> / </span>
        <span style={{ color: yoursColor(score) }}>{pick}</span>
      </span>
    </div>
  );
}

function Glyph({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <circle cx="5" cy="6" r="2.4" />
      <circle cx="14" cy="4.5" r="1.8" />
      <circle cx="19" cy="10.5" r="2.8" />
      <circle cx="9.5" cy="12.5" r="1.9" />
      <circle cx="5" cy="19" r="2.5" />
      <circle cx="15.5" cy="19" r="2.1" />
    </svg>
  );
}

export const dotsUI: GameUI<Dot[], number> = { Stimulus, Ghost, Input, Reveal, Tile, Glyph };
