import type { ButtonHTMLAttributes } from "react";

/** Topic suggestion pill. */
export function Chip({ className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={`rounded-full border border-line bg-surface px-3.5 py-[7px] text-sm text-ink transition hover:border-ink focus-visible:outline-2 focus-visible:outline-accent ${className}`}
      {...rest}
    />
  );
}
