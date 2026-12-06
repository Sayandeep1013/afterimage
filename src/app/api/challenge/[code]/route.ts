import type { ChallengeResponse } from "@/lib/api-types";
import { getStore } from "@/lib/store";
import { fail, isDeviceId, normalizeCode, ok, serverError } from "../../_shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BOARD_LIMIT = 100;

/** GET /api/challenge/{code}?device= → the challenge plus its board (creator's run included). */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code: rawCode } = await params;
  const code = normalizeCode(rawCode);
  if (!code) return fail(400, "bad_request", "invalid challenge code.");

  const deviceParam = new URL(req.url).searchParams.get("device");
  const deviceId = isDeviceId(deviceParam) ? deviceParam : undefined;

  try {
    const store = getStore();
    const challenge = await store.getChallenge(code);
    if (!challenge) return fail(404, "challenge_not_found", "no challenge with that code.");

    const [creatorRun, board] = await Promise.all([
      store.getRun(challenge.creator_run_id),
      store.leaderboard({
        kind: "challenge",
        game: challenge.game,
        challengeCode: challenge.code,
        limit: BOARD_LIMIT,
        deviceId,
      }),
    ]);

    const res: ChallengeResponse = {
      code: challenge.code,
      game: challenge.game,
      mode: challenge.mode,
      creatorInitials: challenge.creator_initials,
      creatorTotal: creatorRun?.total ?? 0,
      createdAt: challenge.created_at,
      entries: board.entries,
    };
    return ok(res);
  } catch (e) {
    return serverError(e);
  }
}
