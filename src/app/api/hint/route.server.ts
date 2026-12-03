import { NextResponse } from "next/server";
import { HintError, getHint } from "@/lib/hints";
import { MAX_ANSWER_CHARS, fallbackHint, type QuestionStep } from "@/lib/hint-core";
import { findLesson, loadCourse } from "@/lib/content";

export const dynamic = "force-dynamic";

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** POST { courseSlug, lessonId, stepIndex, answer } → { hint, source } */
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const { courseSlug, lessonId, stepIndex, answer } = (body ?? {}) as Record<string, unknown>;
  if (typeof courseSlug !== "string" || !ID.test(courseSlug) || courseSlug.length > 100) return bad("Unknown course.");
  if (typeof lessonId !== "string" || !ID.test(lessonId) || lessonId.length > 100) return bad("Unknown lesson.");
  if (typeof stepIndex !== "number" || !Number.isInteger(stepIndex) || stepIndex < 0 || stepIndex > 200) return bad("Unknown step.");
  if (typeof answer !== "string" || !answer.trim()) return bad("Send the answer you tried.");
  if (answer.length > MAX_ANSWER_CHARS) return bad(`Answers can be at most ${MAX_ANSWER_CHARS} characters.`);

  try {
    return NextResponse.json(await getHint({ courseSlug, lessonId, stepIndex, answer: answer.trim() }));
  } catch (err) {
    if (err instanceof HintError) return NextResponse.json({ error: err.message }, { status: err.status });
    // Claude unavailable: still help the learner with a generic hint for this kind of question.
    console.error("hint failed:", err instanceof Error ? err.message : err);
    const step = findLesson(loadCourse(courseSlug)!, lessonId)!.lesson.steps[stepIndex] as QuestionStep;
    return NextResponse.json({ hint: fallbackHint(step), source: "fallback" });
  }
}

function bad(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}
