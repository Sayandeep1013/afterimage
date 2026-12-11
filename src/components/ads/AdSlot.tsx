"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { AD_SLOTS, ADS_MODE, ADS_TEST, ADSENSE_CLIENT, PLACEMENT_SIZES, type Placement } from "@/lib/ads/config";
import { fillSlot, useAdsActive, usePlaying } from "@/lib/ads/client";

/**
 * One display ad. The box is reserved at its final size from the first render, so nothing
 * moves when the ad arrives. The ad itself is only requested once the box is near the
 * viewport, after `delayMs`, and never while a run is being played.
 */
export function AdSlot({
  placement,
  delayMs = 0,
  className = "",
  bare = false,
}: {
  placement: Placement;
  /** wait this long after mount before asking for the ad (e.g. after the results count-up) */
  delayMs?: number;
  className?: string;
  /** no "advertisement" label above the box (the footer bar draws its own) */
  bare?: boolean;
}) {
  const active = useAdsActive();
  const playing = usePlaying();
  const size = PLACEMENT_SIZES[placement];
  const slot = AD_SLOTS[placement];
  const boxRef = useRef<HTMLDivElement>(null);
  const filled = useRef(false);
  const [near, setNear] = useState(false);
  const [waited, setWaited] = useState(delayMs <= 0);

  useEffect(() => {
    if (delayMs <= 0) return;
    const t = window.setTimeout(() => setWaited(true), delayMs);
    return () => window.clearTimeout(t);
  }, [delayMs]);

  useEffect(() => {
    const el = boxRef.current;
    if (!el || !active) return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setNear(true), { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, [active]);

  const ready = active && near && waited && !playing;

  // adsbygoogle.push({}) fills the first unclaimed <ins> in page order, not the one that asked.
  // So a slot's <ins> only joins the page once that slot is ready, right before its own push;
  // otherwise a slot lower down (not yet in view) would take this slot's ad and this one would
  // never be filled. Once added it stays.
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (ready) setArmed(true);
  }, [ready]);

  useEffect(() => {
    if (!armed || ADS_MODE !== "live" || filled.current) return;
    const ins = boxRef.current?.querySelector("ins");
    // strict mode mounts twice; an <ins> AdSense has already taken carries this attribute
    if (!ins || ins.getAttribute("data-adsbygoogle-status")) return;
    filled.current = true;
    fillSlot();
  }, [armed]);

  if (!active) return null;
  if (ADS_MODE === "live" && !slot) return null;

  const vars = {
    "--ad-mw": `${(size.mobile ?? size.desktop).w}px`,
    "--ad-mh": `${(size.mobile ?? size.desktop).h}px`,
    "--ad-dw": `${size.desktop.w}px`,
    "--ad-dh": `${size.desktop.h}px`,
  } as CSSProperties;

  return (
    <aside aria-label="advertisement" className={`flex flex-col items-center ${className}`} data-ad-placement={placement}>
      {!bare ? <span className="tracked mb-2 text-[10.5px] ink-36">advertisement</span> : null}
      <div ref={boxRef} className="ad-box" style={vars}>
        {ADS_MODE === "live" ? (
          armed && <ins
            className="adsbygoogle ad-box"
            style={vars}
            data-ad-client={ADSENSE_CLIENT}
            data-ad-slot={slot}
            {...(ADS_TEST ? { "data-adtest": "on" } : {})}
          />
        ) : (
          <MockAd placement={placement} filled={ready} />
        )}
      </div>
    </aside>
  );
}

function MockAd({ placement, filled }: { placement: Placement; filled: boolean }) {
  const s = PLACEMENT_SIZES[placement];
  const m = s.mobile ?? s.desktop;
  return (
    <div className={`ad-mock ${filled ? "ad-mock-filled" : ""}`}>
      <span className="num text-[12px]">
        ad · {placement} ·{" "}
        <span className="md:hidden">
          {m.w}×{m.h}
        </span>
        <span className="hidden md:inline">
          {s.desktop.w}×{s.desktop.h}
        </span>
      </span>
      <span className="text-[11px] ink-36">{filled ? "filled (mock)" : "reserved, waiting"}</span>
    </div>
  );
}
