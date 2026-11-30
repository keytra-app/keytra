"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { FormError } from "@/components/ui/form-error";
import { LinkIcon } from "@/components/ui/icons";
import { FieldLabel } from "@/components/ui/input";
import { Modal, ModalActions } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { createInvite } from "@/lib/auth/actions";
import type { Role } from "@/lib/auth/session";
import { RoleSelect } from "./role-select";

/** Mount only while open: the one-time link is gone once the modal closes. */
export function InviteModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { toast } = useToast();
  const [role, setRole] = useState<Role>("translator");
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const fd = new FormData();
    fd.set("role", role);

    startTransition(async () => {
      const result = await createInvite(undefined, fd);
      if (result?.error) {
        setError(result.error);
        return;
      }
      if (result?.link) {
        setLink(result.link);
        try {
          await navigator.clipboard.writeText(result.link);
          toast("Invite link created and copied to the clipboard.");
        } catch {
          toast("Invite link created.");
        }
        router.refresh();
      }
    });
  }

  return (
    <Modal
      open
      onClose={() => !pending && onClose()}
      title="Invite member"
      description="Single-use invite link, valid for 7 days, no email is sent."
    >
      {link ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E8E8EC] bg-[#FAFAFC] py-2 pr-2 pl-3">
            <code className="truncate font-mono text-xs text-[#141416] select-all">{link}</code>
            <CopyButton value={link} toastMessage="Invite link copied." />
          </div>
          <p className="text-xs text-[#71717A]">
            Copy the link now. It won’t be shown again after closing.
          </p>
          <ModalActions>
            <Button variant="primary" onClick={onClose}>
              Done
            </Button>
          </ModalActions>
        </div>
      ) : (
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="space-y-1.5">
            <FieldLabel htmlFor="invite-role">Role</FieldLabel>
            <RoleSelect id="invite-role" value={role} onChange={setRole} disabled={pending} />
          </div>
          <FormError>{error}</FormError>
          <ModalActions>
            <Button variant="ghost" onClick={onClose} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={pending}>
              <LinkIcon className="h-3.5 w-3.5" />
              <span>{pending ? "Creating link…" : "Create link"}</span>
            </Button>
          </ModalActions>
        </form>
      )}
    </Modal>
  );
}
