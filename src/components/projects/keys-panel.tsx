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
import { bulkDeleteKeysAction } from "@/lib/editor/actions";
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
  translated: { label: "Translated", variant: "translated" },
  outdated: { label: "Outdated", variant: "outdated" },
  missing: { label: "Missing", variant: "untranslated" },
};

export function KeysPanel({
  project,
  keys,
  isAdmin,
  onCreateKey,
  onAutoTranslate,
}: {
  project: KeyProject;
  keys: ProjectKeyRow[];
  isAdmin: boolean;
  onCreateKey: () => void;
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

  const visibleSelectedCount = useMemo(
    () => visible.reduce((count, k) => count + (activeSelectedIds.has(k.id) ? 1 : 0), 0),
    [activeSelectedIds, visible],
  );

  const allVisibleSelected = visible.length > 0 && visibleSelectedCount === visible.length;
  const someVisibleSelected = visibleSelectedCount > 0 && visibleSelectedCount < visible.length;

  const activeFilterCount = (namespace !== ALL ? 1 : 0) + (statusFilter !== ALL ? 1 : 0);
  const selectedCount = activeSelectedIds.size;
  const bulkBusy = pendingBulkDelete;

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
        `${result.deletedCount} ${result.deletedCount === 1 ? "key" : "keys"} permanently deleted.`,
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
                      Reset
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
                    <option value={ALL}>All namespaces</option>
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
                    <option value={ALL}>All statuses</option>
                    <option value="translated">Translated</option>
                    <option value="outdated">Outdated</option>
                    <option value="missing">Missing</option>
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
              aria-label="Search keys"
              placeholder="Search keys or source text…"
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

        {/* Right Toolbar Controls: Customize */}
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
              <span>Customize</span>
            </Button>

            {customizeOpen && (
              <div className="absolute right-0 z-30 mt-1.5 w-52 space-y-2 rounded-xl border border-[#E8E8EC] bg-white p-3 shadow-[var(--shadow-floating)]">
                <p className="text-[11px] font-semibold text-[#141416]">Visible columns</p>
                <div className="space-y-2 pt-0.5">
                  <Checkbox
                    checked={columns.namespace}
                    onChange={(e) => setColumns((c) => ({ ...c, namespace: e.target.checked }))}
                    label="Namespace"
                  />
                  <Checkbox
                    checked={columns.description}
                    onChange={(e) => setColumns((c) => ({ ...c, description: e.target.checked }))}
                    label="Show description"
                  />
                  <Checkbox
                    checked={columns.translations}
                    onChange={(e) => setColumns((c) => ({ ...c, translations: e.target.checked }))}
                    label="Translations"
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
        </div>
      </div>

      {/* Keys Table / Empty State */}
      {keys.length === 0 ? (
        <EmptyState
          icon={<KeyIcon className="h-4.5 w-4.5" />}
          title="No keys in this project yet"
          description={
            isAdmin
              ? "Add your first key manually or import a JSON file."
              : "An administrator hasn’t added any keys to this project yet."
          }
        >
          {isAdmin && (
            <Button variant="primary" size="sm" className="mt-1" onClick={onCreateKey}>
              <PlusIcon className="h-3.5 w-3.5" />
              <span>New key</span>
            </Button>
          )}
        </EmptyState>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<SearchIcon className="h-4.5 w-4.5" />}
          title="No keys match the filter"
          description="Adjust search, namespace or status filter to see entries."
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
            Reset filters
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
                    aria-label="Select all visible keys"
                  />
                </th>
                <th className="px-3 py-2.5 font-medium">Key</th>
                {columns.namespace && <th className="px-3 py-2.5 font-medium">Namespace</th>}
                <th className="px-3 py-2.5 font-medium">Source text</th>
                {columns.translations && (
                  <th className="px-3 py-2.5 text-right font-medium">Translations</th>
                )}
                {columns.status && <th className="px-3 py-2.5 text-right font-medium">Status</th>}
                {isAdmin && (
                  <th className="w-20 py-2.5 pr-5 pl-2 text-right font-medium sm:pr-7">
                    <span className="sr-only">Actions</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEFF3]">
              {visible.map((item) => {
                const checked = activeSelectedIds.has(item.id);
                const statusBadge =
                  item.totalLocales === 0
                    ? { label: "No languages", variant: "neutral" as BadgeVariant }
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
                        aria-label={`Select key ${item.key}`}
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
                            aria-label={`Edit key ${item.key}`}
                            title="Edit"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#71717A] transition-colors hover:bg-[#ECECF0] hover:text-[#141416] cursor-pointer"
                          >
                            <EditIcon className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingKey(item)}
                            aria-label={`Delete key ${item.key}`}
                            title="Delete"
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
          aria-label="Bulk actions for selected keys"
          className="fixed bottom-6 left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-xl border border-white/10 bg-[#141416] px-2.5 py-2 text-xs text-white shadow-lg [&_button:focus-visible]:outline-white"
        >
          <button
            type="button"
            onClick={clearSelection}
            disabled={bulkBusy}
            title="Clear selection"
            aria-label="Clear selection"
            className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-45 cursor-pointer"
          >
            <XIcon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Clear selection</span>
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
                title="Auto-translate selection"
                aria-label="Auto-translate selection"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-white/90 transition-colors hover:bg-white/12 hover:text-white disabled:opacity-45 cursor-pointer"
              >
                <SparklesIcon className="h-3.5 w-3.5" />
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={() => setBulkDeleteOpen(true)}
                disabled={bulkBusy}
                className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-[#DC2626]/90 px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#DC2626] disabled:opacity-45 cursor-pointer"
              >
                <TrashIcon className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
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
        title={`Delete ${selectedCount} ${selectedCount === 1 ? "key" : "keys"}`}
        description={`The ${selectedCount} selected keys and their translations in all target languages will be permanently deleted.`}
        confirmLabel={`Delete ${selectedCount} ${selectedCount === 1 ? "key" : "keys"}`}
        pendingLabel="Deleting…"
        pending={pendingBulkDelete}
      />
    </section>
  );
}
