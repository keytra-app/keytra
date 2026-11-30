"use client";

import { type RefObject, useEffect, useRef } from "react";
import { ChevronDownIcon, SearchIcon, XIcon } from "@/components/ui/icons";
import type { EditorKeyItem } from "@/lib/editor/queries";
import { KeyListRow } from "./key-list-row";
import { ALL_NAMESPACES, type Drafts, type KeyFilter } from "./key-status";

const FILTER_TABS: readonly { id: KeyFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "untranslated", label: "Missing" },
  { id: "outdated", label: "Outdated" },
  { id: "translated", label: "Done" },
  { id: "machine", label: "AI" },
];

export function KeyListSidebar({
  searchInputRef,
  searchQuery,
  onSearchChange,
  onSearchJumpToEditor,
  filter,
  onFilterChange,
  counts,
  namespaces,
  selectedNamespace,
  onNamespaceChange,
  items,
  selectedKeyId,
  drafts,
  onSelectKey,
}: {
  searchInputRef: RefObject<HTMLInputElement | null>;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onSearchJumpToEditor: () => void;
  filter: KeyFilter;
  onFilterChange: (next: KeyFilter) => void;
  counts: Record<KeyFilter, number>;
  namespaces: string[];
  selectedNamespace: string;
  onNamespaceChange: (ns: string) => void;
  items: EditorKeyItem[];
  selectedKeyId: string | null;
  drafts: Drafts;
  onSelectKey: (keyId: string) => void;
}) {
  const rowRefs = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    if (selectedKeyId) rowRefs.current.get(selectedKeyId)?.scrollIntoView({ block: "nearest" });
  }, [selectedKeyId]);

  const showNamespaceBadge = namespaces.length > 1 && selectedNamespace === ALL_NAMESPACES;

  return (
    <aside className="flex h-full min-h-0 flex-col bg-white">
      {/* Compact filter tabs at the top with active black underline */}
      <div className="shrink-0 border-b border-[#ECECF0] px-3.5">
        <FilterTabs filter={filter} counts={counts} onChange={onFilterChange} />
      </div>

      {/* Search + optional namespace filter */}
      <div className="shrink-0 space-y-2 border-b border-[#ECECF0] bg-white px-3.5 py-2.5">
        <SearchField
          inputRef={searchInputRef}
          value={searchQuery}
          onChange={onSearchChange}
          onSubmit={items.length > 0 ? onSearchJumpToEditor : undefined}
        />
        <NamespacePicker
          namespaces={namespaces}
          selected={selectedNamespace}
          onChange={onNamespaceChange}
        />
      </div>

      {/* Airy key list */}
      <div className="min-h-0 flex-1 divide-y divide-[#F0F0F4] overflow-y-auto">
        {items.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <p className="text-xs font-medium text-[#52525B]">No matching keys</p>
            <p className="mt-1 text-[11px] text-[#8E8E98]">
              {searchQuery
                ? "Adjust your search or filter."
                : "There are no keys in this filter right now."}
            </p>
          </div>
        ) : (
          items.map((item) => (
            <KeyListRow
              key={item.id}
              item={item}
              drafts={drafts}
              selected={item.id === selectedKeyId}
              showNamespace={showNamespaceBadge}
              rowRef={(el) => {
                if (el) rowRefs.current.set(item.id, el);
                else rowRefs.current.delete(item.id);
              }}
              onSelect={() => onSelectKey(item.id)}
            />
          ))
        )}
      </div>
    </aside>
  );
}

function FilterTabs({
  filter,
  counts,
  onChange,
}: {
  filter: KeyFilter;
  counts: Record<KeyFilter, number>;
  onChange: (next: KeyFilter) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Status filter"
      className="flex items-center justify-between gap-1 overflow-x-auto"
    >
      {FILTER_TABS.map((tab) => {
        const active = filter === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={`relative flex shrink-0 cursor-pointer items-center gap-1.5 py-2.5 text-xs font-medium transition-colors ${
              active
                ? "text-[#141416] after:absolute after:right-0 after:bottom-0 after:left-0 after:h-[2px] after:bg-[#141416]"
                : "text-[#71717A] hover:text-[#141416]"
            }`}
          >
            <span>{tab.label}</span>
            <span
              className={`rounded px-1 py-0.5 font-mono text-[10px] leading-none tabular-nums ${
                active ? "bg-[#EFEFF3] text-[#141416]" : "text-[#9A9AA6]"
              }`}
            >
              {counts[tab.id]}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function SearchField({
  inputRef,
  value,
  onChange,
  onSubmit,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  value: string;
  onChange: (value: string) => void;
  /** Enter is left alone while there is nothing to jump to. */
  onSubmit?: () => void;
}) {
  return (
    <div className="relative">
      <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#8E8E98]" />
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && value) {
            e.preventDefault();
            onChange("");
          } else if (e.key === "Enter" && onSubmit) {
            e.preventDefault();
            onSubmit();
          }
        }}
        placeholder="Search key, source or translation…"
        aria-label="Search keys"
        className="h-8.5 w-full rounded-lg border border-[#E4E4EA] bg-[#FAFAFC] pr-11 pl-8 text-xs text-[#141416] outline-none transition-[border-color,background-color,box-shadow] placeholder:text-[#8E8E98] focus:border-[#141416] focus:bg-white focus:ring-2 focus:ring-[#141416]/8"
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded p-0.5 text-[#8E8E98] transition-colors hover:bg-[#EAEAEF] hover:text-[#141416]"
        >
          <XIcon className="h-3.5 w-3.5" />
        </button>
      ) : (
        <kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded border border-[#E4E4EA] bg-white px-1.5 py-0.5 font-mono text-[10px] leading-none font-medium text-[#8E8E98]">
          ⌘K
        </kbd>
      )}
    </div>
  );
}

function NamespacePicker({
  namespaces,
  selected,
  onChange,
}: {
  namespaces: string[];
  selected: string;
  onChange: (ns: string) => void;
}) {
  if (namespaces.length <= 1) return null;

  return (
    <div className="relative">
      <select
        aria-label="Filter namespace"
        value={selected}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 w-full cursor-pointer appearance-none rounded-lg border border-[#E4E4EA] bg-white pr-7 pl-2.5 font-mono text-[11px] text-[#52525B] outline-none transition-[border-color,box-shadow] hover:border-[#D4D4DC] focus:border-[#141416] focus:ring-2 focus:ring-[#141416]/8"
      >
        <option value={ALL_NAMESPACES}>All namespaces ({namespaces.length})</option>
        {namespaces.map((ns) => (
          <option key={ns} value={ns}>
            {ns}
          </option>
        ))}
      </select>
      <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#8E8E98]" />
    </div>
  );
}
