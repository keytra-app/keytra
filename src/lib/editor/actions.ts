"use server";

import { type ActionResult, asText } from "@/lib/action-result";
import { isValidNamespace } from "@/lib/api/http";
import { requireAdmin, requireProjectAccess, UUID_RE } from "@/lib/auth/session";
import { findProjectById, revalidateProject } from "@/lib/projects/lookup";
import { deleteKeys, insertKey, saveTranslation, updateKey } from "./keys";
import type { SourceKey } from "./queries";

const MAX_KEY_LENGTH = 512;
const MAX_NAMESPACE_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 1000;
// Stays well below Postgres' 65535 bind-parameter limit for the `inArray` queries.
const MAX_BULK_KEYS = 10_000;

const INVALID_ID = { ok: false, error: "Invalid ID." } as const;
const INVALID_SOURCE = { ok: false, error: "Invalid source text." } as const;
const PROJECT_NOT_FOUND = { ok: false, error: "Project not found." } as const;
const KEY_NOT_FOUND = { ok: false, error: "Key not found." } as const;
const DESCRIPTION_TOO_LONG = {
  ok: false,
  error: `Description must be at most ${MAX_DESCRIPTION_LENGTH} characters.`,
} as const;

// Server Action inputs are untrusted at runtime, whatever their static type says.
const isStorableText = (value: unknown): value is string =>
  typeof value === "string" && !value.includes("\0");

const actorOf = (user: { id: string; name: string }) => ({ id: user.id, label: user.name });

const isValidDescription = (description: string | null) =>
  !description || (description.length <= MAX_DESCRIPTION_LENGTH && isStorableText(description));

export async function saveTranslationAction(input: {
  projectId: string;
  keyId: string;
  localeId: string;
  value: string;
  /** The source text the translator saw; a mismatch means the source changed meanwhile. */
  sourceValue: string;
}): Promise<ActionResult<{ updatedAt: string; updatedByName: string }>> {
  if (![input.projectId, input.keyId, input.localeId].every((id) => UUID_RE.test(id))) {
    return INVALID_ID;
  }

  const user = await requireProjectAccess(input.projectId);

  if (!isStorableText(input.value)) return { ok: false, error: "Invalid translation text." };
  if (typeof input.sourceValue !== "string") return INVALID_SOURCE;

  const result = await saveTranslation({ ...input, actor: { id: user.id, label: user.name } });
  if (!result.ok) return result;

  revalidateProject(result.projectSlug);
  return { ok: true, updatedAt: result.updatedAt.toISOString(), updatedByName: user.name };
}

export async function createKeyAction(input: {
  projectId: string;
  namespace?: string;
  key: string;
  sourceValue: string;
  description?: string;
}): Promise<ActionResult<{ item: SourceKey }>> {
  const user = await requireAdmin();

  if (!UUID_RE.test(input.projectId)) return { ok: false, error: "Invalid project ID." };

  const namespace = asText(input.namespace).trim() || "default";
  const key = asText(input.key).trim();
  const description = asText(input.description).trim() || null;

  if (namespace.length > MAX_NAMESPACE_LENGTH || !isValidNamespace(namespace)) {
    return {
      ok: false,
      error: `Namespace must be at most ${MAX_NAMESPACE_LENGTH} characters and can’t be “*”.`,
    };
  }
  if (!key || key.length > MAX_KEY_LENGTH || key.includes("\0")) {
    return { ok: false, error: `Key must be between 1 and ${MAX_KEY_LENGTH} characters.` };
  }
  if (!isStorableText(input.sourceValue)) return INVALID_SOURCE;
  if (!isValidDescription(description)) return DESCRIPTION_TOO_LONG;

  const project = await findProjectById(input.projectId);
  if (!project) return PROJECT_NOT_FOUND;

  const item = await insertKey(
    {
      projectId: project.id,
      namespace,
      key,
      sourceValue: input.sourceValue,
      description,
    },
    actorOf(user),
  );
  if (!item) {
    return { ok: false, error: `The key “${key}” already exists in namespace “${namespace}”.` };
  }

  revalidateProject(project.slug);
  return { ok: true, item };
}

export async function updateKeyAction(input: {
  projectId: string;
  keyId: string;
  sourceValue?: string;
  description?: string | null;
}): Promise<
  ActionResult<{ sourceChanged: boolean; sourceValue: string; description: string | null }>
> {
  const user = await requireAdmin();

  if (!UUID_RE.test(input.projectId) || !UUID_RE.test(input.keyId)) return INVALID_ID;
  if (input.sourceValue !== undefined && !isStorableText(input.sourceValue)) {
    return INVALID_SOURCE;
  }

  const description =
    input.description === undefined ? undefined : asText(input.description).trim() || null;
  if (description !== undefined && !isValidDescription(description)) return DESCRIPTION_TOO_LONG;

  const project = await findProjectById(input.projectId);
  if (!project) return PROJECT_NOT_FOUND;

  const result = await updateKey(
    project.id,
    input.keyId,
    { sourceValue: input.sourceValue, description },
    actorOf(user),
  );
  if (!result) return KEY_NOT_FOUND;

  revalidateProject(project.slug);
  return { ok: true, ...result };
}

export async function deleteKeyAction(input: {
  projectId: string;
  keyId: string;
}): Promise<ActionResult> {
  const user = await requireAdmin();

  if (!UUID_RE.test(input.projectId) || !UUID_RE.test(input.keyId)) return INVALID_ID;

  const project = await findProjectById(input.projectId);
  if (!project) return PROJECT_NOT_FOUND;

  const meta = { source: "editor", actor: actorOf(user) } as const;
  if (!(await deleteKeys(project.id, [input.keyId], meta))) return KEY_NOT_FOUND;

  revalidateProject(project.slug);
  return { ok: true };
}

function sanitizeKeyIds(rawIds: unknown): string[] | null {
  if (!Array.isArray(rawIds) || rawIds.length > MAX_BULK_KEYS) return null;
  const unique = new Set<string>();
  for (const id of rawIds) {
    if (typeof id !== "string" || !UUID_RE.test(id)) return null;
    unique.add(id);
  }
  return [...unique];
}

export async function bulkDeleteKeysAction(input: {
  projectId: string;
  keyIds: string[];
}): Promise<ActionResult<{ deletedCount: number }>> {
  const user = await requireAdmin();

  if (!UUID_RE.test(input.projectId)) return { ok: false, error: "Invalid project ID." };
  const keyIds = sanitizeKeyIds(input.keyIds);
  if (!keyIds || keyIds.length === 0) {
    return { ok: false, error: "Select at least one valid key." };
  }

  const project = await findProjectById(input.projectId);
  if (!project) return PROJECT_NOT_FOUND;

  const deletedCount = await deleteKeys(project.id, keyIds, {
    source: "bulk",
    actor: actorOf(user),
  });
  if (deletedCount === 0) return KEY_NOT_FOUND;

  revalidateProject(project.slug);
  return { ok: true, deletedCount };
}
