import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "privacy",
  description: "what afterimage stores, and what it doesn't.",
};

const POINTS: { title: string; body: string }[] = [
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

export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-[680px] px-6 pb-24 md:px-8">
      <h1 className="anim-rise display pt-10 text-[clamp(52px,9vw,88px)]">privacy</h1>
      <p className="anim-rise mt-5 text-[17px] leading-[1.45] ink-56" style={{ animationDelay: "60ms" }}>
        afterimage keeps as little as a scoreboard needs.
      </p>
      <div className="mt-12 flex flex-col gap-9">
        {POINTS.map((p, i) => (
          <section key={p.title} className="anim-rise" style={{ animationDelay: `${100 + i * 50}ms` }}>
            <h2 className="text-[22px] tracking-[-0.04em]">{p.title}</h2>
            <p className="mt-2 text-[16px] leading-[1.5] ink-72">{p.body}</p>
          </section>
        ))}
      </div>
    </main>
  );
}
