import { getMissingPlaceholders } from "@/lib/i18n/placeholders";
import { entryId, type TranslateOptions, type TranslationEntry } from "./types";

export const REQUEST_TIMEOUT_MS = 30_000;
// Keeps one request well inside the timeout and the model's output budget.
export const LLM_CHUNK_SIZE = 40;

export class TranslationProviderError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "TranslationProviderError";
  }
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** POST JSON with a 30s timeout merged into the caller's signal. Error bodies are truncated. */
export async function postJson(
  url: string,
  body: unknown,
  headers: Record<string, string>,
  signal?: AbortSignal,
): Promise<unknown> {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      cache: "no-store",
    });
  } catch (error) {
    if (timeout.aborted)
      throw new TranslationProviderError("Zeitüberschreitung beim Provider (30 s).");
    if (signal?.aborted) throw new TranslationProviderError("Übersetzung abgebrochen.");
    throw new TranslationProviderError(
      `Provider nicht erreichbar: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const text = await res.text();
  if (!res.ok) {
    throw new TranslationProviderError(
      `Provider-Fehler ${res.status}: ${text.slice(0, 300) || res.statusText}`,
      res.status,
    );
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new TranslationProviderError("Provider lieferte kein gültiges JSON.");
  }
}

export const trimSlash = (url: string) => url.replace(/\/+$/, "");

/** System + user prompt for LLM providers. Entries are addressed by their index in the chunk. */
export function buildPrompt(entries: TranslationEntry[], options: TranslateOptions) {
  const system = [
    `You are a professional software localization translator. Translate UI strings from "${options.sourceLocale}" to "${options.targetLocale}".`,
    "Rules:",
    "- Keep every placeholder exactly as written, e.g. {name}, {{count}}, %s, %1$s, %d, %@, $1, and keep HTML/XML tags intact.",
    "- Keep leading/trailing whitespace and line breaks. Do not add quotes, notes or explanations.",
    "- Use the key, namespace and description only as context; never translate them.",
    '- Answer with a single JSON object mapping each input "id" to its translated string, nothing else.',
    options.projectContext?.trim() ? `Project context: ${options.projectContext.trim()}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const items = entries.map((e, i) => ({
    id: String(i),
    namespace: e.namespace,
    key: e.key,
    ...(e.description ? { description: e.description } : {}),
    text: e.sourceText,
  }));
  return { system, user: JSON.stringify(items) };
}

/** Parses the model's JSON answer and keeps only translations that preserve all placeholders. */
export function parseLlmResult(raw: string, entries: TranslationEntry[]): Map<string, string> {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end < start)
    throw new TranslationProviderError("Modell lieferte kein JSON-Objekt.");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.slice(start, end + 1));
  } catch {
    throw new TranslationProviderError("Modell lieferte ungültiges JSON.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new TranslationProviderError("Modell lieferte kein JSON-Objekt.");
  }

  const answers = parsed as Record<string, unknown>;
  const result = new Map<string, string>();
  entries.forEach((entry, i) => {
    const value = answers[String(i)];
    if (typeof value !== "string" || value.includes("\0")) return;
    if (value.trim() === "" && entry.sourceText.trim() !== "") return;
    if (getMissingPlaceholders(entry.sourceText, value).length > 0) return;
    result.set(entryId(entry), value);
  });
  return result;
}

/** Runs chunked LLM requests; blank source texts are copied through without a request. */
export async function translateWithLlm(
  entries: TranslationEntry[],
  options: TranslateOptions,
  complete: (prompt: { system: string; user: string }) => Promise<string>,
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const pending: TranslationEntry[] = [];
  for (const entry of entries) {
    if (entry.sourceText.trim() === "") result.set(entryId(entry), entry.sourceText);
    else pending.push(entry);
  }
  for (const part of chunk(pending, LLM_CHUNK_SIZE)) {
    const raw = await complete(buildPrompt(part, options));
    for (const [id, value] of parseLlmResult(raw, part)) result.set(id, value);
  }
  return result;
}
