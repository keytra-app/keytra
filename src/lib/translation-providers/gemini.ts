import { postJson, translateWithLlm, TranslationProviderError, trimSlash } from "./shared";
import type { ProviderConfig, TranslationProviderAdapter } from "./types";

export const GEMINI_DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
export const GEMINI_DEFAULT_MODEL = "gemini-2.5-flash";

type GenerateContentResponse = {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
};

export function createGeminiAdapter(config: ProviderConfig): TranslationProviderAdapter {
  if (!config.apiKey) throw new TranslationProviderError("Gemini benötigt einen API-Key.");
  const model = encodeURIComponent(config.model || GEMINI_DEFAULT_MODEL);
  // Key goes in a header, not the query string, so it never shows up in URLs or error messages.
  const url = `${trimSlash(config.baseUrl || GEMINI_DEFAULT_BASE_URL)}/models/${model}:generateContent`;
  const headers = { "x-goog-api-key": config.apiKey };

  return {
    translateBatch: (entries, options) =>
      translateWithLlm(entries, options, async ({ system, user }) => {
        const data = (await postJson(
          url,
          {
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: "user", parts: [{ text: user }] }],
            generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
          },
          headers,
          options.signal,
        )) as GenerateContentResponse;
        const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
        if (!text) throw new TranslationProviderError("Leere Modellantwort.");
        return text;
      }),
  };
}
