import {
  ANTHROPIC_DEFAULT_BASE_URL,
  ANTHROPIC_DEFAULT_MODEL,
} from "@/lib/translation-providers/anthropic";
import { GEMINI_DEFAULT_BASE_URL, GEMINI_DEFAULT_MODEL } from "@/lib/translation-providers/gemini";
import {
  OPENAI_DEFAULT_BASE_URL,
  OPENAI_DEFAULT_MODEL,
} from "@/lib/translation-providers/openai-compatible";
import type { TranslationProviderType } from "@/lib/translation-providers/types";

export const PROVIDER_TYPE_LABELS: Record<TranslationProviderType, string> = {
  openai_compatible: "OpenAI",
  anthropic: "Anthropic",
  gemini: "Gemini",
  deepl: "DeepL",
};

type Preset = {
  label: string;
  type: TranslationProviderType;
  baseUrl: string;
  model: string;
};

export const PROVIDER_PRESETS: Preset[] = [
  {
    label: "OpenAI",
    type: "openai_compatible",
    baseUrl: OPENAI_DEFAULT_BASE_URL,
    model: OPENAI_DEFAULT_MODEL,
  },
  {
    label: "OpenRouter",
    type: "openai_compatible",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openai/gpt-4o-mini",
  },
  {
    label: "DeepSeek",
    type: "openai_compatible",
    baseUrl: "https://api.deepseek.com/v1",
    model: "deepseek-chat",
  },
  {
    label: "Ollama (lokal)",
    type: "openai_compatible",
    baseUrl: "http://localhost:11434/v1",
    model: "llama3.2",
  },
  {
    label: "Anthropic",
    type: "anthropic",
    baseUrl: ANTHROPIC_DEFAULT_BASE_URL,
    model: ANTHROPIC_DEFAULT_MODEL,
  },
  {
    label: "Google Gemini",
    type: "gemini",
    baseUrl: GEMINI_DEFAULT_BASE_URL,
    model: GEMINI_DEFAULT_MODEL,
  },
  // Empty base URL: the adapter picks the free or pro endpoint from the key.
  { label: "DeepL", type: "deepl", baseUrl: "", model: "" },
];
