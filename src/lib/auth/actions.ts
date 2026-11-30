"use server";

import { and, eq, gt, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { invites, passwordResets, sessions, users } from "@/db/schema";
import type { ActionResult, FormState } from "@/lib/action-result";
import { getAppUrl } from "@/lib/app-url";
import { createFirstAdmin, createUserFromInvite } from "./accounts";
import { generateToken, hashPassword, sha256, verifyPassword } from "./crypto";
import { clearFailures, isRateLimited, recordFailure } from "./rate-limit";
import {
  createSession,
  destroySession,
  hasAnyUsers,
  isRole,
  normalizeEmail,
  requireAdmin,
  requireAuth,
  UUID_RE,
} from "./session";

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 24 * 60 * 60 * 1000;
const TOO_MANY_ATTEMPTS = { error: "Too many failed attempts. Try again in 15 minutes." };

function readNewPassword(formData: FormData): string | null {
  const password = String(formData.get("password") ?? "");
  // Upper bound keeps scrypt cost bounded for hostile input.
  return password.length < 8 || password.length > 256 ? null : password;
}
const SETUP_DONE = { error: "403: Setup is already complete." };
const INVALID_CREDENTIALS = { error: "Incorrect email or password." };

// Used when the email is unknown so login timing doesn't reveal which accounts exist.
let dummyHash: Promise<string> | undefined;

async function readNewAccount(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const password = readNewPassword(formData);

  if (!name || name.length > 100) return { error: "Enter a name (max. 100 characters)." };
  if (!/^[^\s@]+@[^\s@]+$/.test(email) || email.length > 254) {
    return { error: "Invalid email address." };
  }
  if (!password) return { error: "Password must be 8–256 characters." };
  return { user: { name, email, passwordHash: await hashPassword(password) } };
}

export async function setupAction(_prev: FormState, formData: FormData): Promise<FormState> {
  if (await hasAnyUsers()) return SETUP_DONE;

  const account = await readNewAccount(formData);
  if ("error" in account) return account;

  const userId = await createFirstAdmin(account.user);
  if (!userId) return SETUP_DONE;

  await createSession(userId);
  redirect("/");
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const password = String(formData.get("password") ?? "");
  if (!email || !password || password.length > 256) return INVALID_CREDENTIALS;

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const limitKey = `${email}|${ip}`;
  // x-forwarded-for is spoofable without a proxy, so each account also has a looser overall cap.
  const accountKey = `account|${email}`;
  if (isRateLimited(limitKey) || isRateLimited(accountKey, Date.now(), 50)) {
    return TOO_MANY_ATTEMPTS;
  }

  const [user] = await db
    .select({ id: users.id, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  dummyHash ??= hashPassword("keytra-dummy-password");
  const ok = await verifyPassword(password, user?.passwordHash ?? (await dummyHash));
  if (!user || !ok) {
    recordFailure(limitKey);
    recordFailure(accountKey);
    return INVALID_CREDENTIALS;
  }

  clearFailures(limitKey);
  await createSession(user.id);
  redirect("/");
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/login");
}

export type CreateInviteState = { error?: string; link?: string } | undefined;

export async function createInvite(
  _prev: CreateInviteState,
  formData: FormData,
): Promise<CreateInviteState> {
  const admin = await requireAdmin();
  const role = formData.get("role");
  if (!isRole(role)) return { error: "Invalid role." };

  const token = generateToken();
  await db.insert(invites).values({
    tokenHash: sha256(token),
    role,
    createdBy: admin.id,
    expiresAt: new Date(Date.now() + INVITE_TTL_MS),
  });

  revalidatePath("/settings/users");
  return { link: `${getAppUrl()}/invite/${token}` };
}

/** Deletes an invite that hasn't been used yet. Used invites stay for the audit trail. */
export async function revokeInvite(inviteId: string): Promise<void> {
  await requireAdmin();
  if (!UUID_RE.test(inviteId)) return;
  await db.delete(invites).where(and(eq(invites.id, inviteId), isNull(invites.usedAt)));
  revalidatePath("/settings/users");
}

export async function acceptInviteAction(
  token: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const account = await readNewAccount(formData);
  if ("error" in account) return account;

  const result = await createUserFromInvite(token, account.user);
  if (!result.ok) {
    return result.reason === "email-taken"
      ? { error: "This email address is already taken." }
      : { error: "This invite is invalid, expired or already used." };
  }

  await createSession(result.userId);
  redirect("/");
}

/** Admin creates a single-use reset link for another user (no SMTP). */
export async function createPasswordResetAction(
  userId: string,
): Promise<ActionResult<{ link: string }>> {
  const admin = await requireAdmin();
  if (!UUID_RE.test(userId)) return { ok: false, error: "Invalid user ID." };
  if (userId === admin.id) {
    return { ok: false, error: "Change your own password in your profile." };
  }
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1);
  if (!user) return { ok: false, error: "User not found." };

  const token = generateToken();
  // Only the newest link stays valid.
  await db.delete(passwordResets).where(eq(passwordResets.userId, userId));
  await db.insert(passwordResets).values({
    tokenHash: sha256(token),
    userId,
    expiresAt: new Date(Date.now() + RESET_TTL_MS),
  });
  return { ok: true, link: `${getAppUrl()}/reset/${token}` };
}

export async function resetPasswordAction(
  token: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const password = readNewPassword(formData);
  if (!password) return { error: "Password must be 8–256 characters." };
  const passwordHash = await hashPassword(password);

  const userId = await db.transaction(async (tx) => {
    // Atomic claim: only one request can flip usedAt from null.
    const [reset] = await tx
      .update(passwordResets)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(passwordResets.tokenHash, sha256(token)),
          isNull(passwordResets.usedAt),
          gt(passwordResets.expiresAt, new Date()),
        ),
      )
      .returning({ userId: passwordResets.userId });
    if (!reset) return null;
    await tx.update(users).set({ passwordHash }).where(eq(users.id, reset.userId));
    // Log out everywhere: a reset usually means the old password is compromised or lost.
    await tx.delete(sessions).where(eq(sessions.userId, reset.userId));
    return reset.userId;
  });
  if (!userId) return { error: "This link is invalid, expired or already used." };

  await createSession(userId);
  redirect("/");
}

