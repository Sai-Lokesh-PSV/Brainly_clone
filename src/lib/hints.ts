import "server-only";
import { loadCourse, findLesson } from "./content";
import { pickProvider, type Provider } from "./providers";
import { HINT_SYSTEM, HintReply, MAX_HINT_CHARS, buildHintPrompt, fallbackHint, leaksAnswer, type QuestionStep } from "./hint-core";
import { normalizeText } from "./grading";

/**
 * "Explain it differently" hints (server mode only). The question and its answer always come from
 * the course files, never from the request. Replies are cached, identical requests share one call,
 * and a sliding-window limit protects the owner's Claude usage.
 */

export class HintError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = Number(process.env.HINT_RATE_LIMIT ?? 30);
const MAX_CACHE = 500;
const TIMEOUT_MS = 90_000;

type Store = { cache: Map<string, string>; inflight: Map<string, Promise<HintResult>>; calls: number[]; provider?: Provider };
const g = globalThis as unknown as { __learnHints?: Store };
const store: Store = (g.__learnHints ??= { cache: new Map(), inflight: new Map(), calls: [] });

export type HintResult = { hint: string; source: "claude" | "fallback" };

function provider(): Provider {
  return (store.provider ??= pickProvider("auto", process.env.HINT_MODEL || undefined));
}

export async function getHint(req: { courseSlug: string; lessonId: string; stepIndex: number; answer: string }): Promise<HintResult> {
  const course = loadCourse(req.courseSlug);
  const found = course && findLesson(course, req.lessonId);
  if (!course || !found) throw new HintError("Lesson not found.", 404);
  const step = found.lesson.steps[req.stepIndex];
  if (!step) throw new HintError("Step not found.", 404);
  if (step.kind === "explain") throw new HintError("This step is not a question.", 400);

  const key = [course.slug, found.lesson.id, req.stepIndex, normalizeText(req.answer) || req.answer.trim()].join("|");
  const cached = store.cache.get(key);
  if (cached) return { hint: cached, source: "claude" };
  const pending = store.inflight.get(key);
  if (pending) return pending;

  const now = Date.now();
  store.calls = store.calls.filter((t) => now - t < WINDOW_MS);
  if (store.calls.length >= MAX_PER_WINDOW) throw new HintError("Lots of hints were asked for just now. Try again in a few minutes.", 429);
  store.calls.push(now);

  // What the lesson explained just before this question, for context.
  const before = found.lesson.steps.slice(0, req.stepIndex);
  const lastExplains = before.filter((s) => s.kind === "explain").slice(-2).map((s) => (s.kind === "explain" ? s.markdown : ""));

  const job = (async (): Promise<HintResult> => {
    const reply = await provider().generate({
      schema: HintReply,
      system: HINT_SYSTEM,
      prompt: buildHintPrompt({
        courseTitle: course.title,
        lessonTitle: found.lesson.title,
        objective: found.lesson.objective,
        step: step as QuestionStep,
        learnerAnswer: req.answer,
        context: lastExplains.join("\n\n"),
      }),
      maxTokens: 1024,
      timeoutMs: TIMEOUT_MS,
      attempts: 1,
    });
    const hint = reply.hint.trim().slice(0, MAX_HINT_CHARS);
    if (!hint || leaksAnswer(hint, step as QuestionStep)) return { hint: fallbackHint(step as QuestionStep), source: "fallback" };
    if (store.cache.size >= MAX_CACHE) store.cache.delete(store.cache.keys().next().value!);
    store.cache.set(key, hint);
    return { hint, source: "claude" };
  })();

  store.inflight.set(key, job);
  try {
    return await job;
  } finally {
    store.inflight.delete(key);
  }
}
