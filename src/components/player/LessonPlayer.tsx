"use client";

import Link from "next/link";
import { useState } from "react";
import type { Lesson } from "@/lib/schema";
import { markCompleted } from "@/lib/progress";
import { Markdown } from "../Markdown";
import { FillStepView, McqStepView, NumericStepView, OrderStepView, type Status } from "./steps";

type Props = { courseSlug: string; courseTitle: string; lesson: Lesson; nextLessonId?: string };

/** Shows one step at a time: explain → question → feedback → continue. */
export function LessonPlayer({ courseSlug, courseTitle, lesson, nextLessonId }: Props) {
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState<Status>("idle");
  const [feedback, setFeedback] = useState<string | undefined>();
  const [attempt, setAttempt] = useState(0);
  const [firstTryCorrect, setFirstTryCorrect] = useState(0);
  const [wrongThisStep, setWrongThisStep] = useState(false);
  const [finished, setFinished] = useState(false);

  const steps = lesson.steps;
  const step = steps[index];
  const questionCount = steps.filter((s) => s.kind !== "explain").length;
  const isQuestion = step.kind !== "explain";
  const canContinue = !isQuestion || status === "correct" || status === "revealed";

  const onCheck = (correct: boolean, fb?: string) => {
    setFeedback(fb);
    if (correct) {
      setStatus("correct");
      if (!wrongThisStep) setFirstTryCorrect((n) => n + 1);
    } else {
      setStatus("wrong");
      setWrongThisStep(true);
    }
  };

  const next = () => {
    if (index + 1 >= steps.length) {
      markCompleted(courseSlug, lesson.id);
      setFinished(true);
      return;
    }
    setIndex(index + 1);
    setStatus("idle");
    setFeedback(undefined);
    setWrongThisStep(false);
    setAttempt(0);
  };

  const retry = () => {
    setStatus("idle");
    setFeedback(undefined);
    setAttempt((a) => a + 1); // remounts the step so the input resets
  };

  const progressPct = Math.round(((finished ? steps.length : index) / steps.length) * 100);
  const stepKey = `${lesson.id}:${index}:${attempt}`;

  return (
    <div className="flex min-h-[70vh] flex-col">
      <div className="flex items-center gap-3">
        <Link href={`/courses/${courseSlug}/`} aria-label={`Back to ${courseTitle}`} className="text-xl text-muted hover:text-ink">
          ✕
        </Link>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-accent transition-all duration-300" style={{ width: `${progressPct}%` }} />
        </div>
      </div>

      {finished ? (
        <div className="mt-16 text-center">
          <p className="text-5xl" aria-hidden>🎉</p>
          <h1 className="mt-4 text-2xl font-bold">Lesson complete!</h1>
          <p className="mt-2 text-muted">
            {lesson.title} · {firstTryCorrect}/{questionCount} right on the first try
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            {nextLessonId && (
              <Link href={`/courses/${courseSlug}/${nextLessonId}/`} className="rounded-xl bg-accent px-6 py-3 font-semibold text-accent-ink">
                Next lesson →
              </Link>
            )}
            <Link href={`/courses/${courseSlug}/`} className="rounded-xl border-2 border-line px-6 py-3 font-semibold">
              Back to course
            </Link>
          </div>
        </div>
      ) : (
        <>
          <p className="mt-6 text-xs font-semibold uppercase tracking-wider text-muted">
            {lesson.title} · Step {index + 1} of {steps.length}
          </p>
          <div className="mt-3 flex-1 text-lg" key={stepKey}>
            {step.kind === "explain" && <Markdown>{step.markdown}</Markdown>}
            {step.kind === "mcq" && <McqStepView step={step} stepKey={stepKey} status={status} onCheck={onCheck} />}
            {step.kind === "numeric" && <NumericStepView step={step} stepKey={stepKey} status={status} onCheck={onCheck} />}
            {step.kind === "fill" && <FillStepView step={step} stepKey={stepKey} status={status} onCheck={onCheck} />}
            {step.kind === "order" && <OrderStepView step={step} stepKey={stepKey} status={status} onCheck={onCheck} />}
          </div>

          {isQuestion && status !== "idle" && (
            <div
              role="status"
              className={`mt-6 rounded-xl border-2 p-4 ${status === "wrong" ? "border-bad bg-bad-bg" : "border-good bg-good-bg"}`}
            >
              <p className={`font-semibold ${status === "wrong" ? "text-bad" : "text-good"}`}>
                {status === "correct" ? "Correct!" : status === "wrong" ? "Not quite." : "Here's the answer"}
              </p>
              {feedback && <Markdown>{feedback}</Markdown>}
              {status !== "wrong" && <Markdown>{step.explanation}</Markdown>}
              {status === "wrong" && (
                <div className="mt-3 flex gap-3">
                  <button onClick={retry} className="rounded-lg bg-accent px-4 py-2 font-semibold text-accent-ink">Try again</button>
                  <button onClick={() => setStatus("revealed")} className="rounded-lg border-2 border-line bg-surface px-4 py-2 font-semibold">
                    Show answer
                  </button>
                </div>
              )}
            </div>
          )}

          {canContinue && (
            <button
              onClick={next}
              autoFocus
              className="mt-6 w-full rounded-xl bg-accent px-5 py-3 font-semibold text-accent-ink sm:ml-auto sm:w-auto"
            >
              {index + 1 >= steps.length ? "Finish" : "Continue"}
            </button>
          )}
        </>
      )}
    </div>
  );
}
