"use client";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from "react";
import { clamp } from "@/lib/rng";
import type { GameUI, GhostProps, InputProps, RevealProps, StimulusProps, TileProps } from "../types";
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

/** Holds shorter than this are taps, not answers: they reset instead of submitting. */
const MIN_HOLD_MS = 80;

/** Ring geometry, in a 100×100 viewBox. */
const R = 44;
const STROKE = 3;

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

/* ───────── stimulus: a ring sweeps itself closed over exactly the target duration ───────── */
function Stimulus({ target }: StimulusProps<TimeTarget>) {
  const arcRef = useRef<SVGCircleElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const growRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  // Layout effect: the sweep starts before the first paint, i.e. the instant the ring appears.
  // This is the stimulus itself, so it runs under reduced motion too.
  useLayoutEffect(() => {
    const opts: KeyframeAnimationOptions = { duration: target.ms, easing: "linear", fill: "forwards" };
    const sweep = arcRef.current?.animate([{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], opts);
    const head = headRef.current?.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], opts);
    return () => {
      sweep?.cancel();
      head?.cancel();
    };
  }, [target.ms]);

  // decorative: the ring breathes outward as it closes
  useLayoutEffect(() => {
    if (reduced) return;
    const grow = growRef.current?.animate([{ transform: "scale(0.86)" }, { transform: "scale(1)" }], {
      duration: target.ms,
      easing: "cubic-bezier(0.2, 0.9, 0.25, 1)",
      fill: "forwards",
    });
    return () => grow?.cancel();
  }, [target.ms, reduced]);

  return (
    <div className="absolute inset-0 flex items-center justify-center bg-black">
      <div ref={growRef} className="relative aspect-square w-[min(300px,72vw)]">
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
          <circle cx="50" cy="50" r={R} fill="none" stroke={INK} strokeOpacity={0.08} strokeWidth={STROKE} />
          <circle
            ref={arcRef}
            cx="50"
            cy="50"
            r={R}
            fill="none"
            stroke={ACCENT}
            strokeWidth={STROKE}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray="100 100"
            strokeDashoffset={100}
            transform="rotate(-90 50 50)"
            style={{ filter: `drop-shadow(0 0 6px ${ACCENT})` }}
          />
        </svg>
        {/* the leading edge of the sweep */}
        <div ref={headRef} className="absolute inset-0">
          <span
            className="absolute left-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ top: `${50 - R}%`, background: ACCENT, boxShadow: `0 0 14px 2px ${ACCENT}` }}
          />
        </div>
      </div>
      <p className="absolute bottom-9 left-6 text-[12.5px] ink-56">watch.</p>
    </div>
  );
}

/* ───────── ghost: the closed ring lingers in the complementary hue, then fades ───────── */
function Ghost({ durationMs }: GhostProps<TimeTarget>) {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-black">
      <div className="relative aspect-square w-[min(300px,72vw)]">
        <svg
          viewBox="0 0 100 100"
          className="anim-ghost absolute inset-0 h-full w-full overflow-visible"
          style={{ animationDuration: `${durationMs}ms` }}
          aria-hidden
        >
          <circle cx="50" cy="50" r={R} fill="none" stroke={GHOST} strokeWidth={9} />
        </svg>
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 h-full w-full overflow-visible"
          style={{ animation: `fade-in ${durationMs}ms var(--ease) reverse both` }}
          aria-hidden
        >
          <circle cx="50" cy="50" r={R} fill="none" stroke={GHOST} strokeOpacity={0.9} strokeWidth={1.5} />
        </svg>
      </div>
    </div>
  );
}

/* ───────── input: hold anywhere; the ring grows while you hold; release submits ───────── */

type Hold = { src: "pointer" | "key"; id: number; t0: number };

/** ring scale for a hold of `elapsed` ms: a fixed, target-independent rate that fills the ring at the cap */
function holdScale(elapsed: number, capMs: number): number {
  const p = clamp(elapsed / capMs, 0, 1);
  return 0.14 + (0.86 * (1 - Math.exp(-3 * p))) / (1 - Math.exp(-3));
}

