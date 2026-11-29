"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { getInitials } from "@/components/dashboard/quick-actions-modal";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LinkIcon, TrashIcon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import { revokeInvite } from "@/lib/auth/actions";
import { formatDateTime } from "@/lib/format";
import type { OpenInviteRow } from "@/lib/users/queries";
import { RoleBadge } from "./role-select";
import { AVATAR, HEAD_ROW, TD, TH } from "./table-styles";

export function InvitesPanel({ invites }: { invites: OpenInviteRow[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [revokingId, setRevokingId] = useState<string | null>(null);

  async function handleRevoke(inviteId: string) {
    setRevokingId(inviteId);
    await revokeInvite(inviteId);
    setRevokingId(null);
    toast("Einladung widerrufen.");
    router.refresh();
  }

  if (invites.length === 0) {
    return (
      <EmptyState
        icon={<LinkIcon className="h-4.5 w-4.5" />}
        title="Keine offenen Einladungen"
        description="Über „Invite Member“ erstellst du einen einmaligen Link, der 7 Tage gültig ist."
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className={HEAD_ROW}>
            <th className={TH}>Eingeladen von</th>
            <th className={TH}>Rolle</th>
            <th className={TH}>Erstellt</th>
            <th className={TH}>Läuft ab</th>
            <th className={`${TH} text-right`}>Aktionen</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#EFEFF3]">
          {invites.map((invite) => (
            <tr key={invite.id} className="transition-colors hover:bg-[#FAFAFC]">
              <td className={TD}>
                <div className="flex items-center gap-3">
                  <span aria-hidden="true" className={AVATAR}>
                    {getInitials(invite.creatorName)}
                  </span>
                  <span className="truncate text-[13px] font-medium text-[#141416]">
                    {invite.creatorName}
                  </span>
                </div>
              </td>
              <td className={TD}>
                <RoleBadge role={invite.role} />
              </td>
              <td className={`${TD} text-xs whitespace-nowrap text-[#52525B] tabular-nums`}>
                {formatDateTime(invite.createdAt)}
              </td>
              <td className={`${TD} text-xs whitespace-nowrap text-[#52525B] tabular-nums`}>
                {formatDateTime(invite.expiresAt)}
              </td>
              <td className={`${TD} text-right`}>
                <Button
                  variant="danger"
                  size="xs"
                  disabled={revokingId === invite.id}
                  onClick={() => handleRevoke(invite.id)}
                >
                  <TrashIcon className="h-3 w-3" />
                  <span>{revokingId === invite.id ? "Widerrufe …" : "Widerrufen"}</span>
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
