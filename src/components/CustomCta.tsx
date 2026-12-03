"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchServerFeatures } from "@/lib/serverFeatures";
import { buttonClass } from "./ui/Button";

/** Invites the learner to the guided custom-course flow. Hidden when Claude isn't available. */
export function CustomCta() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    fetchServerFeatures().then((f) => setOn(f.custom));
  }, []);
  if (!on) return null;
  return (
    <section className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-dashed border-line px-5 py-4" aria-labelledby="custom-title">
      <div className="min-w-0 flex-1">
        <h2 id="custom-title" className="font-display text-lg font-medium">
          Want a course built around you?
        </h2>
        <p className="text-sm text-muted">Share your goal and what you know. We ask a few questions, show the plan, then build it.</p>
      </div>
      <Link href="/create/" className={buttonClass("secondary", "sm", "flex-none")}>
        Make a course for me →
      </Link>
    </section>
  );
}
