import { and, asc, count, desc, eq, getTableColumns, inArray, max, or } from "drizzle-orm";
import { notFound } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import {
  apiKeys,
  projectLocales,
  projectMembers,
  projects,
  translationKeys,
  translations,
  users,
} from "@/db/schema";
import { getAppUrl } from "@/lib/app-url";
import {
  type CurrentUser,
  requireAuth,
  requireProjectAccess,
  type TranslatorAccess,
} from "@/lib/auth/session";
import { avatarUrl } from "@/lib/avatars";
import type { SourceKey } from "@/lib/editor/queries";
import { listProviderOptions, type ProviderOption } from "@/lib/translation/providers";
import {
  countTranslationsByLocale,
  getProjectProgress,
  type LocaleProgress,
  toLocaleProgress,
} from "./progress";

export type DashboardProject = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sourceLocale: string;
  translatorAccess: TranslatorAccess;
  totalKeys: number;
  namespaces: string[];
  locales: LocaleProgress[];
  avatarUrl: string | null;
  avatarColor: string | null;
  /** Latest key or translation change, else project creation (ISO). */
  updatedAt: string;
};

export type ProjectApiKeyRow = {
  id: string;
  name: string;
  keyPrefix: string;
  lastUsedAt: string | null;
  createdAt: string;
};

export type TranslatorOption = {
  id: string;
  name: string;
  email: string;
};

export type ProjectKeyStatus = "translated" | "outdated" | "missing";

export type ProjectKeyRow = SourceKey & {
  translatedCount: number;
  outdatedCount: number;
  missingCount: number;
  totalLocales: number;
  status: ProjectKeyStatus;
};

type ProjectAdminData = {
  translators: TranslatorOption[];
  memberIds: string[];
  apiKeys: ProjectApiKeyRow[];
  appUrl: string;
};

export type ProjectDetail = {
  project: {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    sourceLocale: string;
    translatorAccess: TranslatorAccess;
    translationContext: string | null;
    webhookUrl: string | null;
    avatarUrl: string | null;
    avatarColor: string | null;
  };
  /** Empty hides all translation UI. */
  providers: ProviderOption[];
  totalKeys: number;
  locales: LocaleProgress[];
  namespaces: string[];
  keys: ProjectKeyRow[];
  adminData: ProjectAdminData | null;
};

// The list never needs the avatar bytes (up to ~170 KB base64 per project).
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- omitted on purpose
const { avatarData, ...listColumns } = getTableColumns(projects);

async function listAccessibleProjects(user: CurrentUser) {
  if (user.role === "admin") {
    return db.select(listColumns).from(projects).orderBy(projects.name);
  }

  const memberships = await db
    .select({ projectId: projectMembers.projectId })
    .from(projectMembers)
    .where(eq(projectMembers.userId, user.id));
  const memberProjectIds = memberships.map((m) => m.projectId);
  const openToAll = eq(projects.translatorAccess, "all");

  return db
    .select(listColumns)
    .from(projects)
    .where(
      memberProjectIds.length > 0
        ? or(openToAll, inArray(projects.id, memberProjectIds))
        : openToAll,
    )
    .orderBy(projects.name);
}

export const getAccessibleProjects = cache(
  async (user: CurrentUser): Promise<DashboardProject[]> => {
    const accessibleProjects = await listAccessibleProjects(user);
    if (accessibleProjects.length === 0) return [];

    const projectIds = accessibleProjects.map((p) => p.id);
    const [keyCounts, allLocales, countsByLocale] = await Promise.all([
      db
        .select({
          projectId: translationKeys.projectId,
          namespace: translationKeys.namespace,
          total: count(),
          updatedAt: max(translationKeys.updatedAt),
        })
        .from(translationKeys)
        .where(inArray(translationKeys.projectId, projectIds))
        .groupBy(translationKeys.projectId, translationKeys.namespace)
        .orderBy(translationKeys.namespace),
      db
        .select({
          id: projectLocales.id,
          projectId: projectLocales.projectId,
          code: projectLocales.code,
          name: projectLocales.name,
        })
        .from(projectLocales)
        .where(inArray(projectLocales.projectId, projectIds))
        .orderBy(projectLocales.code),
      countTranslationsByLocale(projectIds),
    ]);

    return accessibleProjects.map((project) => {
      const namespaceCounts = keyCounts.filter((row) => row.projectId === project.id);
      const totalKeys = namespaceCounts.reduce((sum, row) => sum + row.total, 0);
      const locales = allLocales
        .filter((l) => l.projectId === project.id && l.code !== project.sourceLocale)
        .map((l) => toLocaleProgress(l, totalKeys, countsByLocale.get(l.id)));

      // shortcut: deletions don't bump this, add projects.updatedAt if that matters.
      const updatedAt = Math.max(
        project.createdAt.getTime(),
        ...namespaceCounts.map((row) => row.updatedAt?.getTime() ?? 0),
        ...locales.map((l) => countsByLocale.get(l.id)?.updatedAt?.getTime() ?? 0),
      );

      return {
        id: project.id,
        name: project.name,
        slug: project.slug,
        description: project.description,
        sourceLocale: project.sourceLocale,
        translatorAccess: project.translatorAccess,
        totalKeys,
        namespaces: namespaceCounts.map((row) => row.namespace),
        locales,
        avatarUrl: avatarUrl("project", project.id, project.avatarUpdatedAt),
        avatarColor: project.avatarColor,
        updatedAt: new Date(updatedAt).toISOString(),
      };
    });
  },
);

