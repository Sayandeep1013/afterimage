"use client";
/**
 * The browser side of ads.
 *
 * Three rules hold everywhere:
 * 1. Nothing ad-related shows, loads or refreshes while a run is being played (the games
 *    measure perception and timing; a moving ad or a busy main thread changes the score).
 *    GameScreen reports play through setPlaying().
 * 2. No web ads inside the Android app: AdSense ads in a WebView break Google's policy.
 *    The app would use AdMob instead (not built yet).
 * 3. Ad breaks only happen between runs, and only as often as frequency.ts allows.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { setAudioPaused } from "@/lib/client/audio";
import { ADS_MODE, ADS_TEST, ADSENSE_CLIENT } from "./config";
import { afterBreak, afterRun, parseLedger, shouldBreak, type BreakRequest } from "./frequency";

type AdBreakPlacement = {
  type: "start" | "pause" | "next" | "browse" | "reward" | "preroll";
  name: string;
  beforeAd?: () => void;
  afterAd?: () => void;
  adBreakDone?: (info: { breakStatus: string }) => void;
};

declare global {
  interface Window {
    adsbygoogle?: unknown[] & { loaded?: boolean };
    adBreak?: (o: AdBreakPlacement) => void;
    adConfig?: (o: Record<string, unknown>) => void;
    googlefc?: { callbackQueue?: unknown[]; showRevocationMessage?: () => void };
    Capacitor?: { isNativePlatform?: () => boolean };
  }
}

/* ───────────────────────── play lock ───────────────────────── */

let playing = false;
const playListeners = new Set<() => void>();

export function setPlaying(v: boolean): void {
  if (playing === v) return;
  playing = v;
  playListeners.forEach((l) => l());
}

function subscribePlaying(l: () => void) {
  playListeners.add(l);
  return () => playListeners.delete(l);
}

/** True while a run is between "start" and its results screen. */
export function usePlaying(): boolean {
  return useSyncExternalStore(subscribePlaying, () => playing, () => false);
}

/* ───────────────────────── where ads may run ───────────────────────── */

export function isInApp(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.Capacitor?.isNativePlatform?.()) return true;
  } catch {
    /* fall through to the user agent */
  }
  // Android WebViews mark themselves "; wv)". Belt and braces in case the bridge isn't there.
  return /; wv\)/.test(navigator.userAgent);
}

/**
 * Whether this page shows ads. Starts from the build setting so the server render already
 * reserves the space; turns false after mount inside the Android app.
 */
export function useAdsActive(): boolean {
  const [active, setActive] = useState(ADS_MODE !== "off");
  useEffect(() => {
    if (ADS_MODE !== "off" && isInApp()) setActive(false);
  }, []);
  return active;
}

/* ───────────────────────── AdSense script ───────────────────────── */

let scriptRequested = false;
let breaksReady = false;

/**
 * Adds the AdSense tag once, when the browser is idle and no run is in progress. The same
 * tag serves display units, the H5 Games ad breaks and Google's consent message (CMP).
 */
