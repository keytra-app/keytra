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
        title="Einladung ungültig"
        description="Der Link ist abgelaufen, wurde widerrufen oder bereits genutzt."
      >
        <Link href="/login" className={buttonClasses({ size: "md", className: "w-full" })}>
          Zur Anmeldung
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthForm
      title="Einladung annehmen"
      description={`Du wirst als ${role === "admin" ? "Admin" : "Translator"} angelegt.`}
      action={acceptInviteAction.bind(null, token)}
      fields={["name", "email", "new-password"]}
      submitLabel="Account erstellen"
    />
  );
}
