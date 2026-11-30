import type { RollbackFilter, RollbackScope } from "@/lib/rollback";
import { apiError, isValidNamespace } from "./http";
import { readJsonBody, requireProjectApi } from "./session";

const SCOPES: readonly RollbackScope[] = ["project", "namespace", "key"];
const CHANGE_ID_RE = /^[0-9a-f]{16}$/;
const MAX_SELECTED = 100_000;

const isText = (v: unknown, max: number): v is string =>
  typeof v === "string" && v.length > 0 && v.length <= max && !v.includes("\0");

/**
 * Shared guard of the rollback routes. Project and namespace scope need an admin; key scope
 * needs project access, and non-admins only roll back translations (they can't edit keys).
 */
export async function parseRollbackRequest(
  request: Request,
  slug: string,
): Promise<
  | {
      filter: RollbackFilter & { selectedChangeIds?: string[] };
      user: { id: string; name: string };
      projectSlug: string;
    }
  | Response
> {
  const body = await readJsonBody(request);
  if (body instanceof Response) return body;

  const scope = SCOPES.find((s) => s === body.scope);
  if (!scope) return apiError(400, 'scope must be "project", "namespace" or "key".');

  const access = await requireProjectApi(slug, { admin: scope !== "key" });
  if (access instanceof Response) return access;

  const targetTimestamp =
    typeof body.targetTimestamp === "string" ? new Date(body.targetTimestamp) : null;
  if (!targetTimestamp || Number.isNaN(targetTimestamp.getTime())) {
    return apiError(400, "targetTimestamp must be an ISO 8601 date.");
  }

  const { namespace, keyName, locale, selectedChangeIds } = body;
  if (scope !== "project" && !(typeof namespace === "string" && isValidNamespace(namespace))) {
    return apiError(400, "A valid namespace is required for this scope.");
  }
  if (scope === "key" && !isText(keyName, 512)) {
    return apiError(400, "keyName is required for scope key.");
  }
  if (locale !== undefined && !isText(locale, 100)) return apiError(400, "Invalid locale.");
  if (
    selectedChangeIds !== undefined &&
    !(
      Array.isArray(selectedChangeIds) &&
      selectedChangeIds.length <= MAX_SELECTED &&
      selectedChangeIds.every((id) => typeof id === "string" && CHANGE_ID_RE.test(id))
    )
  ) {
    return apiError(400, "selectedChangeIds must be a list of change ids.");
  }

  return {
    filter: {
      projectId: access.project.id,
      targetTimestamp,
      scope,
      namespace: scope === "project" ? undefined : (namespace as string),
      keyName: scope === "key" ? (keyName as string) : undefined,
      locale: locale as string | undefined,
      translationsOnly: access.user.role !== "admin",
      selectedChangeIds: selectedChangeIds as string[] | undefined,
    },
    user: access.user,
    projectSlug: access.project.slug,
  };
}
