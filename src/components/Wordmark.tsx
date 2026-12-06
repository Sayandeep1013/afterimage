/** The mark: a solid disc with its complementary afterimage glowing behind it. */
export function Mark({ size = 22, hue = "#FF5A4E", ghost = "#2EE6C5" }: { size?: number; hue?: string; ghost?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <defs>
        <radialGradient id="mark-ghost" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor={ghost} stopOpacity="0.9" />
          <stop offset="0.6" stopColor={ghost} stopOpacity="0.28" />
          <stop offset="1" stopColor={ghost} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="14.5" cy="13.5" r="9" fill="url(#mark-ghost)" />
      <circle cx="10" cy="10" r="6.5" fill={hue} />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="flex items-center gap-2">
      <Mark />
      <span className="text-[17px] tracking-[-0.04em]">afterimage</span>
    </span>
  );
}
