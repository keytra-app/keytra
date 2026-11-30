"use client";

import { useCallback, useEffect, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ChevronRightIcon, ClockIcon, SpinnerIcon } from "@/components/ui/icons";
import { Input, Select } from "@/components/ui/input";
import { formatRelativeTime } from "@/lib/format";
import type { RevisionSource } from "@/lib/revisions";
import type { TimelineBatch } from "@/lib/rollback";
import {
  formatStamp,
  LocalePill,
  readError,
  type RevisionJson,
  SOURCE_META,
  SourcePill,
  stateText,
  ValueDiff,
} from "./history-shared";
import { RollbackPreviewModal, type RollbackRequest } from "./rollback-preview-modal";

type Batch = Omit<TimelineBatch, "createdAt" | "startedAt"> & {
  createdAt: string;
  startedAt: string;
};

type Unit = "minutes" | "hours" | "days";
const UNIT_MS: Record<Unit, number> = { minutes: 60_000, hours: 3_600_000, days: 86_400_000 };
const PRESETS: { label: string; amount: number; unit: Unit }[] = [
  { label: "5m ago", amount: 5, unit: "minutes" },
  { label: "30m ago", amount: 30, unit: "minutes" },
  { label: "1h ago", amount: 1, unit: "hours" },
  { label: "24h ago", amount: 24, unit: "hours" },
  { label: "7d ago", amount: 7, unit: "days" },
];
const SOURCE_FILTERS: { value: RevisionSource | ""; label: string }[] = [
  { value: "", label: "All" },
  { value: "editor", label: "Editor" },
  { value: "import", label: "Import" },
  { value: "api", label: "API / CLI" },
  { value: "ai", label: "AI" },
  { value: "bulk", label: "Bulk" },
  { value: "rollback", label: "Rollback" },
];

export function HistoryPanel({
  projectSlug,
  namespaces,
  locales,
  isAdmin,
}: {
  projectSlug: string;
  namespaces: string[];
  locales: { code: string; name: string }[];
  isAdmin: boolean;
}) {
  // Rollback scope, shared by the form and the timeline's "Restore before this".
  const [scope, setScope] = useState<"project" | "namespace">("project");
  const [namespace, setNamespace] = useState(namespaces[0] ?? "");
  const [locale, setLocale] = useState("");
  const [preview, setPreview] = useState<{ id: number; request: RollbackRequest } | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  function openPreview(targetTimestamp: string) {
    setPreview((prev) => ({
      id: (prev?.id ?? 0) + 1,
      request: {
        scope,
        namespace: scope === "namespace" ? namespace : undefined,
        locale: locale || undefined,
        targetTimestamp,
      },
    }));
  }

  return (
    <div className="space-y-6 px-5 py-6 sm:px-7">
      {isAdmin && (
        <RollbackForm
          namespaces={namespaces}
          locales={locales}
          scope={scope}
          onScopeChange={setScope}
          namespace={namespace}
          onNamespaceChange={setNamespace}
          locale={locale}
          onLocaleChange={setLocale}
          onPreview={openPreview}
        />
      )}

      <Timeline
        key={reloadToken}
        projectSlug={projectSlug}
        namespaces={namespaces}
        onRestoreBefore={
          isAdmin
            ? (batch) =>
                openPreview(new Date(new Date(batch.startedAt).getTime() - 1).toISOString())
            : undefined
        }
      />

      {preview && (
        <RollbackPreviewModal
          key={preview.id}
          projectSlug={projectSlug}
          request={preview.request}
          onClose={() => setPreview(null)}
          onApplied={() => setReloadToken((n) => n + 1)}
        />
      )}
    </div>
  );
}

