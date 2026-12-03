"use client";

import { useEffect, useState } from "react";
import { getCompleted } from "@/lib/progress";
import { summarize, type LessonRef } from "@/lib/progress-core";
import { ProgressBar } from "./ui/ProgressBar";

export function useCompleted(courseSlug: string) {
  const [done, setDone] = useState<string[]>([]);
  useEffect(() => {
    const update = () => setDone(getCompleted(courseSlug));
    update();
    window.addEventListener("progress-change", update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener("progress-change", update);
      window.removeEventListener("storage", update);
    };
  }, [courseSlug]);
  return done;
}

/** Progress line on a course card: a bar, how far along, and what clicking does. */
export function CardProgress({ courseSlug, lessons }: { courseSlug: string; lessons: LessonRef[] }) {
  const s = summarize(lessons, useCompleted(courseSlug));
  return (
    <div className="flex flex-col gap-2">
      <ProgressBar value={s.pct} size="sm" />
      <p className="flex items-center justify-between gap-3 text-xs">
        <span className={s.state === "complete" ? "font-medium text-good" : "text-muted"}>
          {s.state === "new" ? "Not started" : s.state === "complete" ? "Completed" : `${s.done} of ${s.total} complete`}
        </span>
        <span aria-hidden className="font-semibold text-ink transition group-hover:translate-x-0.5">
          {s.state === "new" ? "Start →" : s.state === "complete" ? "Review →" : "Continue →"}
        </span>
      </p>
    </div>
  );
}
