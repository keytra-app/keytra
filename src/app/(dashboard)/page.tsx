import type { Metadata } from "next";
import { type ActivityItem, DashboardView } from "@/components/dashboard/dashboard-view";
import { describeActivity } from "@/lib/activity";
import { requireAuth } from "@/lib/auth/session";
import { getAccessibleProjects } from "@/lib/projects/queries";
import { getRecentActivity } from "@/lib/rollback";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await requireAuth();
  const isAdmin = user.role === "admin";
  const [projectList, batches] = await Promise.all([
    getAccessibleProjects(user),
    getRecentActivity(user.id, isAdmin),
  ]);

  const activity: ActivityItem[] = batches.map((batch) => {
    const project = projectList.find((p) => p.id === batch.project.id);
    return {
      id: batch.batchId,
      description: describeActivity(batch),
      createdAt: batch.createdAt.toISOString(),
      project: {
        ...batch.project,
        avatarUrl: project?.avatarUrl ?? null,
        avatarColor: project?.avatarColor ?? null,
      },
    };
  });

  return <DashboardView projects={projectList} activity={activity} isAdmin={isAdmin} />;
}
