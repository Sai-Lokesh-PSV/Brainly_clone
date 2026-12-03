import { expect, test } from "@playwright/test";
import { axeViolations, courses, horizontalOverflow, lessonsOf, playLesson, watchErrors } from "./helpers";

// ---------------------------------------------------------------- every lesson, end to end
for (const course of courses) {
  test.describe(`play ${course.slug}`, () => {
    for (const lesson of lessonsOf(course)) {
      test(`lesson ${lesson.id} can be completed`, async ({ page }) => {
        const errors = watchErrors(page);
        await page.goto(`/courses/${course.slug}/${lesson.id}/`);
        await playLesson(page, lesson);
        expect(errors).toEqual([]);
      });
    }
  });
}

// ---------------------------------------------------------------- course path and progress
test("lessons unlock in order, progress persists, and reset clears it", async ({ page }) => {
  const course = courses.find((c) => lessonsOf(c).length >= 2)!;
  const [first, second] = lessonsOf(course);
  await page.goto(`/courses/${course.slug}/`);
  await expect(page.getByRole("link", { name: new RegExp(first.title) })).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(second.title) })).toHaveCount(0); // locked

  await page.goto(`/courses/${course.slug}/${first.id}/`);
  await playLesson(page, first);
  await page.getByRole("link", { name: /Next lesson/ }).click();
  await expect(page).toHaveURL(new RegExp(`/courses/${course.slug}/${second.id}/`));

  await page.goto(`/courses/${course.slug}/`);
  await expect(page.getByRole("link", { name: new RegExp(`${first.title}.*completed`) })).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(second.title) })).toBeVisible(); // unlocked
  await page.reload();
  await expect(page.getByRole("link", { name: new RegExp(`${first.title}.*completed`) })).toBeVisible();

  await page.goto("/");
  await expect(page.getByText(`1 of ${lessonsOf(course).length} complete`).first()).toBeVisible();

  await page.goto(`/courses/${course.slug}/`);
  await page.getByRole("button", { name: /Reset progress/ }).click();
  await expect(page.getByRole("link", { name: new RegExp(second.title) })).toHaveCount(0);
});

test("works with storage blocked (private mode)", async ({ browser }) => {
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } });
  });
  const page = await ctx.newPage();
  const errors = watchErrors(page);
  const course = courses[0];
  await page.goto(`/courses/${course.slug}/${lessonsOf(course)[0].id}/`);
  await playLesson(page, lessonsOf(course)[0]);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Courses", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
  await ctx.close();
});

// ---------------------------------------------------------------- wrong answers and input handling
const mcqLesson = (() => {
  for (const c of courses) for (const l of lessonsOf(c)) {
    const i = l.steps.findIndex((s) => s.kind === "mcq");
    if (i >= 0 && l.steps.slice(0, i).every((s) => s.kind === "explain")) return { c, l, i };
  }
  throw new Error("no lesson with an early MCQ");
})();

test("a wrong answer freezes the question until Try again; Show answer reveals and allows Continue", async ({ page }) => {
  const { c, l, i } = mcqLesson;
  const step = l.steps[i] as Extract<(typeof l.steps)[number], { kind: "mcq" }>;
  await page.goto(`/courses/${c.slug}/${l.id}/`);
  for (let k = 0; k < i; k++) await page.getByRole("button", { name: "Continue" }).click();
  const wrong = step.correctIndex === 0 ? 1 : 0;
  const main = page.locator("main");
  await main.getByRole("radio").nth(wrong).click();
  await main.getByRole("button", { name: "Check" }).click();
  await expect(main.getByRole("status")).toContainText("Not quite.");
  await expect(main.getByRole("button", { name: "Check" })).toHaveCount(0);
  await expect(main.getByRole("radio").first()).toBeDisabled();
  await expect(main.getByRole("button", { name: "Continue" })).toHaveCount(0);

  await main.getByRole("button", { name: "Try again" }).click();
  await expect(main.getByRole("radio").first()).toBeEnabled();
  await expect(main.getByRole("status")).toHaveCount(0);

  await main.getByRole("radio").nth(wrong).click();
  await main.getByRole("button", { name: "Check" }).click();
  await main.getByRole("button", { name: "Show answer" }).click();
  await expect(main.getByRole("status")).toContainText("Here's the answer");
  await expect(main.getByRole("radio").nth(step.correctIndex)).toBeDisabled();
  await expect(main.getByRole("button", { name: /Continue|Finish/ })).toBeVisible();
});

