import type { ChallengeCreateResponse } from "@/lib/api-types";
import { randomCode } from "@/lib/rng";
import { getStore, isDuplicateError } from "@/lib/store";
import { fail, isDeviceId, isUuid, ok, readJsonObject, serverError } from "../_shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_CODE_ATTEMPTS = 8;

/**
 * Turn a finished solo run into a challenge. Body: ChallengeCreateRequest.
 * Only the run's own device may do this. Idempotent: returns the existing code for that run.
 */
export async function POST(req: Request) {
  const body = await readJsonObject(req);
  if (!body) return fail(400, "bad_request", "expected a JSON object body.");
  const { runId, deviceId } = body;
  if (!isUuid(runId)) return fail(400, "bad_request", "missing or invalid runId.");
  if (!isDeviceId(deviceId)) return fail(400, "bad_request", "missing or invalid deviceId.");

  try {
    const store = getStore();
    const run = await store.getRun(runId.toLowerCase());
    if (!run) return fail(404, "run_not_found", "no run with that id.");
    if (run.device_id !== deviceId) return fail(403, "forbidden", "that run is not yours.");
    if (run.kind !== "solo") return fail(400, "bad_request", "only solo runs can become challenges.");

    const existing = await store.getChallengeByRun(run.id);
    if (existing) return ok<ChallengeCreateResponse>({ code: existing.code });

    for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
      try {
        const created = await store.createChallenge({
          code: randomCode(6),
          game: run.game,
          mode: run.mode,
          seed: run.seed,
          creator_run_id: run.id,
          creator_initials: run.initials,
        });
        return ok<ChallengeCreateResponse>({ code: created.code }, 201);
      } catch (e) {
        if (!isDuplicateError(e)) throw e;
        if (e.reason === "challenge_run") {
          // lost a race with a concurrent request for the same run
          const again = await store.getChallengeByRun(run.id);
          if (again) return ok<ChallengeCreateResponse>({ code: again.code });
          throw e;
        }
        // challenge_code collision: try another code
      }
    }
    return fail(503, "code_exhausted", "could not allocate a challenge code. try again.");
  } catch (e) {
    return serverError(e);
  }
}
