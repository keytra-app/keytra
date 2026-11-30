import { describe, expect, it, vi } from "vitest";
import type { RevisionState } from "@/db/schema";

// The planner is pure; the DB client is only needed by the query functions.
vi.mock("@/db", () => ({ db: {} }));

const { entityId, planRollback, selectChanges } = await import("./rollback");
type LiveEntity = import("./rollback").LiveEntity;
type RevisionRow = import("./rollback").RevisionRow;
type ScopeArg = NonNullable<Parameters<typeof planRollback>[2]>["scope"];

type Ref = Pick<RevisionRow, "entityType" | "namespace" | "keyName" | "locale">;
const key = (namespace: string, keyName: string): Ref => ({
  entityType: "key",
  namespace,
  keyName,
  locale: null,
});
const tr = (namespace: string, keyName: string, locale: string): Ref => ({
  entityType: "translation",
  namespace,
  keyName,
  locale,
});
const src = (sourceText: string) => ({ sourceText, description: null });
const val = (value: string, status: "translated" | "outdated" = "translated") => ({
  value,
  status,
  isMachineTranslated: false,
});

/**
 * In-memory stand-in for the tables plus the revision log. Revision ids double as time:
 * "roll back to t" means undoing every revision with id > t, as createdAt > target does.
 */
function store() {
  const live = new Map<string, LiveEntity>();
  const log: RevisionRow[] = [];
  const keyIds = new Map<string, string>();
  let nextKey = 1;

  const keyIdOf = (ref: Ref) => {
    const k = `${ref.namespace}/${ref.keyName}`;
    if (!keyIds.has(k)) keyIds.set(k, `key-${nextKey++}`);
    return keyIds.get(k)!;
  };

  function write({ entityType, namespace, keyName, locale }: Ref, after: RevisionState | null) {
    const ref: Ref = { entityType, namespace, keyName, locale };
    const id = entityId(ref);
    const before = live.get(id)?.state ?? null;
    const keyId = keyIdOf(ref);
    log.push({ id: log.length + 1, ...ref, keyId, beforeState: before, afterState: after });
    if (after === null) live.delete(id);
    else live.set(id, { ...ref, keyId, state: after });
    // Deleting a key cascades to its translations, which are logged first in the real code.
    if (ref.entityType === "key" && after === null) {
      for (const e of [...live.values()]) {
        if (
          e.entityType === "translation" &&
          e.namespace === ref.namespace &&
          e.keyName === ref.keyName
        ) {
          write(e, null);
        }
      }
    }
  }

  const now = () => log.length;
  const plan = (t: number, scope?: ScopeArg) =>
    planRollback(
      log.filter((r) => r.id > t),
      [...live.values()],
      { scope },
    );

  /** Mirrors executeRollback: applies the selected changes as new (rollback) revisions. */
  function rollback(t: number, selected?: string[], scope?: ScopeArg) {
    const changes = selectChanges(plan(t, scope).changes, selected);
    const ordered = [
      ...changes.filter((c) => c.entityType === "key" && c.changeType !== "delete"),
      ...changes.filter((c) => c.entityType === "translation"),
      ...changes.filter((c) => c.entityType === "key" && c.changeType === "delete"),
    ];
    for (const c of ordered) write(c, c.targetState);
    return changes;
  }

  const get = (ref: Ref) => live.get(entityId(ref))?.state ?? null;
  return { write, now, plan, rollback, get, keyIdOf, live };
}

