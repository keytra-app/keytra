import { getMissingPlaceholders, PLACEHOLDER_RE } from "@/lib/i18n/placeholders";
import { chunk, postJson, TranslationProviderError, trimSlash } from "./shared";
import { entryId, type ProviderConfig, type TranslationProviderAdapter } from "./types";

const DEEPL_FREE_URL = "https://api-free.deepl.com";
const DEEPL_PRO_URL = "https://api.deepl.com";
// DeepL accepts at most 50 texts per request.
const DEEPL_CHUNK_SIZE = 50;

// Target variants DeepL supports; any other region falls back to the bare language.
const TARGET_VARIANTS = new Set([
  "EN-GB",
  "EN-US",
  "PT-BR",
  "PT-PT",
  "ZH-HANS",
  "ZH-HANT",
  "ES-419",
]);
const TARGET_ALIASES: Record<string, string> = {
  "ZH-CN": "ZH-HANS",
  "ZH-TW": "ZH-HANT",
  "ZH-HK": "ZH-HANT",
};

export function toDeeplTarget(locale: string): string {
  const code = locale.replace(/_/g, "-").toUpperCase();
  const mapped = TARGET_ALIASES[code] ?? code;
  return TARGET_VARIANTS.has(mapped) ? mapped : mapped.split("-")[0];
}

export const toDeeplSource = (locale: string) => locale.split(/[-_]/)[0].toUpperCase();

const escapeXml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const unescapeXml = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");

/** Wraps placeholders in <x> tags that DeepL leaves untouched (tag_handling=xml, ignore_tags=x). */
export const protectPlaceholders = (text: string) =>
  escapeXml(text).replace(PLACEHOLDER_RE, (m) => (m === "%%" ? m : `<x>${m}</x>`));

export const restorePlaceholders = (text: string) =>
  unescapeXml(text.replace(/<x>([\s\S]*?)<\/x>/g, "$1"));

type DeeplResponse = { translations?: { text?: string }[] };

export function createDeeplAdapter(config: ProviderConfig): TranslationProviderAdapter {
  if (!config.apiKey) throw new TranslationProviderError("DeepL benötigt einen API-Key.");
  // Free-plan keys end in ":fx".
  const base = config.baseUrl || (config.apiKey.endsWith(":fx") ? DEEPL_FREE_URL : DEEPL_PRO_URL);
  const url = `${trimSlash(base)}/v2/translate`;
  const headers = { authorization: `DeepL-Auth-Key ${config.apiKey}` };

  return {
    async translateBatch(entries, options) {
      const result = new Map<string, string>();
      const pending = entries.filter((e) => {
        if (e.sourceText.trim() !== "") return true;
        result.set(entryId(e), e.sourceText);
        return false;
      });

      for (const part of chunk(pending, DEEPL_CHUNK_SIZE)) {
        const data = (await postJson(
          url,
          {
            text: part.map((e) => protectPlaceholders(e.sourceText)),
            source_lang: toDeeplSource(options.sourceLocale),
            target_lang: toDeeplTarget(options.targetLocale),
            tag_handling: "xml",
            ignore_tags: ["x"],
            preserve_formatting: true,
            ...(options.projectContext?.trim() ? { context: options.projectContext.trim() } : {}),
          },
          headers,
          options.signal,
        )) as DeeplResponse;

        const translations = data.translations ?? [];
        if (translations.length !== part.length) {
          throw new TranslationProviderError("DeepL lieferte eine unerwartete Anzahl an Texten.");
        }
        part.forEach((entry, i) => {
          const raw = translations[i]?.text;
          if (typeof raw !== "string") return;
          const value = restorePlaceholders(raw);
          if (value.trim() === "" || getMissingPlaceholders(entry.sourceText, value).length > 0)
            return;
          result.set(entryId(entry), value);
        });
      }
      return result;
    },
  };
}
