/**
 * Ad settings, read from public env vars at build time. Everything here is safe to ship to
 * the browser: AdSense ids are public by design.
 *
 *   NEXT_PUBLIC_ADS          off (default) | mock | live
 *   NEXT_PUBLIC_ADSENSE_CLIENT  ca-pub-XXXXXXXXXXXXXXXX
 *   NEXT_PUBLIC_AD_SLOT_*    one AdSense display unit id per placement
 *   NEXT_PUBLIC_ADS_TEST     1 → AdSense test traffic (data-adtest, data-adbreak-test)
 *
 * mock draws labelled boxes and a fake ad break, with no network calls, so placements can
 * be checked locally before an AdSense account exists. See docs/ads.md.
 */

export type AdsMode = "off" | "mock" | "live";

export type Placement = "results" | "home" | "page" | "footer";

export type AdSize = { w: number; h: number };

/**
 * Fixed sizes so the space is reserved before the ad loads (no layout jump).
 * mobile applies below 768px, desktop from 768px up; footer is desktop-only.
 */
export const PLACEMENT_SIZES: Record<Placement, { mobile: AdSize | null; desktop: AdSize }> = {
  // inside the 440px game stage, after the board
  results: { mobile: { w: 300, h: 250 }, desktop: { w: 300, h: 250 } },
  // home page, below the game grid
  home: { mobile: { w: 300, h: 250 }, desktop: { w: 728, h: 90 } },
  // stats, scoring and daily pages
  page: { mobile: { w: 300, h: 250 }, desktop: { w: 728, h: 90 } },
  // sticky bar along the bottom on large screens
  footer: { mobile: null, desktop: { w: 728, h: 90 } },
};

export function parseAdsMode(raw: string | undefined, client: string | undefined): AdsMode {
  const v = (raw ?? "").trim().toLowerCase();
  if (v === "mock") return "mock";
  // live without a valid publisher id would only produce broken ad requests
  if (v === "live") return isAdsenseClient(client) ? "live" : "off";
  return "off";
}

export function isAdsenseClient(v: string | undefined): v is string {
  return !!v && /^ca-pub-\d{10,20}$/.test(v.trim());
}

/** ca-pub-123 → pub-123, the form ads.txt uses. */
export function publisherId(client: string): string {
  return client.trim().replace(/^ca-/, "");
}

export const ADSENSE_CLIENT = (process.env.NEXT_PUBLIC_ADSENSE_CLIENT ?? "").trim();
export const ADS_MODE: AdsMode = parseAdsMode(process.env.NEXT_PUBLIC_ADS, ADSENSE_CLIENT);
export const ADS_TEST = process.env.NEXT_PUBLIC_ADS_TEST === "1";

// Each NEXT_PUBLIC_ name must be written out in full for Next to inline it.
export const AD_SLOTS: Record<Placement, string | undefined> = {
  results: process.env.NEXT_PUBLIC_AD_SLOT_RESULTS || undefined,
  home: process.env.NEXT_PUBLIC_AD_SLOT_HOME || undefined,
  page: process.env.NEXT_PUBLIC_AD_SLOT_PAGE || undefined,
  footer: process.env.NEXT_PUBLIC_AD_SLOT_FOOTER || undefined,
};

/** How often the between-runs ad break (H5 Games Ads) may show. */
export const BREAK_RULES = {
  /** free play: a break when "again" is pressed after this many finished runs */
  runsPerBreak: 3,
  /** never two breaks closer than this */
  minGapMs: 2 * 60_000,
  /** daily queue: one break per day, from the second game on */
  dailyFromPosition: 2,
} as const;
