"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { getInitials } from "@/components/dashboard/quick-actions-modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { TrashIcon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import type { Role } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { deleteUserAction, updateUserRoleAction } from "@/lib/users/actions";
import type { UserListRow } from "@/lib/users/queries";
import { RoleBadge, RoleSelect } from "./role-select";
import { AVATAR, HEAD_ROW, TD, TH } from "./table-styles";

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

  async function handleRoleChange(user: UserListRow, nextRole: Role) {
    if (user.id === currentUserId || user.role === nextRole) return;
    setUpdatingId(user.id);
    const result = await updateUserRoleAction(user.id, nextRole);
    setUpdatingId(null);

    if (!result.ok) {
      toast(result.error, "error");
      return;
    }
    toast(`Rolle von ${user.name} auf „${nextRole}“ geändert.`);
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
      toast(`Account „${target.name}“ gelöscht.`);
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
              <th className={TH}>Mitglied</th>
              <th className={TH}>Rolle</th>
              <th className={TH}>Beigetreten</th>
              <th className={`${TH} text-right`}>Aktionen</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFEFF3]">
            {users.map((user) => {
              const isSelf = user.id === currentUserId;

              return (
                <tr key={user.id} className="transition-colors hover:bg-[#FAFAFC]">
                  <td className={TD}>
                    <div className="flex items-center gap-3">
                      <span aria-hidden="true" className={AVATAR}>
                        {getInitials(user.name)}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[13px] font-medium text-[#141416]">
                            {user.name}
                          </span>
                          {isSelf && <Badge>Du</Badge>}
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
                          aria-label={`Rolle für ${user.name}`}
                          value={user.role}
                          disabled={updatingId === user.id}
                          onChange={(role) => handleRoleChange(user, role)}
                          className="!h-7 !w-32 !text-xs"
                        />
                        <Button
                          variant="danger"
                          size="xs"
                          onClick={() => setUserToDelete(user)}
                          aria-label={`${user.name} löschen`}
                        >
                          <TrashIcon className="h-3 w-3" />
                          <span>Löschen</span>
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

      <ConfirmModal
        open={Boolean(userToDelete)}
        onClose={() => setUserToDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Benutzer löschen"
        description={
          userToDelete
            ? `Der Account von ${userToDelete.name} (${userToDelete.email}) und alle aktiven Sitzungen werden sofort entfernt. Bestehende Übersetzungen bleiben erhalten.`
            : undefined
        }
        confirmLabel="Account löschen"
        pendingLabel="Lösche …"
        pending={pendingDelete}
      />
    </>
  );
}
