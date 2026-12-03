"use client";

import { useState } from "react";
import { useServerFeatures } from "@/lib/serverFeatures";
import { Markdown } from "../Markdown";
import { Button } from "../ui/Button";
import { Eyebrow } from "../ui/Eyebrow";
import { LightbulbIcon } from "../ui/icons";

type Props = { courseSlug: string; lessonId: string; stepIndex: number; answer: string };
type State = { kind: "idle" } | { kind: "loading" } | { kind: "done"; hint: string } | { kind: "error"; message: string };

/**
 * "Explain it differently": asks the server for a hint aimed at the learner's wrong answer.
 * Renders nothing on the static site, where there is no server.
 */
export function HintButton({ state, onClick }: { state: State; onClick: () => void }) {
  if (state.kind === "done") return null;
  return (
    <Button size="sm" variant="secondary" onClick={onClick} disabled={state.kind === "loading"} aria-busy={state.kind === "loading"}>
      <LightbulbIcon />
      {state.kind === "loading" ? "Thinking…" : "Explain it differently"}
    </Button>
  );
}

export function useHint({ courseSlug, lessonId, stepIndex, answer }: Props) {
  const { hints } = useServerFeatures();
  const [state, setState] = useState<State>({ kind: "idle" });

  const ask = async () => {
    setState({ kind: "loading" });
    try {
      const r = await fetch("/api/hint/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseSlug, lessonId, stepIndex, answer }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || typeof data.hint !== "string") throw new Error(data.error ?? "Couldn't get a hint right now.");
      setState({ kind: "done", hint: data.hint });
    } catch (err) {
      setState({ kind: "error", message: err instanceof Error ? err.message : "Couldn't get a hint right now." });
    }
  };

  return { available: hints && answer.trim() !== "", state, ask };
}

export function HintResult({ state }: { state: State }) {
  if (state.kind === "done") {
    return (
      <div className="mt-4 rounded-[10px] border border-line bg-surface px-4 py-3.5" aria-live="polite">
        <Eyebrow tone="accent" className="flex items-center gap-1.5">
          <LightbulbIcon size={13} /> Hint
        </Eyebrow>
        <div className="mt-1.5 leading-relaxed">
          <Markdown>{state.hint}</Markdown>
        </div>
      </div>
    );
  }
  if (state.kind === "error") {
    return (
      <p role="alert" className="mt-3 text-sm text-bad">
        {state.message}
      </p>
    );
  }
  return null;
}
