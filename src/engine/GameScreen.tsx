"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import type { GameId, Mode, RunKind } from "@/games/types";
import { ROUNDS } from "@/games/types";
import { GAME_LOGIC } from "@/games/registry";
import { GAME_UI } from "@/games/ui-registry";
import { roundLine, totalLine } from "@/lib/copy";
import { shareOrCopy, shareText } from "@/lib/share";
import { api } from "@/lib/client/api";
import { getDailyRecord, getDeviceId, getInitials, normalizeInitials, type DailyRecord } from "@/lib/client/device";
import { sfx } from "@/lib/client/audio";
import { CountUp, Seconds } from "@/components/CountUp";
import { ModeSwitch } from "@/components/ModeSwitch";
import { GameIcon } from "@/components/GameIcon";
import { Leaderboard } from "@/components/Leaderboard";
import { AdSlot } from "@/components/ads/AdSlot";
import { noteRunFinished, requestBreak, setPlaying } from "@/lib/ads/client";
import { Arrow, CircleButton, CloseIcon, Pill, PillLink, SubmitGlyph } from "@/components/ui";
import { COUNTDOWN_STEP_MS, COUNTDOWN_WORDS, GHOST_MS, useRun, type RunState } from "./useRun";

/** Set when this daily is one of several chosen in the daily hub, played back to back. */
export type DailyQueueInfo = {
  /** 1-based place of this game in the queue */
  position: number;
  size: number;
  /** name of the next game, if any */
  next?: string;
  /** go to the next game, or back to the hub after the last */
  onNext: () => void;
};

export type ChallengeInfo = {
  code: string;
  creatorInitials: string;
  creatorTotal: number;
  mode: Mode;
  players: number;
};

