import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { Course } from "../src/lib/schema";
import { axeViolations, horizontalOverflow, playLesson, watchErrors } from "./helpers";

test.describe.configure({ mode: "serial" });

const coursesDir = process.env.E2E_COURSES_DIR!;
const unique = (text: string) => `${text} ${Date.now()}${Math.random().toString(36).slice(2, 5)}`;

async function describe(page: Page, text: string) {
  await page.goto("/create/");
  await page.getByLabel("What do you want to learn, and why?").fill(text);
  await page.getByRole("button", { name: "Continue →" }).click();
}

/** Describes a goal and lands on the first tailored question. */
async function toFirstQuestion(page: Page, text = unique("Python for my Excel reports at work")) {
  await describe(page, text);
  await expect(page.getByRole("heading", { name: "What will you use it for?" })).toBeVisible();
  return text;
}

/** Answers every question (A / two options + other / skip / text) and ends on the plan. */
async function toPlan(page: Page, text?: string) {
  await toFirstQuestion(page, text);
  await page.keyboard.press("a"); // option A, by key
  await page.getByRole("button", { name: "Next →" }).click();
  await page.getByRole("checkbox", { name: "The basics" }).click();
  await page.getByRole("checkbox", { name: "Some formulas" }).click();
  await page.getByRole("button", { name: "Next →" }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByLabel("Your answer").fill("I use Excel every day");
  await page.getByRole("button", { name: "Make my plan →" }).click();
  await expect(page.getByRole("heading", { name: /^Custom:/ })).toBeVisible();
}

test("home offers the guided course, and /create starts from the description", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await page.getByRole("link", { name: "Make a course for me →" }).click();
  await expect(page).toHaveURL(/\/create\/$/);
  await expect(page.getByRole("heading", { name: "What do you want to learn, and why?" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("Continue waits for a real description and shows a character count", async ({ page }) => {
  await page.goto("/create/");
  const next = page.getByRole("button", { name: "Continue →" });
  await expect(next).toBeDisabled();
  await page.getByLabel("What do you want to learn, and why?").fill("short");
  await expect(next).toBeDisabled();
  await expect(page.getByText(/at least 10 characters/)).toBeVisible();
  await page.getByLabel("What do you want to learn, and why?").fill("Learn to cook");
  await expect(next).toBeEnabled();
  await expect(page.getByText("13 / 400")).toBeVisible();
  await page.getByRole("button", { name: "Spanish for a two-week trip to Mexico" }).click();
  await expect(page.getByLabel("What do you want to learn, and why?")).toHaveValue("Spanish for a two-week trip to Mexico");
});

test("describe → questions → plan → change → build → a lesson, end to end", async ({ page }) => {
  const errors = watchErrors(page);
  await toFirstQuestion(page);
  await expect(page.getByText("Question 1 of 4")).toBeVisible();
  await expect(page.getByText("So examples fit.")).toBeVisible();

  // Single choice: a letter key picks, another letter switches the pick.
  await page.keyboard.press("a");
  await expect(page.getByRole("radio", { name: "Work" })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("b");
  await expect(page.getByRole("radio", { name: "School" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("radio", { name: "Work" })).toHaveAttribute("aria-checked", "false");
  await page.getByRole("radio", { name: "Work" }).click();
  await page.getByRole("button", { name: "Next →" }).click();

  // Multi choice, plus a typed "something else".
  await expect(page.getByText("Question 2 of 4")).toBeVisible();
  await page.getByRole("checkbox", { name: "The basics" }).click();
  await page.getByRole("checkbox", { name: "Some formulas" }).click();
  await page.getByRole("checkbox", { name: "Something else…" }).click();
  await page.getByLabel("Your own answer").fill("a bit of macros");
  await expect(page.getByRole("checkbox", { name: "The basics" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Next →" }).click();

  // Skip, then a written answer on the last question.
  await expect(page.getByText("Question 3 of 4")).toBeVisible();
  await expect(page.getByRole("button", { name: "Next →" })).toBeDisabled();
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(page.getByText("Question 4 of 4")).toBeVisible();
  await expect(page.getByRole("button", { name: "Make my plan →" })).toBeDisabled();
  await page.getByLabel("Your answer").fill("I use Excel every day");
  await page.getByRole("button", { name: "Make my plan →" }).click();

  // The plan: who it's for, the units and lessons.
  await expect(page.getByRole("heading", { name: /^Custom:/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Who it's for" })).toBeVisible();
  await expect(page.getByText("The very basics")).toBeVisible(); // what we'll skip
  await expect(page.getByText(/2 units · 3 lessons/)).toBeVisible();
  await expect(page.getByRole("list", { name: "Units and lessons" }).getByText("Apply it", { exact: true })).toBeVisible();

  // Ask for a change in plain words.
  await page.getByRole("button", { name: "Change something" }).click();
  await expect(page.getByText("3 changes left")).toBeVisible();
  await page.getByLabel("What would you like changed?").fill("more practice, less theory");
  await page.getByRole("button", { name: "Update plan" }).click();
  await expect(page.getByRole("heading", { name: /\(revised\)/ })).toBeVisible();
  await expect(page.getByText(/2 units · 4 lessons/)).toBeVisible();
  await expect(page.getByText("Change: more practice, less theory", { exact: true })).toBeVisible();

  // Build it.
  await page.getByRole("button", { name: "Build my course" }).click();
  await expect(page.getByRole("heading", { name: "Building your course" })).toBeVisible();
  await expect(page.getByText(/Your course is ready/)).toBeVisible({ timeout: 60_000 });
  await page.getByRole("link", { name: /Start learning/ }).click();

  // The course is marked as made for this learner, and plays like any other.
  await expect(page.getByRole("complementary", { name: "Made for you" })).toContainText("You asked:");
  const slug = new URL(page.url()).pathname.split("/").filter(Boolean).at(-1)!;
  const course = Course.parse(JSON.parse(fs.readFileSync(path.join(coursesDir, slug, "course.json"), "utf8")));
  expect(course.personal?.brief.summary).toBeTruthy();
  expect(course.units.flatMap((u) => u.lessons)).toHaveLength(4);
  const first = course.units[0].lessons[0];
  await page.goto(`/courses/${slug}/${first.id}/`);
  await playLesson(page, first);

  // It shows up under "Your courses" on the home page, marked as made for you.
  await page.goto("/");
  await page.getByRole("button", { name: "Made for you", exact: true }).click();
  await expect(page.getByRole("link", { name: /Made for you/ }).first()).toBeVisible();
  expect(errors).toEqual([]);

  // Finished: the next visit starts fresh instead of showing the old result.
  await page.goto("/create/");
  await expect(page.getByRole("heading", { name: "What do you want to learn, and why?" })).toBeVisible();
});

test("Back keeps what was typed and picked", async ({ page }) => {
  const text = await toFirstQuestion(page);
  await page.getByRole("radio", { name: "Fun" }).click();
  await page.getByRole("button", { name: "Next →" }).click();
  await page.getByRole("checkbox", { name: "Nothing yet" }).click();
  await page.getByRole("button", { name: "← Back" }).click();
  await expect(page.getByText("Question 1 of 4")).toBeVisible();
  await expect(page.getByRole("radio", { name: "Fun" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Next →" }).click();
  await expect(page.getByRole("checkbox", { name: "Nothing yet" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "← Back" }).click();
  await page.getByRole("button", { name: "← Back" }).click();
  await expect(page.getByLabel("What do you want to learn, and why?")).toHaveValue(text);
});

test("an unfinished course is remembered after a reload, and Start over clears it", async ({ page }) => {
  await toFirstQuestion(page);
  await page.getByRole("radio", { name: "School" }).click();
  await page.getByRole("button", { name: "Next →" }).click();
  await page.getByRole("checkbox", { name: "Some formulas" }).click();
  await page.reload();
  await expect(page.getByText("Question 2 of 4")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Some formulas" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "← Back" }).click();
  await expect(page.getByRole("radio", { name: "School" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(page.getByLabel("What do you want to learn, and why?")).toHaveValue("");
  await page.reload();
  await expect(page.getByLabel("What do you want to learn, and why?")).toHaveValue("");
});

test("a plan is remembered after a reload", async ({ page }) => {
  await toPlan(page);
  await page.reload();
  await expect(page.getByRole("heading", { name: /^Custom:/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Who it's for" })).toBeVisible();
});

test("a failed build says so, and Try again returns to the plan with nothing lost", async ({ page }) => {
  await toPlan(page, unique("break the build: learn juggling for fun at parties"));
  const title = await page.getByRole("heading", { name: /^Custom:/ }).innerText();
  await page.getByRole("button", { name: "Build my course" }).click();
  await expect(page.getByText("Couldn't create this course")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("Start learning →")).toHaveCount(0);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByRole("button", { name: "Build my course" })).toBeEnabled();
  await page.reload(); // and the plan is still remembered
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
});

test("corrupt saved data starts fresh instead of breaking the page", async ({ browser }) => {
  for (const bad of ["{not json", JSON.stringify({ step: "plan", request: "x", answers: {} }), JSON.stringify({ step: "nope" }), "null", JSON.stringify({ step: "building", request: "x", answers: {}, jobId: 5 })]) {
    const ctx = await browser.newContext({ reducedMotion: "reduce" });
    await ctx.addInitScript((value) => localStorage.setItem("learn-anything:create:v1", value), bad);
    const page = await ctx.newPage();
    const errors = watchErrors(page);
    await page.goto("/create/");
    await expect(page.getByRole("heading", { name: "What do you want to learn, and why?" })).toBeVisible();
    expect(errors, bad).toEqual([]);
    await ctx.close();
  }
});

test("works with browser storage blocked (nothing is remembered)", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  await ctx.addInitScript(() => Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } }));
  const page = await ctx.newPage();
  const errors = watchErrors(page);
  await toFirstQuestion(page);
  await page.getByRole("radio", { name: "Work" }).click();
  await page.getByRole("button", { name: "Next →" }).click();
  await expect(page.getByText("Question 2 of 4")).toBeVisible();
  expect(errors).toEqual([]);
  await ctx.close();
});

test("when Claude fails the learner sees why and can try again", async ({ page }) => {
  await describe(page, unique("please fail to make the questions for this"));
  await expect(page.locator("main").getByRole("alert")).toContainText("Claude couldn't be reached");
  await expect(page.getByLabel("What do you want to learn, and why?")).toBeVisible(); // still on the description, nothing lost
  await page.getByLabel("What do you want to learn, and why?").fill(unique("Learn chess endgames for club play"));
  await page.getByRole("button", { name: "Continue →" }).click();
  await expect(page.getByRole("heading", { name: "What will you use it for?" })).toBeVisible();
  await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
});

test("unusable questions from Claude fall back to a generic set, and the flow still works", async ({ page }) => {
  await describe(page, unique("please break the questions for this one"));
  await expect(page.getByRole("heading", { name: "What do you want to be able to do when you finish?" })).toBeVisible();
  await expect(page.getByText("Question 1 of 5")).toBeVisible();
});

test("a plan can be changed up to three times, then the button stops", async ({ page }) => {
  await toPlan(page);
  for (const [i, left] of [[1, 2], [2, 1], [3, 0]] as const) {
    await page.getByRole("button", { name: "Change something" }).click();
    await page.getByLabel("What would you like changed?").fill(`change number ${i}`);
    await page.getByRole("button", { name: "Update plan" }).click();
    await expect(page.getByText(`Change: change number ${i}`, { exact: true })).toBeVisible();
    if (left > 0) await expect(page.getByRole("button", { name: "Change something" })).toBeEnabled();
  }
  await expect(page.getByRole("button", { name: "Change something" })).toBeDisabled();
  await expect(page.getByText("You've used all 3 changes.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Build my course" })).toBeEnabled();
});

test("the page and the home card hide themselves when Claude isn't available", async ({ page }) => {
  await page.route("**/api/health/", (route) => route.fulfill({ json: { generation: false, hints: false, custom: false, provider: null, cli: null } }));
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("link", { name: "Make a course for me →" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Make a course", exact: true })).toHaveCount(0); // the header link too
  await page.goto("/create/");
  await expect(page.getByRole("heading", { name: "Custom courses need Claude" })).toBeVisible();
  await expect(page.getByLabel("What do you want to learn, and why?")).toHaveCount(0);
});

for (const scheme of ["light", "dark"] as const) {
  test(`no serious accessibility violations on every step (${scheme})`, async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce", colorScheme: scheme });
    const page = await ctx.newPage();
    const report: string[] = [];
    const check = async (where: string) => {
      for (const v of await axeViolations(page)) report.push(`${where}: [${v.impact}] ${v.id}: ${v.help} -> ${v.targets.join(", ")}`);
    };
    await page.goto("/create/");
    await check("describe");
    await toFirstQuestion(page);
    await check("single-choice question");
    await page.getByRole("radio", { name: "Work" }).click();
    await page.getByRole("button", { name: "Next →" }).click();
    await page.getByRole("checkbox", { name: "Something else…" }).click();
    await check("multi-choice question with a typed answer");
    await page.getByRole("button", { name: "Skip" }).click();
    await page.getByRole("button", { name: "Skip" }).click();
    await page.getByLabel("Your answer").fill("x");
    await page.getByRole("button", { name: "Make my plan →" }).click();
    await expect(page.getByRole("heading", { name: /^Custom:/ })).toBeVisible();
    await check("plan");
    await page.getByRole("button", { name: "Change something" }).click();
    await check("plan with the change form");
    expect(report).toEqual([]);
    await ctx.close();
  });
}

test("every step fits a 320px phone without sideways scrolling", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 320, height: 640 } });
  const page = await ctx.newPage();
  const bad: string[] = [];
  const check = async (where: string) => {
    const over = await horizontalOverflow(page);
    if (over > 0) bad.push(`${where} overflows by ${over}px`);
  };
  await page.goto("/");
  await check("home");
  await page.goto("/create/");
  await check("describe");
  await toFirstQuestion(page);
  await check("question");
  await page.getByRole("radio", { name: "Work" }).click();
  await page.getByRole("button", { name: "Next →" }).click();
  await page.getByRole("checkbox", { name: "Something else…" }).click();
  await check("question with a typed answer");
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByLabel("Your answer").fill("x");
  await page.getByRole("button", { name: "Make my plan →" }).click();
  await expect(page.getByRole("heading", { name: /^Custom:/ })).toBeVisible();
  await check("plan");
  expect(bad).toEqual([]);
  await ctx.close();
});

test("focus moves to each new step's heading", async ({ page }) => {
  await toFirstQuestion(page);
  await expect(page.getByRole("heading", { name: "What will you use it for?" })).toBeFocused();
  await page.getByRole("radio", { name: "Work" }).click();
  await page.getByRole("button", { name: "Next →" }).click();
  await expect(page.getByRole("heading", { name: "What do you already know?" })).toBeFocused();
});
