import { createHash } from "node:crypto";
import { and, count, desc, eq, gt, gte, inArray, isNull, lt, max, min, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  type KeyState,
  projectLocales,
  projectMembers,
  projects,
  revisions,
  type RevisionState,
  translationKeys,
  translations,
  type TranslationState,
} from "@/db/schema";
import { computeSourceHash } from "@/lib/i18n/json";
import { lockProject } from "@/lib/i18n/sync";
import { notifyProjectChanged } from "@/lib/projects/webhook";
import {
  keyDeletionEntries,
  recordRevisions,
  type RevisionAction,
  type RevisionActor,
  type RevisionEntry,
  type RevisionSource,
  sameState,
  selectTranslationsOf,
  translationState,
  type Tx,
} from "@/lib/revisions";

export type RollbackScope = "project" | "namespace" | "key";

export type RollbackFilter = {
  projectId: string;
  targetTimestamp: Date;
  scope: RollbackScope;
  namespace?: string;
  keyName?: string;
  locale?: string;
  /** Leaves source keys alone; used for translators, who may not edit keys. */
  translationsOnly?: boolean;
};

type EntityRef = {
  entityType: "key" | "translation";
  namespace: string;
  keyName: string;
  locale: string | null;
};

export type RevisionRow = EntityRef & {
  id: number;
  keyId: string | null;
  beforeState: RevisionState | null;
  afterState: RevisionState | null;
};

export type LiveEntity = EntityRef & { keyId: string; state: RevisionState };

export type RollbackChange = EntityRef & {
  /** Stable for the same entity, so a preview's selection survives the recomputation. */
  id: string;
  changeType: "restore" | "delete" | "update";
  /** Live key id, or the last known one for a deleted key (restored under the same id). */
  keyId: string | null;
  currentValue: string | null;
  targetValue: string | null;
  currentStatus?: TranslationState["status"] | null;
  targetStatus?: TranslationState["status"] | null;
  currentState: RevisionState | null;
  targetState: RevisionState | null;
};

export type RollbackSummary = {
  keysRestored: number;
  keysDeleted: number;
  keysUpdated: number;
  translationsChanged: number;
  totalChanges: number;
};

export type RollbackPlan = { summary: RollbackSummary; changes: RollbackChange[] };

export function entityId(ref: EntityRef): string {
  const raw = JSON.stringify([ref.entityType, ref.namespace, ref.keyName, ref.locale]);
  return createHash("sha256").update(raw).digest("hex").slice(0, 16);
}

const keyRefId = (namespace: string, keyName: string) =>
  entityId({ entityType: "key", namespace, keyName, locale: null });

const displayValue = (state: RevisionState | null) =>
  state === null ? null : "value" in state ? state.value : state.sourceText;

/**
 * The pure core of time travel. `revisions` are all revisions newer than the target time (any
 * order); `live` is the current state of every entity they touch. Walking back from the live
 * state, each entity ends at the `beforeState` of its oldest newer revision.
 * Translations in locales that no longer exist are dropped, as they can't be written.
 */