export function GameScreen({
  game,
  initialMode = "easy",
  daily = false,
  today,
  challenge,
  dailyQueue,
}: {
  game: GameId;
  initialMode?: Mode;
  daily?: boolean;
  dailyQueue?: DailyQueueInfo;
  /** today's daily date (YYYY-MM-DD), computed on the server in DAILY_TZ */
  today: string;
  challenge?: ChallengeInfo;
}) {
  const logic = GAME_LOGIC[game];
  const ui = GAME_UI[game];
  const kind: RunKind = challenge ? "challenge" : daily ? "daily" : "solo";
  const run = useRun(logic, {
    mode: challenge?.mode ?? (logic.modes.includes(initialMode) ? initialMode : logic.modes[0]!),
    kind,
    code: challenge?.code,
  });
  const { state, pick } = run;
  const target = state.targets[state.round];
  const immersive = state.phase !== "intro" && state.phase !== "error";

  const ink: "light" | "dark" =
    (state.phase === "stimulus" || state.phase === "input" || state.phase === "reveal") && target && ui.inkFor
      ? ui.inkFor(target, pick, state.phase)
      : "light";
  const inkColor = ink === "dark" ? "#0a0a0a" : "#F4F3EF";

  // Ads: nothing ad-related shows or loads from "start" until the results screen.
  const playing = immersive && state.phase !== "results";
  useEffect(() => {
    setPlaying(playing);
  }, [playing]);
  useEffect(() => () => setPlaying(false), []);
  useEffect(() => {
    if (state.phase === "results") noteRunFinished();
  }, [state.phase]);

  // Keyboard: Enter submits / advances, Escape quits.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === "Enter") {
        if (state.phase === "input" && !ui.ownsSubmit) run.submitPick();
        else if (state.phase === "reveal") run.next();
      } else if (e.key === "Escape" && immersive && state.phase !== "results") {
        run.reset();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state.phase, immersive, ui.ownsSubmit, run]);

  return (
    <div
      className={`relative mx-auto w-full overflow-hidden bg-stage md:my-4 md:w-[var(--stage-w)] md:rounded-[var(--radius-card)] md:shadow-[0_0_0_1px_rgb(244_243_239/0.06),0_40px_90px_-20px_rgb(0_0_0/0.9)] ${
        immersive
          ? "max-md:fixed max-md:inset-x-0 max-md:top-[var(--sat)] max-md:bottom-[var(--sab)] max-md:z-40"
          : "min-h-[calc(100dvh-76px)] md:min-h-0"
      } md:h-[min(var(--stage-h),var(--stage-max-h))]`}
      style={{ ["--overlay-ink" as string]: inkColor }}
    >
      {state.phase === "intro" ? (
        <Intro run={run} logic={logic} Glyph={ui.Glyph} kind={kind} today={today} challenge={challenge} dailyQueue={dailyQueue} />
      ) : null}

      {state.phase === "loading" ? (
        <Center>
          <span className="h-3 w-3 rounded-full bg-ink" style={{ animation: "breathe 1.2s var(--ease) infinite" }} />
        </Center>
      ) : null}

      {state.phase === "countdown" ? <Countdown key={`cd-${state.round}`} /> : null}

      {state.phase === "stimulus" && target ? (
        <>
          <ui.Stimulus
            target={target}
            mode={state.mode}
            round={state.round}
            durationMs={logic.stimulusMs(target, state.mode)}
          />
          {logic.stimulusLabel ? (
            <PhaseTimer
              key={`st-${state.round}`}
              totalMs={logic.stimulusMs(target, state.mode)}
              label={logic.stimulusLabel}
            />
          ) : null}
        </>
      ) : null}

      {state.phase === "ghost" && target ? <ui.Ghost target={target} durationMs={GHOST_MS} mode={state.mode} /> : null}

      {state.phase === "input" && target ? (
        <>
          <ui.Input
            target={target}
            pick={pick}
            setPick={run.setPick}
            submit={run.submitPick}
            mode={state.mode}
            round={state.round}
            disabled={false}
          />
          {logic.inputTimerMs(state.mode) ? (
            <InputTimerBar key={`it-${state.round}`} totalMs={logic.inputTimerMs(state.mode)!} />
          ) : null}
          {!ui.ownsSubmit ? (
            <div className="absolute right-6 bottom-6 z-20 anim-tile" style={{ animationDelay: "120ms" }}>
              <CircleButton label="lock it in" onClick={() => run.submitPick()} tone={ink === "dark" ? "dark" : "light"}>
                <SubmitGlyph />
              </CircleButton>
            </div>
          ) : null}
        </>
      ) : null}

      {state.phase === "reveal" && target ? (
        <RevealPhase run={run} logic={logic} ui={ui} target={target} />
      ) : null}

      {state.phase === "results" ? (
        <Results run={run} logic={logic} ui={ui} today={today} dailyQueue={dailyQueue} />
      ) : null}

      {state.phase === "error" ? (
        <Center>
          <div className="flex max-w-[300px] flex-col items-center gap-5 text-center">
            <p className="text-[18px] leading-snug">{state.error?.message ?? "something went wrong."}</p>
            <div className="flex gap-3">
              <Pill variant="ghost" onClick={run.reset}>
                back
              </Pill>
              {dailyQueue ? (
                <Pill onClick={dailyQueue.onNext} arrow>
                  {dailyQueue.next ? `skip to ${dailyQueue.next}` : "back to daily"}
                </Pill>
              ) : null}
            </div>
          </div>
        </Center>
      ) : null}

      {/* overlay chrome during play */}
      {immersive && state.phase !== "results" && state.phase !== "loading" ? (
        <div
          className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between px-6 pt-6"
          style={{ color: "var(--overlay-ink)" }}
        >
          <span className="tracked num text-[12px]" style={{ opacity: 0.6 }}>
            {state.round + 1} / {ROUNDS}
          </span>
          <button
            onClick={run.reset}
            aria-label="quit run"
            className="pressable pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full"
            style={{ background: ink === "dark" ? "rgb(0 0 0 / 0.1)" : "rgb(244 243 239 / 0.1)" }}
          >
            <CloseIcon />
          </button>
        </div>
      ) : null}
    </div>
  );
}

