import type { Metadata } from "next";
import { ProfileView } from "@/components/settings/profile-view";
import { requireAuth } from "@/lib/auth/session";
import { getUserAvatarUrl } from "@/lib/users/queries";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const user = await requireAuth();
  const avatarUrl = await getUserAvatarUrl(user.id);
  return <ProfileView name={user.name} email={user.email} avatarUrl={avatarUrl} />;
}
