"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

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

  return (
    <section className="mb-10 rounded-2xl border border-line bg-surface p-5" aria-labelledby="request-title">
      <h2 id="request-title" className="text-lg font-semibold">What do you want to learn?</h2>

      {!jobId ? (
        <form onSubmit={submit} className="mt-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              maxLength={100}
              placeholder="Any topic, e.g. How black holes form"
              aria-label="Topic"
              className="min-w-0 flex-1 rounded-xl border-2 border-line bg-bg px-4 py-3 outline-none focus:border-accent"
            />
            <button
              type="submit"
              disabled={submitting || topic.trim().length < 2}
              className="rounded-xl bg-accent px-5 py-3 font-semibold text-accent-ink disabled:opacity-40"
            >
              {submitting ? "Starting…" : "Create course"}
            </button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <label className="flex items-center gap-2 text-muted">
              Level
              <select value={level} onChange={(e) => setLevel(e.target.value)} className="rounded-lg border border-line bg-bg px-2 py-1 text-ink">
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-muted">
              Length
              <select value={size} onChange={(e) => setSize(e.target.value as "short" | "full")} className="rounded-lg border border-line bg-bg px-2 py-1 text-ink">
                <option value="short">Short (4 lessons, ~2 min to make)</option>
                <option value="full">Full (12 lessons, ~6 min to make)</option>
              </select>
            </label>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" onClick={() => setTopic(s)} className="rounded-full border border-line px-3 py-1 text-sm text-muted hover:border-accent hover:text-ink">
                {s}
              </button>
            ))}
          </div>
          {error && <p role="alert" className="mt-3 text-sm text-bad">{error}</p>}
        </form>
      ) : (
        <div className="mt-3" aria-live="polite">
          <p className="text-sm text-muted">
            {job ? <>Creating <strong className="text-ink">{job.topic}</strong></> : "Loading…"}
          </p>
          {stage && job?.status !== "failed" && (
            <>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={stage.pct} aria-valuemin={0} aria-valuemax={100}>
                <div className={`h-full bg-accent transition-all duration-700 ${active ? "animate-pulse" : ""}`} style={{ width: `${stage.pct}%` }} />
              </div>
              <p className="mt-2 font-medium">{stage.label}</p>
            </>
          )}

          {job?.status === "done" && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Link href={`/courses/${job.slug}/`} className="rounded-xl bg-accent px-5 py-3 font-semibold text-accent-ink">
                Start learning →
              </Link>
              <button onClick={reset} className="text-sm text-muted underline">Create another</button>
              {job.flagged > 0 && (
                <p className="w-full text-sm text-muted">
                  ⚠️ The answer check flagged {job.flagged} question(s). See <code>content/courses/{job.slug}/review.json</code>.
                </p>
              )}
            </div>
          )}

          {job?.status === "failed" && (
            <div className="mt-3 rounded-xl border-2 border-bad bg-bad-bg p-3">
              <p className="font-semibold text-bad">Couldn&apos;t create this course</p>
              <p className="mt-1 text-sm">{job.error}</p>
              <button onClick={reset} className="mt-2 text-sm underline">Try again</button>
            </div>
          )}

          {job && job.log.length > 0 && (
            <div className="mt-3">
              <button onClick={() => setShowLog(!showLog)} className="text-xs text-muted underline">
                {showLog ? "Hide details" : "Show details"}
              </button>
              {showLog && (
                <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded-lg bg-bg p-3 text-xs text-muted">{job.log.join("\n")}</pre>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
