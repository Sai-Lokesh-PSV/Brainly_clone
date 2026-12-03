"use client";

import { useState } from "react";
import type { Step } from "@/lib/schema";
import { checkFill, checkMcq, checkNumeric, checkOrder, seededShuffle } from "@/lib/grading";
import { Markdown } from "../Markdown";
import { Button } from "../ui/Button";
import { ArrowDownIcon, ArrowUpIcon } from "../ui/icons";

export type Status = "idle" | "correct" | "wrong" | "revealed";

type QuestionProps<S> = {
  step: S;
  stepKey: string;
  status: Status;
  /** Called on "Check": whether it was right, optional per-answer feedback, and the answer as text (for hints). */
  onCheck: (correct: boolean, feedback: string | undefined, answer: string) => void;
};

const inputCls =
  "w-full rounded-[10px] border-[1.5px] border-line bg-surface px-4 py-3.5 text-lg outline-none placeholder:text-base placeholder:text-muted focus:border-accent disabled:opacity-70";

function CheckButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <Button type="submit" disabled={disabled} onClick={onClick} className="mt-6 w-full sm:w-auto sm:min-w-32">
      Check
    </Button>
  );
}

/** The question itself, set in the display face. */
export function Prompt({ children }: { children: string }) {
  return (
    <div className="font-display text-2xl leading-snug font-normal tracking-[-0.01em] sm:text-[28px] [&_p]:leading-[1.3] [&_strong]:font-semibold">
      <Markdown>{children}</Markdown>
    </div>
  );
}

type ChoiceState = "idle" | "selected" | "correct" | "wrong";
export const choiceCls: Record<ChoiceState, string> = {
  idle: "border-line bg-surface hover:border-muted",
  selected: "border-accent bg-accent-soft",
  correct: "border-good bg-good-soft",
  wrong: "border-bad bg-bad-soft",
};
export const keyCls: Record<ChoiceState, string> = {
  idle: "border-line text-muted",
  selected: "border-accent bg-accent text-on-ink",
  correct: "border-good bg-good text-on-ink",
  wrong: "border-bad bg-bad text-on-ink",
};

export function McqStepView({ step, status, onCheck }: QuestionProps<Extract<Step, { kind: "mcq" }>>) {
  const [selected, setSelected] = useState<number | null>(null);
  const locked = status === "correct" || status === "revealed";
  // Once checked, the question is frozen; "Try again" remounts it to answer afresh.
  const answered = status !== "idle";
  return (
    <form onSubmit={(e) => e.preventDefault()}>
      <Prompt>{step.prompt}</Prompt>
      <div role="radiogroup" className="mt-7 flex flex-col gap-2.5">
        {step.choices.map((choice, i) => {
          const isSel = selected === i;
          const state: ChoiceState =
            locked && i === step.correctIndex ? "correct" : status === "wrong" && isSel ? "wrong" : isSel ? "selected" : "idle";
          return (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={isSel}
              disabled={answered}
              onClick={() => setSelected(i)}
              className={`flex w-full items-center gap-3.5 rounded-[10px] border-[1.5px] px-4 py-3.5 text-left text-lg transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${choiceCls[state]}`}
            >
              <span
                className={`flex h-7 w-7 flex-none items-center justify-center rounded-md border font-mono text-xs ${keyCls[state]}`}
                aria-hidden
              >
                {String.fromCharCode(65 + i)}
              </span>
              <span className="min-w-0 flex-1">
                <Markdown>{choice}</Markdown>
              </span>
            </button>
          );
        })}
      </div>
      {!answered && (
        <CheckButton
          disabled={selected === null}
          onClick={() => selected !== null && onCheck(checkMcq(selected, step.correctIndex), step.feedback[selected], step.choices[selected])}
        />
      )}
    </form>
  );
}

