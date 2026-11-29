/** Highlighter-yellow fill on a ruled track. */
export function ProgressBar({
  value,
  size = "md",
  label,
  pulse = false,
}: {
  value: number;
  size?: "md" | "sm";
  /** Accessible name; when omitted the bar is decorative. */
  label?: string;
  pulse?: boolean;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      className={`w-full overflow-hidden rounded-full bg-line ${size === "sm" ? "h-1" : "h-2"}`}
      {...(label
        ? { role: "progressbar", "aria-label": label, "aria-valuenow": pct, "aria-valuemin": 0, "aria-valuemax": 100 }
        : { "aria-hidden": true })}
    >
      <div
        className={`h-full rounded-full bg-highlight transition-all duration-500 ${pulse ? "animate-pulse" : ""}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
