"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchServerFeatures } from "@/lib/serverFeatures";

/** Header links. "Make a course" only shows when Claude is available to make one. */
export function HeaderNav() {
  const [custom, setCustom] = useState(false);
  useEffect(() => {
    fetchServerFeatures().then((f) => setCustom(f.custom));
  }, []);
  return (
    <div className="flex items-center gap-1 text-sm font-medium">
      <Link href="/" className="hidden rounded-full px-3.5 py-2 text-muted transition hover:text-ink focus-visible:outline-2 focus-visible:outline-accent sm:inline-flex">
        Courses
      </Link>
      {custom && (
        <Link href="/create/" className="rounded-full border border-line bg-surface px-3 py-2 whitespace-nowrap transition hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:px-3.5">
          Make a course
        </Link>
      )}
    </div>
  );
}
