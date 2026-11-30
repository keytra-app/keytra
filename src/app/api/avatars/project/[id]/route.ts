import { eq } from "drizzle-orm";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { apiError } from "@/lib/api/http";
import { canAccessProject, getCurrentUser, UUID_RE } from "@/lib/auth/session";
import { avatarResponse } from "@/lib/avatars";

export async function GET(_: Request, ctx: RouteContext<"/api/avatars/project/[id]">) {
  const user = await getCurrentUser();
  if (!user) return apiError(401, "Not signed in.");
  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) return apiError(404, "No avatar.");

  const [row] = await db
    .select({
      translatorAccess: projects.translatorAccess,
      avatarData: projects.avatarData,
      avatarMime: projects.avatarMime,
    })
    .from(projects)
    .where(eq(projects.id, id))
    .limit(1);
  // Forbidden projects look like missing avatars.
  if (!row || !(await canAccessProject(user, { id, ...row }))) return apiError(404, "No avatar.");
  return avatarResponse(row);
}
