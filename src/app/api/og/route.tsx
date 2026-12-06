import { ImageResponse } from "next/og";
import { GAME_LOGIC } from "@/games/registry";
import { isGameId } from "@/games/types";

export const runtime = "nodejs";

const BAND = (s: number) => (s >= 9 ? "#7EE0A1" : s >= 7.5 ? "#F5C431" : s >= 5 ? "#FF9A4E" : "#FF5A4E");

/**
 * Share card, 1200×630.
 * /api/og?game=color&total=41.2&scores=9.1,8,7.5,9.9,6.7&by=ABC&label=challenge
 */
export function GET(req: Request) {
  const url = new URL(req.url);
  const gameParam = url.searchParams.get("game");
  const game = isGameId(gameParam) ? gameParam : null;
  const logic = game ? GAME_LOGIC[game] : null;
  const accent = logic?.accent ?? "#FF5A4E";
  const totalRaw = Number(url.searchParams.get("total"));
  const total = Number.isFinite(totalRaw) && totalRaw >= 0 && totalRaw <= 50 ? totalRaw : null;
  const scores = (url.searchParams.get("scores") ?? "")
    .split(",")
    .map(Number)
    .filter((n) => Number.isFinite(n) && n >= 0 && n <= 10)
    .slice(0, 5);
  const by = (url.searchParams.get("by") ?? "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3);
  const label = (url.searchParams.get("label") ?? "").toLowerCase().replace(/[^a-z0-9 ·]/g, "").slice(0, 32);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: "#000",
          color: "#F4F3EF",
          padding: "72px 80px",
          position: "relative",
          fontSize: 32,
        }}
      >
        {/* afterimage motif */}
        <div
          style={{
            position: "absolute",
            right: 40,
            bottom: -60,
            width: 420,
            height: 420,
            borderRadius: 9999,
            background: accent,
            opacity: 0.95,
            display: "flex",
          }}
        />
        <div
          style={{
            position: "absolute",
            right: 140,
            bottom: 20,
            width: 420,
            height: 420,
            borderRadius: 9999,
            background: "radial-gradient(circle, rgba(46,230,197,0.55), rgba(46,230,197,0) 70%)",
            display: "flex",
          }}
        />
        <div style={{ display: "flex", alignItems: "center", gap: 16, opacity: 0.6, fontSize: 28 }}>
          <span>afterimage</span>
          {label ? <span>· {label}</span> : null}
        </div>
        <div style={{ display: "flex", fontSize: 150, letterSpacing: -8, marginTop: 24, lineHeight: 1 }}>
          {logic?.name ?? "see it. lose it."}
        </div>
        {total !== null ? (
          <div style={{ display: "flex", alignItems: "baseline", marginTop: 28 }}>
            <span style={{ fontSize: 96, letterSpacing: -4 }}>{total.toFixed(2)}</span>
            <span style={{ fontSize: 48, opacity: 0.4 }}>/50</span>
            {by ? <span style={{ fontSize: 30, opacity: 0.6, marginLeft: 28 }}>by {by}</span> : null}
          </div>
        ) : (
          <div style={{ display: "flex", fontSize: 36, opacity: 0.6, marginTop: 28 }}>
            {logic?.tagline ?? "short memory games for colour, sound, time and shape."}
          </div>
        )}
        {scores.length ? (
          <div style={{ display: "flex", gap: 14, marginTop: "auto" }}>
            {scores.map((s, i) => (
              <div
                key={i}
                style={{
                  width: 88,
                  height: 88,
                  borderRadius: 20,
                  background: "#111110",
                  border: `3px solid ${BAND(s)}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 30,
                }}
              >
                {s.toFixed(1)}
              </div>
            ))}
          </div>
        ) : null}
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
