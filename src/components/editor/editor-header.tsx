"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AutoTranslateMenu } from "@/components/translation/auto-translate-menu";
import { Button } from "@/components/ui/button";
import { ArrowLeftIcon, CheckIcon, ChevronDownIcon, PlusIcon } from "@/components/ui/icons";
import { TickGauge } from "@/components/ui/metric-visuals";
import type { EditorLocaleOption } from "@/lib/editor/queries";
import { formatPercent } from "@/lib/format";
import { formatPercentage } from "@/lib/i18n/locales";
import type { TranslateMode } from "@/lib/translation/shared";

const SHORTCUTS = [
  { label: "Speichern & weiter", keys: ["⌘", "↵"] },
  { label: "Vorheriger Key", keys: ["Alt", "↑"] },
  { label: "Nächster Key", keys: ["Alt", "↓"] },
  { label: "Keys durchsuchen", keys: ["⌘", "K"] },
] as const;

const TRANSLATE_SHORTCUT = { label: "Automatisch übersetzen", keys: ["⌘", "⇧", "T"] } as const;

export function EditorHeader({
  projectName,
  projectSlug,
  sourceLocale,
  activeLocale,
  locales,
  translatedCount,
  outdatedCount,
  totalCount,
  pendingSaves,
  isAdmin,
  onOpenCreateKey,
  onAutoTranslate,
  missingCount,
}: {
  projectName: string;
  projectSlug: string;
  sourceLocale: string;
  activeLocale: EditorLocaleOption;
  locales: EditorLocaleOption[];
  translatedCount: number;
  outdatedCount: number;
  totalCount: number;
  pendingSaves: number;
  isAdmin: boolean;
  onOpenCreateKey: () => void;
  /** Omitted without a configured provider. */
  onAutoTranslate?: (mode: TranslateMode) => void;
  missingCount: number;
}) {
  const router = useRouter();
  const [localeMenuOpen, setLocaleMenuOpen] = useState(false);
  const [shortcutsPinned, setShortcutsPinned] = useState(false);
  const [shortcutsHovered, setShortcutsHovered] = useState(false);

  const localeMenuRef = useRef<HTMLDivElement>(null);
  const shortcutsRef = useRef<HTMLDivElement>(null);

  const activePercent = formatPercentage(translatedCount, totalCount);
  const showShortcuts = shortcutsPinned || shortcutsHovered;

  useEffect(() => {
    if (!localeMenuOpen && !shortcutsPinned) return;

    function onMouseDown(e: MouseEvent) {
      const target = e.target as Node;
      if (localeMenuOpen && localeMenuRef.current && !localeMenuRef.current.contains(target)) {
        setLocaleMenuOpen(false);
      }
      if (shortcutsPinned && shortcutsRef.current && !shortcutsRef.current.contains(target)) {
        setShortcutsPinned(false);
      }
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setLocaleMenuOpen(false);
        setShortcutsPinned(false);
      }
    }

    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [localeMenuOpen, shortcutsPinned]);

  function getLocalePercent(loc: EditorLocaleOption): number {
    if (loc.id === activeLocale.id) return activePercent;
    return formatPercentage(loc.translatedCount, totalCount);
  }

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#ECECF0] bg-white px-3 sm:px-5 md:grid md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
      {/* Left: Back link, project name, locale switcher */}
      <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
        <Link
          href={`/projects/${projectSlug}`}
          aria-label="Zurück zum Projekt"
          title="Zurück zur Projekt-Übersicht"
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-[#71717A] transition-colors hover:bg-[#F4F4F6] hover:text-[#141416]"
        >
          <ArrowLeftIcon className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">Projekt</span>
        </Link>

        <span className="h-4 w-px shrink-0 bg-[#ECECF0]" aria-hidden="true" />

        <Link
          href={`/projects/${projectSlug}`}
          className="min-w-0 truncate text-[13px] font-semibold tracking-tight text-[#141416] transition-opacity hover:opacity-75"
        >
          {projectName}
        </Link>

        <span
          className="hidden shrink-0 font-mono text-[11px] text-[#A1A1AA] lg:inline"
          aria-hidden="true"
        >
          {sourceLocale} →
        </span>

        {/* Locale Switcher Dropdown */}
        <div ref={localeMenuRef} className="relative shrink-0">
          <button
            type="button"
            aria-label="Zielsprache wechseln"
            aria-haspopup="listbox"
            aria-expanded={localeMenuOpen}
            onClick={() => setLocaleMenuOpen((prev) => !prev)}
            className="inline-flex h-8 max-w-[220px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4E4EA] bg-white px-2 text-xs font-medium text-[#141416] shadow-[0_1px_2px_rgba(20,20,22,0.03)] transition-colors hover:border-[#D4D4DC] hover:bg-[#F9F9FB]"
          >
            <span className="rounded bg-[#F0F0F4] px-1.5 py-0.5 font-mono text-[11px] leading-none font-semibold text-[#141416]">
              {activeLocale.code}
            </span>
            <span className="hidden truncate text-[#141416] sm:inline">{activeLocale.name}</span>
            <span
              className={`font-mono text-[11px] tabular-nums ${
                activePercent >= 100 && totalCount > 0 ? "text-[#1B7A43]" : "text-[#8E8E98]"
              }`}
            >
              {formatPercent(totalCount > 0 ? activePercent : null)}
            </span>
            <ChevronDownIcon
              className={`h-3.5 w-3.5 shrink-0 text-[#8E8E98] transition-transform ${
                localeMenuOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {localeMenuOpen && (
            <div
              role="listbox"
              aria-label="Zielsprachen"
              className="absolute left-0 z-40 mt-1.5 w-64 overflow-hidden rounded-xl border border-[#E8E8EC] bg-white p-1 shadow-[var(--shadow-floating)]"
            >
              <div className="flex items-center justify-between px-2.5 pt-1.5 pb-1 text-[10px] font-medium tracking-[0.04em] text-[#8E8E98] uppercase">
                <span>Zielsprache</span>
                <span className="font-mono normal-case">Source: {sourceLocale}</span>
              </div>

              <div className="max-h-72 overflow-y-auto">
                {locales.map((loc) => {
                  const isActive = loc.id === activeLocale.id;
                  const pct = getLocalePercent(loc);
                  const isComplete = totalCount > 0 && pct >= 100;

                  return (
                    <button
                      key={loc.id}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onClick={() => {
                        setLocaleMenuOpen(false);
                        if (!isActive) {
                          router.push(
                            `/projects/${projectSlug}/translate/${encodeURIComponent(loc.code)}`,
                          );
                        }
                      }}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                        isActive
                          ? "bg-[#F4F4F6] text-[#141416]"
                          : "text-[#52525B] hover:bg-[#FAFAFC]"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center">
                          {isActive && <CheckIcon className="h-3.5 w-3.5 text-[#141416]" />}
                        </span>
                        <span className="shrink-0 rounded bg-[#EFEFF3] px-1.5 py-0.5 font-mono text-[11px] leading-none font-medium text-[#141416]">
                          {loc.code}
                        </span>
                        <span className="truncate text-xs font-medium text-[#141416]">
                          {loc.name}
                        </span>
                      </span>

                      <span
                        className={`shrink-0 font-mono text-[11px] font-medium tabular-nums ${
                          isComplete ? "text-[#1B7A43]" : "text-[#8E8E98]"
                        }`}
                      >
                        {formatPercent(totalCount > 0 ? pct : null)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Center: Compact Live Progress with TickGauge */}
      <div
        className="flex shrink-0 items-center justify-center gap-2.5 rounded-lg border border-[#ECECF0] bg-[#FAFAFC] px-2.5 py-1.5"
        title={`${translatedCount} von ${totalCount} übersetzt (${formatPercent(totalCount > 0 ? activePercent : null)})${
          outdatedCount > 0 ? ` · ${outdatedCount} veraltet` : ""
        }`}
      >
        <div className="hidden w-20 sm:block">
          <TickGauge
            value={activePercent}
            ticks={20}
            height={10}
            showPointer={false}
            label={`${translatedCount} von ${totalCount} übersetzt`}
          />
        </div>
        <span className="text-xs text-[#71717A] tabular-nums">
          <span className="font-mono font-semibold text-[#141416]">{translatedCount}</span>
          <span className="mx-0.5 text-[#B4B4BE]">/</span>
          <span className="font-mono text-[#52525B]">{totalCount}</span>
          <span className="ml-1 hidden md:inline">übersetzt</span>
        </span>
      </div>

      {/* Right: Saving indicator, + New Key, Shortcuts hint (?) */}
      <div className="flex shrink-0 items-center justify-end gap-2">
        {pendingSaves > 0 && (
          <span
            role="status"
            className="hidden items-center gap-1.5 text-[11px] font-medium text-[#8E8E98] lg:inline-flex"
          >
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#141416]" />
            <span>Speichert …</span>
          </span>
        )}

        {onAutoTranslate && (
          <AutoTranslateMenu
            missing={missingCount}
            outdated={outdatedCount}
            onSelect={onAutoTranslate}
          />
        )}

        {isAdmin && (
          <Button variant="primary" size="sm" onClick={onOpenCreateKey}>
            <PlusIcon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Neuer Key</span>
          </Button>
        )}

        <div
          ref={shortcutsRef}
          className="relative"
          onMouseEnter={() => setShortcutsHovered(true)}
          onMouseLeave={() => setShortcutsHovered(false)}
        >
          <button
            type="button"
            aria-label="Tastenkürzel anzeigen"
            aria-expanded={showShortcuts}
            onClick={() => setShortcutsPinned((prev) => !prev)}
            className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border text-xs font-semibold transition-colors ${
              showShortcuts
                ? "border-[#141416] bg-[#141416] text-white"
                : "border-[#E4E4EA] bg-white text-[#52525B] shadow-[0_1px_2px_rgba(20,20,22,0.03)] hover:border-[#D4D4DC] hover:bg-[#F9F9FB] hover:text-[#141416]"
            }`}
          >
            ?
          </button>

          {showShortcuts && (
            <div className="absolute top-full right-0 z-40 pt-1.5">
              <div
                role="tooltip"
                className="w-64 rounded-xl border border-[#E8E8EC] bg-white p-3 shadow-[var(--shadow-floating)]"
              >
                <p className="mb-2 text-[10px] font-semibold tracking-[0.04em] text-[#8E8E98] uppercase">
                  Tastenkürzel
                </p>
                <div className="space-y-1.5">
                  {[...SHORTCUTS, ...(onAutoTranslate ? [TRANSLATE_SHORTCUT] : [])].map(
                    (shortcut) => (
                      <div
                        key={shortcut.label}
                        className="flex items-center justify-between gap-3 text-xs"
                      >
                        <span className="text-[#52525B]">{shortcut.label}</span>
                        <span className="flex items-center gap-1">
                          {shortcut.keys.map((key) => (
                            <kbd
                              key={key}
                              className="rounded border border-[#E4E4EA] bg-[#F4F4F6] px-1.5 py-0.5 font-mono text-[10px] leading-none font-medium text-[#141416]"
                            >
                              {key}
                            </kbd>
                          ))}
                        </span>
                      </div>
                    ),
                  )}
                </div>
                <p className="mt-2.5 border-t border-[#F0F0F4] pt-2 text-[11px] text-[#8E8E98]">
                  Unter Windows/Linux <span className="font-mono text-[#52525B]">Strg</span> statt{" "}
                  <span className="font-mono text-[#52525B]">⌘</span>
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
