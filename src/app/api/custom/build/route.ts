import { buildCustom } from "@/lib/custom";
import { handle } from "@/lib/custom-http";

export const dynamic = "force-dynamic";

/** POST { request, plan } → 202 { jobId, slug }. Progress is read from /api/jobs/<id>. */
export const POST = (req: Request) =>
  handle(req, async (body) => {
    const job = buildCustom(body);
    return { status: 202, body: { jobId: job.id, slug: job.slug } };
  });
