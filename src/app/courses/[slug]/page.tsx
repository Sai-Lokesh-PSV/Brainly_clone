import Link from "next/link";
import { notFound } from "next/navigation";
import { allLessons, loadCourse, loadCourses } from "@/lib/content";
import { CourseMap } from "@/components/CourseMap";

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
  return (
    <div>
      <Link href="/" className="text-sm text-muted hover:text-ink">← All courses</Link>
      <h1 className="mt-3 text-3xl font-bold tracking-tight">{course.title}</h1>
      <p className="mt-2 text-muted">{course.description}</p>
      <p className="mt-2 text-sm text-muted">
        <span className="capitalize">{course.level}</span> · {lessons.length} lessons
        {course.prerequisites.length > 0 && <> · Prerequisites: {course.prerequisites.join(", ")}</>}
      </p>
      <CourseMap
        courseSlug={course.slug}
        units={course.units.map((u) => ({
          id: u.id,
          title: u.title,
          summary: u.summary,
          lessons: u.lessons.map((l) => ({ id: l.id, title: l.title, objective: l.objective, estMinutes: l.estMinutes })),
        }))}
      />
    </div>
  );
}
