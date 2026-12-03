/**
 * Generate a full interactive course with Claude.
 *
 *   npm run gen -- "Probability basics" [--level beginner] [--units 4] [--lessons 3] [--lang en] [--slug name]
 *
 * Pass 1: syllabus outline (units → lessons with objectives)
 * Pass 2: steps for each lesson (in parallel, limited concurrency)
 * Pass 3: answer check — Claude re-solves every question; disagreements are flagged for review
 *
 * Output: content/courses/<slug>/course.json (+ review.json listing any flagged questions)
 *
 * Providers (--provider):
 *   cli  - the installed Claude Code CLI (`claude -p`), using your Claude Code sign-in. No API key.
 *   api  - the Claude API via @anthropic-ai/sdk (ANTHROPIC_API_KEY).
 *   auto - cli if `claude` is installed, otherwise api (default).
 * --model: a CLI alias (opus, sonnet) for cli, or a model id (claude-opus-5-5) for api.
 */
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { ProviderError, pickProvider } from "../src/lib/providers";
import { Course, LessonSteps, SyllabusOutline, lintCourse, type Lesson, type Step } from "../src/lib/schema";

const CONCURRENCY = 4;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    level: { type: "string", default: "beginner" },
    units: { type: "string", default: "4" },
    lessons: { type: "string", default: "3" },
    lang: { type: "string", default: "en" },
    slug: { type: "string" },
    provider: { type: "string", default: "auto" },
    model: { type: "string" },
  },
});

const topic = positionals.join(" ").trim();
if (!topic) {
  console.error('Usage: npm run gen -- "<topic>" [--level beginner|intermediate|advanced] [--units 4] [--lessons 3] [--lang en]');
  process.exit(1);
}

const provider = (() => {
  try {
    return pickProvider(values.provider!, values.model);
  } catch (err) {
    console.error(`✗ ${err instanceof Error ? err.message : err}`);
    process.exit(1);
  }
})();

const SYSTEM = `You are an expert curriculum designer who builds interactive, learn-by-doing courses (in the spirit of Brilliant.org) that anyone, anywhere can follow.

Principles:
- Build intuition first, then formalism. Use concrete, everyday, culturally neutral examples.
- Each lesson teaches ONE idea. Each lesson builds only on earlier lessons.
- Short steps: an "explain" step is 2-5 sentences. Never lecture for more than two explain steps in a row.
- Learning happens by answering: alternate explain and question steps; about 60% of steps should be questions.
- Questions must be unambiguous with exactly one correct answer, and check understanding rather than recall of wording.
- Wrong MCQ choices should reflect real misconceptions; feedback explains the misconception kindly.
- Use plain, simple language suitable for non-native speakers. Write math in LaTeX between $...$.`;

function ask<T extends z.ZodType>(schema: T, prompt: string, maxTokens = 16000): Promise<z.infer<T>> {
  return provider.generate({ schema, system: SYSTEM, prompt, maxTokens });
}

async function pool<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}

const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-");

