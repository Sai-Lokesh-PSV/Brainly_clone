"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { categoryKey } from "@/lib/categories";
import { getCompleted } from "@/lib/progress";
import { summarize, type LessonRef } from "@/lib/progress-core";
import type { Category } from "@/lib/schema";
import { ProgressBar } from "./ui/ProgressBar";
import { CategoryGlyph } from "./ui/CategoryGlyph";
import { Eyebrow } from "./ui/Eyebrow";

type Item = { slug: string; title: string; category: Category; lessons: LessonRef[] };

/** "Pick up where you left off": courses the learner has started but not finished, each with its next lesson. */
export function ContinueLearning({ courses }: { courses: Item[] }) {
  const [active, setActive] = useState<{ item: Item; s: ReturnType<typeof summarize> }[]>([]);

  useEffect(() => {
    const read = () =>
      setActive(
        courses
          .map((item) => ({ item, s: summarize(item.lessons, getCompleted(item.slug)) }))
          .filter((x) => x.s.state === "active")
          .slice(0, 3),
      );
    read();
    window.addEventListener("progress-change", read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener("progress-change", read);
      window.removeEventListener("storage", read);
    };
  }, [courses]);

  if (!active.length) return null;
  return (
    <section className="mt-14" aria-labelledby="continue-title">
      <h2 id="continue-title" className="font-display text-[28px] font-normal tracking-[-0.02em]">
        Pick up where you left off
      </h2>
      <ul className="mt-4 grid gap-4 md:grid-cols-3">
        {active.map(({ item, s }) => (
          <li key={item.slug}>
            <Link
              href={`/courses/${item.slug}/${s.next!.id}/`}
              data-cat={categoryKey(item.category)}
              className="group block h-full rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
             <div className="flex h-full flex-col gap-3 rounded-2xl border border-line bg-surface p-4 transition duration-200 group-hover:-translate-y-0.5 group-hover:border-cat group-hover:shadow-card">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 flex-none items-center justify-center rounded-[11px] bg-cat-soft text-cat">
                  <CategoryGlyph category={item.category} size={22} />
                </span>
                <div className="min-w-0">
                  <p className="truncate font-semibold">{item.title}</p>
                  <Eyebrow>
                    {s.done} of {s.total} done
                  </Eyebrow>
                </div>
              </div>
              <ProgressBar value={s.pct} size="sm" />
              <p className="text-sm text-muted">
                Next: <span className="font-medium text-ink">{s.next!.title}</span>
              </p>
              <span className="mt-auto text-sm font-semibold transition group-hover:translate-x-0.5">Continue lesson {s.next!.position} →</span>
             </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
