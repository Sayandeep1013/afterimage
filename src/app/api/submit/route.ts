import { ROUNDS, MAX_ROUND_SCORE, isGameId, isMode, isRunKind } from "@/games/types";
import { getLogic } from "@/games/registry";
import type { SubmitResponse } from "@/lib/api-types";
import { dailyDate, dailySeed } from "@/lib/daily";
import { clamp, round2 } from "@/lib/rng";
import { tokenHash, verifySession } from "@/lib/session";
import { getStore, isDuplicateError, type Board, type RunRecord } from "@/lib/store";
import {
  fail,
  isDeviceId,
  isSeed,
  normalizeCode,
  normalizeInitials,
  ok,
  readJsonObject,
  serverError,
  serverTz,
} from "../_shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A run of 5 rounds cannot honestly finish faster than this. */
const MIN_RUN_MS = 12_000;
/** Sessions expire after 30 minutes. */
const MAX_RUN_MS = 30 * 60 * 1000;

/** Verify the session token, re-score the picks on the server, store the run. Body: SubmitRequest. */
export async function POST(req: Request) {
  const body = await readJsonObject(req);
  if (!body) return fail(400, "bad_request", "expected a JSON object body.");

  const { game, mode, kind, seed, token, issuedAt, deviceId, picks } = body;
  if (!isGameId(game)) return fail(400, "bad_request", "unknown game.");
  if (!isMode(mode)) return fail(400, "bad_request", "unknown mode.");
  if (!isRunKind(kind)) return fail(400, "bad_request", "unknown kind.");
  if (!isSeed(seed)) return fail(400, "bad_request", "missing or invalid seed.");
  if (typeof token !== "string" || token.length === 0 || token.length > 128) {
    return fail(400, "bad_request", "missing or invalid token.");
  }
  if (typeof issuedAt !== "number" || !Number.isSafeInteger(issuedAt) || issuedAt <= 0) {
    return fail(400, "bad_request", "missing or invalid issuedAt.");
  }
  if (!isDeviceId(deviceId)) return fail(400, "bad_request", "missing or invalid deviceId.");
  const initials = normalizeInitials(body.initials);
  if (!initials) return fail(400, "bad_request", "initials must be 1 to 3 letters A–Z.");
  if (!Array.isArray(picks) || picks.length !== ROUNDS) {
    return fail(400, "bad_request", `expected exactly ${ROUNDS} picks.`);
  }

  let code: string | null = null;
  if (kind === "challenge") {
    code = normalizeCode(body.code);
    if (!code) return fail(400, "bad_request", "missing or invalid challenge code.");
  }

  if (!verifySession({ game, mode, kind, code, seed, issuedAt }, token)) {
    return fail(401, "invalid_token", "this session was not issued by us.");
  }
  const elapsed = Date.now() - issuedAt;
  if (elapsed < MIN_RUN_MS) return fail(400, "too_fast", "that was faster than humanly possible.");
  if (elapsed > MAX_RUN_MS) return fail(400, "session_expired", "this session expired. start a new run.");

  try {
    const store = getStore();
    let date: string | null = null;

    if (kind === "daily") {
      date = dailyDate(new Date(issuedAt), serverTz());
      if (mode !== "hard" || seed !== dailySeed(game, date)) {
        return fail(400, "bad_request", "seed does not match the daily.");
      }
      if (await store.hasDailyRun(game, date, deviceId)) {
        return fail(409, "already_played_daily", "you already played today's daily.");
      }
    } else if (kind === "challenge" && code) {
      const challenge = await store.getChallenge(code);
      if (!challenge) return fail(404, "challenge_not_found", "no challenge with that code.");
      if (challenge.seed !== seed || challenge.mode !== mode || challenge.game !== game) {
        return fail(400, "bad_request", "seed does not match the challenge.");
      }
    }

    const logic = getLogic(game);
    const targets: unknown[] = logic.targets(seed, mode, ROUNDS);
    const parsed: unknown[] = [];
    const roundScores: number[] = [];
    for (let i = 0; i < ROUNDS; i++) {
      const target = targets[i];
      if (target === undefined) return serverError(new Error(`no target for round ${i}`));
      const pick: unknown = logic.parsePick(picks[i]);
      if (pick === null || pick === undefined) {
        return fail(400, "bad_request", `pick ${i + 1} is invalid.`);
      }
      const s = Number(logic.score(target, pick, mode));
      roundScores.push(round2(clamp(Number.isFinite(s) ? s : 0, 0, MAX_ROUND_SCORE)));
      parsed.push(pick);
    }
    const total = round2(roundScores.reduce((a, b) => a + b, 0));

    let run: RunRecord;
    try {
      run = await store.insertRun({
        game,
        mode,
        kind,
        seed,
        token_hash: tokenHash(token),
        device_id: deviceId,
        initials,
        picks: parsed,
        round_scores: roundScores,
        total,
        daily_date: date,
        challenge_code: code,
      });
    } catch (e) {
      if (isDuplicateError(e)) {
        if (e.reason === "daily") {
          return fail(409, "already_played_daily", "you already played today's daily.");
        }
        return fail(409, "token_used", "this run was already submitted.");
      }
      throw e;
    }

    let board: Board;
    if (kind === "daily" && date) board = { kind: "daily", game, dailyDate: date };
    else if (kind === "challenge" && code) board = { kind: "challenge", game, challengeCode: code };
    else board = { kind: "solo", game, mode };

    const { rank, count } = await store.rank({ ...board, total });
    const res: SubmitResponse = { runId: run.id, roundScores, total, rank, count };
    return ok(res);
  } catch (e) {
    return serverError(e);
  }
}
