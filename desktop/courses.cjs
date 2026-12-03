/**
 * Copies the courses shipped with the app into the user's courses folder.
 *
 * A course is copied when the user has none, or when their copy is exactly the version we
 * installed last time (tracked in .bundled.json), so an app update can refresh a shipped course
 * but never overwrites a course the user generated, extended or edited.
 */
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const hashFile = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

function seedCourses(bundledDir, coursesDir) {
  fs.mkdirSync(coursesDir, { recursive: true });
  const manifestFile = path.join(coursesDir, ".bundled.json");
  let manifest = {};
  try {
    manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
  } catch {}
  const result = { copied: [], kept: [] };
  if (!fs.existsSync(bundledDir)) return result;
  for (const slug of fs.readdirSync(bundledDir)) {
    const src = path.join(bundledDir, slug, "course.json");
    if (!fs.existsSync(src)) continue;
    const dest = path.join(coursesDir, slug, "course.json");
    const bundledHash = hashFile(src);
    const userHash = fs.existsSync(dest) ? hashFile(dest) : null;
    const untouched = userHash === null || userHash === manifest[slug] || userHash === bundledHash;
    if (untouched && userHash !== bundledHash) {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(src, dest);
      result.copied.push(slug);
    } else if (!untouched) {
      result.kept.push(slug);
    }
    if (untouched) manifest[slug] = bundledHash;
  }
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2));
  return result;
}

module.exports = { seedCourses };