function Input({ submit, mode, disabled }: InputProps<TimeTarget, TimePick>) {
  const cap = holdCapMs(mode);
  const showNumbers = mode === "easy";
  const [holding, setHolding] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const hold = useRef<Hold | null>(null);
  const done = useRef(false);
  const raf = useRef(0);
  const capTimer = useRef(0);
  const ringRef = useRef<HTMLDivElement>(null);
  const readoutRef = useRef<HTMLSpanElement>(null);

  // handlers live in a ref so window listeners and timers always see the latest props
  const api = useRef({ begin: (_src: Hold["src"], _id: number) => {}, finish: () => {}, abort: () => {} });

  const paint = (elapsed: number) => {
    if (ringRef.current) ringRef.current.style.transform = `scale(${holdScale(elapsed, cap)})`;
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
      aria-label="press and hold, release to answer"
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onContextMenu={(e) => e.preventDefault()}
      className="no-touch-scroll absolute inset-0 flex items-center justify-center bg-black"
      style={{ pointerEvents: disabled ? "none" : undefined, WebkitTouchCallout: "none" }}
    >
      <div className="pointer-events-none relative aspect-square w-[min(300px,72vw)]" style={{ animation: "tile-in 480ms var(--ease) both" }}>
        {/* the outer bound: where a hold would auto-submit */}
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
          <circle cx="50" cy="50" r={R} fill="none" stroke={INK} strokeOpacity={0.08} strokeWidth={1} strokeDasharray="0.6 2.2" />
        </svg>
        <div
          ref={ringRef}
          className="absolute inset-0"
          style={{ transform: `scale(${holdScale(0, cap)})`, willChange: holding ? "transform" : undefined }}
        >
          <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            <circle
              cx="50"
              cy="50"
              r={R}
              fill={ACCENT}
              fillOpacity={holding ? 0.1 : 0.04}
              stroke={ACCENT}
              strokeWidth={holding ? STROKE : 2}
              style={{
                filter: holding ? `drop-shadow(0 0 8px ${ACCENT})` : undefined,
                transition: "fill-opacity 240ms var(--ease)",
              }}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>
        {/* idle: a slow pulse invites the press (decorative; reduced motion stills it) */}
        {!holding ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="h-3 w-3 rounded-full" style={{ background: ACCENT, animation: "breathe 1.6s var(--ease) infinite" }} />
          </div>
        ) : null}
        {showNumbers ? (
          <div
            className="absolute inset-0 flex items-center justify-center"
            style={{ opacity: holding ? 1 : 0, transition: "opacity 160ms var(--ease)" }}
          >
            <span className="num display text-[56px]">
              <span ref={readoutRef}>0.00</span>
              <span className="ml-1 text-[20px] ink-56">s</span>
            </span>
          </div>
        ) : null}
      </div>

      <div
        className="pointer-events-none absolute right-6 bottom-9 left-6"
        style={{ opacity: holding ? 0 : 1, transition: "opacity 240ms var(--ease)" }}
      >
        <p className="text-[15px] leading-snug ink-90">{note ?? "press and hold anywhere."}</p>
        <p className="mt-1 text-[12.5px] leading-snug ink-56">let go when it feels the same. space works too.</p>
      </div>
    </div>
  );
}

/* ───────── reveal: original as the outer ring, yours as the inner arc ───────── */

/** dash lengths (pathLength 100) for a ratio: the first lap, and any overflow lap */
function laps(ratio: number): { first: number; over: number } {
  const r = Math.max(0, ratio);
  return { first: Math.min(1, r) * 100, over: clamp(r - 1, 0, 1) * 100 };
}