export function planRollback(
  revisionRows: RevisionRow[],
  live: LiveEntity[],
  options: { locales?: ReadonlySet<string>; scope?: ScopeFilter } = {},
): RollbackPlan {
  const { locales, scope } = options;
  const oldest = new Map<string, RevisionRow>();
  const lastKeyId = new Map<string, string>();
  for (const row of [...revisionRows].sort((a, b) => a.id - b.id)) {
    if (scope && !inScope(row, scope)) continue;
    const id = entityId(row);
    if (!oldest.has(id)) oldest.set(id, row);
    if (row.keyId) lastKeyId.set(keyRefId(row.namespace, row.keyName), row.keyId);
  }
  const liveById = new Map(live.map((e) => [entityId(e), e]));
  const liveKeyId = (ns: string, name: string) => liveById.get(keyRefId(ns, name))?.keyId;

  const changes: RollbackChange[] = [];
  for (const [id, row] of oldest) {
    if (row.entityType === "translation" && locales && !locales.has(row.locale!)) continue;
    const current = liveById.get(id)?.state ?? null;
    const target = row.beforeState;
    if (sameState(current, target)) continue;

    const ref: EntityRef = {
      entityType: row.entityType,
      namespace: row.namespace,
      keyName: row.keyName,
      locale: row.locale,
    };
    const isTranslation = row.entityType === "translation";
    changes.push({
      id,
      ...ref,
      changeType: current === null ? "restore" : target === null ? "delete" : "update",
      keyId:
        liveKeyId(row.namespace, row.keyName) ??
        lastKeyId.get(keyRefId(row.namespace, row.keyName)) ??
        null,
      currentValue: displayValue(current),
      targetValue: displayValue(target),
      ...(isTranslation && {
        currentStatus: (current as TranslationState | null)?.status ?? null,
        targetStatus: (target as TranslationState | null)?.status ?? null,
      }),
      currentState: current,
      targetState: target,
    });
  }

  changes.sort(
    (a, b) =>
      a.namespace.localeCompare(b.namespace) ||
      a.keyName.localeCompare(b.keyName) ||
      (a.locale ?? "").localeCompare(b.locale ?? ""),
  );
  return { summary: summarize(changes), changes };
}

function summarize(changes: RollbackChange[]): RollbackSummary {
  const keys = changes.filter((c) => c.entityType === "key");
  return {
    keysRestored: keys.filter((c) => c.changeType === "restore").length,
    keysDeleted: keys.filter((c) => c.changeType === "delete").length,
    keysUpdated: keys.filter((c) => c.changeType === "update").length,
    translationsChanged: changes.length - keys.length,
    totalChanges: changes.length,
  };
}

/**
 * Narrows a plan to the selected change ids. A selected translation whose key is currently
 * deleted pulls in that key's restore, otherwise it couldn't be written.
 */
export function selectChanges(
  changes: RollbackChange[],
  selectedIds: readonly string[] | undefined,
): RollbackChange[] {
  if (!selectedIds) return changes;
  const selected = new Set(selectedIds);
  for (const c of changes) {
    if (selected.has(c.id) && c.entityType === "translation" && c.targetState !== null) {
      const keyId = keyRefId(c.namespace, c.keyName);
      if (changes.some((k) => k.id === keyId && k.changeType === "restore")) selected.add(keyId);
    }
  }
  return changes.filter((c) => selected.has(c.id));
}

type ScopeFilter = Omit<RollbackFilter, "projectId" | "targetTimestamp">;

/** JS twin of revisionScope(), so the pure planner honors the scope on its own. */
export function inScope(ref: EntityRef, f: ScopeFilter): boolean {
  if (f.scope !== "project" && f.namespace !== undefined && ref.namespace !== f.namespace) {
    return false;
  }
  if (f.scope === "key" && f.keyName !== undefined && ref.keyName !== f.keyName) return false;
  if ((f.locale !== undefined || f.translationsOnly) && ref.entityType !== "translation") {
    return false;
  }
  return f.locale === undefined || ref.locale === f.locale;
}

function revisionScope(filter: RollbackFilter) {
  return and(
    eq(revisions.projectId, filter.projectId),
    filter.scope !== "project" && filter.namespace !== undefined
      ? eq(revisions.namespace, filter.namespace)
      : undefined,
    filter.scope === "key" && filter.keyName !== undefined
      ? eq(revisions.keyName, filter.keyName)
      : undefined,
    filter.locale !== undefined || filter.translationsOnly
      ? eq(revisions.entityType, "translation")
      : undefined,
    filter.locale !== undefined ? eq(revisions.locale, filter.locale) : undefined,
  );
}

const BATCH = 1000;

