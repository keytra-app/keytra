"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { PlusIcon } from "@/components/ui/icons";
import { TabButton } from "@/components/ui/tab-button";
import type { OpenInviteRow, UserListRow } from "@/lib/users/queries";
import { InviteModal } from "./invite-modal";
import { InvitesPanel } from "./invites-panel";
import { UsersPanel } from "./users-panel";

export function TeamView({
  users,
  invites,
  currentUserId,
}: {
  users: UserListRow[];
  invites: OpenInviteRow[];
  currentUserId: string;
}) {
  const [tab, setTab] = useState<"members" | "invites">("members");
  const [inviteOpen, setInviteOpen] = useState(false);

  return (
    <div className="flex flex-1 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECECF0] px-5 sm:px-7">
        <h1 className="sr-only">Team & Einladungen</h1>
        <div role="tablist" aria-label="Teamansichten" className="flex items-center gap-5">
          <TabButton
            active={tab === "members"}
            onClick={() => setTab("members")}
            count={users.length}
          >
            Mitglieder
          </TabButton>
          <TabButton
            active={tab === "invites"}
            onClick={() => setTab("invites")}
            count={invites.length}
          >
            Offene Einladungen
          </TabButton>
        </div>
        <div className="py-2.5">
          <Button variant="primary" size="sm" onClick={() => setInviteOpen(true)}>
            <PlusIcon className="h-3.5 w-3.5" />
            <span>Mitglied einladen</span>
          </Button>
        </div>
      </header>

      {tab === "members" ? (
        <UsersPanel users={users} currentUserId={currentUserId} />
      ) : (
        <InvitesPanel invites={invites} />
      )}

      {inviteOpen && <InviteModal onClose={() => setInviteOpen(false)} />}
    </div>
  );
}
