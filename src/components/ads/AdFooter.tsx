"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { AD_SLOTS, ADS_MODE } from "@/lib/ads/config";
import { useAdsActive, usePlaying } from "@/lib/ads/client";
import { CloseIcon } from "@/components/ui";
import { AdSlot } from "./AdSlot";

/** Only on screens big enough that the bar doesn't squeeze the game stage. */
const WIDE = "(min-width: 1024px) and (min-height: 900px)";
const CLOSED_KEY = "afterimage.adFooterClosed";

function useMedia(q: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(q);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(q).matches,
    () => false,
  );
}

/**
 * A slim bar along the bottom of large screens. Its space (--ad-foot) stays reserved for the
 * whole visit, even while a run hides the ad, so the stage never resizes mid-game. Closing it
 * gives the space back until the tab is closed.
 */
export function AdFooter() {
  const active = useAdsActive();
  const playing = usePlaying();
  const wide = useMedia(WIDE);
  const [closed, setClosed] = useState(true);
  useEffect(() => {
    try {
      setClosed(window.sessionStorage.getItem(CLOSED_KEY) === "1");
    } catch {
      setClosed(false);
    }
  }, []);

  // Google had no ad for the bar (or the site isn't approved yet): give its space back for this
  // page view rather than reserving 112px of nothing.
  const [unfilled, setUnfilled] = useState(false);
  const eligible = active && wide && !closed && !unfilled && (ADS_MODE === "mock" || !!AD_SLOTS.footer);

  useEffect(() => {
    if (!eligible || ADS_MODE !== "live") return;
    const check = () => {
      const ins = document.querySelector(".ad-foot ins.adsbygoogle");
      if (ins?.getAttribute("data-ad-status") === "unfilled") setUnfilled(true);
    };
    const watch = new MutationObserver(check);
    watch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["data-ad-status"] });
    check();
    return () => watch.disconnect();
  }, [eligible]);

  useEffect(() => {
    const html = document.documentElement;
    if (eligible) html.setAttribute("data-ad-foot", "");
    else html.removeAttribute("data-ad-foot");
    return () => html.removeAttribute("data-ad-foot");
  }, [eligible]);

  if (!eligible || playing) return null;

  return (
    <div className="ad-foot anim-fade fixed inset-x-0 bottom-0 z-30 flex items-center justify-center border-t border-ink/6 bg-page">
      <div className="relative">
        <span className="tracked absolute top-1/2 right-full mr-4 -translate-y-1/2 text-[10.5px] whitespace-nowrap ink-36">
          advertisement
        </span>
        <AdSlot placement="footer" bare />
      </div>
      <button
        onClick={() => {
          try {
            window.sessionStorage.setItem(CLOSED_KEY, "1");
          } catch {
            /* ignore */
          }
          setClosed(true);
        }}
        aria-label="close ad bar"
        className="pressable absolute top-1/2 right-6 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full ink-56 hover:bg-ink/8 hover:text-ink"
      >
        <CloseIcon size={12} />
      </button>
    </div>
  );
}
