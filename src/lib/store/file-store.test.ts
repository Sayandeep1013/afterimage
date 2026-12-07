import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FileStore } from "./file-store";
import { DuplicateError, type NewRun } from "./types";

let dir: string;
let file: string;
let tokenN = 0;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "afterimage-store-"));
  file = path.join(dir, "nested", "store.json");
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

function newRun(over: Partial<NewRun> = {}): NewRun {
  tokenN += 1;
  return {
    game: "color",
    mode: "hard",
    kind: "solo",
    seed: "abcdef0123456789abcdef01",
    token_hash: tokenN.toString(16).padStart(64, "0"),
    device_id: "device-aaaaaaaa",
    initials: "ABC",
    picks: [{ h: 1, s: 2, b: 3 }],
    round_scores: [8, 8, 8, 8, 8],
    total: 40,
    daily_date: null,
    challenge_code: null,
    ...over,
  };
}

async function expectDuplicate(p: Promise<unknown>, reason: DuplicateError["reason"]) {
  const err = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(DuplicateError);
  expect((err as DuplicateError).reason).toBe(reason);
}

describe("FileStore", () => {
  it("inserts, reads back, and persists across instances", async () => {
    const a = new FileStore(file);
    const run = await a.insertRun(newRun());
    expect(run.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(run.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(await a.getRun(run.id)).toEqual(run);
    expect(await a.getRun("00000000-0000-0000-0000-000000000000")).toBeNull();

    const onDisk = JSON.parse(await readFile(file, "utf8")) as { runs: unknown[] };
    expect(onDisk.runs).toHaveLength(1);

    const b = new FileStore(file);
    expect(await b.getRun(run.id)).toEqual(run);
  });

  it("returns copies, not the cached objects", async () => {
    const s = new FileStore(file);
    const run = await s.insertRun(newRun());
    run.total = 0;
    expect((await s.getRun(run.id))?.total).toBe(40);
  });

  it("rejects a reused token", async () => {
    const s = new FileStore(file);
    const r = newRun();
    await s.insertRun(r);
    await expectDuplicate(s.insertRun({ ...r }), "token");
  });

  it("allows one daily per device per game per date", async () => {
    const s = new FileStore(file);
    const daily = { kind: "daily" as const, daily_date: "2026-12-06", seed: "daily:color:2026-12-06" };
    await s.insertRun(newRun(daily));
    expect(await s.hasDailyRun("color", "2026-12-06", "device-aaaaaaaa")).toBe(true);
    expect(await s.hasDailyRun("color", "2026-12-07", "device-aaaaaaaa")).toBe(false);
    expect(await s.hasDailyRun("sound", "2026-12-06", "device-aaaaaaaa")).toBe(false);

    await expectDuplicate(s.insertRun(newRun(daily)), "daily");
    // other device, other date, other game are fine
    await s.insertRun(newRun({ ...daily, device_id: "device-bbbbbbbb" }));
    await s.insertRun(newRun({ ...daily, daily_date: "2026-12-07" }));
    await s.insertRun(newRun({ ...daily, game: "sound" }));
  });

  it("serializes concurrent inserts (no lost writes, duplicates caught)", async () => {
    const s = new FileStore(file);
    const same = newRun();
    const results = await Promise.allSettled([
      s.insertRun(newRun()),
      s.insertRun(newRun()),
      s.insertRun(same),
      s.insertRun({ ...same }),
      s.insertRun(newRun()),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(4);
    const reloaded = new FileStore(file);
    expect(await reloaded.runsForDevice("device-aaaaaaaa", 100)).toHaveLength(4);
  });

  it("builds the solo board from solo + challenge runs of the same mode", async () => {
    const s = new FileStore(file);
    await s.insertRun(newRun({ total: 30, initials: "LOW" }));
    const top = await s.insertRun(newRun({ total: 45, initials: "TOP", device_id: "device-bbbbbbbb" }));
    await s.insertRun(newRun({ total: 40, kind: "challenge", challenge_code: "ABC234" }));
    await s.insertRun(newRun({ total: 49, mode: "easy" }));
    await s.insertRun(newRun({ total: 50, kind: "daily", daily_date: "2026-12-06" }));
    await s.insertRun(newRun({ total: 48, game: "sound" }));

    const board = await s.leaderboard({
      kind: "solo",
      game: "color",
      mode: "hard",
      limit: 2,
      deviceId: "device-bbbbbbbb",
    });
    expect(board.count).toBe(3);
    expect(board.entries.map((e) => e.total)).toEqual([45, 40]);
    expect(board.entries[0]).toEqual({
      runId: top.id,
      initials: "TOP",
      total: 45,
      roundScores: [8, 8, 8, 8, 8],
      createdAt: top.created_at,
      isMe: true,
    });
    expect(board.entries[1]?.isMe).toBe(false);
    for (const e of board.entries) {
      expect(Object.keys(e).sort()).toEqual(
        ["createdAt", "initials", "isMe", "roundScores", "runId", "total"].sort(),
      );
    }
  });

  it("ranks by strictly greater totals (ties share a rank)", async () => {
    const s = new FileStore(file);
    for (const total of [45, 40, 40, 30]) await s.insertRun(newRun({ total }));
    const q = { kind: "solo" as const, game: "color" as const, mode: "hard" as const };
    expect(await s.rank({ ...q, total: 50 })).toEqual({ rank: 1, count: 4 });
    expect(await s.rank({ ...q, total: 45 })).toEqual({ rank: 1, count: 4 });
    expect(await s.rank({ ...q, total: 40 })).toEqual({ rank: 2, count: 4 });
    expect(await s.rank({ ...q, total: 30 })).toEqual({ rank: 4, count: 4 });
    expect(await s.rank({ ...q, total: 10 })).toEqual({ rank: 5, count: 4 });
  });

  it("builds the daily board for one date only", async () => {
    const s = new FileStore(file);
    await s.insertRun(newRun({ kind: "daily", daily_date: "2026-12-06", total: 20 }));
    await s.insertRun(
      newRun({ kind: "daily", daily_date: "2026-12-06", total: 35, device_id: "device-bbbbbbbb" }),
    );
    await s.insertRun(newRun({ kind: "daily", daily_date: "2026-12-05", total: 50 }));
    await s.insertRun(newRun({ total: 49 }));
    const board = await s.leaderboard({ kind: "daily", game: "color", dailyDate: "2026-12-06", limit: 50 });
    expect(board.count).toBe(2);
    expect(board.entries.map((e) => e.total)).toEqual([35, 20]);
    expect(await s.rank({ kind: "daily", game: "color", dailyDate: "2026-12-06", total: 20 })).toEqual({
      rank: 2,
      count: 2,
    });
  });

  it("creates challenges; the challenge board includes the creator's run", async () => {
    const s = new FileStore(file);
    const creator = await s.insertRun(newRun({ total: 38, initials: "CRE" }));
    const ch = await s.createChallenge({
      code: "ABC234",
      game: "color",
      mode: "hard",
      seed: creator.seed,
      creator_run_id: creator.id,
      creator_initials: "CRE",
    });
    expect(ch.created_at).toMatch(/^\d{4}-/);
    expect(await s.getChallenge("ABC234")).toEqual(ch);
    expect(await s.getChallenge("ZZZ999")).toBeNull();
    expect(await s.getChallengeByRun(creator.id)).toEqual(ch);

    await expectDuplicate(
      s.createChallenge({ ...ch, creator_run_id: "11111111-1111-1111-1111-111111111111" }),
      "challenge_code",
    );
    await expectDuplicate(s.createChallenge({ ...ch, code: "XYZ789" }), "challenge_run");

    await s.insertRun(
      newRun({ kind: "challenge", challenge_code: "ABC234", total: 42, device_id: "device-bbbbbbbb" }),
    );
    await s.insertRun(newRun({ kind: "challenge", challenge_code: "OTHER1", total: 50 }));
    await s.insertRun(newRun({ total: 49 }));

    const board = await s.leaderboard({
      kind: "challenge",
      game: "color",
      challengeCode: "ABC234",
      limit: 10,
      deviceId: "device-aaaaaaaa",
    });
    expect(board.count).toBe(2);
    expect(board.entries.map((e) => [e.initials, e.total, e.isMe])).toEqual([
      ["ABC", 42, false],
      ["CRE", 38, true],
    ]);
    expect(await s.rank({ kind: "challenge", game: "color", challengeCode: "ABC234", total: 38 })).toEqual({
      rank: 2,
      count: 2,
    });
  });

  it("lists a device's runs newest first, with a limit", async () => {
    const s = new FileStore(file);
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) ids.push((await s.insertRun(newRun({ total: i }))).id);
    await s.insertRun(newRun({ device_id: "device-bbbbbbbb" }));
    const runs = await s.runsForDevice("device-aaaaaaaa", 3);
    expect(runs.map((r) => r.id)).toEqual([ids[4], ids[3], ids[2]]);
  });

  it("summarises every run of each game, however many other games were played since", async () => {
    const s = new FileStore(file);
    await s.insertRun(newRun({ total: 49, kind: "daily", daily_date: "2026-12-06" }));
    await s.insertRun(newRun({ total: 20, kind: "daily", daily_date: "2026-12-07" }));
    // many newer runs of another game must not push color's best or dailies out
    for (let i = 0; i < 30; i++) await s.insertRun(newRun({ game: "dots", total: i }));
    await s.insertRun(newRun({ game: "color", total: 30, device_id: "device-bbbbbbbb" }));

    const summaries = await s.gameSummaries("device-aaaaaaaa", 3);
    const color = summaries.find((g) => g.game === "color");
    const dots = summaries.find((g) => g.game === "dots");
    expect(color).toEqual({
      game: "color",
      runs: 2,
      best: 49,
      average: 34.5,
      dailyDates: ["2026-12-07", "2026-12-06"],
      recentTotals: [49, 20],
    });
    expect(dots?.runs).toBe(30);
    expect(dots?.best).toBe(29);
    expect(dots?.recentTotals).toEqual([27, 28, 29]);
    expect(summaries).toHaveLength(2);
  });
});
