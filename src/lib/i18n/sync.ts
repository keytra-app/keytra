import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { projectLocales, projects, translationKeys, translations } from "@/db/schema";
import { notifyProjectChanged } from "@/lib/projects/webhook";
import {
  keyDeletionEntries,
  keyState,
  recordRevisions,
  type RevisionEntry,
  type RevisionMeta,
  selectTranslationsOf,
  translationState,
} from "@/lib/revisions";
import { computeSourceHash } from "./json";

// Keeps statements well below Postgres' 65535 bind parameter limit.
const BATCH = 1000;

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

function chunks<T>(items: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += BATCH) out.push(items.slice(i, i + BATCH));
  return out;
}

/**
 * Serializes writes per project (imports, editor saves, AI, rollbacks), which gives revisions a
 * total order. "no key update" doesn't block FK inserts.
 */
export async function lockProject(tx: Tx, projectId: string) {
  await tx
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.id, projectId))
    .for("no key update");
}

const inNamespace = (projectId: string, namespace: string) =>
  and(eq(translationKeys.projectId, projectId), eq(translationKeys.namespace, namespace));

export type SyncItem = {
  key: string;
  action: "added" | "updated" | "unchanged" | "pruned";
  oldValue?: string;
  newValue?: string;
};

export type SyncResult = {
  added: number;
  updated: number;
  unchanged: number;
  pruned: number;
  items: SyncItem[];
};

type ExistingKey = {
  id: string;
  key: string;
  sourceValue: string;
  sourceHash: string;
  description: string | null;
};

type SourcePlan = {
  items: SyncItem[];
  inserts: (typeof translationKeys.$inferInsert)[];
  updates: { row: ExistingKey; sourceValue: string; sourceHash: string }[];
  pruned: ExistingKey[];
};

function planSourceSync(
  existing: ExistingKey[],
  { projectId, namespace, entries, prune }: SourceSyncInput,
): SourcePlan {
  const remaining = new Map(existing.map((row) => [row.key, row]));
  const plan: SourcePlan = { items: [], inserts: [], updates: [], pruned: [] };

  for (const [key, value] of Object.entries(entries)) {
    const sourceHash = computeSourceHash(value);
    const row = remaining.get(key);
    remaining.delete(key);
    if (!row) {
      plan.inserts.push({ projectId, namespace, key, sourceValue: value, sourceHash });
      plan.items.push({ key, action: "added", newValue: value });
    } else if (row.sourceHash !== sourceHash) {
      plan.updates.push({ row, sourceValue: value, sourceHash });
      plan.items.push({ key, action: "updated", oldValue: row.sourceValue, newValue: value });
    } else {
      plan.items.push({ key, action: "unchanged", oldValue: row.sourceValue, newValue: value });
    }
  }

  if (prune) plan.pruned = [...remaining.values()];
  for (const row of plan.pruned) {
    plan.items.push({ key: row.key, action: "pruned", oldValue: row.sourceValue });
  }
  return plan;
}

async function applySourcePlan(
  tx: Tx,
  { projectId, namespace, meta }: SourceSyncInput,
  { inserts, updates, pruned }: SourcePlan,
) {
  const entries: RevisionEntry[] = [];
  const ref = (row: { id: string; key: string }) => ({
    keyId: row.id,
    namespace,
    keyName: row.key,
  });

  for (const batch of chunks(inserts)) {
    const created = await tx
      .insert(translationKeys)
      .values(batch)
      .returning({ id: translationKeys.id, key: translationKeys.key });
    const byKey = new Map(batch.map((row) => [row.key, row]));
    for (const row of created) {
      const after = keyState({ sourceValue: byKey.get(row.key)!.sourceValue, description: null });
      entries.push({ entityType: "key", ...ref(row), locale: null, before: null, after });
    }
  }
  // shortcut: one UPDATE per changed key; batch via UPDATE … FROM if large re-pushes get slow.
  for (const { row, sourceValue, sourceHash } of updates) {
    await tx
      .update(translationKeys)
      .set({ sourceValue, sourceHash })
      .where(eq(translationKeys.id, row.id));
    entries.push({
      entityType: "key",
      ...ref(row),
      locale: null,
      before: keyState(row),
      after: keyState({ sourceValue, description: row.description }),
    });
  }
  for (const batch of chunks(updates.map((u) => u.row))) {
    const ids = batch.map((row) => row.id);
    const byId = new Map(batch.map((row) => [row.id, row]));
    for (const t of await selectTranslationsOf(tx, ids)) {
      if (t.status !== "translated") continue;
      const before = translationState(t);
      entries.push({
        entityType: "translation",
        ...ref(byId.get(t.keyId)!),
        locale: t.locale,
        before,
        after: { ...before, status: "outdated" },
      });
    }
    await tx
      .update(translations)
      .set({ status: "outdated" })
      .where(and(inArray(translations.keyId, ids), eq(translations.status, "translated")));
  }
  for (const batch of chunks(pruned.map((p) => p.id))) {
    entries.push(...(await keyDeletionEntries(tx, batch)));
    await tx.delete(translationKeys).where(inArray(translationKeys.id, batch));
  }
  await recordRevisions(tx, projectId, meta, entries);
}

type SourceSyncInput = {
  projectId: string;
  namespace: string;
  /** Must come from `flattenJson`. */
  entries: Record<string, string>;
  prune?: boolean;
  dryRun?: boolean;
  meta: RevisionMeta;
};

