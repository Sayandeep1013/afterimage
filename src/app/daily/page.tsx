import type { Metadata } from "next";
import { DailyHub } from "@/components/DailyHub";
import { AdSlot } from "@/components/ads/AdSlot";
import { dailyDate } from "@/lib/daily";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "daily",
  description: "today's dailies: the same five rounds for everyone, once a day. pick your games and keep your streak.",
};

export default function DailyPage() {
  const today = dailyDate(new Date(), process.env.DAILY_TZ ?? "UTC");
  return (
    <main className="mx-auto w-full max-w-[560px] px-6 pt-6 pb-24 md:px-8">
      <div className="anim-rise rounded-[var(--radius-card)] bg-panel p-6 shadow-[0_0_0_1px_rgb(244_243_239/0.05)] sm:p-8">
        <DailyHub today={today} />
      </div>
      <AdSlot placement="page" className="mt-10" />
    </main>
  );
}
