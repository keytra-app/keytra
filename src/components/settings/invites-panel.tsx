"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LinkIcon, TrashIcon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import { revokeInvite } from "@/lib/auth/actions";
import { formatDateTime } from "@/lib/format";
import type { OpenInviteRow } from "@/lib/users/queries";
import { RoleBadge } from "./role-select";
import { HEAD_ROW, TD, TH } from "./table-styles";

export function InvitesPanel({ invites }: { invites: OpenInviteRow[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [revokingId, setRevokingId] = useState<string | null>(null);

  async function handleRevoke(inviteId: string) {
    setRevokingId(inviteId);
    await revokeInvite(inviteId);
    setRevokingId(null);
    toast("Invite revoked.");
    router.refresh();
  }

  if (invites.length === 0) {
    return (
      <EmptyState
        icon={<LinkIcon className="h-4.5 w-4.5" />}
        title="No open invites"
        description="“Invite Member” creates a single-use link that is valid for 7 days."
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className={HEAD_ROW}>
            <th className={TH}>Invited by</th>
            <th className={TH}>Role</th>
            <th className={TH}>Created</th>
            <th className={TH}>Expires</th>
            <th className={`${TH} text-right`}>Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#EFEFF3]">
          {invites.map((invite) => (
            <tr key={invite.id} className="transition-colors hover:bg-[#FAFAFC]">
              <td className={TD}>
                <div className="flex items-center gap-3">
                  <Avatar
                    src={invite.creatorAvatarUrl}
                    name={invite.creatorName}
                    className="h-8 w-8 rounded-full text-[11px]"
                  />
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
                  <span>{revokingId === invite.id ? "Revoking…" : "Revoke"}</span>
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
