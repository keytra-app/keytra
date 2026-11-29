import { apiError } from "@/lib/api/http";
import { UUID_RE } from "@/lib/auth/session";
import { safeProviderError } from "@/lib/translation/redact";
import { loadKeys, prepareTranslation, translateKeys } from "@/lib/translation/translate";
import { entryId } from "@/lib/translation-providers/types";

/** Translates one key and returns the draft. Nothing is saved. */
export async function POST(request: Request) {
  const prepared = await prepareTranslation(request);
  if (prepared instanceof Response) return prepared;
  const { context, body } = prepared;

  const { keyId } = body;
  if (typeof keyId !== "string" || !UUID_RE.test(keyId)) return apiError(400, "Ungültige ID.");
  const [key] = await loadKeys(context, [keyId]);
  if (!key) return apiError(404, "Key nicht gefunden.");

  try {
    const value = (await translateKeys(context, [key], request.signal)).get(entryId(key));
    if (value === undefined) {
      return apiError(422, "Keine gültige Übersetzung erhalten (Platzhalter fehlen?).");
    }
    return Response.json({ value });
  } catch (error) {
    return apiError(502, safeProviderError(error, context.apiKey));
  }
}
