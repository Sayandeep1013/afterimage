"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { GAME_LOGIC, GAME_ORDER } from "@/games/registry";
import { GAME_UI } from "@/games/ui-registry";
import type { GameId } from "@/games/types";
import { getDailyRecord } from "@/lib/client/device";
import { rgbToHsb, toCss } from "@/lib/color-math";
import { GameIcon } from "./GameIcon";
import { Arrow } from "./ui";

function hexToRgb(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

/** The accent's complementary ghost, as the eye would see it. */
function ghostOf(hex: string): string {
  const hsb = rgbToHsb(hexToRgb(hex));
  return toCss({ h: (hsb.h + 180) % 360, s: Math.min(80, hsb.s), b: hsb.b });
}

export function HomeGrid({ today }: { today: string }) {
  const [played, setPlayed] = useState<Partial<Record<GameId, number>>>({});
  useEffect(() => {
    const out: Partial<Record<GameId, number>> = {};
    for (const id of GAME_ORDER) {
      const rec = getDailyRecord(id, today);
      if (rec) out[id] = rec.total;
    }
    setPlayed(out);
  }, [today]);

  return (
    <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {GAME_ORDER.map((id, i) => {
        const logic = GAME_LOGIC[id];
        const ui = GAME_UI[id];
        const ghost = ghostOf(logic.accent);
        const dailyScore = played[id];
        return (
          <article
            key={id}
            className="group anim-rise relative isolate flex min-h-[300px] flex-col overflow-hidden rounded-[var(--radius-card)] bg-panel p-7 shadow-[0_0_0_1px_rgb(244_243_239/0.05)]"
            style={{ animationDelay: `${120 + i * 60}ms` }}
          >
            {/* the afterimage motif: an accent disc that leaves its complementary ghost behind on hover */}
            <div aria-hidden className="pointer-events-none absolute -right-10 -bottom-12 -z-10 h-[220px] w-[220px]">
              <div
                className="absolute inset-0 rounded-full opacity-0 blur-[38px] transition-all duration-[700ms] ease-[var(--ease)] group-hover:opacity-70"
                style={{ background: ghost, transform: "translate(-34px,-26px)" }}
              />
              <div
                className="absolute inset-[18%] rounded-full transition-transform duration-[700ms] ease-[var(--ease)] group-hover:translate-x-3 group-hover:translate-y-2"
                style={{ background: logic.accent }}
              />
            </div>

            <div className="flex items-center gap-3">
              <GameIcon accent={logic.accent} Glyph={ui.Glyph} size={44} />
            </div>
            <h2 className="display mt-6 text-[52px]">{logic.name}</h2>
            <p className="mt-3 max-w-[260px] text-[15px] leading-[1.4] ink-56">{logic.tagline}</p>

            <div className="mt-auto flex items-center gap-2 pt-8">
              <Link
                href={`/${id}`}
                className="pressable inline-flex h-10 items-center gap-2 rounded-full bg-ink px-5 text-[13.5px] text-black"
              >
                play <Arrow />
              </Link>
              <Link
                href={`/${id}?daily=1`}
                className="pressable inline-flex h-10 items-center gap-2 rounded-full bg-black/40 px-4 text-[13px] backdrop-blur-md hover:bg-black/60"
              >
                {dailyScore !== undefined ? (
                  <>
                    daily <span className="num ink-72">{dailyScore.toFixed(2)}</span>
                  </>
                ) : (
                  <>
                    daily <span className="h-1.5 w-1.5 rounded-full bg-good" aria-label="not played yet" />
                  </>
                )}
              </Link>
            </div>
          </article>
        );
      })}
    </section>
  );
}
