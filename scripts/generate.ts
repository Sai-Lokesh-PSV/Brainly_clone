/**
 * Generate a full interactive course with Claude.
 *
 *   npm run gen -- "Probability basics" [--level beginner] [--units 4] [--lessons 3] [--lang en] [--slug name]
 *   npm run gen -- --extend <slug> [--add-units 2] [--lessons 3]
 *   npm run gen -- --plan-file <file> [--slug name]
 *
 * --plan-file builds a custom course from an approved plan (the learner's brief and outline, written by the
 * app): the syllabus pass is skipped, so the course has exactly the units and lessons the learner approved,
 * and every lesson is written for that learner.
 *
 * --extend keeps every existing lesson (so learners' progress is kept) and adds new units that
 * continue the course; only the new lessons are written and answer-checked.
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
import { briefForLessons, CustomError, parsePlanFile, type PlanFile } from "../src/lib/custom-core";
import { CATEGORIES, Course, ExtensionOutline, LessonSteps, SyllabusOutline, lintCourse, type LearnerBrief, type Lesson, type Step } from "../src/lib/schema";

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
    extend: { type: "string" },
    "plan-file": { type: "string" },
    "add-units": { type: "string", default: "2" },
  },
});

const coursesDir = process.env.COURSES_DIR || path.join(process.cwd(), "content", "courses");
const topic = positionals.join(" ").trim();
if (!topic && !values.extend && !values["plan-file"]) {
  console.error('Usage: npm run gen -- "<topic>" [--level beginner|intermediate|advanced] [--units 4] [--lessons 3] [--lang en]');
  console.error("       npm run gen -- --extend <slug> [--add-units 2] [--lessons 3]");
  console.error("       npm run gen -- --plan-file <file> [--slug name]");
  process.exit(1);
}
const planFile: PlanFile | undefined = (() => {
  if (!values["plan-file"]) return undefined;
  try {
    return parsePlanFile(JSON.parse(fs.readFileSync(values["plan-file"], "utf8")));
  } catch (err) {
    console.error(`✗ ${err instanceof CustomError ? err.message : `Can't read the plan file: ${err instanceof Error ? err.message : err}`}`);
    process.exit(1);
  }
})();
const existing = values.extend ? readCourse(values.extend) : undefined;
if (values.extend && !existing) {
  console.error(`✗ No course "${values.extend}" in ${path.relative(process.cwd(), coursesDir) || coursesDir}.`);
  process.exit(1);
}

function readCourse(slug: string): Course | undefined {
  const file = path.join(coursesDir, slug, "course.json");
  return fs.existsSync(file) ? Course.parse(JSON.parse(fs.readFileSync(file, "utf8"))) : undefined;
}

/** Other courses in the catalog, so the syllabus can link to real ones. */
function catalog(except: string): { slug: string; title: string }[] {
  if (!fs.existsSync(coursesDir)) return [];
  return fs
    .readdirSync(coursesDir)
    .filter((d) => d !== except)
    .map((d) => readCourse(d))
    .filter((c): c is Course => Boolean(c))
    .filter((c) => !c.personal)
    .map((c) => ({ slug: c.slug, title: c.title }));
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

function outlineText(units: { title: string; lessons: { id: string; title: string; objective: string }[] }[]): string {
  return units.map((u, i) => `Unit ${i + 1}: ${u.title}\n${u.lessons.map((l) => `  - [${l.id}] ${l.title}: ${l.objective}`).join("\n")}`).join("\n");
}

/** Pass 2: write the steps for each lesson outline. */
async function writeLessons(meta: { title: string; level: string; language: string }, syllabusText: string, flat: { unit: string; lesson: Omit<Lesson, "steps"> }[], brief?: LearnerBrief) {
  console.log(`\n2/3  Writing ${flat.length} lessons…`);
  let done = 0;
  return pool(flat, CONCURRENCY, async ({ unit, lesson }) => {
    const { steps } = await ask(
      LessonSteps,
      `Course: "${meta.title}" (${meta.level}, language: ${meta.language}).
Full syllabus, for context (only build on earlier lessons):
${syllabusText}
${brief ? `\n${briefForLessons(brief)}\n` : ""}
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
    return { ...lesson, steps } as Lesson;
  });
}

/** Builds the course the learner approved: no syllabus pass, every lesson written for them. */
async function createFromPlan(plan: PlanFile): Promise<{ course: Course; toVerify: Lesson[] }> {
  const slug = values.slug ?? slugify(plan.outline.title);
  const outline = { ...plan.outline, slug, next: plan.outline.next.filter((n) => catalog(slug).some((c) => c.slug === n)).slice(0, 2) };
  console.log(`\n📚 Building "${outline.title}" from your plan → ${path.relative(process.cwd(), path.join(coursesDir, slug))}`);
  console.log(`   via ${provider.name === "cli" ? "Claude Code CLI" : "Claude API"}, model ${provider.model}\n`);
  console.log("1/3  Using your approved plan…");
  outline.units.forEach((u, i) => console.log(`     Unit ${i + 1}: ${u.title} (${u.lessons.map((l) => l.title).join(" · ")})`));

  const flat = outline.units.flatMap((u) => u.lessons.map((l) => ({ unit: u.title, lesson: l })));
  const lessons = await writeLessons(outline, outlineText(outline.units), flat, plan.brief);
  const course = Course.parse({
    ...outline,
    personal: { request: plan.request, brief: plan.brief },
    units: outline.units.map((u) => ({ ...u, lessons: u.lessons.map((l) => lessons.find((x) => x.id === l.id)!) })),
  });
  return { course, toVerify: lessons };
}

async function createCourse(): Promise<{ course: Course; toVerify: Lesson[] }> {
  const slug = values.slug ?? slugify(topic);
  console.log(`\n📚 Generating "${topic}" (${values.level}, ${values.lang}) → ${path.relative(process.cwd(), path.join(coursesDir, slug))}`);
  console.log(`   via ${provider.name === "cli" ? "Claude Code CLI" : "Claude API"}, model ${provider.model}\n`);
  const others = catalog(slug);

  console.log("1/3  Designing syllabus…");
  const outline = await ask(
    SyllabusOutline,
    `Design a ${values.level} course on: "${topic}".
Language for all learner-facing text: ${values.lang}.
Make ${values.units} units with about ${values.lessons} lessons each, in a logical order from zero to competent.
Set slug to "${slug}", level to "${values.level}", language to "${values.lang}".
Lesson ids are kebab-case and unique across the course. estMinutes is 3-8.
category: the best fit of ${CATEGORIES.join(", ")}.
next: 0-2 slugs, ONLY from this list of existing courses, that a learner of this course should take afterwards
(an empty list is fine if none fit):
${others.map((c) => `- ${c.slug}: ${c.title}`).join("\n") || "(no other courses yet)"}`,
  );
  outline.next = outline.next.filter((n) => others.some((c) => c.slug === n)).slice(0, 2);
  outline.units.forEach((u, i) => console.log(`     Unit ${i + 1}: ${u.title} (${u.lessons.map((l) => l.title).join(" · ")})`));

  const flat = outline.units.flatMap((u) => u.lessons.map((l) => ({ unit: u.title, lesson: l })));
  const lessons = await writeLessons(outline, outlineText(outline.units), flat);
  const course = Course.parse({
    ...outline,
    slug,
    units: outline.units.map((u) => ({ ...u, lessons: u.lessons.map((l) => lessons.find((x) => x.id === l.id)!) })),
  });
  return { course, toVerify: lessons };
}

async function extendCourse(base: Course): Promise<{ course: Course; toVerify: Lesson[] }> {
  const add = Math.max(1, Number(values["add-units"]) || 2);
  const have = base.units.reduce((n, u) => n + u.lessons.length, 0);
  console.log(`\n📚 Extending "${base.title}" (${base.units.length} units, ${have} lessons) with ${add} more units`);
  console.log(`   via ${provider.name === "cli" ? "Claude Code CLI" : "Claude API"}, model ${provider.model}\n`);

  console.log("1/3  Planning the new units…");
  const ext = await ask(
    ExtensionOutline,
    `This ${base.level} course exists already: "${base.title}" — ${base.description}
Language for all learner-facing text: ${base.language}.
Its current syllabus, which stays exactly as it is:
${outlineText(base.units)}

Plan ${add} NEW units with about ${values.lessons} lessons each that come after these and take the learner further:
deeper ideas and real-world applications that build on everything above. Don't repeat existing lessons.
Unit and lesson ids are kebab-case and must not reuse any id above. estMinutes is 3-8.`,
  );
  // Make ids unique even if the model reuses one.
  const taken = new Set([...base.units.map((u) => u.id), ...base.units.flatMap((u) => u.lessons.map((l) => l.id))]);
  const unique = (id: string) => {
    let out = slugify(id) || "part";
    for (let n = 2; taken.has(out); n++) out = `${slugify(id)}-${n}`;
    taken.add(out);
    return out;
  };
  const units = ext.units.map((u) => ({ ...u, id: unique(u.id), lessons: u.lessons.map((l) => ({ ...l, id: unique(l.id) })) }));
  units.forEach((u, i) => console.log(`     Unit ${base.units.length + i + 1}: ${u.title} (${u.lessons.map((l) => l.title).join(" · ")})`));

  const flat = units.flatMap((u) => u.lessons.map((l) => ({ unit: u.title, lesson: l })));
  const lessons = await writeLessons(base, outlineText([...base.units, ...units]), flat);
  const course = Course.parse({
    ...base,
    units: [...base.units, ...units.map((u) => ({ ...u, lessons: u.lessons.map((l) => lessons.find((x) => x.id === l.id)!) }))],
  });
  return { course, toVerify: lessons };
}

async function main() {
  const { course, toVerify } = planFile ? await createFromPlan(planFile) : existing ? await extendCourse(existing) : await createCourse();
  const slug = course.slug;

  // Pass 3 — answer check (new lessons only)
  console.log("\n3/3  Checking answers…");
  const flagged = await verify(course, toVerify);

  const problems = lintCourse(course);
  const outDir = path.join(coursesDir, slug);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "course.json"), JSON.stringify(course, null, 2) + "\n");
  const reviewFile = path.join(outDir, "review.json");
  if (flagged.length || problems.length) {
    fs.writeFileSync(reviewFile, JSON.stringify({ lint: problems, flagged }, null, 2) + "\n");
  } else if (fs.existsSync(reviewFile)) {
    fs.rmSync(reviewFile);
  }

  const total = course.units.reduce((n, u) => n + u.lessons.length, 0);
  console.log(`\n✅ Wrote ${path.relative(process.cwd(), outDir) || outDir}/course.json (${course.units.length} units, ${total} lessons)`);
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

async function verify(course: Course, lessons: Lesson[]) {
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
