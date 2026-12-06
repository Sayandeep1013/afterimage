import type { StatsResponse, StatsRun } from "@/lib/api-types";
import { getStore } from "@/lib/store";
import { fail, isDeviceId, ok, serverError } from "../_shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_RUNS = 200;

/** GET /api/stats?device= → this device's most recent runs (newest first). */
export async function GET(req: Request) {
  const device = new URL(req.url).searchParams.get("device");
  if (!isDeviceId(device)) return fail(400, "bad_request", "missing or invalid device.");

  try {
    const runs = await getStore().runsForDevice(device, MAX_RUNS);
    const out: StatsRun[] = runs.map((r) => ({
      runId: r.id,
      game: r.game,
      mode: r.mode,
      kind: r.kind,
      total: r.total,
      roundScores: r.round_scores,
      dailyDate: r.daily_date,
      challengeCode: r.challenge_code,
      createdAt: r.created_at,
    }));
    const res: StatsResponse = { runs: out };
    return ok(res);
  } catch (e) {
    return serverError(e);
  }
}
