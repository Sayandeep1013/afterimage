/**
 * Helpers shared by the /api route handlers (server only).
 * Not a route: Next only treats route.ts / page.tsx as special files.
 */
import { NextResponse } from "next/server";

export type ApiError = { error: string; message: string };

const NO_STORE = { "cache-control": "no-store" };

export function ok<T>(data: T, status = 200): NextResponse<T> {
  return NextResponse.json(data, { status, headers: NO_STORE });
}

export function fail(status: number, error: string, message: string): NextResponse<ApiError> {
  return NextResponse.json({ error, message }, { status, headers: NO_STORE });
}

export function serverError(e: unknown): NextResponse<ApiError> {
  console.error("[afterimage] api error", e);
  return fail(500, "server_error", "something went wrong on our side.");
}

const MAX_BODY_BYTES = 32 * 1024;

/** Parse a JSON object body. Returns null for oversize, malformed or non-object bodies. */
export async function readJsonObject(req: Request): Promise<Record<string, unknown> | null> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return null;
  let text: string;
  try {
    text = await req.text();
  } catch {
    return null;
  }
  if (text.length > MAX_BODY_BYTES) return null;
  try {
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

// ---------- validators ----------

/** Client-generated device id (uuid or similar opaque token). */
export function isDeviceId(x: unknown): x is string {
  return typeof x === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(x);
}

export function isUuid(x: unknown): x is string {
  return (
    typeof x === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x)
  );
}

/** Normalizes (trim + uppercase) and validates a challenge code; null if invalid. */
export function normalizeCode(x: unknown): string | null {
  if (typeof x !== "string") return null;
  const code = x.trim().toUpperCase();
  return /^[A-Z0-9]{6}$/.test(code) ? code : null;
}

/** Normalizes (trim + uppercase) and validates initials; null if invalid. */
export function normalizeInitials(x: unknown): string | null {
  if (typeof x !== "string") return null;
  const v = x.trim().toUpperCase();
  return /^[A-Z]{1,3}$/.test(v) ? v : null;
}

/** Server seeds are hex (solo) or "daily:{game}:{YYYY-MM-DD}". No "|" (the token separator). */
export function isSeed(x: unknown): x is string {
  return typeof x === "string" && /^[a-z0-9:-]{1,64}$/.test(x);
}

export function serverTz(): string {
  const tz = process.env.DAILY_TZ;
  return tz && tz.length > 0 ? tz : "UTC";
}
