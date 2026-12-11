"use client";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react";
import { clamp } from "@/lib/rng";
import { startTone, type ToneHandle } from "@/lib/client/audio";
import { CircleButton } from "@/components/ui";
import type { GameUI, GhostProps, InputProps, Mode, RevealProps, StimulusProps, TileProps } from "../types";
import { ANSWER_COLOR, isHit, yoursColor } from "../marks";
import {
  SOUND_RANGE,
  describeHz,
  logPos,
  semitonesBetween,
  soundLogic,
  tidyHz,
  type SoundPick,
  type SoundTarget,
} from "./logic";

const ACCENT = soundLogic.accent; // #2EE6C5, hue ≈ 169°
/** The afterimage of the accent: its complement (hue ≈ 349°), lifted so a thin trace still reads on black. */
const GHOST = "#FF4D6D";
const INK = "#F4F3EF";

/** px of vertical drag per octave */
const OCTAVE_PX = 180;
/** how long an arrow-key or step-button blip sounds */
const BLIP_MS = 260;
/** how long the "play" button sounds your tone */
const LISTEN_MS = 1100;

/* ───────── shared bits ───────── */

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
 * A fixed visual scale for every mode (55–1760 Hz, five octaves), so a given
 * pitch always looks the same: low notes are long and lazy, high notes tight.
 */
const VIS_LO = 55;
const VIS_HI = 1760;
function visPos(hz: number): number {
  return clamp(Math.log(hz / VIS_LO) / Math.log(VIS_HI / VIS_LO), 0, 1);
}
/** whole cycles across the width: 1.25 at 55 Hz … ~12 at 1760 Hz (log scale) */
function cyclesFor(hz: number): number {
  return 1.25 * Math.pow(2, visPos(hz) * 3.3);
}

type WaveProps = {
  hz: number;
  color: string;
  /** 0–1 amplitude; changes ease in */
  level?: number;
  /** flip the trace vertically (the ghost) */
  invert?: boolean;
  /** scroll speed multiplier; 0 holds the wave still */
  drift?: number;
  lineWidth?: number;
  glow?: number;
  /**
   * Draw the same wave whatever the pitch: it only shows that a tone is sounding.
   * Used before the reveal, where a pitch-shaped wave would be a visual answer key.
   */
  neutral?: boolean;
  className?: string;
  style?: CSSProperties;
};

/** cycles and scroll rate of a neutral wave */
const NEUTRAL_CYCLES = 2.75;
const NEUTRAL_SPEED = 0.9;

/**
 * A live sine trace on a canvas. Device-pixel-ratio aware; the drawing loop
 * reads the latest props from a ref, so dragging the pitch never restarts it.
 * Reduced motion: no scrolling and no easing, but the trace still follows the pitch.
 */
function WaveCanvas(props: WaveProps) {
  const { className, style } = props;
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef(props);
  useEffect(() => {
    live.current = props;
  });
  const reduced = useReducedMotion();

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let raf = 0;
    let last = performance.now();
    let phase = 0;
    const cyclesOf = (p: WaveProps) => (p.neutral ? NEUTRAL_CYCLES : cyclesFor(p.hz));
    let cycles = cyclesOf(live.current);
    let level = live.current.level ?? 1;
    let drawn = "";

    const frame = (now: number) => {
      const p = live.current;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;

      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const bw = Math.max(1, Math.round(w * dpr));
      const bh = Math.max(1, Math.round(h * dpr));
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
        drawn = "";
      }

      const goalCycles = cyclesOf(p);
      const goalLevel = p.level ?? 1;
      if (reduced) {
        cycles = goalCycles;
        level = goalLevel;
      } else {
        cycles += (goalCycles - cycles) * (1 - Math.exp(-dt * 16));
        level += (goalLevel - level) * (1 - Math.exp(-dt * 10));
        const speed = p.neutral ? NEUTRAL_SPEED : 0.45 + visPos(p.hz) * 0.9;
        phase += dt * (p.drift ?? 1) * Math.PI * 2 * speed;
      }

      const key = `${bw}x${bh}|${cycles.toFixed(4)}|${level.toFixed(4)}|${phase.toFixed(4)}|${p.color}|${p.invert ? 1 : 0}`;
      if (key !== drawn && w > 0 && h > 0) {
        drawn = key;
        drawWave(ctx, w, h, dpr, {
          cycles,
          phase,
          level,
          color: p.color,
          invert: !!p.invert,
          lineWidth: p.lineWidth ?? 2.5,
          glow: p.glow ?? 14,
        });
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [reduced]);

  return <canvas ref={ref} aria-hidden className={className} style={{ display: "block", ...style }} />;
}

