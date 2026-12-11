/**
 * When the between-runs ad break may show. Pure, so it can be tested; the client keeps the
 * ledger in sessionStorage.
 */
import { BREAK_RULES } from "./config";

export type BreakLedger = {
  /** runs finished since the last break */
  runsSinceBreak: number;
  /** Date.now() of the last break, 0 for never */
  lastBreakAt: number;
  /** daily date on which the daily queue last had a break */
  dailyBreakDate?: string;
};

export type BreakRequest =
  /** "again" after a free-play or challenge run */
  | { kind: "again" }
  /** moving on inside the daily queue; position is the 1-based game just finished */
  | { kind: "daily-next"; position: number; today: string };

export type BreakRules = { runsPerBreak: number; minGapMs: number; dailyFromPosition: number };

export const EMPTY_LEDGER: BreakLedger = { runsSinceBreak: 0, lastBreakAt: 0 };

export function shouldBreak(req: BreakRequest, ledger: BreakLedger, now: number, rules: BreakRules = BREAK_RULES): boolean {
  if (ledger.lastBreakAt && now - ledger.lastBreakAt < rules.minGapMs) return false;
  if (req.kind === "again") return ledger.runsSinceBreak >= rules.runsPerBreak;
  return req.position >= rules.dailyFromPosition && ledger.dailyBreakDate !== req.today;
}

export function afterRun(ledger: BreakLedger): BreakLedger {
  return { ...ledger, runsSinceBreak: ledger.runsSinceBreak + 1 };
}

export function afterBreak(req: BreakRequest, ledger: BreakLedger, now: number): BreakLedger {
  return {
    ...ledger,
    runsSinceBreak: 0,
    lastBreakAt: now,
    dailyBreakDate: req.kind === "daily-next" ? req.today : ledger.dailyBreakDate,
  };
}

export function parseLedger(raw: string | null): BreakLedger {
  if (!raw) return { ...EMPTY_LEDGER };
  try {
    const v = JSON.parse(raw) as Partial<BreakLedger>;
    return {
      runsSinceBreak: typeof v.runsSinceBreak === "number" && v.runsSinceBreak >= 0 ? v.runsSinceBreak : 0,
      lastBreakAt: typeof v.lastBreakAt === "number" && v.lastBreakAt >= 0 ? v.lastBreakAt : 0,
      dailyBreakDate: typeof v.dailyBreakDate === "string" ? v.dailyBreakDate : undefined,
    };
  } catch {
    return { ...EMPTY_LEDGER };
  }
}
