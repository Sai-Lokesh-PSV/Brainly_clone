"use client";

import { useState } from "react";
import type { Step } from "@/lib/schema";
import { checkFill, checkMcq, checkNumeric, checkOrder, seededShuffle } from "@/lib/grading";
import { Markdown } from "../Markdown";

export type Status = "idle" | "correct" | "wrong" | "revealed";

type QuestionProps<S> = {
  step: S;
  stepKey: string;
  status: Status;
  /** Called on "Check". `feedback` is optional per-answer feedback text. */
  onCheck: (correct: boolean, feedback?: string) => void;
};

const inputCls =
  "w-full rounded-xl border-2 border-line bg-surface px-4 py-3 text-lg outline-none focus:border-accent disabled:opacity-70";

function CheckButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="submit"
      disabled={disabled}
      onClick={onClick}
      className="mt-4 w-full rounded-xl bg-accent px-5 py-3 font-semibold text-accent-ink transition disabled:opacity-40 sm:w-auto"
    >
      Check
    </button>
  );
}

export function McqStepView({ step, status, onCheck }: QuestionProps<Extract<Step, { kind: "mcq" }>>) {
  const [selected, setSelected] = useState<number | null>(null);
  const locked = status === "correct" || status === "revealed";
  return (
    <form onSubmit={(e) => e.preventDefault()}>
      <Markdown>{step.prompt}</Markdown>
      <div role="radiogroup" className="mt-4 space-y-2">
        {step.choices.map((choice, i) => {
          const isSel = selected === i;
          const showRight = locked && i === step.correctIndex;
          const showWrong = status === "wrong" && isSel;
          return (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={isSel}
              disabled={locked}
              onClick={() => setSelected(i)}
              className={`block w-full rounded-xl border-2 px-4 py-3 text-left transition ${
                showRight
                  ? "border-good bg-good-bg"
                  : showWrong
                    ? "border-bad bg-bad-bg"
                    : isSel
                      ? "border-accent"
                      : "border-line bg-surface hover:border-muted"
              }`}
            >
              <Markdown>{choice}</Markdown>
            </button>
          );
        })}
      </div>
      {!locked && (
        <CheckButton
          disabled={selected === null}
          onClick={() => selected !== null && onCheck(checkMcq(selected, step.correctIndex), step.feedback[selected])}
        />
      )}
    </form>
  );
}

export function NumericStepView({ step, status, onCheck }: QuestionProps<Extract<Step, { kind: "numeric" }>>) {
  const [value, setValue] = useState("");
  const locked = status === "correct" || status === "revealed";
  return (
    <form onSubmit={(e) => e.preventDefault()}>
      <Markdown>{step.prompt}</Markdown>
      <div className="mt-4 flex items-center gap-2">
        <input
          inputMode="decimal"
          aria-label="Your answer"
          className={inputCls}
          value={locked && status === "revealed" ? String(step.answer) : value}
          disabled={locked}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Type a number (fractions like 1/4 work)"
        />
        {step.unit && <span className="text-muted">{step.unit}</span>}
      </div>
      {!locked && <CheckButton disabled={!value.trim()} onClick={() => onCheck(checkNumeric(value, step.answer, step.tolerance))} />}
    </form>
  );
}

export function FillStepView({ step, status, onCheck }: QuestionProps<Extract<Step, { kind: "fill" }>>) {
  const [value, setValue] = useState("");
  const locked = status === "correct" || status === "revealed";
  return (
    <form onSubmit={(e) => e.preventDefault()}>
      <Markdown>{step.prompt}</Markdown>
      <input
        aria-label="Your answer"
        className={`${inputCls} mt-4`}
        value={status === "revealed" ? step.acceptedAnswers[0] : value}
        disabled={locked}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Type your answer"
      />
      {!locked && <CheckButton disabled={!value.trim()} onClick={() => onCheck(checkFill(value, step.acceptedAnswers))} />}
    </form>
  );
}

export function OrderStepView({ step, stepKey, status, onCheck }: QuestionProps<Extract<Step, { kind: "order" }>>) {
  const [order, setOrder] = useState(() => seededShuffle(step.items.length, stepKey));
  const locked = status === "correct" || status === "revealed";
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
      <Markdown>{step.prompt}</Markdown>
      <ol className="mt-4 space-y-2">
        {shown.map((itemIdx, pos) => (
          <li key={itemIdx} className="flex items-center gap-2 rounded-xl border-2 border-line bg-surface px-3 py-2">
            <span className="w-6 text-sm text-muted">{pos + 1}.</span>
            <span className="flex-1">{step.items[itemIdx]}</span>
            {!locked && (
              <span className="flex gap-1">
                <button type="button" aria-label="Move up" onClick={() => move(pos, -1)} disabled={pos === 0}
                  className="rounded-lg border border-line px-2 py-1 disabled:opacity-30">↑</button>
                <button type="button" aria-label="Move down" onClick={() => move(pos, 1)} disabled={pos === shown.length - 1}
                  className="rounded-lg border border-line px-2 py-1 disabled:opacity-30">↓</button>
              </span>
            )}
          </li>
        ))}
      </ol>
      {!locked && <CheckButton disabled={false} onClick={() => onCheck(checkOrder(order))} />}
    </form>
  );
}
