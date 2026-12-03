/**
 * electron-builder leaves node_modules out of extraResources, but the bundled Next.js server needs
 * the trimmed node_modules that `next build` traced into .next/standalone. Copy them in here.
 */
const fs = require("node:fs");
const path = require("node:path");

exports.default = async function afterPack(context) {
  const resources =
    context.electronPlatformName === "darwin"
      ? path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`, "Contents", "Resources")
      : path.join(context.appOutDir, "resources");
  const from = path.join(context.packager.projectDir, ".next", "standalone", "node_modules");
  const to = path.join(resources, "server", "node_modules");
  if (!fs.existsSync(from)) throw new Error(`Missing ${from}. Run \`npm run desktop:prepare\` first.`);
  fs.rmSync(to, { recursive: true, force: true });
  fs.cpSync(from, to, { recursive: true, dereference: true });
  console.log(`  • copied server node_modules into ${path.relative(context.packager.projectDir, to)}`);
};
