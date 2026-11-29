import { DashboardView } from "@/components/dashboard/dashboard-view";
import { requireAuth } from "@/lib/auth/session";
import { getAccessibleProjects } from "@/lib/projects/queries";

export default async function DashboardPage() {
  const user = await requireAuth();
  const projectList = await getAccessibleProjects(user);

  return <DashboardView projects={projectList} isAdmin={user.role === "admin"} />;
}
