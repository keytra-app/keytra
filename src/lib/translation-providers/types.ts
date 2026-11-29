import type { translationProviderType } from "@/db/schema";

export type TranslationProviderType = (typeof translationProviderType.enumValues)[number];

export type TranslationEntry = {
  key: string;
  namespace: string;
  sourceText: string;
  description?: string | null;
};

export type TranslateOptions = {
  sourceLocale: string;
  targetLocale: string;
  projectContext?: string | null;
  signal?: AbortSignal;
};

/** Resolved provider settings; apiKey is already decrypted and must never be logged. */
export type ProviderConfig = {
  type: TranslationProviderType;
  baseUrl: string | null;
  model: string | null;
  apiKey: string | null;
};

export interface TranslationProviderAdapter {
  /**
   * Returns entryId(entry) -> translated text. Entries the provider skipped or that failed
   * placeholder validation are missing from the map.
   */
  translateBatch(
    entries: TranslationEntry[],
    options: TranslateOptions,
  ): Promise<Map<string, string>>;
}

// Namespace and key never contain "\0" (rejected on write), so the id is collision-free.
export const entryId = (entry: Pick<TranslationEntry, "namespace" | "key">) =>
  `${entry.namespace}\0${entry.key}`;
