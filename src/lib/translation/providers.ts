import { asc, desc, isNull } from "drizzle-orm";
import { db } from "@/db";
import { translationProviders } from "@/db/schema";
import { isEncryptionConfigured } from "@/lib/crypto";
import type { TranslationProviderType } from "@/lib/translation-providers/types";

/** What the settings page may see. Never add encryptedApiKey here. */
export type ProviderRow = {
  id: string;
  name: string;
  type: TranslationProviderType;
  baseUrl: string | null;
  model: string | null;
  keyMask: string | null;
  isDefault: boolean;
};

/** What every user of the editor may see. */
export type ProviderOption = Pick<ProviderRow, "id" | "name" | "type" | "isDefault">;

export function listProviders(): Promise<ProviderRow[]> {
  return db
    .select({
      id: translationProviders.id,
      name: translationProviders.name,
      type: translationProviders.type,
      baseUrl: translationProviders.baseUrl,
      model: translationProviders.model,
      keyMask: translationProviders.keyMask,
      isDefault: translationProviders.isDefault,
    })
    .from(translationProviders)
    .orderBy(asc(translationProviders.name));
}

/** Usable providers, default first. Empty means: show no translation UI at all. */
export function listProviderOptions(): Promise<ProviderOption[]> {
  return (
    db
      .select({
        id: translationProviders.id,
        name: translationProviders.name,
        type: translationProviders.type,
        isDefault: translationProviders.isDefault,
      })
      .from(translationProviders)
      // Without a master key only keyless providers (local Ollama) can work.
      .where(isEncryptionConfigured() ? undefined : isNull(translationProviders.encryptedApiKey))
      .orderBy(desc(translationProviders.isDefault), asc(translationProviders.name))
  );
}
