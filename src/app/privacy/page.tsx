import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PrivacyChoices } from "@/components/ads/AdsRuntime";
import { ADS_MODE } from "@/lib/ads/config";

export const metadata: Metadata = {
  title: "privacy",
  description: "what afterimage stores, and what it doesn't.",
};

type Point = { title: string; body: ReactNode };

/** The page while the site shows no ads (NEXT_PUBLIC_ADS unset or off). */
const NO_ADS_POINTS: Point[] = [
  {
    title: "no accounts",
    body: "there is no sign-up and no login. your browser (or the app) makes a random id the first time you play and keeps it on your device. it identifies the device, not you.",
  },
  {
    title: "what is stored",
    body: "for each run you finish: the game, mode, what you picked each round, the scores, the date, the random device id and the 1–3 letters you chose as initials. this is what powers the boards, the dailies, your streak and your stats.",
  },
  {
    title: "what is shown to others",
    body: "boards show your initials and scores. the device id is never shown or shared; it is only used to mark your own entries and count your streak.",
  },
  {
    title: "what is not collected",
    body: "no names, emails, phone numbers, location, contacts, advertising ids or tracking cookies. no ads, no analytics, nothing sold or shared with third parties.",
  },
  {
    title: "on your device",
    body: "your initials, sound setting, today's daily results and which daily games you like to play are kept in local storage so the site remembers them. clearing the site's data (or reinstalling the app) removes them and gives you a new device id.",
  },
  {
    title: "where it lives",
    body: "runs are stored in a Postgres database (Supabase) and served by Vercel. both are used only to run the game.",
  },
];

function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-ink">
      {children}
    </a>
  );
}

/** The page once ads are on. Keep it in step with what lib/ads actually does. */
const ADS_POINTS: Point[] = [
  NO_ADS_POINTS[0]!,
  NO_ADS_POINTS[1]!,
  NO_ADS_POINTS[2]!,
  {
    title: "ads",
    body: "the website shows ads from Google AdSense, which keep it free. they appear on menus, results and other pages, never while a round is being played. the android app shows no ads.",
  },
  {
    title: "cookies and ads",
    body: (
      <>
        Google and its partners use cookies to show ads based on your visits to this site and other sites, so the ads
        can match what you might like. you can turn off personalised ads in{" "}
        <Ext href="https://adssettings.google.com">Google&apos;s ad settings</Ext>, or for many ad companies at{" "}
        <Ext href="https://www.aboutads.info/choices">aboutads.info</Ext>. here is{" "}
        <Ext href="https://policies.google.com/technologies/partner-sites">
          how Google uses information from sites that show its ads
        </Ext>
        .
      </>
    ),
  },
  {
    title: "your choices",
    body: "in the EEA, the UK and Switzerland the site asks before any personalised ads are shown. in US states with privacy laws you can opt out of the sale or sharing of your data. if you were asked, you can change your answer any time with \"privacy choices\" below or at the bottom of the home page. in those US states Google shows its own \"do not sell or share my personal information\" link on the page.",
  },
  {
    title: "what is not collected",
    body: "no names, emails, phone numbers, location or contacts, and no analytics. the game's random device id and your initials are never shared with Google or anyone else; they stay between your device and the scoreboard.",
  },
  {
    title: "on your device",
    body: "your initials, sound setting, today's daily results and which daily games you like to play are kept in local storage so the site remembers them. for the length of a visit, the site also notes when it last showed an ad break and whether you closed the ad bar. clearing the site's data (or reinstalling the app) removes all of it and gives you a new device id.",
  },
  {
    title: "where it lives",
    body: "runs are stored in a Postgres database (Supabase) and served by Vercel; both are used only to run the game. ads and the consent message come from Google.",
  },
];

export default function PrivacyPage() {
  const points = ADS_MODE === "off" ? NO_ADS_POINTS : ADS_POINTS;
  return (
    <main className="mx-auto w-full max-w-[680px] px-6 pb-24 md:px-8">
      <h1 className="anim-rise display pt-10 text-[clamp(52px,9vw,88px)]">privacy</h1>
      <p className="anim-rise mt-5 text-[17px] leading-[1.45] ink-56" style={{ animationDelay: "60ms" }}>
        afterimage keeps as little as a scoreboard needs.
      </p>
      <div className="mt-12 flex flex-col gap-9">
        {points.map((p, i) => (
          <section key={p.title} className="anim-rise" style={{ animationDelay: `${100 + i * 50}ms` }}>
            <h2 className="text-[22px] tracking-[-0.04em]">{p.title}</h2>
            <p className="mt-2 text-[16px] leading-[1.5] ink-72">{p.body}</p>
          </section>
        ))}
      </div>
      <PrivacyChoices className="pressable mt-12 inline-flex h-10 items-center rounded-full border border-ink/25 px-5 text-[13.5px] hover:border-ink/60" />
    </main>
  );
}
