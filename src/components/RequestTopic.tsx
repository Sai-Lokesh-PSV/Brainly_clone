"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { fetchServerFeatures } from "@/lib/serverFeatures";
import { JobStatus, useJob } from "./JobProgress";
import { Button } from "./ui/Button";
import { Chip } from "./ui/Chip";
import { Eyebrow } from "./ui/Eyebrow";

const JOB_KEY = "learn-anything:job";
const SUGGESTIONS = ["How vaccines work", "Budgeting basics", "Intro to Python", "Photosynthesis", "Supply and demand"];

function readJobId(): string | null {
  try {
    return localStorage.getItem(JOB_KEY);
  } catch {
    return null;
  }
}
function writeJobId(id: string | null) {
  try {
    if (id) localStorage.setItem(JOB_KEY, id);
    else localStorage.removeItem(JOB_KEY);
  } catch {
    /* ignore */
  }
}

export function RequestTopic() {
  const router = useRouter();
  const [available, setAvailable] = useState(false);
  const [topic, setTopic] = useState("");
  const [level, setLevel] = useState("beginner");
  const [size, setSize] = useState<"short" | "full">("short");
  const [jobId, setJobId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Only show the box when Claude is available (CLI or API key).
  useEffect(() => {
    fetchServerFeatures().then((f) => {
      if (f.generation) {
        setAvailable(true);
        setJobId(readJobId());
      }
    });
  }, []);

  const job = useJob(jobId, {
    onDone: () => router.refresh(), // show the new course in the catalog
    onMissing: () => {
      writeJobId(null);
      setJobId(null);
    },
  });

  if (!available) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const r = await fetch("/api/generate/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, level, size }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? "Something went wrong.");
      if (data.existing) {
        router.push(`/courses/${data.slug}/`);
        return;
      }
      writeJobId(data.jobId);
      setJobId(data.jobId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  };

  const reset = () => {
    writeJobId(null);
    setJobId(null);
    setTopic("");
  };

  const selectCls =
    "rounded-md border border-line bg-surface px-2.5 py-1.5 text-ink outline-none focus-visible:border-accent";

  return (
    <section className="mt-9 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6" aria-labelledby="request-title">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="request-title" className="font-display text-2xl font-medium tracking-[-0.015em]">
          What do you want to learn?
        </h2>
        {!jobId && <Eyebrow className="hidden sm:inline">Ready in ~{size === "short" ? 2 : 6} min</Eyebrow>}
      </div>

      {!jobId ? (
        <form onSubmit={submit} className="mt-[18px]">
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              maxLength={100}
              placeholder="Any topic — e.g. How black holes form"
              aria-label="Topic"
              className="min-w-0 flex-1 rounded-[10px] border-[1.5px] border-line bg-ground px-[18px] py-3.5 text-base outline-none placeholder:text-muted focus:border-accent"
            />
            <Button type="submit" disabled={submitting || topic.trim().length < 2}>
              {submitting ? "Starting…" : "Create course"}
            </Button>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <Chip key={s} onClick={() => setTopic(s)}>
                  {s}
                </Chip>
              ))}
            </div>
            <div className="flex flex-wrap gap-4 text-sm text-muted">
              <label className="flex items-center gap-2">
                Level
                <select value={level} onChange={(e) => setLevel(e.target.value)} className={selectCls}>
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
              </label>
              <label className="flex items-center gap-2">
                Length
                <select value={size} onChange={(e) => setSize(e.target.value as "short" | "full")} className={selectCls}>
                  <option value="short">Short · 4 lessons</option>
                  <option value="full">Full · 12 lessons</option>
                </select>
              </label>
            </div>
          </div>
          {error && (
            <p role="alert" className="mt-3 text-sm text-bad">
              {error}
            </p>
          )}
        </form>
      ) : (
        <JobStatus job={job} onReset={reset} />
      )}
    </section>
  );
}
