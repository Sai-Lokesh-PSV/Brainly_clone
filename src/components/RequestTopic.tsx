"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, buttonClass } from "./ui/Button";
import { Chip } from "./ui/Chip";
import { Eyebrow } from "./ui/Eyebrow";
import { ProgressBar } from "./ui/ProgressBar";
import { StatusIcon } from "./ui/icons";

type JobView = {
  status: "queued" | "running" | "done" | "failed";
  slug: string;
  topic: string;
  log: string[];
  error?: string;
  flagged: number;
  queuePosition: number;
};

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

/** Turns generator log lines into a friendly stage + percentage. */
function describe(job: JobView): { label: string; pct: number } {
  if (job.status === "queued") return { label: `Waiting in line (#${job.queuePosition})…`, pct: 3 };
  if (job.status === "done") return { label: "Your course is ready!", pct: 100 };
  const log = job.log.join("\n");
  if (log.includes("3/3")) return { label: "Double-checking every answer…", pct: 90 };
  const lessons = [...log.matchAll(/\[(\d+)\/(\d+)\]/g)].pop();
  if (lessons) {
    const [done, total] = [Number(lessons[1]), Number(lessons[2])];
    return { label: `Writing lessons (${done} of ${total})…`, pct: 25 + Math.round((done / total) * 60) };
  }
  if (log.includes("2/3")) return { label: "Writing lessons…", pct: 25 };
  if (log.includes("Unit 1:")) return { label: "Syllabus ready, writing lessons…", pct: 20 };
  return { label: "Designing your syllabus…", pct: 8 };
}

export function RequestTopic() {
  const router = useRouter();
  const [available, setAvailable] = useState(false);
  const [topic, setTopic] = useState("");
  const [level, setLevel] = useState("beginner");
  const [size, setSize] = useState<"short" | "full">("short");
  const [jobId, setJobId] = useState<string | null>(null);
  const [job, setJob] = useState<JobView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const refreshed = useRef(false);

  // Only show the box when the server can generate (hidden on the static build).
  useEffect(() => {
    fetch("/api/health/")
      .then((r) => (r.ok ? r.json() : null))
      .then((h) => {
        if (h?.generation) {
          setAvailable(true);
          setJobId(readJobId());
        }
      })
      .catch(() => {});
  }, []);

  // Poll the job while it runs.
  useEffect(() => {
    if (!jobId) return;
    let stop = false;
    const tick = async () => {
      try {
        const r = await fetch(`/api/jobs/${jobId}/`);
        if (r.status === 404) {
          writeJobId(null);
          setJobId(null);
          setJob(null);
          return;
        }
        const j: JobView = await r.json();
        if (stop) return;
        setJob(j);
        if (j.status === "done" && !refreshed.current) {
          refreshed.current = true;
          router.refresh(); // show the new course in the catalog
        }
        if (j.status === "queued" || j.status === "running") setTimeout(tick, 1500);
      } catch {
        if (!stop) setTimeout(tick, 4000);
      }
    };
    tick();
    return () => {
      stop = true;
    };
  }, [jobId, router]);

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
      refreshed.current = false;
      writeJobId(data.jobId);
      setJobId(data.jobId);
      setJob(null);
      setShowLog(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  };

  const reset = () => {
    writeJobId(null);
    setJobId(null);
    setJob(null);
    setTopic("");
  };

  const active = job && (job.status === "queued" || job.status === "running");
  const stage = job ? describe(job) : null;

  const selectCls =
    "rounded-md border border-line bg-surface px-2.5 py-1.5 text-ink outline-none focus-visible:border-accent";

  return (
    <section className="mt-14 rounded-2xl border border-line bg-surface p-5 sm:p-7" aria-labelledby="request-title">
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
        <div className="mt-4" aria-live="polite">
          <p className="text-sm text-muted">
            {job ? (
              <>
                Creating <strong className="font-semibold text-ink">{job.topic}</strong>
              </>
            ) : (
              "Loading…"
            )}
          </p>
          {stage && job?.status !== "failed" && (
            <div className="mt-3">
              <ProgressBar value={stage.pct} label="Course creation progress" pulse={!!active} />
              <p className="mt-2.5 font-medium">{stage.label}</p>
            </div>
          )}

          {job?.status === "done" && (
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link href={`/courses/${job.slug}/`} className={buttonClass()}>
                Start learning →
              </Link>
              <Button variant="ghost" size="sm" onClick={reset}>
                Create another
              </Button>
              {job.flagged > 0 && (
                <p className="w-full text-sm text-muted">
                  The answer check flagged {job.flagged} question(s). See{" "}
                  <code className="font-mono">content/courses/{job.slug}/review.json</code>.
                </p>
              )}
            </div>
          )}

          {job?.status === "failed" && (
            <div className="mt-3 rounded-[10px] border-[1.5px] border-bad bg-bad-soft p-4">
              <p className="flex items-center gap-2 font-bold text-bad">
                <StatusIcon tone="bad" /> Couldn&apos;t create this course
              </p>
              <p className="mt-1 text-sm">{job.error}</p>
              <Button size="sm" className="mt-3" onClick={reset}>
                Try again
              </Button>
            </div>
          )}

          {job && job.log.length > 0 && (
            <div className="mt-4">
              <Button variant="ghost" size="sm" onClick={() => setShowLog(!showLog)}>
                {showLog ? "Hide details" : "Show details"}
              </Button>
              {showLog && (
                <pre className="mt-2 max-h-56 overflow-auto rounded-lg bg-ground p-3 font-mono text-xs whitespace-pre-wrap text-muted">
                  {job.log.join("\n")}
                </pre>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
