"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import type { KeyProject } from "@/components/keys/create-key-modal";
import { DeleteKeyModal, EditKeyModal } from "@/components/keys/key-modals";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { EmptyState } from "@/components/ui/empty-state";
import {
  ClockIcon,
  DownloadIcon,
  EditIcon,
  FilterIcon,
  KeyIcon,
  PlusIcon,
  SearchIcon,
  SlidersIcon,
  SparklesIcon,
  TrashIcon,
  XIcon,
} from "@/components/ui/icons";
import { Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { bulkDeleteKeysAction, bulkMarkKeysOutdatedAction } from "@/lib/editor/actions";
import type { ProjectKeyRow, ProjectKeyStatus } from "@/lib/projects/queries";

const ALL = "";

type StatusFilter = typeof ALL | ProjectKeyStatus;

type ColumnVisibility = {
  namespace: boolean;
  description: boolean;
  translations: boolean;
  status: boolean;
};

const KEY_STATUS_META: Record<ProjectKeyStatus, { label: string; variant: BadgeVariant }> = {
  translated: { label: "Übersetzt", variant: "translated" },
  outdated: { label: "Veraltet", variant: "outdated" },
  missing: { label: "Fehlend", variant: "untranslated" },
};

type NestedTree = Map<string, string | NestedTree>;

function treeToObject(tree: NestedTree): Record<string, unknown> {
  return Object.fromEntries(
    [...tree].map(([k, v]) => [k, typeof v === "string" ? v : treeToObject(v)]),
  );
}

function unflattenPairs(entries: Array<[string, string]>): Record<string, unknown> {
  const root: NestedTree = new Map();
  const sorted = [...entries].sort(([a], [b]) => a.localeCompare(b));
  for (const [key, value] of sorted) {
    const segments = key.split(".");
    let node = root;
    let i = 0;
    if (segments.every(Boolean)) {
      for (; i < segments.length - 1; i++) {
        let child = node.get(segments[i]);
        if (typeof child === "string") break;
        if (!child) node.set(segments[i], (child = new Map()));
        node = child;
      }
    }
    node.set(segments.slice(i).join("."), value);
  }
  return treeToObject(root);
}

function downloadSelectedKeysJson(projectSlug: string, selectedKeys: ProjectKeyRow[]) {
  const byNamespace = new Map<string, Array<[string, string]>>();
  for (const item of selectedKeys) {
    const list = byNamespace.get(item.namespace) ?? [];
    list.push([item.key, item.sourceValue]);
    byNamespace.set(item.namespace, list);
  }

  const payload =
    byNamespace.size === 1
      ? unflattenPairs([...byNamespace.values()][0] ?? [])
      : Object.fromEntries(
          [...byNamespace.entries()]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([ns, entries]) => [ns, unflattenPairs(entries)]),
        );

  const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${projectSlug}-selected-keys.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function KeysPanel({
  project,
  projectSlug,
  keys,
  isAdmin,
  onCreateKey,
  onOpenExport,
  onAutoTranslate,
}: {
  project: KeyProject;
  projectSlug: string;
  keys: ProjectKeyRow[];
  isAdmin: boolean;
  onCreateKey: () => void;
  onOpenExport: () => void;
  /** Omitted without a configured provider. */
  onAutoTranslate?: (keyIds: string[]) => void;
}) {
  const router = useRouter();
  const { toast } = useToast();

  const [query, setQuery] = useState("");
  const [selectedNamespace, setSelectedNamespace] = useState(ALL);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(ALL);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [editingKey, setEditingKey] = useState<ProjectKeyRow | null>(null);
  const [deletingKey, setDeletingKey] = useState<ProjectKeyRow | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [columns, setColumns] = useState<ColumnVisibility>({
    namespace: true,
    description: false,
    translations: true,
    status: true,
  });

  const [pendingOutdated, startOutdatedTransition] = useTransition();
  const [pendingBulkDelete, startBulkDeleteTransition] = useTransition();

  const filtersRef = useRef<HTMLDivElement>(null);
  const customizeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!filtersOpen && !customizeOpen) return;

    function onMouseDown(e: MouseEvent) {
      const target = e.target as Node;
      if (filtersOpen && filtersRef.current && !filtersRef.current.contains(target)) {
        setFiltersOpen(false);
      }
      if (customizeOpen && customizeRef.current && !customizeRef.current.contains(target)) {
        setCustomizeOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setFiltersOpen(false);
        setCustomizeOpen(false);
      }
    }

    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [customizeOpen, filtersOpen]);

  // Falls back to "all" once the last key of the selected namespace is deleted.
  const namespace = project.namespaces.includes(selectedNamespace) ? selectedNamespace : ALL;

  const existingIds = useMemo(() => new Set(keys.map((k) => k.id)), [keys]);
  const activeSelectedIds = useMemo(() => {
    const next = new Set<string>();
    for (const id of selectedIds) {
      if (existingIds.has(id)) next.add(id);
    }
    return next;
  }, [existingIds, selectedIds]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return keys.filter((k) => {
      if (namespace !== ALL && k.namespace !== namespace) return false;
      if (statusFilter !== ALL && k.status !== statusFilter) return false;
      if (!q) return true;
      return [k.key, k.namespace, k.sourceValue, k.description ?? ""].some((v) =>
        v.toLowerCase().includes(q),
      );
    });
  }, [keys, namespace, query, statusFilter]);

  const selectedKeys = useMemo(
    () => keys.filter((k) => activeSelectedIds.has(k.id)),
    [activeSelectedIds, keys],
  );

  const visibleSelectedCount = useMemo(
    () => visible.reduce((count, k) => count + (activeSelectedIds.has(k.id) ? 1 : 0), 0),
    [activeSelectedIds, visible],
  );

  const allVisibleSelected = visible.length > 0 && visibleSelectedCount === visible.length;
  const someVisibleSelected = visibleSelectedCount > 0 && visibleSelectedCount < visible.length;

  const activeFilterCount = (namespace !== ALL ? 1 : 0) + (statusFilter !== ALL ? 1 : 0);
  const selectedCount = activeSelectedIds.size;
  const bulkBusy = pendingOutdated || pendingBulkDelete;

  function toggleSelectAllVisible() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const item of visible) next.delete(item.id);
      } else {
        for (const item of visible) next.add(item.id);
      }
      return next;
    });
  }

  function toggleRow(keyId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(keyId)) {
        next.delete(keyId);
      } else {
        next.add(keyId);
      }
      return next;
    });
  }

  function clearSelection() {
    setSelectedIds(new Set());
  }

  function handleExportSelected() {
    if (selectedKeys.length === 0) return;
    downloadSelectedKeysJson(projectSlug, selectedKeys);
    toast(
      `${selectedKeys.length} ${selectedKeys.length === 1 ? "Key" : "Keys"} als JSON exportiert.`,
    );
  }

  function handleBulkMarkOutdated() {
    if (selectedCount === 0 || bulkBusy) return;
    const keyIds = [...activeSelectedIds];

    startOutdatedTransition(async () => {
      const result = await bulkMarkKeysOutdatedAction({ projectId: project.id, keyIds });
      if (!result.ok) {
        toast(result.error, "error");
        return;
      }
      if (result.updatedTranslations === 0) {
        toast("Keine übersetzten Einträge für die ausgewählten Keys vorhanden.", "info");
      } else {
        toast(
          `${result.updatedTranslations} ${
            result.updatedTranslations === 1 ? "Übersetzung" : "Übersetzungen"
          } als veraltet markiert.`,
        );
      }
      clearSelection();
      router.refresh();
    });
  }

  function handleConfirmBulkDelete() {
    if (selectedCount === 0 || bulkBusy) return;
    const keyIds = [...activeSelectedIds];

    startBulkDeleteTransition(async () => {
      const result = await bulkDeleteKeysAction({ projectId: project.id, keyIds });
      if (!result.ok) {
        toast(result.error, "error");
        return;
      }
      toast(
        `${result.deletedCount} ${result.deletedCount === 1 ? "Key" : "Keys"} dauerhaft gelöscht.`,
      );
      setBulkDeleteOpen(false);
      clearSelection();
      router.refresh();
    });
  }

  return (
    <section className={`flex flex-1 flex-col ${selectedCount > 0 ? "pb-24" : ""}`}>
      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#ECECF0] px-5 py-3 sm:px-7">
        <div className="flex flex-wrap items-center gap-2">
          {/* Filters Popover */}
          <div ref={filtersRef} className="relative">
            <Button
              variant="secondary"
              size="sm"
              aria-expanded={filtersOpen}
              aria-haspopup="dialog"
              onClick={() => setFiltersOpen((prev) => !prev)}
            >
              <FilterIcon className="h-3.5 w-3.5 text-[#52525B]" />
              <span>Filter</span>
              {activeFilterCount > 0 && (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#141416] px-1 text-[10px] font-semibold text-white tabular-nums">
                  {activeFilterCount}
                </span>
              )}
            </Button>

            {filtersOpen && (
              <div className="absolute left-0 z-30 mt-1.5 w-64 space-y-3 rounded-xl border border-[#E8E8EC] bg-white p-3.5 shadow-[var(--shadow-floating)]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#141416]">Filter</span>
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedNamespace(ALL);
                        setStatusFilter(ALL);
                      }}
                      className="text-[11px] font-medium text-[#71717A] transition-colors hover:text-[#141416] cursor-pointer"
                    >
                      Zurücksetzen
                    </button>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="keys-filter-namespace"
                    className="block text-[11px] font-medium text-[#71717A]"
                  >
                    Namespace
                  </label>
                  <Select
                    id="keys-filter-namespace"
                    mono
                    value={namespace}
                    onChange={(e) => setSelectedNamespace(e.target.value)}
                    className="h-8 text-xs"
                  >
                    <option value={ALL}>Alle Namespaces</option>
                    {project.namespaces.map((ns) => (
                      <option key={ns} value={ns}>
                        {ns}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="keys-filter-status"
                    className="block text-[11px] font-medium text-[#71717A]"
                  >
                    Status
                  </label>
                  <Select
                    id="keys-filter-status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                    className="h-8 text-xs"
                  >
                    <option value={ALL}>Alle Status</option>
                    <option value="translated">Übersetzt</option>
                    <option value="outdated">Veraltet</option>
                    <option value="missing">Fehlend</option>
                  </Select>
                </div>
              </div>
            )}
          </div>

          {/* Inline Search */}
          <div className="relative min-w-[200px] sm:w-64">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#8E8E98]" />
            <input
              type="search"
              aria-label="Keys durchsuchen"
              placeholder="Keys oder Quelltext durchsuchen …"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-8 w-full rounded-lg border border-[#E4E4EA] bg-white pr-3 pl-8 text-xs text-[#141416] placeholder:text-[#8E8E98] outline-none transition-[border-color,box-shadow] focus:border-[#141416] focus:ring-2 focus:ring-[#141416]/8"
            />
          </div>

          {/* Active Filter Pills */}
          {namespace !== ALL && (
            <button
              type="button"
              onClick={() => setSelectedNamespace(ALL)}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-[#E4E4EA] bg-[#FAFAFC] px-2 text-xs text-[#52525B] transition-colors hover:border-[#D4D4DC] hover:text-[#141416] cursor-pointer"
            >
              <span className="text-[#8E8E98]">ns:</span>
              <span className="font-mono font-medium text-[#141416]">{namespace}</span>
              <XIcon className="h-3 w-3 text-[#8E8E98]" />
            </button>
          )}
          {statusFilter !== ALL && (
            <button
              type="button"
              onClick={() => setStatusFilter(ALL)}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-[#E4E4EA] bg-[#FAFAFC] px-2 text-xs text-[#52525B] transition-colors hover:border-[#D4D4DC] hover:text-[#141416] cursor-pointer"
            >
              <span className="text-[#8E8E98]">status:</span>
              <span className="font-medium text-[#141416]">
                {KEY_STATUS_META[statusFilter].label}
              </span>
              <XIcon className="h-3 w-3 text-[#8E8E98]" />
            </button>
          )}

          <span className="hidden text-xs text-[#8E8E98] tabular-nums md:inline">
            {visible.length} / {keys.length}
          </span>
        </div>

        {/* Right Toolbar Controls: Customize & Export */}
        <div className="flex items-center gap-2">
          <div ref={customizeRef} className="relative">
            <Button
              variant="secondary"
              size="sm"
              aria-expanded={customizeOpen}
              aria-haspopup="dialog"
              onClick={() => setCustomizeOpen((prev) => !prev)}
            >
              <SlidersIcon className="h-3.5 w-3.5 text-[#52525B]" />
              <span>Anpassen</span>
            </Button>

            {customizeOpen && (
              <div className="absolute right-0 z-30 mt-1.5 w-52 space-y-2 rounded-xl border border-[#E8E8EC] bg-white p-3 shadow-[var(--shadow-floating)]">
                <p className="text-[11px] font-semibold text-[#141416]">Sichtbare Spalten</p>
                <div className="space-y-2 pt-0.5">
                  <Checkbox
                    checked={columns.namespace}
                    onChange={(e) => setColumns((c) => ({ ...c, namespace: e.target.checked }))}
                    label="Namespace"
                  />
                  <Checkbox
                    checked={columns.description}
                    onChange={(e) => setColumns((c) => ({ ...c, description: e.target.checked }))}
                    label="Beschreibung anzeigen"
                  />
                  <Checkbox
                    checked={columns.translations}
                    onChange={(e) => setColumns((c) => ({ ...c, translations: e.target.checked }))}
                    label="Übersetzungen"
                  />
                  <Checkbox
                    checked={columns.status}
                    onChange={(e) => setColumns((c) => ({ ...c, status: e.target.checked }))}
                    label="Status"
                  />
                </div>
              </div>
            )}
          </div>

          <Button variant="secondary" size="sm" onClick={onOpenExport}>
            <DownloadIcon className="h-3.5 w-3.5 text-[#52525B]" />
            <span>Exportieren</span>
          </Button>
        </div>
      </div>

      {/* Keys Table / Empty State */}
      {keys.length === 0 ? (
        <EmptyState
          icon={<KeyIcon className="h-4.5 w-4.5" />}
          title="Noch keine Keys im Projekt"
          description={
            isAdmin
              ? "Lege deinen ersten Key manuell an oder importiere eine JSON-Datei."
              : "Ein Administrator hat für dieses Projekt noch keine Keys angelegt."
          }
        >
          {isAdmin && (
            <Button variant="primary" size="sm" className="mt-1" onClick={onCreateKey}>
              <PlusIcon className="h-3.5 w-3.5" />
              <span>Neuer Key</span>
            </Button>
          )}
        </EmptyState>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<SearchIcon className="h-4.5 w-4.5" />}
          title="Keine Keys passen zum Filter"
          description="Passe Suche, Namespace oder Statusfilter an, um Einträge zu sehen."
        >
          <Button
            variant="secondary"
            size="xs"
            onClick={() => {
              setQuery("");
              setSelectedNamespace(ALL);
              setStatusFilter(ALL);
            }}
          >
            Filter zurücksetzen
          </Button>
        </EmptyState>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#ECECF0] bg-[#FAFAFC]/60 text-[11px] font-medium tracking-[0.04em] text-[#8E8E98] uppercase">
                <th className="w-11 py-2.5 pr-2 pl-5 sm:pl-7">
                  <Checkbox
                    checked={allVisibleSelected}
                    indeterminate={someVisibleSelected}
                    onChange={toggleSelectAllVisible}
                    aria-label="Alle sichtbaren Keys auswählen"
                  />
                </th>
                <th className="px-3 py-2.5 font-medium">Key</th>
                {columns.namespace && <th className="px-3 py-2.5 font-medium">Namespace</th>}
                <th className="px-3 py-2.5 font-medium">Quelltext</th>
                {columns.translations && (
                  <th className="px-3 py-2.5 text-right font-medium">Übersetzungen</th>
                )}
                {columns.status && <th className="px-3 py-2.5 text-right font-medium">Status</th>}
                {isAdmin && (
                  <th className="w-20 py-2.5 pr-5 pl-2 text-right font-medium sm:pr-7">
                    <span className="sr-only">Aktionen</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEFF3]">
              {visible.map((item) => {
                const checked = activeSelectedIds.has(item.id);
                const statusBadge =
                  item.totalLocales === 0
                    ? { label: "Keine Sprachen", variant: "neutral" as BadgeVariant }
                    : KEY_STATUS_META[item.status];

                return (
                  <tr
                    key={item.id}
                    className={`group transition-colors ${
                      checked ? "bg-[#F4F4F7]" : "hover:bg-[#FAFAFC]"
                    }`}
                  >
                    <td className="py-3 pr-2 pl-5 align-middle sm:pl-7">
                      <Checkbox
                        checked={checked}
                        onChange={() => toggleRow(item.id)}
                        aria-label={`Key ${item.key} auswählen`}
                      />
                    </td>

                    <td className="max-w-xs px-3 py-3 align-middle">
                      <div className="min-w-0">
                        <p className="truncate font-mono text-xs font-medium text-[#141416]">
                          {item.key}
                        </p>
                        {columns.description && item.description && (
                          <p className="mt-0.5 truncate text-[11px] text-[#8E8E98]">
                            {item.description}
                          </p>
                        )}
                      </div>
                    </td>

                    {columns.namespace && (
                      <td className="px-3 py-3 align-middle">
                        <Badge variant="neutral" mono>
                          {item.namespace}
                        </Badge>
                      </td>
                    )}

                    <td className="max-w-md px-3 py-3 align-middle">
                      <p className="line-clamp-1 break-words text-[13px] text-[#52525B]">
                        {item.sourceValue}
                      </p>
                    </td>

                    {columns.translations && (
                      <td className="px-3 py-3 text-right align-middle font-mono text-xs tabular-nums">
                        {item.totalLocales === 0 ? (
                          <span className="text-[#8E8E98]">0/0</span>
                        ) : (
                          <span
                            className={
                              item.translatedCount === item.totalLocales
                                ? "font-medium text-[#1B7A43]"
                                : item.outdatedCount > 0
                                  ? "font-medium text-[#9A6300]"
                                  : "text-[#52525B]"
                            }
                          >
                            {item.translatedCount}/{item.totalLocales}
                          </span>
                        )}
                      </td>
                    )}

                    {columns.status && (
                      <td className="px-3 py-3 text-right align-middle">
                        <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
                      </td>
                    )}

                    {isAdmin && (
                      <td className="py-3 pr-5 pl-2 text-right align-middle sm:pr-7">
                        <div className="flex items-center justify-end gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() => setEditingKey(item)}
                            aria-label={`Key ${item.key} bearbeiten`}
                            title="Bearbeiten"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#71717A] transition-colors hover:bg-[#ECECF0] hover:text-[#141416] cursor-pointer"
                          >
                            <EditIcon className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingKey(item)}
                            aria-label={`Key ${item.key} löschen`}
                            title="Löschen"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#71717A] transition-colors hover:bg-[#FEF2F2] hover:text-[#B91C1C] cursor-pointer"
                          >
                            <TrashIcon className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Floating Dark Bulk Action Bar */}
      {selectedCount > 0 && (
        <div
          role="region"
          aria-label="Massenaktionen für ausgewählte Keys"
          className="fixed bottom-6 left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-xl border border-white/10 bg-[#141416] px-2.5 py-2 text-xs text-white shadow-lg [&_button:focus-visible]:outline-white"
        >
          <button
            type="button"
            onClick={clearSelection}
            disabled={bulkBusy}
            title="Auswahl aufheben"
            aria-label="Auswahl aufheben"
            className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-45 cursor-pointer"
          >
            <XIcon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Auswahl aufheben</span>
          </button>

          <span className="h-4 w-px bg-white/15" aria-hidden="true" />

          <span className="px-1.5 font-medium text-white/90 tabular-nums">
            Selected: <strong className="font-semibold text-white">{selectedCount}</strong>
          </span>

          <span className="h-4 w-px bg-white/15" aria-hidden="true" />

          <div className="flex items-center gap-1">
            {onAutoTranslate && (
              <button
                type="button"
                onClick={() => onAutoTranslate([...activeSelectedIds])}
                disabled={bulkBusy}
                title="Auswahl automatisch übersetzen"
                aria-label="Auswahl automatisch übersetzen"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-white/90 transition-colors hover:bg-white/12 hover:text-white disabled:opacity-45 cursor-pointer"
              >
                <SparklesIcon className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={handleExportSelected}
              disabled={bulkBusy}
              className="inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-white/90 transition-colors hover:bg-white/12 hover:text-white disabled:opacity-45 cursor-pointer"
            >
              <DownloadIcon className="h-3.5 w-3.5" />
              <span>JSON exportieren</span>
            </button>

            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={handleBulkMarkOutdated}
                  disabled={bulkBusy}
                  className="inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#FDE68A] transition-colors hover:bg-white/12 hover:text-[#FEF3C7] disabled:opacity-45 cursor-pointer"
                >
                  <ClockIcon className="h-3.5 w-3.5" />
                  <span>{pendingOutdated ? "Markiere …" : "Mark Outdated"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setBulkDeleteOpen(true)}
                  disabled={bulkBusy}
                  className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-[#DC2626]/90 px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#DC2626] disabled:opacity-45 cursor-pointer"
                >
                  <TrashIcon className="h-3.5 w-3.5" />
                  <span>Löschen</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Single-Key Modals */}
      {editingKey && (
        <EditKeyModal
          key={editingKey.id}
          item={editingKey}
          onClose={() => setEditingKey(null)}
          projectId={project.id}
          sourceLocale={project.sourceLocale}
        />
      )}

      <DeleteKeyModal
        item={deletingKey}
        onClose={() => setDeletingKey(null)}
        projectId={project.id}
      />

      {/* Bulk Delete Confirmation Modal */}
      <ConfirmModal
        open={bulkDeleteOpen}
        onClose={() => setBulkDeleteOpen(false)}
        onConfirm={handleConfirmBulkDelete}
        title={`${selectedCount} ${selectedCount === 1 ? "Key" : "Keys"} löschen`}
        description={`Die ${selectedCount} ausgewählten Keys samt aller zugehörigen Übersetzungen in allen Zielsprachen werden unwiderruflich gelöscht.`}
        confirmLabel={`${selectedCount} ${selectedCount === 1 ? "Key" : "Keys"} löschen`}
        pendingLabel="Lösche …"
        pending={pendingBulkDelete}
      />
    </section>
  );
}