describe("planRollback", () => {
  it("reverts a key update and the translations it marked outdated", () => {
    const s = store();
    s.write(key("default", "hello"), src("Hello"));
    s.write(tr("default", "hello", "de"), val("Hallo"));
    const t = s.now();
    s.write(key("default", "hello"), src("Hi"));
    s.write(tr("default", "hello", "de"), val("Hallo", "outdated"));

    const { summary, changes } = s.plan(t);
    expect(summary).toEqual({
      keysRestored: 0,
      keysDeleted: 0,
      keysUpdated: 1,
      translationsChanged: 1,
      totalChanges: 2,
    });
    expect(changes[0]).toMatchObject({
      entityType: "key",
      changeType: "update",
      currentValue: "Hi",
      targetValue: "Hello",
    });
    expect(changes[1]).toMatchObject({
      locale: "de",
      changeType: "update",
      currentStatus: "outdated",
      targetStatus: "translated",
    });

    s.rollback(t);
    expect(s.get(key("default", "hello"))).toEqual(src("Hello"));
    expect(s.get(tr("default", "hello", "de"))).toEqual(val("Hallo"));
    expect(s.plan(t).changes).toEqual([]);
  });

  it("restores a deleted key with its translations under the old key id", () => {
    const s = store();
    s.write(key("default", "bye"), src("Bye"));
    s.write(tr("default", "bye", "de"), val("Tschüss"));
    s.write(tr("default", "bye", "fr"), val("Au revoir"));
    const t = s.now();
    s.write(key("default", "bye"), null);
    expect(s.live.size).toBe(0);

    const { summary, changes } = s.plan(t);
    expect(summary).toMatchObject({ keysRestored: 1, translationsChanged: 2, totalChanges: 3 });
    expect(changes.every((c) => c.changeType === "restore")).toBe(true);
    expect(changes.every((c) => c.keyId === s.keyIdOf(key("default", "bye")))).toBe(true);

    s.rollback(t);
    expect(s.get(key("default", "bye"))).toEqual(src("Bye"));
    expect(s.get(tr("default", "bye", "fr"))).toEqual(val("Au revoir"));
  });

  it("deletes keys created after the target time", () => {
    const s = store();
    const t = s.now();
    s.write(key("default", "new"), src("New"));
    expect(s.plan(t).changes).toMatchObject([{ changeType: "delete", targetValue: null }]);
  });

  it("limits the diff to the namespace, key and locale filters", () => {
    const s = store();
    s.write(key("a", "x"), src("A1"));
    s.write(key("b", "x"), src("B1"));
    s.write(tr("a", "x", "de"), val("A-de"));
    const t = s.now();
    s.write(key("a", "x"), src("A2"));
    s.write(key("b", "x"), src("B2"));
    s.write(tr("a", "x", "de"), val("A-de2"));

    const ns = s.plan(t, { scope: "namespace", namespace: "a" }).changes;
    expect(ns.map((c) => [c.namespace, c.entityType])).toEqual([
      ["a", "key"],
      ["a", "translation"],
    ]);
    const locale = s.plan(t, { scope: "key", namespace: "a", keyName: "x", locale: "de" });
    expect(locale.changes).toMatchObject([{ entityType: "translation", locale: "de" }]);
    const translator = s.plan(t, { scope: "namespace", namespace: "a", translationsOnly: true });
    expect(translator.changes.every((c) => c.entityType === "translation")).toBe(true);

    s.rollback(t, undefined, { scope: "namespace", namespace: "a" });
    expect(s.get(key("a", "x"))).toEqual(src("A1"));
    expect(s.get(key("b", "x"))).toEqual(src("B2"));
  });

  it("skips translations in locales that no longer exist", () => {
    const s = store();
    s.write(key("default", "k"), src("K"));
    const t = s.now();
    s.write(tr("default", "k", "it"), val("Kappa"));
    const rows = [
      {
        id: 2,
        ...tr("default", "k", "it"),
        keyId: "key-1",
        beforeState: null,
        afterState: val("Kappa"),
      },
    ];
    expect(planRollback(rows, [...s.live.values()], { locales: new Set(["de"]) }).changes).toEqual(
      [],
    );
    expect(s.plan(t).changes).toHaveLength(1);
  });
});

describe("selective rollback", () => {
  it("applies only the selected changes", () => {
    const s = store();
    s.write(key("default", "a"), src("A1"));
    s.write(key("default", "b"), src("B1"));
    const t = s.now();
    s.write(key("default", "a"), src("A2"));
    s.write(key("default", "b"), src("B2"));

    s.rollback(t, [entityId(key("default", "a"))]);
    expect(s.get(key("default", "a"))).toEqual(src("A1"));
    expect(s.get(key("default", "b"))).toEqual(src("B2"));
  });

  it("pulls in the key restore a selected translation depends on", () => {
    const s = store();
    s.write(key("default", "gone"), src("Gone"));
    s.write(tr("default", "gone", "de"), val("Weg"));
    s.write(tr("default", "gone", "fr"), val("Parti"));
    const t = s.now();
    s.write(key("default", "gone"), null);

    const picked = s.rollback(t, [entityId(tr("default", "gone", "de"))]);
    expect(picked.map((c) => c.entityType).sort()).toEqual(["key", "translation"]);
    expect(s.get(tr("default", "gone", "de"))).toEqual(val("Weg"));
    expect(s.get(tr("default", "gone", "fr"))).toBeNull();
  });

  it("ignores unknown change ids", () => {
    const s = store();
    const t = s.now();
    s.write(key("default", "a"), src("A"));
    expect(selectChanges(s.plan(t).changes, ["0000000000000000"])).toEqual([]);
  });
});

describe("rollback of a rollback", () => {
  it("returns to the state right before the first rollback", () => {
    const s = store();
    s.write(key("default", "k"), src("v1"));
    s.write(tr("default", "k", "de"), val("d1"));
    const t1 = s.now();
    s.write(key("default", "k"), src("v2"));
    s.write(tr("default", "k", "de"), val("d2"));
    s.write(key("default", "other"), src("created later"));
    const beforeRollback = s.now();

    s.rollback(t1);
    expect(s.get(key("default", "k"))).toEqual(src("v1"));
    expect(s.get(key("default", "other"))).toBeNull();

    const undo = s.plan(beforeRollback);
    expect(undo.summary).toMatchObject({ keysRestored: 1, keysUpdated: 1, translationsChanged: 1 });
    s.rollback(beforeRollback);
    expect(s.get(key("default", "k"))).toEqual(src("v2"));
    expect(s.get(tr("default", "k", "de"))).toEqual(val("d2"));
    expect(s.get(key("default", "other"))).toEqual(src("created later"));
  });
});
