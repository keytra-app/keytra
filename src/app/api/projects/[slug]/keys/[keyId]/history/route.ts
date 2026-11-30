import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { revisions, translationKeys } from "@/db/schema";
import { apiError } from "@/lib/api/http";
import { requireProjectApi } from "@/lib/api/session";
import { UUID_RE } from "@/lib/auth/session";
import { getKeyHistory } from "@/lib/rollback";

/** Full history of one key, oldest first. Works for deleted keys too. ?locale= */
export async function GET(
  request: Request,
  ctx: RouteContext<"/api/projects/[slug]/keys/[keyId]/history">,
) {
  const { slug, keyId } = await ctx.params;
  const access = await requireProjectApi(slug);
  if (access instanceof Response) return access;
  if (!UUID_RE.test(keyId)) return apiError(404, "Unknown key.");

  const projectId = access.project.id;
  const [live] = await db
    .select({ namespace: translationKeys.namespace, keyName: translationKeys.key })
    .from(translationKeys)
    .where(and(eq(translationKeys.id, keyId), eq(translationKeys.projectId, projectId)))
    .limit(1);
  // A deleted key is only known through its revisions.
  const [known] = live
    ? [live]
    : await db
        .select({ namespace: revisions.namespace, keyName: revisions.keyName })
        .from(revisions)
        .where(and(eq(revisions.projectId, projectId), eq(revisions.keyId, keyId)))
        .orderBy(desc(revisions.id))
        .limit(1);
  if (!known) return apiError(404, "Unknown key.");

  const locale = new URL(request.url).searchParams.get("locale") ?? undefined;
  const history = await getKeyHistory({ projectId, ...known, locale });
  return Response.json(
    { ...known, revisions: history },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
