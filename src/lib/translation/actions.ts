"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  translationKeys,
  translationProviders,
  translationProviderType,
  translations,
} from "@/db/schema";
import type { ActionResult } from "@/lib/action-result";
import { requireAdmin, requireProjectAccess, UUID_RE } from "@/lib/auth/session";
import {
  decryptSecret,
  ENCRYPTION_NOT_CONFIGURED,
  encryptSecret,
  isEncryptionConfigured,
  maskApiKey,
} from "@/lib/crypto";
import {
  createTranslationAdapter,
  entryId,
  type TranslationProviderType,
} from "@/lib/translation-providers";
import { safeProviderError } from "./redact";
import type { TranslateMode } from "./shared";
import { translatableFilter } from "./translate";

export type ProviderInput = {
  /** Set when editing an existing provider. */
  id?: string;
  name: string;
  type: TranslationProviderType;
  baseUrl: string;
  model: string;
  /** Empty while editing keeps the stored key. */
  apiKey: string;
};

const SETTINGS_PATH = "/settings/translation";
const NOT_FOUND = { ok: false, error: "Provider nicht gefunden." } as const;

type Resolved =
  | { error: string }
  | {
      error?: undefined;
      type: TranslationProviderType;
      baseUrl: string | null;
      model: string | null;
      /** Newly entered key, if any. */
      newKey: string | null;
      /** Stored ciphertext that stays valid for this input. */
      storedKey: string | null;
    };

/** Validates untrusted input and decides which API key applies to it. */
async function resolveInput(input: ProviderInput): Promise<Resolved> {
  const { type } = input;
  if (!translationProviderType.enumValues.includes(type)) return { error: "Ungültiger Typ." };
  if ([input.baseUrl, input.model, input.apiKey].some((v) => typeof v !== "string")) {
    return { error: "Ungültige Eingabe." };
  }
  const baseUrl = input.baseUrl.trim() || null;
  const model = input.model.trim() || null;
  const newKey = input.apiKey.trim() || null;
  if (baseUrl && (baseUrl.length > 500 || !/^https?:\/\/[^\s\0]+$/i.test(baseUrl))) {
    return { error: "Base-URL muss mit http:// oder https:// beginnen." };
  }
  if ((model?.length ?? 0) > 200 || model?.includes("\0")) return { error: "Ungültiges Modell." };
  if ((newKey?.length ?? 0) > 500 || newKey?.includes("\0")) {
    return { error: "Ungültiger API-Key." };
  }

  let storedKey: string | null = null;
  if (input.id !== undefined) {
    if (!UUID_RE.test(input.id)) return { error: NOT_FOUND.error };
    const [existing] = await db
      .select({
        type: translationProviders.type,
        baseUrl: translationProviders.baseUrl,
        encryptedApiKey: translationProviders.encryptedApiKey,
      })
      .from(translationProviders)
      .where(eq(translationProviders.id, input.id));
    if (!existing) return { error: NOT_FOUND.error };
    if (!newKey && existing.encryptedApiKey) {
      // A stored key must never be sent to an endpoint it wasn't entered for.
      if (existing.type !== type || existing.baseUrl !== baseUrl) {
        return { error: "Typ oder Base-URL geändert: Bitte den API-Key erneut eingeben." };
      }
      storedKey = existing.encryptedApiKey;
    }
  }
  if (type !== "openai_compatible" && !newKey && !storedKey) {
    return { error: "Dieser Provider benötigt einen API-Key." };
  }
  return { type, baseUrl, model, newKey, storedKey };
}

export async function saveProviderAction(input: ProviderInput): Promise<ActionResult> {
  await requireAdmin();

  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name || name.length > 100 || name.includes("\0")) {
    return { ok: false, error: "Name muss zwischen 1 und 100 Zeichen lang sein." };
  }
  const resolved = await resolveInput(input);
  if (resolved.error !== undefined) return { ok: false, error: resolved.error };
  const { type, baseUrl, model, newKey, storedKey } = resolved;
  if (newKey && !isEncryptionConfigured()) return { ok: false, error: ENCRYPTION_NOT_CONFIGURED };

  const values = {
    name,
    type,
    baseUrl,
    model,
    ...(newKey
      ? { encryptedApiKey: encryptSecret(newKey), keyMask: maskApiKey(newKey) }
      : storedKey
        ? {}
        : { encryptedApiKey: null, keyMask: null }),
  };

  if (input.id) {
    await db.update(translationProviders).set(values).where(eq(translationProviders.id, input.id));
  } else {
    await db.transaction(async (tx) => {
      const [current] = await tx
        .select({ id: translationProviders.id })
        .from(translationProviders)
        .where(eq(translationProviders.isDefault, true));
      await tx.insert(translationProviders).values({ ...values, isDefault: !current });
    });
  }
  revalidatePath(SETTINGS_PATH);
  return { ok: true };
}

