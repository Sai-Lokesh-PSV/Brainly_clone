import type { AnswerInput, CoursePlan, IntakeQuestion } from "@/lib/custom-core";

export type Answer = { choices: string[]; other: string };

/** Everything the learner has done so far in /create, saved in the browser so they can come back to it. */
export type Draft = {
  step: "describe" | "questions" | "plan" | "building";
  request: string;
  title?: string;
  questions?: IntakeQuestion[];
  answers: Record<string, Answer>;
  index: number;
  plan?: CoursePlan;
  /** How many changes to the plan the learner has asked for. */
  revision: number;
  jobId?: string;
};

export const emptyDraft = (): Draft => ({ step: "describe", request: "", answers: {}, index: 0, revision: 0 });

export const hasAnswer = (a?: Answer) => Boolean(a && (a.choices.length > 0 || a.other.trim()));

/** The answers in the shape the API takes. Unanswered questions are left out. */
export function toAnswerInputs(questions: IntakeQuestion[], answers: Record<string, Answer>): AnswerInput[] {
  return questions.filter((q) => hasAnswer(answers[q.id])).map((q) => ({ id: q.id, choices: answers[q.id].choices, other: answers[q.id].other.trim() }));
}

const KEY = "learn-anything:create:v1";

/** Reads the saved draft. Anything unexpected (storage blocked, old or edited data) means "start fresh". */
export function loadDraft(): Draft {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyDraft();
    const d = JSON.parse(raw) as Partial<Draft>;
    const stepOk = d.step === "describe" || d.step === "questions" || d.step === "plan" || d.step === "building";
    if (!stepOk || typeof d.request !== "string" || typeof d.answers !== "object" || d.answers === null) return emptyDraft();
    if (d.step === "questions" && !Array.isArray(d.questions)) return emptyDraft();
    if (d.step === "plan" && (!d.plan || !Array.isArray(d.questions))) return emptyDraft();
    if (d.step === "building" && (typeof d.jobId !== "string" || !d.plan)) return emptyDraft();
    return { ...emptyDraft(), ...d } as Draft;
  } catch {
    return emptyDraft();
  }
}

export function saveDraft(draft: Draft | null) {
  try {
    if (draft) localStorage.setItem(KEY, JSON.stringify(draft));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage may be blocked: the flow still works, it just isn't remembered */
  }
}
