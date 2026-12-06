import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GameScreen } from "@/engine/GameScreen";
import { GAME_LOGIC } from "@/games/registry";
import { isGameId, isMode } from "@/games/types";
import { dailyDate } from "@/lib/daily";

export const dynamic = "force-dynamic";

type Params = Promise<{ game: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { game } = await params;
  if (!isGameId(game)) return {};
  const logic = GAME_LOGIC[game];
  return {
    title: logic.name,
    description: logic.tagline,
    openGraph: {
      title: `${logic.name} · afterimage`,
      description: logic.tagline,
      images: [`/api/og?game=${game}`],
    },
  };
}

export default async function GamePage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { game } = await params;
  if (!isGameId(game)) notFound();
  const sp = await searchParams;
  const mode = typeof sp.mode === "string" && isMode(sp.mode) ? sp.mode : undefined;
  const daily = sp.daily === "1";
  const today = dailyDate(new Date(), process.env.DAILY_TZ ?? "UTC");

  return (
    <main className="pb-10">
      {/* key: switching between free play and daily remounts the run */}
      <GameScreen key={`${game}-${daily ? "daily" : "solo"}`} game={game} initialMode={mode} daily={daily} today={today} />
    </main>
  );
}
