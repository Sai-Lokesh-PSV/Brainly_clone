import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { axeViolations, courses, lessonsOf, playLesson, watchErrors } from "./helpers";

const PROGRESS_KEY = "learn-anything:progress:v1";
const CAT_COLOURS: Record<string, string> = { Math: "#2343c4", Science: "#1c7a4b", Health: "#be2f55", Money: "#8a6100", Computing: "#6a3fc2" };

/** Saves progress in the browser, then leaves the page on the home page. */
async function seedProgress(page: Page, data: Record<string, string[]>) {
  await page.goto("/");
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [PROGRESS_KEY, JSON.stringify(data)]);
}
const ids = (slug: string, n?: number) => lessonsOf(courses.find((c) => c.slug === slug)!).slice(0, n).map((l) => l.id);
const big = courses.find((c) => lessonsOf(c).length >= 6)!;
/** A course card in the catalog grid (not the one in the "Pick up where you left off" strip). */
const cardFor = (page: Page, title: string) => page.locator('section[aria-labelledby="courses-title"] > ul').getByRole("link", { name: new RegExp(title.replace(/[.*+?^${}()|[\]\\:]/g, "\\$&")) });

// ---------------------------------------------------------------- home: filters and cards
test("subject filters show only that subject's courses, and All brings them back", async ({ page }) => {
  await page.goto("/");
  const subjects = [...new Set(courses.map((c) => c.category))];
  // Only subjects that have courses get a chip.
  for (const s of ["Arts & history", "Everyday skills"]) await expect(page.getByRole("button", { name: s, exact: true })).toHaveCount(0);
  for (const subject of subjects) {
    const chip = page.getByRole("button", { name: subject, exact: true });
    await chip.click();
    await expect(chip).toHaveAttribute("aria-pressed", "true");
    for (const c of courses) {
      const link = cardFor(page, c.title);
      if (c.category === subject) await expect(link).toBeVisible();
      else await expect(link).toHaveCount(0);
    }
    // Other tests may add courses to the shared folder while this one runs, so count what the page shows.
    const count = await page.locator('section[aria-labelledby="courses-title"] > ul > li').count();
    await expect(page.getByText(new RegExp(`^${count} ${count === 1 ? "course" : "courses"} ·`))).toBeVisible();
  }
  await page.getByRole("button", { name: "All", exact: true }).click();
  for (const c of courses) await expect(cardFor(page, c.title)).toBeVisible();
});

test("every card has a subject tag and a decorative cover, and cards in a row are the same height", async ({ page }) => {
  await page.goto("/");
  for (const c of courses) {
    const link = cardFor(page, c.title);
    await expect(link).toContainText(c.category);
    await expect(link.locator("[aria-hidden]").first()).toBeAttached(); // the cover is hidden from screen readers
  }
  const boxes = await page.locator('section[aria-labelledby="courses-title"] > ul > li').evaluateAll((els) => els.map((e) => ({ y: Math.round(e.getBoundingClientRect().y), h: Math.round(e.getBoundingClientRect().height) })));
  const rows = new Map<number, number[]>();
  for (const b of boxes) rows.set(b.y, [...(rows.get(b.y) ?? []), b.h]);
  for (const [y, heights] of rows) expect(new Set(heights).size, `row at y=${y}: ${heights}`).toBe(1);
});

test("a course made for the learner is first, ribbon-marked, and has its own filter", async ({ page, request }) => {
  const made = await makePersonalCourse(request);
  await page.goto("/");
  const chip = page.getByRole("button", { name: "Made for you", exact: true });
  await expect(chip).toBeVisible();
  await expect(page.getByRole("link", { name: /Made for you/ }).first()).toContainText(made.title);
  await chip.click();
  await expect(page.getByRole("link", { name: new RegExp(courses[0].title) })).toHaveCount(0); // shipped courses are out of this filter
  await expect(page.getByRole("link", { name: /Made for you/ }).first()).toBeVisible();
});

