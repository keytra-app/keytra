import { and, asc, count, eq, isNull, or } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import {
  projectLocales,
  projects,
  revisions,
  translationKeys,
  translations,
  users,
} from "@/db/schema";
import { type CurrentUser, requireAuth, requireProjectAccess } from "@/lib/auth/session";
import { formatPercentage } from "@/lib/i18n/locales";
import { listProviderOptions, type ProviderOption } from "@/lib/translation/providers";

export type EditorTranslationStatus = "untranslated" | "outdated" | "translated";

export type EditorReferenceTranslation = {
  localeCode: string;
  localeName: string;
  value: string;
};

export type EditorTranslation = {
  value: string;
  status: "translated" | "outdated";
  updatedAt: string;
  updatedByName: string | null;
  isMachineTranslated: boolean;
};

export type SourceKey = {
  id: string;
  namespace: string;
  key: string;
  description: string | null;
  sourceValue: string;
};

export type EditorKeyItem = SourceKey & {
  translation: EditorTranslation | null;
  references: EditorReferenceTranslation[];
  /** Finished translation of another key with the identical source text (exact match only). */
  suggestion: string | null;
};

export type EditorLocaleOption = {
  id: string;
  code: string;
  name: string;
  translatedCount: number;
  percentage: number;
};

export type EditorPageData = {
  user: CurrentUser;
  project: {
    id: string;
    name: string;
    slug: string;
    sourceLocale: string;
  };
  locale: EditorLocaleOption;
  locales: EditorLocaleOption[];
  keys: EditorKeyItem[];
  /** Revisions of the source and the active locale, by key id; missing means none. */
  historyCounts: Record<string, number>;
  /** Empty hides all translation UI. */
  providers: ProviderOption[];
};

type TranslationRow = {
  keyId: string;
  localeId: string;
  value: string;
  status: "translated" | "outdated";
  updatedAt: Date;
  updatedByName: string | null;
  isMachineTranslated: boolean;
};

async function findProjectBySlug(slug: string) {
  const [project] = await db
    .select({
      id: projects.id,
      name: projects.name,
      slug: projects.slug,
      sourceLocale: projects.sourceLocale,
    })
    .from(projects)
    .where(eq(projects.slug, slug))
    .limit(1);
  return project ?? null;
}

async function loadKeysAndTranslations(projectId: string) {
  return Promise.all([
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
    db
      .select({
        keyId: translations.keyId,
        localeId: translations.localeId,
        value: translations.value,
        status: translations.status,
        isMachineTranslated: translations.isMachineTranslated,
        updatedAt: translations.updatedAt,
        updatedByName: users.name,
      })
      .from(translations)
      .innerJoin(translationKeys, eq(translationKeys.id, translations.keyId))
      .leftJoin(users, eq(users.id, translations.updatedBy))
      .where(eq(translationKeys.projectId, projectId)),
  ]);
}

/**
 * Attaches the active locale's translation and, as references, the finished translations of
 * the other target locales to every key.
 */
function buildEditorKeys(
  keyRows: SourceKey[],
  translationRows: TranslationRow[],
  activeLocaleId: string,
  targetLocales: EditorLocaleOption[],
): EditorKeyItem[] {
  const localeById = new Map(targetLocales.map((l) => [l.id, l]));
  const activeByKey = new Map<string, EditorTranslation>();
  const refsByKey = new Map<string, EditorReferenceTranslation[]>();

  for (const row of translationRows) {
    if (row.localeId === activeLocaleId) {
      activeByKey.set(row.keyId, {
        value: row.value,
        status: row.status,
        updatedAt: row.updatedAt.toISOString(),
        updatedByName: row.updatedByName,
        isMachineTranslated: row.isMachineTranslated,
      });
      continue;
    }

    const refLocale = localeById.get(row.localeId);
    if (row.status !== "translated" || row.value.length === 0 || !refLocale) continue;
    const list = refsByKey.get(row.keyId) ?? [];
    list.push({ localeCode: refLocale.code, localeName: refLocale.name, value: row.value });
    refsByKey.set(row.keyId, list);
  }

  // Mini translation memory: same source text, already translated in this locale.
  const sourceById = new Map(keyRows.map((row) => [row.id, row.sourceValue]));
  const bySource = new Map<string, string>();
  for (const [keyId, t] of activeByKey) {
    const source = sourceById.get(keyId);
    if (t.status === "translated" && source?.trim() && !bySource.has(source)) {
      bySource.set(source, t.value);
    }
  }

  return keyRows.map((row) => {
    const translation = activeByKey.get(row.id) ?? null;
    const suggestion = bySource.get(row.sourceValue) ?? null;
    return {
      ...row,
      translation,
      references: (refsByKey.get(row.id) ?? []).sort((a, b) =>
        a.localeCode.localeCompare(b.localeCode),
      ),
      suggestion: translation?.status === "translated" ? null : suggestion,
    };
  });
}

export async function getEditorData(slug: string, localeCode: string): Promise<EditorPageData> {
  // Auth first: otherwise 404 vs. login redirect reveals which slugs exist.
  await requireAuth();
  const project = await findProjectBySlug(slug);
  if (!project) notFound();

  const user = await requireProjectAccess(project.id);

  const allLocales = await db
    .select({ id: projectLocales.id, code: projectLocales.code, name: projectLocales.name })
    .from(projectLocales)
    .where(eq(projectLocales.projectId, project.id))
    .orderBy(asc(projectLocales.code));

  const targetLocales = allLocales.filter((l) => l.code !== project.sourceLocale);
  const activeLocale = targetLocales.find((l) => l.code === localeCode);
  if (!activeLocale) notFound();

  const [[keyRows, translationRows], providers, historyRows] = await Promise.all([
    loadKeysAndTranslations(project.id),
    listProviderOptions(),
    db
      .select({ namespace: revisions.namespace, keyName: revisions.keyName, count: count() })
      .from(revisions)
      .where(
        and(
          eq(revisions.projectId, project.id),
          or(isNull(revisions.locale), eq(revisions.locale, activeLocale.code)),
        ),
      )
      .groupBy(revisions.namespace, revisions.keyName),
  ]);
  const historyByName = new Map(historyRows.map((r) => [`${r.namespace}\0${r.keyName}`, r.count]));
  const historyCounts: Record<string, number> = {};
  for (const k of keyRows) {
    const n = historyByName.get(`${k.namespace}\0${k.key}`);
    if (n) historyCounts[k.id] = n;
  }

  const translatedByLocale = new Map<string, number>();
  for (const row of translationRows) {
    if (row.status === "translated") {
      translatedByLocale.set(row.localeId, (translatedByLocale.get(row.localeId) ?? 0) + 1);
    }
  }

  const totalKeys = keyRows.length;
  const localeOptions: EditorLocaleOption[] = targetLocales.map((loc) => {
    const translatedCount = translatedByLocale.get(loc.id) ?? 0;
    return {
      ...loc,
      translatedCount,
      percentage: formatPercentage(translatedCount, totalKeys),
    };
  });
  const activeTranslatedCount = translatedByLocale.get(activeLocale.id) ?? 0;
  const activeLocaleOption: EditorLocaleOption = {
    ...activeLocale,
    translatedCount: activeTranslatedCount,
    percentage: formatPercentage(activeTranslatedCount, totalKeys),
  };

  return {
    user,
    project,
    locale: activeLocaleOption,
    locales: localeOptions,
    providers,
    historyCounts,
    keys: buildEditorKeys(keyRows, translationRows, activeLocale.id, localeOptions),
  };
}
