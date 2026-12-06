/**
 * Daily-run helpers. Safe for client and server (no node imports).
 * The server passes `process.env.DAILY_TZ`; the client can pass whatever tz it knows.
 */
import type { GameId } from "@/games/types";

function envTz(): string {
  // `process` may not exist in the browser; guard so this module stays client-safe.
  const tz = typeof process !== "undefined" ? process.env?.DAILY_TZ : undefined;
  return tz && tz.length > 0 ? tz : "UTC";
}

/** The calendar date (YYYY-MM-DD) of `now` in time zone `tz`. Throws RangeError on an unknown tz. */
export function dailyDate(now: Date = new Date(), tz: string = envTz()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function dailySeed(game: GameId, date: string): string {
  return `daily:${game}:${date}`;
}

const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** Shape check for a YYYY-MM-DD string. */
export function isDailyDate(x: unknown): x is string {
  return typeof x === "string" && DATE_RE.test(x);
}
