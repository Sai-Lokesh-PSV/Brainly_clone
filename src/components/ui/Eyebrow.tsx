import type { ReactNode } from "react";

/** Small mono uppercase metadata: unit numbers, step counters, minutes, section labels. */
export function Eyebrow({ children, tone = "muted", className = "" }: { children: ReactNode; tone?: "muted" | "accent"; className?: string }) {
  return (
    <span
      className={`font-mono text-xs uppercase tracking-[0.08em] ${tone === "accent" ? "text-accent" : "text-muted"} ${className}`}
    >
      {children}
    </span>
  );
}
