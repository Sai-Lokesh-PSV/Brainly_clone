import { z } from "zod";

/**
 * Single source of truth for course content.
 * Used by the generator (structured output from Claude), the validator, and the app.
 * Kept to features supported by structured outputs (no min/max refinements).
 */

export const ExplainStep = z.object({
  kind: z.literal("explain"),
  markdown: z.string().describe("Short explanation (2-5 sentences). Markdown; math as $...$ or $$...$$."),
});

export const McqStep = z.object({
  kind: z.literal("mcq"),
  prompt: z.string().describe("The question. Markdown allowed."),
  choices: z.array(z.string()).describe("2-5 answer choices."),
  correctIndex: z.number().int().describe("0-based index of the correct choice."),
  feedback: z.array(z.string()).describe("One short feedback line per choice, same order as choices."),
  explanation: z.string().describe("Why the correct answer is correct."),
});

export const NumericStep = z.object({
  kind: z.literal("numeric"),
  prompt: z.string(),
  answer: z.number(),
  tolerance: z.number().describe("Absolute tolerance; 0 for exact."),
  unit: z.string().optional(),
  explanation: z.string(),
});

export const FillStep = z.object({
  kind: z.literal("fill"),
  prompt: z.string().describe("Question whose answer is a short word or phrase."),
  acceptedAnswers: z.array(z.string()).describe("All acceptable answers (case-insensitive)."),
  explanation: z.string(),
});

export const OrderStep = z.object({
  kind: z.literal("order"),
  prompt: z.string(),
  items: z.array(z.string()).describe("Items listed in the CORRECT order. The app shuffles them."),
  explanation: z.string(),
});

export const Step = z.discriminatedUnion("kind", [ExplainStep, McqStep, NumericStep, FillStep, OrderStep]);

export const Lesson = z.object({
  id: z.string().describe("kebab-case id, unique within the course"),
  title: z.string(),
  objective: z.string().describe("One sentence: what the learner can do after this lesson."),
  estMinutes: z.number().int(),
  steps: z.array(Step),
});

export const Unit = z.object({
  id: z.string(),
  title: z.string(),
  summary: z.string(),
  lessons: z.array(Lesson),
});

export const Level = z.enum(["beginner", "intermediate", "advanced"]);

/** Catalog sections. Keep short: the home page groups courses by these. */
export const CATEGORIES = ["Math", "Science", "Health", "Money", "Computing", "Everyday skills", "Arts & history"] as const;
export const Category = z.enum(CATEGORIES);

/** What Claude distils from a learner's answers. Shown to them as "Who it's for", and given to every lesson. */
export const LearnerBrief = z.object({
  summary: z.string().describe("One or two sentences in the second person: who the learner is and what they want ('You…')."),
  goals: z.array(z.string()).describe("What they want to be able to do (1-4 short phrases)."),
  knows: z.array(z.string()).describe("What they already know (0-4 short phrases)."),
  skip: z.array(z.string()).describe("Topics to skip or only touch briefly because they already know them (0-4)."),
  examplesFrom: z.string().describe("The settings examples should come from, e.g. 'office work with spreadsheets'."),
  pace: z.string().describe("How much time they have and how fast to go, in a short phrase."),
  style: z.string().describe("How they like to learn, in a short phrase, e.g. 'try first, explain after'."),
  level: Level,
});

export const Course = z.object({
  slug: z.string(),
  title: z.string(),
  description: z.string(),
  level: Level,
  language: z.string().describe("BCP-47 language code, e.g. en"),
  prerequisites: z.array(z.string()),
  category: Category,
  next: z.array(z.string()).describe("Slugs of existing courses a learner should take after this one (0-2)."),
  /** Present on courses made for one learner ("Made for you"); shipped and quick-request courses don't have it. */
  personal: z.object({ request: z.string(), brief: LearnerBrief }).optional(),
  units: z.array(Unit),
});

/** Outline produced in the first generation pass (lessons without steps). */
export const LessonOutline = Lesson.omit({ steps: true });
export const SyllabusOutline = Course.omit({ units: true, personal: true }).extend({
  units: z.array(Unit.omit({ lessons: true }).extend({ lessons: z.array(LessonOutline) })),
});

export const LessonSteps = z.object({ steps: z.array(Step) });

/** New units that continue an existing course (generator --extend). */
export const ExtensionOutline = z.object({
  units: z.array(Unit.omit({ lessons: true }).extend({ lessons: z.array(LessonOutline) })),
});

export type Step = z.infer<typeof Step>;
export type Lesson = z.infer<typeof Lesson>;
export type Unit = z.infer<typeof Unit>;
export type Course = z.infer<typeof Course>;
export type SyllabusOutline = z.infer<typeof SyllabusOutline>;
export type LearnerBrief = z.infer<typeof LearnerBrief>;
export type Category = z.infer<typeof Category>;

/** Semantic checks that the type schema can't express. Returns a list of problems. */
export function lintCourse(course: Course): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const unit of course.units) {
    if (unit.lessons.length === 0) problems.push(`unit ${unit.id}: has no lessons`);
    for (const lesson of unit.lessons) {
      const where = `lesson ${lesson.id}`;
      if (ids.has(lesson.id)) problems.push(`${where}: duplicate id`);
      ids.add(lesson.id);
      if (lesson.steps.length === 0) problems.push(`${where}: has no steps`);
      if (!lesson.steps.some((s) => s.kind !== "explain")) problems.push(`${where}: has no questions`);
      lesson.steps.forEach((s, i) => {
        const at = `${where} step ${i + 1}`;
        if (s.kind === "mcq") {
          if (s.choices.length < 2) problems.push(`${at}: needs at least 2 choices`);
          if (s.correctIndex < 0 || s.correctIndex >= s.choices.length) problems.push(`${at}: correctIndex out of range`);
          if (s.feedback.length !== s.choices.length) problems.push(`${at}: feedback count != choices count`);
        }
        if (s.kind === "fill" && s.acceptedAnswers.length === 0) problems.push(`${at}: no accepted answers`);
        if (s.kind === "order" && s.items.length < 2) problems.push(`${at}: needs at least 2 items`);
        if (s.kind === "numeric" && s.tolerance < 0) problems.push(`${at}: negative tolerance`);
      });
    }
  }
  return problems;
}
