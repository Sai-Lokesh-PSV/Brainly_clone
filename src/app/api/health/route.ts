import { NextResponse } from "next/server";
import { spawnSync } from "node:child_process";

export const dynamic = "force-dynamic";

/** Tells the page whether in-app generation is available, and through which provider. */
export function GET() {
  const bin = process.env.CLAUDE_CLI_PATH || "claude";
  const cli = spawnSync(bin, ["--version"], { encoding: "utf8", timeout: 5000 });
  const hasCli = !cli.error && cli.status === 0;
  const hasKey = Boolean(process.env.ANTHROPIC_API_KEY);
  return NextResponse.json({
    generation: hasCli || hasKey,
    hints: hasCli || hasKey,
    provider: hasCli ? "cli" : hasKey ? "api" : null,
  });
}
