"use client";
/**
 * The daily section: today's streak and results, and a picker for which games to play as
 * today's dailies. Shown as a popup (from the nav, the home page, or by itself once a day)
 * and as the /daily page. Streaks and totals come from the server (/api/daily), which
 * derives them from the stored daily runs.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { GAME_LOGIC, GAME_ORDER } from "@/games/registry";
import { GAME_UI } from "@/games/ui-registry";
import type { GameId } from "@/games/types";
import { isGameId } from "@/games/types";
import type { DailyResponse } from "@/lib/api-types";
import { api } from "@/lib/client/api";
import { getDailyPick, getDailyRecord, getDailySeen, getDeviceId, setDailyPick, setDailySeen } from "@/lib/client/device";
import { sfx } from "@/lib/client/audio";
import { GameIcon } from "./GameIcon";
import { Arrow, CloseIcon, Pill } from "./ui";

export const DAILY_EVENT = "afterimage:daily";

/** Open the daily popup from anywhere on the page. */
export function openDaily(): void {
  window.dispatchEvent(new CustomEvent(DAILY_EVENT));
}

type Played = Partial<Record<GameId, number>>;

/** Today's summary from the server, with this browser's own daily records filling any gap. */
function useDaily(today: string) {
  const [summary, setSummary] = useState<DailyResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [local, setLocal] = useState<Played>({});

  const load = useCallback(() => {
    const out: Played = {};
    for (const id of GAME_ORDER) {
      const rec = getDailyRecord(id, today);
      if (rec) out[id] = rec.total;
    }
    setLocal(out);
    api
      .daily(getDeviceId())
      .then((s) => {
        setSummary(s);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  }, [today]);

  useEffect(load, [load]);

  const played = useMemo(() => {
    const out: Played = { ...local };
    if (summary && summary.date === today) {
      for (const [game, r] of Object.entries(summary.today)) if (isGameId(game) && r) out[game] = r.total;
    }
    return out;
  }, [local, summary, today]);

  return { summary, failed, played, reload: load };
}

export function prettyDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d))
    .toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" })
    .toLowerCase();
}

