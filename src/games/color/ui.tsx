"use client";
import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { afterimageOf, inkOn, toCss, type HSB } from "@/lib/color-math";
import { clamp } from "@/lib/rng";
import { sfx } from "@/lib/client/audio";
import type { GameUI, InputProps, RevealProps, StimulusProps, GhostProps, TileProps } from "../types";
import { colorLogic } from "./logic";

const INK = { dark: "#0a0a0a", light: "#F4F3EF" } as const;

/* ───────── stimulus: the colour takes the whole stage ───────── */
function Stimulus({ target }: StimulusProps<HSB>) {
  return (
    <div
      className="absolute inset-0"
      style={{ background: toCss(target), animation: "fade-in 160ms var(--ease) both" }}
    />
  );
}

/* ───────── ghost: the complementary afterimage blooms on black ───────── */
function Ghost({ target, durationMs }: GhostProps<HSB>) {
  const ghost = toCss(afterimageOf(target));
  return (
    <div className="absolute inset-0 bg-black">
      <div
        className="anim-ghost absolute inset-[-10%]"
        style={{
          background: `radial-gradient(60% 50% at 50% 46%, ${ghost} 0%, transparent 72%)`,
          animationDuration: `${durationMs}ms`,
        }}
      />
    </div>
  );
}

/* ───────── input: three inset rails ───────── */
type Channel = "h" | "s" | "b";
const CHANNELS: { key: Channel; label: string; max: number }[] = [
  { key: "h", label: "hue", max: 360 },
  { key: "s", label: "saturation", max: 100 },
  { key: "b", label: "brightness", max: 100 },
];

function railGradient(key: Channel, c: HSB): string {
  if (key === "h") {
    const stops = Array.from({ length: 13 }, (_, i) => `hsl(${i * 30} 100% 50%)`);
    return `linear-gradient(to bottom, ${stops.join(", ")})`;
  }
  if (key === "s") return `linear-gradient(to bottom, ${toCss({ ...c, s: 100 })}, ${toCss({ ...c, s: 0 })})`;
  return `linear-gradient(to bottom, ${toCss({ ...c, b: 100 })}, #000)`;
}

/** position 0 (top) … 1 (bottom) for a channel value */
function toPos(key: Channel, v: number): number {
  return key === "h" ? v / 360 : 1 - v / 100;
}
function fromPos(key: Channel, p: number): number {
  const q = clamp(p, 0, 1);
  return key === "h" ? Math.min(359.9, q * 360) : (1 - q) * 100;
}

function Rail({
  channel,
  pick,
  onChange,
  ink,
  railsAfter,
}: {
  channel: (typeof CHANNELS)[number];
  pick: HSB;
  onChange: (next: HSB) => void;
  ink: "dark" | "light";
  /** how many rails sit to the right of this one; the drag label clears them all */
  railsAfter: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const lastTick = useRef(0);
  const { key } = channel;
  const value = pick[key];

  const setFromY = useCallback(
    (clientY: number) => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const v = fromPos(key, (clientY - r.top) / r.height);
      const now = performance.now();
      if (now - lastTick.current > 45) {
        sfx.tick();
        lastTick.current = now;
      }
      onChange({ ...pick, [key]: v });
    },
    [key, onChange, pick],
  );

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    setFromY(e.clientY);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (dragging) setFromY(e.clientY);
  };
  const onUp = () => setDragging(false);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 10 : 1;
    const dir = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    if (!dir) return;
    e.preventDefault();
    // up = towards the top of the rail
    const delta = key === "h" ? dir * step : -dir * step;
    const next = key === "h" ? (((value + delta) % 360) + 360) % 360 : clamp(value + delta, 0, 100);
    onChange({ ...pick, [key]: next });
  };

  const pos = toPos(key, value);
  return (
    <div className="relative h-full w-[30px]">
      <div
        ref={ref}
        role="slider"
        tabIndex={0}
        aria-label={channel.label}
        aria-valuemin={0}
        aria-valuemax={channel.max}
        aria-valuenow={Math.round(value)}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onKey}
        className="no-touch-scroll absolute inset-0 rounded-full shadow-[inset_0_0_0_1px_rgb(255_255_255/0.14),0_6px_20px_rgb(0_0_0/0.22)]"
        style={{ background: railGradient(key, pick) }}
      />
      {/* handle: a ring, filled with the current colour */}
      <div
        className="pointer-events-none absolute left-1/2 h-[34px] w-[34px] rounded-full border-[3px] border-white shadow-[0_2px_10px_rgb(0_0_0/0.3)]"
        style={{
          top: `calc(15px + (100% - 30px) * ${pos})`,
          background: toCss(pick),
          transform: `translate(-50%, -50%) scale(${dragging ? 1.18 : 1})`,
          transition: "transform 200ms var(--ease-pop)",
        }}
      />
      {dragging ? (
        <span
          className="pointer-events-none absolute -translate-y-1/2 whitespace-nowrap text-[12px]"
          style={{
            left: 44 + railsAfter * 42, // rail 30px + gap 12px
            top: `calc(15px + (100% - 30px) * ${pos})`,
            color: INK[ink],
            opacity: 0.75,
          }}
        >
          {channel.label} <span className="num">{Math.round(value)}</span>
        </span>
      ) : null}
    </div>
  );
}

