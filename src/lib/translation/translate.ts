import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import {
  projectLocales,
  projects,
  translationKeys,
  translationProviders,
  translations,
} from "@/db/schema";
import { apiError } from "@/lib/api/http";
import { canAccessProject, getCurrentUser, UUID_RE } from "@/lib/auth/session";
import { decryptSecret } from "@/lib/crypto";
import {
  createTranslationAdapter,
  entryId,
  type TranslationProviderAdapter,
} from "@/lib/translation-providers";
import { safeProviderError } from "./redact";
import type { BatchResponse, TranslateMode } from "./shared";

/** For queries that left join `translations` for one locale. Finished work is never matched. */
export function translatableFilter(mode: TranslateMode) {
  const missing = isNull(translations.id);
  const outdated = eq(translations.status, "outdated");
  if (mode === "missing") return missing;
  if (mode === "outdated") return outdated;
  return or(missing, outdated);
}

type Context = {
  userId: string;
  project: { id: string; slug: string; sourceLocale: string; context: string | null };
  locale: { id: string; code: string };
  adapter: TranslationProviderAdapter;
  apiKey: string | null;
};

/** Shared request guard of the translate routes: session, access, target locale, provider. */
export async function prepareTranslation(
  request: Request,
): Promise<{ context: Context; body: Record<string, unknown> } | Response> {
  // A JSON content type forces a CORS preflight, so other origins can't spend credits.
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return apiError(415, "Content-Type application/json erforderlich.");
  }
  const user = await getCurrentUser();
  if (!user) return apiError(401, "Nicht angemeldet.");

  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return apiError(400, "Ungültige Anfrage.");
  const { projectId, localeId, providerId } = body as Record<string, unknown>;
  const isId = (id: unknown): id is string => typeof id === "string" && UUID_RE.test(id);
  if (!isId(projectId) || !isId(localeId) || (providerId !== undefined && !isId(providerId))) {
    return apiError(400, "Ungültige ID.");
  }

  const [project] = await db
    .select({
      id: projects.id,
      slug: projects.slug,
      sourceLocale: projects.sourceLocale,
      context: projects.translationContext,
      translatorAccess: projects.translatorAccess,
    })
    .from(projects)
    .where(eq(projects.id, projectId));
  if (!project || !(await canAccessProject(user, project))) {
    return apiError(404, "Projekt nicht gefunden.");
  }
  const [locale] = await db
    .select({ id: projectLocales.id, code: projectLocales.code })
    .from(projectLocales)
    .where(and(eq(projectLocales.id, localeId), eq(projectLocales.projectId, projectId)));
  if (!locale || locale.code === project.sourceLocale) {
    return apiError(404, "Zielsprache nicht gefunden.");
  }

  const [provider] = await db
    .select()
    .from(translationProviders)
    .where(
      providerId
        ? eq(translationProviders.id, providerId)
        : eq(translationProviders.isDefault, true),
    );
  if (!provider) return apiError(404, "Kein Übersetzungs-Provider gefunden.");

  let apiKey: string | null = null;
  try {
    if (provider.encryptedApiKey) apiKey = decryptSecret(provider.encryptedApiKey);
    const adapter = createTranslationAdapter({ ...provider, apiKey });
    return {
      context: { userId: user.id, project, locale, adapter, apiKey },
      body: body as Record<string, unknown>,
    };
  } catch (error) {
    return apiError(502, safeProviderError(error, apiKey));
  }
}

/** Keys of the project, optionally limited to those still open in the target locale. */
export function loadKeys(context: Context, keyIds: string[]) {
  return db
    .select({
      id: translationKeys.id,
      namespace: translationKeys.namespace,
      key: translationKeys.key,
      description: translationKeys.description,
      sourceText: translationKeys.sourceValue,
      status: translations.status,
    })
    .from(translationKeys)
    .leftJoin(
      translations,
      and(eq(translations.keyId, translationKeys.id), eq(translations.localeId, context.locale.id)),
    )
    .where(
      and(eq(translationKeys.projectId, context.project.id), inArray(translationKeys.id, keyIds)),
    );
}

type LoadedKey = Awaited<ReturnType<typeof loadKeys>>[number];

export function translateKeys(context: Context, keys: LoadedKey[], signal: AbortSignal) {
  return context.adapter.translateBatch(keys, {
    sourceLocale: context.project.sourceLocale,
    targetLocale: context.locale.code,
    projectContext: context.project.context,
    signal,
  });
}

/** Stores machine output. Only fills missing or outdated entries whose source is unchanged. */
export async function saveMachineTranslations(
  context: Context,
  keys: LoadedKey[],
  results: Map<string, string>,
): Promise<BatchResponse> {
  const response: BatchResponse = { saved: [], skipped: [], unchanged: 0 };
  const now = new Date();

  await db.transaction(async (tx) => {
    // Same FOR SHARE protocol as a manual save: no source change can slip in before commit.
    const current = await tx
      .select({ id: translationKeys.id, sourceValue: translationKeys.sourceValue })
      .from(translationKeys)
      .where(
        inArray(
          translationKeys.id,
          keys.map((k) => k.id),
        ),
      )
      .for("share");
    const sources = new Map(current.map((row) => [row.id, row.sourceValue]));

    for (const key of keys) {
      const value = results.get(entryId(key));
      if (value === undefined || sources.get(key.id) !== key.sourceText) {
        response.skipped.push({ namespace: key.namespace, key: key.key });
        continue;
      }
      const values = {
        value,
        status: "translated" as const,
        isMachineTranslated: true,
        updatedBy: context.userId,
        updatedAt: now,
      };
      const written = await tx
        .insert(translations)
        .values({ keyId: key.id, localeId: context.locale.id, ...values })
        .onConflictDoUpdate({
          target: [translations.keyId, translations.localeId],
          set: values,
          setWhere: eq(translations.status, "outdated"),
        })
        .returning({ id: translations.id });
      if (written.length === 0) response.unchanged++;
      else response.saved.push({ keyId: key.id, value, updatedAt: now.toISOString() });
    }
  });
  return response;
}
