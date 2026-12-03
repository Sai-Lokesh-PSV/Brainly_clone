import Link from "next/link";
import { Eyebrow } from "./ui/Eyebrow";
import { ArrowUpRightIcon } from "./ui/icons";
import { CourseProgress } from "./ProgressBadge";

type Props = {
  slug: string;
  title: string;
  description: string;
  level: string;
  units: number;
  lessons: number;
  minutes: number;
  /** A course made for this learner ("Made for you"). */
  personal?: boolean;
};

/** A course in the catalog grid: level, title, description, stats, progress. */
export function CourseCard({ slug, title, description, level, units, lessons, minutes, personal }: Props) {
  return (
    <Link
      href={`/courses/${slug}/`}
      className="group flex h-full flex-col rounded-2xl border border-line bg-surface p-6 text-ink transition hover:-translate-y-0.5 hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <div className="flex items-center justify-between text-muted">
        <Eyebrow tone="accent">
          {level}
          {personal && <> · Made for you</>}
        </Eyebrow>
        <ArrowUpRightIcon className="transition group-hover:text-ink" />
      </div>
      <h3 className="mt-3 font-display text-2xl leading-tight font-medium tracking-[-0.015em]">{title}</h3>
      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted">{description}</p>
      <div className="mt-auto flex flex-col gap-2 pt-5">
        <p className="font-mono text-xs text-muted">
          {units} {units === 1 ? "unit" : "units"} · {lessons} lessons · {minutes} min
        </p>
        <CourseProgress courseSlug={slug} total={lessons} />
      </div>
    </Link>
  );
}
