import { ProjectTabs } from "@/components/projects/project-tabs";
import { getProjectDetailBySlug } from "@/lib/projects/queries";

export default async function ProjectDetailPage({
  params,
  searchParams,
}: PageProps<"/projects/[slug]">) {
  const [{ slug }, { tab }] = await Promise.all([params, searchParams]);
  const { detail } = await getProjectDetailBySlug(slug);

  return <ProjectTabs detail={detail} initialTab={tab === "history" ? "history" : "locales"} />;
}
