"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ClockIcon, SpinnerIcon, XIcon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import { formatRelativeTime } from "@/lib/format";
import type { RollbackChange, RollbackPlan } from "@/lib/rollback";
import {
  formatStamp,
  LocalePill,
  readError,
  type RevisionJson,
  SourcePill,
  stateText,
  ValueDiff,
} from "./history-shared";

type Tab = "locale" | "source" | "all";

/** Slide-over with every version of one key; restores a single source text or translation. */
export function KeyHistoryDrawer({
  projectSlug,
  keyId,
  keyName,
  namespace,
  sourceLocale,
  activeLocale,
  isAdmin,
  onClose,
  onLoaded,
  onRestored,
}: {
  projectSlug: string;
  keyId: string;
  keyName: string;
  namespace: string;
  sourceLocale: string;
  activeLocale: string;
  isAdmin: boolean;
  onClose: () => void;
  /** Revisions of the source and the active locale, for the header counter. */
  onLoaded: (count: number) => void;
  onRestored: (change: RollbackChange) => void;
}) {
  const titleId = useId();
  const { toast } = useToast();
  const [tab, setTab] = useState<Tab>("locale");
  const [revisions, setRevisions] = useState<RevisionJson[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [pending, setPending] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<{ revision: RevisionJson; change: RollbackChange } | null>(
    null,
  );

  const base = `/api/projects/${encodeURIComponent(projectSlug)}`;

  const fetchHistory = useCallback(async () => {
    const res = await fetch(`${base}/keys/${keyId}/history`);
    if (!res.ok) throw new Error(await readError(res));
    return ((await res.json()) as { revisions: RevisionJson[] }).revisions;
  }, [base, keyId]);

  const showHistory = useCallback(
    (list: RevisionJson[]) => {
      setRevisions(list);
      setNowMs(Date.now());
      onLoaded(list.filter((r) => r.locale === null || r.locale === activeLocale).length);
    },
    [activeLocale, onLoaded],
  );

  useEffect(() => {
    let active = true;
    fetchHistory().then(
      (list) => active && showHistory(list),
      (e: unknown) => active && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      active = false;
    };
  }, [fetchHistory, showHistory]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const { shown, latestIds } = useMemo(() => {
    const all = revisions ?? [];
    // The newest revision of each entity is its live state; restoring it changes nothing.
    const latest = new Map<string | null, number>();
    for (const r of all) latest.set(r.locale, r.id);
    const filtered = all.filter((r) =>
      tab === "all" ? true : tab === "source" ? r.locale === null : r.locale === activeLocale,
    );
    return { shown: filtered.reverse(), latestIds: new Set(latest.values()) };
  }, [revisions, tab, activeLocale]);

  const body = (r: RevisionJson, selectedChangeIds?: string[]) =>
    JSON.stringify({
      scope: "key",
      namespace,
      keyName,
      locale: r.locale ?? undefined,
      targetTimestamp: r.createdAt,
      selectedChangeIds,
    });

  async function previewRestore(r: RevisionJson) {
    setPending(r.id);
    try {
      const res = await fetch(`${base}/rollback/preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body(r),
      });
      if (!res.ok) throw new Error(await readError(res));
      const plan = (await res.json()) as RollbackPlan;
      // A source preview also lists the key's translations; only the source is restored here.
      const change = plan.changes.find(
        (c) =>
          c.entityType === (r.locale === null ? "key" : "translation") && c.locale === r.locale,
      );
      if (change) setConfirm({ revision: r, change });
      else toast("This version already matches the current state.", "info");
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setPending(null);
    }
  }

  async function applyRestore() {
    if (!confirm) return;
    const { revision, change } = confirm;
    setPending(revision.id);
    try {
      const res = await fetch(`${base}/rollback/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body(revision, [change.id]),
      });
      if (!res.ok) throw new Error(await readError(res));
      setConfirm(null);
      onRestored(change);
      toast("Version restored.");
      showHistory(await fetchHistory());
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setPending(null);
    }
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: "locale", label: `Current locale (${activeLocale})` },
    { key: "source", label: `Source (${sourceLocale})` },
    { key: "all", label: "All" },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#141416]/20 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex h-full w-full max-w-md flex-col border-l border-[#E8E8EC] bg-white shadow-[var(--shadow-floating)]"
      >
        <header className="flex items-start justify-between gap-3 border-b border-[#ECECF0] px-5 pt-4 pb-3">
          <div className="min-w-0 space-y-1">
            <h2
              id={titleId}
              className="flex items-center gap-1.5 text-[15px] font-semibold tracking-tight text-[#141416]"
            >
              <ClockIcon className="h-4 w-4 text-[#8E8E98]" />
              Key history
            </h2>
            <p className="flex min-w-0 items-center gap-1.5">
              <code className="truncate font-mono text-xs text-[#141416]">{keyName}</code>
              <span className="font-mono text-[11px] text-[#8E8E98]">{namespace}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="cursor-pointer rounded-lg p-1.5 text-[#8E8E98] transition-colors hover:bg-[#F4F4F6] hover:text-[#141416]"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </header>

        <div
          role="tablist"
          aria-label="Filter versions"
          className="flex gap-4 border-b border-[#ECECF0] px-5"
        >
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`relative cursor-pointer py-2.5 text-xs font-medium transition-colors ${
                tab === t.key
                  ? "text-[#141416] after:absolute after:right-0 after:bottom-0 after:left-0 after:h-[2px] after:bg-[#141416]"
                  : "text-[#71717A] hover:text-[#141416]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto bg-[#FAFAFC] px-5 py-4">
          {error ? (
            <p className="text-xs text-[#B91C1C]">{error}</p>
          ) : !revisions ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-[#71717A]">
              <SpinnerIcon className="h-4 w-4" />
              <span>Loading versions …</span>
            </div>
          ) : shown.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#71717A]">No versions recorded yet.</p>
          ) : (
            <ol className="space-y-3">
              {shown.map((r) => {
                const isCurrent = latestIds.has(r.id) && r.afterState !== null;
                const canRestore =
                  r.afterState !== null && !isCurrent && (r.locale !== null || isAdmin);
                const confirming = confirm?.revision.id === r.id;
                return (
                  <li
                    key={r.id}
                    className={`space-y-2 rounded-xl border bg-white p-3 ${
                      confirming ? "border-[#141416]" : "border-[#E8E8EC]"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <SourcePill source={r.source} />
                      {tab === "all" && <LocalePill locale={r.locale} />}
                      <span className="flex min-w-0 items-center gap-1 text-xs text-[#52525B]">
                        <Avatar
                          src={null}
                          name={r.actorLabel}
                          className="h-4 w-4 rounded-full text-[8px]"
                        />
                        <span className="truncate">{r.actorLabel}</span>
                      </span>
                      <time
                        dateTime={r.createdAt}
                        className="ml-auto text-[11px] text-[#8E8E98] tabular-nums"
                      >
                        {formatRelativeTime(r.createdAt, nowMs)} · {formatStamp(r.createdAt)}
                      </time>
                    </div>

                    {confirming ? (
                      <>
                        <ValueDiff
                          before={confirm.change.currentValue}
                          after={confirm.change.targetValue}
                          beforeLabel="Current"
                          afterLabel="Restored"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() => setConfirm(null)}
                            disabled={pending !== null}
                          >
                            Cancel
                          </Button>
                          <Button
                            variant="primary"
                            size="xs"
                            onClick={() => void applyRestore()}
                            disabled={pending !== null}
                          >
                            {pending === r.id && <SpinnerIcon className="h-3 w-3" />}
                            Restore this version
                          </Button>
                        </div>
                      </>
                    ) : (
                      <>
                        <ValueDiff
                          before={stateText(r.beforeState)}
                          after={stateText(r.afterState)}
                        />
                        <div className="flex items-center justify-end">
                          {isCurrent ? (
                            <span className="text-[11px] font-medium text-[#1B7A43]">Current</span>
                          ) : (
                            canRestore && (
                              <Button
                                variant="secondary"
                                size="xs"
                                onClick={() => void previewRestore(r)}
                                disabled={pending !== null}
                              >
                                {pending === r.id && <SpinnerIcon className="h-3 w-3" />}
                                Restore
                              </Button>
                            )
                          )}
                        </div>
                      </>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </aside>
    </div>
  );
}
