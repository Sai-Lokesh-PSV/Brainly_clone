"use client";

import { useState } from "react";
import { CATEGORIES, type Category } from "@/lib/schema";
import { CourseCard, type CourseCardData } from "./CourseCard";
import { Eyebrow } from "./ui/Eyebrow";

const MINE = "Made for you";
type Filter = "All" | typeof MINE | Category;

/** The catalog: filter chips for each subject (and "Made for you"), then one even grid of cards. */
export function CourseGrid({ courses }: { courses: CourseCardData[] }) {
  const [filter, setFilter] = useState<Filter>("All");
  const hasMine = courses.some((c) => c.personal);
  const filters: Filter[] = ["All", ...(hasMine ? [MINE as Filter] : []), ...CATEGORIES.filter((c) => courses.some((x) => !x.personal && x.category === c))];

  // Made-for-you courses first, then the rest in subject order.
  const order = (c: CourseCardData) => (c.personal ? -1 : CATEGORIES.indexOf(c.category));
  const shown = courses
    .filter((c) => (filter === "All" ? true : filter === MINE ? c.personal : !c.personal && c.category === filter))
    .sort((a, b) => order(a) - order(b));
  const lessonCount = shown.reduce((n, c) => n + c.lessons.length, 0);

  return (
    <section className="mt-20" aria-labelledby="courses-title">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="courses-title" className="font-display text-[34px] font-normal tracking-[-0.02em]">
          Courses
        </h2>
        <Eyebrow>
          {shown.length} {shown.length === 1 ? "course" : "courses"} · {lessonCount} lessons
        </Eyebrow>
      </div>

      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Filter by subject">
        {filters.map((f) => {
          const on = f === filter;
          return (
            <button
              key={f}
              type="button"
              aria-pressed={on}
              onClick={() => setFilter(f)}
              className={`rounded-full border px-4 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                on ? "border-ink bg-ink text-on-ink" : "border-line bg-surface text-ink hover:border-ink"
              }`}
            >
              {f}
            </button>
          );
        })}
      </div>

      <ul className="mt-7 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((c) => (
          <li key={c.slug}>
            <CourseCard {...c} />
          </li>
        ))}
      </ul>
    </section>
  );
}