function drawWave(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  dpr: number,
  o: { cycles: number; phase: number; level: number; color: string; invert: boolean; lineWidth: number; glow: number },
) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const mid = h / 2;

  // a faint baseline
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgb(244 243 239 / 0.08)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, mid);
  ctx.lineTo(w, mid);
  ctx.stroke();

  const amp = o.level * (h / 2 - o.lineWidth - 4) * (o.invert ? -1 : 1);
  const step = Math.max(1, w / 480);
  ctx.beginPath();
  for (let x = 0; x <= w + step / 2; x += step) {
    const u = Math.min(1, x / w);
    // taper both ends so the trace dissolves into the edges
    const edge = Math.pow(Math.max(0, Math.sin(Math.PI * u)), 0.55);
    const y = mid - amp * edge * Math.sin(2 * Math.PI * o.cycles * u - o.phase);
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.lineWidth = o.lineWidth;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = o.color;
  ctx.shadowColor = o.color;
  ctx.shadowBlur = o.glow;
  ctx.stroke();
}

/** Plays a tone for a short while; restarting retunes the one already sounding. */
function useBlip() {
  const ref = useRef<{ tone: ToneHandle | null; timer: number } | null>(null);
  const [on, setOn] = useState(false);

  const stop = (fadeMs = 90) => {
    const b = ref.current;
    if (!b) return;
    window.clearTimeout(b.timer);
    b.tone?.stop(fadeMs);
    ref.current = null;
    setOn(false);
  };

  const play = (hz: number, ms: number) => {
    const b = ref.current;
    if (b) {
      window.clearTimeout(b.timer);
      b.tone?.setFreq(hz);
    } else {
      ref.current = { tone: startTone(hz), timer: 0 };
    }
    const cur = ref.current;
    if (cur) cur.timer = window.setTimeout(() => stop(), ms);
    setOn(true);
  };

  // never leave a tone running after unmount
  useEffect(
    () => () => {
      const b = ref.current;
      if (!b) return;
      window.clearTimeout(b.timer);
      b.tone?.stop(60);
      ref.current = null;
    },
    [],
  );

  return { play, stop, on };
}

/* ───────── stimulus: the tone plays, its waveform drifts across the stage ───────── */
function Stimulus({ target, durationMs }: StimulusProps<SoundTarget>) {
  const [silent, setSilent] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);

  // Start in the effect, stop in its cleanup: strict mode's double mount gets a clean pair.
  useEffect(() => {
    const tone = startTone(target.hz);
    if (!tone) setSilent(true);
    const t = window.setTimeout(() => tone?.stop(80), durationMs);
    return () => {
      window.clearTimeout(t);
      tone?.stop(60);
    };
  }, [target.hz, durationMs]);

  // the waveform is the clock: a hairline drains under it for the length of the tone
  useEffect(() => {
    const a = barRef.current?.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], {
      duration: durationMs,
      easing: "linear",
      fill: "forwards",
    });
    return () => a?.cancel();
  }, [durationMs]);

  return (
    <div className="absolute inset-0 bg-black" style={{ animation: "fade-in 160ms var(--ease) both" }}>
      {/* neutral: the wave says "a tone is playing", never which one. listen. */}
      <WaveCanvas hz={target.hz} neutral color={ACCENT} className="absolute inset-x-0 top-[26%] h-[36%] w-full" />
      <div className="absolute inset-x-6 top-[66%]">
        <div className="h-[2px] overflow-hidden rounded-full bg-ink/8">
          <div ref={barRef} className="h-full origin-left" style={{ background: ACCENT, opacity: 0.7 }} />
        </div>
        <p className="mt-4 text-[12.5px] ink-56">
          {silent ? "no audio on this device. the round still counts." : "listen."}
        </p>
      </div>
    </div>
  );
}

/* ───────── ghost: the inverted trace, in the complementary hue, fading ───────── */
function Ghost({ target, durationMs }: GhostProps<SoundTarget>) {
  return (
    <div className="absolute inset-0 bg-black">
      <div className="anim-ghost absolute inset-x-0 top-[26%] h-[36%]" style={{ animationDuration: `${durationMs}ms` }}>
        <WaveCanvas hz={target.hz} neutral color={GHOST} invert drift={0} lineWidth={7} glow={28} className="h-full w-full" />
      </div>
      <div
        className="absolute inset-x-0 top-[26%] h-[36%]"
        style={{ animation: `fade-in ${durationMs}ms var(--ease) reverse both` }}
      >
        <WaveCanvas hz={target.hz} neutral color={GHOST} invert drift={0} lineWidth={1.5} glow={8} level={0.92} className="h-full w-full" />
      </div>
    </div>
  );
}