/** Current keys and translations of the touched key names, plus the project's locale codes. */
async function loadLive(executor: Tx | typeof db, projectId: string, rows: RevisionRow[]) {
  const touched = new Set(rows.map((r) => keyRefId(r.namespace, r.keyName)));
  const names = [...new Set(rows.map((r) => r.keyName))];
  const live: LiveEntity[] = [];

  for (let i = 0; i < names.length; i += BATCH) {
    const keys = (
      await executor
        .select({
          id: translationKeys.id,
          namespace: translationKeys.namespace,
          key: translationKeys.key,
          sourceValue: translationKeys.sourceValue,
          description: translationKeys.description,
        })
        .from(translationKeys)
        .where(
          and(
            eq(translationKeys.projectId, projectId),
            inArray(translationKeys.key, names.slice(i, i + BATCH)),
          ),
        )
    ).filter((k) => touched.has(keyRefId(k.namespace, k.key)));
    const byId = new Map(keys.map((k) => [k.id, k]));
    for (const k of keys) {
      const state: KeyState = { sourceText: k.sourceValue, description: k.description };
      live.push({
        entityType: "key",
        namespace: k.namespace,
        keyName: k.key,
        locale: null,
        keyId: k.id,
        state,
      });
    }
    if (keys.length === 0) continue;
    for (const t of await selectTranslationsOf(executor as Tx, [...byId.keys()])) {
      const k = byId.get(t.keyId)!;
      live.push({
        entityType: "translation",
        namespace: k.namespace,
        keyName: k.key,
        locale: t.locale,
        keyId: k.id,
        state: translationState(t),
      });
    }
  }

  const locales = await executor
    .select({ id: projectLocales.id, code: projectLocales.code })
    .from(projectLocales)
    .where(eq(projectLocales.projectId, projectId));
  return { live, locales };
}

async function computePlan(executor: Tx | typeof db, filter: RollbackFilter) {
  const rows = await executor
    .select({
      id: revisions.id,
      entityType: revisions.entityType,
      keyId: revisions.keyId,
      namespace: revisions.namespace,
      keyName: revisions.keyName,
      locale: revisions.locale,
      beforeState: revisions.beforeState,
      afterState: revisions.afterState,
    })
    .from(revisions)
    .where(and(revisionScope(filter), gt(revisions.createdAt, filter.targetTimestamp)));
  const { live, locales } = await loadLive(executor, filter.projectId, rows);
  const plan = planRollback(rows, live, {
    locales: new Set(locales.map((l) => l.code)),
    scope: filter,
  });
  return { plan, locales };
}

/** Diff between the live state and the state at `targetTimestamp`, limited to the scope. */
export async function computeRollbackPreview(filter: RollbackFilter): Promise<RollbackPlan> {
  return (await computePlan(db, filter)).plan;
}

export type RollbackResult = {
  batchId: string | null;
  summary: RollbackSummary;
  /** Change ids that couldn't be applied, e.g. a translation whose key stays deleted. */
  skipped: string[];
};

/**
 * Recomputes the diff under the project lock (client payloads are never trusted), applies the
 * selected changes atomically and records them as one `rollback` batch, which can itself be
 * rolled back.
 */
export async function executeRollback(
  filter: RollbackFilter & { selectedChangeIds?: string[]; actor: RevisionActor },
): Promise<RollbackResult> {
  const result = await db.transaction(async (tx) => {
    await lockProject(tx, filter.projectId);
    const { plan, locales } = await computePlan(tx, filter);
    const changes = selectChanges(plan.changes, filter.selectedChangeIds);
    return applyChanges(tx, filter.projectId, changes, locales, filter.actor);
  });
  if (result.batchId) notifyProjectChanged(filter.projectId);
  return result;
}

