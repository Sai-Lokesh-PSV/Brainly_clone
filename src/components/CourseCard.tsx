import Link from "next/link";
import { categoryKey } from "@/lib/categories";
import type { LessonRef } from "@/lib/progress-core";
import type { Category } from "@/lib/schema";
import { CardProgress } from "./ProgressBadge";
import { CategoryGlyph } from "./ui/CategoryGlyph";
import { CourseCover } from "./ui/CourseCover";

export type CourseCardData = {
  slug: string;
  title: string;
  description: string;
  level: string;
  category: Category;
  units: number;
  lessons: LessonRef[];
  minutes: number;
  /** A course made for this learner ("Made for you"). */
  personal?: boolean;
};

/** A course in the catalog: cover, subject tag, title, summary, size and progress. */
export function CourseCard({ slug, title, description, level, category, units, lessons, minutes, personal }: CourseCardData) {
  return (
    // The link stays still; the card inside lifts. If the link itself moved on hover, the pointer could end up
    // outside it, cancelling the hover and making the card flicker up and down.
    <Link
      href={`/courses/${slug}/`}
      data-cat={categoryKey(category)}
      className="group block h-full rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
     <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface text-ink transition duration-200 group-hover:-translate-y-1 group-hover:border-cat group-hover:shadow-card">
      <div className="relative">
        <CourseCover category={category} />
        {personal && (
          <span className="absolute top-3 right-3 rounded-full bg-ink px-2.5 py-1 font-mono text-[11px] tracking-[0.06em] text-on-ink uppercase">Made for you</span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-xs tracking-[0.06em] uppercase">
          <span className="inline-flex items-center gap-1.5 text-cat">
            <CategoryGlyph category={category} size={13} strokeWidth={2} />
            {category}
          </span>
          <span className="text-muted">· {level}</span>
        </div>
        <h3 className="mt-2.5 font-display text-[23px] leading-[1.15] font-medium tracking-[-0.015em]">{title}</h3>
        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted">{description}</p>
        <div className="mt-auto flex flex-col gap-3 pt-5">
          <p className="font-mono text-xs text-muted">
            {units} {units === 1 ? "unit" : "units"} · {lessons.length} lessons · {minutes} min
          </p>
          <CardProgress courseSlug={slug} lessons={lessons} />
        </div>
      </div>
     </div>
    </Link>
  );
}
