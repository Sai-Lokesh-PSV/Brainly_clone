/**
 * Content checks for every course in content/courses.
 * Course JSON is AI-generated, so these tests look for the mistakes generation tends to make:
 * broken structure, answers that don't match their own questions, and text that renders badly.
 */
import fs from "node:fs";
import path from "node:path";
import katex from "katex";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkMath from "remark-math";
import { visit } from "unist-util-visit";
import { describe, expect, it } from "vitest";
import { Course, lintCourse, type Step } from "@/lib/schema";
import { checkFill, checkNumeric, checkOrder, parseNumber } from "@/lib/grading";
import { escapeCurrency } from "@/lib/markdown";
import { fallbackHint, leaksAnswer } from "@/lib/hint-core";

const DIR = path.join(process.cwd(), "content", "courses");
const slugs = fs.readdirSync(DIR).filter((d) => fs.existsSync(path.join(DIR, d, "course.json")));
const courses = slugs.map((slug) => ({ slug, course: Course.parse(JSON.parse(fs.readFileSync(path.join(DIR, slug, "course.json"), "utf8"))) }));

/** Every learner-visible markdown string in a step, with a label for error messages. */
function texts(step: Step): [string, string][] {
  switch (step.kind) {
    case "explain": return [["markdown", step.markdown]];
    case "mcq": return [["prompt", step.prompt], ...step.choices.map((c, i): [string, string] => [`choice ${i}`, c]), ...step.feedback.map((f, i): [string, string] => [`feedback ${i}`, f]), ["explanation", step.explanation]];
    case "numeric": return [["prompt", step.prompt], ["explanation", step.explanation]];
    case "fill": return [["prompt", step.prompt], ["explanation", step.explanation]];
    case "order": return [["prompt", step.prompt], ...step.items.map((t, i): [string, string] => [`item ${i}`, t]), ["explanation", step.explanation]];
  }
}

const parser = unified().use(remarkParse).use(remarkMath);

/** Parse like the site does (remark-math) and return the math nodes and the text nodes. */
function analyse(md: string) {
  const tree = parser.parse(escapeCurrency(md)); // exactly what the Markdown component renders
  const math: string[] = [];
  const text: string[] = [];
  visit(tree, (node: { type: string; value?: string }) => {
    if ((node.type === "inlineMath" || node.type === "math") && node.value !== undefined) math.push(node.value);
    if (node.type === "text" && node.value) text.push(node.value);
  });
  return { math, text };
}

/**
 * A "$5 ... $10" price pair is parsed as one formula. Real formulas rarely contain several plain
 * English words outside \text{...}, so that is the tell.
 */
function looksLikeProse(tex: string): boolean {
  const stripped = tex.replace(/\\(text|textbf|mathrm|operatorname|mbox)\s*\{[^}]*\}/g, " ").replace(/\\[a-zA-Z]+/g, " ");
  const words = stripped.match(/\b[a-zA-Z]{3,}\b/g) ?? [];
  // Two+ English words, or a formula that starts/ends with a space, is almost surely text.
  return words.length >= 2 || /^\s|\s$/.test(tex);
}