async function makePersonalCourse(request: APIRequestContext) {
  const text = `Python for my Excel reports at work ${Date.now()}${Math.random().toString(36).slice(2, 5)}`;
  const q = await (await request.post("/api/custom/questions/", { data: { request: text } })).json();
  const { plan } = await (await request.post("/api/custom/plan/", { data: { request: text, questions: q.questions, answers: [] } })).json();
  const { jobId } = await (await request.post("/api/custom/build/", { data: { request: text, plan } })).json();
  for (let i = 0; i < 120; i++) {
    const job = await (await request.get(`/api/jobs/${jobId}/`)).json();
    if (job.status === "done") return { title: plan.outline.title as string };
    if (job.status === "failed") throw new Error(job.error);
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("build did not finish");
}

// ---------------------------------------------------------------- progress: continue strip, card labels
test("'Pick up where you left off' lists started, unfinished courses with the right next lesson", async ({ page }) => {
  const done2 = ids(big.slug, 2);
  const finished = courses.find((c) => c.slug !== big.slug)!;
  await seedProgress(page, { [big.slug]: done2, [finished.slug]: ids(finished.slug), "no-such-course": ["x"] });
  await page.reload();
  const strip = page.getByRole("region", { name: "Pick up where you left off" });
  await expect(strip).toBeVisible();
  const next = lessonsOf(big)[2];
  const item = strip.getByRole("link", { name: new RegExp(big.title) });
  await expect(item).toContainText(`2 of ${lessonsOf(big).length} done`);
  await expect(item).toContainText(next.title);
  await expect(item).toHaveAttribute("href", `/courses/${big.slug}/${next.id}/`);
  await expect(strip.getByRole("link")).toHaveCount(1); // the finished course, and the unknown one, are not offered
  await item.click();
  await expect(page).toHaveURL(new RegExp(`/courses/${big.slug}/${next.id}/$`));
});

test("no strip for a brand-new learner, or when saved progress only has unknown lessons", async ({ page }) => {
  await seedProgress(page, {});
  await page.reload();
  await expect(page.getByRole("region", { name: "Pick up where you left off" })).toHaveCount(0);
  await seedProgress(page, { [big.slug]: ["gone-1", "gone-2"] });
  await page.reload();
  await expect(page.getByRole("region", { name: "Pick up where you left off" })).toHaveCount(0);
  await expect(cardFor(page, big.title)).toContainText("Not started");
});

test("cards say Start, Continue or Review, with how far along", async ({ page }) => {
  const finished = courses.find((c) => c.slug !== big.slug)!;
  const fresh = courses.find((c) => c.slug !== big.slug && c.slug !== finished.slug)!;
  await seedProgress(page, { [big.slug]: ids(big.slug, 2), [finished.slug]: ids(finished.slug) });
  await page.reload();
  await expect(cardFor(page, big.title)).toContainText(`2 of ${lessonsOf(big).length} complete`);
  await expect(cardFor(page, big.title)).toContainText("Continue →");
  await expect(cardFor(page, finished.title)).toContainText("Completed");
  await expect(cardFor(page, finished.title)).toContainText("Review →");
  await expect(cardFor(page, fresh.title)).toContainText("Not started");
  await expect(cardFor(page, fresh.title)).toContainText("Start →");
});

test("finishing a lesson makes the course show up under 'Pick up'", async ({ page }) => {
  await seedProgress(page, {});
  const first = lessonsOf(big)[0];
  await page.goto(`/courses/${big.slug}/${first.id}/`);
  await playLesson(page, first);
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Pick up where you left off" }).getByRole("link", { name: new RegExp(big.title) })).toContainText(lessonsOf(big)[1].title);
});

// ---------------------------------------------------------------- course page and lesson
test("the course page shows unit progress and a progress ring in the subject colour", async ({ page }) => {
  const firstUnit = big.units[0].lessons.map((l) => l.id);
  await seedProgress(page, { [big.slug]: firstUnit });
  await page.goto(`/courses/${big.slug}/`);
  await expect(page.locator("main")).toHaveAttribute("data-cat", /.+/);
  await expect(page.getByText(`${firstUnit.length} of ${firstUnit.length} done`).first()).toBeVisible();
  await expect(page.getByText(`0 of ${big.units[1].lessons.length} done`).first()).toBeVisible();
  const total = lessonsOf(big).length;
  const ring = page.getByRole("progressbar", { name: "Course progress" });
  await expect(ring).toHaveAttribute("aria-valuenow", String(Math.round((firstUnit.length / total) * 100)));
});

test("each subject has its own colour on its course page and lessons", async ({ page }) => {
  const seen = new Map<string, string>();
  for (const c of courses) {
    await page.goto(`/courses/${c.slug}/${lessonsOf(c)[0].id}/`);
    const colour = await page.locator("[data-cat]").first().evaluate((el) => getComputedStyle(el).getPropertyValue("--cat").trim().toLowerCase());
    expect(colour, c.category).toBe(CAT_COLOURS[c.category]);
    seen.set(c.category, colour);
  }
  expect(new Set(seen.values()).size).toBe(seen.size); // every subject is different
});

test("lesson progress is one segment per step and fills as the learner goes", async ({ page }) => {
  const lesson = lessonsOf(big).find((l) => l.steps[0].kind === "explain")!;
  await page.goto(`/courses/${big.slug}/${lesson.id}/`);
  const bar = page.getByRole("progressbar", { name: "Lesson progress" });
  await expect(bar.locator("> span")).toHaveCount(lesson.steps.length);
  await expect(bar).toHaveAttribute("aria-valuenow", "0");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(bar).toHaveAttribute("aria-valuenow", String(Math.round((1 / lesson.steps.length) * 100)));
});

test("the lesson's explain steps sit in a card, and the Continue button follows the content on a wide screen", async ({ page }) => {
  const lesson = lessonsOf(big).find((l) => l.steps[0].kind === "explain")!;
  await page.goto(`/courses/${big.slug}/${lesson.id}/`);
  const card = page.locator("main .prose-lite").first();
  const button = page.getByRole("button", { name: "Continue" });
  const [c, b] = await Promise.all([card.boundingBox(), button.boundingBox()]);
  expect(b!.y - (c!.y + c!.height), "Continue should sit just under the content").toBeLessThan(120);
});

// ---------------------------------------------------------------- regression: hover must never make things flicker
test("hovering at the very edge of a card, or of a button, never makes it jump", async ({ page }) => {
  await seedProgress(page, {});
  await page.reload();
  const link = cardFor(page, courses[courses.length - 1].title); // a card far down the page
  await link.scrollIntoViewIfNeeded(); // the pointer has to be inside the window for the hover to happen
  const box = (await link.boundingBox())!;
  expect(box.y + box.height, "the card is on screen").toBeLessThan(page.viewportSize()!.height);
  const rectY = () => link.evaluate((el) => Math.round(el.getBoundingClientRect().y * 10) / 10);
  const before = await rectY();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height - 1.5); // the bottom edge, where a lift used to fall out from under the pointer
  const ys = new Set<number>();
  for (let i = 0; i < 10; i++) {
    ys.add(await rectY());
    await page.waitForTimeout(40);
  }
  expect([...ys], "the card's link must stay put while hovered").toEqual([before]);
  // Tailwind lifts with the CSS `translate` property. A lifted card proves the pointer really is hovering.
  const lifted = await link.locator("> div").evaluate((el) => getComputedStyle(el).translate);
  expect(lifted, "the card inside should be lifted").toMatch(/-\d/);

  // The lesson's Continue button, hovered right at its bottom edge, the way a pointer is left after a click.
  const lesson = lessonsOf(big).find((l) => l.steps[0].kind === "explain")!;
  await page.goto(`/courses/${big.slug}/${lesson.id}/`);
  const cont = page.getByRole("button", { name: "Continue" });
  const cb = (await cont.boundingBox())!;
  await page.mouse.move(cb.x + cb.width / 2, cb.y + cb.height - 1.5);
  const by = new Set<number>();
  for (let i = 0; i < 10; i++) {
    by.add(Math.round(((await cont.boundingBox())!.y) * 10) / 10);
    await page.waitForTimeout(40);
  }
  expect(by.size, "the button must not move while hovered").toBe(1);
});

