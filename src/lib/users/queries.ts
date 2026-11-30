import { and, asc, desc, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db";
import { invites, users } from "@/db/schema";
import type { Role } from "@/lib/auth/session";
import { avatarUrl } from "@/lib/avatars";

export type UserListRow = {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
  avatarUrl: string | null;
};

export type OpenInviteRow = {
  id: string;
  role: Role;
  creatorName: string;
  creatorAvatarUrl: string | null;
  createdAt: string;
  expiresAt: string;
};

export async function getUsersAndOpenInvites(): Promise<{
  users: UserListRow[];
  invites: OpenInviteRow[];
}> {
  const [userRows, inviteRows] = await Promise.all([
    db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
        createdAt: users.createdAt,
        avatarUpdatedAt: users.avatarUpdatedAt,
      })
      .from(users)
      .orderBy(asc(users.createdAt)),
    db
      .select({
        id: invites.id,
        role: invites.role,
        creatorName: users.name,
        creatorId: users.id,
        creatorAvatarUpdatedAt: users.avatarUpdatedAt,
        createdAt: invites.createdAt,
        expiresAt: invites.expiresAt,
      })
      .from(invites)
      .innerJoin(users, eq(users.id, invites.createdBy))
      .where(and(isNull(invites.usedAt), gt(invites.expiresAt, new Date())))
      .orderBy(desc(invites.createdAt)),
  ]);

  return {
    users: userRows.map(({ avatarUpdatedAt, ...u }) => ({
      ...u,
      createdAt: u.createdAt.toISOString(),
      avatarUrl: avatarUrl("user", u.id, avatarUpdatedAt),
    })),
    invites: inviteRows.map(({ creatorId, creatorAvatarUpdatedAt, ...inv }) => ({
      ...inv,
      creatorAvatarUrl: avatarUrl("user", creatorId, creatorAvatarUpdatedAt),
      createdAt: inv.createdAt.toISOString(),
      expiresAt: inv.expiresAt.toISOString(),
    })),
  };
}

export async function getUserAvatarUrl(userId: string): Promise<string | null> {
  const [row] = await db
    .select({ avatarUpdatedAt: users.avatarUpdatedAt })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return avatarUrl("user", userId, row?.avatarUpdatedAt ?? null);
}