async function getProjectAdminData(projectId: string): Promise<ProjectAdminData> {
  const [translators, members, keys] = await Promise.all([
    db
      .select({ id: users.id, name: users.name, email: users.email })
      .from(users)
      .where(eq(users.role, "translator"))
      .orderBy(users.name),
    db
      .select({ userId: projectMembers.userId })
      .from(projectMembers)
      .where(eq(projectMembers.projectId, projectId)),
    db
      .select({
        id: apiKeys.id,
        name: apiKeys.name,
        keyPrefix: apiKeys.keyPrefix,
        lastUsedAt: apiKeys.lastUsedAt,
        createdAt: apiKeys.createdAt,
      })
      .from(apiKeys)
      .where(eq(apiKeys.projectId, projectId))
      .orderBy(desc(apiKeys.createdAt)),
  ]);

  return {
    translators,
    memberIds: members.map((m) => m.userId),
    apiKeys: keys.map((k) => ({
      ...k,
      lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
      createdAt: k.createdAt.toISOString(),
    })),
    appUrl: getAppUrl(),
  };
}

async function getProjectKeysWithStats(
  projectId: string,
  targetLocaleIds: string[],
): Promise<ProjectKeyRow[]> {
  const [sourceKeys, statusRows] = await Promise.all([
    db
      .select({
        id: translationKeys.id,
        namespace: translationKeys.namespace,
        key: translationKeys.key,
        description: translationKeys.description,
        sourceValue: translationKeys.sourceValue,
      })
      .from(translationKeys)
      .where(eq(translationKeys.projectId, projectId))
      .orderBy(asc(translationKeys.namespace), asc(translationKeys.key)),
    targetLocaleIds.length > 0
      ? db
          .select({
            keyId: translations.keyId,
            status: translations.status,
            n: count(),
          })
          .from(translations)
          .innerJoin(translationKeys, eq(translationKeys.id, translations.keyId))
          .where(
            and(
              eq(translationKeys.projectId, projectId),
              inArray(translations.localeId, targetLocaleIds),
            ),
          )
          .groupBy(translations.keyId, translations.status)
      : Promise.resolve([]),
  ]);

  const statsByKey = new Map<string, { translated: number; outdated: number }>();
  for (const row of statusRows) {
    const entry = statsByKey.get(row.keyId) ?? { translated: 0, outdated: 0 };
    entry[row.status] = row.n;
    statsByKey.set(row.keyId, entry);
  }

  const totalLocales = targetLocaleIds.length;
  return sourceKeys.map((key) => {
    const counts = statsByKey.get(key.id) ?? { translated: 0, outdated: 0 };
    const missingCount = Math.max(0, totalLocales - counts.translated - counts.outdated);
    const status: ProjectKeyStatus =
      counts.outdated > 0
        ? "outdated"
        : totalLocales > 0 && missingCount === 0
          ? "translated"
          : "missing";

    return {
      ...key,
      translatedCount: counts.translated,
      outdatedCount: counts.outdated,
      missingCount,
      totalLocales,
      status,
    };
  });
}

export async function getProjectDetailBySlug(
  slug: string,
): Promise<{ user: CurrentUser; detail: ProjectDetail }> {
  // Auth first: otherwise 404 vs. login redirect reveals which slugs exist.
  await requireAuth();
  const [project] = await db.select().from(projects).where(eq(projects.slug, slug)).limit(1);
  if (!project) notFound();

  const user = await requireProjectAccess(project.id);

  const [progress, namespaceRows, adminData, providers] = await Promise.all([
    getProjectProgress(project),
    db
      .selectDistinct({ namespace: translationKeys.namespace })
      .from(translationKeys)
      .where(eq(translationKeys.projectId, project.id))
      .orderBy(asc(translationKeys.namespace)),
    user.role === "admin" ? getProjectAdminData(project.id) : null,
    listProviderOptions(),
  ]);

  const keys = await getProjectKeysWithStats(
    project.id,
    progress.locales.map((locale) => locale.id),
  );

  return {
    user,
    detail: {
      project: {
        id: project.id,
        name: project.name,
        slug: project.slug,
        description: project.description,
        sourceLocale: project.sourceLocale,
        translatorAccess: project.translatorAccess,
        translationContext: user.role === "admin" ? project.translationContext : null,
        webhookUrl: user.role === "admin" ? project.webhookUrl : null,
        avatarUrl: avatarUrl("project", project.id, project.avatarUpdatedAt),
        avatarColor: project.avatarColor,
      },
      providers,
      totalKeys: progress.totalKeys,
      locales: progress.locales,
      namespaces: namespaceRows.map((r) => r.namespace),
      keys,
      adminData,
    },
  };
}