export function NumericStepView({ step, status, onCheck }: QuestionProps<Extract<Step, { kind: "numeric" }>>) {
  const [value, setValue] = useState("");
  const locked = status === "correct" || status === "revealed";
  // Once checked, the question is frozen; "Try again" remounts it to answer afresh.
  const answered = status !== "idle";
  return (
    <form onSubmit={(e) => e.preventDefault()}>
      <Prompt>{step.prompt}</Prompt>
      <div className="mt-7 flex items-center gap-3">
        <input
          inputMode="decimal"
          aria-label="Your answer"
          className={inputCls}
          value={locked && status === "revealed" ? String(step.answer) : value}
          disabled={answered}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Type a number (fractions like 1/4 work)"
        />
        {step.unit && <span className="font-mono text-sm text-muted">{step.unit}</span>}
      </div>
      {!answered && <CheckButton disabled={!value.trim()} onClick={() => onCheck(checkNumeric(value, step.answer, step.tolerance), undefined, value)} />}
    </form>
  );
}

export function FillStepView({ step, status, onCheck }: QuestionProps<Extract<Step, { kind: "fill" }>>) {
  const [value, setValue] = useState("");
  const locked = status === "correct" || status === "revealed";
  // Once checked, the question is frozen; "Try again" remounts it to answer afresh.
  const answered = status !== "idle";
  return (
    <form onSubmit={(e) => e.preventDefault()}>
      <Prompt>{step.prompt}</Prompt>
      <input
        aria-label="Your answer"
        className={`${inputCls} mt-7`}
        value={status === "revealed" ? step.acceptedAnswers[0] : value}
        disabled={answered}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Type your answer"
      />
      {!answered && <CheckButton disabled={!value.trim()} onClick={() => onCheck(checkFill(value, step.acceptedAnswers), undefined, value)} />}
    </form>
  );
}

export function OrderStepView({ step, stepKey, status, onCheck }: QuestionProps<Extract<Step, { kind: "order" }>>) {
  const [order, setOrder] = useState(() => seededShuffle(step.items.length, stepKey));
  const locked = status === "correct" || status === "revealed";
  // Once checked, the question is frozen; "Try again" remounts it to answer afresh.
  const answered = status !== "idle";
  const shown = status === "revealed" ? step.items.map((_, i) => i) : order;
  const move = (pos: number, delta: number) => {
    const next = [...order];
    const target = pos + delta;
    if (target < 0 || target >= next.length) return;
    [next[pos], next[target]] = [next[target], next[pos]];
    setOrder(next);
  };
  return (
    <form onSubmit={(e) => e.preventDefault()}>
      <Prompt>{step.prompt}</Prompt>
      <ol className="mt-7 flex flex-col gap-2.5">
        {shown.map((itemIdx, pos) => (
          <li
            key={itemIdx}
            data-item={itemIdx}
            className={`flex items-center gap-3.5 rounded-[10px] border-[1.5px] px-4 py-3 ${
              locked ? "border-good bg-good-soft" : "border-line bg-surface"
            }`}
          >
            <span className="flex h-7 w-7 flex-none items-center justify-center rounded-md border border-line font-mono text-xs text-muted">
              {pos + 1}
            </span>
            {/* Code keeps its indentation on one line and scrolls inside the row on narrow screens. */}
            <span className="order-item min-w-0 flex-1 overflow-x-auto text-lg">
              <Markdown>{step.items[itemIdx]}</Markdown>
            </span>
            {!answered && (
              <span className="flex gap-1">
                <button
                  type="button"
                  aria-label="Move up"
                  onClick={() => move(pos, -1)}
                  disabled={pos === 0}
                  className="rounded-md border border-line p-2 text-muted transition hover:border-ink hover:text-ink disabled:opacity-30"
                >
                  <ArrowUpIcon />
                </button>
                <button
                  type="button"
                  aria-label="Move down"
                  onClick={() => move(pos, 1)}
                  disabled={pos === shown.length - 1}
                  className="rounded-md border border-line p-2 text-muted transition hover:border-ink hover:text-ink disabled:opacity-30"
                >
                  <ArrowDownIcon />
                </button>
              </span>
            )}
          </li>
        ))}
      </ol>
      {!answered && <CheckButton disabled={false} onClick={() => onCheck(checkOrder(order), undefined, order.map((i) => step.items[i]).join(" → "))} />}
    </form>
  );
}
