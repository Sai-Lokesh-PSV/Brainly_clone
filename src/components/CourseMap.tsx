"use client";

import Link from "next/link";
import { useCompleted } from "./ProgressBadge";
import { resetCourse } from "@/lib/progress";

type LessonInfo = { id: string; title: string; objective: string; estMinutes: number };
type UnitInfo = { id: string; title: string; summary: string; lessons: LessonInfo[] };

/** Units → lessons as a path. A lesson unlocks when the previous one is complete. */
export function CourseMap({ courseSlug, units }: { courseSlug: string; units: UnitInfo[] }) {
  const done = new Set(useCompleted(courseSlug));
  const order = units.flatMap((u) => u.lessons.map((l) => l.id));
  const firstOpen = order.find((id) => !done.has(id));

  return (
    <div className="mt-8 space-y-8">
      {units.map((unit, ui) => (
        <section key={unit.id} aria-labelledby={`u-${unit.id}`}>
          <h2 id={`u-${unit.id}`} className="text-lg font-semibold">
            <span className="text-muted">Unit {ui + 1} · </span>
            {unit.title}
          </h2>
          <p className="text-sm text-muted">{unit.summary}</p>
          <ol className="mt-4 space-y-2 border-l-2 border-line pl-4">
            {unit.lessons.map((l) => {
              const idx = order.indexOf(l.id);
              const complete = done.has(l.id);
              const unlocked = complete || idx === 0 || done.has(order[idx - 1]);
              const current = l.id === firstOpen;
              const body = (
                <div className="flex items-start gap-3">
                  <span
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      complete ? "bg-good text-white" : current ? "bg-accent text-accent-ink" : "bg-line text-muted"
                    }`}
                    aria-hidden
                  >
                    {complete ? "✓" : unlocked ? idx + 1 : "🔒"}
                  </span>
                  <div className="min-w-0">
                    <p className="font-medium">{l.title}</p>
                    <p className="text-sm text-muted">
                      {l.objective} · {l.estMinutes} min
                    </p>
                  </div>
                </div>
              );
              return (
                <li key={l.id}>
                  {unlocked ? (
                    <Link
                      href={`/courses/${courseSlug}/${l.id}/`}
                      className={`block rounded-xl border bg-surface p-3 transition hover:border-accent ${
                        current ? "border-accent" : "border-line"
                      }`}
                      aria-label={`${l.title}${complete ? " (completed)" : ""}`}
                    >
                      {body}
                    </Link>
                  ) : (
                    <div className="rounded-xl border border-line p-3 opacity-60" aria-disabled>
                      {body}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
      {done.size > 0 && (
        <button onClick={() => resetCourse(courseSlug)} className="text-sm text-muted underline hover:text-ink">
          Reset progress
        </button>
      )}
    </div>
  );
}
