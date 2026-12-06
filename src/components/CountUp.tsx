"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Counts a number up from 0 with a soft ease-out, holding briefly at the start
 * so the reveal has a beat of suspense. Integer and decimals render in two
 * weights of ink: the integer at full strength, decimals dimmed.
 */
export function CountUp({
  value,
  decimals = 2,
  durationMs = 1600,
  delayMs = 350,
  onDone,
  className = "",
  dimDecimals = true,
}: {
  value: number;
  decimals?: number;
  durationMs?: number;
  delayMs?: number;
  onDone?: () => void;
  className?: string;
  dimDecimals?: boolean;
}) {
  const [shown, setShown] = useState(0);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setShown(value);
      doneRef.current?.();
      return;
    }
    let raf = 0;
    let start = 0;
    const tick = (t: number) => {
      if (!start) start = t;
      const elapsed = t - start - delayMs;
      if (elapsed < 0) {
        raf = requestAnimationFrame(tick);
        return;
      }
      const p = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - p, 4);
      setShown(value * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
      else doneRef.current?.();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, durationMs, delayMs]);

  const text = shown.toFixed(decimals);
  const [int, dec] = text.split(".");
  return (
    <span className={`num ${className}`} aria-label={value.toFixed(decimals)}>
      <span aria-hidden>{int}</span>
      {dec !== undefined ? (
        <span aria-hidden style={dimDecimals ? { opacity: 0.5 } : undefined}>
          .{dec}
        </span>
      ) : null}
    </span>
  );
}

/** A live countdown in seconds with dimmed hundredths (for timers). */
export function Seconds({ ms, className = "" }: { ms: number; className?: string }) {
  const v = Math.max(0, ms) / 1000;
  const [int, dec] = v.toFixed(2).split(".");
  return (
    <span className={`num ${className}`}>
      {int}
      <span style={{ opacity: 0.45 }}>.{dec}</span>
    </span>
  );
}
