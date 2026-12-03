import "server-only";
import { NextResponse } from "next/server";
import { CustomError } from "./custom-core";

const MAX_BODY = 100_000;

/** Shared JSON handling for the /api/custom routes: size limit, parsing, and errors as `{ error }`. */
export async function handle(req: Request, run: (body: Record<string, unknown>) => Promise<{ status?: number; body: unknown }>) {
  const text = await req.text();
  if (text.length > MAX_BODY) return NextResponse.json({ error: "That request is too large." }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  try {
    const out = await run(body as Record<string, unknown>);
    return NextResponse.json(out.body, { status: out.status ?? 200 });
  } catch (err) {
    if (err instanceof CustomError) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error("custom route failed:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
