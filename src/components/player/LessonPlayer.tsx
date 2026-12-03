"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { categoryKey } from "@/lib/categories";
import type { Category, Lesson } from "@/lib/schema";
import { getCompleted, markCompleted } from "@/lib/progress";
import type { CourseLink } from "@/lib/content";
import { Markdown } from "../Markdown";
import { Button, buttonClass } from "../ui/Button";
import { Eyebrow } from "../ui/Eyebrow";
import { SegmentedProgress } from "./SegmentedProgress";
import { CategoryGlyph } from "../ui/CategoryGlyph";
import { CloseIcon, StatusIcon } from "../ui/icons";
import { HintButton, HintResult, useHint } from "./HintBox";
import { FillStepView, McqStepView, NumericStepView, OrderStepView, type Status } from "./steps";

type Props = {
  courseSlug: string;
  courseTitle: string;
  category: Category;
  lesson: Lesson;
  nextLessonId?: string;
  /** 1-based position of this lesson in the course, and the course's lesson count. */
  position: number;
  total: number;
  /** Every lesson id in the course, to tell when the whole course is done. */
  lessonIds: string[];
  /** Courses to suggest when this is the course's last lesson. */
  upNext: CourseLink[];
};

/** Shows one step at a time: explain → question → feedback → continue. */
export function LessonPlayer({ courseSlug, courseTitle, category, lesson, nextLessonId, position, total, lessonIds, upNext }: Props) {
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState<Status>("idle");
  const [feedback, setFeedback] = useState<string | undefined>();
  const [lastAnswer, setLastAnswer] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [firstTryCorrect, setFirstTryCorrect] = useState(0);
  const [wrongThisStep, setWrongThisStep] = useState(false);
  const [finished, setFinished] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const startedAt = useRef(0);
  const [minutes, setMinutes] = useState(0);
  useEffect(() => {
    startedAt.current = Date.now();
  }, []);

  const steps = lesson.steps;
  const step = steps[index];
  const questionCount = steps.filter((s) => s.kind !== "explain").length;
  const isQuestion = step.kind !== "explain";
  const canContinue = !isQuestion || status === "correct" || status === "revealed";

  const onCheck = (correct: boolean, fb: string | undefined, answer: string) => {
    setFeedback(fb);
    setLastAnswer(answer);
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
      const done = new Set(getCompleted(courseSlug));
      setRemaining(lessonIds.filter((id) => !done.has(id)).length);
      setMinutes(Math.max(1, Math.round((Date.now() - startedAt.current) / 60000)));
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

  const courseDone = finished && !nextLessonId && remaining === 0;
  const stepKey = `${lesson.id}:${index}:${attempt}`;

  const tone = status === "correct" ? "good" : status === "wrong" ? "bad" : "reveal";
  const kindLabel = step.kind === "explain" ? "Read" : "Question";

  return (
    <div data-cat={categoryKey(category)} className="flex min-h-screen flex-col">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-[760px] items-center gap-5 px-5 py-[18px] sm:px-8">
          <Link
            href={`/courses/${courseSlug}/`}
            aria-label={`Back to ${courseTitle}`}
            className="flex h-[34px] w-[34px] flex-none items-center justify-center rounded-full border border-line text-muted transition hover:border-ink hover:text-ink"
          >
            <CloseIcon />
          </Link>
          <div className="flex-1">
            <SegmentedProgress current={index} total={steps.length} finished={finished} />
          </div>
          <Eyebrow className="flex-none">{finished ? "Done" : `Step ${index + 1} of ${steps.length}`}</Eyebrow>
        </div>
      </header>

      {finished ? (
        <main className="mx-auto w-full max-w-[620px] px-5 py-16 text-center sm:px-8 sm:py-[88px]">
          <div className="anim-pop mx-auto flex h-[84px] w-[84px] items-center justify-center rounded-full border-2 border-good bg-good-soft text-good">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path className="anim-draw" d="M5 12.5l4.5 4.5L19 7" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div className="anim-rise mt-7" style={{ animationDelay: "120ms" }}>
            <Eyebrow>
              Lesson {position} of {total} · {courseTitle}
            </Eyebrow>
          </div>
          <h1 className="anim-rise mt-3.5 font-display text-[44px] leading-[1.05] font-normal tracking-[-0.025em] sm:text-[52px]" style={{ animationDelay: "200ms" }}>
            {courseDone ? "Course" : "Lesson"} <em className="mark-hl">complete.</em>
          </h1>
          <p className="mt-4 text-lg text-muted">
            {courseDone ? `You finished every lesson in ${courseTitle}.` : lesson.title}
            {!nextLessonId && !courseDone && remaining > 0 && (
              <> {remaining} {remaining === 1 ? "lesson is" : "lessons are"} still open in this course.</>
            )}
          </p>
          <dl className="mx-auto mt-9 grid max-w-[480px] grid-cols-3 divide-x divide-line rounded-2xl border border-line bg-surface">
            {[
              [`${firstTryCorrect}/${questionCount}`, "First try"],
              [String(steps.length), "Steps"],
              [`${minutes}m`, "Time"],
            ].map(([value, label], i) => (
              <div key={label} className="anim-rise flex flex-col-reverse p-[18px]" style={{ animationDelay: `${320 + i * 90}ms` }}>
                <dt>
                  <Eyebrow>{label}</Eyebrow>
                </dt>
                <dd className="font-display text-[34px] leading-tight">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
            {nextLessonId && (
              <Link href={`/courses/${courseSlug}/${nextLessonId}/`} className={buttonClass()}>
                Next lesson →
              </Link>
            )}
            {!nextLessonId &&
              upNext.map((c, i) => (
                <Link key={c.slug} href={`/courses/${c.slug}/`} className={buttonClass(i === 0 ? "primary" : "secondary")}>
                  Up next: {c.title} →
                </Link>
              ))}
            <Link
              href={`/courses/${courseSlug}/`}
              className={buttonClass(nextLessonId || upNext.length ? "secondary" : "primary")}
            >
              Back to course
            </Link>
          </div>
        </main>
      ) : (
        <main className="mx-auto flex w-full max-w-[760px] flex-1 flex-col px-5 pt-12 pb-16 sm:px-8 sm:pt-14">
          <p className="flex items-center gap-2 font-mono text-xs tracking-[0.08em] text-cat uppercase">
            <CategoryGlyph category={category} size={15} strokeWidth={2} />
            <span>
              {lesson.title} · {kindLabel}
            </span>
          </p>
          <div className="anim-step mt-3.5 flex-1 sm:flex-none" key={`${lesson.id}:${index}`}>
           <div key={stepKey}>
            {step.kind === "explain" && (
              <div className="relative rounded-2xl border border-line bg-surface py-7 pr-6 pl-7 text-lg leading-relaxed sm:py-9 sm:pr-9 sm:pl-10 sm:text-[22px] sm:leading-[1.6]">
                <span aria-hidden className="absolute top-5 bottom-5 left-0 w-1.5 rounded-r-full bg-cat" />
                <Markdown>{step.markdown}</Markdown>
              </div>
            )}
            {step.kind === "mcq" && <McqStepView step={step} stepKey={stepKey} status={status} onCheck={onCheck} />}
            {step.kind === "numeric" && <NumericStepView step={step} stepKey={stepKey} status={status} onCheck={onCheck} />}
            {step.kind === "fill" && <FillStepView step={step} stepKey={stepKey} status={status} onCheck={onCheck} />}
            {step.kind === "order" && <OrderStepView step={step} stepKey={stepKey} status={status} onCheck={onCheck} />}

            {isQuestion && status !== "idle" && (
              <div
                role="status"
                className={`mt-6 rounded-[10px] border-[1.5px] px-5 py-[18px] ${tone === "bad" ? "anim-shake" : "anim-step"} ${
                  tone === "good" ? "border-good bg-good-soft" : tone === "bad" ? "border-bad bg-bad-soft" : "border-line bg-surface"
                }`}
              >
                <p
                  className={`flex items-center gap-2 font-bold ${
                    tone === "good" ? "text-good" : tone === "bad" ? "text-bad" : "text-ink"
                  }`}
                >
                  <span className="anim-pop inline-flex">
                    <StatusIcon tone={tone} />
                  </span>
                  {status === "correct" ? "Correct!" : status === "wrong" ? "Not quite." : "Here's the answer"}
                </p>
                <div className="mt-1.5 leading-relaxed">
                  {feedback && <Markdown>{feedback}</Markdown>}
                  {status !== "wrong" && <Markdown>{step.explanation}</Markdown>}
                </div>
                {status === "wrong" && (
                  <WrongActions
                    key={stepKey}
                    courseSlug={courseSlug}
                    lessonId={lesson.id}
                    stepIndex={index}
                    answer={lastAnswer}
                    onRetry={retry}
                    onReveal={() => setStatus("revealed")}
                  />
                )}
              </div>
            )}
           </div>
          </div>

          {canContinue && (
            <div className="mt-8 flex justify-end border-t border-line pt-6">
              <Button onClick={next} autoFocus className="w-full sm:w-auto sm:min-w-40">
                {index + 1 >= steps.length ? "Finish" : "Continue"}
              </Button>
            </div>
          )}
        </main>
      )}
    </div>
  );
}

/** Actions after a wrong answer: retry, reveal, and (server mode) a tailored hint. */
function WrongActions(props: {
  courseSlug: string;
  lessonId: string;
  stepIndex: number;
  answer: string;
  onRetry: () => void;
  onReveal: () => void;
}) {
  const hint = useHint(props);
  return (
    <>
      <div className="mt-3 flex flex-wrap gap-2.5">
        <Button size="sm" onClick={props.onRetry}>
          Try again
        </Button>
        <Button size="sm" variant="secondary" onClick={props.onReveal}>
          Show answer
        </Button>
        {hint.available && <HintButton state={hint.state} onClick={hint.ask} />}
      </div>
      <HintResult state={hint.state} />
    </>
  );
}