function Reveal({ target, pick, scoreSlot }: RevealProps<TimeTarget, TimePick>) {
  const reduced = useReducedMotion();
  const firstRef = useRef<SVGCircleElement>(null);
  const overRef = useRef<SVGCircleElement>(null);
  const ratio = target.ms > 0 ? pick.ms / target.ms : 0;
  const { first, over } = laps(ratio);

  useEffect(() => {
    if (reduced) return;
    const ease = "cubic-bezier(0.2, 0.9, 0.25, 1)";
    const a = firstRef.current?.animate([{ strokeDashoffset: 100 }, { strokeDashoffset: 100 - first }], {
      duration: 900,
      delay: 200,
      easing: ease,
      fill: "backwards",
    });
    const b = overRef.current?.animate([{ strokeDashoffset: 100 }, { strokeDashoffset: 100 - over }], {
      duration: 600,
      delay: 1100,
      easing: ease,
      fill: "backwards",
    });
    return () => {
      a?.cancel();
      b?.cancel();
    };
  }, [reduced, first, over]);

  const inner = 33;
  return (
    <div className="absolute inset-0 bg-black text-ink">
      <div className="absolute top-[11%] left-1/2 -translate-x-1/2">
        <div className="relative aspect-square w-[min(260px,62vw)]" style={{ animation: "tile-in 600ms var(--ease) both" }}>
          <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            {/* start/stop line */}
            <line x1="50" y1="0" x2="50" y2="22" stroke={INK} strokeOpacity={0.2} strokeWidth={1} />
            {/* original: always one full lap */}
            <circle cx="50" cy="50" r={R} fill="none" stroke={ACCENT} strokeWidth={STROKE} style={{ filter: `drop-shadow(0 0 5px ${ACCENT})` }} />
            {/* yours: track, first lap, overflow lap */}
            <circle cx="50" cy="50" r={inner} fill="none" stroke={INK} strokeOpacity={0.08} strokeWidth={STROKE} />
            <circle
              ref={firstRef}
              cx="50"
              cy="50"
              r={inner}
              fill="none"
              stroke={INK}
              strokeOpacity={over > 0 ? 0.45 : 1}
              strokeWidth={STROKE}
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray="100 100"
              strokeDashoffset={100 - first}
              transform="rotate(-90 50 50)"
            />
            {over > 0 ? (
              <circle
                ref={overRef}
                cx="50"
                cy="50"
                r={inner}
                fill="none"
                stroke={INK}
                strokeWidth={STROKE}
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray="100 100"
                strokeDashoffset={100 - over}
                transform="rotate(-90 50 50)"
              />
            ) : null}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center text-[12px] leading-tight">
            <span style={{ opacity: 0.6 }}>{ratio > 1 ? "held long" : ratio < 1 ? "let go early" : "on the line"}</span>
            <span className="num mt-0.5">{describeDelta(target.ms, pick.ms)}</span>
          </div>
        </div>
      </div>
      <div className="absolute right-6 bottom-[96px] left-6">{scoreSlot}</div>
      <p className="absolute right-24 bottom-9 left-6 text-[12px] leading-tight">
        <span style={{ opacity: 0.6 }}>original</span> <span className="num">{describeMs(target.ms)}</span>
        <span style={{ opacity: 0.36 }}> · </span>
        <span style={{ opacity: 0.6 }}>yours</span> <span className="num">{describeMs(pick.ms)}</span>
        <span style={{ opacity: 0.36 }}> · </span>
        <span className="num">{describeDelta(target.ms, pick.ms)}</span>
      </p>
    </div>
  );
}

/* ───────── tile: the two rings, small ───────── */
function Tile({ target, pick }: TileProps<TimeTarget, TimePick>) {
  const { first, over } = laps(pick && target.ms > 0 ? pick.ms / target.ms : 0);
  return (
    <svg viewBox="0 0 56 56" className="block h-full w-full" style={{ background: "#000" }} aria-hidden>
      <circle cx="28" cy="28" r="20" fill="none" stroke={ACCENT} strokeWidth={2.4} />
      <circle cx="28" cy="28" r="13" fill="none" stroke={INK} strokeOpacity={0.1} strokeWidth={2.4} />
      {pick ? (
        <>
          <circle
            cx="28"
            cy="28"
            r="13"
            fill="none"
            stroke={INK}
            strokeOpacity={over > 0 ? 0.45 : 0.9}
            strokeWidth={2.4}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${first} 100`}
            transform="rotate(-90 28 28)"
          />
          {over > 0 ? (
            <circle
              cx="28"
              cy="28"
              r="13"
              fill="none"
              stroke={INK}
              strokeOpacity={0.9}
              strokeWidth={2.4}
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray={`${over} 100`}
              transform="rotate(-90 28 28)"
            />
          ) : null}
        </>
      ) : null}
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
