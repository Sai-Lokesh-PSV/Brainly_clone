"use client";

import { forwardRef } from "react";
import { MAX_REQUEST, MIN_REQUEST } from "@/lib/custom-core";
import { Button } from "../ui/Button";
import { Chip } from "../ui/Chip";

const EXAMPLES = [
  "Python to automate my Excel reports at work",
  "Spanish for a two-week trip to Mexico",
  "How the stock market works, from zero",
  "Basic first aid for my family",
];

export const DescribeStep = forwardRef<HTMLHeadingElement, {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  busy: boolean;
}>(function DescribeStep({ value, onChange, onSubmit, busy }, headingRef) {
  const length = value.trim().length;
  const ready = length >= MIN_REQUEST && !busy;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onSubmit();
      }}
    >
      <h2 ref={headingRef} tabIndex={-1} className="font-display text-[30px] leading-tight font-normal tracking-[-0.02em] outline-none sm:text-[36px]">
        <label htmlFor="describe">What do you want to learn, and why?</label>
      </h2>
      <p className="mt-2 text-muted">The more you tell us, the better the course fits you. We&apos;ll ask a few short questions next.</p>
      <textarea
        id="describe"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={MAX_REQUEST}
        rows={4}
        disabled={busy}
        placeholder="For example: I do the monthly reports at my job and want to stop copying numbers by hand."
        className="mt-5 w-full resize-y rounded-[10px] border-[1.5px] border-line bg-surface px-[18px] py-3.5 text-lg leading-relaxed outline-none placeholder:text-base placeholder:text-muted focus:border-accent disabled:opacity-70"
      />
      <div className="mt-1.5 flex justify-between font-mono text-xs text-muted">
        <span>{length > 0 && length < MIN_REQUEST ? `A bit more (at least ${MIN_REQUEST} characters)` : ""}</span>
        <span>
          {value.length} / {MAX_REQUEST}
        </span>
      </div>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Examples">
        {EXAMPLES.map((e) => (
          <Chip key={e} onClick={() => onChange(e)} disabled={busy}>
            {e}
          </Chip>
        ))}
      </div>
      <div className="mt-7 flex items-center gap-4">
        <Button type="submit" disabled={!ready}>
          {busy ? "Thinking…" : "Continue →"}
        </Button>
        {busy && (
          <p role="status" className="text-sm text-muted">
            Choosing the right questions for you…
          </p>
        )}
      </div>
    </form>
  );
});
