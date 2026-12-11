import { describe, expect, it } from "vitest";
import { isAdsenseClient, parseAdsMode, publisherId } from "./config";
import { afterBreak, afterRun, EMPTY_LEDGER, parseLedger, shouldBreak, type BreakLedger } from "./frequency";

const rules = { runsPerBreak: 3, minGapMs: 120_000, dailyFromPosition: 2 };
const CLIENT = "ca-pub-1234567890123456";

describe("ads config", () => {
  it("defaults to off", () => {
    expect(parseAdsMode(undefined, undefined)).toBe("off");
    expect(parseAdsMode("", CLIENT)).toBe("off");
    expect(parseAdsMode("yes", CLIENT)).toBe("off");
  });
  it("mock needs no account", () => {
    expect(parseAdsMode("mock", undefined)).toBe("mock");
    expect(parseAdsMode(" MOCK ", "")).toBe("mock");
  });
  it("live needs a valid publisher id", () => {
    expect(parseAdsMode("live", CLIENT)).toBe("live");
    expect(parseAdsMode("live", "")).toBe("off");
    expect(parseAdsMode("live", "pub-1234567890123456")).toBe("off");
  });
  it("checks and converts the client id", () => {
    expect(isAdsenseClient(CLIENT)).toBe(true);
    expect(isAdsenseClient("ca-pub-abc")).toBe(false);
    expect(publisherId(CLIENT)).toBe("pub-1234567890123456");
  });
});

describe("ad break frequency", () => {
  const T = 10_000_000;

  it("free play: every third finished run", () => {
    let l: BreakLedger = { ...EMPTY_LEDGER };
    const again = { kind: "again" } as const;
    l = afterRun(l);
    expect(shouldBreak(again, l, T, rules)).toBe(false);
    l = afterRun(l);
    expect(shouldBreak(again, l, T, rules)).toBe(false);
    l = afterRun(l);
    expect(shouldBreak(again, l, T, rules)).toBe(true);
    l = afterBreak(again, l, T);
    expect(l.runsSinceBreak).toBe(0);
    expect(shouldBreak(again, l, T + 1, rules)).toBe(false);
  });

  it("never two breaks inside the minimum gap", () => {
    const l: BreakLedger = { runsSinceBreak: 9, lastBreakAt: T };
    expect(shouldBreak({ kind: "again" }, l, T + 119_000, rules)).toBe(false);
    expect(shouldBreak({ kind: "again" }, l, T + 120_000, rules)).toBe(true);
  });

  it("daily queue: once a day, from the second game", () => {
    const today = "2026-12-11";
    const l: BreakLedger = { ...EMPTY_LEDGER };
    expect(shouldBreak({ kind: "daily-next", position: 1, today }, l, T, rules)).toBe(false);
    const req = { kind: "daily-next", position: 2, today } as const;
    expect(shouldBreak(req, l, T, rules)).toBe(true);
    const after = afterBreak(req, l, T);
    expect(shouldBreak({ ...req, position: 4 }, after, T + 10 * 60_000, rules)).toBe(false);
    expect(shouldBreak({ ...req, today: "2026-12-12" }, after, T + 10 * 60_000, rules)).toBe(true);
  });

  it("reads a damaged ledger as empty", () => {
    expect(parseLedger(null)).toEqual(EMPTY_LEDGER);
    expect(parseLedger("{oops")).toEqual(EMPTY_LEDGER);
    expect(parseLedger('{"runsSinceBreak":-3,"lastBreakAt":"x"}')).toEqual(EMPTY_LEDGER);
    expect(parseLedger('{"runsSinceBreak":2,"lastBreakAt":5,"dailyBreakDate":"2026-12-11"}')).toEqual({
      runsSinceBreak: 2,
      lastBreakAt: 5,
      dailyBreakDate: "2026-12-11",
    });
  });
});
