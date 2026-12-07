/**
 * Score parameters of the share card (/api/og). Safe for client and server.
 *
 * A missing or empty value means "no score". Number(null) and Number("") are both 0,
 * so reading them naively would print a made-up 0.00/50 and a 0.0 tile on a plain game card.
 */
export function ogScores(params: URLSearchParams): { total: number | null; scores: number[] } {
  const totalParam = params.get("total")?.trim() ?? "";
  const totalRaw = totalParam === "" ? NaN : Number(totalParam);
  const total = Number.isFinite(totalRaw) && totalRaw >= 0 && totalRaw <= 50 ? totalRaw : null;
  const scores = (params.get("scores") ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part !== "")
    .map(Number)
    .filter((n) => Number.isFinite(n) && n >= 0 && n <= 10)
    .slice(0, 5);
  return { total, scores };
}
