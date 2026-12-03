"use client";

import { forwardRef, useEffect, useState } from "react";
import { MAX_CHANGE, MAX_REVISIONS, planLessonCount, planMinutes, type CoursePlan } from "@/lib/custom-core";
import { categoryKey } from "@/lib/categories";
import { Button } from "../ui/Button";
import { CourseCover } from "../ui/CourseCover";
import { Eyebrow } from "../ui/Eyebrow";

/** "Your course plan": who it's for and what's in it. Approve it, or ask for a change in plain words. */
export const PlanPreview = forwardRef<HTMLHeadingElement, {
  plan: CoursePlan;
  revision: number;
  busy: "build" | "revise" | null;
  onBuild: () => void;
  onRevise: (change: string) => void;
  onBack: () => void;
}>(function PlanPreview({ plan, revision, busy, onBuild, onRevise, onBack }, headingRef) {
  const [changing, setChanging] = useState(false);
  const [change, setChange] = useState("");
  const left = MAX_REVISIONS - revision;
  // A change was applied: close the form and clear it, so the same change isn't sent twice.
  useEffect(() => {
    setChanging(false);
    setChange("");
  }, [revision]);
  const { brief, outline } = plan;
  const disabled = busy !== null;

  return (
    <div data-cat={categoryKey(outline.category)}>
      <CourseCover category={outline.category} height={104} className="mb-6 rounded-2xl border border-line" />
      <Eyebrow tone="cat">Your course plan</Eyebrow>
      <h2 ref={headingRef} tabIndex={-1} className="mt-2 font-display text-[34px] leading-[1.1] font-normal tracking-[-0.02em] outline-none sm:text-[40px]">
        {outline.title}
      </h2>
      <p className="mt-3 text-lg leading-relaxed text-muted">{outline.description}</p>
      <p className="mt-3 font-mono text-xs text-muted">
        {outline.units.length} {outline.units.length === 1 ? "unit" : "units"} · {planLessonCount(plan)} lessons · about {planMinutes(plan)} min
      </p>

      <section aria-labelledby="who" className="mt-8 rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <h3 id="who" className="font-display text-xl">
          Who it&apos;s for
        </h3>
        <p className="mt-2 leading-relaxed">{brief.summary}</p>
        <dl className="mt-4 grid gap-3.5 text-sm sm:grid-cols-2">
          {brief.goals.length > 0 && (
            <div>
              <dt className="font-mono text-xs tracking-[0.08em] text-muted uppercase">Your goals</dt>
              <dd className="mt-1">{brief.goals.join(" · ")}</dd>
            </div>
          )}
          {brief.skip.length > 0 && (
            <div>
              <dt className="font-mono text-xs tracking-[0.08em] text-muted uppercase">We&apos;ll skip</dt>
              <dd className="mt-1">{brief.skip.join(" · ")}</dd>
            </div>
          )}
          {brief.examplesFrom && (
            <div>
              <dt className="font-mono text-xs tracking-[0.08em] text-muted uppercase">Examples from</dt>
              <dd className="mt-1">{brief.examplesFrom}</dd>
            </div>
          )}
          {brief.pace && (
            <div>
              <dt className="font-mono text-xs tracking-[0.08em] text-muted uppercase">Pace</dt>
              <dd className="mt-1">{brief.pace}</dd>
            </div>
          )}
        </dl>
      </section>

      <ol className="mt-7 flex flex-col gap-6" aria-label="Units and lessons">
        {outline.units.map((u, ui) => (
          <li key={u.id}>
            <Eyebrow>Unit {String(ui + 1).padStart(2, "0")}</Eyebrow>
            <h3 className="font-display text-xl leading-snug">{u.title}</h3>
            <ul className="mt-2.5 flex flex-col gap-2">
              {u.lessons.map((l) => (
                <li key={l.id} className="flex items-baseline justify-between gap-4 rounded-[10px] border border-line bg-surface px-4 py-3">
                  <span className="min-w-0">
                    <span className="block font-semibold">{l.title}</span>
                    <span className="block text-sm text-muted">{l.objective}</span>
                  </span>
                  <span className="flex-none font-mono text-xs text-muted">{l.estMinutes} min</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>

      {changing && left > 0 && (
        <form
          className="mt-8 rounded-2xl border border-line bg-surface p-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (change.trim() && !disabled) onRevise(change.trim());
          }}
        >
          <label htmlFor="change" className="font-display text-xl">
            What would you like changed?
          </label>
          <textarea
            id="change"
            autoFocus
            value={change}
            onChange={(e) => setChange(e.target.value)}
            maxLength={MAX_CHANGE}
            rows={3}
            disabled={disabled}
            placeholder="For example: more practice and less theory, or skip the first unit."
            className="mt-3 w-full resize-y rounded-[10px] border-[1.5px] border-line bg-ground px-4 py-3 text-base outline-none placeholder:text-muted focus:border-accent"
          />
          <div className="mt-3 flex items-center gap-3">
            <Button type="submit" size="sm" disabled={disabled || !change.trim()}>
              {busy === "revise" ? "Updating…" : "Update plan"}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setChanging(false)} disabled={disabled}>
              Cancel
            </Button>
            <span className="ml-auto font-mono text-xs text-muted">
              {left} {left === 1 ? "change" : "changes"} left
            </span>
          </div>
        </form>
      )}

      <div className="mt-9 flex flex-wrap items-center gap-3 border-t border-line pt-6">
        <Button variant="secondary" size="sm" onClick={onBack} disabled={disabled}>
          ← Back to questions
        </Button>
        {!changing && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setChange("");
              setChanging(true);
            }}
            disabled={disabled || left === 0}
          >
            Change something
          </Button>
        )}
        {left === 0 && <span className="text-sm text-muted">You&apos;ve used all {MAX_REVISIONS} changes.</span>}
        <Button className="ml-auto" onClick={onBuild} disabled={disabled}>
          {busy === "build" ? "Starting…" : "Build my course"}
        </Button>
      </div>
    </div>
  );
});
