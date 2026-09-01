// ─── Brand Mark (riscØ) ──────────────────────────────────────────────────────

import { useId } from "react";
import { cn } from "../../lib/utils";

type MarkSize = "sm" | "md" | "lg" | "xl";

const SIZE_PX: Record<MarkSize, number> = {
  sm: 22,
  md: 30,
  lg: 44,
  xl: 72,
};

export function BrandMark({
  size = "md",
  className,
}: {
  size?: MarkSize;
  className?: string;
}) {
  const px = SIZE_PX[size];
  const gradientId = useId();

  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 100 100"
      fill="none"
      className={cn("shrink-0", className)}
      style={{ filter: "drop-shadow(0 0 7px rgba(249, 115, 22, 0.55))" }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} x1="12" y1="88" x2="88" y2="12" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F2660A" />
          <stop offset="55%" stopColor="#FB923C" />
          <stop offset="100%" stopColor="#FFCC99" />
        </linearGradient>
      </defs>
      <circle
        cx="50"
        cy="50"
        r="35"
        stroke={`url(#${gradientId})`}
        strokeWidth="11.5"
        strokeDasharray="20 8.6"
        strokeDashoffset="5"
      />
      <line
        x1="18"
        y1="82"
        x2="82"
        y2="18"
        stroke={`url(#${gradientId})`}
        strokeWidth="9.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function BrandWordmark({ className }: { className?: string }) {
  return (
    <span className={cn("font-['Baloo_2'] font-extrabold tracking-tight", className)}>
      riscØ
    </span>
  );
}
