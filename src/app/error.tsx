"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { Eyebrow } from "@/components/ui/Eyebrow";

/** Shown when a page throws while rendering. Offers a retry instead of a blank screen. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="mx-auto max-w-2xl px-5 py-24 text-center sm:px-8">
      <Eyebrow>Something went wrong</Eyebrow>
      <h1 className="mt-3 font-display text-[40px] leading-[1.05] font-normal tracking-[-0.025em] sm:text-[52px]">
        That didn&apos;t <em className="mark-hl">work.</em>
      </h1>
      <p className="mx-auto mt-5 max-w-md text-lg leading-relaxed text-muted">The page hit a problem. Your progress is safe. Try again, and if it keeps happening, reload the app.</p>
      <div className="mt-8 flex justify-center gap-3">
        <Button onClick={reset}>Try again</Button>
        <a href="/" className="inline-flex items-center rounded-[10px] border-[1.5px] border-line bg-surface px-[22px] py-3.5 font-semibold transition hover:border-ink">
          Back to courses
        </a>
      </div>
    </main>
  );
}
