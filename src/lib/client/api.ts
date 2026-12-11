"use client";
import type {
  ChallengeCreateResponse,
  ChallengeResponse,
  DailyResponse,
  LeaderboardResponse,
  SessionRequest,
  SessionResponse,
  StatsResponse,
  SubmitRequest,
  SubmitResponse,
} from "@/lib/api-types";
import type { GameId, Mode, RunKind } from "@/games/types";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError(
      res.status,
      typeof body.error === "string" ? body.error : "error",
      typeof body.message === "string" ? body.message : `request failed (${res.status})`,
    );
  }
  return body as T;
}

export const api = {
  session: (req: SessionRequest) =>
    call<SessionResponse>("/api/session", { method: "POST", body: JSON.stringify(req) }),
  submit: (req: SubmitRequest) =>
    call<SubmitResponse>("/api/submit", { method: "POST", body: JSON.stringify(req) }),
  leaderboard: (q: {
    game: GameId;
    kind: RunKind;
    mode?: Mode;
    date?: string;
    code?: string;
    limit?: number;
    device?: string;
  }) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(q)) if (v !== undefined) p.set(k, String(v));
    return call<LeaderboardResponse>(`/api/leaderboard?${p}`);
  },
  createChallenge: (runId: string, deviceId: string) =>
    call<ChallengeCreateResponse>("/api/challenge", {
      method: "POST",
      body: JSON.stringify({ runId, deviceId }),
    }),
  challenge: (code: string, device?: string) =>
    call<ChallengeResponse>(
      `/api/challenge/${encodeURIComponent(code)}${device ? `?device=${device}` : ""}`,
    ),
  stats: (device: string) => call<StatsResponse>(`/api/stats?device=${encodeURIComponent(device)}`),
  daily: (device: string) => call<DailyResponse>(`/api/daily?device=${encodeURIComponent(device)}`),
};
