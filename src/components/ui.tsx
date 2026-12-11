import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import Link from "next/link";

type PillProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  ref?: Ref<HTMLButtonElement>;
  variant?: "solid" | "ghost" | "quiet";
  size?: "md" | "lg";
  arrow?: boolean;
};

const pillBase =
  "pressable inline-flex items-center justify-center gap-2 rounded-full whitespace-nowrap select-none disabled:opacity-45";
const pillVariant = {
  solid: "bg-ink text-black hover:shadow-[0_8px_24px_rgb(244_243_239/0.14)]",
  ghost: "border border-ink/25 text-ink hover:border-ink/60",
  quiet: "bg-ink/8 text-ink hover:bg-ink/14",
} as const;
const pillSize = { md: "h-10 px-5 text-[13.5px]", lg: "h-[52px] px-7 text-[16px]" } as const;

export function Pill({ variant = "solid", size = "md", arrow, className = "", children, ...rest }: PillProps) {
  return (
    <button className={`${pillBase} ${pillVariant[variant]} ${pillSize[size]} ${className}`} {...rest}>
      {children}
      {arrow ? <Arrow /> : null}
    </button>
  );
}

export function PillLink({
  href,
  variant = "solid",
  size = "md",
  arrow,
  className = "",
  children,
}: {
  href: string;
  variant?: PillProps["variant"];
  size?: PillProps["size"];
  arrow?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={`${pillBase} ${pillVariant[variant]} ${pillSize[size]} ${className}`}>
      {children}
      {arrow ? <Arrow /> : null}
    </Link>
  );
}

type CircleProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  size?: 40 | 52 | 64;
  tone?: "light" | "dark" | "glass";
  label: string;
};

export function CircleButton({ size = 64, tone = "light", label, className = "", children, ...rest }: CircleProps) {
  const toneClass = {
    light: "bg-ink text-black shadow-[0_4px_18px_rgb(0_0_0/0.28)]",
    dark: "bg-black text-ink shadow-[0_4px_18px_rgb(0_0_0/0.28)]",
    glass: "bg-ink/10 text-ink backdrop-blur-md border border-ink/15",
  }[tone];
  return (
    <button
      aria-label={label}
      title={label}
      className={`pressable inline-flex shrink-0 items-center justify-center rounded-full ${toneClass} ${className}`}
      style={{ width: size, height: size }}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Arrow({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M2.5 8h10M8.5 3.5 13 8l-4.5 4.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CloseIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

/** The submit glyph: a filled disc with its offset afterimage ring. */
export function SubmitGlyph({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden>
      <circle cx="16.5" cy="15.5" r="8.5" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.6" />
      <circle cx="11.5" cy="12.5" r="7.5" fill="currentColor" />
    </svg>
  );
}

export function Chip({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex h-6 items-center rounded-[var(--radius-chip)] bg-ink/8 px-2.5 text-[11.5px] ink-72 ${className}`}>
      {children}
    </span>
  );
}
