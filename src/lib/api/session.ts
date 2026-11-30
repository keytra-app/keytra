import { eq } from "drizzle-orm";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { canAccessProject, type CurrentUser, getCurrentUser } from "@/lib/auth/session";
import { apiError } from "./http";

/**
 * Route Handler counterpart of requireProjectAccess / requireAdmin: answers with JSON errors
 * instead of redirects. Unknown and forbidden projects look the same (404).
 */
export async function requireProjectApi(
  slug: string,
  { admin = false }: { admin?: boolean } = {},
): Promise<{ user: CurrentUser; project: { id: string; slug: string } } | Response> {
  const user = await getCurrentUser();
  if (!user) return apiError(401, "Not signed in.");

  const [project] = await db
    .select({ id: projects.id, slug: projects.slug, translatorAccess: projects.translatorAccess })
    .from(projects)
    .where(eq(projects.slug, slug))
    .limit(1);
  if (!project || !(await canAccessProject(user, project))) {
    return apiError(404, "Unknown project.");
  }
  if (admin && user.role !== "admin") return apiError(403, "Admin role required.");
  return { user, project: { id: project.id, slug: project.slug } };
}

/** JSON bodies force a CORS preflight, so other origins can't trigger session-authed writes. */
export async function readJsonBody(request: Request): Promise<Record<string, unknown> | Response> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return apiError(415, "Content-Type must be application/json.");
  }
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return apiError(400, "Body must be a JSON object.");
  }
  return body as Record<string, unknown>;
}