/* ───────── input: drag anywhere to retune a live tone ───────── */

type Drag = { id: number; y0: number; oct0: number; tone: ToneHandle | null };

function Input({ pick, setPick, mode, disabled }: InputProps<SoundTarget, SoundPick>) {
  const [lo, hi] = SOUND_RANGE[mode];
  const [dragging, setDragging] = useState(false);
  const [touched, setTouched] = useState(false);
  const drag = useRef<Drag | null>(null);
  const hzRef = useRef(pick.hz);
  const blip = useBlip();
  const blipRef = useRef(blip);
  useEffect(() => {
    blipRef.current = blip;
  });

  // follow picks set from outside (the engine seeds the starting pick)
  useEffect(() => {
    if (!drag.current) hzRef.current = pick.hz;
  }, [pick.hz]);

  const commit = (hz: number) => {
    hzRef.current = hz;
    setPick({ hz: tidyHz(hz) });
  };

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || drag.current) return; // one finger at a time
    e.currentTarget.setPointerCapture(e.pointerId);
    blip.stop(40);
    drag.current = { id: e.pointerId, y0: e.clientY, oct0: Math.log2(hzRef.current), tone: startTone(hzRef.current) };
    setDragging(true);
    setTouched(true);
  };

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const want = Math.pow(2, d.oct0 + (d.y0 - e.clientY) / OCTAVE_PX);
    const hz = clamp(want, lo, hi);
    if (hz !== want) {
      // pinned at an end: re-anchor so reversing direction responds at once
      d.oct0 = Math.log2(hz);
      d.y0 = e.clientY;
    }
    d.tone?.setFreq(hz);
    commit(hz);
  };

  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    d.tone?.stop(120);
    drag.current = null;
    setDragging(false);
  };

  /** Move by `semis` semitones and let the new tone sound briefly. */
  const stepBy = (semis: number) => {
    if (disabled || drag.current) return;
    const hz = clamp(hzRef.current * Math.pow(2, semis / 12), lo, hi);
    hzRef.current = hz;
    setPick({ hz: tidyHz(hz) });
    setTouched(true);
    blipRef.current.play(hz, BLIP_MS);
  };
  const stepRef = useRef(stepBy);
  useEffect(() => {
    stepRef.current = stepBy;
  });

  // arrow keys: a semitone per press, an octave with shift
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      if ((e.target as HTMLElement | null)?.tagName === "INPUT") return;
      e.preventDefault();
      stepRef.current((e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 12 : 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /** Hear the current pick without changing it. */
  const listen = () => {
    if (disabled || drag.current) return;
    setTouched(true);
    blipRef.current.play(hzRef.current, LISTEN_MS);
  };

  // stop a held tone if the round ends mid-drag (e.g. the brutal input timer)
  useEffect(
    () => () => {
      drag.current?.tone?.stop(60);
      drag.current = null;
    },
    [],
  );

  const sounding = dragging || blip.on;
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="pitch"
      aria-valuemin={Math.round(lo)}
      aria-valuemax={Math.round(hi)}
      aria-valuenow={Math.round(pick.hz)}
      aria-valuetext={describeHz(pick.hz)}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onLostPointerCapture={onUp}
      onContextMenu={(e) => e.preventDefault()}
      className="no-touch-scroll absolute inset-0 bg-black outline-none"
      style={{ cursor: dragging ? "grabbing" : "ns-resize", pointerEvents: disabled ? "none" : undefined }}
    >
      <div
        className="pointer-events-none absolute top-[84px] left-6 max-w-[230px]"
        style={{ animation: "rise 520ms var(--ease) both", opacity: sounding ? 0.35 : 1, transition: "opacity 240ms var(--ease)" }}
      >
        <p className="text-[15px] leading-snug ink-90">{touched ? "keep tuning by ear." : "hold anywhere to play your tone."}</p>
        <p className="mt-1 text-[12.5px] leading-snug ink-56">
          drag up for higher, down for lower. or use the buttons, or the arrow keys.
        </p>
      </div>

      {/* live, and the same shape at every pitch: it moves only while your tone sounds */}
      <WaveCanvas
        hz={pick.hz}
        neutral
        color={INK}
        level={sounding ? 1 : 0.04}
        drift={sounding ? 1 : 0}
        glow={sounding ? 12 : 0}
        lineWidth={2}
        className="pointer-events-none absolute top-[34%] left-0 h-[24%] w-[calc(100%-72px)]"
      />

      <div className="absolute bottom-[132px] left-6 flex items-center gap-2" style={{ pointerEvents: disabled ? "none" : undefined }}>
        <StepButton label="one semitone lower" onPress={() => stepBy(-1)}>
          <Chevron down />
        </StepButton>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={listen}
          className="pressable flex h-11 items-center gap-2 rounded-full bg-ink/10 px-4 text-[13.5px] hover:bg-ink/16"
        >
          <PlayGlyph /> play mine
        </button>
        <StepButton label="one semitone higher" onPress={() => stepBy(1)}>
          <Chevron />
        </StepButton>
      </div>

      <PitchRuler hz={pick.hz} mode={mode} active={sounding} />

      <div className="pointer-events-none absolute bottom-9 left-6">
        <p className="text-[12px] ink-56">yours</p>
        <p className="num display mt-1 text-[64px]">
          {Math.round(pick.hz)}
          <span className="ml-1.5 text-[20px] ink-56">Hz</span>
        </p>
      </div>
    </div>
  );
}

