import { postJson, translateWithLlm, TranslationProviderError, trimSlash } from "./shared";
import type { ProviderConfig, TranslationProviderAdapter } from "./types";

export const OPENAI_DEFAULT_BASE_URL = "https://api.openai.com/v1";
export const OPENAI_DEFAULT_MODEL = "gpt-4o-mini";

type ChatCompletion = { choices?: { message?: { content?: string | null } }[] };

/** OpenAI Chat Completions API; also OpenRouter, Ollama (/v1), LM Studio, vLLM … */
export function createOpenAiCompatibleAdapter(config: ProviderConfig): TranslationProviderAdapter {
  const url = `${trimSlash(config.baseUrl || OPENAI_DEFAULT_BASE_URL)}/chat/completions`;
  const headers: Record<string, string> = config.apiKey
    ? { authorization: `Bearer ${config.apiKey}` }
    : {};

  return {
    translateBatch: (entries, options) =>
      translateWithLlm(entries, options, async ({ system, user }) => {
        const data = (await postJson(
          url,
          {
            model: config.model || OPENAI_DEFAULT_MODEL,
            temperature: 0.2,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: system },
              { role: "user", content: user },
            ],
          },
          headers,
          options.signal,
        )) as ChatCompletion;
        const content = data.choices?.[0]?.message?.content;
        if (typeof content !== "string")
          throw new TranslationProviderError("Empty model response.");
        return content;
      }),
  };
}