/** Makes the namespace's source keys match `entries`; changed sources mark translations outdated. */
export async function syncSourceKeys(input: SourceSyncInput): Promise<SyncResult> {
  const { projectId, namespace, dryRun = false } = input;
  return db.transaction(async (tx) => {
    if (!dryRun) await lockProject(tx, projectId);

    const existing = await tx
      .select({
        id: translationKeys.id,
        key: translationKeys.key,
        sourceValue: translationKeys.sourceValue,
        sourceHash: translationKeys.sourceHash,
        description: translationKeys.description,
      })
      .from(translationKeys)
      .where(inNamespace(projectId, namespace));

    const plan = planSourceSync(existing, input);
    if (!dryRun) await applySourcePlan(tx, input, plan);

    const { items, inserts, updates, pruned } = plan;
    return {
      added: inserts.length,
      updated: updates.length,
      unchanged: items.length - inserts.length - updates.length - pruned.length,
      pruned: pruned.length,
      items,
    };
  });
}

export type ImportResult = {
  added: number;
  updated: number;
  unchanged: number;
  skipped: number;
  items: { key: string; action: "added" | "updated" | "unchanged" | "skipped" }[];
};

type TargetRow = {
  keyId: string;
  key: string;
  sourceValue: string;
  value: string | null;
  status: "translated" | "outdated" | null;
  isMachineTranslated: boolean | null;
};

function planTargetImport(
  rows: TargetRow[],
  entries: Record<string, string>,
  localeId: string,
  onlyMissing: boolean,
) {
  const byKey = new Map(rows.map((row) => [row.key, row]));
  const result: ImportResult = { added: 0, updated: 0, unchanged: 0, skipped: 0, items: [] };
  const upserts: (typeof translations.$inferInsert)[] = [];
  const changed: { row: TargetRow; value: string }[] = [];

  for (const [key, value] of Object.entries(entries)) {
    const row = byKey.get(key);
    if (
      !row ||
      (value === "" && row.sourceValue !== "") ||
      // A pulled file with fallback "source" carries the source text for missing translations.
      (onlyMissing && row.value === null && value === row.sourceValue)
    ) {
      result.skipped++;
      result.items.push({ key, action: "skipped" });
      continue;
    }
    if (
      (onlyMissing && row.value !== null) ||
      (row.value === value && row.status === "translated")
    ) {
      result.unchanged++;
      result.items.push({ key, action: "unchanged" });
      continue;
    }
    const action = row.value === null ? "added" : "updated";
    result[action]++;
    result.items.push({ key, action });
    // updatedBy is cleared: the previous editor didn't write this value.
    upserts.push({ keyId: row.keyId, localeId, value, status: "translated", updatedBy: null });
    changed.push({ row, value });
  }
  return { result, upserts, changed };
}

/**
 * Imports a target language file. Only existing keys are touched. `skipped` counts unknown keys
 * and empty values for non-empty sources, which must not overwrite or fake a translation.
 * `onlyMissing` keeps existing translations (counted as unchanged) and skips copies of the source.
 */
export async function importTargetTranslations(input: TargetImportInput): Promise<ImportResult> {
  const result = await applyTargetImport(input);
  if (!input.dryRun && (result.added || result.updated)) notifyProjectChanged(input.projectId);
  return result;
}

type TargetImportInput = {
  projectId: string;
  localeId: string;
  namespace: string;
  entries: Record<string, string>;
  dryRun?: boolean;
  onlyMissing?: boolean;
  meta: RevisionMeta;
};

async function applyTargetImport({
  projectId,
  localeId,
  namespace,
  entries,
  dryRun = false,
  onlyMissing = false,
  meta,
}: TargetImportInput): Promise<ImportResult> {
  return db.transaction(async (tx) => {
    if (!dryRun) await lockProject(tx, projectId);

    const [locale] = await tx
      .select({ id: projectLocales.id, code: projectLocales.code })
      .from(projectLocales)
      .where(and(eq(projectLocales.id, localeId), eq(projectLocales.projectId, projectId)));
    if (!locale) throw new Error("Locale does not belong to project");

    const rows = await tx
      .select({
        keyId: translationKeys.id,
        key: translationKeys.key,
        sourceValue: translationKeys.sourceValue,
        value: translations.value,
        status: translations.status,
        isMachineTranslated: translations.isMachineTranslated,
      })
      .from(translationKeys)
      .leftJoin(
        translations,
        and(eq(translations.keyId, translationKeys.id), eq(translations.localeId, localeId)),
      )
      .where(inNamespace(projectId, namespace));
    const { result, upserts, changed } = planTargetImport(rows, entries, localeId, onlyMissing);
    if (dryRun) return result;

    for (const batch of chunks(upserts)) {
      await tx
        .insert(translations)
        .values(batch)
        .onConflictDoUpdate({
          target: [translations.keyId, translations.localeId],
          set: {
            value: sql`excluded.value`,
            status: "translated",
            isMachineTranslated: false,
            updatedBy: null,
          },
        });
    }
    await recordRevisions(
      tx,
      projectId,
      meta,
      changed.map(({ row, value }) => ({
        entityType: "translation",
        keyId: row.keyId,
        namespace,
        keyName: row.key,
        locale: locale.code,
        before:
          row.value === null
            ? null
            : translationState({
                value: row.value,
                status: row.status!,
                isMachineTranslated: row.isMachineTranslated!,
              }),
        after: { value, status: "translated", isMachineTranslated: false },
      })),
    );
    return result;
  });
}
