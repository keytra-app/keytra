import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { apiError } from "@/lib/api/http";
import { getCurrentUser, UUID_RE } from "@/lib/auth/session";
import { avatarResponse } from "@/lib/avatars";

export async function GET(_: Request, ctx: RouteContext<"/api/avatars/user/[id]">) {
  if (!(await getCurrentUser())) return apiError(401, "Not signed in.");
  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) return apiError(404, "No avatar.");

  const [row] = await db
    .select({ avatarData: users.avatarData, avatarMime: users.avatarMime })
    .from(users)
    .where(eq(users.id, id))
    .limit(1);
  return row ? avatarResponse(row) : apiError(404, "No avatar.");
}
