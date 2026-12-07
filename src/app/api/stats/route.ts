import type { StatsResponse } from "@/lib/api-types";
import { getStore } from "@/lib/store";
import { fail, isDeviceId, ok, serverError } from "../_shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Runs listed under "recent". */
const RECENT_RUNS = 25;
/** Totals per game for the sparkline. */
const SPARKLINE_RUNS = 24;

/**
 * GET /api/stats?device= → per-game best, average and daily dates over every run of
 * this device, plus its most recent runs (newest first).
 */
export async function GET(req: Request) {
  const device = new URL(req.url).searchParams.get("device");
  if (!isDeviceId(device)) return fail(400, "bad_request", "missing or invalid device.");

  try {
    const store = getStore();
    const [games, recent] = await Promise.all([
      store.gameSummaries(device, SPARKLINE_RUNS),
      store.runsForDevice(device, RECENT_RUNS),
    ]);
    const res: StatsResponse = {
      games,
      recent: recent.map((r) => ({
        runId: r.id,
        game: r.game,
        mode: r.mode,
        kind: r.kind,
        total: r.total,
        roundScores: r.round_scores,
        dailyDate: r.daily_date,
        challengeCode: r.challenge_code,
        createdAt: r.created_at,
      })),
    };
    return ok(res);
  } catch (e) {
    return serverError(e);
  }
}
