import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GAME_IDS } from "./types";

/**
 * The database checks `game` against a fixed list. A game added here without a
 * migration that widens that list deploys fine and then fails every save.
 */
const dir = path.join(process.cwd(), "supabase", "migrations");
const sql = readdirSync(dir)
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => readFileSync(path.join(dir, f), "utf8"));

/** The game list of the newest migration that (re)defines this constraint. */
function latestGameList(constraint: string): string[] {
  // [(] and [)] match literal parentheses without escapes
  const pattern = new RegExp(`${constraint} check [(]game in [(]([^)]*)[)][)]`, "g");
  let last: string | undefined;
  for (const file of sql) for (const m of file.matchAll(pattern)) last = m[1];
  if (last === undefined) throw new Error(`no migration defines ${constraint}`);
  return [...last.matchAll(/'([a-z]+)'/g)].map((m) => m[1]!).sort();
}

describe("database game checks", () => {
  it.each(["runs_game_check", "challenges_game_check"])("%s allows exactly GAME_IDS", (constraint) => {
    expect(latestGameList(constraint)).toEqual([...GAME_IDS].sort());
  });
});
