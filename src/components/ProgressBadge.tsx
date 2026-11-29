"use client";

import { useEffect, useState } from "react";
import { getCompleted } from "@/lib/progress";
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

export function CourseProgress({ courseSlug, total }: { courseSlug: string; total: number }) {
  const done = useCompleted(courseSlug).length;
  const pct = total ? (done / total) * 100 : 0;
  return (
    <div className="flex flex-col gap-2">
      <ProgressBar value={pct} size="sm" />
      <p className="text-xs text-muted">
        {done === 0 ? "Not started" : done >= total ? "Completed" : `${done} of ${total} complete`}
      </p>
    </div>
  );
}
