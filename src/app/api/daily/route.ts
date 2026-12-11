import type { DailyResponse } from "@/lib/api-types";
import { dailyDate } from "@/lib/daily";
import { summarizeDailies } from "@/lib/daily-stats";
import { getStore } from "@/lib/store";
import { fail, isDeviceId, ok, serverError, serverTz } from "../_shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Enough daily runs for a long streak across every game. */
const MAX_DAILY_RUNS = 5000;

/**
 * GET /api/daily?device= → today's daily date, which dailies this device has played today,
 * its streak and its daily totals. Everything is derived from the stored daily runs.
 */
export async function GET(req: Request) {
  const device = new URL(req.url).searchParams.get("device");
  if (!isDeviceId(device)) return fail(400, "bad_request", "missing or invalid device.");
  try {
    const today = dailyDate(new Date(), serverTz());
    const runs = await getStore().dailyRuns(device, MAX_DAILY_RUNS);
    const res: DailyResponse = summarizeDailies(runs, today);
    return ok(res);
  } catch (e) {
    return serverError(e);
  }
}
