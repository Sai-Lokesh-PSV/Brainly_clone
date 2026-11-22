/**
 * Two modes:
 * - Server (default: `npm run dev`, `npm run build && npm start`): includes the /api routes, so
 *   learners can request new topics, which are generated through the Claude CLI.
 * - Static (`npm run build:static`): plain HTML in out/ for free hosting. API routes live in
 *   `route.server.ts` files, which only count as routes in server mode, so they are left out here.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

const isStatic = process.env.STATIC_EXPORT === "1";
// GitHub Pages serves project sites under /<repo>/; the deploy workflow sets this.
const basePath = isStatic ? process.env.PAGES_BASE_PATH || "" : "";

/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(isStatic ? { output: "export" } : {}),
  basePath,
  trailingSlash: true,
  outputFileTracingRoot: path.dirname(fileURLToPath(import.meta.url)),
  pageExtensions: isStatic ? ["tsx", "ts"] : ["tsx", "ts", "server.ts"],
};

export default nextConfig;
