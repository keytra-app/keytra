import { createAnthropicAdapter } from "./anthropic";
import { createDeeplAdapter } from "./deepl";
import { createGeminiAdapter } from "./gemini";
import { createOpenAiCompatibleAdapter } from "./openai-compatible";
import { TranslationProviderError } from "./shared";
import type { ProviderConfig, TranslationProviderAdapter } from "./types";

export { TranslationProviderError } from "./shared";
export * from "./types";

export function createTranslationAdapter(config: ProviderConfig): TranslationProviderAdapter {
  if (config.baseUrl && !/^https?:\/\//i.test(config.baseUrl)) {
    throw new TranslationProviderError("Base-URL muss mit http:// oder https:// beginnen.");
  }
  switch (config.type) {
    case "openai_compatible":
      return createOpenAiCompatibleAdapter(config);
    case "anthropic":
      return createAnthropicAdapter(config);
    case "gemini":
      return createGeminiAdapter(config);
    case "deepl":
      return createDeeplAdapter(config);
  }
}
