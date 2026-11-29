import { postJson, translateWithLlm, TranslationProviderError, trimSlash } from "./shared";
import type { ProviderConfig, TranslationProviderAdapter } from "./types";

export const ANTHROPIC_DEFAULT_BASE_URL = "https://api.anthropic.com/v1";
export const ANTHROPIC_DEFAULT_MODEL = "claude-haiku-5-5";
const ANTHROPIC_VERSION = "2023-06-01";

type MessagesResponse = { content?: { type: string; text?: string }[] };

export function createAnthropicAdapter(config: ProviderConfig): TranslationProviderAdapter {
  if (!config.apiKey) throw new TranslationProviderError("Anthropic benötigt einen API-Key.");
  const url = `${trimSlash(config.baseUrl || ANTHROPIC_DEFAULT_BASE_URL)}/messages`;
  const headers = { "x-api-key": config.apiKey, "anthropic-version": ANTHROPIC_VERSION };

  return {
    translateBatch: (entries, options) =>
      translateWithLlm(entries, options, async ({ system, user }) => {
        const data = (await postJson(
          url,
          {
            model: config.model || ANTHROPIC_DEFAULT_MODEL,
            max_tokens: 8192,
            temperature: 0.2,
            system,
            messages: [{ role: "user", content: user }],
          },
          headers,
          options.signal,
        )) as MessagesResponse;
        const text = (data.content ?? [])
          .filter((block) => block.type === "text")
          .map((block) => block.text ?? "")
          .join("");
        if (!text) throw new TranslationProviderError("Leere Modellantwort.");
        return text;
      }),
  };
}
