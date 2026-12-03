/**
 * Lesson progress as one segment per step: finished steps in highlighter yellow, the current one half-lit.
 * Past 18 steps the segments get too small, so it falls back to a single bar.
 */
export function SegmentedProgress({ current, total, finished, label = "Lesson progress" }: { current: number; total: number; finished: boolean; label?: string }) {
  const done = finished ? total : current;
  const pct = Math.round((done / total) * 100);
  const aria = { role: "progressbar", "aria-label": label, "aria-valuenow": pct, "aria-valuemin": 0, "aria-valuemax": 100 } as const;
  if (total > 18) {
    return (
      <div {...aria} className="h-2 w-full overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-highlight transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>
    );
  }
  return (
    <div {...aria} className="flex w-full gap-1.5">
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={`h-2 flex-1 rounded-full transition-colors duration-300 ${i < done ? "bg-highlight" : i === done && !finished ? "bg-highlight/45" : "bg-line"}`}
        />
      ))}
    </div>
  );
}
