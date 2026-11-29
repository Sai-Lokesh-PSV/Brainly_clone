"use client";

import Link from "next/link";
import { useCompleted } from "./ProgressBadge";
import { resetCourse } from "@/lib/progress";
import { Button, buttonClass } from "./ui/Button";
import { Eyebrow } from "./ui/Eyebrow";
import { ProgressBar } from "./ui/ProgressBar";
import { CheckIcon, LockIcon } from "./ui/icons";

type LessonInfo = { id: string; title: string; objective: string; estMinutes: number };
type UnitInfo = { id: string; title: string; summary: string; lessons: LessonInfo[] };
type LessonState = "done" | "current" | "open" | "locked";

/** Where the learner is in a course: completed ids, lesson order, the first unfinished lesson. */
function usePath(courseSlug: string, units: UnitInfo[]) {
  const done = new Set(useCompleted(courseSlug));
  const order = units.flatMap((u) => u.lessons);
  const firstOpenIdx = order.findIndex((l) => !done.has(l.id));
  const stateOf = (id: string): LessonState => {
    const idx = order.findIndex((l) => l.id === id);
    if (done.has(id)) return "done";
    if (idx === firstOpenIdx) return "current";
    if (idx === 0 || done.has(order[idx - 1].id)) return "open";
    return "locked";
  };
  return { done, order, firstOpenIdx, stateOf };
}

/** Sidebar card: how far along, and a button to the next lesson. */
export function CourseProgressCard({ courseSlug, units }: { courseSlug: string; units: UnitInfo[] }) {
  const { done, order, firstOpenIdx } = usePath(courseSlug, units);
  const total = order.length;
  const count = order.filter((l) => done.has(l.id)).length;
  const pct = total ? (count / total) * 100 : 0;
  const next = firstOpenIdx >= 0 ? order[firstOpenIdx] : undefined;

  return (
    <div className="mt-7 rounded-2xl border border-line bg-surface p-5">
      <div className="flex items-baseline justify-between">
        <p className="font-display text-2xl">
          {count} <span className="text-base text-muted">of {total} done</span>
        </p>
        <Eyebrow>{Math.round(pct)}%</Eyebrow>
      </div>
      <div className="mt-3">
        <ProgressBar value={pct} label="Course progress" />
      </div>
      <div className="mt-[18px] flex flex-col gap-1.5">
        {next ? (
          <Link href={`/courses/${courseSlug}/${next.id}/`} className={buttonClass()}>
            {count === 0 ? "Start course →" : `Continue lesson ${firstOpenIdx + 1} →`}
          </Link>
        ) : (
          <p className="py-2 text-center text-sm font-medium text-good">Course complete. Nice work!</p>
        )}
        {count > 0 && (
          <Button variant="ghost" size="sm" onClick={() => resetCourse(courseSlug)}>
            Reset progress
          </Button>
        )}
      </div>
    </div>
  );
}

const rowState: Record<LessonState, string> = {
  done: "border-line bg-surface hover:border-ink",
  current: "border-accent bg-surface shadow-[0_0_0_3px_var(--accent-soft)] hover:border-accent",
  open: "border-line bg-surface hover:border-ink",
  // Dashed and muted rather than faded: locked lessons stay readable (WCAG contrast).
  locked: "border-dashed border-line bg-transparent text-muted",
};

const dotState: Record<LessonState, string> = {
  done: "border-good bg-good text-on-ink",
  current: "border-accent bg-accent text-on-ink",
  open: "border-line bg-ground text-muted",
  locked: "border-line bg-ground text-muted",
};

function LessonRow({ href, number, lesson, state }: { href: string; number: number; lesson: LessonInfo; state: LessonState }) {
  const body = (
    <>
      <span
        className={`flex h-[30px] w-[30px] flex-none items-center justify-center rounded-full border font-mono text-xs font-semibold ${dotState[state]}`}
        aria-hidden
      >
        {state === "done" ? <CheckIcon /> : state === "locked" ? <LockIcon /> : number}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <span className="font-semibold">
          {lesson.title}
          {state === "done" && <span className="sr-only"> (completed)</span>}
          {state === "locked" && <span className="sr-only"> (locked: finish the lesson before it first)</span>}
        </span>
        <span className="text-sm leading-snug text-muted">{lesson.objective}</span>
      </span>
      {state === "current" ? (
        <span className="hidden flex-none rounded-full bg-ink px-3.5 py-[7px] text-sm font-semibold text-on-ink sm:inline">
          {number === 1 ? "Start" : "Continue"}
        </span>
      ) : (
        <span className="flex-none font-mono text-xs text-muted">{lesson.estMinutes} min</span>
      )}
    </>
  );
  const cls = `flex items-center gap-4 rounded-[10px] border px-4 py-3.5 transition ${state === "locked" ? "" : "text-ink"} ${rowState[state]}`;
  if (state === "locked") {
    return (
      <div className={cls}>
        {body}
      </div>
    );
  }
  return (
    <Link
      href={href}
      className={`${cls} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent`}
    >
      {body}
    </Link>
  );
}

/** Units → lessons as a path. A lesson unlocks when the previous one is complete. */
export function CourseMap({ courseSlug, units }: { courseSlug: string; units: UnitInfo[] }) {
  const { order, stateOf } = usePath(courseSlug, units);
  return (
    <div className="space-y-12">
      {units.map((unit, ui) => (
        <section key={unit.id} aria-labelledby={`u-${unit.id}`}>
          <Eyebrow>Unit {String(ui + 1).padStart(2, "0")}</Eyebrow>
          <h2 id={`u-${unit.id}`} className="mt-1.5 font-display text-2xl font-medium tracking-[-0.015em]">
            {unit.title}
          </h2>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted">{unit.summary}</p>
          <ol className="mt-[18px] flex flex-col gap-2.5">
            {unit.lessons.map((l) => (
              <li key={l.id}>
                <LessonRow
                  href={`/courses/${courseSlug}/${l.id}/`}
                  number={order.findIndex((o) => o.id === l.id) + 1}
                  lesson={l}
                  state={stateOf(l.id)}
                />
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
