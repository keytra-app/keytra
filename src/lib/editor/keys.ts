import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { isUniqueViolation } from "@/db/errors";
import { projectLocales, projects, translationKeys, translations } from "@/db/schema";
import type { ActionResult } from "@/lib/action-result";
import { computeSourceHash } from "@/lib/i18n/json";
import { lockProject } from "@/lib/i18n/sync";
import { notifyProjectChanged } from "@/lib/projects/webhook";
import {
  keyDeletionEntries,
  keyState,
  recordRevisions,
  type RevisionActor,
  type RevisionEntry,
  type RevisionMeta,
  selectTranslationsOf,
  translationState,
} from "@/lib/revisions";
import type { SourceKey } from "./queries";

const sourceKeyColumns = {
  id: translationKeys.id,
  namespace: translationKeys.namespace,
  key: translationKeys.key,
  description: translationKeys.description,
  sourceValue: translationKeys.sourceValue,
};

const keyInProject = (projectId: string, keyId: string) =>
  and(eq(translationKeys.id, keyId), eq(translationKeys.projectId, projectId));

/** The project and one of its target (non-source) locales. */
async function findTarget(projectId: string, localeId: string) {
  const [[project], [locale]] = await Promise.all([
    db
      .select({ slug: projects.slug, sourceLocale: projects.sourceLocale })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1),
    db
      .select({ id: projectLocales.id, code: projectLocales.code })
      .from(projectLocales)
      .where(and(eq(projectLocales.id, localeId), eq(projectLocales.projectId, projectId)))
      .limit(1),
  ]);

  if (!project) return { ok: false, error: "Project not found." } as const;
  if (!locale || locale.code === project.sourceLocale) {
    return { ok: false, error: "Target language not found." } as const;
  }
  return { ok: true, project, locale } as const;
}

export async function saveTranslation(input: {
  projectId: string;
  keyId: string;
  localeId: string;
  actor: RevisionActor & { id: string };
  value: string;
  sourceValue: string;
}): Promise<ActionResult<{ projectSlug: string; updatedAt: Date }>> {
  const target = await findTarget(input.projectId, input.localeId);
  if (!target.ok) return target;
  const { project, locale } = target;

  const now = new Date();
  const error = await db.transaction(async (tx) => {
    // Revisions need a total write order per project; see lockProject.
    await lockProject(tx, input.projectId);
    // FOR SHARE blocks a concurrent source change until this save commits, so its
    // "mark outdated" UPDATE sees this row; a change that committed first fails the check below.
    const [keyRow] = await tx
      .select({
        id: translationKeys.id,
        namespace: translationKeys.namespace,
        key: translationKeys.key,
        sourceValue: translationKeys.sourceValue,
      })
      .from(translationKeys)
      .where(keyInProject(input.projectId, input.keyId))
      .for("share");

    if (!keyRow) return "Key not found.";
    if (keyRow.sourceValue !== input.sourceValue) {
      return "The source text changed in the meantime. Reload the page.";
    }
    if (input.value.trim() === "" && keyRow.sourceValue.trim() !== "") {
      return "Translation can’t be empty.";
    }

    const [previous] = await tx
      .select({
        value: translations.value,
        status: translations.status,
        isMachineTranslated: translations.isMachineTranslated,
      })
      .from(translations)
      .where(and(eq(translations.keyId, keyRow.id), eq(translations.localeId, locale.id)));

    const values = {
      value: input.value,
      status: "translated" as const,
      isMachineTranslated: false,
      updatedBy: input.actor.id,
      updatedAt: now,
    };
    await tx
      .insert(translations)
      .values({ keyId: keyRow.id, localeId: locale.id, ...values })
      .onConflictDoUpdate({ target: [translations.keyId, translations.localeId], set: values });
    await recordRevisions(tx, input.projectId, { source: "editor", actor: input.actor }, [
      {
        entityType: "translation",
        keyId: keyRow.id,
        namespace: keyRow.namespace,
        keyName: keyRow.key,
        locale: locale.code,
        before: previous ? translationState(previous) : null,
        after: translationState(values),
      },
    ]);
    return null;
  });

  if (error) return { ok: false, error };
  notifyProjectChanged(input.projectId);
  return { ok: true, projectSlug: project.slug, updatedAt: now };
}

