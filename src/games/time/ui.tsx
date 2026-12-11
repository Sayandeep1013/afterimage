"use client";
import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent, type ReactNode } from "react";
import { clamp } from "@/lib/rng";
import type { GameUI, GhostProps, InputProps, RevealProps, StimulusProps, TileProps } from "../types";
import { ANSWER_COLOR, yoursColor } from "../marks";
import {
  MAX_PICK_MS,
  describeDelta,
  describeMs,
  holdCapMs,
  timeLogic,
  type TimePick,
  type TimeTarget,
} from "./logic";

const ACCENT = timeLogic.accent; // #8A7CFF, hue ≈ 246°
/** The afterimage of the accent: its complement (hue ≈ 66°), a pale chartreuse. */
const GHOST = "#E4F26C";
const INK = "#F4F3EF";
/** yours is white, in every game */
const YOURS = INK;

/** Holds shorter than this are taps, not answers: they reset instead of submitting. */
const MIN_HOLD_MS = 80;


const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";
function subscribeReduced(cb: () => void) {
  const mq = window.matchMedia(REDUCED_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED_QUERY).matches,
    () => false,
  );
}

/**
 * The whole game is one lamp. It stays lit for the target duration while you watch;
 * then you hold to keep it lit for as long. The accent is the original, white is yours.
 */
const LAMP = "relative aspect-square w-[min(220px,56vw)] rounded-full";

function Lamp({ on, color, children }: { on: boolean; color: string; children?: ReactNode }) {
  return (
    <div
      className={LAMP}
      style={{
        background: on ? color : "transparent",
        border: `2px solid ${on ? color : "rgb(244 243 239 / 0.16)"}`,
        boxShadow: on ? `0 0 60px 6px ${color}66, inset 0 0 30px ${color}` : "none",
        transition: "background 60ms linear, box-shadow 60ms linear",
      }}
    >
      {children}
    </div>
  );
}

/* ───────── stimulus: the lamp is lit for exactly the target duration ───────── */
function Stimulus(_props: StimulusProps<TimeTarget>) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-8 bg-black">
      <p className="text-[15px] ink-72">the light is on.</p>
      <Lamp on color={ACCENT} />
      <p className="text-[13px] ink-56">feel how long it stays on.</p>
    </div>
  );
}

/* ───────── ghost: the lamp goes out, leaving its afterimage ───────── */
function Ghost({ durationMs }: GhostProps<TimeTarget>) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-8 bg-black">
      <p className="text-[15px] ink-72">off.</p>
      <div className="relative">
        <Lamp on={false} color={ACCENT} />
        <div
          className="anim-ghost absolute inset-0 rounded-full"
          style={{ background: GHOST, opacity: 0.5, animationDuration: `${durationMs}ms` }}
          aria-hidden
        />
      </div>
      <p className="text-[13px] opacity-0">.</p>
    </div>
  );
}

/* ───────── input: hold anywhere; the ring grows while you hold; release submits ───────── */

type Hold = { src: "pointer" | "key"; id: number; t0: number };

function Input({ submit, mode, disabled }: InputProps<TimeTarget, TimePick>) {
  const cap = holdCapMs(mode);
  const showNumbers = mode === "easy";
  const [holding, setHolding] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const hold = useRef<Hold | null>(null);
  const done = useRef(false);
  const raf = useRef(0);
  const capTimer = useRef(0);
  const readoutRef = useRef<HTMLSpanElement>(null);

  // handlers live in a ref so window listeners and timers always see the latest props
  const api = useRef({ begin: (_src: Hold["src"], _id: number) => {}, finish: () => {}, abort: () => {} });

  const paint = (elapsed: number) => {
    if (readoutRef.current) readoutRef.current.textContent = (elapsed / 1000).toFixed(2);
  };

  const release = () => {
    cancelAnimationFrame(raf.current);
    window.clearTimeout(capTimer.current);
    hold.current = null;
    setHolding(false);
  };

  useEffect(() => {
    api.current = {
      begin(src, id) {
        if (disabled || done.current || hold.current) return;
        const t0 = performance.now();
        hold.current = { src, id, t0 };
        setHolding(true);
        setNote(null);
        const tick = () => {
          const h = hold.current;
          if (!h) return;
          paint(performance.now() - h.t0);
          raf.current = requestAnimationFrame(tick);
        };
        raf.current = requestAnimationFrame(tick);
        // nobody holds this long on purpose: submit for them
        capTimer.current = window.setTimeout(() => api.current.finish(), cap);
      },
      finish() {
        const h = hold.current;
        if (!h || done.current) return;
        const ms = Math.round(performance.now() - h.t0);
        release();
        if (ms < MIN_HOLD_MS) {
          paint(0);
          setNote("that was a tap. hold, then let go.");
          return;
        }
        done.current = true;
        paint(ms);
        submit({ ms: clamp(ms, 1, MAX_PICK_MS) });
      },
      abort() {
        if (!hold.current) return;
        release();
        paint(0);
        setNote("lost you there. hold again.");
      },
    };
  });

  // Space: hold the bar like a finger on the screen
  useEffect(() => {
    const isSpace = (e: KeyboardEvent) => e.code === "Space" || e.key === " ";
    const onDown = (e: KeyboardEvent) => {
      if (!isSpace(e)) return;
      if ((e.target as HTMLElement | null)?.tagName === "INPUT") return;
      e.preventDefault();
      if (!e.repeat) api.current.begin("key", -1);
    };
    const onUp = (e: KeyboardEvent) => {
      if (!isSpace(e)) return;
      e.preventDefault(); // keeps a focused button from being "clicked" by the release
      if (hold.current?.src === "key") api.current.finish();
    };
    const onBlur = () => {
      if (hold.current?.src === "key") api.current.abort();
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  // never leave a loop or timer behind
  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      window.clearTimeout(capTimer.current);
    },
    [],
  );

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (hold.current) return; // a second finger changes nothing
    e.currentTarget.setPointerCapture(e.pointerId);
    api.current.begin("pointer", e.pointerId);
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const h = hold.current;
    if (h?.src === "pointer" && h.id === e.pointerId) api.current.finish();
  };
  const onPointerCancel = (e: PointerEvent<HTMLDivElement>) => {
    const h = hold.current;
    if (h?.src === "pointer" && h.id === e.pointerId) api.current.abort();
  };

  return (
    <div
      role="button"
      aria-label="press and hold to keep the light on, release to answer"
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onContextMenu={(e) => e.preventDefault()}
      className="no-touch-scroll absolute inset-0 flex flex-col items-center justify-center gap-8 bg-black"
      style={{ pointerEvents: disabled ? "none" : undefined, WebkitTouchCallout: "none" }}
    >
      <p className="pointer-events-none text-[15px] ink-72">{holding ? "on. let go when it feels the same." : "your turn."}</p>
      <div className="pointer-events-none" style={{ animation: "tile-in 480ms var(--ease) both" }}>
        <Lamp on={holding} color={YOURS}>
          {showNumbers ? (
            <div
              className="absolute inset-0 flex items-center justify-center text-black"
              style={{ opacity: holding ? 1 : 0, transition: "opacity 120ms var(--ease)" }}
            >
              <span className="num display text-[52px]">
                <span ref={readoutRef}>0.00</span>
                <span className="ml-1 text-[18px] opacity-60">s</span>
              </span>
            </div>
          ) : null}
        </Lamp>
      </div>
      <div className="pointer-events-none px-6 text-center" style={{ opacity: holding ? 0 : 1, transition: "opacity 200ms var(--ease)" }}>
        <p className="text-[15px] leading-snug ink-90">{note ?? "press and hold anywhere to turn the light on."}</p>
        <p className="mt-1 text-[12.5px] leading-snug ink-56">let go when it has been on as long as before. space works too.</p>
      </div>
    </div>
  );
}

