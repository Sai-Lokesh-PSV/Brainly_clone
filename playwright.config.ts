import { defineConfig, devices } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * End-to-end tests. Run with `npm run test:e2e`, which builds both modes first.
 * - "static": the exported site (what GitHub Pages serves), on :4310
 * - "server": `next start` with a fake Claude CLI and a throwaway courses folder, on :4311
 * Set PW_CHROMIUM to use a Chromium you already have instead of `npx playwright install chromium`.
 */
// The config is loaded by the runner and again by each worker; workers inherit the runner's env,
// so only the runner creates the folder.
if (!process.env.E2E_COURSES_DIR) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "la-e2e-courses-"));
  fs.cpSync("content/courses", dir, { recursive: true });
  process.env.E2E_COURSES_DIR = dir;
}
const coursesDir = process.env.E2E_COURSES_DIR;
process.env.E2E_FAKE_LOG ??= path.join(coursesDir, "..", `${path.basename(coursesDir)}-claude-calls.log`);

const launchOptions = process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {};

export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  reporter: [["list"]],
  use: { trace: "retain-on-failure", launchOptions },
  projects: [
    { name: "static", testMatch: /static\..*spec\.ts/, use: { ...devices["Desktop Chrome"], baseURL: "http://127.0.0.1:4310" } },
    { name: "server", testMatch: /server\..*spec\.ts/, use: { ...devices["Desktop Chrome"], baseURL: "http://127.0.0.1:4311" } },
  ],
  webServer: [
    { command: "node e2e/static-server.mjs out-e2e 4310", url: "http://127.0.0.1:4310/", reuseExistingServer: false },
    {
      command: "npx next start -H 127.0.0.1 -p 4311",
      url: "http://127.0.0.1:4311/api/health/",
      reuseExistingServer: false,
      env: {
        COURSES_DIR: coursesDir,
        CLAUDE_CLI_PATH: path.resolve("e2e/fixtures/fake-claude.mjs"),
        FAKE_CLAUDE_LOG: process.env.E2E_FAKE_LOG,
        ANTHROPIC_API_KEY: "",
      },
    },
  ],
});
