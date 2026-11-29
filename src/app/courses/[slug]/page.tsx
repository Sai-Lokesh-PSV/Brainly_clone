import Link from "next/link";
import { notFound } from "next/navigation";
import { allLessons, loadCourse, loadCourses } from "@/lib/content";
import { CourseMap, CourseProgressCard } from "@/components/CourseMap";
import { SiteHeader } from "@/components/SiteHeader";
import { Eyebrow } from "@/components/ui/Eyebrow";

export function generateStaticParams() {
  return loadCourses().map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const course = loadCourse((await params).slug);
  return { title: course ? `${course.title} · Learn Anything` : "Course" };
}

export default async function CoursePage({ params }: { params: Promise<{ slug: string }> }) {
  const course = loadCourse((await params).slug);
  if (!course) notFound();
  const lessons = allLessons(course);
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
      <main className="mx-auto grid max-w-5xl gap-12 px-5 pt-12 pb-24 sm:px-8 lg:grid-cols-[300px_1fr] lg:gap-16">
        <aside className="lg:sticky lg:top-8 lg:self-start">
          <Link href="/" className="text-sm text-muted hover:text-ink">
            ← All courses
          </Link>
          <div className="mt-7">
            <Eyebrow tone="accent">
              {course.level} · {lessons.length} lessons · {minutes} min
            </Eyebrow>
          </div>
          <h1 className="mt-3 font-display text-[42px] leading-[1.05] font-normal tracking-[-0.025em]">{course.title}</h1>
          <p className="mt-4 leading-relaxed text-muted">{course.description}</p>
          {course.prerequisites.length > 0 && (
            <p className="mt-3 text-sm text-muted">
              <span className="font-medium text-ink">Before you start:</span> {course.prerequisites.join(", ")}
            </p>
          )}
          <CourseProgressCard courseSlug={course.slug} units={units} />
        </aside>
        <CourseMap courseSlug={course.slug} units={units} />
      </main>
    </>
  );
}
