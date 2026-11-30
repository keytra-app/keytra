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
import { lockProject } from "@/lib/i18n/sync";
import { notifyProjectChanged } from "@/lib/projects/webhook";
import { aiActor, recordRevisions, type RevisionEntry, translationState } from "@/lib/revisions";
import {
  createTranslationAdapter,
  entryId,
  type TranslationProviderAdapter,
} from "@/lib/translation-providers";
import { safeProviderError } from "./redact";
import { BATCH_SIZE, type BatchResponse, type TranslateMode } from "./shared";

/** For queries that left join `translations` for one locale. Finished work is never matched. */
export function translatableFilter(mode: TranslateMode) {
  const missing = isNull(translations.id);
  const outdated = eq(translations.status, "outdated");
  if (mode === "missing") return missing;
  if (mode === "outdated") return outdated;
  return or(missing, outdated);
}

type Context = {
  /** null for API-key requests (push with translate). */
  userId: string | null;
  project: { id: string; slug: string; sourceLocale: string; context: string | null };
  locale: { id: string; code: string };
  adapter: TranslationProviderAdapter;
  apiKey: string | null;
  /** Shown in revision history as "AI (<name>)". */
  providerName: string;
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
  if (!user) return apiError(401, "Not signed in.");

  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return apiError(400, "Invalid request.");
  const { projectId, localeId, providerId } = body as Record<string, unknown>;
  const isId = (id: unknown): id is string => typeof id === "string" && UUID_RE.test(id);
  if (!isId(projectId) || !isId(localeId) || (providerId !== undefined && !isId(providerId))) {
    return apiError(400, "Invalid ID.");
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
    return apiError(404, "Project not found.");
  }
  const [locale] = await db
    .select({ id: projectLocales.id, code: projectLocales.code })
    .from(projectLocales)
    .where(and(eq(projectLocales.id, localeId), eq(projectLocales.projectId, projectId)));
  if (!locale || locale.code === project.sourceLocale) {
    return apiError(404, "Target language not found.");
  }

  try {
    const provider = await loadProvider(providerId);
    if (!provider) return apiError(404, "No translation provider found.");
    return {
      context: { userId: user.id, project, locale, ...provider },
      body: body as Record<string, unknown>,
    };
  } catch (error) {
    return apiError(502, safeProviderError(error));
  }
}

/** The given or default provider with its decrypted key; null if none exists. */
async function loadProvider(providerId?: string) {
  const [provider] = await db
    .select()
    .from(translationProviders)
    .where(
      providerId
        ? eq(translationProviders.id, providerId)
        : eq(translationProviders.isDefault, true),
    );
  if (!provider) return null;
  const apiKey = provider.encryptedApiKey ? decryptSecret(provider.encryptedApiKey) : null;
  try {
    return {
      adapter: createTranslationAdapter({ ...provider, apiKey }),
      apiKey,
      providerName: provider.name,
    };
  } catch (error) {
    throw new Error(safeProviderError(error, apiKey));
  }
}

/** Keys of the project, optionally limited to those still open in the target locale. */
const keyColumns = {
  id: translationKeys.id,
  namespace: translationKeys.namespace,
  key: translationKeys.key,
  description: translationKeys.description,
  sourceText: translationKeys.sourceValue,
  status: translations.status,
};

export function loadKeys(context: Context, keyIds: string[]) {
  return db
    .select(keyColumns)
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
    await lockProject(tx, context.project.id);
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
    const previous = await tx
      .select({
        keyId: translations.keyId,
        value: translations.value,
        status: translations.status,
        isMachineTranslated: translations.isMachineTranslated,
      })
      .from(translations)
      .where(
        and(
          eq(translations.localeId, context.locale.id),
          inArray(
            translations.keyId,
            keys.map((k) => k.id),
          ),
        ),
      );
    const before = new Map(previous.map((row) => [row.keyId, translationState(row)]));
    const entries: RevisionEntry[] = [];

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
      if (written.length === 0) {
        response.unchanged++;
        continue;
      }
      response.saved.push({ keyId: key.id, value, updatedAt: now.toISOString() });
      entries.push({
        entityType: "translation",
        keyId: key.id,
        namespace: key.namespace,
        keyName: key.key,
        locale: context.locale.code,
        before: before.get(key.id) ?? null,
        after: translationState(values),
      });
    }
    await recordRevisions(
      tx,
      context.project.id,
      { source: "ai", actor: aiActor(context.userId, context.providerName) },
      entries,
    );
  });
  if (response.saved.length) notifyProjectChanged(context.project.id);
  return response;
}

/** Upper bound of machine translations per push, so one CI request can't run for hours. */
export const MAX_PUSH_TRANSLATIONS = 500;

export type PushTranslateResult = {
  translated: number;
  failed: number;
  /** True when more keys were missing than MAX_PUSH_TRANSLATIONS; the rest stay missing. */
  limited: boolean;
  error?: string;
};

/**
 * Fills missing translations of one namespace in every target locale with the default provider.
 * Used by `POST /push?translate=missing`; existing and outdated translations stay untouched.
 */
export async function translateMissingAfterPush(
  project: { id: string; slug: string; sourceLocale: string; translationContext: string | null },
  namespace: string,
  signal: AbortSignal,
): Promise<PushTranslateResult> {
  const result: PushTranslateResult = { translated: 0, failed: 0, limited: false };
  let provider: Awaited<ReturnType<typeof loadProvider>>;
  try {
    provider = await loadProvider();
  } catch (error) {
    return { ...result, error: safeProviderError(error) };
  }
  if (!provider) return { ...result, error: "No default translation provider configured." };

  const locales = await db
    .select({ id: projectLocales.id, code: projectLocales.code })
    .from(projectLocales)
    .where(eq(projectLocales.projectId, project.id));

  let budget = MAX_PUSH_TRANSLATIONS;
  for (const locale of locales) {
    if (locale.code === project.sourceLocale) continue;
    const keys = await db
      .select(keyColumns)
      .from(translationKeys)
      .leftJoin(
        translations,
        and(eq(translations.keyId, translationKeys.id), eq(translations.localeId, locale.id)),
      )
      .where(
        and(
          eq(translationKeys.projectId, project.id),
          eq(translationKeys.namespace, namespace),
          translatableFilter("missing"),
        ),
      )
      .orderBy(translationKeys.key)
      .limit(budget + 1);
    if (keys.length > budget) {
      result.limited = true;
      keys.length = budget;
    }
    budget -= keys.length;

    const context: Context = {
      userId: null,
      project: { ...project, context: project.translationContext },
      locale,
      ...provider,
    };
    for (let i = 0; i < keys.length; i += BATCH_SIZE) {
      const batch = keys.slice(i, i + BATCH_SIZE);
      try {
        const saved = await saveMachineTranslations(
          context,
          batch,
          await translateKeys(context, batch, signal),
        );
        result.translated += saved.saved.length;
        result.failed += saved.skipped.length;
      } catch (error) {
        // Stop at the first provider error (quota, auth): the next batches would fail the same way.
        return {
          ...result,
          failed: result.failed + keys.length - i,
          error: safeProviderError(error, provider.apiKey),
        };
      }
    }
  }
  return result;
}
