import { apiError } from "@/lib/api/http";
import { parseRollbackRequest } from "@/lib/api/rollback-request";
import { revalidateProject } from "@/lib/projects/lookup";
import { executeRollback } from "@/lib/rollback";

/** Applies the (optionally narrowed) diff atomically; recorded as one revertible batch. */
export async function POST(
  request: Request,
  ctx: RouteContext<"/api/projects/[slug]/rollback/execute">,
) {
  const parsed = await parseRollbackRequest(request, (await ctx.params).slug);
  if (parsed instanceof Response) return parsed;
  const { filter, user, projectSlug } = parsed;

  const result = await executeRollback({ ...filter, actor: { id: user.id, label: user.name } });
  if (!result.batchId) return apiError(409, "Nothing to roll back.");
  revalidateProject(projectSlug);
  return Response.json(result);
}
