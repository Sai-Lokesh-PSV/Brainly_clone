/** Pure progress maths: how far along a learner is in a course, and what to do next. */

export type LessonRef = { id: string; title: string };

export type CourseSummary = {
  total: number;
  done: number;
  /** 0-100 */
  pct: number;
  state: "new" | "active" | "complete";
  /** The first lesson not yet completed, with its 1-based position. */
  next?: LessonRef & { position: number };
};

/**
 * Summarises progress. Ids that aren't in the course (left over after a course was regenerated, or from
 * another course) are ignored, so a stale save can never push the count past 100%.
 */
export function summarize(lessons: LessonRef[], completed: string[]): CourseSummary {
  const doneIds = new Set(completed);
  const done = lessons.filter((l) => doneIds.has(l.id)).length;
  const total = lessons.length;
  const idx = lessons.findIndex((l) => !doneIds.has(l.id));
  return {
    total,
    done,
    pct: total ? Math.round((done / total) * 100) : 0,
    state: total > 0 && done >= total ? "complete" : done > 0 ? "active" : "new",
    next: idx >= 0 ? { ...lessons[idx], position: idx + 1 } : undefined,
  };
}
