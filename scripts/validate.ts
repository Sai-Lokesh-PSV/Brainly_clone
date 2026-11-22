/**
 * Validates every content/courses/<slug>/course.json against the schema + semantic lint.
 * Runs automatically before `npm run build`.
 */
import fs from "node:fs";
import path from "node:path";
import { Course, lintCourse } from "../src/lib/schema";

const dir = path.join(process.cwd(), "content", "courses");
const slugs = fs.existsSync(dir) ? fs.readdirSync(dir).filter((d) => fs.statSync(path.join(dir, d)).isDirectory()) : [];

let failed = 0;
for (const slug of slugs) {
  const file = path.join(dir, slug, "course.json");
  if (!fs.existsSync(file)) {
    console.error(`✗ ${slug}: missing course.json`);
    failed++;
    continue;
  }
  const parsed = Course.safeParse(JSON.parse(fs.readFileSync(file, "utf8")));
  if (!parsed.success) {
    console.error(`✗ ${slug}: schema errors`);
    for (const issue of parsed.error.issues) console.error(`   ${issue.path.join(".")}: ${issue.message}`);
    failed++;
    continue;
  }
  const problems = lintCourse(parsed.data);
  if (parsed.data.slug !== slug) problems.push(`slug "${parsed.data.slug}" doesn't match folder "${slug}"`);
  if (problems.length) {
    console.error(`✗ ${slug}:`);
    problems.forEach((p) => console.error(`   ${p}`));
    failed++;
  } else {
    const lessons = parsed.data.units.reduce((n, u) => n + u.lessons.length, 0);
    console.log(`✓ ${slug} (${parsed.data.units.length} units, ${lessons} lessons)`);
  }
}

if (slugs.length === 0) console.log("No courses found in content/courses.");
process.exit(failed ? 1 : 0);
