import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import type { db } from "@/db";
import {
  type KeyState,
  projectLocales,
  revisions,
  revisionSource,
  type RevisionState,
  translationKeys,
  translations,
  type TranslationState,
} from "@/db/schema";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type RevisionSource = (typeof revisionSource.enumValues)[number];
export type RevisionAction = (typeof revisions.action.enumValues)[number];

export type RevisionActor = { id: string | null; label: string };

/** Who changed something, and through which path. One batch per user-visible operation. */
export type RevisionMeta = { source: RevisionSource; actor: RevisionActor };

export type RevisionEntry = {
  entityType: "key" | "translation";
  keyId: string | null;
  namespace: string;
  keyName: string;
  /** Locale code; null for the source key. */
  locale: string | null;
  before: RevisionState | null;
  after: RevisionState | null;
  /** Defaults to create/update/delete derived from before/after. */
  action?: RevisionAction;
};

export const apiKeyActor = (name: string): RevisionActor => ({
  id: null,
  label: `API Key (${name})`,
});
export const aiActor = (userId: string | null, provider: string): RevisionActor => ({
  id: userId,
  label: `AI (${provider})`,
});

export const keyState = (row: { sourceValue: string; description: string | null }): KeyState => ({
  sourceText: row.sourceValue,
  description: row.description,
});

export const translationState = (row: {
  value: string;
  status: TranslationState["status"];
  isMachineTranslated: boolean;
}): TranslationState => ({
  value: row.value,
  status: row.status,
  isMachineTranslated: row.isMachineTranslated,
});

/** Order-insensitive deep equality for the flat state objects. */
export function sameState(a: RevisionState | null, b: RevisionState | null): boolean {
  if (a === null || b === null) return a === b;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every(
    (k) => (a as Record<string, unknown>)[k] === (b as Record<string, unknown>)[k],
  );
}

const deriveAction = (entry: RevisionEntry): RevisionAction =>
  entry.action ?? (entry.before === null ? "create" : entry.after === null ? "delete" : "update");

// 13 columns per row keeps one insert well below Postgres' 65535 bind parameters.
const INSERT_BATCH = 1000;

/**
 * Writes revisions inside the caller's transaction, so history and data commit together.
 * No-op entries (before equals after) are dropped. Returns the batch id.
 */
export async function recordRevisions(
  tx: Tx,
  projectId: string,
  meta: RevisionMeta,
  entries: RevisionEntry[],
  batchId: string = randomUUID(),
): Promise<string> {
  const rows = entries
    .filter((e) => !sameState(e.before, e.after))
    .map((e) => ({
      projectId,
      batchId,
      entityType: e.entityType,
      keyId: e.keyId,
      namespace: e.namespace,
      keyName: e.keyName,
      locale: e.locale,
      action: deriveAction(e),
      beforeState: e.before,
      afterState: e.after,
      source: meta.source,
      actorId: meta.actor.id,
      actorLabel: meta.actor.label,
    }));
  for (let i = 0; i < rows.length; i += INSERT_BATCH) {
    await tx.insert(revisions).values(rows.slice(i, i + INSERT_BATCH));
  }
  return batchId;
}

/** Current translations of the given keys with their locale code, as revision "before" rows. */
export function selectTranslationsOf(tx: Tx, keyIds: string[]) {
  return tx
    .select({
      keyId: translations.keyId,
      locale: projectLocales.code,
      value: translations.value,
      status: translations.status,
      isMachineTranslated: translations.isMachineTranslated,
    })
    .from(translations)
    .innerJoin(projectLocales, eq(projectLocales.id, translations.localeId))
    .where(inArray(translations.keyId, keyIds));
}

/**
 * Builds `delete` entries for keys about to be deleted, including all their translations, so a
 * rollback can restore both. Call before the DELETE, in the same transaction.
 */
export async function keyDeletionEntries(tx: Tx, keyIds: string[]): Promise<RevisionEntry[]> {
  const entries: RevisionEntry[] = [];
  for (let i = 0; i < keyIds.length; i += INSERT_BATCH) {
    const batch = keyIds.slice(i, i + INSERT_BATCH);
    const keys = await tx
      .select({
        id: translationKeys.id,
        namespace: translationKeys.namespace,
        key: translationKeys.key,
        sourceValue: translationKeys.sourceValue,
        description: translationKeys.description,
      })
      .from(translationKeys)
      .where(inArray(translationKeys.id, batch));
    const byId = new Map(keys.map((k) => [k.id, k]));
    for (const k of keys) {
      entries.push({
        entityType: "key",
        keyId: k.id,
        namespace: k.namespace,
        keyName: k.key,
        locale: null,
        before: keyState(k),
        after: null,
      });
    }
    for (const t of await selectTranslationsOf(tx, batch)) {
      const k = byId.get(t.keyId)!;
      entries.push({
        entityType: "translation",
        keyId: k.id,
        namespace: k.namespace,
        keyName: k.key,
        locale: t.locale,
        before: translationState(t),
        after: null,
      });
    }
  }
  return entries;
}