export function loadAdsense(): void {
  if (ADS_MODE !== "live" || scriptRequested || typeof document === "undefined" || isInApp()) return;
  scriptRequested = true;

  // the H5 Games Ads bootstrap: adBreak/adConfig queue onto adsbygoogle until the tag loads
  const queue = (window.adsbygoogle = window.adsbygoogle || []);
  const enqueue = (o: object) => {
    queue.push(o);
  };
  window.adBreak = enqueue;
  window.adConfig = enqueue;
  enqueue({
    preloadAdBreaks: "on",
    sound: "on",
    // never fires when an ad blocker stops the tag; breaks are then skipped
    onReady: () => {
      breaksReady = true;
    },
  });

  const go = () => {
    const s = document.createElement("script");
    s.async = true;
    s.crossOrigin = "anonymous";
    s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(ADSENSE_CLIENT)}`;
    s.setAttribute("data-ad-client", ADSENSE_CLIENT);
    s.setAttribute("data-ad-frequency-hint", "120s");
    if (ADS_TEST) s.setAttribute("data-adbreak-test", "on");
    document.head.appendChild(s);
  };

  const whenIdle = () => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(go, { timeout: 3000 });
    else window.setTimeout(go, 1500);
  };

  if (!playing) whenIdle();
  else {
    const unsub = subscribePlaying(() => {
      if (!playing) {
        unsub();
        whenIdle();
      }
    });
  }
}

/** Asks AdSense to fill one <ins class="adsbygoogle"> that is on the page. */
export function fillSlot(): void {
  try {
    (window.adsbygoogle = window.adsbygoogle || []).push({});
  } catch {
    /* already filled, or blocked: nothing to do */
  }
}

/**
 * True once Google's consent tool is on the page. It only loads where consent rules apply
 * (EEA, UK, Switzerland), so elsewhere a "privacy choices" button would do nothing and is
 * left out. US state visitors get Google's own "Do not sell or share" link instead.
 */
export function useConsentChoicesAvailable(): boolean {
  const [available, setAvailable] = useState(ADS_MODE === "mock");
  useEffect(() => {
    if (ADS_MODE !== "live") return;
    const ready = () => typeof window.googlefc?.showRevocationMessage === "function";
    if (ready()) {
      setAvailable(true);
      return;
    }
    let tries = 0;
    const poll = window.setInterval(() => {
      if (ready()) setAvailable(true);
      if (ready() || ++tries >= 30) window.clearInterval(poll);
    }, 1000);
    return () => window.clearInterval(poll);
  }, []);
  return available;
}

/** Reopens Google's consent message (the "privacy choices" link). */
export function showConsentChoices(): void {
  if (ADS_MODE === "mock") {
    window.dispatchEvent(new CustomEvent(MOCK_CONSENT_EVENT));
    return;
  }
  const fc = (window.googlefc = window.googlefc || {});
  const q = (fc.callbackQueue = fc.callbackQueue || []);
  q.push(() => window.googlefc?.showRevocationMessage?.());
}

/* ───────────────────────── ad breaks ───────────────────────── */

const LEDGER_KEY = "afterimage.adBreaks";
export const MOCK_BREAK_EVENT = "afterimage:mock-ad-break";
export const MOCK_CONSENT_EVENT = "afterimage:mock-consent";

function readLedger() {
  try {
    return parseLedger(window.sessionStorage.getItem(LEDGER_KEY));
  } catch {
    return parseLedger(null);
  }
}
function writeLedger(l: ReturnType<typeof readLedger>) {
  try {
    window.sessionStorage.setItem(LEDGER_KEY, JSON.stringify(l));
  } catch {
    /* private mode: breaks just reset */
  }
}

/** Counts a finished run toward the next free-play break. */
export function noteRunFinished(): void {
  if (ADS_MODE === "off" || isInApp()) return;
  writeLedger(afterRun(readLedger()));
}

let pending: Promise<void> | null = null;

/**
 * Shows an ad break if one is due, and resolves when the player can go on. Resolves at once
 * when none is due, the tag is blocked, or Google has no ad.
 */
export function requestBreak(req: BreakRequest): Promise<void> {
  if (pending) return pending;
  if (ADS_MODE === "off" || isInApp()) return Promise.resolve();
  const ledger = readLedger();
  const now = Date.now();
  if (!shouldBreak(req, ledger, now)) return Promise.resolve();

  if (ADS_MODE === "mock") {
    writeLedger(afterBreak(req, ledger, now));
    pending = new Promise<void>((resolve) => {
      window.dispatchEvent(new CustomEvent(MOCK_BREAK_EVENT, { detail: { kind: req.kind, done: resolve } }));
    }).finally(() => {
      pending = null;
    });
    return pending;
  }

  if (!breaksReady || !window.adBreak) return Promise.resolve();
  pending = new Promise<void>((resolve) => {
    let shown = false;
    const finish = () => {
      window.clearTimeout(noAdTimer);
      window.clearTimeout(capTimer);
      setAudioPaused(false);
      resolve();
    };
    // if Google neither starts an ad nor answers quickly, don't hold the player
    const noAdTimer = window.setTimeout(() => !shown && finish(), 2500);
    // and never longer than this, whatever happens
    const capTimer = window.setTimeout(finish, 90_000);
    window.adBreak!({
      type: "next",
      name: req.kind === "again" ? "again" : "daily-next",
      beforeAd: () => {
        shown = true;
        setAudioPaused(true);
        writeLedger(afterBreak(req, readLedger(), Date.now()));
      },
      afterAd: () => setAudioPaused(false),
      adBreakDone: finish,
    });
  }).finally(() => {
    pending = null;
  });
  return pending;
}
