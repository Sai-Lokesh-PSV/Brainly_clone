import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { beforeEach, describe, expect, it } from "vitest";

const { seedCourses } = createRequire(import.meta.url)("../desktop/courses.cjs") as {
  seedCourses: (bundled: string, courses: string) => { copied: string[]; kept: string[] };
};

let bundled: string, user: string;
const write = (dir: string, slug: string, body: string) => {
  fs.mkdirSync(path.join(dir, slug), { recursive: true });
  fs.writeFileSync(path.join(dir, slug, "course.json"), body);
};
const read = (slug: string) => fs.readFileSync(path.join(user, slug, "course.json"), "utf8");

beforeEach(() => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "la-seed-"));
  bundled = path.join(root, "bundled");
  user = path.join(root, "user");
  write(bundled, "fractions", "v1");
});

describe("desktop course seeding", () => {
  it("copies shipped courses on first run", () => {
    expect(seedCourses(bundled, user).copied).toEqual(["fractions"]);
    expect(read("fractions")).toBe("v1");
  });

  it("updates a shipped course the user hasn't changed", () => {
    seedCourses(bundled, user);
    write(bundled, "fractions", "v2");
    expect(seedCourses(bundled, user).copied).toEqual(["fractions"]);
    expect(read("fractions")).toBe("v2");
  });

  it("never overwrites a course the user changed (e.g. extended it)", () => {
    seedCourses(bundled, user);
    write(user, "fractions", "my extended version");
    write(bundled, "fractions", "v2");
    expect(seedCourses(bundled, user)).toEqual({ copied: [], kept: ["fractions"] });
    expect(read("fractions")).toBe("my extended version");
    // ...even on later runs.
    write(bundled, "fractions", "v3");
    seedCourses(bundled, user);
    expect(read("fractions")).toBe("my extended version");
  });

  it("leaves courses the user generated alone", () => {
    seedCourses(bundled, user);
    write(user, "my-topic", "generated");
    seedCourses(bundled, user);
    expect(read("my-topic")).toBe("generated");
  });

  it("keeps a user's course that has the same slug as a newly shipped one", () => {
    write(user, "photosynthesis", "mine");
    write(bundled, "photosynthesis", "shipped");
    expect(seedCourses(bundled, user).kept).toContain("photosynthesis");
    expect(read("photosynthesis")).toBe("mine");
  });

  it("is a no-op when nothing changed", () => {
    seedCourses(bundled, user);
    expect(seedCourses(bundled, user)).toEqual({ copied: [], kept: [] });
  });
});
