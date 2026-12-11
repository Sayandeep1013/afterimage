import type { Metadata } from "next";
import { DailyQueue } from "@/components/DailyQueue";
import { GAME_ORDER } from "@/games/registry";
import { isGameId, type GameId } from "@/games/types";
import { dailyDate } from "@/lib/daily";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "daily" };

type Search = Promise<Record<string, string | string[] | undefined>>;

/** /daily/play?games=rod,angle → those dailies, back to back, in home-page order. */
export default async function DailyPlayPage({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const raw = typeof sp.games === "string" ? sp.games.split(",") : [];
  const wanted = new Set(raw.filter(isGameId));
  const games: GameId[] = GAME_ORDER.filter((g) => wanted.has(g));
  const today = dailyDate(new Date(), process.env.DAILY_TZ ?? "UTC");
  return (
    <main className="pb-10">
      <DailyQueue games={games.length ? games : [...GAME_ORDER]} today={today} />
    </main>
  );
}