export function DailyHub({ today, onClose, autoFocus }: { today: string; onClose?: () => void; autoFocus?: boolean }) {
  const router = useRouter();
  const { summary, failed, played } = useDaily(today);
  const unplayed = GAME_ORDER.filter((g) => played[g] === undefined);
  const [chosen, setChosen] = useState<Set<GameId> | null>(null);
  const startRef = useRef<HTMLButtonElement>(null);

  // the last choice is remembered; the first time, every game is picked
  useEffect(() => {
    const saved: readonly string[] = getDailyPick() ?? GAME_ORDER;
    setChosen(new Set(saved.filter(isGameId)));
  }, []);
  useEffect(() => {
    if (autoFocus) startRef.current?.focus();
  }, [autoFocus, chosen === null]); // eslint-disable-line react-hooks/exhaustive-deps

  const queue = unplayed.filter((g) => chosen?.has(g));
  const playedCount = GAME_ORDER.length - unplayed.length;
  const todayTotal = Object.values(played).reduce<number>((a, b) => a + (b ?? 0), 0);

  function toggle(game: GameId) {
    sfx.tap();
    setChosen((prev) => {
      const next = new Set(prev ?? []);
      if (next.has(game)) next.delete(game);
      else next.add(game);
      setDailyPick([...next]);
      return next;
    });
  }

  function setAll(on: boolean) {
    sfx.tap();
    const next = new Set<GameId>(on ? GAME_ORDER : []);
    setDailyPick([...next]);
    setChosen(next);
  }

  function start() {
    if (queue.length === 0) return;
    sfx.tap();
    onClose?.();
    router.push(`/daily/play?games=${queue.join(",")}`);
  }

  const streak = summary?.streak;
  return (
    <div className="flex flex-col">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="tracked text-[12px] ink-56">{prettyDay(today)}</p>
          <h2 className="display mt-2 text-[56px]">daily</h2>
        </div>
        {onClose ? (
          <button
            onClick={onClose}
            aria-label="close daily"
            className="pressable mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink/10"
          >
            <CloseIcon />
          </button>
        ) : null}
      </div>
      <p className="mt-2 max-w-[380px] text-[14.5px] leading-[1.4] ink-56">
        the same five rounds for everyone, once a day, on hard. pick the games you want and play them back to back.
      </p>

      {/* streak */}
      <div className="mt-6 grid grid-cols-3 gap-2">
        <Stat label="day streak" value={streak ? String(streak.current) : "–"} hot={!!streak && streak.current > 0} />
        <Stat label="best streak" value={streak ? String(streak.best) : "–"} />
        <Stat label="today" value={`${playedCount}/${GAME_ORDER.length}`} />
      </div>
      <StreakStrip summary={summary} />
      {streak && !streak.playedToday && streak.current > 0 ? (
        <p className="mt-2 text-[12.5px] text-good">play one daily today to keep your {streak.current}-day streak.</p>
      ) : null}
      {failed ? <p className="mt-2 text-[12.5px] ink-36">couldn&apos;t load your streak. your picks still work.</p> : null}

      {/* picker */}
      <div className="mt-7 flex items-baseline justify-between">
        <p className="text-[13px] ink-72">choose today&apos;s games</p>
        <div className="flex gap-3 text-[12.5px]">
          <button className="ink-56 hover:text-ink" onClick={() => setAll(true)}>all</button>
          <button className="ink-56 hover:text-ink" onClick={() => setAll(false)}>none</button>
        </div>
      </div>
      <ul className="mt-3 grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
        {GAME_ORDER.map((id) => {
          const logic = GAME_LOGIC[id];
          const score = played[id];
          const done = score !== undefined;
          const on = !done && !!chosen?.has(id);
          return (
            <li key={id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={done ? undefined : on}
                aria-disabled={done}
                disabled={done}
                onClick={() => toggle(id)}
                className={`pressable flex h-14 w-full items-center gap-3 rounded-[16px] px-3 text-left transition-colors ${
                  done ? "bg-ink/4" : on ? "bg-ink/12 shadow-[inset_0_0_0_1.5px_rgb(244_243_239/0.7)]" : "bg-ink/5 hover:bg-ink/9"
                }`}
              >
                <GameIcon accent={logic.accent} Glyph={GAME_UI[id].Glyph} size={32} />
                <span className={`flex-1 text-[15px] ${done ? "ink-56" : ""}`}>{logic.name}</span>
                {done ? (
                  <span className="num text-[13px] text-good">{score.toFixed(2)}</span>
                ) : (
                  <span
                    aria-hidden
                    className={`flex h-5 w-5 items-center justify-center rounded-full border-[1.5px] ${on ? "border-ink bg-ink text-black" : "border-ink/30"}`}
                  >
                    {on ? <Check /> : null}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        {unplayed.length === 0 ? (
          <p className="text-[15px]">
            every daily done today. <span className="num text-good">{todayTotal.toFixed(2)}</span>
            <span className="ink-36"> points.</span> new ones tomorrow.
          </p>
        ) : (
          <Pill ref={startRef} size="lg" onClick={start} disabled={queue.length === 0} arrow>
            {queue.length === 0 ? "pick a game" : queue.length === 1 ? "play 1 daily" : `play ${queue.length} dailies`}
          </Pill>
        )}
        {playedCount > 0 && unplayed.length > 0 ? (
          <span className="num text-[13px] ink-56">today so far {todayTotal.toFixed(2)}</span>
        ) : null}
      </div>

      {summary && summary.totals.runs > 0 ? (
        <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-ink/8 pt-5 text-[13px]">
          <Line label="days played" value={String(summary.totals.days)} />
          <Line label="dailies played" value={String(summary.totals.runs)} />
          <Line label="average daily" value={`${summary.totals.average.toFixed(2)}/50`} />
          <Line label="best daily" value={`${summary.totals.best.toFixed(2)}/50`} />
          {summary.totals.strongest ? <Line label="strongest game" value={GAME_LOGIC[summary.totals.strongest].name} /> : null}
        </div>
      ) : null}
      <Link href="/stats" onClick={onClose} className="mt-6 inline-flex items-center gap-1.5 self-start text-[13px] ink-56 hover:text-ink">
        all your stats <Arrow size={12} />
      </Link>
    </div>
  );
}

function Stat({ label, value, hot }: { label: string; value: string; hot?: boolean }) {
  return (
    <div className="rounded-[16px] bg-ink/5 px-3.5 py-3">
      <p className={`num display text-[30px] ${hot ? "text-good" : ""}`}>{value}</p>
      <p className="mt-0.5 text-[11.5px] ink-56">{label}</p>
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="ink-56">{label}</span>
      <span className="num">{value}</span>
    </div>
  );
}

/** The last 14 days as dots: brighter the more dailies were played. */
function StreakStrip({ summary }: { summary: DailyResponse | null }) {
  if (!summary) return <div className="mt-3 h-3" />;
  const max = Math.max(1, ...summary.recent.map((d) => d.games));
  return (
    <div className="mt-3 flex items-center gap-[5px]" aria-label="dailies over the last 14 days">
      {summary.recent.map((d, i) => (
        <span
          key={d.date}
          title={`${d.date}: ${d.games} ${d.games === 1 ? "daily" : "dailies"}`}
          className="h-2.5 flex-1 rounded-full"
          style={{
            background: d.games > 0 ? "var(--color-good)" : "rgb(244 243 239 / 0.1)",
            opacity: d.games > 0 ? 0.35 + (0.65 * d.games) / max : 1,
            outline: i === summary.recent.length - 1 ? "1px solid rgb(244 243 239 / 0.5)" : undefined,
            outlineOffset: 2,
          }}
        />
      ))}
    </div>
  );
}

function Check() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden>
      <path d="M2.5 6.3 5 8.6l4.5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The daily hub as a popup. Escape and the backdrop close it. */
export function DailyModal({ today, open, onClose }: { today: string; open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="daily">
      <button aria-label="close daily" tabIndex={-1} className="absolute inset-0 bg-black/70 backdrop-blur-sm" style={{ animation: "fade-in 200ms var(--ease) both" }} onClick={onClose} />
      <div
        className="relative max-h-[92dvh] w-full overflow-y-auto rounded-t-[var(--radius-card)] bg-panel px-6 pt-6 pb-[max(24px,var(--sab))] shadow-[0_0_0_1px_rgb(244_243_239/0.08),0_40px_90px_-20px_rgb(0_0_0/0.9)] sm:max-w-[480px] sm:rounded-[var(--radius-card)] sm:px-7 sm:pb-7"
        style={{ animation: "rise 420ms var(--ease) both" }}
      >
        <DailyHub today={today} onClose={onClose} autoFocus />
      </div>
    </div>,
    document.body,
  );
}

/**
 * Opens the daily popup by itself once a day, on the home page, for someone who has not
 * played a daily yet today.
 */
export function DailyAutoOpen({ today }: { today: string }) {
  useEffect(() => {
    if (getDailySeen() === today) return;
    if (GAME_ORDER.some((g) => getDailyRecord(g, today))) return;
    const t = window.setTimeout(() => {
      setDailySeen(today);
      openDaily();
    }, 700);
    return () => window.clearTimeout(t);
  }, [today]);
  return null;
}

/** The daily card at the top of the home page. */
export function DailyBanner({ today }: { today: string }) {
  const { summary, played } = useDaily(today);
  const done = GAME_ORDER.filter((g) => played[g] !== undefined).length;
  const streak = summary?.streak.current ?? 0;
  return (
    <button
      type="button"
      onClick={() => {
        sfx.tap();
        openDaily();
      }}
      className="group anim-rise pressable relative isolate mb-4 flex w-full items-center gap-5 overflow-hidden rounded-[var(--radius-card)] bg-panel p-6 text-left shadow-[0_0_0_1px_rgb(244_243_239/0.05)] sm:p-7"
      style={{ animationDelay: "100ms" }}
    >
      <div aria-hidden className="pointer-events-none absolute -top-16 -right-10 -z-10 h-[200px] w-[200px] rounded-full bg-good opacity-[0.14] blur-[50px] transition-opacity duration-500 group-hover:opacity-25" />
      <div className="flex-1">
        <p className="tracked text-[12px] ink-56">{prettyDay(today)}</p>
        <p className="display mt-2 text-[40px] sm:text-[48px]">today&apos;s daily</p>
        <p className="mt-2 text-[14px] ink-56">
          {done === 0
            ? "pick your games. same rounds for everyone, once a day."
            : done === GAME_ORDER.length
              ? "all done today. come back tomorrow."
              : `${done} of ${GAME_ORDER.length} played today.`}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2">
        {streak > 0 ? (
          <span className="num rounded-full bg-good/15 px-3 py-1 text-[13px] text-good">{streak}-day streak</span>
        ) : null}
        <span className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-[14px] text-black">
          {done === GAME_ORDER.length ? "see today" : "play"} <Arrow />
        </span>
      </div>
    </button>
  );
}
