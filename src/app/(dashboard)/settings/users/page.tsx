import { TeamView } from "@/components/settings/team-view";
import { requireAdmin } from "@/lib/auth/session";
import { getUsersAndOpenInvites } from "@/lib/users/queries";

export default async function UsersSettingsPage() {
  const admin = await requireAdmin();
  const { users, invites } = await getUsersAndOpenInvites();

  return <TeamView users={users} invites={invites} currentUserId={admin.id} />;
}
