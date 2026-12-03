"use client";

import Link from "next/link";
import { useCompleted } from "./ProgressBadge";
import { resetCourse } from "@/lib/progress";
import { Button, buttonClass } from "./ui/Button";
import { Eyebrow } from "./ui/Eyebrow";
import { ProgressRing } from "./ui/ProgressRing";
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
      <div className="flex items-center gap-4">
        <ProgressRing value={pct} label="Course progress" size={68}>
          <span className="text-[19px]">{Math.round(pct)}%</span>
        </ProgressRing>
        <div>
          <p className="font-display text-2xl leading-tight">
            {count} <span className="text-base text-muted">of {total} done</span>
          </p>
          <Eyebrow>{count === 0 ? "Not started" : count >= total ? "Complete" : "In progress"}</Eyebrow>
        </div>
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
  current: "border-cat bg-surface shadow-[0_0_0_3px_var(--cat-soft)] hover:border-cat",
  open: "border-line bg-surface hover:border-ink",
  // Dashed and muted rather than faded: locked lessons stay readable (WCAG contrast).
  locked: "border-dashed border-line bg-transparent text-muted",
};

const dotState: Record<LessonState, string> = {
  done: "border-good bg-good text-on-ink",
  current: "border-cat bg-cat text-on-ink",
  open: "border-line bg-surface text-muted",
  locked: "border-line bg-ground text-muted",
};

/** One lesson on the path: a marker on the line at the left, and the lesson card beside it. */
function LessonRow({ href, number, lesson, state, last }: { href: string; number: number; lesson: LessonInfo; state: LessonState; last: boolean }) {
  const body = (
    <>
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
  return (
    <li className="relative pl-[50px]">
      {/* The path: a marker per lesson, joined by a line that is green behind finished lessons. */}
      {!last && <span aria-hidden className={`absolute top-[34px] -bottom-3 left-[14px] w-[2px] ${state === "done" ? "bg-good/50" : "bg-line"}`} />}
      <span
        aria-hidden
        className={`absolute top-[14px] left-0 flex h-[30px] w-[30px] items-center justify-center rounded-full border-2 font-mono text-xs font-semibold ${dotState[state]}`}
      >
        {state === "done" ? <CheckIcon /> : state === "locked" ? <LockIcon /> : number}
      </span>
      {state === "locked" ? (
        <div className={cls}>{body}</div>
      ) : (
        <Link href={href} className={`${cls} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent`}>
          {body}
        </Link>
      )}
    </li>
  );
}

/** Units → lessons as a path. A lesson unlocks when the previous one is complete. */
export function CourseMap({ courseSlug, units }: { courseSlug: string; units: UnitInfo[] }) {
  const { done, order, stateOf } = usePath(courseSlug, units);
  return (
    <div className="space-y-14">
      {units.map((unit, ui) => {
        const finished = unit.lessons.filter((l) => done.has(l.id)).length;
        return (
          <section key={unit.id} aria-labelledby={`u-${unit.id}`}>
            <div className="flex items-center justify-between gap-4">
              <Eyebrow>Unit {String(ui + 1).padStart(2, "0")}</Eyebrow>
              <span className={`rounded-full px-2.5 py-1 font-mono text-[11px] ${finished === unit.lessons.length ? "bg-good-soft text-good" : "bg-cat-soft text-cat"}`}>
                {finished} of {unit.lessons.length} done
              </span>
            </div>
            <h2 id={`u-${unit.id}`} className="mt-1.5 font-display text-[28px] leading-tight font-medium tracking-[-0.015em]">
              {unit.title}
            </h2>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted">{unit.summary}</p>
            <ol className="mt-5 flex flex-col gap-3">
              {unit.lessons.map((l, i) => (
                <LessonRow
                  key={l.id}
                  href={`/courses/${courseSlug}/${l.id}/`}
                  number={order.findIndex((o) => o.id === l.id) + 1}
                  lesson={l}
                  state={stateOf(l.id)}
                  last={i === unit.lessons.length - 1}
                />
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
