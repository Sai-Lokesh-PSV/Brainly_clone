import { NextResponse } from "next/server";
import { getJob, queuePosition } from "@/lib/jobs";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const job = getJob((await params).id);
  if (!job) return NextResponse.json({ error: "Job not found" }, { status: 404 });
  return NextResponse.json({
    status: job.status,
    slug: job.slug,
    topic: job.topic,
    log: job.log.slice(-40),
    error: job.error,
    flagged: job.flagged,
    queuePosition: job.status === "queued" ? queuePosition(job.id) + 1 : 0,
  });
}
