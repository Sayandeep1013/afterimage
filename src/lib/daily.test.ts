import { afterEach, describe, expect, it } from "vitest";
import { dailyDate, dailySeed, isDailyDate } from "./daily";

const at = (iso: string) => new Date(iso);

describe("dailyDate", () => {
  const prevTz = process.env.DAILY_TZ;
  afterEach(() => {
    if (prevTz === undefined) delete process.env.DAILY_TZ;
    else process.env.DAILY_TZ = prevTz;
  });

  it("formats YYYY-MM-DD in UTC", () => {
    expect(dailyDate(at("2026-12-06T00:00:00Z"), "UTC")).toBe("2026-12-06");
    expect(dailyDate(at("2026-12-06T23:59:59.999Z"), "UTC")).toBe("2026-12-06");
    expect(dailyDate(at("2026-01-05T12:00:00Z"), "UTC")).toBe("2026-01-05");
  });

  it("rolls over ahead of UTC in eastern zones", () => {
    // Asia/Kolkata is UTC+5:30
    expect(dailyDate(at("2026-12-06T18:29:59Z"), "Asia/Kolkata")).toBe("2026-12-06");
    expect(dailyDate(at("2026-12-06T18:30:00Z"), "Asia/Kolkata")).toBe("2026-12-07");
    // Pacific/Kiritimati is UTC+14
    expect(dailyDate(at("2026-12-06T10:00:00Z"), "Pacific/Kiritimati")).toBe("2026-12-07");
  });

  it("lags UTC in western zones, across DST", () => {
    // New York in December is UTC-5
    expect(dailyDate(at("2026-12-06T04:59:59Z"), "America/New_York")).toBe("2026-12-05");
    expect(dailyDate(at("2026-12-06T05:00:00Z"), "America/New_York")).toBe("2026-12-06");
    // New York in July is UTC-4
    expect(dailyDate(at("2026-07-01T03:59:59Z"), "America/New_York")).toBe("2026-06-30");
    expect(dailyDate(at("2026-07-01T04:00:00Z"), "America/New_York")).toBe("2026-07-01");
  });

  it("crosses the year boundary", () => {
    expect(dailyDate(at("2026-12-31T23:59:59Z"), "UTC")).toBe("2026-12-31");
    expect(dailyDate(at("2026-12-31T15:00:00Z"), "Asia/Tokyo")).toBe("2027-01-01");
    expect(dailyDate(at("2027-01-01T02:00:00Z"), "America/Los_Angeles")).toBe("2026-12-31");
  });

  it("defaults to DAILY_TZ, then UTC", () => {
    const t = at("2026-12-06T20:00:00Z");
    delete process.env.DAILY_TZ;
    expect(dailyDate(t)).toBe("2026-12-06");
    process.env.DAILY_TZ = "Asia/Tokyo";
    expect(dailyDate(t)).toBe("2026-12-07");
  });

  it("throws on an unknown time zone", () => {
    expect(() => dailyDate(at("2026-12-06T00:00:00Z"), "Not/AZone")).toThrow(RangeError);
  });
});

describe("dailySeed / isDailyDate", () => {
  it("builds the seed", () => {
    expect(dailySeed("color", "2026-12-06")).toBe("daily:color:2026-12-06");
  });
  it("validates dates", () => {
    expect(isDailyDate("2026-12-06")).toBe(true);
    expect(isDailyDate("2026-13-01")).toBe(false);
    expect(isDailyDate("2026-1-01")).toBe(false);
    expect(isDailyDate(20261206)).toBe(false);
  });
});
