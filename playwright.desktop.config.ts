import { defineConfig } from "@playwright/test";

/**
 * Tests the packaged desktop app (run `npm run desktop:dist` or `electron-builder --dir` first).
 * DESKTOP_APP overrides the path to the app executable.
 */
export default defineConfig({
  testDir: "e2e-desktop",
  timeout: 120_000,
  workers: 1,
  reporter: [["list"]],
});
