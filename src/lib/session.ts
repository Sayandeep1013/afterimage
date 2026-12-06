/**
 * Game-session tokens (server only: uses node:crypto and SESSION_SECRET).
 * Never import this from client code.
 *
 * token = base64url(HMAC_SHA256(SESSION_SECRET, "game|mode|kind|code|seed|issuedAt"))
 * The token proves the server issued this seed for this game/mode/kind/code at issuedAt.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { GameId, Mode, RunKind } from "@/games/types";

export type SessionClaims = {
  game: GameId;
  mode: Mode;
  kind: RunKind;
  /** challenge code; null/undefined for solo and daily (signed as "") */
  code?: string | null;
  seed: string;
  issuedAt: number;
};

const DEV_SECRET = "afterimage-dev-secret-do-not-use-in-production";
let warnedDevSecret = false;

function getSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (secret && secret.length > 0) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "SESSION_SECRET is not set. Set it to a long random string in the deployment environment.",
    );
  }
  if (!warnedDevSecret) {
    warnedDevSecret = true;
    console.warn("[afterimage] SESSION_SECRET is not set; using a fixed development secret.");
  }
  return DEV_SECRET;
}

function message(c: SessionClaims): string {
  return [c.game, c.mode, c.kind, c.code ?? "", c.seed, String(c.issuedAt)].join("|");
}

export function signSession(claims: SessionClaims): string {
  return createHmac("sha256", getSecret()).update(message(claims)).digest("base64url");
}

/** Constant-time check that `token` was issued for exactly these claims. */
export function verifySession(claims: SessionClaims, token: string): boolean {
  if (typeof token !== "string" || token.length === 0 || token.length > 128) return false;
  const expected = Buffer.from(signSession(claims), "utf8");
  const given = Buffer.from(token, "utf8");
  if (expected.length !== given.length) return false;
  return timingSafeEqual(expected, given);
}

/** sha256 hex of a token, stored to make each token single-use. */
export function tokenHash(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}
