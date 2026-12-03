"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { CoursePlan, IntakeQuestion } from "@/lib/custom-core";
import { fetchServerFeatures, type ServerFeatures } from "@/lib/serverFeatures";
import { JobStatus, useJob } from "../JobProgress";
import { Button } from "../ui/Button";
import { CheckIcon } from "../ui/icons";
import { DescribeStep } from "./DescribeStep";
import { PlanPreview } from "./PlanPreview";
import { QuestionStep } from "./QuestionStep";
import { emptyDraft, loadDraft, saveDraft, toAnswerInputs, type Answer, type Draft } from "./types";

async function api<T>(route: string, body: unknown): Promise<T> {
  const res = await fetch(`/api/custom/${route}/`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : "Something went wrong. Please try again.");
  return data as T;
}

const STEPS = [
  ["describe", "Describe"],
  ["questions", "Questions"],
  ["plan", "Plan"],
  ["building", "Build"],
] as const;

const noAnswer: Answer = { choices: [], other: "" };

export function CreateFlow() {
  const [features, setFeatures] = useState<ServerFeatures | null>(null);
  const [draft, setDraftState] = useState<Draft | null>(null);
  const [busy, setBusy] = useState<"questions" | "plan" | "revise" | "build" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    fetchServerFeatures().then(setFeatures);
    setDraftState(loadDraft());
  }, []);

  const setDraft = (next: Draft | ((d: Draft) => Draft)) =>
    setDraftState((d) => {
      const value = typeof next === "function" ? next(d ?? emptyDraft()) : next;
      saveDraft(value);
      return value;
    });

  // Move focus to the new step's heading, so keyboard and screen-reader users land at its start.
  const where = draft ? `${draft.step}:${draft.index}` : "";
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    heading.current?.focus();
  }, [where]);

  const job = useJob(draft?.step === "building" ? (draft.jobId ?? null) : null, {
    onDone: () => saveDraft(null), // the next visit starts fresh; this one keeps showing the result
    onMissing: () => setDraft(emptyDraft()),
  });

  if (!features || !draft) return <p className="text-muted">Loading…</p>;
  if (!features.custom) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-6">
        <h2 className="font-display text-2xl">Custom courses need Claude</h2>
        <p className="mt-2 text-muted">
          Sign in to Claude Code (run <code className="font-mono">claude</code> once in a terminal), or set <code className="font-mono">ANTHROPIC_API_KEY</code>, then reopen the app.
        </p>
        <Link href="/" className="mt-4 inline-block text-sm text-muted underline hover:text-ink">
          ← Back to courses
        </Link>
      </div>
    );
  }

  const run = async (kind: NonNullable<typeof busy>, task: () => Promise<void>) => {
    setError(null);
    setBusy(kind);
    try {
      await task();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  const questions = draft.questions ?? [];
  const answerOf = (q: IntakeQuestion) => draft.answers[q.id] ?? noAnswer;

  const submitDescription = () =>
    run("questions", async () => {
      const r = await api<{ title: string; questions: IntakeQuestion[] }>("questions", { request: draft.request });
      setDraft({ ...emptyDraft(), step: "questions", request: draft.request.trim(), title: r.title, questions: r.questions });
    });

  const makePlan = (answers: Draft["answers"], extra: { previous?: CoursePlan; change?: string; revision?: number } = {}) =>
    run(extra.change ? "revise" : "plan", async () => {
      const r = await api<{ plan: CoursePlan }>("plan", { request: draft.request, questions, answers: toAnswerInputs(questions, answers), ...extra });
      setDraft((d) => ({ ...d, step: "plan", answers, plan: r.plan, revision: extra.revision ?? 0 }));
    });

  const goNext = (answers: Draft["answers"]) => {
    if (draft.index + 1 < questions.length) setDraft((d) => ({ ...d, answers, index: d.index + 1 }));
    else void makePlan(answers);
  };

  const build = () =>
    run("build", async () => {
      const r = await api<{ jobId: string }>("build", { request: draft.request, plan: draft.plan });
      setDraft((d) => ({ ...d, step: "building", jobId: r.jobId }));
    });

  const startOver = () => {
    setError(null);
    setDraft(emptyDraft());
  };

  return (
    <div>
      <ol className="flex items-center" aria-label="Steps">
        {STEPS.map(([id, label], i) => {
          const at = STEPS.findIndex(([s]) => s === draft.step);
          const current = id === draft.step;
          const done = i < at;
          return (
            <li key={id} aria-current={current ? "step" : undefined} className="flex items-center">
              {i > 0 && <span aria-hidden className={`mx-2 h-[2px] w-5 sm:w-10 ${done || current ? "bg-ink" : "bg-line"}`} />}
              <span
                aria-hidden
                className={`flex h-7 w-7 flex-none items-center justify-center rounded-full border-2 font-mono text-xs font-semibold ${
                  current ? "border-ink bg-ink text-on-ink" : done ? "border-good bg-good text-on-ink" : "border-line bg-surface text-muted"
                }`}
              >
                {done ? <CheckIcon size={12} /> : i + 1}
              </span>
              <span className={`ml-2 font-mono text-xs tracking-[0.08em] uppercase ${current ? "font-semibold text-ink" : "hidden text-muted sm:inline"}`}>
                <span className="sr-only">Step {i + 1}: </span>
                {label}
              </span>
            </li>
          );
        })}
      </ol>

      <div className="mt-8">
        {draft.step === "describe" && (
          <DescribeStep ref={heading} value={draft.request} onChange={(request) => setDraft((d) => ({ ...d, request }))} onSubmit={submitDescription} busy={busy === "questions"} />
        )}

        {draft.step === "questions" && questions[draft.index] && (
          <QuestionStep
            ref={heading}
            key={questions[draft.index].id}
            question={questions[draft.index]}
            index={draft.index}
            total={questions.length}
            answer={answerOf(questions[draft.index])}
            onChange={(a) => setDraft((d) => ({ ...d, answers: { ...d.answers, [questions[d.index].id]: a } }))}
            onNext={() => goNext(draft.answers)}
            onSkip={() => goNext({ ...draft.answers, [questions[draft.index].id]: noAnswer })}
            onBack={() => (draft.index === 0 ? setDraft((d) => ({ ...d, step: "describe" })) : setDraft((d) => ({ ...d, index: d.index - 1 })))}
            isLast={draft.index + 1 === questions.length}
            busy={busy === "plan"}
          />
        )}

        {draft.step === "plan" && draft.plan && (
          <PlanPreview
            ref={heading}
            plan={draft.plan}
            revision={draft.revision}
            busy={busy === "build" ? "build" : busy === "revise" ? "revise" : null}
            onBuild={build}
            onRevise={(change) => makePlan(draft.answers, { previous: draft.plan, change, revision: draft.revision + 1 })}
            onBack={() => setDraft((d) => ({ ...d, step: "questions", index: Math.max(0, questions.length - 1) }))}
          />
        )}

        {draft.step === "building" && (
          <div>
            <h2 ref={heading} tabIndex={-1} className="font-display text-[30px] leading-tight font-normal tracking-[-0.02em] outline-none sm:text-[36px]">
              Building your course
            </h2>
            <p className="mt-2 text-muted">This takes a few minutes. You can leave this page and come back; it keeps going.</p>
            <JobStatus
              job={job}
              doneResetLabel="Make another"
              onReset={() => (job?.status === "failed" ? setDraft((d) => ({ ...d, step: "plan", jobId: undefined })) : startOver())}
            />
          </div>
        )}

        {error && (
          <p role="alert" className="mt-5 rounded-[10px] border-[1.5px] border-bad bg-bad-soft px-4 py-3 text-sm">
            {error}
          </p>
        )}
      </div>

      {draft.step !== "describe" && draft.step !== "building" && (
        <div className="mt-10">
          <Button variant="ghost" size="sm" onClick={startOver}>
            Start over
          </Button>
        </div>
      )}
    </div>
  );
}