test("first-try score counts a wrong-then-right answer as not first try", async ({ page }) => {
  const { c, l, i } = mcqLesson;
  const step = l.steps[i] as Extract<(typeof l.steps)[number], { kind: "mcq" }>;
  await page.goto(`/courses/${c.slug}/${l.id}/`);
  for (let k = 0; k < i; k++) await page.getByRole("button", { name: "Continue" }).click();
  const main = page.locator("main");
  await main.getByRole("radio").nth(step.correctIndex === 0 ? 1 : 0).click();
  await main.getByRole("button", { name: "Check" }).click();
  await main.getByRole("button", { name: "Try again" }).click();
  await main.getByRole("radio").nth(step.correctIndex).click();
  await main.getByRole("button", { name: "Check" }).click();
  await expect(main.getByRole("status")).toContainText("Correct!");
  // Play the rest correctly.
  const { answerCorrectly } = await import("./helpers");
  for (let k = i; k < l.steps.length; k++) {
    if (k > i) await answerCorrectly(page, l.steps[k]);
    await page.getByRole("button", { name: k + 1 === l.steps.length ? "Finish" : "Continue" }).click();
  }
  const q = l.steps.filter((s) => s.kind !== "explain").length;
  await expect(page.getByText(`${q - 1}/${q}`)).toBeVisible();
});

test("text and number answers submit with Enter, and accept fractions and odd spacing", async ({ page }) => {
  let found: { c: (typeof courses)[number]; l: ReturnType<typeof lessonsOf>[number]; i: number } | undefined;
  for (const c of courses) for (const l of lessonsOf(c)) {
    const i = l.steps.findIndex((s) => s.kind === "numeric");
    if (i >= 0 && !found) found = { c, l, i };
  }
  const { c, l, i } = found!;
  const step = l.steps[i] as Extract<(typeof l.steps)[number], { kind: "numeric" }>;
  await page.goto(`/courses/${c.slug}/${l.id}/`);
  const { answerCorrectly } = await import("./helpers");
  for (let k = 0; k < i; k++) {
    await answerCorrectly(page, l.steps[k]);
    await page.getByRole("button", { name: "Continue" }).click();
  }
  const input = page.locator("main").getByLabel("Your answer");
  await input.fill("  not a number  ");
  await input.press("Enter");
  await expect(page.locator("main").getByRole("status")).toContainText("Not quite.");
  await page.getByRole("button", { name: "Try again" }).click();
  await page.locator("main").getByLabel("Your answer").fill(`  ${step.answer}  `);
  await page.locator("main").getByLabel("Your answer").press("Enter");
  await expect(page.locator("main").getByRole("status")).toContainText("Correct!");
});

test("Check stays disabled until there is an answer", async ({ page }) => {
  const { c, l, i } = mcqLesson;
  await page.goto(`/courses/${c.slug}/${l.id}/`);
  for (let k = 0; k < i; k++) await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.locator("main").getByRole("button", { name: "Check" })).toBeDisabled();
});

// ---------------------------------------------------------------- layout, theming, accessibility
const pages = () => [
  "/",
  ...courses.map((c) => `/courses/${c.slug}/`),
  ...courses.flatMap((c) => lessonsOf(c).map((l) => `/courses/${c.slug}/${l.id}/`)),
];

test("no page scrolls sideways on a 320px phone", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 640 } });
  const page = await ctx.newPage();
  const bad: string[] = [];
  for (const url of pages()) {
    await page.goto(url);
    const over = await horizontalOverflow(page);
    if (over > 0) bad.push(`${url} overflows by ${over}px`);
  }
  expect(bad).toEqual([]);
  await ctx.close();
});

for (const scheme of ["light", "dark"] as const) {
  test(`no serious accessibility violations (${scheme})`, async ({ browser }) => {
    const ctx = await browser.newContext({ colorScheme: scheme });
    const page = await ctx.newPage();
    const course = courses[0];
    const lesson = lessonsOf(course)[0];
    const report: string[] = [];
    for (const url of ["/", `/courses/${course.slug}/`, `/courses/${course.slug}/${lesson.id}/`]) {
      await page.goto(url);
      for (const v of await axeViolations(page)) report.push(`${url}: [${v.impact}] ${v.id}: ${v.help} -> ${v.targets.join(", ")}`);
    }
    // A question with feedback showing, and the completion screen.
    await page.goto(`/courses/${course.slug}/${lesson.id}/`);
    await playLesson(page, lesson);
    for (const v of await axeViolations(page)) report.push(`complete: [${v.impact}] ${v.id}: ${v.help} -> ${v.targets.join(", ")}`);
    expect(report).toEqual([]);
    await ctx.close();
  });
}

