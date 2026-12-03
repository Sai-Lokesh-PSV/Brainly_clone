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
    <section className="mt-5 flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7" aria-labelledby="custom-title">
      <div>
        <h2 id="custom-title" className="font-display text-2xl font-medium tracking-[-0.015em]">
          Want a course built around you?
        </h2>
        <p className="mt-1 max-w-xl text-muted">Tell us your goal and what you already know. We ask a few short questions, show you the plan, then build it.</p>
      </div>
      <Link href="/create/" className={buttonClass("primary", "md", "flex-none")}>
        Make a course for me →
      </Link>
    </section>
  );
}
