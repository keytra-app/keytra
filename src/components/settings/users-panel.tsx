"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { CopyButton } from "@/components/ui/copy-button";
import { LinkIcon, TrashIcon } from "@/components/ui/icons";
import { Modal, ModalActions } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { createPasswordResetAction } from "@/lib/auth/actions";
import type { Role } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { deleteUserAction, updateUserRoleAction } from "@/lib/users/actions";
import type { UserListRow } from "@/lib/users/queries";
import { RoleBadge, RoleSelect } from "./role-select";
import { HEAD_ROW, TD, TH } from "./table-styles";

export function UsersPanel({
  users,
  currentUserId,
}: {
  users: UserListRow[];
  currentUserId: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [userToDelete, setUserToDelete] = useState<UserListRow | null>(null);
  const [pendingDelete, startDeleteTransition] = useTransition();
  const [resetLink, setResetLink] = useState<{ name: string; link: string } | null>(null);

  async function handleResetLink(user: UserListRow) {
    setUpdatingId(user.id);
    const result = await createPasswordResetAction(user.id);
    setUpdatingId(null);
    if (!result.ok) return toast(result.error, "error");
    setResetLink({ name: user.name, link: result.link });
  }

  async function handleRoleChange(user: UserListRow, nextRole: Role) {
    if (user.id === currentUserId || user.role === nextRole) return;
    setUpdatingId(user.id);
    const result = await updateUserRoleAction(user.id, nextRole);
    setUpdatingId(null);

    if (!result.ok) {
      toast(result.error, "error");
      return;
    }
    toast(`Role of ${user.name} changed to “${nextRole}”.`);
    router.refresh();
  }

  function handleConfirmDelete() {
    if (!userToDelete) return;
    const target = userToDelete;

    startDeleteTransition(async () => {
      const result = await deleteUserAction(target.id);
      if (!result.ok) {
        toast(result.error, "error");
        return;
      }
      toast(`Account “${target.name}” deleted.`);
      setUserToDelete(null);
      router.refresh();
    });
  }

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className={HEAD_ROW}>
              <th className={TH}>Member</th>
              <th className={TH}>Role</th>
              <th className={TH}>Joined</th>
              <th className={`${TH} text-right`}>Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFEFF3]">
            {users.map((user) => {
              const isSelf = user.id === currentUserId;

              return (
                <tr key={user.id} className="transition-colors hover:bg-[#FAFAFC]">
                  <td className={TD}>
                    <div className="flex items-center gap-3">
                      <Avatar
                        src={user.avatarUrl}
                        name={user.name}
                        className="h-8 w-8 rounded-full text-[11px]"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[13px] font-medium text-[#141416]">
                            {user.name}
                          </span>
                          {isSelf && <Badge>You</Badge>}
                        </div>
                        <p className="truncate text-[11px] text-[#8E8E98]">{user.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className={TD}>
                    <RoleBadge role={user.role} />
                  </td>
                  <td className={`${TD} text-xs whitespace-nowrap text-[#52525B] tabular-nums`}>
                    {formatDate(user.createdAt)}
                  </td>
                  <td className={`${TD} text-right`}>
                    {isSelf ? (
                      <span className="text-xs text-[#8E8E98]">—</span>
                    ) : (
                      <div className="flex items-center justify-end gap-2">
                        <RoleSelect
                          aria-label={`Role for ${user.name}`}
                          value={user.role}
                          disabled={updatingId === user.id}
                          onChange={(role) => handleRoleChange(user, role)}
                          className="!h-7 !w-32 !text-xs"
                        />
                        <Button
                          variant="secondary"
                          size="xs"
                          disabled={updatingId === user.id}
                          onClick={() => handleResetLink(user)}
                          aria-label={`Password reset link for ${user.name}`}
                        >
                          <LinkIcon className="h-3 w-3" />
                          <span>Reset link</span>
                        </Button>
                        <Button
                          variant="danger"
                          size="xs"
                          onClick={() => setUserToDelete(user)}
                          aria-label={`Delete ${user.name}`}
                        >
                          <TrashIcon className="h-3 w-3" />
                          <span>Delete</span>
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {resetLink && (
        <Modal
          open
          onClose={() => setResetLink(null)}
          title="Password reset link"
          description={`Single-use link for ${resetLink.name}, valid for 24 hours. Older links no longer work.`}
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E8E8EC] bg-[#FAFAFC] py-2 pr-2 pl-3">
              <code className="truncate font-mono text-xs text-[#141416] select-all">
                {resetLink.link}
              </code>
              <CopyButton value={resetLink.link} toastMessage="Reset link copied." />
            </div>
            <p className="text-xs text-[#71717A]">
              Copy the link now. It won’t be shown again after closing.
            </p>
            <ModalActions>
              <Button variant="primary" onClick={() => setResetLink(null)}>
                Done
              </Button>
            </ModalActions>
          </div>
        </Modal>
      )}

      <ConfirmModal
        open={Boolean(userToDelete)}
        onClose={() => setUserToDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Delete user"
        description={
          userToDelete
            ? `The account of ${userToDelete.name} (${userToDelete.email}) and all active sessions are removed immediately. Existing translations are kept.`
            : undefined
        }
        confirmLabel="Delete account"
        pendingLabel="Deleting…"
        pending={pendingDelete}
      />
    </>
  );
}
