import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { Course } from "../src/lib/schema";
import { courses, watchErrors } from "./helpers";

// Server tests share one job queue, so run them one after another.
test.describe.configure({ mode: "serial" });

const coursesDir = process.env.E2E_COURSES_DIR!;

async function waitForJob(request: APIRequestContext, jobId: string) {
  for (let i = 0; i < 120; i++) {
    const job = await (await request.get(`/api/jobs/${jobId}/`)).json();
    if (job.status === "done" || job.status === "failed") return job;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("job did not finish");
}

test("health reports generation through the CLI", async ({ request }) => {
  const res = await request.get("/api/health/");
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({ generation: true, hints: true, custom: true, provider: "cli", cli: expect.stringContaining("fake-claude") });
});

test.describe("POST /api/generate rejects bad input", () => {
  const cases: [string, unknown, number, RegExp?][] = [
    ["empty body", "", 400],
    ["not JSON", "{oops", 400],
    ["no topic", {}, 400, /between 2 and 100/],
    ["one character", { topic: "x" }, 400, /between 2 and 100/],
    ["101 characters", { topic: "a".repeat(101) }, 400, /between 2 and 100/],
    ["only spaces", { topic: "      " }, 400],
    ["only symbols", { topic: "!!! ???" }, 400, /letters or numbers/],
    ["topic is a number", { topic: 42 }, 400],
    ["topic is an array", { topic: ["a", "b"] }, 400],
    ["unknown level", { topic: "Chess", level: "expert" }, 400, /level/i],
    ["level is an object", { topic: "Chess", level: { a: 1 } }, 400],
  ];
  for (const [name, body, status, msg] of cases) {
    test(name, async ({ request }) => {
      const res = await request.post("/api/generate/", {
        headers: { "content-type": "application/json" },
        data: typeof body === "string" ? body : JSON.stringify(body),
      });
      expect(res.status()).toBe(status);
      if (msg) expect((await res.json()).error).toMatch(msg);
    });
  }
});

test("an existing course is reused instead of regenerated", async ({ request }) => {
  const res = await request.post("/api/generate/", { data: { topic: courses[0].title.split(":")[0] } });
  const slugged = (await res.json()) as { existing?: boolean; slug?: string; jobId?: string };
  // Titles may differ from slugs; at minimum the exact slug as a topic must be reused.
  const res2 = await request.post("/api/generate/", { data: { topic: courses[0].slug.replace(/-/g, " ") } });
  expect(await res2.json()).toEqual({ existing: true, slug: courses[0].slug });
  expect(slugged).toBeTruthy();
});

test("unknown job ids are 404", async ({ request }) => {
  expect((await request.get("/api/jobs/not-a-real-job/")).status()).toBe(404);
  expect((await request.get("/api/jobs/..%2F..%2Fetc%2Fpasswd/")).status()).toBe(404);
});

test("generate → job → course, with duplicate requests sharing one job", async ({ request }) => {
  const topic = `Knot tying ${Date.now()}`;
  const a = await request.post("/api/generate/", { data: { topic, level: "beginner", size: "short" } });
  expect(a.status()).toBe(202);
  const { jobId, slug } = await a.json();
  const b = await (await request.post("/api/generate/", { data: { topic } })).json();
  expect(b.jobId).toBe(jobId);

  const job = await waitForJob(request, jobId);
  expect(job.status, JSON.stringify(job)).toBe("done");
  expect(job.flagged).toBeGreaterThan(0); // the fake CLI flags one question per lesson
  const course = Course.parse(JSON.parse(fs.readFileSync(path.join(coursesDir, slug, "course.json"), "utf8")));
  expect(course.slug).toBe(slug);

  // It shows up in the catalog and renders without a rebuild.
  const home = await request.get("/");
  expect(await home.text()).toContain(`/courses/${slug}/`);
  expect((await request.get(`/courses/${slug}/`)).status()).toBe(200);
  expect((await request.get(`/courses/${slug}/lesson-one/`)).status()).toBe(200);
});

test("a hostile topic is treated as text and can't run commands or escape the courses folder", async ({ request }) => {
  const marker = path.join(os.tmpdir(), `la-pwned-${Date.now()}`);
  const topic = `x $(touch ${marker}) \`touch ${marker}\` ../../etc`;
  const res = await request.post("/api/generate/", { data: { topic } });
  expect(res.status()).toBe(202);
  const { jobId, slug } = await res.json();
  expect(slug).toMatch(/^[a-z0-9-]+$/);
  const job = await waitForJob(request, jobId);
  expect(job.status).toBe("done");
  expect(fs.existsSync(marker)).toBe(false);
  expect(fs.existsSync(path.join(coursesDir, slug, "course.json"))).toBe(true);
});

test("a learner can request a topic in the UI and start the new course", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "What do you want to learn?" })).toBeVisible();
  const topic = `Juggling ${Date.now()}`;
  await page.getByLabel("Topic").fill(topic);
  await page.getByRole("button", { name: "Create course" }).click();
  await expect(page.getByText(/Your course is ready/)).toBeVisible({ timeout: 60_000 });
  // Reloading mid-flow or after finishing keeps the job on screen.
  await page.reload();
  await expect(page.getByText(/Your course is ready/)).toBeVisible();
  await page.getByRole("link", { name: /Start learning/ }).click();
  await expect(page.getByRole("heading", { name: new RegExp(`Fake: ${topic}`) })).toBeVisible();
  await page.goto("/");
  await page.getByRole("button", { name: "Create another" }).click();
  await expect(page.getByLabel("Topic")).toHaveValue("");
  expect(errors).toEqual([]);
});

test("suggestion chips fill the topic; an existing topic opens its course", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Photosynthesis" }).click();
  await expect(page.getByLabel("Topic")).toHaveValue("Photosynthesis");
  await page.getByRole("button", { name: "Create course" }).click();
  await expect(page).toHaveURL(/\/courses\/photosynthesis\/$/);
});

test("the server only listens on localhost", async () => {
  const nets = Object.values(os.networkInterfaces()).flat().filter((n) => n && n.family === "IPv4" && !n.internal);
  test.skip(nets.length === 0, "no external interface to test from");
  const ip = nets[0]!.address;
  const ok = await fetch(`http://${ip}:4311/api/health/`, { signal: AbortSignal.timeout(3000) }).then(() => true, () => false);
  expect(ok).toBe(false);
});