// ---------------------------------------------------------------- 404, header, hero, motion
test("an unknown page is a branded 404 with a way back, in both themes", async ({ browser }) => {
  for (const scheme of ["light", "dark"] as const) {
    const ctx = await browser.newContext({ reducedMotion: "reduce", colorScheme: scheme });
    const page = await ctx.newPage();
    const res = await page.goto("/courses/definitely-not-a-course/");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "We can't find that page." })).toBeVisible();
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bg).toBe(scheme === "dark" ? "rgb(17, 18, 20)" : "rgb(243, 243, 238)"); // not the stock white page
    expect(await axeViolations(page), scheme).toEqual([]);
    await page.getByRole("link", { name: "Browse courses →" }).click();
    await expect(page).toHaveURL(/\/$/);
    await ctx.close();
  }
});

test("the header fits on a 320px phone: one line each, nothing cut off", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 320, height: 640 } });
  const page = await ctx.newPage();
  await page.goto("/");
  const logo = page.getByRole("link", { name: /Learn\s*Anything/ }).first();
  const make = page.getByRole("link", { name: "Make a course", exact: true });
  await expect(make).toBeVisible();
  expect((await logo.boundingBox())!.height, "logo on one line").toBeLessThan(40);
  expect((await make.boundingBox())!.height, "button on one line").toBeLessThan(46);
  const edge = (await make.boundingBox())!;
  expect(edge.x + edge.width).toBeLessThanOrEqual(320);
  await ctx.close();
});

