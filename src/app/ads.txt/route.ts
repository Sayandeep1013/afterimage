import { ADS_MODE, ADSENSE_CLIENT, isAdsenseClient, publisherId } from "@/lib/ads/config";

/**
 * /ads.txt names who may sell ads on this site. Built from NEXT_PUBLIC_ADSENSE_CLIENT so
 * the publisher id lives in one place; 404 until ads are live.
 * f08c47fec0942fa0 is Google's fixed certification authority id.
 */
export const dynamic = "force-static";

export function GET() {
  if (ADS_MODE !== "live" || !isAdsenseClient(ADSENSE_CLIENT)) {
    return new Response("not found\n", { status: 404, headers: { "content-type": "text/plain" } });
  }
  return new Response(`google.com, ${publisherId(ADSENSE_CLIENT)}, DIRECT, f08c47fec0942fa0\n`, {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
