import { DailyAutoOpen, DailyBanner } from "@/components/DailyHub";
import { HomeGrid } from "@/components/HomeGrid";
import { AdSlot } from "@/components/ads/AdSlot";
import { PrivacyChoices } from "@/components/ads/AdsRuntime";
import { dailyDate } from "@/lib/daily";

export const dynamic = "force-dynamic";

export default function Home() {
  const today = dailyDate(new Date(), process.env.DAILY_TZ ?? "UTC");
  return (
    <main className="mx-auto w-full max-w-[1040px] px-6 pb-24 md:px-8">
      <section className="pt-10 pb-12 md:pt-16 md:pb-16">
        <h1 className="anim-rise display max-w-[760px] text-[clamp(48px,9vw,104px)]">
          see it.
          <br />
          lose it.
          <br />
          <span className="ink-36">rebuild it.</span>
        </h1>
        <p className="anim-rise mt-7 max-w-[440px] text-[17px] leading-[1.4] ink-56" style={{ animationDelay: "80ms" }}>
          short games about perception and memory. five rounds,
          out of fifty. a fresh daily for every game.
        </p>
      </section>
      <DailyBanner today={today} />
      <DailyAutoOpen today={today} />
      <HomeGrid />
      <AdSlot placement="home" className="mt-16" />
      <footer className="mt-24 flex flex-wrap items-center gap-x-6 gap-y-2 text-[12px] ink-36">
        <span>afterimage · a personal game shelf</span>
        <a href="/scoring" className="hover:text-ink">
          how scoring works
        </a>
        <a href="/daily" className="hover:text-ink">
          daily
        </a>
        <a href="/stats" className="hover:text-ink">
          your stats
        </a>
        <a href="/privacy" className="hover:text-ink">
          privacy
        </a>
        <PrivacyChoices className="hover:text-ink" />
      </footer>
    </main>
  );
}
