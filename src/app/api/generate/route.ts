import { NextResponse } from "next/server";
import { courseExists, enqueue, slugify } from "@/lib/jobs";

export const dynamic = "force-dynamic";

const LEVELS = new Set(["beginner", "intermediate", "advanced"]);

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const { topic: rawTopic, level = "beginner", size = "short" } = (body ?? {}) as Record<string, unknown>;

  const topic = typeof rawTopic === "string" ? rawTopic.replace(/\s+/g, " ").trim() : "";
  if (topic.length < 2 || topic.length > 100) {
    return NextResponse.json({ error: "Please enter a topic between 2 and 100 characters." }, { status: 400 });
  }
  if (typeof level !== "string" || !LEVELS.has(level)) {
    return NextResponse.json({ error: "Unknown level." }, { status: 400 });
  }
  const slug = slugify(topic);
  if (!slug) return NextResponse.json({ error: "Please use letters or numbers in the topic." }, { status: 400 });
  if (courseExists(slug)) return NextResponse.json({ existing: true, slug });

  const [units, lessons] = size === "full" ? [4, 3] : [2, 2];
  const job = enqueue({ topic, level, units, lessons });
  return NextResponse.json({ jobId: job.id, slug: job.slug }, { status: 202 });
}
