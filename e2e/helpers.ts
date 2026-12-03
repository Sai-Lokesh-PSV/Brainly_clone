import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { expect, type Page } from "@playwright/test";
import { Course, type Lesson, type Step } from "../src/lib/schema";

export const courses: Course[] = fs
  .readdirSync("content/courses")
  .filter((d) => fs.existsSync(path.join("content/courses", d, "course.json")))
  .map((d) => Course.parse(JSON.parse(fs.readFileSync(path.join("content/courses", d, "course.json"), "utf8"))));

export const lessonsOf = (c: Course) => c.units.flatMap((u) => u.lessons);

/** Fails the test on any uncaught page error or console error (404s are checked separately). */
export function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const t = m.text();
    if (/Failed to load resource.*404/.test(t)) return; // checked separately below
    errors.push(`console: ${t}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 400 && !r.url().includes("/api/")) errors.push(`HTTP ${r.status()} ${r.url()}`);
  });
  return errors;
}

/** Answers the current question correctly. */
export async function answerCorrectly(page: Page, step: Step) {
  const main = page.locator("main");
  switch (step.kind) {
    case "mcq":
      await main.getByRole("radio").nth(step.correctIndex).click();
      break;
    case "numeric":
      await main.getByLabel("Your answer").fill(String(step.answer));
      break;
    case "fill":
      await main.getByLabel("Your answer").fill(step.acceptedAnswers[0]);
      break;
    case "order": {
      // Move each item up into its correct slot. Items carry data-item = their index in the
      // correct order, so this works whatever they render as (code, math…).
      const order = () => main.locator("ol > li").evaluateAll((els) => els.map((e) => Number((e as HTMLElement).dataset.item)));
      for (let target = 0; target < step.items.length; target++) {
        for (let guard = 0; guard < step.items.length; guard++) {
          const at = (await order()).indexOf(target);
          expect(at, `item ${target} on screen`).toBeGreaterThanOrEqual(0);
          if (at === target) break;
          await main.locator("ol > li").nth(at).getByRole("button", { name: "Move up" }).click();
        }
      }
      break;
    }
    default:
      return;
  }
  await main.getByRole("button", { name: "Check" }).click();
  await expect(main.getByRole("status")).toContainText("Correct!");
}

/** Plays a whole lesson, answering every question right first time. */
export async function playLesson(page: Page, lesson: Lesson, expectHeading: "Lesson" | "Course" = "Lesson") {
  for (let i = 0; i < lesson.steps.length; i++) {
    const step = lesson.steps[i];
    await expect(page.getByText(`Step ${i + 1} of ${lesson.steps.length}`)).toBeVisible();
    await answerCorrectly(page, step);
    await page.getByRole("button", { name: i + 1 === lesson.steps.length ? "Finish" : "Continue" }).click();
  }
  const q = lesson.steps.filter((s) => s.kind !== "explain").length;
  await expect(page.getByRole("heading", { name: new RegExp(`${expectHeading} complete`) })).toBeVisible();
  await expect(page.getByText(`${q}/${q}`)).toBeVisible();
}

/** Width of the page's content vs the viewport: > 0 means sideways scrolling. */
export async function horizontalOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

export async function axeViolations(page: Page) {
  await page.addScriptTag({ path: createRequire(import.meta.url).resolve("axe-core/axe.min.js") });
  const result = await page.evaluate(async () => {
    // @ts-expect-error injected
    const r = await window.axe.run(document, { resultTypes: ["violations"] });
    return r.violations.map((v: { id: string; impact: string; help: string; nodes: { target: string[] }[] }) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      targets: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
    }));
  });
  return result.filter((v: { impact: string }) => v.impact === "serious" || v.impact === "critical");
}
