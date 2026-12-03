import { notFound } from "next/navigation";
import { allLessons, courseLinks, findLesson, loadCourse } from "@/lib/content";
import { LessonPlayer } from "@/components/player/LessonPlayer";

// Courses live in a folder that changes while the app runs (new and extended courses),
// so read them on every request instead of pre-rendering at build time.
export const dynamic = "force-dynamic";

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
      category={course.category}
      lesson={found.lesson}
      nextLessonId={found.next?.id}
      position={found.index + 1}
      total={allLessons(course).length}
      lessonIds={allLessons(course).map((l) => l.id)}
      upNext={found.next ? [] : courseLinks(course).upNext}
    />
  );
}
