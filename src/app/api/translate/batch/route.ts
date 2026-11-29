import { apiError } from "@/lib/api/http";
import { UUID_RE } from "@/lib/auth/session";
import { revalidateProject } from "@/lib/projects/lookup";
import { safeProviderError } from "@/lib/translation/redact";
import { BATCH_SIZE } from "@/lib/translation/shared";
import {
  loadKeys,
  prepareTranslation,
  saveMachineTranslations,
  translateKeys,
} from "@/lib/translation/translate";

/** Translates and saves up to BATCH_SIZE open keys; finished translations are left alone. */
export async function POST(request: Request) {
  const prepared = await prepareTranslation(request);
  if (prepared instanceof Response) return prepared;
  const { context, body } = prepared;

  const { keyIds } = body;
  if (
    !Array.isArray(keyIds) ||
    keyIds.length === 0 ||
    keyIds.length > BATCH_SIZE ||
    !keyIds.every((id) => typeof id === "string" && UUID_RE.test(id))
  ) {
    return apiError(400, `Zwischen 1 und ${BATCH_SIZE} gültige Keys erforderlich.`);
  }

  const keys = await loadKeys(context, keyIds as string[]);
  const open = keys.filter((k) => k.status !== "translated");
  const alreadyDone = keys.length - open.length;
  if (open.length === 0) {
    return Response.json({ saved: [], skipped: [], unchanged: alreadyDone });
  }

  try {
    const results = await translateKeys(context, open, request.signal);
    // Cancelled by the user: don't write anything they no longer expect.
    if (request.signal.aborted) return apiError(499, "Übersetzung abgebrochen.");
    const response = await saveMachineTranslations(context, open, results);
    revalidateProject(context.project.slug);
    return Response.json({ ...response, unchanged: response.unchanged + alreadyDone });
  } catch (error) {
    return apiError(502, safeProviderError(error, context.apiKey));
  }
}
