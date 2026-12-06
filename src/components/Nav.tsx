"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { isMuted, setMuted } from "@/lib/client/device";
import { sfx, unlockAudio } from "@/lib/client/audio";
import { Wordmark } from "./Wordmark";

const LINKS = [
  { href: "/color", label: "color" },
  { href: "/sound", label: "sound" },
  { href: "/time", label: "time" },
  { href: "/shape", label: "shape" },
];

export function Nav() {
  const path = usePathname();
  const [muted, setMutedState] = useState(false);
  useEffect(() => setMutedState(isMuted()), []);

  return (
    <header className="relative z-20 mx-auto flex h-[76px] w-full max-w-[1040px] items-center gap-6 px-6 md:px-8">
      <Link href="/" aria-label="afterimage home" className="pressable">
        <Wordmark />
      </Link>
      <nav className="hidden items-center gap-5 md:flex" aria-label="games">
        {LINKS.map((l) => {
          const active = path?.startsWith(l.href);
          return (
            <Link
              key={l.href}
              href={l.href}
              className={`relative text-[13.5px] transition-colors duration-200 ${active ? "text-ink" : "ink-56 hover:text-ink"}`}
            >
              {l.label}
              {active ? <span className="absolute -bottom-1.5 left-0 h-px w-full bg-ink" /> : null}
            </Link>
          );
        })}
      </nav>
      <div className="ml-auto flex items-center gap-2">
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
