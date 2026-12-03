import Link from "next/link";
import { CreateFlow } from "@/components/custom/CreateFlow";
import { SiteHeader } from "@/components/SiteHeader";
import { Eyebrow } from "@/components/ui/Eyebrow";

export const metadata = { title: "Make a course for me · Learn Anything" };

export default function CreatePage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-5 pt-12 pb-24 sm:px-8">
        <Link href="/" className="text-sm text-muted hover:text-ink">
          ← All courses
        </Link>
        <div className="mt-7">
          <Eyebrow tone="accent">Custom course</Eyebrow>
        </div>
        <h1 className="mt-2 font-display text-[40px] leading-[1.05] font-normal tracking-[-0.025em] sm:text-[48px]">
          A course made <em>for you.</em>
        </h1>
        <p className="mt-3 max-w-xl text-lg leading-relaxed text-muted">Tell us what you want to learn. Answer a few short questions, check the plan, and we&apos;ll build it around you.</p>
        <div className="mt-10">
          <CreateFlow />
        </div>
      </main>
    </>
  );
}
