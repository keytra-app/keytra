import { eq } from "drizzle-orm";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { apiError } from "@/lib/api/http";
import { requireProjectApi } from "@/lib/api/session";
import { AVATAR_COLORS, avatarUrl, isAvatarColor, readAvatarUpload } from "@/lib/avatars";
import { revalidateProject } from "@/lib/projects/lookup";

/**
 * Admin only. Multipart fields: `file` (PNG/WebP, max 128 KB) and/or `avatarColor`
 * (a preset key, or empty to clear it).
 */
export async function POST(request: Request, ctx: RouteContext<"/api/projects/[slug]/avatar">) {
  const access = await requireProjectApi((await ctx.params).slug, { admin: true });
  if (access instanceof Response) return access;

  const upload = await readAvatarUpload(request);
  if (upload instanceof Response) return upload;

  const rawColor = upload.form.get("avatarColor");
  if (rawColor !== null && rawColor !== "" && !isAvatarColor(rawColor)) {
    return apiError(400, `avatarColor must be one of: ${AVATAR_COLORS.join(", ")}.`);
  }
  if (!upload.image && rawColor === null) return apiError(400, "file or avatarColor is required.");

  const changes: Partial<typeof projects.$inferInsert> = {};
  if (rawColor !== null) changes.avatarColor = rawColor || null;
  if (upload.image) {
    changes.avatarData = upload.image.data;
    changes.avatarMime = upload.image.mime;
    changes.avatarUpdatedAt = new Date();
  }
  const [row] = await db
    .update(projects)
    .set(changes)
    .where(eq(projects.id, access.project.id))
    .returning({ avatarColor: projects.avatarColor, avatarUpdatedAt: projects.avatarUpdatedAt });

  revalidateProject(access.project.slug);
  return Response.json({
    url: avatarUrl("project", access.project.id, row.avatarUpdatedAt),
    avatarColor: row.avatarColor,
  });
}

/** Removes the image; the monogram color stays. */
export async function DELETE(_: Request, ctx: RouteContext<"/api/projects/[slug]/avatar">) {
  const access = await requireProjectApi((await ctx.params).slug, { admin: true });
  if (access instanceof Response) return access;

  await db
    .update(projects)
    .set({ avatarData: null, avatarMime: null, avatarUpdatedAt: null })
    .where(eq(projects.id, access.project.id));
  revalidateProject(access.project.slug);
  return Response.json({ url: null });
}
