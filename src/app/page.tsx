import { connection } from "next/server";
import { allLessons, loadCourses } from "@/lib/content";
import type { CourseCardData } from "@/components/CourseCard";
import { ContinueLearning } from "@/components/ContinueLearning";
import { CourseGrid } from "@/components/CourseGrid";
import { CustomCta } from "@/components/CustomCta";
import { HeroPreview } from "@/components/HeroPreview";
import { RequestTopic } from "@/components/RequestTopic";
import { SiteHeader } from "@/components/SiteHeader";
import { Eyebrow } from "@/components/ui/Eyebrow";

export default async function Home() {
  // Read the catalog on every request, so newly generated courses show up.
  await connection();
  const courses = loadCourses();
  const cards: CourseCardData[] = courses.map((c) => {
    const lessons = allLessons(c);
    return {
      slug: c.slug,
      title: c.title,
      description: c.description,
      level: c.level,
      category: c.category,
      units: c.units.length,
      lessons: lessons.map((l) => ({ id: l.id, title: l.title })),
      minutes: lessons.reduce((m, l) => m + l.estMinutes, 0),
      personal: Boolean(c.personal),
    };
  });

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-5 pt-12 pb-24 sm:px-8 sm:pt-16">
        <section className="grid items-center gap-12 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16" aria-label="Start learning">
          <div>
            <Eyebrow>
              Free · AI-planned<span className="hidden sm:inline"> · Checked before it goes live</span>
            </Eyebrow>
            <h1 className="mt-[18px] font-display text-[42px] leading-[1.03] font-normal tracking-[-0.03em] sm:text-[58px]">
              Learn anything,
              <br />
              <em>one small step</em> <span className="mark-hl">at a time.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">
              Short, hands-on lessons. Every idea comes with a question to try, so you learn by doing, not by reading walls of text.
            </p>
            <RequestTopic />
            <CustomCta />
          </div>
          <div className="hidden lg:block">
            <HeroPreview />
          </div>
        </section>

        <ContinueLearning courses={cards.map((c) => ({ slug: c.slug, title: c.title, category: c.category, lessons: c.lessons }))} />

        {courses.length === 0 ? (
          <p className="mt-16 text-muted">
            No courses yet. Request one above, or run <code className="font-mono">npm run gen -- &quot;Your topic&quot;</code>.
          </p>
        ) : (
          <CourseGrid courses={cards} />
        )}
      </main>
    </>
  );
}