/** A slim log-scale ruler on the right: a tick every whole tone, labels on each A. */
function PitchRuler({ hz, mode, active }: { hz: number; mode: Mode; active: boolean }) {
  const [lo, hi] = SOUND_RANGE[mode];
  const ticks: { pos: number; major: boolean; label?: string }[] = [];
  // walk whole tones from the A at or below `lo`
  const a0 = 55 * Math.pow(2, Math.floor(Math.log2(lo / 55)));
  for (let k = 0; ; k++) {
    const f = a0 * Math.pow(2, (2 * k) / 12);
    if (f > hi * 1.0001) break;
    if (f < lo * 0.9999) continue;
    const major = k % 6 === 0;
    ticks.push({ pos: logPos(f, mode), major, label: major ? String(Math.round(f)) : undefined });
  }
  const at = clamp(logPos(hz, mode), 0, 1);
  return (
    <div className="pointer-events-none absolute top-[84px] right-6 bottom-[120px] w-[44px]" aria-hidden>
      <div className="absolute top-0 right-0 bottom-0 w-px bg-ink/12" />
      {ticks.map((t) => (
        <div key={t.pos} className="absolute right-0 flex items-center gap-1.5" style={{ top: `${(1 - t.pos) * 100}%`, transform: "translateY(-50%)" }}>
          {t.label ? <span className="num text-[9.5px] ink-36">{t.label}</span> : null}
          <span className="block h-px bg-ink" style={{ width: t.major ? 10 : 5, opacity: t.major ? 0.36 : 0.2 }} />
        </div>
      ))}
      {/* the marker */}
      <div
        className="absolute right-[-4px] flex items-center"
        style={{ top: `${(1 - at) * 100}%`, transform: "translateY(-50%)" }}
      >
        <span
          className="block h-[2px] rounded-full"
          style={{
            width: active ? 30 : 22,
            background: ACCENT,
            boxShadow: `0 0 ${active ? 12 : 6}px ${ACCENT}`,
            transition: "width 200ms var(--ease-pop), box-shadow 200ms var(--ease)",
          }}
        />
        <span className="ml-[-1px] block h-2 w-2 rounded-full" style={{ background: ACCENT }} />
      </div>
    </div>
  );
}

/* ───────── reveal: the two waves, stacked ───────── */

/** "12 Hz off" */
function describeHzGap(targetHz: number, pickHz: number): string {
  const gap = Math.round(Math.abs(pickHz - targetHz));
  return gap === 0 ? "same hertz" : `${gap} Hz off`;
}

/** "+1.3 semitones", "−40 cents", "dead on" */
function describeInterval(st: number): string {
  const cents = Math.round(st * 100);
  if (cents === 0) return "dead on";
  const sign = st > 0 ? "+" : "−";
  if (Math.abs(cents) < 100) return `${sign}${Math.abs(cents)} cents`;
  const n = Math.abs(st).toFixed(1);
  return `${sign}${n} ${n === "1.0" ? "semitone" : "semitones"}`;
}

