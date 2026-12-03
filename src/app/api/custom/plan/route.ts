import { makePlan } from "@/lib/custom";
import { handle } from "@/lib/custom-http";

export const dynamic = "force-dynamic";

/** POST { request, questions, answers, previous?, change?, revision? } → { plan } */
export const POST = (req: Request) => handle(req, async (body) => ({ body: { plan: await makePlan(body) } }));
