import Link from "next/link";
import { notFound } from "next/navigation";
import { allLessons, courseLinks, loadCourse, type CourseLink } from "@/lib/content";
import { CourseMap, CourseProgressCard } from "@/components/CourseMap";
import { SiteHeader } from "@/components/SiteHeader";
import { CategoryGlyph } from "@/components/ui/CategoryGlyph";
import { CourseCover } from "@/components/ui/CourseCover";
import { Eyebrow } from "@/components/ui/Eyebrow";
import { categoryKey } from "@/lib/categories";

// Courses live in a folder that changes while the app runs (new and extended courses),
// so read them on every request instead of pre-rendering at build time.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const course = loadCourse((await params).slug);
  return { title: course ? `${course.title} · Learn Anything` : "Course" };
}

export default async function CoursePage({ params }: { params: Promise<{ slug: string }> }) {
  const course = loadCourse((await params).slug);
  if (!course) notFound();
  const lessons = allLessons(course);
  const { upNext, buildsOn } = courseLinks(course);
  const minutes = lessons.reduce((m, l) => m + l.estMinutes, 0);
  const units = course.units.map((u) => ({
    id: u.id,
    title: u.title,
    summary: u.summary,
    lessons: u.lessons.map((l) => ({ id: l.id, title: l.title, objective: l.objective, estMinutes: l.estMinutes })),
  }));
  return (
    <>
      <SiteHeader />
      <main data-cat={categoryKey(course.category)} className="mx-auto grid max-w-6xl gap-12 px-5 pt-12 pb-24 sm:px-8 lg:grid-cols-[300px_1fr] lg:gap-16">
        <aside className="lg:sticky lg:top-8 lg:self-start">
          <Link href="/" className="text-sm text-muted hover:text-ink">
            ← All courses
          </Link>
          <CourseCover category={course.category} height={150} className="mt-6 rounded-2xl border border-line" />
          <p className="mt-6 inline-flex items-center gap-1.5 font-mono text-xs tracking-[0.06em] text-cat uppercase">
            <CategoryGlyph category={course.category} size={13} strokeWidth={2} />
            {course.category}
          </p>
          <p className="mt-1 font-mono text-xs tracking-[0.06em] text-muted uppercase">
            {course.level} · {lessons.length} lessons · {minutes} min
          </p>
          <h1 className="mt-3 font-display text-[42px] leading-[1.05] font-normal tracking-[-0.025em]">{course.title}</h1>
          <p className="mt-4 leading-relaxed text-muted">{course.description}</p>
          {course.personal && (
            <aside aria-label="Made for you" className="mt-5 rounded-[10px] border border-line bg-surface px-4 py-3.5">
              <Eyebrow tone="accent">Made for you</Eyebrow>
              <p className="mt-1.5 text-sm leading-relaxed">{course.personal.brief.summary}</p>
              <p className="mt-2 text-xs text-muted">
                You asked: <q>{course.personal.request}</q>
              </p>
            </aside>
          )}
          {course.prerequisites.length > 0 && (
            <p className="mt-3 text-sm text-muted">
              <span className="font-medium text-ink">Before you start:</span> {course.prerequisites.join(", ")}
            </p>
          )}
          <CourseProgressCard courseSlug={course.slug} units={units} />
          <CourseLinks label="Up next" links={upNext} />
          <CourseLinks label="Builds on" links={buildsOn} />
        </aside>
        <CourseMap courseSlug={course.slug} units={units} />
      </main>
    </>
  );
}

function CourseLinks({ label, links }: { label: string; links: CourseLink[] }) {
  if (!links.length) return null;
  return (
    <nav aria-label={label} className="mt-8">
      <Eyebrow>{label}</Eyebrow>
      <ul className="mt-2.5 flex flex-col gap-2">
        {links.map((l) => (
          <li key={l.slug}>
            <Link
              href={`/courses/${l.slug}/`}
              className="group flex items-center justify-between gap-3 rounded-[10px] border border-line bg-surface px-4 py-3 transition hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <span className="min-w-0">
                <span className="block font-semibold leading-snug">{l.title}</span>
                <span className="font-mono text-xs text-muted">{l.category}</span>
              </span>
              <span aria-hidden className="text-muted transition group-hover:translate-x-0.5 group-hover:text-ink">
                →
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
