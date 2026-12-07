import type { GameId, RunKind } from "@/games/types";
import { roundEmoji } from "./copy";

export function siteUrl(): string {
  if (typeof window !== "undefined") return window.location.origin;
  return process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
}

function shortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  const month = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"][m - 1];
  return `${month} ${d}`;
}

export function shareText(opts: {
  game: GameId;
  kind: RunKind;
  total: number;
  roundScores: number[];
  dailyDate?: string;
  code?: string;
  noun: string;
  challengePrompt?: string;
}): string {
  const base = siteUrl();
  const dots = opts.roundScores.map(roundEmoji).join("");
  const score = `${opts.total.toFixed(2)}/50`;
  if (opts.kind === "daily") {
    const when = opts.dailyDate ? ` · ${shortDate(opts.dailyDate)}` : "";
    return `afterimage · ${opts.game} daily${when}\n${score}  ${dots}\n${base}/${opts.game}?daily=1`;
  }
  if (opts.code) {
    const prompt = opts.challengePrompt ?? `can you remember ${opts.noun} better than me?`;
    return `${prompt} ${score}  ${dots}\n${base}/c/${opts.code}`;
  }
  return `afterimage · ${opts.game}\n${score}  ${dots}\n${base}/${opts.game}`;
}

/** Native share sheet where available, else clipboard. Returns what happened. */
export async function shareOrCopy(text: string): Promise<"shared" | "copied" | "failed"> {
  try {
    if (typeof navigator !== "undefined" && navigator.share && matchMedia("(pointer: coarse)").matches) {
      await navigator.share({ text });
      return "shared";
    }
  } catch {
    // user cancelled or share failed: fall through to copy
  }
  try {
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    return "failed";
  }
}
