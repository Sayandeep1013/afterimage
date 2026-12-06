import { isGameId, isMode, isRunKind, type Mode, type RunKind } from "@/games/types";
import type { LeaderboardResponse } from "@/lib/api-types";
import { dailyDate, isDailyDate } from "@/lib/daily";
import { getStore, type Board } from "@/lib/store";
import { fail, isDeviceId, normalizeCode, ok, serverError, serverTz } from "../_shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

/**
 * GET ?game&kind&mode&date&code&limit&device
 * - kind=solo (default): needs mode (defaults to "hard")
 * - kind=daily: date (YYYY-MM-DD, defaults to today)
 * - kind=challenge: code
 */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;

  const game = sp.get("game");
  if (!isGameId(game)) return fail(400, "bad_request", "unknown game.");

  const kindParam = sp.get("kind") ?? "solo";
  if (!isRunKind(kindParam)) return fail(400, "bad_request", "unknown kind.");
  const kind: RunKind = kindParam;

  const limitParam = sp.get("limit");
  let limit = DEFAULT_LIMIT;
  if (limitParam !== null) {
    const n = Number(limitParam);
    if (!Number.isInteger(n) || n < 1) return fail(400, "bad_request", "limit must be a positive integer.");
    limit = Math.min(n, MAX_LIMIT);
  }

  const deviceParam = sp.get("device");
  const deviceId = isDeviceId(deviceParam) ? deviceParam : undefined;

  let board: Board;
  if (kind === "daily") {
    const dateParam = sp.get("date");
    let date: string;
    if (dateParam === null) {
      date = dailyDate(new Date(), serverTz());
    } else if (isDailyDate(dateParam)) {
      date = dateParam;
    } else {
      return fail(400, "bad_request", "date must be YYYY-MM-DD.");
    }
    board = { kind: "daily", game, dailyDate: date };
  } else if (kind === "challenge") {
    const code = normalizeCode(sp.get("code"));
    if (!code) return fail(400, "bad_request", "missing or invalid challenge code.");
    board = { kind: "challenge", game, challengeCode: code };
  } else {
    const modeParam = sp.get("mode") ?? "hard";
    if (!isMode(modeParam)) return fail(400, "bad_request", "unknown mode.");
    const mode: Mode = modeParam;
    board = { kind: "solo", game, mode };
  }

  try {
    const { entries, count } = await getStore().leaderboard({ ...board, limit, deviceId });
    const res: LeaderboardResponse = { entries, count };
    return ok(res);
  } catch (e) {
    return serverError(e);
  }
}
