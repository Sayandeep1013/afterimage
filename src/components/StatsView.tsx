"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { GAME_LOGIC, GAME_ORDER } from "@/games/registry";
import { GAME_UI } from "@/games/ui-registry";
import type { GameId } from "@/games/types";
import type { StatsGame, StatsResponse } from "@/lib/api-types";
import { api } from "@/lib/client/api";
import { getDeviceId } from "@/lib/client/device";
import { GameIcon } from "./GameIcon";
import { AdSlot } from "./ads/AdSlot";

function addDays(iso: string, delta: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1) + delta * 86_400_000);
  return t.toISOString().slice(0, 10);
}

/** Consecutive daily days ending today (or yesterday, if today isn't played yet). */
function streak(dates: Set<string>, today: string): number {
  let day = dates.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (dates.has(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

function Sparkline({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return <div className="h-10" />;
  const w = 160;
  const h = 40;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - (v / 50) * h}`).join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible" aria-hidden>
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function StatsView({ today }: { today: string }) {
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    api
      .stats(getDeviceId())
      .then(setStats)
      .catch(() => setFailed(true));
  }, []);

  const byGame = useMemo(() => new Map<GameId, StatsGame>((stats?.games ?? []).map((g) => [g.game, g])), [stats]);

  if (failed) return <p className="mt-10 text-[14px] ink-56">couldn&apos;t load stats right now.</p>;
  if (!stats) return <div className="mt-10 h-40 rounded-[var(--radius-card)] bg-panel" aria-busy />;
  if (stats.games.length === 0)
    return (
      <div className="mt-10 rounded-[var(--radius-card)] bg-panel p-8">
        <p className="text-[18px]">nothing yet.</p>
        <p className="mt-2 text-[14px] ink-56">play a round and it&apos;ll show up here.</p>
        <Link href="/color" className="pressable mt-6 inline-flex h-10 items-center rounded-full bg-ink px-5 text-[13.5px] text-black">
          start with color
        </Link>
      </div>
    );

  return (
    <div className="mt-10 flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {GAME_ORDER.map((id, i) => {
          const summary = byGame.get(id);
          const logic = GAME_LOGIC[id];
          return (
            <section
              key={id}
              className="anim-rise rounded-[var(--radius-card)] bg-panel p-6"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <div className="flex items-center gap-3">
                <GameIcon accent={logic.accent} Glyph={GAME_UI[id].Glyph} size={32} />
                <h2 className="text-[22px] tracking-[-0.04em]">{logic.name}</h2>
                <span className="ml-auto num text-[12px] ink-36">{summary?.runs ?? 0} runs</span>
              </div>
              {summary ? (
                <>
                  <dl className="mt-6 grid grid-cols-3 gap-3">
                    <Stat label="best" value={summary.best.toFixed(2)} />
                    <Stat label="average" value={summary.average.toFixed(2)} />
                    <Stat label="daily streak" value={String(streak(new Set(summary.dailyDates), today))} />
                  </dl>
                  <div className="mt-5">
                    <Sparkline values={summary.recentTotals} color={logic.accent} />
                  </div>
                </>
              ) : (
                <p className="mt-6 text-[14px] ink-36">not played yet.</p>
              )}
            </section>
          );
        })}
      </div>

      <AdSlot placement="page" className="mt-8" />

      <section className="anim-rise mt-6">
        <h2 className="tracked mb-3 text-[12px] ink-36">recent</h2>
        <ol>
          {stats.recent.map((r) => (
            <li key={r.runId} className="flex h-10 items-center gap-4 border-b border-ink/6 text-[14px]">
              <span className="w-14">{GAME_LOGIC[r.game].name}</span>
              <span className="w-20 text-[12.5px] ink-56">{r.kind === "solo" ? r.mode : r.kind}</span>
              <span className="text-[12.5px] ink-36">{new Date(r.createdAt).toLocaleDateString()}</span>
              <span className="num ml-auto">{r.total.toFixed(2)}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[12px] ink-36">{label}</dt>
      <dd className="num mt-1 text-[26px] tracking-[-0.04em]">{value}</dd>
    </div>
  );
}
