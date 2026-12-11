"use client";
/**
 * Anonymous identity: a random device id plus optional 1–3 letter initials,
 * both in localStorage. No accounts.
 */

const DEVICE_KEY = "afterimage.device";
const INITIALS_KEY = "afterimage.initials";
const MUTED_KEY = "afterimage.muted";
const DAILY_PREFIX = "afterimage.daily.";

function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* private mode or quota: ignore */
  }
}

export function getDeviceId(): string {
  let id = safeGet(DEVICE_KEY);
  if (!id || !/^[0-9a-f-]{36}$/.test(id)) {
    id = crypto.randomUUID();
    safeSet(DEVICE_KEY, id);
  }
  return id;
}

export function getInitials(): string {
  return safeGet(INITIALS_KEY) ?? "";
}

export function normalizeInitials(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .slice(0, 3);
}

export function setInitials(raw: string): string {
  const v = normalizeInitials(raw);
  safeSet(INITIALS_KEY, v);
  return v;
}

export function isMuted(): boolean {
  return safeGet(MUTED_KEY) === "1";
}
export function setMuted(muted: boolean): void {
  safeSet(MUTED_KEY, muted ? "1" : "0");
}

export type DailyRecord = { total: number; roundScores: number[]; runId?: string };

export function getDailyRecord(game: string, date: string): DailyRecord | null {
  const raw = safeGet(`${DAILY_PREFIX}${game}.${date}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as DailyRecord;
  } catch {
    return null;
  }
}
export function setDailyRecord(game: string, date: string, rec: DailyRecord): void {
  safeSet(`${DAILY_PREFIX}${game}.${date}`, JSON.stringify(rec));
}

const DAILY_PICK_KEY = "afterimage.dailyPick";
const DAILY_SEEN_KEY = "afterimage.dailySeen";

/** The games the player last chose to play as dailies (null: never chosen, so all of them). */
export function getDailyPick(): string[] | null {
  const raw = safeGet(DAILY_PICK_KEY);
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : null;
  } catch {
    return null;
  }
}
export function setDailyPick(games: readonly string[]): void {
  safeSet(DAILY_PICK_KEY, JSON.stringify(games));
}

/** The daily date on which the daily popup last opened by itself. */
export function getDailySeen(): string | null {
  return safeGet(DAILY_SEEN_KEY);
}
export function setDailySeen(date: string): void {
  safeSet(DAILY_SEEN_KEY, date);
}