/* ───────────────────────── pieces ───────────────────────── */

function Center({ children }: { children: ReactNode }) {
  return <div className="absolute inset-0 flex items-center justify-center p-8">{children}</div>;
}

function Countdown() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const ts = COUNTDOWN_WORDS.slice(1).map((_, k) =>
      window.setTimeout(() => setI(k + 1), (k + 1) * COUNTDOWN_STEP_MS),
    );
    return () => ts.forEach((t) => window.clearTimeout(t));
  }, []);
  return (
    <Center>
      <span key={i} className="anim-word display text-[84px]">
        {COUNTDOWN_WORDS[i]}
      </span>
    </Center>
  );
}

/** Big draining countdown shown during the stimulus. */
function PhaseTimer({ totalMs, label }: { totalMs: number; label: string }) {
  const [left, setLeft] = useState(totalMs);
  useEffect(() => {
    const start = performance.now();
    let raf = 0;
    const tick = () => {
      const l = totalMs - (performance.now() - start);
      setLeft(l);
      if (l > 0) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [totalMs]);
  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-16 z-20 flex flex-col items-end px-6 text-right"
      style={{ color: "var(--overlay-ink)" }}
    >
      <Seconds ms={left} className="display text-[88px]" />
      <span className="mt-1 text-[12.5px]" style={{ opacity: 0.6 }}>
        {label}
      </span>
    </div>
  );
}

/** A hairline that drains across the top while the input clock runs. */
function InputTimerBar({ totalMs }: { totalMs: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], {
      duration: totalMs,
      easing: "linear",
      fill: "forwards",
    });
  }, [totalMs]);
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-30 h-[3px]">
      <div ref={ref} className="h-full origin-left" style={{ background: "var(--overlay-ink)", opacity: 0.85 }} />
    </div>
  );
}

type RunApi = ReturnType<typeof useRun>;
type Logic = (typeof GAME_LOGIC)[GameId];
type UI = (typeof GAME_UI)[GameId];

function RevealPhase({ run, logic, ui, target }: { run: RunApi; logic: Logic; ui: UI; target: unknown }) {
  const { state } = run;
  const score = state.scores[state.round] ?? 0;
  const p = state.picks[state.round];
  const seed = state.session?.seed ?? "";
  const line = roundLine(logic.roundLines, score, `${seed}:${state.round}`);
  const bad = score < 3;

  const slot = (
    <div className="flex flex-col gap-1">
      <CountUp value={score} className="display text-[104px]" durationMs={1400} delayMs={300} />
      <p className="anim-word max-w-[300px] text-[18px] leading-snug" style={{ animationDelay: "1.75s", opacity: 0.85 }}>
        {line}
      </p>
    </div>
  );

  return (
    <div className={`absolute inset-0 ${bad ? "anim-signal-loss" : ""}`} style={{ animationDelay: "1.6s" }}>
      <ui.Reveal target={target} pick={p} score={score} mode={state.mode} scoreSlot={slot} />
      {bad ? <div className="scanlines scanlines-flash absolute inset-0 z-10" /> : null}
      <div className="absolute right-6 bottom-6 z-20 anim-tile" style={{ animationDelay: "900ms" }}>
        <CircleButton
          label={state.round + 1 < ROUNDS ? "next round" : "see results"}
          size={52}
          tone={ui.inkFor?.(target, p, "reveal") === "dark" ? "dark" : "light"}
          onClick={run.next}
        >
          <Arrow size={16} />
        </CircleButton>
      </div>
    </div>
  );
}

