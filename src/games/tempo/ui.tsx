"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { playClicks, tapClick } from "@/lib/client/audio";
import { AnswerKey, EstimateReveal, INK } from "../estimation/ui";
import { ANSWER_COLOR, yoursColor } from "../marks";
import type { GameUI, GhostProps, InputProps, RevealProps, StimulusProps, TileProps } from "../types";
import { MIN_TAPS, TEMPO_ACCENT, TEMPO_BEATS, tempoFromTaps, type TempoPick, type TempoTarget } from "./logic";

const GHOST = "#668CFF";
const CENTER = "absolute inset-0 grid place-items-center px-7";
const PAD = "relative grid aspect-square w-full max-w-[min(250px,40dvh)] place-items-center rounded-full";

/** Flashes `el` once per beat, starting now, for as long as it is mounted. */
function usePulse(el: RefObject<HTMLElement | null>, bpm: number, beats: number, on: boolean) {
  useEffect(() => {
    const node = el.current;
    if (!on || !node || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const beat = 60000 / bpm;
    const anims = Array.from({ length: beats }, (_, i) =>
      node.animate(
        [{ transform: "scale(1.12)", opacity: 1 }, { transform: "scale(1)", opacity: 0.35 }],
        { duration: Math.min(beat * 0.9, 320), delay: 30 + i * beat, easing: "cubic-bezier(0.2,0.9,0.25,1)", fill: "backwards" },
      ),
    );
    return () => anims.forEach((a) => a.cancel());
  }, [el, bpm, beats, on]);
}

function Stimulus({ target, mode }: StimulusProps<TempoTarget>) {
  const [silent, setSilent] = useState(false);
  const disc = useRef<HTMLSpanElement>(null);
  const beats = TEMPO_BEATS[mode];
  // the beat is watched only on easy; elsewhere it is sound alone
  usePulse(disc, target.bpm, beats, mode === "easy");

  useEffect(() => {
    const cancel = playClicks(target.bpm, beats);
    if (!cancel) setSilent(true);
    return () => cancel?.();
  }, [target.bpm, beats]);

  return (
    <div className={CENTER}>
      <div className="flex w-full flex-col items-center gap-6">
        <div className={PAD}>
          <span ref={disc} className="absolute inset-[18%] rounded-full" style={{ background: TEMPO_ACCENT, opacity: mode === "easy" ? 0.35 : 0.18 }} />
          <span className="relative text-[13px] text-black/70">{mode === "easy" ? "" : "listen"}</span>
        </div>
        <p className="text-[13px] ink-56">
          {silent ? "no audio on this device. the round still counts." : `listen to the beat. ${beats} clicks.`}
        </p>
      </div>
    </div>
  );
}

function Ghost({ durationMs }: GhostProps<TempoTarget>) {
  return (
    <div className={CENTER} aria-hidden>
      <div className={PAD}>
        <span className="anim-ghost absolute inset-[18%] rounded-full border-4" style={{ borderColor: GHOST, animationDuration: `${durationMs}ms` }} />
      </div>
    </div>
  );
}

function Input({ setPick, disabled }: InputProps<TempoTarget, TempoPick>) {
  const taps = useRef<number[]>([]);
  const [count, setCount] = useState(0);
  const disc = useRef<HTMLSpanElement>(null);

  function tap() {
    if (disabled) return;
    tapClick();
    taps.current.push(performance.now());
    setCount(taps.current.length);
    setPick({ bpm: tempoFromTaps(taps.current) });
    disc.current?.animate([{ transform: "scale(1.1)", opacity: 1 }, { transform: "scale(1)", opacity: 0.5 }], {
      duration: 220,
      easing: "cubic-bezier(0.2,0.9,0.25,1)",
    });
  }

  function restart() {
    taps.current = [];
    setCount(0);
    setPick({ bpm: 0 });
  }

  // the space bar taps too (Enter still locks it in)
  const tapRef = useRef(tap);
  useEffect(() => {
    tapRef.current = tap;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat) return;
      e.preventDefault();
      tapRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const ready = count >= MIN_TAPS;
  return (
    <div className={CENTER} style={{ animation: "fade-in 220ms var(--ease) both" }}>
      <div className="flex w-full flex-col items-center gap-5">
        <button
          type="button"
          aria-label="tap the beat"
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return;
            e.preventDefault();
            tap();
          }}
          className={`${PAD} touch-none bg-ink/6 select-none`}
        >
          <span ref={disc} className="absolute inset-[18%] rounded-full bg-ink" style={{ opacity: 0.5 }} />
          <span className="num relative text-[44px] text-black">{count}</span>
        </button>
        <p className="text-center text-[13px] ink-72">
          {ready ? "keep tapping to settle in, then lock it in." : `tap the beat you heard. ${MIN_TAPS - count} more ${MIN_TAPS - count === 1 ? "tap" : "taps"} at least.`}
        </p>
        {count > 0 ? (
          <button type="button" onClick={restart} className="pressable rounded-full px-3 py-1.5 text-[12.5px] ink-56 hover:text-ink">
            start over
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** Beats over a fixed 4-second window, as ticks. */
function BeatRow({ bpm, color, dashed, label }: { bpm: number; color: string; dashed?: boolean; label: string }) {
  const span = 4000;
  const ticks = bpm > 0 ? Array.from({ length: Math.floor((span * bpm) / 60000) + 1 }, (_, i) => (i * 60000) / bpm / span) : [];
  return (
    <div>
      <p className="mb-1 text-[12px]" style={{ color }}>{label}</p>
      <svg viewBox="0 0 100 10" className="block h-7 w-full overflow-visible" aria-hidden>
        <path d="M0 5H100" stroke={INK} strokeOpacity="0.12" strokeWidth="0.6" />
        {ticks.map((u) => (
          <line key={u} x1={u * 100} x2={u * 100} y1="0.5" y2="9.5" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeDasharray={dashed ? "1.6 1.2" : undefined} />
        ))}
        {bpm === 0 ? <text x="0" y="8" fill={color} fontSize="5" style={{ fontFamily: "inherit" }}>too few taps</text> : null}
      </svg>
    </div>
  );
}

function Reveal({ target, pick, score, scoreSlot }: RevealProps<TempoTarget, TempoPick>) {
  const mine = yoursColor(score);
  const pct = pick.bpm > 0 ? Math.round(Math.abs(pick.bpm / target.bpm - 1) * 100) : null;
  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => () => cancel.current?.(), []);
  const play = (bpm: number) => {
    cancel.current?.();
    if (bpm > 0) cancel.current = playClicks(bpm, 4);
  };
  return (
    <EstimateReveal scoreSlot={scoreSlot}>
      <div className="grid gap-3">
        <BeatRow bpm={target.bpm} color={ANSWER_COLOR} dashed label="answer" />
        <BeatRow bpm={pick.bpm} color={mine} label="you" />
        <p className="text-[11.5px] ink-36">four seconds of each beat</p>
      </div>
      <AnswerKey
        score={score}
        answer={`${target.bpm} bpm`}
        yours={pick.bpm > 0 ? `${Math.round(pick.bpm)} bpm` : "–"}
        note={pct === null ? "not enough taps for a tempo" : pct === 0 ? "right on the beat" : `${pct}% too ${pick.bpm > target.bpm ? "fast" : "slow"}`}
      />
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => play(target.bpm)} className="pressable rounded-full bg-ink/10 px-3.5 py-1.5 text-[12.5px]">
          play answer
        </button>
        {pick.bpm > 0 ? (
          <button type="button" onClick={() => play(pick.bpm)} className="pressable rounded-full bg-ink/10 px-3.5 py-1.5 text-[12.5px]">
            play yours
          </button>
        ) : null}
      </div>
    </EstimateReveal>
  );
}

function Tile({ target, pick, score }: TileProps<TempoTarget, TempoPick>) {
  const row = (bpm: number, y: number, color: string, dashed?: boolean) =>
    bpm > 0
      ? Array.from({ length: Math.floor((3000 * bpm) / 60000) + 1 }, (_, i) => {
          const x = 8 + ((i * 60000) / bpm / 3000) * 40;
          return <line key={`${y}-${i}`} x1={x} x2={x} y1={y - 5} y2={y + 5} stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeDasharray={dashed ? "2 1.4" : undefined} />;
        })
      : null;
  return (
    <svg className="block h-full w-full bg-black" viewBox="0 0 56 56" aria-hidden>
      {row(target.bpm, 20, ANSWER_COLOR, true)}
      {pick ? row(pick.bpm, 36, yoursColor(score)) : null}
    </svg>
  );
}

function Glyph({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M4 6v12M9.5 6v12M15 6v12M20.5 6v12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <circle cx="9.5" cy="12" r="3" fill="currentColor" />
    </svg>
  );
}

export const tempoUI: GameUI<TempoTarget, TempoPick> = { Stimulus, Ghost, Input, Reveal, Tile, Glyph };
