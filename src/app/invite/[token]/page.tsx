import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { AuthCard } from "@/components/ui/auth-card";
import { buttonClasses } from "@/components/ui/button";
import { findOpenInviteRole } from "@/lib/auth/accounts";
import { acceptInviteAction } from "@/lib/auth/actions";

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const role = await findOpenInviteRole(token);

  if (!role) {
    return (
      <AuthCard
        title="Invalid invite"
        description="This link has expired, was revoked or has already been used."
      >
        <Link href="/login" className={buttonClasses({ size: "md", className: "w-full" })}>
          Back to sign in
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthForm
      title="Accept invite"
      description={`You’ll join as ${role === "admin" ? "an admin" : "a translator"}.`}
      action={acceptInviteAction.bind(null, token)}
      fields={["name", "email", "new-password"]}
      submitLabel="Create account"
    />
  );
}
