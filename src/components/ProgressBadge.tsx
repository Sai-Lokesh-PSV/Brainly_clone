"use client";

import { useEffect, useState } from "react";
import { getCompleted } from "@/lib/progress";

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
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="mt-3">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-line" aria-hidden>
        <div className="h-full bg-accent transition-all" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1 text-xs text-muted">
        {done} of {total} lessons complete
      </p>
    </div>
  );
}
