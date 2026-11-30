import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { apiError } from "@/lib/api/http";
import { getCurrentUser } from "@/lib/auth/session";
import { avatarUrl, readAvatarUpload } from "@/lib/avatars";

/** Uploads the signed-in user's avatar (multipart field `file`, PNG/WebP, max 128 KB). */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return apiError(401, "Not signed in.");

  const upload = await readAvatarUpload(request);
  if (upload instanceof Response) return upload;
  if (!upload.image) return apiError(400, "file is required.");

  const avatarUpdatedAt = new Date();
  await db
    .update(users)
    .set({ avatarData: upload.image.data, avatarMime: upload.image.mime, avatarUpdatedAt })
    .where(eq(users.id, user.id));
  return Response.json({ url: avatarUrl("user", user.id, avatarUpdatedAt) });
}

export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) return apiError(401, "Not signed in.");

  await db
    .update(users)
    .set({ avatarData: null, avatarMime: null, avatarUpdatedAt: null })
    .where(eq(users.id, user.id));
  return Response.json({ url: null });
}