async function applyChanges(
  tx: Tx,
  projectId: string,
  changes: RollbackChange[],
  locales: { id: string; code: string }[],
  actor: RevisionActor,
): Promise<RollbackResult> {
  const localeIds = new Map(locales.map((l) => [l.code, l.id]));
  const entries: RevisionEntry[] = [];
  const applied: RollbackChange[] = [];
  const skipped: string[] = [];
  // Key ids after the rollback, by key ref id; translations look their key up here.
  const keyIds = new Map<string, string>();
  const record = (c: RollbackChange, keyId: string | null) => {
    applied.push(c);
    entries.push({
      entityType: c.entityType,
      keyId,
      namespace: c.namespace,
      keyName: c.keyName,
      locale: c.locale,
      before: c.currentState,
      after: c.targetState,
      action: c.changeType === "restore" ? "restore" : undefined,
    });
  };

  const keyChanges = changes.filter((c) => c.entityType === "key");
  // A change's keyId may be the last known id of a deleted key; only live ones count here.
  const candidates = [...new Set(changes.flatMap((c) => (c.keyId ? [c.keyId] : [])))];
  for (let i = 0; i < candidates.length; i += BATCH) {
    const rows = await tx
      .select({
        id: translationKeys.id,
        namespace: translationKeys.namespace,
        key: translationKeys.key,
      })
      .from(translationKeys)
      .where(
        and(
          eq(translationKeys.projectId, projectId),
          inArray(translationKeys.id, candidates.slice(i, i + BATCH)),
        ),
      );
    for (const k of rows) keyIds.set(keyRefId(k.namespace, k.key), k.id);
  }

  // 1. Restore deleted keys, under their old id so external references stay valid.
  for (const c of keyChanges.filter((k) => k.changeType === "restore")) {
    const state = c.targetState as KeyState;
    const [row] = await tx
      .insert(translationKeys)
      .values({
        ...(c.keyId && { id: c.keyId }),
        projectId,
        namespace: c.namespace,
        key: c.keyName,
        sourceValue: state.sourceText,
        sourceHash: computeSourceHash(state.sourceText),
        description: state.description,
      })
      .returning({ id: translationKeys.id });
    keyIds.set(c.id, row.id);
    record(c, row.id);
  }

  // 2. Update source texts and descriptions.
  const sourceChanged: { keyId: string; change: RollbackChange }[] = [];
  for (const c of keyChanges.filter((k) => k.changeType === "update")) {
    const state = c.targetState as KeyState;
    await tx
      .update(translationKeys)
      .set({
        sourceValue: state.sourceText,
        sourceHash: computeSourceHash(state.sourceText),
        description: state.description,
      })
      .where(eq(translationKeys.id, c.keyId!));
    record(c, c.keyId);
    if ((c.currentState as KeyState).sourceText !== state.sourceText) {
      sourceChanged.push({ keyId: c.keyId!, change: c });
    }
  }

  // 3. Translations.
  const touchedTranslations = new Set<string>();
  for (const c of changes.filter((t) => t.entityType === "translation")) {
    const keyId = keyIds.get(keyRefId(c.namespace, c.keyName));
    const localeId = localeIds.get(c.locale!);
    if (!localeId || (!keyId && c.targetState !== null)) {
      skipped.push(c.id);
      continue;
    }
    touchedTranslations.add(`${keyId}:${c.locale}`);
    if (c.targetState === null) {
      if (keyId) {
        await tx
          .delete(translations)
          .where(and(eq(translations.keyId, keyId), eq(translations.localeId, localeId)));
      }
    } else {
      const values = {
        ...(c.targetState as TranslationState),
        updatedBy: actor.id,
        updatedAt: new Date(),
      };
      await tx
        .insert(translations)
        .values({ keyId: keyId!, localeId, ...values })
        .onConflictDoUpdate({ target: [translations.keyId, translations.localeId], set: values });
    }
    record(c, keyId ?? c.keyId);
  }

  // A reverted source outdates translations this rollback didn't set explicitly, as in the editor.
  for (const { keyId, change } of sourceChanged) {
    for (const t of await selectTranslationsOf(tx, [keyId])) {
      if (t.status !== "translated" || touchedTranslations.has(`${keyId}:${t.locale}`)) continue;
      const before = translationState(t);
      await tx
        .update(translations)
        .set({ status: "outdated" })
        .where(
          and(eq(translations.keyId, keyId), eq(translations.localeId, localeIds.get(t.locale)!)),
        );
      entries.push({
        entityType: "translation",
        keyId,
        namespace: change.namespace,
        keyName: change.keyName,
        locale: t.locale,
        before,
        after: { ...before, status: "outdated" },
      });
    }
  }

  // 4. Delete keys last; their remaining translations are recorded before the cascade.
  const deletes = keyChanges.filter((k) => k.changeType === "delete" && k.keyId);
  if (deletes.length > 0) {
    const ids = deletes.map((k) => k.keyId!);
    entries.push(
      ...(await keyDeletionEntries(tx, ids)).filter((e) => e.entityType === "translation"),
    );
    for (const c of deletes) record(c, c.keyId);
    await tx.delete(translationKeys).where(inArray(translationKeys.id, ids));
  }

  if (entries.length === 0) return { batchId: null, summary: summarize([]), skipped };
  const batchId = await recordRevisions(tx, projectId, { source: "rollback", actor }, entries);
  return { batchId, summary: summarize(applied), skipped };
}

