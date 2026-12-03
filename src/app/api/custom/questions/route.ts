import { askQuestions } from "@/lib/custom";
import { handle } from "@/lib/custom-http";

export const dynamic = "force-dynamic";

/** POST { request } → { title, questions, source } */
export const POST = (req: Request) => handle(req, async (body) => ({ body: await askQuestions(body.request) }));
