import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { _electron as electron, expect, test, type ElectronApplication, type Page } from "@playwright/test";

function appPath(): string {
  if (process.env.DESKTOP_APP) return process.env.DESKTOP_APP;
  const candidates = [
    "release/linux-unpacked/learn-anything",
    "release/win-unpacked/Learn Anything.exe",
    "release/mac/Learn Anything.app/Contents/MacOS/Learn Anything",
    "release/mac-arm64/Learn Anything.app/Contents/MacOS/Learn Anything",
  ];
  const found = candidates.find((c) => fs.existsSync(c));
  if (!found) throw new Error("No packaged app found in release/. Run `npm run desktop:dist` first, or set DESKTOP_APP.");
  return path.resolve(found);
}

let app: ElectronApplication;
let win: Page;
let dataDir: string;

test.beforeAll(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "la-desktop-"));
  app = await electron.launch({
    executablePath: appPath(),
    args: [`--user-data-dir=${dataDir}`],
    // Generation and hints through the fake CLI: free and deterministic.
    // LEARN_NO_EXTERNAL: record external links instead of opening a real browser.
    env: { ...process.env, CLAUDE_CLI_PATH: path.resolve("e2e/fixtures/fake-claude.mjs"), ANTHROPIC_API_KEY: "", LEARN_NO_EXTERNAL: "1" },
  });
  win = await app.firstWindow();
  // The loading screen comes first, then the app on its local server.
  await win.waitForURL(/^http:\/\/127\.0\.0\.1:\d+\/$/, { timeout: 60_000 });
});

test.afterAll(async () => {
  await app?.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test("opens the catalog in a window", async () => {
  await expect(win.getByRole("heading", { name: "Courses", exact: true })).toBeVisible();
  expect(await win.title()).toContain("Learn Anything");
  const courses = fs.readdirSync(path.join(dataDir, "courses")).filter((d) => !d.startsWith("."));
  expect(courses.length).toBeGreaterThanOrEqual(8);
});

test("runs a lesson, with a hint after a wrong answer", async () => {
  await win.getByRole("link", { name: /Probability Basics/ }).first().click();
  await win.getByRole("link", { name: /Outcomes and events/ }).click();
  for (let i = 0; i < 2; i++) await win.getByRole("button", { name: "Continue" }).click();
  await win.getByLabel("Your answer").fill("7");
  await win.getByRole("button", { name: "Check" }).click();
  await expect(win.getByRole("status")).toContainText("Not quite.");
  await win.getByRole("button", { name: "Explain it differently" }).click();
  await expect(win.getByText(/You answered "7"/)).toBeVisible();
});

test("generates a course through the bundled generator", async () => {
  await win.goto(win.url().replace(/\/courses\/.*/, "/"));
  const topic = `Desktop test ${Date.now()}`;
  await win.getByLabel("Topic").fill(topic);
  await win.getByRole("button", { name: "Create course" }).click();
  await expect(win.getByText(/Your course is ready/)).toBeVisible({ timeout: 60_000 });
  await win.getByRole("link", { name: /Start learning/ }).click();
  await expect(win.getByRole("heading", { name: new RegExp(`Fake: ${topic}`) })).toBeVisible();
  // Saved in the user's data folder, not inside the app.
  const slug = topic.toLowerCase().replace(/\s+/g, "-");
  expect(fs.existsSync(path.join(dataDir, "courses", slug, "course.json"))).toBe(true);
});

test("makes a custom course: questions, plan, change, build, and plays it", async () => {
  await win.goto(new URL("/", win.url()).toString());
  await win.getByRole("link", { name: "Make a course for me →" }).click();
  await win.getByLabel("What do you want to learn, and why?").fill(`Python for my Excel reports at work ${Date.now()}`);
  await win.getByRole("button", { name: "Continue →" }).click();
  await expect(win.getByRole("heading", { name: "What will you use it for?" })).toBeVisible();
  await win.getByRole("radio", { name: "Work" }).click();
  await win.getByRole("button", { name: "Next →" }).click();
  await win.getByRole("checkbox", { name: "The basics" }).click();
  await win.getByRole("button", { name: "Next →" }).click();
  await win.getByRole("button", { name: "Skip" }).click();
  await win.getByRole("button", { name: "Skip" }).click();
  await expect(win.getByRole("heading", { name: /^Custom:/ })).toBeVisible();
  await win.getByRole("button", { name: "Change something" }).click();
  await win.getByLabel("What would you like changed?").fill("more practice");
  await win.getByRole("button", { name: "Update plan" }).click();
  await expect(win.getByRole("heading", { name: /\(revised\)/ })).toBeVisible();
  await win.getByRole("button", { name: "Build my course" }).click();
  await expect(win.getByText(/Your course is ready/)).toBeVisible({ timeout: 60_000 });
  await win.getByRole("link", { name: /Start learning/ }).click();
  await expect(win.getByRole("complementary", { name: "Made for you" })).toBeVisible();
  // Saved in the user's data folder, with the learner's brief.
  const slug = new URL(win.url()).pathname.split("/").filter(Boolean).at(-1)!;
  const saved = JSON.parse(fs.readFileSync(path.join(dataDir, "courses", slug, "course.json"), "utf8"));
  expect(saved.personal.brief.summary).toBeTruthy();
});

test("keeps the window inside the app and hands web links to the browser", async () => {
  const home = new URL("/", win.url()).toString();
  await win.goto(home);
  await expect(win.getByRole("heading", { name: "Courses", exact: true })).toBeVisible();
  // Link clicks and scripted navigation both go through the app's navigation guard.
  await win.evaluate(() => {
    const a = document.createElement("a");
    a.href = "https://example.com/";
    document.body.append(a);
    a.click();
  });
  await expect
    .poll(() => app.evaluate(() => (globalThis as unknown as { learnOpenedExternally: string[] }).learnOpenedExternally))
    .toContain("https://example.com/");
  expect(new URL(await win.evaluate(() => location.href)).host).toBe(new URL(home).host);
});
