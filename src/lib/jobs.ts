import "server-only";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { CONTENT_DIR } from "./content";

/**
 * In-process job queue for course generation (server mode only).
 * Each job runs `scripts/generate.ts` as a child process, one at a time,
 * and keeps its log lines so the page can show progress.
 */

export type JobStatus = "queued" | "running" | "done" | "failed";

export type Job = {
  id: string;
  topic: string;
  level: string;
  slug: string;
  status: JobStatus;
  log: string[];
  error?: string;
  flagged: number;
  createdAt: number;
};

type Store = { jobs: Map<string, Job>; queue: string[]; running: boolean };

// Survives hot reloads in dev.
const g = globalThis as unknown as { __learnJobs?: Store };
const store: Store = (g.__learnJobs ??= { jobs: new Map(), queue: [], running: false });

const MAX_LOG = 200;
const JOB_TTL_MS = 6 * 60 * 60 * 1000;

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 60)
    .replace(/-$/, "");
}

export function courseExists(slug: string): boolean {
  return fs.existsSync(path.join(CONTENT_DIR, slug, "course.json"));
}

export function getJob(id: string): Job | undefined {
  return store.jobs.get(id);
}

/** Returns an existing queued/running job for the same slug instead of starting a duplicate. */
export function enqueue(input: { topic: string; level: string; units: number; lessons: number }): Job {
  const slug = slugify(input.topic);
  for (const job of store.jobs.values()) {
    if (job.slug === slug && (job.status === "queued" || job.status === "running")) return job;
  }
  const job: Job = {
    id: randomUUID(),
    topic: input.topic,
    level: input.level,
    slug,
    status: "queued",
    log: [],
    flagged: 0,
    createdAt: Date.now(),
  };
  store.jobs.set(job.id, job);
  store.queue.push(job.id);
  argsFor.set(job.id, { units: input.units, lessons: input.lessons });
  prune();
  void pump();
  return job;
}

const argsFor = new Map<string, { units: number; lessons: number }>();

export function queuePosition(id: string): number {
  return store.queue.indexOf(id);
}

async function pump() {
  if (store.running) return;
  const id = store.queue.shift();
  if (!id) return;
  const job = store.jobs.get(id);
  const extra = argsFor.get(id);
  if (!job || !extra) return pump();
  store.running = true;
  try {
    await run(job, extra.units, extra.lessons);
  } finally {
    argsFor.delete(id);
    store.running = false;
    void pump();
  }
}

function run(job: Job, units: number, lessons: number): Promise<void> {
  job.status = "running";
  const genArgs = [
    job.topic,
    "--level", job.level,
    "--units", String(units),
    "--lessons", String(lessons),
    "--slug", job.slug,
  ];
  // In the desktop app, LEARN_GENERATOR points at the bundled generator, run by the app's own runtime
  // (ELECTRON_RUN_AS_NODE is inherited). In development, run the TypeScript source with tsx.
  const bundled = process.env.LEARN_GENERATOR;
  const [command, args] = bundled
    ? [process.execPath, [bundled, ...genArgs]]
    : [path.join(process.cwd(), "node_modules", ".bin", "tsx"), ["scripts/generate.ts", ...genArgs]];
  return new Promise((resolve) => {
    // Arguments are passed as an array (no shell), so the topic text can't inject commands.
    const child = spawn(command, args, { cwd: process.cwd(), env: process.env, windowsHide: true });
    const onData = (chunk: Buffer) => {
      for (const line of chunk.toString().split("\n")) {
        const clean = line.replace(/\x1b\[[0-9;]*m/g, "").trimEnd();
        if (!clean.trim()) continue;
        job.log.push(clean);
        const m = clean.match(/⚠️\s+(\d+) question\(s\) need review/);
        if (m) job.flagged = Number(m[1]);
      }
      if (job.log.length > MAX_LOG) job.log.splice(0, job.log.length - MAX_LOG);
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.on("error", (err) => {
      job.status = "failed";
      job.error = `Could not start the generator: ${err.message}`;
      resolve();
    });
    child.on("close", (code) => {
      if (job.status === "failed") return resolve();
      if (code === 0 && courseExists(job.slug)) {
        job.status = "done";
      } else {
        job.status = "failed";
        job.error = [...job.log].reverse().find((l) => l.startsWith("✗"))?.replace(/^✗\s*/, "") ?? `Generator exited with code ${code}`;
      }
      resolve();
    });
  });
}

function prune() {
  const now = Date.now();
  for (const [id, job] of store.jobs) {
    if ((job.status === "done" || job.status === "failed") && now - job.createdAt > JOB_TTL_MS) store.jobs.delete(id);
  }
}
