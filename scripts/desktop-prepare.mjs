/**
 * Gets the build output ready for the desktop app (run after `next build`):
 * - copies the static assets into the standalone server, which doesn't include them itself
 * - bundles the course generator into one file the app runs with its own runtime
 */
import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";

const root = process.cwd();
const standalone = path.join(root, ".next", "standalone");
if (!fs.existsSync(path.join(standalone, "server.js"))) {
  console.error("✗ .next/standalone/server.js is missing. Run `next build` first.");
  process.exit(1);
}

fs.rmSync(path.join(standalone, ".next", "static"), { recursive: true, force: true });
fs.cpSync(path.join(root, ".next", "static"), path.join(standalone, ".next", "static"), { recursive: true });
if (fs.existsSync(path.join(root, "public"))) fs.cpSync(path.join(root, "public"), path.join(standalone, "public"), { recursive: true });
// The server reads courses from COURSES_DIR; don't ship a stray copy inside it.
fs.rmSync(path.join(standalone, "content"), { recursive: true, force: true });

await build({
  entryPoints: [path.join(root, "scripts", "generate.ts")],
  outfile: path.join(root, "dist", "generate.cjs"),
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node20",
  logLevel: "warning",
  alias: { "@": path.join(root, "src") },
});

console.log("✓ desktop build ready: .next/standalone (server) and dist/generate.cjs (generator)");