test("the hero lesson preview is decoration only: hidden from assistive tech and unfocusable", async ({ page }) => {
  await page.goto("/");
  const preview = page.locator('[aria-hidden="true"][data-cat="math"]').first();
  await expect(preview).toContainText("Which is more likely?");
  expect(await preview.locator("a, button, input, textarea, select, [tabindex]").count()).toBe(0);
  await expect(page.getByRole("radio")).toHaveCount(0);
});

test("with reduced motion the animations are effectively off; otherwise they run", async ({ browser }) => {
  const lesson = lessonsOf(big).find((l) => l.steps[0].kind === "explain")!;
  const url = `/courses/${big.slug}/${lesson.id}/`;
  const dur = (page: Page) => page.locator("main .anim-step").first().evaluate((el) => [getComputedStyle(el).animationName, parseFloat(getComputedStyle(el).animationDuration)] as const);

  const calm = await browser.newContext({ reducedMotion: "reduce" });
  const a = await calm.newPage();
  await a.goto(url);
  const [, calmDur] = await dur(a);
  expect(calmDur).toBeLessThan(0.01);
  await calm.close();

  const lively = await browser.newContext({ reducedMotion: "no-preference" });
  const b = await lively.newPage();
  await b.goto(url);
  expect(await dur(b)).toEqual(["step-in", 0.3]);
  // A whole lesson still plays with the animations on.
  const errors = watchErrors(b);
  await playLesson(b, lesson);
  expect(errors).toEqual([]);
  await lively.close();
});

for (const scheme of ["light", "dark"] as const) {
  test(`new home, course and lesson screens pass the accessibility checks with progress shown (${scheme})`, async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce", colorScheme: scheme });
    const page = await ctx.newPage();
    await seedProgress(page, { [big.slug]: ids(big.slug, 2) });
    const report: string[] = [];
    for (const url of ["/", `/courses/${big.slug}/`, `/courses/${big.slug}/${lessonsOf(big)[2].id}/`]) {
      await page.goto(url);
      await page.waitForLoadState("networkidle");
      for (const v of await axeViolations(page)) report.push(`${url}: [${v.impact}] ${v.id}: ${v.help} -> ${v.targets.join(", ")}`);
    }
    await page.goto("/");
    await page.getByRole("button", { name: "Science", exact: true }).click();
    for (const v of await axeViolations(page)) report.push(`home (filtered): [${v.impact}] ${v.id}: ${v.help} -> ${v.targets.join(", ")}`);
    expect(report).toEqual([]);
    await ctx.close();
  });
}
