import { and, eq, gt, isNull } from "drizzle-orm";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { AuthCard } from "@/components/ui/auth-card";
import { buttonClasses } from "@/components/ui/button";
import { db } from "@/db";
import { passwordResets } from "@/db/schema";
import { resetPasswordAction } from "@/lib/auth/actions";
import { sha256 } from "@/lib/auth/crypto";

export default async function ResetPasswordPage({ params }: PageProps<"/reset/[token]">) {
  const { token } = await params;
  const [reset] = await db
    .select({ id: passwordResets.id })
    .from(passwordResets)
    .where(
      and(
        eq(passwordResets.tokenHash, sha256(token)),
        isNull(passwordResets.usedAt),
        gt(passwordResets.expiresAt, new Date()),
      ),
    )
    .limit(1);

  if (!reset) {
    return (
      <AuthCard
        title="Invalid link"
        description="This link has expired or has already been used. Ask an admin for a new one."
      >
        <Link href="/login" className={buttonClasses({ size: "md", className: "w-full" })}>
          Back to sign in
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthForm
      title="New password"
      description="You’ll be signed out on all devices and signed in here."
      action={resetPasswordAction.bind(null, token)}
      fields={["new-password"]}
      submitLabel="Set password"
    />
  );
}
