"use client";
/** Plays a chosen list of dailies back to back. Each game is a fresh daily run. */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { GameScreen } from "@/engine/GameScreen";
import { GAME_LOGIC } from "@/games/registry";
import type { GameId } from "@/games/types";
import { requestBreak } from "@/lib/ads/client";

export function DailyQueue({ games, today }: { games: GameId[]; today: string }) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const game = games[Math.min(index, games.length - 1)]!;
  const next = games[index + 1];

  return (
    <div>
      <div className="mx-auto flex w-full max-w-[var(--stage-w)] items-center gap-2 px-6 pt-1 md:px-0" aria-label="daily queue">
        {games.map((g, i) => (
          <span
            key={g}
            title={GAME_LOGIC[g].name}
            className="h-1.5 flex-1 rounded-full transition-colors duration-300"
            style={{ background: i < index ? "var(--color-good)" : i === index ? GAME_LOGIC[g].accent : "rgb(244 243 239 / 0.12)" }}
          />
        ))}
      </div>
      <GameScreen
        key={game}
        game={game}
        daily
        today={today}
        dailyQueue={{
          position: index + 1,
          size: games.length,
          next: next ? GAME_LOGIC[next].name : undefined,
          onNext: async () => {
            // at most one ad break per day in the queue, from the second game on (lib/ads/frequency)
            await requestBreak({ kind: "daily-next", position: index + 1, today });
            if (next) {
              setIndex((i) => i + 1);
              window.scrollTo({ top: 0 });
            } else {
              router.push("/daily");
            }
          },
        }}
      />
    </div>
  );
}
