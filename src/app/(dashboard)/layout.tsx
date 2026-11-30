import type { ReactNode } from "react";
import { AppShell } from "@/components/dashboard/app-shell";
import type { SidebarProject } from "@/components/dashboard/quick-actions-modal";
import { ToastProvider } from "@/components/ui/toast";
import { requireAuth } from "@/lib/auth/session";
import { getAccessibleProjects } from "@/lib/projects/queries";
import { sumProgress } from "@/lib/projects/totals";
import { getUserAvatarUrl } from "@/lib/users/queries";
import { getCurrentVersion } from "@/lib/version";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const user = await requireAuth();
  const [projects, userAvatarUrl] = await Promise.all([
    getAccessibleProjects(user),
    getUserAvatarUrl(user.id),
  ]);

  const sidebarProjects: SidebarProject[] = projects.map((project) => {
    const totals = sumProgress(project.locales);
    return {
      id: project.id,
      name: project.name,
      slug: project.slug,
      sourceLocale: project.sourceLocale,
      totalKeys: project.totalKeys,
      namespaces: project.namespaces,
      avatarUrl: project.avatarUrl,
      avatarColor: project.avatarColor,
      percentage: totals.pct(totals.translated),
      locales: project.locales.map((locale) => ({
        id: locale.id,
        code: locale.code,
        name: locale.name,
        percentage: locale.percentage,
        outdated: locale.outdated,
      })),
    };
  });

  return (
    <ToastProvider>
      <AppShell
        user={{ ...user, avatarUrl: userAvatarUrl }}
        projects={sidebarProjects}
        version={getCurrentVersion()}
      >
        {children}
      </AppShell>
    </ToastProvider>
  );
}
