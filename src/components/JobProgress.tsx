"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, buttonClass } from "./ui/Button";
import { ProgressBar } from "./ui/ProgressBar";
import { StatusIcon } from "./ui/icons";

/** A course-building job as /api/jobs/<id> reports it. */
export type JobView = {
  status: "queued" | "running" | "done" | "failed";
  slug: string;
  topic: string;
  log: string[];
  error?: string;
  flagged: number;
  queuePosition: number;
};

/** Turns generator log lines into a friendly stage + percentage. */
export function describeJob(job: JobView): { label: string; pct: number } {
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
  if (log.includes("Using your approved plan")) return { label: "Starting on your lessons…", pct: 12 };
  if (log.includes("Unit 1:")) return { label: "Syllabus ready, writing lessons…", pct: 20 };
  return { label: "Designing your syllabus…", pct: 8 };
}

/**
 * Polls a job until it ends. `onDone` runs once when it finishes; `onMissing` when the server no longer
 * knows the job (for example after a restart).
 */
export function useJob(jobId: string | null, handlers: { onDone?: () => void; onMissing?: () => void } = {}): JobView | null {
  const [job, setJob] = useState<JobView | null>(null);
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    setJob(null);
    if (!jobId) return;
    let stop = false;
    let notified = false;
    const tick = async () => {
      try {
        const r = await fetch(`/api/jobs/${jobId}/`);
        if (r.status === 404) {
          if (!stop) handlersRef.current.onMissing?.();
          return;
        }
        const j: JobView = await r.json();
        if (stop) return;
        setJob(j);
        if (j.status === "done" && !notified) {
          notified = true;
          handlersRef.current.onDone?.();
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
  }, [jobId]);

  return job;
}

/** Progress, result and details for a job. `onReset` backs the "Create another" / "Try again" buttons. */
export function JobStatus({
  job,
  onReset,
  doneResetLabel = "Create another",
}: {
  job: JobView | null;
  onReset: () => void;
  doneResetLabel?: string;
}) {
  const [showLog, setShowLog] = useState(false);
  const active = job && (job.status === "queued" || job.status === "running");
  const stage = job ? describeJob(job) : null;
  return (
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
          <Button variant="ghost" size="sm" onClick={onReset}>
            {doneResetLabel}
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
          <Button size="sm" className="mt-3" onClick={onReset}>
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
  );
}
