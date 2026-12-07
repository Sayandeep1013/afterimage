"use client";
/**
 * The round loop, shared by every game:
 * intro → loading → [countdown → stimulus → ghost → input → reveal] × 5 → results
 * Direct games (logic.direct) skip countdown, stimulus and ghost: [input → reveal] × 5.
 *
 * Targets come from a server-issued seed so the server can regenerate and re-score.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { AnyGameLogic, Mode, RunKind } from "@/games/types";
import { ROUNDS } from "@/games/types";
import type { SessionResponse, SubmitResponse } from "@/lib/api-types";
import { api, ApiError } from "@/lib/client/api";
import { getDeviceId, getInitials, normalizeInitials, setDailyRecord, setInitials } from "@/lib/client/device";
import { sfx, unlockAudio } from "@/lib/client/audio";
import { round2 } from "@/lib/rng";

export type Phase =
  | "intro"
  | "loading"
  | "countdown"
  | "stimulus"
  | "ghost"
  | "input"
  | "reveal"
  | "results"
  | "error";

export const COUNTDOWN_WORDS = ["ready", "set", "go"] as const;
export const COUNTDOWN_STEP_MS = 430;
export const GHOST_MS = 700;

export type SubmitState =
  | { status: "idle" }
  | { status: "needs-initials" }
  | { status: "pending" }
  | { status: "done"; result: SubmitResponse }
  | { status: "error"; message: string };

export type RunState = {
  phase: Phase;
  kind: RunKind;
  mode: Mode;
  code?: string;
  session?: SessionResponse;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  targets: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  picks: any[];
  scores: number[];
  round: number;
  /** performance.now() when the current phase began */
  phaseAt: number;
  error?: { code: string; message: string };
  submit: SubmitState;
};

