import { parseRollbackRequest } from "@/lib/api/rollback-request";
import { computeRollbackPreview } from "@/lib/rollback";

/** Diff between now and `targetTimestamp`. Changes nothing. */
export async function POST(
  request: Request,
  ctx: RouteContext<"/api/projects/[slug]/rollback/preview">,
) {
  const parsed = await parseRollbackRequest(request, (await ctx.params).slug);
  if (parsed instanceof Response) return parsed;
  return Response.json(await computeRollbackPreview(parsed.filter));
}