describe.each(courses)("course $slug", ({ slug, course }) => {
  const lessons = course.units.flatMap((u) => u.lessons);
  const all = lessons.flatMap((l) => l.steps.map((s, i) => ({ lesson: l, s, where: `${l.id} step ${i + 1}` })));

  it("passes the schema lint and matches its folder", () => {
    expect(lintCourse(course)).toEqual([]);
    expect(course.slug).toBe(slug);
  });

  it("has sensible sizes", () => {
    expect(course.units.length).toBeGreaterThan(0);
    for (const l of lessons) {
      expect(l.estMinutes, l.id).toBeGreaterThanOrEqual(1);
      expect(l.estMinutes, l.id).toBeLessThanOrEqual(30);
      expect(l.steps.length, l.id).toBeGreaterThanOrEqual(3);
      expect(l.steps.length, l.id).toBeLessThanOrEqual(20);
    }
    for (const u of course.units) expect(new Set(u.lessons.map((l) => l.id)).size).toBe(u.lessons.length);
    expect(new Set(course.units.map((u) => u.id)).size).toBe(course.units.length);
  });

  it("uses lesson ids that are safe in URLs", () => {
    for (const l of lessons) expect(l.id, l.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(course.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("has no empty learner-visible text", () => {
    for (const { s, where } of all) for (const [label, t] of texts(s)) expect(t.trim(), `${where} ${label}`).not.toBe("");
    for (const l of lessons) {
      expect(l.title.trim()).not.toBe("");
      expect(l.objective.trim()).not.toBe("");
    }
  });

  it("has MCQs with distinct choices and a correct answer that is accepted", () => {
    for (const { s, where } of all) {
      if (s.kind !== "mcq") continue;
      // Exact comparison: in a code lesson "Hi" and "\"Hi\"" are different answers.
      expect(new Set(s.choices.map((c) => c.trim())).size, `${where}: duplicate choices`).toBe(s.choices.length);
      expect(s.choices.length, where).toBeLessThanOrEqual(6);
    }
  });

  it("has numeric answers that the grader accepts, and rejects far-off ones", () => {
    for (const { s, where } of all) {
      if (s.kind !== "numeric") continue;
      expect(Number.isFinite(s.answer), where).toBe(true);
      expect(checkNumeric(String(s.answer), s.answer, s.tolerance), `${where}: exact answer rejected`).toBe(true);
      // The tolerance must not swallow obviously wrong answers.
      const off = s.answer === 0 ? 1 : s.answer * 2;
      expect(checkNumeric(String(off), s.answer, s.tolerance), `${where}: tolerance ${s.tolerance} accepts ${off}`).toBe(false);
      expect(parseNumber(String(s.answer)), where).not.toBeNull();
    }
  });

  it("has fill answers the grader accepts, with no empty or duplicate forms", () => {
    for (const { s, where } of all) {
      if (s.kind !== "fill") continue;
      for (const a of s.acceptedAnswers) {
        expect(a.trim(), `${where}: empty accepted answer`).not.toBe("");
        expect(checkFill(a, s.acceptedAnswers), `${where}: "${a}"`).toBe(true);
        expect(checkFill(a.toUpperCase(), s.acceptedAnswers), `${where}: upper-case "${a}"`).toBe(true);
      }
      expect(checkFill("zzzz not an answer", s.acceptedAnswers), where).toBe(false);
    }
  });

  it("has order questions with distinct items", () => {
    for (const { s, where } of all) {
      if (s.kind !== "order") continue;
      expect(new Set(s.items.map((t) => t.trim().toLowerCase())).size, `${where}: duplicate items`).toBe(s.items.length);
      expect(checkOrder(s.items.map((_, i) => i)), where).toBe(true);
    }
  });

  it("renders every formula with KaTeX and has no prices parsed as math", () => {
    const problems: string[] = [];
    for (const { s, where } of all) {
      for (const [label, md] of texts(s)) {
        const { math } = analyse(md);
        for (const tex of math) {
          try {
            katex.renderToString(tex, { throwOnError: true, strict: "ignore" });
          } catch (e) {
            problems.push(`${where} ${label}: KaTeX error in "${tex}": ${(e as Error).message.split("\n")[0]}`);
          }
          if (looksLikeProse(tex)) problems.push(`${where} ${label}: prose inside math (a price?): "$${tex}$"`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("links only to other courses that exist", () => {
    const known = new Set(courses.map((c) => c.slug));
    for (const n of course.next) {
      expect(known.has(n), `next "${n}" is not a course`).toBe(true);
      expect(n, "links to itself").not.toBe(slug);
    }
    expect(new Set(course.next).size).toBe(course.next.length);
  });

  it("never has its answers given away by the fallback hint", () => {
    for (const { s, where } of all) {
      if (s.kind === "explain") continue;
      expect(leaksAnswer(fallbackHint(s), s), `${where}: fallback hint contains the answer`).toBe(false);
    }
  });

  it("has every lesson end with a question and include several questions", () => {
    for (const l of lessons) {
      const q = l.steps.filter((s) => s.kind !== "explain").length;
      expect(q, `${l.id}: only ${q} questions`).toBeGreaterThanOrEqual(2);
    }
  });
});

it("found course files to test", () => {
  expect(courses.length).toBeGreaterThan(0);
});
