import type { ComponentType } from "react";

/** Squircle tile in the game's accent with a black glyph. */
export function GameIcon({
  accent,
  Glyph,
  size = 48,
}: {
  accent: string;
  Glyph: ComponentType<{ size?: number }>;
  size?: number;
}) {
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center text-black"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 100 100" width={size} height={size} className="absolute inset-0" aria-hidden>
        <path
          d="M50 0C13 0 0 13 0 50s13 50 50 50 50-13 50-50S87 0 50 0z"
          fill={accent}
        />
      </svg>
      <span className="relative">
        <Glyph size={Math.round(size * 0.5)} />
      </span>
    </span>
  );
}