test("dark mode uses the dark palette", async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: "dark" });
  const page = await ctx.newPage();
  await page.goto("/");
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe("rgb(17, 18, 20)");
  await ctx.close();
});

test("the lesson player is keyboard-operable", async ({ page }) => {
  const { c, l, i } = mcqLesson;
  const step = l.steps[i] as Extract<(typeof l.steps)[number], { kind: "mcq" }>;
  await page.goto(`/courses/${c.slug}/${l.id}/`);
  for (let k = 0; k < i; k++) await page.keyboard.press("Enter"); // Continue is autofocused
  await expect(page.getByText(`Step ${i + 1} of`)).toBeVisible();
  await page.locator("main").getByRole("radio").nth(step.correctIndex).focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("Tab");
  // Tab past remaining choices to Check.
  for (let k = 0; k < 8; k++) {
    const name = await page.evaluate(() => document.activeElement?.textContent?.trim());
    if (name === "Check") break;
    await page.keyboard.press("Tab");
  }
  await page.keyboard.press("Enter");
  await expect(page.locator("main").getByRole("status")).toContainText("Correct!");
});

// ---------------------------------------------------------------- links and missing pages
test("every internal link resolves", async ({ page, request }) => {
  const seen = new Set<string>();
  const queue = ["/"];
  const broken: string[] = [];
  while (queue.length) {
    const url = queue.shift()!;
    if (seen.has(url)) continue;
    seen.add(url);
    const res = await request.get(url);
    if (res.status() !== 200) {
      broken.push(`${url} -> ${res.status()}`);
      continue;
    }
    if (url.split("/").length > 4) continue; // lesson pages: don't crawl further
    await page.goto(url);
    for (const href of await page.locator("a[href^='/']").evaluateAll((as) => as.map((a) => a.getAttribute("href")!))) {
      if (!seen.has(href)) queue.push(href);
    }
  }
  expect(broken).toEqual([]);
  expect(seen.size).toBeGreaterThan(courses.length);
});

test("unknown pages show a 404", async ({ page }) => {
  const res = await page.goto("/courses/no-such-course/");
  expect(res?.status()).toBe(404);
  const res2 = await page.goto(`/courses/${courses[0].slug}/no-such-lesson/`);
  expect(res2?.status()).toBe(404);
});

// ---------------------------------------------------------------- connected courses
test("the home page groups courses by category", async ({ page }) => {
  await page.goto("/");
  for (const category of new Set(courses.map((c) => c.category))) {
    const section = page.getByRole("region", { name: category });
    await expect(section).toBeVisible();
    for (const c of courses.filter((x) => x.category === category)) {
      await expect(section.getByRole("link", { name: new RegExp(c.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) })).toBeVisible();
    }
  }
});

test("course pages link forward (Up next) and back (Builds on)", async ({ page }) => {
  const from = courses.find((c) => c.next.length > 0)!;
  const to = courses.find((c) => c.slug === from.next[0])!;
  await page.goto(`/courses/${from.slug}/`);
  await page.getByRole("navigation", { name: "Up next" }).getByRole("link", { name: new RegExp(to.title.split(":")[0]) }).click();
  await expect(page).toHaveURL(new RegExp(`/courses/${to.slug}/$`));
  await expect(page.getByRole("navigation", { name: "Builds on" }).getByRole("link", { name: new RegExp(from.title.split(":")[0]) })).toBeVisible();
});

test("finishing every lesson completes the course and suggests what's next", async ({ page }) => {
  const course = [...courses].filter((c) => c.next.length > 0).sort((a, b) => lessonsOf(a).length - lessonsOf(b).length)[0];
  const lessons = lessonsOf(course);
  for (const [i, lesson] of lessons.entries()) {
    await page.goto(`/courses/${course.slug}/${lesson.id}/`);
    await playLesson(page, lesson, i === lessons.length - 1 ? "Course" : "Lesson");
  }
  const next = courses.find((c) => c.slug === course.next[0])!;
  await page.getByRole("link", { name: new RegExp(`Up next: ${next.title.split(":")[0]}`) }).click();
  await expect(page).toHaveURL(new RegExp(`/courses/${next.slug}/$`));
});

test("the last lesson alone doesn't claim the course is complete", async ({ page }) => {
  const course = courses.find((c) => lessonsOf(c).length >= 2)!;
  const last = lessonsOf(course).at(-1)!;
  await page.goto(`/courses/${course.slug}/${last.id}/`);
  await playLesson(page, last);
  await expect(page.getByText(/still open in this course/)).toBeVisible();
});
