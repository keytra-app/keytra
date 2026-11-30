"use client";

import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { AvatarUploader, sendAvatar } from "@/components/ui/avatar-uploader";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { FieldLabel, Input } from "@/components/ui/input";
import {
  changePasswordAction,
  type ProfileState,
  updateProfileNameAction,
} from "@/lib/auth/actions";

const PANEL =
  "space-y-5 rounded-2xl border border-[#E8E8EC] bg-white p-6 shadow-[var(--shadow-panel)]";

function Success({ state }: { state: ProfileState }) {
  return (
    <p role="status" className="mr-auto text-xs text-[#1B7A43]">
      {state?.success}
    </p>
  );
}

export function ProfileView({
  name,
  email,
  avatarUrl,
}: {
  name: string;
  email: string;
  avatarUrl: string | null;
}) {
  const router = useRouter();
  const [nameState, nameAction, namePending] = useActionState(updateProfileNameAction, undefined);
  const [pwState, pwAction, pwPending] = useActionState(changePasswordAction, undefined);

  async function changeAvatar(change: Parameters<typeof sendAvatar>[1]) {
    const error = await sendAvatar("/api/profile/avatar", change);
    if (!error) router.refresh();
    return error;
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 px-6 py-8">
      <section className={PANEL}>
        <div>
          <h1 className="text-sm font-semibold text-[#141416]">Profile</h1>
          <p className="text-xs text-[#71717A]">How you appear to your team.</p>
        </div>
        <AvatarUploader
          src={avatarUrl}
          name={name}
          round
          onImage={(image) => changeAvatar({ image })}
          onRemove={() => changeAvatar("remove")}
        />
        <form action={nameAction} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel htmlFor="profile-name">Display Name</FieldLabel>
              <Input id="profile-name" name="name" defaultValue={name} required maxLength={100} />
            </div>
            <div className="space-y-1.5">
              <FieldLabel htmlFor="profile-email">Email</FieldLabel>
              <Input id="profile-email" value={email} disabled readOnly />
            </div>
          </div>
          <FormError>{nameState?.error}</FormError>
          <div className="flex items-center justify-end gap-3">
            <Success state={nameState} />
            <Button type="submit" variant="primary" size="sm" disabled={namePending}>
              Save changes
            </Button>
          </div>
        </form>
      </section>

      <section className={PANEL}>
        <div>
          <h2 className="text-sm font-semibold text-[#141416]">Security</h2>
          <p className="text-xs text-[#71717A]">Use at least 8 characters.</p>
        </div>
        <form action={pwAction} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel htmlFor="profile-current">Current password</FieldLabel>
              <Input
                id="profile-current"
                name="current"
                type="password"
                autoComplete="current-password"
                required
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel htmlFor="profile-new">New password</FieldLabel>
              <Input
                id="profile-new"
                name="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
              />
            </div>
          </div>
          <FormError>{pwState?.error}</FormError>
          <div className="flex items-center justify-end gap-3">
            <Success state={pwState} />
            <Button type="submit" variant="primary" size="sm" disabled={pwPending}>
              Change password
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}
