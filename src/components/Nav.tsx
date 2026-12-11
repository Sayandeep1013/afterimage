"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { isMuted, setMuted } from "@/lib/client/device";
import { sfx, unlockAudio } from "@/lib/client/audio";
import { DAILY_EVENT, DailyModal } from "./DailyHub";
import { Wordmark } from "./Wordmark";

export function Nav({ today }: { today: string }) {
  const path = usePathname();
  const [muted, setMutedState] = useState(false);
  const [dailyOpen, setDailyOpen] = useState(false);
  useEffect(() => setMutedState(isMuted()), []);

  // anything on the page can open the daily popup (see openDaily)
  useEffect(() => {
    const open = () => setDailyOpen(true);
    window.addEventListener(DAILY_EVENT, open);
    return () => window.removeEventListener(DAILY_EVENT, open);
  }, []);
  // a route change (e.g. starting the dailies) closes it
  useEffect(() => setDailyOpen(false), [path]);
  const close = useCallback(() => setDailyOpen(false), []);

  const onDaily = path.startsWith("/daily");
  return (
    <header className="relative z-20 mx-auto flex h-[76px] w-full max-w-[1040px] items-center gap-6 px-6 md:px-8">
      <Link href="/" aria-label="afterimage home" className="pressable">
        <Wordmark />
      </Link>
      <div className="ml-auto flex items-center gap-2">
        <button
          onClick={() => {
            unlockAudio();
            sfx.tap();
            setDailyOpen(true);
          }}
          aria-haspopup="dialog"
          aria-expanded={dailyOpen}
          className={`pressable inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-[13px] ${onDaily ? "bg-ink/12 text-ink" : "ink-72 hover:bg-ink/8"}`}
        >
          <span className="relative inline-flex h-2 w-2">
            <span className="absolute inset-0 rounded-full bg-good opacity-60 blur-[2px]" />
            <span className="relative h-2 w-2 rounded-full bg-good" />
          </span>
          daily
        </button>
        <Link
          href="/stats"
          className={`pressable rounded-full px-3.5 py-2 text-[13px] ${path === "/stats" ? "bg-ink/12 text-ink" : "ink-72 hover:bg-ink/8"}`}
        >
          stats
        </Link>
        <button
          onClick={() => {
            const next = !muted;
            setMuted(next);
            setMutedState(next);
            if (!next) {
              unlockAudio();
              sfx.tap();
            }
          }}
          aria-label={muted ? "unmute" : "mute"}
          aria-pressed={muted}
          className="pressable flex h-9 w-9 items-center justify-center rounded-full ink-72 hover:bg-ink/8"
        >
          <SpeakerIcon muted={muted} />
        </button>
      </div>
      <DailyModal today={today} open={dailyOpen} onClose={close} />
    </header>
  );
}

function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden>
      <path d="M3.5 7.5h3l4-3.5v12l-4-3.5h-3z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      {muted ? (
        <path d="M13.5 7.5l4 5M17.5 7.5l-4 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      ) : (
        <path d="M13.5 7.2c1.2 1.6 1.2 4 0 5.6M15.8 5.2c2.3 2.9 2.3 6.7 0 9.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      )}
    </svg>
  );
}
