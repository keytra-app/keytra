import { revisionSource } from "@/db/schema";
import { apiError } from "@/lib/api/http";
import { requireProjectApi } from "@/lib/api/session";
import { getProjectTimeline } from "@/lib/rollback";

/** Project timeline: revision batches, newest first. ?limit=&cursor=&namespace=&source= */
export async function GET(request: Request, ctx: RouteContext<"/api/projects/[slug]/history">) {
  const access = await requireProjectApi((await ctx.params).slug);
  if (access instanceof Response) return access;

  const params = new URL(request.url).searchParams;
  const limit = Number(params.get("limit") ?? 20);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    return apiError(400, "limit must be between 1 and 100.");
  }
  const rawCursor = params.get("cursor");
  const cursor = rawCursor === null ? undefined : Number(rawCursor);
  if (cursor !== undefined && !(Number.isSafeInteger(cursor) && cursor > 0)) {
    return apiError(400, "Invalid cursor.");
  }
  const namespace = params.get("namespace") ?? undefined;
  const rawSource = params.get("source");
  const source = revisionSource.enumValues.find((s) => s === rawSource);
  if (rawSource !== null && !source) return apiError(400, "Invalid source.");

  const timeline = await getProjectTimeline({
    projectId: access.project.id,
    limit,
    cursor,
    namespace,
    source,
  });
  return Response.json(timeline, { headers: { "Cache-Control": "private, no-store" } });
}
