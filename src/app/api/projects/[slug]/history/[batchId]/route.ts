import { apiError } from "@/lib/api/http";
import { requireProjectApi } from "@/lib/api/session";
import { UUID_RE } from "@/lib/auth/session";
import { getBatchRevisions } from "@/lib/rollback";

const MAX_REVISIONS = 200;

/** The single changes of one timeline batch (first 200), for the expandable preview. */
export async function GET(_: Request, ctx: RouteContext<"/api/projects/[slug]/history/[batchId]">) {
  const { slug, batchId } = await ctx.params;
  const access = await requireProjectApi(slug);
  if (access instanceof Response) return access;
  if (!UUID_RE.test(batchId)) return apiError(404, "Unknown batch.");

  const revisions = await getBatchRevisions(access.project.id, batchId, MAX_REVISIONS);
  return Response.json({ revisions }, { headers: { "Cache-Control": "private, no-store" } });
}
