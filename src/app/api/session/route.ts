import { isGameId, isMode, isRunKind, type Mode } from "@/games/types";
import { getLogic } from "@/games/registry";
import type { SessionResponse } from "@/lib/api-types";
import { dailyDate, dailySeed } from "@/lib/daily";
import { randomSeed } from "@/lib/rng";
import { signSession } from "@/lib/session";
import { getStore } from "@/lib/store";
import { fail, isDeviceId, normalizeCode, ok, readJsonObject, serverError, serverTz } from "../_shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Issue a seed + signed token for a run. Body: SessionRequest. */
export async function POST(req: Request) {
  const body = await readJsonObject(req);
  if (!body) return fail(400, "bad_request", "expected a JSON object body.");

  const { game, mode, kind, code, deviceId } = body;
  if (!isGameId(game)) return fail(400, "bad_request", "unknown game.");
  if (!isMode(mode)) return fail(400, "bad_request", "unknown mode.");
  if (!isRunKind(kind)) return fail(400, "bad_request", "unknown kind.");
  if (!isDeviceId(deviceId)) return fail(400, "bad_request", "missing or invalid deviceId.");

  try {
    const store = getStore();
    const issuedAt = Date.now();
    let seed: string;
    let finalMode: Mode = mode;
    let finalCode: string | null = null;
    let date: string | undefined;

    if (kind === "daily") {
      finalMode = "hard";
      date = dailyDate(new Date(issuedAt), serverTz());
      if (await store.hasDailyRun(game, date, deviceId)) {
        return fail(409, "already_played_daily", "you already played today's daily. come back tomorrow.");
      }
      seed = dailySeed(game, date);
    } else if (kind === "challenge") {
      const c = normalizeCode(code);
      if (!c) return fail(400, "bad_request", "missing or invalid challenge code.");
      const challenge = await store.getChallenge(c);
      if (!challenge) return fail(404, "challenge_not_found", "no challenge with that code.");
      if (challenge.game !== game) {
        return fail(400, "bad_request", "that challenge is for a different game.");
      }
      seed = challenge.seed;
      finalMode = challenge.mode;
      finalCode = challenge.code;
    } else {
      if (!getLogic(game).modes.includes(mode)) {
        return fail(400, "bad_request", "this game does not have that mode.");
      }
      seed = randomSeed();
    }

    const token = signSession({ game, mode: finalMode, kind, code: finalCode, seed, issuedAt });
    const res: SessionResponse = { seed, token, issuedAt, mode: finalMode };
    if (date !== undefined) res.dailyDate = date;
    return ok(res);
  } catch (e) {
    return serverError(e);
  }
}