export type ProfileState = { error?: string; success?: string } | undefined;

export async function updateProfileNameAction(
  _prev: ProfileState,
  formData: FormData,
): Promise<ProfileState> {
  const user = await requireAuth();
  const name = String(formData.get("name") ?? "").trim();
  if (!name || name.length > 100) return { error: "Enter a name (max. 100 characters)." };
  await db.update(users).set({ name }).where(eq(users.id, user.id));
  revalidatePath("/", "layout");
  return { success: "Name saved." };
}

export async function changePasswordAction(
  _prev: ProfileState,
  formData: FormData,
): Promise<ProfileState> {
  const user = await requireAuth();
  const current = String(formData.get("current") ?? "");
  const password = readNewPassword(formData);
  if (!password) return { error: "New password must be 8–256 characters." };
  if (current.length > 256) return { error: "Current password is incorrect." };

  const limitKey = `pw-change|${user.id}`;
  if (isRateLimited(limitKey)) return TOO_MANY_ATTEMPTS;

  const [row] = await db
    .select({ passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, user.id))
    .limit(1);
  if (!row || !(await verifyPassword(current, row.passwordHash))) {
    recordFailure(limitKey);
    return { error: "Current password is incorrect." };
  }
  clearFailures(limitKey);

  await db
    .update(users)
    .set({ passwordHash: await hashPassword(password) })
    .where(eq(users.id, user.id));
  // Other devices are logged out; this one gets a fresh session.
  await db.delete(sessions).where(eq(sessions.userId, user.id));
  await createSession(user.id);
  return { success: "Password changed. Other devices were signed out." };
}
