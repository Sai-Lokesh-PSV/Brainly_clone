"use client";

import { forwardRef, useEffect, useState } from "react";
import { MAX_TEXT_ANSWER, type IntakeQuestion } from "@/lib/custom-core";
import { choiceCls, keyCls } from "../player/steps";
import { Button } from "../ui/Button";
import { Eyebrow } from "../ui/Eyebrow";
import { SegmentedProgress } from "../player/SegmentedProgress";
import { CheckIcon } from "../ui/icons";
import { hasAnswer, type Answer } from "./types";

const letter = (i: number) => String.fromCharCode(65 + i);

function Choice({ label, mark, selected, multi, onClick }: { label: string; mark: string; selected: boolean; multi: boolean; onClick: () => void }) {
  const state = selected ? "selected" : "idle";
  return (
    <button
      type="button"
      role={multi ? "checkbox" : "radio"}
      aria-checked={selected}
      onClick={onClick}
      className={`flex w-full items-center gap-3.5 rounded-[10px] border-[1.5px] px-4 py-3.5 text-left text-lg transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${choiceCls[state]}`}
    >
      <span className={`flex h-7 w-7 flex-none items-center justify-center rounded-md border font-mono text-xs ${keyCls[state]}`} aria-hidden>
        {selected && multi ? <CheckIcon size={13} /> : mark}
      </span>
      <span className="min-w-0 flex-1">{label}</span>
    </button>
  );
}

/** One tailored question: tap options (A, B, C… also work as keys), or write your own answer. */
export const QuestionStep = forwardRef<HTMLHeadingElement, {
  question: IntakeQuestion;
  index: number;
  total: number;
  answer: Answer;
  onChange: (a: Answer) => void;
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
  isLast: boolean;
  busy: boolean;
}>(function QuestionStep({ question: q, index, total, answer, onChange, onNext, onBack, onSkip, isLast, busy }, headingRef) {
  const multi = q.kind === "multi";
  const [otherOpen, setOtherOpen] = useState(q.kind !== "text" && answer.other !== "");
  const canNext = hasAnswer(answer) && !busy;

  const pick = (option: string) => {
    if (multi) {
      const on = answer.choices.includes(option);
      onChange({ ...answer, choices: on ? answer.choices.filter((c) => c !== option) : [...answer.choices, option] });
    } else {
      // Choosing an option replaces a typed answer: a single question has one answer.
      setOtherOpen(false);
      onChange({ choices: answer.choices[0] === option ? [] : [option], other: "" });
    }
  };
  const toggleOther = () => {
    if (otherOpen) {
      setOtherOpen(false);
      onChange({ ...answer, other: "" });
    } else {
      setOtherOpen(true);
      onChange(multi ? answer : { choices: [], other: answer.other });
    }
  };

  // Letter keys pick the matching option, unless the learner is typing.
  useEffect(() => {
    if (q.kind === "text") return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || t?.closest("input, textarea, select, [contenteditable]")) return;
      const i = e.key.length === 1 ? e.key.toUpperCase().charCodeAt(0) - 65 : -1;
      if (i >= 0 && i < q.options.length) {
        e.preventDefault();
        pick(q.options[i]);
      } else if (i === q.options.length) {
        e.preventDefault();
        toggleOther();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div>
      <div className="flex items-center gap-4">
        <div className="flex-1">
          <SegmentedProgress current={index} total={total} finished={false} label="Questions answered" />
        </div>
        <Eyebrow className="flex-none">
          Question {index + 1} of {total}
        </Eyebrow>
      </div>

      <h2 ref={headingRef} tabIndex={-1} className="mt-9 font-display text-[28px] leading-snug font-normal tracking-[-0.01em] outline-none sm:text-[32px]">
        {q.prompt}
      </h2>
      {q.why && <p className="mt-2 text-muted">{q.why}</p>}

      {q.kind === "text" ? (
        <textarea
          aria-label="Your answer"
          value={answer.other}
          onChange={(e) => onChange({ choices: [], other: e.target.value })}
          maxLength={MAX_TEXT_ANSWER}
          rows={3}
          className="mt-6 w-full resize-y rounded-[10px] border-[1.5px] border-line bg-surface px-4 py-3.5 text-lg outline-none focus:border-accent"
        />
      ) : (
        <div role={multi ? "group" : "radiogroup"} aria-label={q.prompt} className="mt-6 flex flex-col gap-2.5">
          {q.options.map((o, i) => (
            <Choice key={o} label={o} mark={letter(i)} multi={multi} selected={answer.choices.includes(o)} onClick={() => pick(o)} />
          ))}
          <Choice label="Something else…" mark={letter(q.options.length)} multi={multi} selected={otherOpen} onClick={toggleOther} />
          {otherOpen && (
            <input
              autoFocus
              aria-label="Your own answer"
              value={answer.other}
              onChange={(e) => onChange({ ...answer, other: e.target.value })}
              maxLength={MAX_TEXT_ANSWER}
              placeholder="In your own words"
              className="rounded-[10px] border-[1.5px] border-line bg-surface px-4 py-3 text-lg outline-none focus:border-accent"
            />
          )}
        </div>
      )}

      <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-line pt-6">
        <Button variant="secondary" size="sm" onClick={onBack} disabled={busy}>
          ← Back
        </Button>
        <Button variant="ghost" size="sm" onClick={onSkip} disabled={busy}>
          Skip
        </Button>
        <Button className="ml-auto" onClick={onNext} disabled={!canNext}>
          {busy ? "Making your plan…" : isLast ? "Make my plan →" : "Next →"}
        </Button>
      </div>
    </div>
  );
});
