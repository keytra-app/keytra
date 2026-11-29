import { ProjectTabs } from "@/components/projects/project-tabs";
import { getProjectDetailBySlug } from "@/lib/projects/queries";

export default async function ProjectDetailPage({ params }: PageProps<"/projects/[slug]">) {
  const { slug } = await params;
  const { detail } = await getProjectDetailBySlug(slug);

  return <ProjectTabs detail={detail} />;
}
