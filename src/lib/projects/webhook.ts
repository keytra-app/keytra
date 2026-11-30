import { eq } from "drizzle-orm";
import { db } from "@/db";
import { projects } from "@/db/schema";

// shortcut: in-memory debounce per process, lost on restart; fine for "please pull" pings.
const DEBOUNCE_MS = 5 * 60 * 1000;
const scheduled = new Set<string>();

async function send(projectId: string) {
  scheduled.delete(projectId);
  // Read at send time: the URL may have been changed or removed meanwhile.
  const [project] = await db
    .select({ slug: projects.slug, webhookUrl: projects.webhookUrl })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);
  if (!project?.webhookUrl) return;
  const response = await fetch(project.webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "keytra-webhook" },
    body: JSON.stringify({ event: "translations.changed", project: project.slug }),
    redirect: "manual",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) console.error(`Webhook for ${project.slug} answered ${response.status}`);
}

/** Schedules at most one webhook POST per project and 5 minutes. Never throws. */
export function notifyProjectChanged(projectId: string): void {
  if (scheduled.has(projectId)) return;
  scheduled.add(projectId);
  setTimeout(() => {
    send(projectId).catch((e) => console.error("Webhook failed", e));
  }, DEBOUNCE_MS).unref();
}