async function main() {
  const slug = values.slug ?? slugify(topic);
  console.log(`\n📚 Generating "${topic}" (${values.level}, ${values.lang}) → content/courses/${slug}`);
  console.log(`   via ${provider.name === "cli" ? "Claude Code CLI" : "Claude API"}, model ${provider.model}\n`);

  // Pass 1 — syllabus
  console.log("1/3  Designing syllabus…");
  const outline = await ask(
    SyllabusOutline,
    `Design a ${values.level} course on: "${topic}".
Language for all learner-facing text: ${values.lang}.
Make ${values.units} units with about ${values.lessons} lessons each, in a logical order from zero to competent.
Set slug to "${slug}", level to "${values.level}", language to "${values.lang}".
Lesson ids are kebab-case and unique across the course. estMinutes is 3-8.`,
  );
  outline.units.forEach((u, i) => console.log(`     Unit ${i + 1}: ${u.title} (${u.lessons.map((l) => l.title).join(" · ")})`));

  // Pass 2 — lessons
  const flat = outline.units.flatMap((u) => u.lessons.map((l) => ({ unit: u.title, lesson: l })));
  const syllabusText = outline.units
    .map((u, i) => `Unit ${i + 1}: ${u.title}\n${u.lessons.map((l) => `  - [${l.id}] ${l.title}: ${l.objective}`).join("\n")}`)
    .join("\n");
  console.log(`\n2/3  Writing ${flat.length} lessons…`);
  let done = 0;
  const lessonSteps = await pool(flat, CONCURRENCY, async ({ unit, lesson }) => {
    const { steps } = await ask(
      LessonSteps,
      `Course: "${outline.title}" (${outline.level}, language: ${outline.language}).
Full syllabus, for context (only build on earlier lessons):
${syllabusText}

Write the steps for lesson [${lesson.id}] "${lesson.title}" in unit "${unit}".
Objective: ${lesson.objective}

Requirements:
- 7-12 steps. Start with a hook question or a short concrete scenario, end with a question that applies the idea.
- Mix question kinds: mcq, numeric, fill, order (use the kinds that fit the topic).
- mcq: 3-4 choices, feedback has exactly one entry per choice, correctIndex is 0-based.
- numeric: set tolerance appropriately (0 for integers; e.g. 0.01 for decimals).
- fill: list every reasonable spelling or synonym in acceptedAnswers.
- order: give items in the CORRECT order (the app shuffles them). Exactly ONE order must be valid: each item must need the
  result of the item before it (a chain), so no two items could swap. Skip order questions for steps that could run in parallel.`,
    );
    console.log(`     ✓ ${lesson.title} (${steps.length} steps) [${++done}/${flat.length}]`);
    return steps;
  });

  const course: Course = Course.parse({
    ...outline,
    units: outline.units.map((u) => ({
      ...u,
      lessons: u.lessons.map((l) => ({ ...l, steps: lessonSteps[flat.findIndex((f) => f.lesson.id === l.id)] })),
    })),
  });

  // Pass 3 — answer check
  console.log("\n3/3  Checking answers…");
  const flagged = await verify(course);

  const problems = lintCourse(course);
  const outDir = path.join(process.env.COURSES_DIR || path.join(process.cwd(), "content", "courses"), slug);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "course.json"), JSON.stringify(course, null, 2) + "\n");
  const reviewFile = path.join(outDir, "review.json");
  if (flagged.length || problems.length) {
    fs.writeFileSync(reviewFile, JSON.stringify({ lint: problems, flagged }, null, 2) + "\n");
  } else if (fs.existsSync(reviewFile)) {
    fs.rmSync(reviewFile);
  }

  console.log(`\n✅ Wrote ${path.relative(process.cwd(), outDir) || outDir}/course.json`);
  if (problems.length) console.log(`⚠️  ${problems.length} lint problem(s):\n   ${problems.join("\n   ")}`);
  if (flagged.length) {
    console.log(`⚠️  ${flagged.length} question(s) need review (see ${path.relative(process.cwd(), reviewFile) || reviewFile}):`);
    flagged.forEach((f) => console.log(`   - ${f.lessonId} step ${f.step}: ${f.reason}`));
  }
  if (!problems.length && !flagged.length) console.log("   All answers verified. Run `npm run dev` to try it.");
}

const Verdicts = z.object({
  verdicts: z.array(
    z.object({
      ref: z.string().describe("The question ref exactly as given, e.g. lesson-id#3"),
      agrees: z.boolean().describe("true if the stored answer is correct and the question is unambiguous"),
      reason: z.string().describe("If agrees is false: what is wrong and the fix. Otherwise empty."),
    }),
  ),
});

function describeAnswer(s: Step): string {
  switch (s.kind) {
    case "mcq": return `choices: ${s.choices.map((c, i) => `(${i}) ${c}`).join(" | ")}\nstored answer: (${s.correctIndex}) ${s.choices[s.correctIndex]}`;
    case "numeric": return `stored answer: ${s.answer}${s.unit ? " " + s.unit : ""} (tolerance ${s.tolerance})`;
    case "fill": return `accepted answers: ${s.acceptedAnswers.join(", ")}`;
    case "order": return `stored correct order: ${s.items.join(" → ")}`;
    default: return "";
  }
}

async function verify(course: Course) {
  const lessons: Lesson[] = course.units.flatMap((u) => u.lessons);
  const results = await pool(lessons, CONCURRENCY, async (lesson) => {
    const questions = lesson.steps
      .map((s, i) => ({ s, i }))
      .filter(({ s }) => s.kind !== "explain")
      .map(({ s, i }) => `### ref: ${lesson.id}#${i + 1}\n${"prompt" in s ? s.prompt : ""}\n${describeAnswer(s)}`);
    if (!questions.length) return [];
    const { verdicts } = await ask(
      Verdicts,
      `Independently solve each question below, then judge whether the stored answer is correct and the question is unambiguous (only one defensible answer).
Context: lesson "${lesson.title}" of the course "${course.title}". Earlier steps in the lesson teach the concept.

${questions.join("\n\n")}`,
      8000,
    );
    return verdicts
      .filter((v) => !v.agrees)
      .map((v) => ({ lessonId: lesson.id, step: Number(v.ref.split("#")[1]), reason: v.reason }));
  });
  return results.flat();
}

main()
  .then(() => {
    const cost = (provider as { totalCost?: number }).totalCost;
    if (cost) console.log(`   (Claude Code reported $${cost.toFixed(2)} at list price; actual billing follows your Claude Code plan.)`);
  })
  .catch((err) => {
    console.error("\n✗", err instanceof ProviderError || err instanceof Error ? err.message : err);
    process.exit(1);
  });
