import type { ReactNode } from "react";
import { AppShell } from "@/components/dashboard/app-shell";
import type { SidebarProject } from "@/components/dashboard/quick-actions-modal";
import { ToastProvider } from "@/components/ui/toast";
import { requireAuth } from "@/lib/auth/session";
import { getAccessibleProjects } from "@/lib/projects/queries";
import { checkForUpdate, getCurrentVersion } from "@/lib/version";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const user = await requireAuth();
  const projects = await getAccessibleProjects(user);

  const sidebarProjects: SidebarProject[] = projects.map((project) => ({
    id: project.id,
    name: project.name,
    slug: project.slug,
    sourceLocale: project.sourceLocale,
    totalKeys: project.totalKeys,
    namespaces: project.namespaces,
    locales: project.locales.map((locale) => ({
      id: locale.id,
      code: locale.code,
      name: locale.name,
      percentage: locale.percentage,
    })),
  }));

  return (
    <ToastProvider>
      <AppShell
        user={user}
        projects={sidebarProjects}
        version={getCurrentVersion()}
        updateCheck={user.role === "admin" ? checkForUpdate() : null}
      >
        {children}
      </AppShell>
    </ToastProvider>
  );
}