function RollbackForm({
  namespaces,
  locales,
  scope,
  onScopeChange,
  namespace,
  onNamespaceChange,
  locale,
  onLocaleChange,
  onPreview,
}: {
  namespaces: string[];
  locales: { code: string; name: string }[];
  scope: "project" | "namespace";
  onScopeChange: (scope: "project" | "namespace") => void;
  namespace: string;
  onNamespaceChange: (ns: string) => void;
  locale: string;
  onLocaleChange: (locale: string) => void;
  onPreview: (targetTimestamp: string) => void;
}) {
  const [mode, setMode] = useState<"relative" | "exact">("relative");
  const [amount, setAmount] = useState(30);
  const [unit, setUnit] = useState<Unit>("minutes");
  const [exact, setExact] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit() {
    const target =
      mode === "relative" ? new Date(Date.now() - amount * UNIT_MS[unit]) : new Date(exact);
    if (mode === "relative" && !(Number.isFinite(amount) && amount > 0)) {
      return setError("Enter a positive amount.");
    }
    if (Number.isNaN(target.getTime())) return setError("Pick a date and time.");
    if (target.getTime() > Date.now()) return setError("The point in time must be in the past.");
    if (scope === "namespace" && !namespace) return setError("Pick a namespace.");
    setError(null);
    onPreview(target.toISOString());
  }

  return (
    <section className="rounded-xl border border-[#E8E8EC] bg-[#FAFAFC] p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3.5">
        <div>
          <h2 className="text-[13px] font-semibold tracking-tight text-[#141416]">
            Time-travel rollback
          </h2>
          <p className="text-xs text-[#71717A]">
            Restore keys and translations to an earlier point in time. You review every change
            first.
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-end">
        <div className="grid flex-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[#52525B]">Scope</span>
            <div className="flex gap-2">
              <Select
                aria-label="Scope"
                value={scope}
                onChange={(e) => onScopeChange(e.target.value as "project" | "namespace")}
                className={scope === "namespace" ? "w-40 shrink-0" : ""}
              >
                <option value="project">Entire project</option>
                <option value="namespace" disabled={namespaces.length === 0}>
                  Specific namespace
                </option>
              </Select>
              {scope === "namespace" && (
                <Select
                  aria-label="Namespace"
                  mono
                  value={namespace}
                  onChange={(e) => onNamespaceChange(e.target.value)}
                >
                  {namespaces.map((ns) => (
                    <option key={ns} value={ns}>
                      {ns}
                    </option>
                  ))}
                </Select>
              )}
            </div>
          </div>
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[#52525B]">Languages</span>
            <Select
              aria-label="Languages"
              value={locale}
              onChange={(e) => onLocaleChange(e.target.value)}
            >
              <option value="">All languages &amp; source</option>
              {locales.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name} ({l.code})
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#52525B]">Point in time</span>
              <button
                type="button"
                onClick={() => setMode(mode === "relative" ? "exact" : "relative")}
                className="cursor-pointer text-[11px] font-medium text-[#52525B] underline-offset-2 hover:text-[#141416] hover:underline"
              >
                {mode === "relative" ? "Exact date & time" : "Relative time"}
              </button>
            </div>
            {mode === "relative" ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {PRESETS.map((p) => {
                  const active = amount === p.amount && unit === p.unit;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setAmount(p.amount);
                        setUnit(p.unit);
                      }}
                      className={`h-7 cursor-pointer rounded-full border px-2.5 text-xs font-medium tabular-nums transition-colors ${
                        active
                          ? "border-[#141416] bg-[#141416] text-white"
                          : "border-[#E4E4EA] bg-white text-[#52525B] hover:border-[#D4D4DC] hover:text-[#141416]"
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
                <span className="mx-1 h-4 w-px bg-[#E4E4EA]" aria-hidden="true" />
                <span className="text-xs text-[#52525B]">Go back</span>
                <div className="w-16">
                  <Input
                    type="number"
                    min={1}
                    aria-label="Amount"
                    value={Number.isNaN(amount) ? "" : amount}
                    onChange={(e) => setAmount(e.target.valueAsNumber)}
                    className="h-7 text-xs tabular-nums"
                  />
                </div>
                <div className="w-28">
                  <Select
                    aria-label="Unit"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value as Unit)}
                    className="h-7 text-xs"
                  >
                    <option value="minutes">minutes</option>
                    <option value="hours">hours</option>
                    <option value="days">days</option>
                  </Select>
                </div>
              </div>
            ) : (
              <Input
                type="datetime-local"
                aria-label="Exact date and time"
                value={exact}
                onChange={(e) => setExact(e.target.value)}
                className="max-w-64"
              />
            )}
          </div>
        </div>

        <Button variant="primary" size="md" onClick={submit} className="shrink-0">
          Preview rollback
        </Button>
      </div>
      {error && <p className="pt-2 text-xs text-[#B91C1C]">{error}</p>}
    </section>
  );
}

function Timeline({
  projectSlug,
  namespaces,
  onRestoreBefore,
}: {
  projectSlug: string;
  namespaces: string[];
  onRestoreBefore?: (batch: Batch) => void;
}) {
  const [namespace, setNamespace] = useState("");
  const [source, setSource] = useState<RevisionSource | "">("");
  const [batches, setBatches] = useState<Batch[]>([]);
  const [cursor, setCursor] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const fetchPage = useCallback(
    async (from: number | null, signal?: AbortSignal) => {
      const params = new URLSearchParams({ limit: "25" });
      if (from !== null) params.set("cursor", String(from));
      if (namespace) params.set("namespace", namespace);
      if (source) params.set("source", source);
      const res = await fetch(
        `/api/projects/${encodeURIComponent(projectSlug)}/history?${params}`,
        { signal },
      );
      if (!res.ok) throw new Error(await readError(res));
      const page = (await res.json()) as { batches: Batch[]; nextCursor: number | null };
      return { from, page };
    },
    [projectSlug, namespace, source],
  );

  const showPage = useCallback(({ from, page }: Awaited<ReturnType<typeof fetchPage>>) => {
    setBatches((prev) => (from === null ? page.batches : [...prev, ...page.batches]));
    setCursor(page.nextCursor);
    setNowMs(Date.now());
    setError(null);
    setLoading(false);
  }, []);
  const showError = useCallback((e: unknown) => {
    setError(e instanceof Error ? e.message : String(e));
    setLoading(false);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchPage(null, controller.signal).then(showPage, (e: unknown) => {
      if (!controller.signal.aborted) showError(e);
    });
    return () => controller.abort();
  }, [fetchPage, showPage, showError]);

  function loadMore(from: number) {
    setLoading(true);
    fetchPage(from).then(showPage, showError);
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[13px] font-semibold tracking-tight text-[#141416]">Activity</h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-44">
            <Select
              aria-label="Filter by namespace"
              mono
              value={namespace}
              onChange={(e) => {
                setNamespace(e.target.value);
                setLoading(true);
              }}
              className="h-8"
            >
              <option value="">All namespaces</option>
              {namespaces.map((ns) => (
                <option key={ns} value={ns}>
                  {ns}
                </option>
              ))}
            </Select>
          </div>
          <div
            role="radiogroup"
            aria-label="Filter by source"
            className="flex flex-wrap items-center gap-0.5 rounded-lg border border-[#E8E8EC] bg-[#FAFAFC] p-0.5"
          >
            {SOURCE_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                role="radio"
                aria-checked={source === f.value}
                onClick={() => {
                  if (f.value === source) return;
                  setSource(f.value);
                  setLoading(true);
                }}
                className={`h-7 cursor-pointer rounded-md px-2.5 text-xs font-medium transition-colors ${
                  source === f.value
                    ? "bg-white text-[#141416] shadow-[0_1px_2px_rgba(20,20,22,0.08)]"
                    : "text-[#71717A] hover:text-[#141416]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error ? (
        <p className="rounded-lg border border-[#F5C2C2] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]">
          {error}
        </p>
      ) : batches.length === 0 && !loading ? (
        <div className="rounded-xl border border-[#E8E8EC] bg-white">
          <EmptyState
            icon={<ClockIcon className="h-4 w-4" />}
            title="No changes yet"
            description="Edits, imports, CLI pushes, AI translations and rollbacks show up here."
          />
        </div>
      ) : (
        <ul className="divide-y divide-[#F0F0F4] overflow-hidden rounded-xl border border-[#E8E8EC] bg-white">
          {batches.map((b) => (
            <BatchRow
              key={b.batchId}
              projectSlug={projectSlug}
              batch={b}
              nowMs={nowMs}
              onRestoreBefore={onRestoreBefore}
            />
          ))}
        </ul>
      )}

      {loading && (
        <div className="flex items-center justify-center gap-2 py-4 text-xs text-[#71717A]">
          <SpinnerIcon className="h-4 w-4" />
          <span>Loading history …</span>
        </div>
      )}
      {!loading && cursor !== null && (
        <div className="text-center">
          <Button variant="secondary" size="sm" onClick={() => loadMore(cursor)}>
            Load older changes
          </Button>
        </div>
      )}
    </section>
  );
}

const PREVIEW_LIMIT = 200;

function BatchRow({
  projectSlug,
  batch,
  nowMs,
  onRestoreBefore,
}: {
  projectSlug: string;
  batch: Batch;
  nowMs: number;
  onRestoreBefore?: (batch: Batch) => void;
}) {
  const [open, setOpen] = useState(false);
  const [revisions, setRevisions] = useState<RevisionJson[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setOpen(!open);
    if (open || revisions) return;
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(projectSlug)}/history/${batch.batchId}`,
      );
      if (!res.ok) throw new Error(await readError(res));
      setRevisions(((await res.json()) as { revisions: RevisionJson[] }).revisions);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  const parts = [
    SOURCE_META[batch.source].title,
    batch.entry
      ? batch.entry.keyName
      : batch.source === "ai"
        ? `${batch.keyCount} keys`
        : `${batch.changeCount} changes`,
    batch.namespace,
    batch.locale,
  ].filter(Boolean);

  return (
    <li>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 hover:bg-[#FAFAFC]">
        <button
          type="button"
          onClick={() => void toggle()}
          aria-expanded={open}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
        >
          <ChevronRightIcon
            className={`h-3.5 w-3.5 shrink-0 text-[#8E8E98] transition-transform ${open ? "rotate-90" : ""}`}
          />
          <SourcePill source={batch.source} />
          <span className="min-w-0 truncate text-[13px] text-[#141416]">
            {parts.map((p, i) => (
              <span key={i} className={i === 0 ? "font-medium" : "text-[#52525B]"}>
                {i > 0 && <span className="px-1 text-[#C4C4CE]">·</span>}
                {i === 1 && batch.entry ? <code className="font-mono text-xs">{p}</code> : p}
              </span>
            ))}
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-3 text-xs text-[#71717A]">
          <span className="flex items-center gap-1.5">
            <Avatar
              src={null}
              name={batch.actorLabel}
              className="h-5 w-5 rounded-full text-[9px]"
            />
            <span className="max-w-40 truncate text-[#52525B]">{batch.actorLabel}</span>
          </span>
          <time dateTime={batch.createdAt} className="tabular-nums">
            {formatRelativeTime(batch.createdAt, nowMs)} · {formatStamp(batch.createdAt)}
          </time>
          <span className="rounded-md bg-[#F4F4F6] px-1.5 py-0.5 text-[11px] font-medium text-[#52525B] tabular-nums">
            {batch.changeCount}
          </span>
          {onRestoreBefore && (
            <Button
              variant="ghost"
              size="xs"
              onClick={() => onRestoreBefore(batch)}
              title="Preview the state right before this change"
              className="text-[#52525B]"
            >
              Restore before this
            </Button>
          )}
        </div>
      </div>

      {open && (
        <div className="border-t border-[#F0F0F4] bg-[#FAFAFC] px-4 py-3 sm:pl-10">
          {error ? (
            <p className="text-xs text-[#B91C1C]">{error}</p>
          ) : !revisions ? (
            <div className="flex items-center gap-2 text-xs text-[#71717A]">
              <SpinnerIcon className="h-3.5 w-3.5" />
              <span>Loading changes …</span>
            </div>
          ) : (
            <ul className="space-y-3">
              {revisions.map((r) => (
                <li key={r.id} className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <code className="font-mono text-xs font-medium break-all text-[#141416]">
                      {r.keyName}
                    </code>
                    <span className="font-mono text-[11px] text-[#8E8E98]">{r.namespace}</span>
                    <LocalePill locale={r.locale} />
                    <span className="text-[11px] text-[#8E8E98]">{r.action}</span>
                  </div>
                  <ValueDiff before={stateText(r.beforeState)} after={stateText(r.afterState)} />
                </li>
              ))}
              {batch.changeCount > PREVIEW_LIMIT && (
                <li className="text-[11px] text-[#8E8E98]">
                  Showing the first {PREVIEW_LIMIT} of {batch.changeCount} changes.
                </li>
              )}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}
