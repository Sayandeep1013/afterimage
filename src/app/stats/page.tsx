import type { Metadata } from "next";
import { StatsView } from "@/components/StatsView";
import { dailyDate } from "@/lib/daily";

export const metadata: Metadata = { title: "stats" };
export const dynamic = "force-dynamic";

export default function StatsPage() {
  const today = dailyDate(new Date(), process.env.DAILY_TZ ?? "UTC");
  return (
    <main className="mx-auto w-full max-w-[1040px] px-6 pb-24 md:px-8">
      <h1 className="anim-rise display pt-10 text-[clamp(56px,10vw,96px)]">stats</h1>
      <p className="anim-rise mt-3 text-[15px] ink-56" style={{ animationDelay: "60ms" }}>
        everything this device has played. no account, no sync.
      </p>
      <StatsView today={today} />
    </main>
  );
}
