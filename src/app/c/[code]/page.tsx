import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GameScreen } from "@/engine/GameScreen";
import { GAME_LOGIC } from "@/games/registry";
import { dailyDate } from "@/lib/daily";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

type Params = Promise<{ code: string }>;

async function load(rawCode: string) {
  const code = rawCode.toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) return null;
  const store = getStore();
  const challenge = await store.getChallenge(code);
  if (!challenge) return null;
  const [creatorRun, board] = await Promise.all([
    store.getRun(challenge.creator_run_id),
    store.leaderboard({ kind: "challenge", game: challenge.game, challengeCode: code, limit: 1 }),
  ]);
  return { challenge, creatorTotal: creatorRun?.total ?? 0, scores: creatorRun?.round_scores ?? [], players: board.count };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { code } = await params;
  const data = await load(code);
  if (!data) return { title: "challenge" };
  const { challenge, creatorTotal, scores } = data;
  const name = GAME_LOGIC[challenge.game].name;
  const title = `${challenge.creator_initials} challenged you: ${creatorTotal.toFixed(2)}/50 in ${name}`;
  const og = `/api/og?game=${challenge.game}&total=${creatorTotal}&scores=${scores.join(",")}&by=${challenge.creator_initials}&label=challenge`;
  return {
    title,
    description: `same five targets. can you remember ${GAME_LOGIC[challenge.game].noun} better?`,
    openGraph: { title, images: [og] },
    twitter: { card: "summary_large_image", title, images: [og] },
  };
}

export default async function ChallengePage({ params }: { params: Params }) {
  const { code } = await params;
  const data = await load(code);
  if (!data) notFound();
  const { challenge, creatorTotal, players } = data;
  const today = dailyDate(new Date(), process.env.DAILY_TZ ?? "UTC");

  return (
    <main className="pb-10">
      <GameScreen
        game={challenge.game}
        today={today}
        challenge={{
          code: challenge.code,
          creatorInitials: challenge.creator_initials,
          creatorTotal,
          mode: challenge.mode,
          players,
        }}
      />
    </main>
  );
}