export function useRun(logic: AnyGameLogic, initial: { mode: Mode; kind: RunKind; code?: string }) {
  const [state, setState] = useState<RunState>(() => ({
    phase: "intro",
    kind: initial.kind,
    mode: initial.mode,
    code: initial.code,
    targets: [],
    picks: [],
    scores: [],
    round: 0,
    phaseAt: 0,
    submit: { status: "idle" },
  }));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [pick, setPickState] = useState<any>(null);
  const pickRef = useRef<unknown>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const setPick = useCallback((p: unknown) => {
    pickRef.current = p;
    setPickState(p);
  }, []);

  const go = useCallback((phase: Phase, patch: Partial<RunState> = {}) => {
    setState((s) => ({ ...s, ...patch, phase, phaseAt: performance.now() }));
  }, []);

  const setMode = useCallback((mode: Mode) => setState((s) => ({ ...s, mode })), []);

  /** Begin a run of the given kind. */
  const start = useCallback(
    async (kind: RunKind = stateRef.current.kind) => {
      unlockAudio();
      sfx.tap();
      const { mode, code } = stateRef.current;
      go("loading", { kind, error: undefined, submit: { status: "idle" } });
      try {
        const session = await api.session({
          game: logic.id,
          mode,
          kind,
          code: kind === "challenge" ? code : undefined,
          deviceId: getDeviceId(),
        });
        const targets = logic.targets(session.seed, session.mode, ROUNDS);
        const fresh = { session, mode: session.mode, targets, picks: [], scores: [], round: 0 };
        if (logic.direct) {
          setPick(logic.initialPick(session.seed, 0, targets[0], session.mode));
          go("input", fresh);
        } else {
          go("countdown", fresh);
        }
      } catch (e) {
        const err =
          e instanceof ApiError
            ? { code: e.code, message: e.message }
            : { code: "network", message: "couldn't reach the server. check your connection." };
        go("error", { error: err });
      }
    },
    [go, logic, setPick],
  );

  /** Lock in a pick for the current round. */
  const submitPick = useCallback(
    (finalPick?: unknown) => {
      const s = stateRef.current;
      if (s.phase !== "input") return;
      const p = finalPick ?? pickRef.current;
      const target = s.targets[s.round];
      const score = logic.score(target, p, s.mode);
      sfx.submit();
      setState((prev) => ({
        ...prev,
        picks: [...prev.picks, p],
        scores: [...prev.scores, score],
        phase: "reveal",
        phaseAt: performance.now(),
      }));
    },
    [logic],
  );

  const next = useCallback(() => {
    const s = stateRef.current;
    if (s.phase !== "reveal") return;
    sfx.tap();
    if (s.round + 1 < ROUNDS) {
      const round = s.round + 1;
      if (logic.direct) {
        setPick(logic.initialPick(s.session!.seed, round, s.targets[round], s.mode));
        go("input", { round });
      } else {
        go("countdown", { round });
      }
    } else {
      sfx.final();
      go("results");
    }
  }, [go, logic, setPick]);

  const reset = useCallback(() => {
    go("intro", { targets: [], picks: [], scores: [], round: 0, submit: { status: "idle" }, error: undefined });
  }, [go]);

  // ── phase timers ──
  useEffect(() => {
    const s = state;
    const timers: number[] = [];
    const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));

    if (s.phase === "countdown") {
      COUNTDOWN_WORDS.forEach((_, i) => later(i * COUNTDOWN_STEP_MS, () => (i < 2 ? sfx.count(i) : sfx.go())));
      later(COUNTDOWN_WORDS.length * COUNTDOWN_STEP_MS, () => go("stimulus"));
    } else if (s.phase === "stimulus") {
      const target = s.targets[s.round];
      later(logic.stimulusMs(target, s.mode), () => {
        sfx.vanish();
        go("ghost");
      });
    } else if (s.phase === "ghost") {
      const target = s.targets[s.round];
      setPick(logic.initialPick(s.session!.seed, s.round, target, s.mode));
      later(GHOST_MS, () => go("input"));
    } else if (s.phase === "input") {
      const limit = logic.inputTimerMs(s.mode);
      if (limit) later(limit, () => submitPick());
    } else if (s.phase === "reveal") {
      const score = s.scores[s.round] ?? 0;
      later(500, () => (score < 3 ? sfx.glitch() : sfx.reveal(score)));
    }
    return () => timers.forEach((t) => window.clearTimeout(t));
    // phaseAt changes on every transition, including countdown → countdown between rounds
  }, [state.phase, state.phaseAt]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── submit the run when results appear ──
  const submitRun = useCallback(
    async (initialsRaw?: string) => {
      const s = stateRef.current;
      if (!s.session) return;
      const initials = normalizeInitials(initialsRaw ?? getInitials());
      if (!initials) {
        setState((p) => ({ ...p, submit: { status: "needs-initials" } }));
        return;
      }
      setInitials(initials);
      setState((p) => ({ ...p, submit: { status: "pending" } }));
      try {
        const result = await api.submit({
          game: logic.id,
          mode: s.mode,
          kind: s.kind,
          code: s.kind === "challenge" ? s.code : undefined,
          seed: s.session.seed,
          token: s.session.token,
          issuedAt: s.session.issuedAt,
          deviceId: getDeviceId(),
          initials,
          picks: s.picks,
        });
        if (s.kind === "daily" && s.session.dailyDate) {
          setDailyRecord(logic.id, s.session.dailyDate, {
            total: result.total,
            roundScores: result.roundScores,
            runId: result.runId,
          });
        }
        setState((p) => ({ ...p, scores: result.roundScores, submit: { status: "done", result } }));
      } catch (e) {
        const message =
          e instanceof ApiError ? e.message : "couldn't save this run. your score still counts here.";
        setState((p) => ({ ...p, submit: { status: "error", message } }));
      }
    },
    [logic],
  );

  useEffect(() => {
    if (state.phase === "results" && state.submit.status === "idle") void submitRun();
  }, [state.phase, state.submit.status, submitRun]);

  const total = round2(state.scores.reduce((a, b) => a + b, 0));

  return { state, pick, setPick, setMode, start, submitPick, next, reset, submitRun, total };
}
