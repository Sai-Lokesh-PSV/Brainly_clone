import { NextResponse } from "next/server";
import { findClaudeCli } from "@/lib/providers";

export const dynamic = "force-dynamic";

/** Tells the app whether generation and hints are available, and how Claude is reached. */
export function GET() {
  const cli = findClaudeCli();
  const hasKey = Boolean(process.env.ANTHROPIC_API_KEY);
  return NextResponse.json({
    generation: Boolean(cli) || hasKey,
    hints: Boolean(cli) || hasKey,
    custom: Boolean(cli) || hasKey,
    provider: cli ? "cli" : hasKey ? "api" : null,
    cli: cli?.label ?? null,
  });
}