// ---------------------------------------------------------------------------------------------
// History queries

const revisionColumns = {
  id: revisions.id,
  batchId: revisions.batchId,
  entityType: revisions.entityType,
  keyId: revisions.keyId,
  namespace: revisions.namespace,
  keyName: revisions.keyName,
  locale: revisions.locale,
  action: revisions.action,
  beforeState: revisions.beforeState,
  afterState: revisions.afterState,
  source: revisions.source,
  actorId: revisions.actorId,
  actorLabel: revisions.actorLabel,
  createdAt: revisions.createdAt,
};

/** All revisions of one key (source and translations), oldest first. */
export function getKeyHistory(input: {
  projectId: string;
  namespace: string;
  keyName: string;
  locale?: string;
}) {
  return db
    .select(revisionColumns)
    .from(revisions)
    .where(
      and(
        eq(revisions.projectId, input.projectId),
        eq(revisions.namespace, input.namespace),
        eq(revisions.keyName, input.keyName),
        // A locale's history keeps the source changes, which explain "outdated".
        input.locale !== undefined
          ? or(isNull(revisions.locale), eq(revisions.locale, input.locale))
          : undefined,
      ),
    )
    .orderBy(revisions.id);
}

/** The single changes of one batch, in write order; at most `limit` of them. */
export function getBatchRevisions(projectId: string, batchId: string, limit: number) {
  return db
    .select(revisionColumns)
    .from(revisions)
    .where(and(eq(revisions.projectId, projectId), eq(revisions.batchId, batchId)))
    .orderBy(revisions.id)
    .limit(limit);
}

/** One row per batch. `namespace`/`keyName`/`locale`/`action` describe single-change batches. */
const batchColumns = {
  batchId: revisions.batchId,
  source: revisions.source,
  actorId: revisions.actorId,
  actorLabel: revisions.actorLabel,
  createdAt: max(revisions.createdAt),
  startedAt: min(revisions.createdAt),
  firstId: min(revisions.id),
  changeCount: count(),
  keyCount: sql<number>`count(distinct (${revisions.namespace}, ${revisions.keyName}))`.mapWith(
    Number,
  ),
  namespaceCount: sql<number>`count(distinct ${revisions.namespace})`.mapWith(Number),
  localeCount: sql<number>`count(distinct ${revisions.locale})`.mapWith(Number),
  namespace: min(revisions.namespace),
  keyName: min(revisions.keyName),
  locale: min(revisions.locale),
  action: sql<RevisionAction>`min(${revisions.action}::text)`,
};
const batchGroup = [revisions.batchId, revisions.source, revisions.actorId, revisions.actorLabel];

