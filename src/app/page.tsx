import Link from "next/link";
import { connection } from "next/server";
import { allLessons, loadCourses } from "@/lib/content";
import { CourseProgress } from "@/components/ProgressBadge";
import { RequestTopic } from "@/components/RequestTopic";

export default async function Home() {
  // Server mode: read the catalog on every request, so newly generated courses show up.
  // Static export: prerender once.
  if (process.env.STATIC_EXPORT !== "1") await connection();
  const courses = loadCourses();
  return (
    <div>
      <section className="mb-10">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Learn anything, one step at a time.</h1>
        <p className="mt-3 max-w-xl text-muted">
          Short, hands-on lessons. Each idea comes with a question to try, so you learn by doing.
          Every syllabus is planned by AI and checked before it goes live, and it&apos;s all free.
        </p>
      </section>

      <RequestTopic />

      <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-muted">Courses</h2>
      {courses.length === 0 ? (
        <p className="text-muted">
          No courses yet. Request one above, or run <code>npm run gen -- &quot;Your topic&quot;</code>.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {courses.map((c) => {
            const lessons = allLessons(c);
            return (
              <li key={c.slug}>
                <Link
                  href={`/courses/${c.slug}/`}
                  className="block h-full rounded-2xl border border-line bg-surface p-5 transition hover:border-accent focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <span className="text-xs font-medium uppercase tracking-wider text-accent">{c.level}</span>
                  <h3 className="mt-1 text-lg font-semibold">{c.title}</h3>
                  <p className="mt-1 text-sm text-muted">{c.description}</p>
                  <p className="mt-3 text-xs text-muted">
                    {c.units.length} units · {lessons.length} lessons ·{" "}
                    {lessons.reduce((m, l) => m + l.estMinutes, 0)} min
                  </p>
                  <CourseProgress courseSlug={c.slug} total={lessons.length} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
