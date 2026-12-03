import { notFound } from "next/navigation";
import { allLessons, courseLinks, findLesson, loadCourse, loadCourses } from "@/lib/content";
import { LessonPlayer } from "@/components/player/LessonPlayer";

export function generateStaticParams() {
  return loadCourses().flatMap((c) => allLessons(c).map((l) => ({ slug: c.slug, lessonId: l.id })));
}

type Params = { params: Promise<{ slug: string; lessonId: string }> };

export async function generateMetadata({ params }: Params) {
  const { slug, lessonId } = await params;
  const course = loadCourse(slug);
  const found = course && findLesson(course, lessonId);
  return { title: found ? `${found.lesson.title} · ${course.title}` : "Lesson" };
}

export default async function LessonPage({ params }: Params) {
  const { slug, lessonId } = await params;
  const course = loadCourse(slug);
  const found = course && findLesson(course, lessonId);
  if (!course || !found) notFound();
  return (
    <LessonPlayer
      courseSlug={course.slug}
      courseTitle={course.title}
      lesson={found.lesson}
      nextLessonId={found.next?.id}
      position={found.index + 1}
      total={allLessons(course).length}
      lessonIds={allLessons(course).map((l) => l.id)}
      upNext={found.next ? [] : courseLinks(course).upNext}
    />
  );
}
