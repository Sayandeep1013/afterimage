import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { signSession, tokenHash, verifySession, type SessionClaims } from "./session";

const prevSecret = process.env.SESSION_SECRET;
beforeAll(() => {
  process.env.SESSION_SECRET = "test-secret-abc";
});
afterAll(() => {
  if (prevSecret === undefined) delete process.env.SESSION_SECRET;
  else process.env.SESSION_SECRET = prevSecret;
});

const base: SessionClaims = {
  game: "color",
  mode: "hard",
  kind: "solo",
  code: null,
  seed: "0123456789abcdef01234567",
  issuedAt: 1_765_000_000_000,
};

describe("session tokens", () => {
  it("roundtrips", () => {
    const token = signSession(base);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(verifySession(base, token)).toBe(true);
  });

  it("is deterministic and treats a missing code like null", () => {
    const { code: _code, ...noCode } = base;
    expect(signSession(noCode)).toBe(signSession(base));
  });

  it("fails when any claim is tampered with", () => {
    const token = signSession(base);
    const tampered: SessionClaims[] = [
      { ...base, game: "sound" },
      { ...base, mode: "easy" },
      { ...base, kind: "daily" },
      { ...base, code: "ABC123" },
      { ...base, seed: "0123456789abcdef01234568" },
      { ...base, issuedAt: base.issuedAt - 60_000 },
    ];
    for (const claims of tampered) expect(verifySession(claims, token)).toBe(false);
  });

  it("fails for a modified or malformed token", () => {
    const token = signSession(base);
    const flipped = (token[0] === "A" ? "B" : "A") + token.slice(1);
    expect(verifySession(base, flipped)).toBe(false);
    expect(verifySession(base, token.slice(0, -1))).toBe(false);
    expect(verifySession(base, `${token}=`)).toBe(false);
    expect(verifySession(base, "")).toBe(false);
  });

  it("fails under a different secret", () => {
    const token = signSession(base);
    process.env.SESSION_SECRET = "another-secret";
    try {
      expect(verifySession(base, token)).toBe(false);
    } finally {
      process.env.SESSION_SECRET = "test-secret-abc";
    }
  });

  it("hashes tokens to stable sha256 hex", () => {
    const token = signSession(base);
    const h = tokenHash(token);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(tokenHash(token)).toBe(h);
    expect(tokenHash(`${token}x`)).not.toBe(h);
  });
});