export type TimelineBatch = {
  batchId: string;
  source: RevisionSource;
  actorId: string | null;
  actorLabel: string;
  createdAt: Date;
  /** First write of the batch; "restore before this" targets one millisecond earlier. */
  startedAt: Date;
  changeCount: number;
  keyCount: number;
  /** Set when every change of the batch is in this namespace. */
  namespace: string | null;
  /** Set when every translation of the batch is in this locale. */
  locale: string | null;
  /** Distinct locales touched; 0 when only source keys changed. */
  localeCount: number;
  /** Set for single-change batches, e.g. one editor save. */
  entry: {
    namespace: string;
    keyName: string;
    locale: string | null;
    action: RevisionAction;
  } | null;
};

function toBatch(row: {
  batchId: string;
  source: RevisionSource;
  actorId: string | null;
  actorLabel: string;
  createdAt: Date | null;
  startedAt: Date | null;
  changeCount: number;
  keyCount: number;
  namespaceCount: number;
  localeCount: number;
  namespace: string | null;
  keyName: string | null;
  locale: string | null;
  action: RevisionAction;
}): TimelineBatch {
  const {
    namespace,
    keyName,
    locale,
    action,
    createdAt,
    startedAt,
    namespaceCount,
    localeCount,
    ...rest
  } = row;
  return {
    ...rest,
    namespace: namespaceCount === 1 ? namespace : null,
    locale: localeCount === 1 ? locale : null,
    localeCount,
    createdAt: createdAt!,
    startedAt: startedAt!,
    entry:
      row.changeCount === 1 ? { namespace: namespace!, keyName: keyName!, locale, action } : null,
  };
}

/**
 * Newest batches first. `cursor` is the `nextCursor` of the previous page. Batches are
 * contiguous id ranges because writes are serialized per project.
 */
export async function getProjectTimeline(input: {
  projectId: string;
  limit?: number;
  cursor?: number;
  namespace?: string;
  source?: RevisionSource;
}): Promise<{ batches: TimelineBatch[]; nextCursor: number | null }> {
  const limit = input.limit ?? 20;
  // shortcut: groups the project's whole (filtered) history per page; add a batches table if
  // timelines with millions of revisions get slow.
  const rows = await db
    .select(batchColumns)
    .from(revisions)
    .where(
      and(
        eq(revisions.projectId, input.projectId),
        input.cursor !== undefined ? lt(revisions.id, input.cursor) : undefined,
        input.namespace !== undefined ? eq(revisions.namespace, input.namespace) : undefined,
        input.source !== undefined ? eq(revisions.source, input.source) : undefined,
      ),
    )
    .groupBy(...batchGroup)
    .orderBy(desc(max(revisions.id)))
    .limit(limit + 1);

  const page = rows.slice(0, limit);
  return {
    batches: page.map(toBatch),
    nextCursor: rows.length > limit ? page[page.length - 1].firstId : null,
  };
}

const ACTIVITY_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

/** Latest batches across the projects the user may open (translators: "all" or member). */
export async function getRecentActivity(userId: string, isAdmin: boolean, limit = 8) {
  const memberOf = db
    .select({ projectId: projectMembers.projectId })
    .from(projectMembers)
    .where(eq(projectMembers.userId, userId));
  const rows = await db
    .select({
      ...batchColumns,
      projectId: projects.id,
      projectName: projects.name,
      projectSlug: projects.slug,
    })
    .from(revisions)
    .innerJoin(projects, eq(projects.id, revisions.projectId))
    .where(
      and(
        // Bounds the scan to the (project, created_at) index on large histories.
        gte(revisions.createdAt, new Date(Date.now() - ACTIVITY_WINDOW_MS)),
        isAdmin
          ? undefined
          : or(eq(projects.translatorAccess, "all"), inArray(projects.id, memberOf)),
      ),
    )
    .groupBy(...batchGroup, projects.id, projects.name, projects.slug)
    .orderBy(desc(max(revisions.id)))
    .limit(limit);

  return rows.map(({ projectId, projectName, projectSlug, ...batch }) => ({
    project: { id: projectId, name: projectName, slug: projectSlug },
    ...toBatch(batch),
  }));
}