export async function testProviderAction(
  input: Omit<ProviderInput, "name">,
): Promise<ActionResult<{ latencyMs: number; sample: string }>> {
  await requireAdmin();

  const resolved = await resolveInput({ ...input, name: "test" });
  if (resolved.error !== undefined) return { ok: false, error: resolved.error };

  let apiKey: string | null = resolved.newKey;
  try {
    if (!apiKey && resolved.storedKey) apiKey = decryptSecret(resolved.storedKey);
    const adapter = createTranslationAdapter({ ...resolved, apiKey });
    const entry = { namespace: "test", key: "greeting", sourceText: "Welcome back, {name}!" };
    const started = Date.now();
    const result = await adapter.translateBatch([entry], {
      sourceLocale: "en",
      targetLocale: "de",
    });
    const sample = result.get(entryId(entry));
    if (!sample) {
      return { ok: false, error: "Antwort ohne gültige Übersetzung (Platzhalter fehlt?)." };
    }
    return { ok: true, latencyMs: Date.now() - started, sample };
  } catch (error) {
    return { ok: false, error: safeProviderError(error, apiKey) };
  }
}

/** Tests a saved provider with its stored settings. */
export async function testSavedProviderAction(
  id: string,
): Promise<ActionResult<{ latencyMs: number; sample: string }>> {
  await requireAdmin();
  if (!UUID_RE.test(id)) return NOT_FOUND;
  const [row] = await db
    .select({
      type: translationProviders.type,
      baseUrl: translationProviders.baseUrl,
      model: translationProviders.model,
    })
    .from(translationProviders)
    .where(eq(translationProviders.id, id));
  if (!row) return NOT_FOUND;
  return testProviderAction({
    id,
    type: row.type,
    baseUrl: row.baseUrl ?? "",
    model: row.model ?? "",
    apiKey: "",
  });
}

export async function setDefaultProviderAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  if (!UUID_RE.test(id)) return NOT_FOUND;
  const found = await db.transaction(async (tx) => {
    const [row] = await tx
      .select({ id: translationProviders.id })
      .from(translationProviders)
      .where(eq(translationProviders.id, id))
      .for("update");
    if (!row) return false;
    // Unset first: the partial unique index allows only one default at any time.
    await tx
      .update(translationProviders)
      .set({ isDefault: false })
      .where(eq(translationProviders.isDefault, true));
    await tx
      .update(translationProviders)
      .set({ isDefault: true })
      .where(eq(translationProviders.id, id));
    return true;
  });
  if (!found) return NOT_FOUND;
  revalidatePath(SETTINGS_PATH);
  return { ok: true };
}

export async function deleteProviderAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  if (!UUID_RE.test(id)) return NOT_FOUND;
  const [deleted] = await db
    .delete(translationProviders)
    .where(eq(translationProviders.id, id))
    .returning({ id: translationProviders.id });
  if (!deleted) return NOT_FOUND;
  revalidatePath(SETTINGS_PATH);
  return { ok: true };
}

/** The keys a bulk run would translate, so the modal can show the exact cost up front. */
export async function getTranslatableKeyIdsAction(input: {
  projectId: string;
  localeId: string;
  mode: TranslateMode;
  /** Restricts the run to a selection. */
  keyIds?: string[];
}): Promise<ActionResult<{ keyIds: string[] }>> {
  const { projectId, localeId, mode, keyIds } = input;
  const ids = [projectId, localeId, ...(keyIds ?? [])];
  if (
    !["missing", "outdated", "open"].includes(mode) ||
    (keyIds && (!Array.isArray(keyIds) || keyIds.length > 10_000)) ||
    !ids.every((id) => typeof id === "string" && UUID_RE.test(id))
  ) {
    return { ok: false, error: "Ungültige Anfrage." };
  }
  await requireProjectAccess(projectId);

  const rows = await db
    .select({ id: translationKeys.id })
    .from(translationKeys)
    .leftJoin(
      translations,
      and(eq(translations.keyId, translationKeys.id), eq(translations.localeId, localeId)),
    )
    .where(
      and(
        eq(translationKeys.projectId, projectId),
        keyIds ? inArray(translationKeys.id, keyIds) : undefined,
        translatableFilter(mode),
      ),
    )
    .orderBy(translationKeys.namespace, translationKeys.key);
  return { ok: true, keyIds: rows.map((r) => r.id) };
}