/** Returns null if the key already exists in the namespace. */
export async function insertKey(
  input: {
    projectId: string;
    namespace: string;
    key: string;
    sourceValue: string;
    description: string | null;
  },
  actor: RevisionActor,
): Promise<SourceKey | null> {
  try {
    return await db.transaction(async (tx) => {
      await lockProject(tx, input.projectId);
      const [created] = await tx
        .insert(translationKeys)
        .values({ ...input, sourceHash: computeSourceHash(input.sourceValue) })
        .returning(sourceKeyColumns);
      await recordRevisions(tx, input.projectId, { source: "editor", actor }, [
        {
          entityType: "key",
          keyId: created.id,
          namespace: created.namespace,
          keyName: created.key,
          locale: null,
          before: null,
          after: keyState(created),
        },
      ]);
      return created;
    });
  } catch (e) {
    if (isUniqueViolation(e)) return null;
    throw e;
  }
}

/**
 * Applies the given changes; omitted fields keep their value. A changed source marks all
 * translations of the key as outdated. Returns null if the key doesn't exist.
 */
export async function updateKey(
  projectId: string,
  keyId: string,
  changes: { sourceValue?: string; description?: string | null },
  actor: RevisionActor,
) {
  return db.transaction(async (tx) => {
    // Same lock as imports: a concurrent target import must not re-mark this key as translated.
    await lockProject(tx, projectId);
    const [existing] = await tx
      .select({
        id: translationKeys.id,
        namespace: translationKeys.namespace,
        key: translationKeys.key,
        sourceValue: translationKeys.sourceValue,
        sourceHash: translationKeys.sourceHash,
        description: translationKeys.description,
      })
      .from(translationKeys)
      .where(keyInProject(projectId, keyId))
      .limit(1);
    if (!existing) return null;

    const sourceValue = changes.sourceValue ?? existing.sourceValue;
    const sourceHash =
      changes.sourceValue === undefined ? existing.sourceHash : computeSourceHash(sourceValue);
    const description =
      changes.description === undefined ? existing.description : changes.description;
    const sourceChanged = sourceHash !== existing.sourceHash;

    const ref = { keyId: existing.id, namespace: existing.namespace, keyName: existing.key };
    const entries: RevisionEntry[] = [
      {
        entityType: "key",
        ...ref,
        locale: null,
        before: keyState(existing),
        after: keyState({ sourceValue, description }),
      },
    ];

    await tx
      .update(translationKeys)
      .set({ sourceValue, sourceHash, description, updatedAt: new Date() })
      .where(eq(translationKeys.id, existing.id));

    if (sourceChanged) {
      for (const t of await selectTranslationsOf(tx, [existing.id])) {
        if (t.status !== "translated") continue;
        const before = translationState(t);
        entries.push({
          entityType: "translation",
          ...ref,
          locale: t.locale,
          before,
          after: { ...before, status: "outdated" },
        });
      }
      await tx
        .update(translations)
        .set({ status: "outdated" })
        .where(and(eq(translations.keyId, existing.id), eq(translations.status, "translated")));
    }
    await recordRevisions(tx, projectId, { source: "editor", actor }, entries);

    return { sourceChanged, sourceValue, description };
  });
}

/**
 * Deletes keys of the project (translations cascade) after recording them and their
 * translations as one revision batch. Returns the number of deleted keys.
 */
export async function deleteKeys(
  projectId: string,
  keyIds: string[],
  meta: RevisionMeta,
): Promise<number> {
  if (keyIds.length === 0) return 0;

  return db.transaction(async (tx) => {
    await lockProject(tx, projectId);
    const inProject = and(
      eq(translationKeys.projectId, projectId),
      inArray(translationKeys.id, keyIds),
    );
    const existing = await tx
      .select({ id: translationKeys.id })
      .from(translationKeys)
      .where(inProject);
    if (existing.length === 0) return 0;

    const ids = existing.map((k) => k.id);
    await recordRevisions(tx, projectId, meta, await keyDeletionEntries(tx, ids));
    await tx.delete(translationKeys).where(inArray(translationKeys.id, ids));
    return ids.length;
  });
}
