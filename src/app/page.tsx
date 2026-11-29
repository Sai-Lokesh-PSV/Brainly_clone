import { connection } from "next/server";
import { allLessons, loadCourses } from "@/lib/content";
import { CourseCard } from "@/components/CourseCard";
import { RequestTopic } from "@/components/RequestTopic";
import { SiteHeader } from "@/components/SiteHeader";
import { Eyebrow } from "@/components/ui/Eyebrow";

export default async function Home() {
  // Server mode: read the catalog on every request, so newly generated courses show up.
  // Static export: prerender once.
  if (process.env.STATIC_EXPORT !== "1") await connection();
  const courses = loadCourses();
  const lessonTotal = courses.reduce((n, c) => n + allLessons(c).length, 0);
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-5 pt-14 pb-24 sm:px-8 sm:pt-[72px]">
        <section className="max-w-3xl">
          <Eyebrow>
            Free · AI-planned<span className="hidden sm:inline"> · Checked before it goes live</span>
          </Eyebrow>
          <h1 className="mt-[18px] font-display text-[40px] leading-[1.05] font-normal tracking-[-0.025em] sm:text-[52px]">
            Learn anything,
            <br />
            <em>one small step</em> <span className="mark-hl">at a time.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">
            Short, hands-on lessons. Every idea comes with a question to try, so you learn by doing, not by reading walls of
            text.
          </p>
        </section>

        <RequestTopic />

        <section className="mt-[72px]" aria-labelledby="courses-title">
          <div className="flex items-baseline justify-between border-b border-line pb-3.5">
            <h2 id="courses-title" className="font-display text-[34px] font-normal tracking-[-0.02em]">
              Courses
            </h2>
            <Eyebrow>
              {courses.length} {courses.length === 1 ? "course" : "courses"} · {lessonTotal} lessons
            </Eyebrow>
          </div>
          {courses.length === 0 ? (
            <p className="mt-7 text-muted">
              No courses yet. Request one above, or run <code className="font-mono">npm run gen -- &quot;Your topic&quot;</code>.
            </p>
          ) : (
            <ul className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {courses.map((c) => {
                const lessons = allLessons(c);
                return (
                  <li key={c.slug}>
                    <CourseCard
                      slug={c.slug}
                      title={c.title}
                      description={c.description}
                      level={c.level}
                      units={c.units.length}
                      lessons={lessons.length}
                      minutes={lessons.reduce((m, l) => m + l.estMinutes, 0)}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
