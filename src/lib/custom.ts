import "server-only";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { loadCourses } from "./content";
import {
  AnswerInput,
  CoursePlan,
  CustomError,
  IntakeQuestion,
  IntakeQuestions,
  MAX_QUESTIONS,
  MAX_REVISIONS,
  MIN_QUESTIONS,
  PLAN_SYSTEM,
  QUESTIONS_SYSTEM,
  buildPlanPrompt,
  buildQuestionsPrompt,
  fallbackQuestions,
  normalizePlan,
  normalizeQuestions,
  validateAnswers,
  validateChange,
  validateRequest,
} from "./custom-core";
import { enqueue, queueDepth, slugify, uniqueSlug, type Job } from "./jobs";
import { slidingWindow } from "./limiter";
import { pickProvider, type Provider } from "./providers";

/**
 * Custom courses on the server: the two Claude calls (tailored questions, course plan) and queueing the
 * build. Cached and de-duplicated; a sliding-window limit protects the owner's Claude usage.
 */

const WINDOW_MS = 10 * 60 * 1000;
const MAX_CALLS = Number(process.env.CUSTOM_RATE_LIMIT ?? 20);
const MAX_QUEUED = 5;
const QUESTIONS_TIMEOUT_MS = 90_000;
const PLAN_TIMEOUT_MS = 150_000;

export type QuestionsResult = { title: string; questions: IntakeQuestion[]; source: "claude" | "fallback" };

type Store = { limiter: ReturnType<typeof slidingWindow>; questions: Map<string, QuestionsResult>; inflight: Map<string, Promise<QuestionsResult>>; provider?: Provider };
const g = globalThis as unknown as { __learnCustom?: Store };
const store: Store = (g.__learnCustom ??= { limiter: slidingWindow(MAX_CALLS, WINDOW_MS), questions: new Map(), inflight: new Map() });

const provider = () => (store.provider ??= pickProvider("auto", process.env.CUSTOM_MODEL || undefined));

function spend() {
  if (!store.limiter.take()) throw new CustomError("Lots of requests just now. Try again in a few minutes.", 429);
}

async function callClaude<T extends z.ZodType>(schema: T, system: string, prompt: string, timeoutMs: number, maxTokens: number): Promise<z.infer<T>> {
  try {
    return await provider().generate({ schema, system, prompt, maxTokens, timeoutMs, attempts: 1 });
  } catch (err) {
    console.error("custom course call failed:", err instanceof Error ? err.message : err);
    throw new CustomError("Claude couldn't be reached. Check that Claude Code is signed in, then try again.", 502);
  }
}

/** Shipped courses only: custom courses are private to the learner, so never suggested as "next". */
const catalog = () => loadCourses().filter((c) => !c.personal).map((c) => ({ slug: c.slug, title: c.title }));

// ------------------------------------------------------------------ 1. questions

export async function askQuestions(rawRequest: unknown): Promise<QuestionsResult> {
  const request = validateRequest(rawRequest);
  const key = request.toLowerCase();
  const cached = store.questions.get(key);
  if (cached) return cached;
  const pending = store.inflight.get(key);
  if (pending) return pending;
  spend();

  const job = (async (): Promise<QuestionsResult> => {
    const raw = await callClaude(IntakeQuestions, QUESTIONS_SYSTEM, buildQuestionsPrompt(request), QUESTIONS_TIMEOUT_MS, 2048);
    const norm = normalizeQuestions(raw);
    const result: QuestionsResult =
      norm.questions.length >= MIN_QUESTIONS
        ? { ...norm, source: "claude" }
        : { ...normalizeQuestions(fallbackQuestions(request)), source: "fallback" };
    if (store.questions.size >= 100) store.questions.delete(store.questions.keys().next().value!);
    store.questions.set(key, result);
    return result;
  })();
  store.inflight.set(key, job);
  try {
    return await job;
  } finally {
    store.inflight.delete(key);
  }
}

// ------------------------------------------------------------------ 2. plan

const Questions = z.array(IntakeQuestion).min(1).max(MAX_QUESTIONS);
const Answers = z.array(AnswerInput).max(MAX_QUESTIONS);

export async function makePlan(input: Record<string, unknown>): Promise<CoursePlan> {
  const request = validateRequest(input.request);
  const parsedQ = Questions.safeParse(input.questions);
  if (!parsedQ.success) throw new CustomError("The questions aren't valid. Please start again.");
  const questions = normalizeQuestions({ title: "", questions: parsedQ.data }).questions;
  const parsedA = Answers.safeParse(input.answers);
  if (!parsedA.success) throw new CustomError("The answers aren't valid. Please try again.");
  const answered = validateAnswers(questions, parsedA.data);

  const slugs = catalog();
  let previous: CoursePlan | undefined;
  let change: string | undefined;
  if (input.change !== undefined || input.previous !== undefined) {
    change = validateChange(input.change);
    const prev = CoursePlan.safeParse(input.previous);
    if (!prev.success) throw new CustomError("The earlier plan isn't valid. Please start again.");
    previous = normalizePlan(prev.data, { slugs: slugs.map((c) => c.slug) });
    const revision = input.revision;
    if (typeof revision !== "number" || !Number.isInteger(revision) || revision < 1) throw new CustomError("Missing the change number.");
    if (revision > MAX_REVISIONS) throw new CustomError(`You can ask for up to ${MAX_REVISIONS} changes. Build this plan, or start a new one.`);
  }

  spend();
  const raw = await callClaude(CoursePlan, PLAN_SYSTEM, buildPlanPrompt({ request, answered, catalog: slugs, previous, change }), PLAN_TIMEOUT_MS, 8000);
  return normalizePlan(raw, { slugs: slugs.map((c) => c.slug) });
}

// ------------------------------------------------------------------ 3. build

/** Queues the generator for an approved plan. The plan is re-checked here: the browser isn't trusted. */
export function buildCustom(input: Record<string, unknown>): Job {
  const request = validateRequest(input.request);
  const parsed = CoursePlan.safeParse(input.plan);
  if (!parsed.success) throw new CustomError("That plan isn't valid. Please make a new one.");
  const plan = normalizePlan(parsed.data, { slugs: catalog().map((c) => c.slug) });
  if (queueDepth() >= MAX_QUEUED) throw new CustomError("Several courses are being built right now. Try again in a few minutes.", 429);

  const slug = uniqueSlug(slugify(plan.outline.title));
  const dir = path.join(os.tmpdir(), "learn-anything-plans");
  fs.mkdirSync(dir, { recursive: true });
  const planFile = path.join(dir, `${randomUUID()}.json`);
  fs.writeFileSync(planFile, JSON.stringify({ request, brief: plan.brief, outline: { ...plan.outline, slug } }));
  return enqueue({ topic: plan.outline.title, level: plan.brief.level, slug, planFile });
}
