/** Error text for UI responses: some providers echo the rejected key back. */
export function safeProviderError(error: unknown, apiKey?: string | null): string {
  const message = error instanceof Error ? error.message : "Unknown error.";
  return apiKey ? message.replaceAll(apiKey, "••••") : message;
}