function Intro({
  run,
  logic,
  Glyph,
  kind,
  today,
  challenge,
  dailyQueue,
}: {
  run: RunApi;
  logic: Logic;
  Glyph: UI["Glyph"];
  kind: RunKind;
  today: string;
  challenge?: ChallengeInfo;
  dailyQueue?: DailyQueueInfo;
}) {
  const { state } = run;
  const [dailyRec, setDailyRec] = useState<DailyRecord | null>(null);
  const [showBoard, setShowBoard] = useState(false);
  useEffect(() => setDailyRec(getDailyRecord(logic.id, today)), [logic.id, today]);

  return (
    <div className="flex h-full flex-col overflow-y-auto px-7 pt-8 pb-8">
      <div className="anim-rise flex items-center gap-3">
        <GameIcon accent={logic.accent} Glyph={Glyph} size={44} />
        {kind === "daily" ? (
          <span className="tracked text-[12px] ink-56">
            daily · {prettyDate(today)}
            {dailyQueue ? ` · ${dailyQueue.position} of ${dailyQueue.size}` : ""}
          </span>
        ) : null}
        {kind === "challenge" ? <span className="tracked text-[12px] ink-56">challenge</span> : null}
      </div>
      <h1 className="anim-rise display mt-6 text-[clamp(64px,19vw,88px)]" style={{ animationDelay: "60ms" }}>
        {logic.name}
      </h1>

      {challenge ? (
        <div className="anim-rise mt-6 rounded-[20px] bg-panel p-5" style={{ animationDelay: "120ms" }}>
          <p className="text-[15px] ink-72">
            <span className="text-ink tracking-[0.08em]">{challenge.creatorInitials}</span> challenged you.
          </p>
          <p className="mt-2 flex items-baseline gap-1.5">
            <span className="num display text-[44px]">{challenge.creatorTotal.toFixed(2)}</span>
            <span className="num text-[18px] ink-36">/50</span>
          </p>
          <p className="mt-2 text-[13px] ink-56">
            same {ROUNDS} targets · {challenge.mode} mode · {challenge.players}{" "}
            {challenge.players === 1 ? "player" : "players"} so far
          </p>
        </div>
      ) : (
        <div className="anim-rise mt-5 flex flex-col gap-3" style={{ animationDelay: "120ms" }}>
          {logic.intro.map((p) => (
            <p key={p} className="text-[17px] leading-[1.35] ink-56">
              {p}
            </p>
          ))}
        </div>
      )}

      <div className="mt-auto pt-8">
        {kind === "solo" ? (
          <div className="anim-rise" style={{ animationDelay: "180ms" }}>
            <ModeSwitch modes={logic.modes} value={state.mode} onChange={run.setMode} hint={logic.modeHint(state.mode)} />
          </div>
        ) : null}
        {kind === "daily" ? (
          <p className="anim-rise text-[14px] ink-56" style={{ animationDelay: "180ms" }}>
            same five for everyone today. one attempt. hard mode.
          </p>
        ) : null}

        <div className="anim-rise mt-6 flex flex-wrap items-center gap-3" style={{ animationDelay: "240ms" }}>
          {kind === "daily" && dailyRec ? (
            <div className="flex w-full flex-col gap-1">
              <p className="text-[14px] ink-56">you played today&apos;s {logic.name} daily.</p>
              <p className="num display text-[40px]">
                {dailyRec.total.toFixed(2)}
                <span className="ink-36 text-[20px]">/50</span>
              </p>
              <div className="mt-3">
                {dailyQueue ? (
                  <Pill size="lg" onClick={dailyQueue.onNext} arrow>
                    {dailyQueue.next ? `next: ${dailyQueue.next}` : "back to daily"}
                  </Pill>
                ) : (
                  <PillLink href="/daily" size="lg" arrow>
                    more dailies
                  </PillLink>
                )}
              </div>
            </div>
          ) : (
            <Pill size="lg" onClick={() => void run.start(kind)} arrow>
              {kind === "daily" ? "play the daily" : kind === "challenge" ? "accept" : `play ${logic.name}`}
            </Pill>
          )}
          {kind !== "solo" ? (
            <Link href={`/${logic.id}`} className="pressable px-2 text-[14px] ink-56 hover:text-ink">
              free play
            </Link>
          ) : null}
          <button
            onClick={() => {
              sfx.tap();
              setShowBoard((v) => !v);
            }}
            aria-expanded={showBoard}
            className="pressable ml-auto rounded-full px-3 py-2 text-[13px] ink-56 hover:text-ink"
          >
            {showBoard ? "hide board" : "board"}
          </button>
        </div>

        {showBoard ? (
          <div className="anim-rise mt-6">
            <Leaderboard
              board={
                kind === "daily"
                  ? { game: logic.id, kind: "daily", date: today }
                  : kind === "challenge" && challenge
                    ? { game: logic.id, kind: "challenge", code: challenge.code }
                    : { game: logic.id, kind: "solo", mode: state.mode }
              }
              limit={15}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Results({ run, logic, ui, today, dailyQueue }: { run: RunApi; logic: Logic; ui: UI; today: string; dailyQueue?: DailyQueueInfo }) {
  const { state, total } = run;
  const seed = state.session?.seed ?? "";
  const sub = state.submit;
  const done = sub.status === "done" ? sub.result : null;
  const shownTotal = done?.total ?? total;
  const [copied, setCopied] = useState<string | null>(null);
  const [challengeCode, setChallengeCode] = useState<string | null>(state.kind === "challenge" ? (state.code ?? null) : null);
  const [creating, setCreating] = useState(false);

  const board = useMemo(
    () =>
      state.kind === "daily"
        ? { game: logic.id, kind: "daily" as const, date: state.session?.dailyDate ?? today }
        : state.kind === "challenge"
          ? { game: logic.id, kind: "challenge" as const, code: state.code }
          : { game: logic.id, kind: "solo" as const, mode: state.mode },
    [logic.id, state.kind, state.session?.dailyDate, state.code, state.mode, today],
  );

  async function share() {
    const text = shareText({
      game: logic.id,
      kind: state.kind,
      total: shownTotal,
      roundScores: state.scores,
      dailyDate: state.session?.dailyDate,
      code: challengeCode ?? undefined,
      noun: logic.noun,
      challengePrompt: logic.challengePrompt,
    });
    const r = await shareOrCopy(text);
    setCopied(r === "copied" ? "copied to clipboard" : r === "shared" ? "shared" : "couldn't copy");
  }

  async function challenge() {
    if (!done) return;
    setCreating(true);
    try {
      const { code } = await api.createChallenge(done.runId, getDeviceId());
      setChallengeCode(code);
      const text = shareText({
        game: logic.id,
        kind: "challenge",
        total: shownTotal,
        roundScores: state.scores,
        code,
        noun: logic.noun,
        challengePrompt: logic.challengePrompt,
      });
      const r = await shareOrCopy(text);
      setCopied(r === "failed" ? "link ready below" : "challenge link copied");
    } catch {
      setCopied("couldn't create a challenge link");
    } finally {
      setCreating(false);
    }
  }

  const label =
    state.kind === "daily"
      ? `daily · ${prettyDate(state.session?.dailyDate ?? today)}`
      : state.kind === "challenge"
        ? `challenge · ${state.code}`
        : `${state.mode} mode`;

  return (
    <div className="absolute inset-0 overflow-y-auto px-7 pt-7 pb-10">
      <div className="flex items-center justify-between">
        <span className="tracked text-[12px] ink-56">{label}</span>
        <button
          onClick={run.reset}
          aria-label="close results"
          className="pressable flex h-9 w-9 items-center justify-center rounded-full bg-ink/10"
        >
          <CloseIcon />
        </button>
      </div>

      <div className="mt-6 h-5 text-[14px]">
        {done ? (
          <span className="anim-fade num">
            <span className="text-good">#{done.rank.toLocaleString()}</span>
            <span className="ink-36"> of {done.count.toLocaleString()}</span>
          </span>
        ) : sub.status === "pending" ? (
          <span className="ink-36">saving…</span>
        ) : null}
      </div>
      <p className="mt-1 flex items-baseline">
        <CountUp value={shownTotal} className="display text-[76px]" durationMs={2000} delayMs={500} />
        <span className="num display text-[40px] ink-36">/50</span>
      </p>
      <p className="anim-word mt-3 text-[19px] leading-snug ink-72" style={{ animationDelay: "2.4s" }}>
        {totalLine(shownTotal, 50, seed)}
      </p>

      <div className="mt-7 grid grid-cols-5 gap-2 rounded-[20px] bg-panel p-3">
        {state.targets.map((t, i) => (
          <div key={i} className="anim-tile flex flex-col items-center gap-1.5" style={{ animationDelay: `${300 + i * 60}ms` }}>
            <div className="aspect-square w-full overflow-hidden rounded-[12px] bg-ink/6">
              <ui.Tile target={t} pick={state.picks[i]} score={state.scores[i] ?? 0} size={56} />
            </div>
            <span className="num text-[12px] ink-72">{(state.scores[i] ?? 0).toFixed(2)}</span>
          </div>
        ))}
      </div>

      {/* save + actions */}
      <div className="mt-7 flex flex-col gap-3">
        {sub.status === "needs-initials" ? <InitialsForm onSave={(v) => void run.submitRun(v)} /> : null}
        {sub.status === "error" ? (
          <div className="flex items-center gap-3">
            <p className="text-[13px] ink-56">{sub.message}</p>
            <Pill variant="ghost" onClick={() => void run.submitRun()}>
              retry
            </Pill>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-3">
          {state.kind === "daily" ? (
            dailyQueue ? (
              <Pill size="lg" onClick={dailyQueue.onNext} arrow>
                {dailyQueue.next ? `next: ${dailyQueue.next}` : "back to daily"}
              </Pill>
            ) : (
              <PillLink href="/daily" size="lg" arrow>
                more dailies
              </PillLink>
            )
          ) : null}
          <Pill size="lg" variant={state.kind === "daily" ? "ghost" : "solid"} onClick={() => void share()}>
            share
          </Pill>
          {state.kind === "solo" ? (
            <Pill size="lg" variant="ghost" disabled={!done || creating} onClick={() => void challenge()}>
              {challengeCode ? "copy challenge" : "challenge a friend"}
            </Pill>
          ) : null}
          {state.kind !== "daily" ? (
            <Pill
              size="lg"
              variant="quiet"
              onClick={() => void requestBreak({ kind: "again" }).then(() => run.start(state.kind))}
            >
              again
            </Pill>
          ) : null}
        </div>
        <p className="h-4 text-[12.5px] ink-56" aria-live="polite">
          {copied}
          {challengeCode && state.kind === "solo" ? (
            <>
              {" · "}
              <Link className="underline underline-offset-2" href={`/c/${challengeCode}`}>
                /c/{challengeCode}
              </Link>
            </>
          ) : null}
        </p>
      </div>

      <div className="mt-6">
        <p className="tracked mb-3 text-[12px] ink-36">
          {state.kind === "daily" ? "today's board" : state.kind === "challenge" ? "challenge board" : "board"}
        </p>
        <Leaderboard board={board} limit={10} refreshKey={done?.runId} compact />
      </div>

      {/* after the count-up and the board, so the score lands first */}
      <AdSlot placement="results" delayMs={2600} className="mt-8" />
    </div>
  );
}

function InitialsForm({ onSave }: { onSave: (v: string) => void }) {
  const [v, setV] = useState(getInitials());
  const valid = normalizeInitials(v).length > 0;
  return (
    <form
      className="flex items-center gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSave(v);
      }}
    >
      <input
        value={v}
        onChange={(e) => setV(normalizeInitials(e.target.value))}
        placeholder="AAA"
        aria-label="your initials"
        maxLength={3}
        autoFocus
        className="num h-[52px] w-[104px] rounded-full border-[1.5px] border-ink/70 bg-transparent text-center text-[18px] tracking-[0.2em] uppercase outline-none placeholder:text-ink/25 focus:border-ink"
      />
      <Pill size="lg" type="submit" disabled={!valid}>
        save score
      </Pill>
    </form>
  );
}

export function prettyDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).toLowerCase();
}

export type { RunState };