/* ───────── reveal: both durations on one timeline, replayed side by side ───────── */

/** Both bars replay at the same speed-up, so the longer one visibly keeps going. */
const REPLAY_MS = 1400;

function Bar({ label, ms, scaleMs, color, delayMs }: { label: string; ms: number; scaleMs: number; color: string; delayMs: number }) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (reduced) return;
    const a = ref.current?.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], {
      duration: Math.max(1, (ms / scaleMs) * REPLAY_MS),
      delay: delayMs,
      easing: "linear",
      fill: "backwards",
    });
    return () => a?.cancel();
  }, [reduced, ms, scaleMs, delayMs]);
  return (
    <div>
      <div className="flex items-baseline justify-between text-[13px]">
        <span style={{ color }}>{label}</span>
        <span className="num">{describeMs(ms)}</span>
      </div>
      <div className="mt-1.5 h-4 overflow-hidden rounded-full bg-ink/8">
        <div ref={ref} className="h-full origin-left rounded-full" style={{ width: `${(ms / scaleMs) * 100}%`, background: color }} />
      </div>
    </div>
  );
}

function Reveal({ target, pick, score, scoreSlot }: RevealProps<TimeTarget, TimePick>) {
  const scaleMs = Math.max(target.ms, pick.ms) * 1.06;
  const ratio = target.ms > 0 ? pick.ms / target.ms : 0;
  return (
    <div className="absolute inset-0 bg-black text-ink">
      <div className="absolute inset-x-6 top-[13%] flex flex-col gap-4" style={{ animation: "tile-in 500ms var(--ease) both" }}>
        <p className="text-[12px] ink-56">how long each light stayed on</p>
        <Bar label="answer" ms={target.ms} scaleMs={scaleMs} color={ANSWER_COLOR} delayMs={250} />
        <Bar label="you" ms={pick.ms} scaleMs={scaleMs} color={yoursColor(score)} delayMs={250} />
        <p className="num text-[12.5px] ink-72">
          {describeDelta(target.ms, pick.ms)}
          <span className="ink-56"> · {ratio > 1 ? "you held too long" : ratio < 1 ? "you let go early" : "on the dot"}</span>
        </p>
      </div>
      <div className="absolute right-6 bottom-[96px] left-6">{scoreSlot}</div>
    </div>
  );
}

/* ───────── tile: the two durations as bars ───────── */
function Tile({ target, pick, score }: TileProps<TimeTarget, TimePick>) {
  const scale = Math.max(target.ms, pick?.ms ?? 0) * 1.05;
  const w = (ms: number) => (40 * ms) / scale;
  return (
    <svg viewBox="0 0 56 56" className="block h-full w-full" style={{ background: "#000" }} aria-hidden>
      <rect x="8" y="19" width={w(target.ms)} height="6" rx="3" fill={ANSWER_COLOR} />
      {pick ? <rect x="8" y="31" width={w(pick.ms)} height="6" rx="3" fill={yoursColor(score)} fillOpacity="0.9" /> : null}
    </svg>
  );
}

/** an open ring with a single moment sitting in its gap */
function Glyph({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M16 5.07A8 8 0 1 1 8 5.07" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="12" cy="4" r="1.5" fill="currentColor" />
    </svg>
  );
}

export const timeUI: GameUI<TimeTarget, TimePick> = {
  Stimulus,
  Ghost,
  Input,
  Reveal,
  Tile,
  Glyph,
  ownsSubmit: true,
};
