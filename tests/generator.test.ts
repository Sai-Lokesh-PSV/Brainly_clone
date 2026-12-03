/**
 * Runs the real generator (scripts/generate.ts) end to end against a fake Claude CLI,
 * so it costs nothing and needs no sign-in.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { Course, lintCourse } from "@/lib/schema";

const root = process.cwd();
const fake = path.join(root, "e2e", "fixtures", "fake-claude.mjs");
const tsx = path.join(root, "node_modules", ".bin", "tsx");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "la-gen-test-"));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

function gen(args: string[], env: Record<string, string> = {}) {
  const log = path.join(tmp, `log-${Math.random().toString(36).slice(2)}`);
  const res = spawnSync(tsx, ["scripts/generate.ts", ...args], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, COURSES_DIR: tmp, CLAUDE_CLI_PATH: fake, FAKE_CLAUDE_LOG: log, ...env },
    timeout: 60_000,
  });
  const calls = fs.existsSync(log) ? fs.readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l) as string[]) : [];
  return { ...res, out: res.stdout + res.stderr, calls };
}

describe("course generator (fake Claude CLI)", () => {
  it("writes a valid course and a review file for flagged questions", () => {
    const r = gen(["Kitchen chemistry", "--provider", "cli", "--slug", "kitchen-chemistry"]);
    expect(r.status, r.out).toBe(0);
    const file = path.join(tmp, "kitchen-chemistry", "course.json");
    const course = Course.parse(JSON.parse(fs.readFileSync(file, "utf8")));
    expect(lintCourse(course)).toEqual([]);
    expect(course.units[0].lessons).toHaveLength(2);
    expect(course.units[0].lessons.every((l) => l.steps.length === 5)).toBe(true);
    const review = JSON.parse(fs.readFileSync(path.join(tmp, "kitchen-chemistry", "review.json"), "utf8"));
    expect(review.flagged.length).toBeGreaterThan(0);
    expect(r.out).toMatch(/need review/);
  });

  it("links only to courses that exist", () => {
    const course = Course.parse(JSON.parse(fs.readFileSync(path.join(tmp, "kitchen-chemistry", "course.json"), "utf8")));
    expect(course.category).toBe("Science");
    expect(course.next).not.toContain("no-such-course");
  });

  it("--extend keeps every existing lesson and adds new ones with unique ids", () => {
    const file = path.join(tmp, "kitchen-chemistry", "course.json");
    const before = Course.parse(JSON.parse(fs.readFileSync(file, "utf8")));
    const r = gen(["--extend", "kitchen-chemistry", "--add-units", "1", "--provider", "cli"]);
    expect(r.status, r.out).toBe(0);
    const after = Course.parse(JSON.parse(fs.readFileSync(file, "utf8")));
    expect(lintCourse(after)).toEqual([]);
    // Old units and lessons are untouched, in place.
    expect(after.units.slice(0, before.units.length)).toEqual(before.units);
    expect(after.units).toHaveLength(before.units.length + 1);
    const ids = after.units.flatMap((u) => u.lessons.map((l) => l.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(after.units.map((u) => u.id)).size).toBe(after.units.length);
    expect(after.units.at(-1)!.lessons.every((l) => l.steps.length > 0)).toBe(true);
    // 1 plan + 2 lessons + 2 answer checks: the old lessons are not rewritten or re-checked.
    expect(r.calls.length).toBe(5);
    expect({ ...after, units: [] }).toEqual({ ...before, units: [] });
  });

  it("--extend refuses an unknown course", () => {
    const r = gen(["--extend", "no-such-course", "--provider", "cli"]);
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/No course "no-such-course"/);
  });

  it("calls the CLI as a bare model provider: no tools, MCP, settings or saved sessions", () => {
    const r = gen(["Tea", "--provider", "cli", "--slug", "tea"]);
    expect(r.status, r.out).toBe(0);
    // 1 syllabus + 2 lessons + 2 answer checks
    expect(r.calls.length).toBe(5);
    for (const args of r.calls) {
      expect(args).toContain("-p");
      expect(args[args.indexOf("--tools") + 1]).toBe("");
      expect(args).toContain("--strict-mcp-config");
      expect(args[args.indexOf("--setting-sources") + 1]).toBe("");
      expect(args).toContain("--no-session-persistence");
      expect(args[args.indexOf("--output-format") + 1]).toBe("json");
    }
  });

  it("treats a hostile topic as plain text (no shell injection)", () => {
    const marker = path.join(tmp, "pwned");
    const r = gen([`Rust $(touch ${marker}) \`touch ${marker}\`; touch ${marker}`, "--provider", "cli"]);
    expect(r.status, r.out).toBe(0);
    expect(fs.existsSync(marker)).toBe(false);
  });

  it("fails clearly when the CLI isn't signed in", () => {
    const r = gen(["Anything", "--provider", "cli", "--slug", "anything"], { FAKE_CLAUDE_MODE: "fail" });
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/sign in/i);
    expect(fs.existsSync(path.join(tmp, "anything"))).toBe(false);
  });

  it("fails clearly when the CLI is missing", () => {
    const r = gen(["Anything", "--provider", "cli"], { CLAUDE_CLI_PATH: path.join(tmp, "no-such-claude") });
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/CLI not found/);
  });

  it("rejects a missing topic and an unknown provider", () => {
    expect(gen([]).status).toBe(1);
    const r = gen(["Topic", "--provider", "carrier-pigeon"]);
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/Unknown provider/);
  });
});