function Reveal({ target, pick, score, scoreSlot }: RevealProps<SoundTarget, SoundPick>) {
  const blip = useBlip();
  const [which, setWhich] = useState<"answer" | "you" | null>(null);
  const st = semitonesBetween(target.hz, pick.hz);
  const mine = yoursColor(score);
  const play = (w: "answer" | "you") => {
    setWhich(w);
    blip.play(w === "answer" ? target.hz : pick.hz, 1100);
  };
  const playing = blip.on ? which : null;

  return (
    <div className="absolute inset-0 bg-black text-ink">
      <div className="absolute inset-x-0 top-[11%] flex flex-col gap-3" style={{ animation: "rise 520ms var(--ease) both" }}>
        <WaveRow label="answer" hz={target.hz} color={ANSWER_COLOR} playing={playing === "answer"} onPlay={() => play("answer")} />
        <WaveRow label="you" hz={pick.hz} color={mine} playing={playing === "you"} onPlay={() => play("you")} />
      </div>
      <div className="absolute right-6 bottom-[96px] left-6">{scoreSlot}</div>
      <p className="absolute bottom-9 left-6 text-[12px] leading-tight">
        <span style={{ opacity: 0.6 }}>{st > 0 ? "yours ran high" : st < 0 ? "yours ran low" : "difference"}</span>
        <br />
        <span className="num" style={{ color: isHit(score) ? ANSWER_COLOR : mine }}>
          {describeInterval(st)} · {describeHzGap(target.hz, pick.hz)}
        </span>
      </p>
    </div>
  );
}

function WaveRow({
  label,
  hz,
  color,
  playing,
  onPlay,
}: {
  label: string;
  hz: number;
  color: string;
  playing: boolean;
  onPlay: () => void;
}) {
  return (
    <div className="relative">
      <div className="flex items-center justify-between px-6">
        <p className="text-[12px]">
          <span style={{ color }}>{label}</span> <span className="num">{describeHz(hz)}</span>
        </p>
        <CircleButton size={40} tone="glass" label={`play ${label}`} onClick={onPlay}>
          <PlayGlyph />
        </CircleButton>
      </div>
      <WaveCanvas
        hz={hz}
        color={color}
        level={playing ? 1 : 0.8}
        drift={playing ? 1 : 0.35}
        glow={playing ? 16 : 8}
        lineWidth={2}
        className="h-[84px] w-full"
      />
    </div>
  );
}

/** A round step button that doesn't start a drag on the stage behind it. */
function StepButton({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={onPress}
      className="pressable flex h-11 w-11 items-center justify-center rounded-full bg-ink/10 hover:bg-ink/16"
    >
      {children}
    </button>
  );
}

function Chevron({ down }: { down?: boolean }) {
  return (
    <svg width={14} height={14} viewBox="0 0 14 14" fill="none" aria-hidden style={{ transform: down ? "rotate(180deg)" : undefined }}>
      <path d="M3 9l4-4 4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PlayGlyph() {
  return (
    <svg width={12} height={12} viewBox="0 0 12 12" fill="none" aria-hidden>
      <path d="M3 1.8v8.4c0 .4.4.6.7.4l6.4-4.2a.5.5 0 0 0 0-.8L3.7 1.4c-.3-.2-.7 0-.7.4z" fill="currentColor" />
    </svg>
  );
}

/* ───────── tile: two short waves at the heights of the original and yours ───────── */
function tileWave(hz: number): string {
  const p = visPos(hz);
  const y0 = 46 - p * 36;
  const cycles = 1.5 + p * 2.5;
  const pts: string[] = [];
  for (let i = 0; i <= 40; i++) {
    const u = i / 40;
    const y = y0 - 2.6 * Math.sin(2 * Math.PI * cycles * u);
    pts.push(`${(8 + u * 40).toFixed(2)} ${y.toFixed(2)}`);
  }
  return `M${pts.join("L")}`;
}

function Tile({ target, pick, score }: TileProps<SoundTarget, SoundPick>) {
  return (
    <svg viewBox="0 0 56 56" className="block h-full w-full" style={{ background: "#000" }} aria-hidden>
      <path d={tileWave(target.hz)} stroke={ANSWER_COLOR} strokeWidth={1.8} fill="none" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="3 2.4" />
      {pick ? (
        <path
          d={tileWave(pick.hz)}
          stroke={yoursColor(score)}
          strokeOpacity={0.85}
          strokeWidth={1.4}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
    </svg>
  );
}

/** a sine that fades out as it travels: a tone, and its afterimage */
function Glyph({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M2 12Q4.5 1 7 12Q9.5 21 12 12Q14.5 6 17 12Q19.5 15 22 12"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export const soundUI: GameUI<SoundTarget, SoundPick> = {
  Stimulus,
  Ghost,
  Input,
  Reveal,
  Tile,
  Glyph,
};