function Input({ pick, setPick, disabled }: InputProps<HSB, HSB>) {
  const ink = inkOn(pick);
  return (
    <div className="absolute inset-0" style={{ background: toCss(pick), transition: "background-color 80ms linear" }}>
      <div
        className="absolute top-[84px] bottom-[112px] left-6 flex gap-3"
        style={{ animation: "rise 520ms var(--ease) both", pointerEvents: disabled ? "none" : undefined }}
      >
        {CHANNELS.map((ch, i) => (
          <Rail
            key={ch.key}
            channel={ch}
            pick={pick}
            onChange={setPick}
            ink={ink}
            railsAfter={CHANNELS.length - 1 - i}
          />
        ))}
      </div>
      <p className="num absolute bottom-9 left-6 text-[12px]" style={{ color: INK[ink], opacity: 0.55 }}>
        {colorLogic.describePick(pick)}
      </p>
    </div>
  );
}

/* ───────── reveal: original field, your colour as a disc ───────── */
function Reveal({ target, pick, scoreSlot }: RevealProps<HSB, HSB>) {
  const ink = inkOn(target);
  const pickInk = inkOn(pick);
  return (
    <div className="absolute inset-0" style={{ background: toCss(target), color: INK[ink] }}>
      <div className="absolute top-[13%] left-1/2 -translate-x-1/2">
        <div
          className="relative flex aspect-square w-[min(260px,62vw)] items-end justify-center rounded-full pb-[18%] shadow-[0_30px_60px_-20px_rgb(0_0_0/0.45)]"
          style={{ background: toCss(pick), color: INK[pickInk], animation: "tile-in 600ms var(--ease) both" }}
        >
          <span className="text-center text-[12px] leading-tight">
            <span style={{ opacity: 0.6 }}>yours</span>
            <br />
            <span className="num">{colorLogic.describePick(pick)}</span>
          </span>
        </div>
      </div>
      <div className="absolute right-6 bottom-[96px] left-6">{scoreSlot}</div>
      <p className="absolute bottom-9 left-6 text-[12px] leading-tight">
        <span style={{ opacity: 0.6 }}>original</span>
        <br />
        <span className="num">{colorLogic.describeTarget(target)}</span>
      </p>
    </div>
  );
}

/* ───────── tile: original square with your disc inside ───────── */
function Tile({ target, pick }: TileProps<HSB, HSB>) {
  return (
    <div className="relative h-full w-full" style={{ background: toCss(target) }}>
      {pick ? (
        <div className="absolute inset-[22%] rounded-full shadow-[0_2px_8px_rgb(0_0_0/0.25)]" style={{ background: toCss(pick) }} />
      ) : null}
    </div>
  );
}

/** three overlapping rings: additive colour */
function Glyph({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="9" cy="9.5" r="5.5" stroke="currentColor" strokeWidth="2" />
      <circle cx="15" cy="9.5" r="5.5" stroke="currentColor" strokeWidth="2" />
      <circle cx="12" cy="14.6" r="5.5" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

export const colorUI: GameUI<HSB, HSB> = {
  Stimulus,
  Ghost,
  Input,
  Reveal,
  Tile,
  Glyph,
  inkFor: (target, pick, phase) => (phase === "input" && pick ? inkOn(pick) : inkOn(target)),
};
