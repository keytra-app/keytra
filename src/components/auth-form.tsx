"use client";

import { useActionState } from "react";
import { AuthCard } from "@/components/ui/auth-card";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { FieldLabel, Input } from "@/components/ui/input";
import type { FormState } from "@/lib/action-result";

// Kept inside the client module: constants exported from a "use client" file
// would arrive in Server Components as client references, not objects.
const FIELDS = {
  name: { label: "Name", type: "text", autoComplete: "name" },
  email: { label: "Email", type: "email", autoComplete: "email" },
  password: { label: "Password", type: "password", autoComplete: "current-password" },
  "new-password": {
    label: "Password (min. 8 characters)",
    type: "password",
    autoComplete: "new-password",
  },
} as const;

export type FieldKey = keyof typeof FIELDS;

export function AuthForm({
  title,
  description,
  action,
  fields,
  submitLabel,
}: {
  title: string;
  description?: string;
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  fields: FieldKey[];
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);

  return (
    <AuthCard title={title} description={description}>
      <form action={formAction} className="space-y-4">
        {fields.map((key) => (
          <div key={key} className="space-y-1.5">
            <FieldLabel htmlFor={`auth-${key}`}>{FIELDS[key].label}</FieldLabel>
            <Input
              id={`auth-${key}`}
              name={key === "new-password" ? "password" : key}
              type={FIELDS[key].type}
              autoComplete={FIELDS[key].autoComplete}
              required
              minLength={key === "new-password" ? 8 : undefined}
            />
          </div>
        ))}

        <FormError>{state?.error}</FormError>

        <Button type="submit" variant="primary" size="md" className="w-full" disabled={pending}>
          {submitLabel}
        </Button>
      </form>
    </AuthCard>
  );
}
