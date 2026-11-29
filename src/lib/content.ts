import fs from "node:fs";
import path from "node:path";
import { Course, type Lesson } from "./schema";

/** Build-time content loader. Reads content/courses/<slug>/course.json. */

/** Where courses live. COURSES_DIR overrides it (used by the end-to-end tests). */
export const CONTENT_DIR = process.env.COURSES_DIR || path.join(process.cwd(), "content", "courses");

export function loadCourses(): Course[] {
  if (!fs.existsSync(CONTENT_DIR)) return [];
  return fs
    .readdirSync(CONTENT_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(CONTENT_DIR, d.name, "course.json")))
    .map((d) => Course.parse(JSON.parse(fs.readFileSync(path.join(CONTENT_DIR, d.name, "course.json"), "utf8"))))
    .sort((a, b) => a.title.localeCompare(b.title));
}

export function loadCourse(slug: string): Course | undefined {
  return loadCourses().find((c) => c.slug === slug);
}

export function allLessons(course: Course): Lesson[] {
  return course.units.flatMap((u) => u.lessons);
}

export function findLesson(course: Course, lessonId: string) {
  const lessons = allLessons(course);
  const index = lessons.findIndex((l) => l.id === lessonId);
  return index === -1 ? undefined : { lesson: lessons[index], index, next: lessons[index + 1] };
}
