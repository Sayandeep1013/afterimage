"use client";
import { useEffect, useState } from "react";
import { ADS_MODE } from "@/lib/ads/config";
import { loadAdsense, MOCK_BREAK_EVENT, MOCK_CONSENT_EVENT, showConsentChoices, useAdsActive, useConsentChoicesAvailable } from "@/lib/ads/client";
import { Pill } from "@/components/ui";

/**
 * Mounted once in the root layout. live: loads the AdSense tag (display units, ad breaks and
 * Google's consent message all come from it). mock: draws stand-ins for the ad break and the
 * consent message so both can be checked locally.
 */
export function AdsRuntime() {
  const active = useAdsActive();
  useEffect(() => {
    if (active && ADS_MODE === "live") loadAdsense();
  }, [active]);
  if (!active || ADS_MODE !== "mock") return null;
  return (
    <>
      <MockBreak />
      <MockConsent />
    </>
  );
}

const MOCK_BREAK_SECONDS = 5;

function MockBreak() {
  const [brk, setBrk] = useState<{ kind: string; done: () => void } | null>(null);
  const [left, setLeft] = useState(MOCK_BREAK_SECONDS);

  useEffect(() => {
    const on = (e: Event) => {
      setLeft(MOCK_BREAK_SECONDS);
      setBrk((e as CustomEvent<{ kind: string; done: () => void }>).detail);
    };
    window.addEventListener(MOCK_BREAK_EVENT, on);
    return () => window.removeEventListener(MOCK_BREAK_EVENT, on);
  }, []);

  useEffect(() => {
    if (!brk || left <= 0) return;
    const t = window.setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [brk, left]);

  if (!brk) return null;
  return (
    <div
      className="fixed inset-0 z-[90] flex flex-col items-center justify-center gap-6 bg-black px-6"
      role="dialog"
      aria-modal="true"
      aria-label="advertisement"
      style={{ animation: "fade-in 200ms var(--ease) both" }}
      data-ad-break={brk.kind}
    >
      <span className="tracked text-[11px] ink-36">advertisement</span>
      <div className="h-[min(60dvh,480px)] w-[min(90vw,640px)]">
        <div className="ad-mock ad-mock-filled">
          <span className="num text-[13px]">ad break · {brk.kind} · full screen</span>
          <span className="text-[12px] ink-36">H5 Games Ads interstitial (mock)</span>
        </div>
      </div>
      {left > 0 ? (
        <span className="num text-[13px] ink-56">you can continue in {left}</span>
      ) : (
        <Pill
          size="lg"
          arrow
          autoFocus
          onClick={() => {
            brk.done();
            setBrk(null);
          }}
        >
          continue
        </Pill>
      )}
    </div>
  );
}

function MockConsent() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(MOCK_CONSENT_EVENT, on);
    // ?consent opens it on load, to preview what visitors in the EEA, UK and Switzerland see first
    if (new URLSearchParams(window.location.search).has("consent")) setOpen(true);
    return () => window.removeEventListener(MOCK_CONSENT_EVENT, on);
  }, []);
  if (!open) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-[85] flex justify-center p-4" role="dialog" aria-label="privacy choices">
      <div className="w-full max-w-[560px] rounded-[var(--radius-card)] bg-raised p-6 shadow-[0_0_0_1px_rgb(244_243_239/0.1),0_30px_80px_-20px_rgb(0_0_0/0.9)]">
        <p className="tracked text-[11px] ink-36">consent message (mock)</p>
        <p className="mt-3 text-[15px] leading-[1.45] ink-90">
          in production this is Google&apos;s certified consent message, switched on in AdSense under privacy &amp;
          messaging. it asks visitors in the EEA, UK and Switzerland before personalised ads, and gives US visitors a
          &quot;do not sell or share&quot; choice.
        </p>
        <div className="mt-5 flex gap-3">
          <Pill onClick={() => setOpen(false)}>consent</Pill>
          <Pill variant="ghost" onClick={() => setOpen(false)}>
            manage options
          </Pill>
        </div>
      </div>
    </div>
  );
}

/** The footer link that reopens the consent message. Only shown when ads are on. */
export function PrivacyChoices({ className = "" }: { className?: string }) {
  const active = useAdsActive();
  const available = useConsentChoicesAvailable();
  if (!active || !available) return null;
  return (
    <button type="button" onClick={showConsentChoices} className={className}>
      privacy choices
    </button>
  );
}
