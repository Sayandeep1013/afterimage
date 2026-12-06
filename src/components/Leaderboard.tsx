"use client";
import { useEffect, useState } from "react";
import type { GameId, Mode, RunKind } from "@/games/types";
import type { LeaderboardEntry } from "@/lib/api-types";
import { api } from "@/lib/client/api";
import { getDeviceId } from "@/lib/client/device";

type Board = { game: GameId; kind: RunKind; mode?: Mode; date?: string; code?: string };

/** Ranked list with fade-out edges. Refetches when `refreshKey` changes. */
export function Leaderboard({
  board,
  limit = 20,
  refreshKey,
  compact = false,
}: {
  board: Board;
  limit?: number;
  refreshKey?: unknown;
  compact?: boolean;
}) {
  const [entries, setEntries] = useState<LeaderboardEntry[] | null>(null);
  const [count, setCount] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    setFailed(false);
    api
      .leaderboard({ ...board, limit, device: getDeviceId() })
      .then((r) => {
        if (!live) return;
        setEntries(r.entries);
        setCount(r.count);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [board.game, board.kind, board.mode, board.date, board.code, limit, refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (failed) return <p className="text-[13px] ink-36">board unavailable right now.</p>;
  if (!entries)
    return (
      <div className="flex flex-col gap-2" aria-busy>
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-7 rounded-md bg-ink/5" style={{ opacity: 1 - i * 0.2 }} />
        ))}
      </div>
    );
  if (entries.length === 0) return <p className="text-[13px] ink-36">no scores yet. be the first.</p>;

  // Ties share a rank.
  let lastTotal = Number.NaN;
  let lastRank = 0;
  const ranked = entries.map((e, i) => {
    if (e.total !== lastTotal) {
      lastRank = i + 1;
      lastTotal = e.total;
    }
    return { ...e, rank: lastRank };
  });

  return (
    <div>
      {!compact ? (
        <p className="mb-3 text-[12px] ink-36">
          <span className="num">{count.toLocaleString()}</span> {count === 1 ? "score" : "scores"}
        </p>
      ) : null}
      <ol className="flex flex-col">
        {ranked.map((e, i) => (
          <li
            key={e.runId}
            className={`anim-rise flex h-9 items-center gap-4 border-b border-ink/6 text-[14px] ${e.isMe ? "text-ink" : "ink-72"}`}
            style={{ animationDelay: `${i * 30}ms` }}
          >
            <span className="num w-7 text-[13px] ink-36">{e.rank}</span>
            <span className="tracking-[0.08em]">{e.initials}</span>
            {e.isMe ? <span className="rounded-full bg-ink/12 px-2 py-0.5 text-[10.5px]">you</span> : null}
            <span className="num ml-auto">{e.total.toFixed(2)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
