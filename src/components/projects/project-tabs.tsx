"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { getInitials } from "@/components/dashboard/quick-actions-modal";
import { CreateKeyModal } from "@/components/keys/create-key-modal";
import { AccessPanel } from "@/components/projects/access-panel";
import { AddLocaleModal } from "@/components/projects/add-locale-modal";
import { ApiCiPanel } from "@/components/projects/api-ci-panel";
import { DeleteProjectModal } from "@/components/projects/danger-panel";
import { ExportModal } from "@/components/projects/export-modal";
import { ImportModal } from "@/components/projects/import-modal";
import { KeysPanel } from "@/components/projects/keys-panel";
import { LocalesPanel } from "@/components/projects/locales-panel";
import { TranslationContextPanel } from "@/components/projects/translation-context-panel";
import {
  AutoTranslateModal,
  type AutoTranslateRequest,
} from "@/components/translation/auto-translate-modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertTriangleIcon,
  ChevronRightIcon,
  DownloadIcon,
  GlobeIcon,
  KeyIcon,
  MoreHorizontalIcon,
  PlusIcon,
  UploadIcon,
} from "@/components/ui/icons";
import { TickGauge } from "@/components/ui/metric-visuals";
import { formatPercent } from "@/lib/format";
import { COMMON_LOCALES, formatPercentage } from "@/lib/i18n/locales";
import type { ProjectDetail } from "@/lib/projects/queries";

type TabKey = "locales" | "keys" | "access" | "api" | "settings";

export function ProjectTabs({ detail }: { detail: ProjectDetail }) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabKey>("locales");
  const [createKeyOpen, setCreateKeyOpen] = useState(false);
  const [addLocaleOpen, setAddLocaleOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [translateRequest, setTranslateRequest] = useState<AutoTranslateRequest | null>(null);

  const quickAddRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  const { project, totalKeys, locales, namespaces, keys, adminData, providers } = detail;
  const canTranslate = providers.length > 0 && locales.length > 0;
  const isAdmin = adminData !== null;

  useEffect(() => {
    if (!quickAddOpen && !moreMenuOpen) return;

    function onMouseDown(e: MouseEvent) {
      const target = e.target as Node;
      if (quickAddOpen && quickAddRef.current && !quickAddRef.current.contains(target)) {
        setQuickAddOpen(false);
      }
      if (moreMenuOpen && moreMenuRef.current && !moreMenuRef.current.contains(target)) {
        setMoreMenuOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setQuickAddOpen(false);
        setMoreMenuOpen(false);
      }
    }

    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [moreMenuOpen, quickAddOpen]);

  const tabs: { key: TabKey; label: string; count?: number }[] = [
    { key: "locales", label: "Sprachen", count: locales.length },
    { key: "keys", label: "Keys", count: totalKeys },
    ...(isAdmin
      ? [
          { key: "access" as const, label: "Zugriff" },
          { key: "api" as const, label: "API & CI/CD", count: adminData.apiKeys.length },
          { key: "settings" as const, label: "Einstellungen" },
        ]
      : []),
  ];

  const kpis = useMemo(() => {
    let totalSlots = 0;
    let translated = 0;
    let outdated = 0;
    let missing = 0;

    for (const locale of locales) {
      totalSlots += locale.total;
      translated += locale.translated;
      outdated += locale.outdated;
      missing += locale.missing;
    }

    // null while there is nothing to translate: shown as "—", never as 100%.
    const share = (n: number) => (totalSlots > 0 ? formatPercentage(n, totalSlots) : null);
    const translatedPct = share(translated);
    const outdatedPct = share(outdated);
    const missingPct = share(missing);
    const completionPct = translatedPct;

    return {
      totalSlots,
      translated,
      outdated,
      missing,
      translatedPct,
      outdatedPct,
      missingPct,
      completionPct,
    };
  }, [locales]);

  const availableLocalePresets = useMemo(() => {
    const existingCodes = new Set(
      [project.sourceLocale, ...locales.map((l) => l.code)].map((code) => code.toLowerCase()),
    );
    return COMMON_LOCALES.filter((l) => !existingCodes.has(l.code.toLowerCase()));
  }, [locales, project.sourceLocale]);

  const exampleTargetLocale = locales[0]?.code ?? (project.sourceLocale === "de" ? "en" : "de");
  const primaryActionIsLocale = activeTab === "locales";

  return (
    <div className="flex flex-1 flex-col">
      {/* Compact Project Identity Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4 pb-2 sm:px-7">
        <div className="flex min-w-0 items-center gap-3">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EFEFF3] text-[11px] font-semibold tracking-tight text-[#141416]">
            {getInitials(project.name)}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/"
                className="text-xs font-medium text-[#8E8E98] transition-colors hover:text-[#141416]"
              >
                Projekte
              </Link>
              <ChevronRightIcon className="h-3 w-3 text-[#C4C4CE]" />
              <h1 className="truncate text-[15px] font-semibold tracking-tight text-[#141416]">
                {project.name}
              </h1>
              <Badge mono>{project.slug}</Badge>
              <span className="inline-flex items-center gap-1 rounded-md border border-[#ECECF0] bg-[#FAFAFC] px-2 py-0.5 text-[11px] text-[#71717A]">
                Quelle:
                <span className="font-mono font-medium text-[#141416]">{project.sourceLocale}</span>
              </span>
            </div>
            {project.description && (
              <p className="mt-0.5 max-w-2xl truncate text-xs text-[#71717A]">
                {project.description}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Panel Header: Tabs Left + Actions Right */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECECF0] px-5 sm:px-7">
        <div className="flex items-center gap-1">
          <div role="tablist" aria-label="Projektbereiche" className="flex items-center gap-5">
            {tabs.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.key)}
                  className={`relative flex items-center gap-1.5 py-3 text-[13px] font-medium transition-colors cursor-pointer ${
                    active
                      ? "text-[#141416] after:absolute after:right-0 after:bottom-0 after:left-0 after:h-[2px] after:bg-[#141416]"
                      : "text-[#71717A] hover:text-[#141416]"
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.count !== undefined && (
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[11px] leading-none font-medium tabular-nums ${
                        active ? "bg-[#EFEFF3] text-[#141416]" : "bg-[#F4F4F6] text-[#8E8E98]"
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {isAdmin && (
            <div ref={quickAddRef} className="relative ml-2">
              <button
                type="button"
                aria-label="Schnell hinzufügen"
                aria-expanded={quickAddOpen}
                aria-haspopup="menu"
                title="Schnell hinzufügen"
                onClick={() => setQuickAddOpen((prev) => !prev)}
                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#8E8E98] transition-colors hover:bg-[#F0F0F4] hover:text-[#141416] cursor-pointer"
              >
                <PlusIcon className="h-3.5 w-3.5" />
              </button>

              {quickAddOpen && (
                <div
                  role="menu"
                  className="absolute left-0 z-30 mt-1.5 w-44 overflow-hidden rounded-xl border border-[#E8E8EC] bg-white p-1 shadow-[var(--shadow-floating)]"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setQuickAddOpen(false);
                      setCreateKeyOpen(true);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#141416] transition-colors hover:bg-[#F4F4F6] cursor-pointer"
                  >
                    <KeyIcon className="h-3.5 w-3.5 text-[#52525B]" />
                    <span>Neuer Key</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setQuickAddOpen(false);
                      setAddLocaleOpen(true);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#141416] transition-colors hover:bg-[#F4F4F6] cursor-pointer"
                  >
                    <GlobeIcon className="h-3.5 w-3.5 text-[#52525B]" />
                    <span>Sprache hinzufügen</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setQuickAddOpen(false);
                      setImportOpen(true);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#141416] transition-colors hover:bg-[#F4F4F6] cursor-pointer"
                  >
                    <UploadIcon className="h-3.5 w-3.5 text-[#52525B]" />
                    <span>JSON importieren</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 py-2">
          {isAdmin && (
            <Button
              variant="primary"
              size="sm"
              onClick={() =>
                primaryActionIsLocale ? setAddLocaleOpen(true) : setCreateKeyOpen(true)
              }
            >
              <PlusIcon className="h-3.5 w-3.5" />
              <span>{primaryActionIsLocale ? "Add Locale" : "New Key"}</span>
            </Button>
          )}

          {isAdmin && (
            <Button variant="secondary" size="sm" onClick={() => setImportOpen(true)}>
              <UploadIcon className="h-3.5 w-3.5 text-[#52525B]" />
              <span>Importieren</span>
            </Button>
          )}

          <Button variant="secondary" size="sm" onClick={() => setExportOpen(true)}>
            <DownloadIcon className="h-3.5 w-3.5 text-[#52525B]" />
            <span>Exportieren</span>
          </Button>

          <div ref={moreMenuRef} className="relative">
            <Button
              variant="secondary"
              size="sm"
              aria-label="Weitere Projektaktionen"
              aria-expanded={moreMenuOpen}
              aria-haspopup="menu"
              onClick={() => setMoreMenuOpen((prev) => !prev)}
              className="px-2"
            >
              <MoreHorizontalIcon className="h-4 w-4 text-[#52525B]" />
            </Button>

            {moreMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 z-30 mt-1.5 w-52 overflow-hidden rounded-xl border border-[#E8E8EC] bg-white p-1 shadow-[var(--shadow-floating)]"
              >
                {isAdmin && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        if (primaryActionIsLocale) {
                          setCreateKeyOpen(true);
                        } else {
                          setAddLocaleOpen(true);
                        }
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#141416] transition-colors hover:bg-[#F4F4F6] cursor-pointer"
                    >
                      {primaryActionIsLocale ? (
                        <>
                          <KeyIcon className="h-3.5 w-3.5 text-[#52525B]" />
                          <span>Neuer Key</span>
                        </>
                      ) : (
                        <>
                          <GlobeIcon className="h-3.5 w-3.5 text-[#52525B]" />
                          <span>Sprache hinzufügen</span>
                        </>
                      )}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    router.refresh();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#141416] transition-colors hover:bg-[#F4F4F6] cursor-pointer"
                >
                  <span>Daten aktualisieren</span>
                </button>

                {isAdmin && (
                  <>
                    <div className="my-1 border-t border-[#ECECF0]" />
                    <p className="px-2.5 pt-1 pb-0.5 text-[10px] font-medium tracking-wider text-[#8E8E98] uppercase">
                      Gefahrenzone
                    </p>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        setDeleteOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#B91C1C] transition-colors hover:bg-[#FEF2F2] cursor-pointer"
                    >
                      <AlertTriangleIcon className="h-3.5 w-3.5 text-[#DC2626]" />
                      <span>Projekt löschen …</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* 5-Column Project KPI Strip */}
      <section
        aria-label="Projekt-Kennzahlen"
        className="grid grid-cols-2 border-b border-[#ECECF0] bg-[#FAFAFC] sm:grid-cols-5 sm:divide-x sm:divide-[#ECECF0]"
      >
        <div className="flex flex-col justify-between gap-2 border-r border-b border-[#ECECF0] px-5 py-4 sm:border-r-0 sm:border-b-0 sm:px-6 sm:py-4.5">
          <span className="text-xs font-medium text-[#71717A]">Keys gesamt</span>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight text-[#141416] tabular-nums">
              {totalKeys.toLocaleString("de-DE")}
            </span>
            <span className="font-mono text-[11px] text-[#8E8E98]">{namespaces.length} ns</span>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2 border-b border-[#ECECF0] px-5 py-4 sm:border-b-0 sm:px-6 sm:py-4.5">
          <span className="text-xs font-medium text-[#71717A]">Übersetzt</span>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight text-[#141416] tabular-nums">
              {kpis.translated.toLocaleString("de-DE")}
            </span>
            <span className="text-xs font-medium text-[#1B7A43] tabular-nums">
              {formatPercent(kpis.translatedPct)}
            </span>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2 border-r border-b border-[#ECECF0] px-5 py-4 sm:border-r-0 sm:border-b-0 sm:px-6 sm:py-4.5">
          <span className="text-xs font-medium text-[#71717A]">Veraltet</span>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight text-[#141416] tabular-nums">
              {kpis.outdated.toLocaleString("de-DE")}
            </span>
            <span className="text-xs font-medium text-[#9A6300] tabular-nums">
              {formatPercent(kpis.outdatedPct)}
            </span>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2 border-b border-[#ECECF0] px-5 py-4 sm:border-b-0 sm:px-6 sm:py-4.5">
          <span className="text-xs font-medium text-[#71717A]">Fehlend</span>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight text-[#141416] tabular-nums">
              {kpis.missing.toLocaleString("de-DE")}
            </span>
            <span className="text-xs font-medium text-[#8E8E98] tabular-nums">
              {formatPercent(kpis.missingPct)}
            </span>
          </div>
        </div>

        <div className="col-span-2 flex flex-col justify-between gap-2 px-5 py-4 sm:col-span-1 sm:px-6 sm:py-4.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-[#71717A]">Fortschritt</span>
            <span className="font-mono text-xs font-semibold text-[#141416] tabular-nums">
              {formatPercent(kpis.completionPct)}
            </span>
          </div>
          <TickGauge value={kpis.completionPct ?? 0} ticks={28} height={12} showPointer />
        </div>
      </section>

      {/* Active Tab Content */}
      <div className="flex flex-1 flex-col">
        {activeTab === "locales" && (
          <LocalesPanel
            projectId={project.id}
            projectSlug={project.slug}
            sourceLocale={project.sourceLocale}
            totalKeys={totalKeys}
            locales={locales}
            isAdmin={isAdmin}
            onAddLocale={() => setAddLocaleOpen(true)}
            onAutoTranslate={
              canTranslate ? (localeId, mode) => setTranslateRequest({ localeId, mode }) : undefined
            }
          />
        )}

        {activeTab === "keys" && (
          <KeysPanel
            project={{ ...project, namespaces }}
            projectSlug={project.slug}
            keys={keys}
            isAdmin={isAdmin}
            onCreateKey={() => setCreateKeyOpen(true)}
            onOpenExport={() => setExportOpen(true)}
            onAutoTranslate={
              canTranslate ? (keyIds) => setTranslateRequest({ keyIds, mode: "open" }) : undefined
            }
          />
        )}

        {isAdmin && activeTab === "access" && (
          <div className="px-5 py-6 sm:px-7">
            <AccessPanel
              projectId={project.id}
              initialAccess={project.translatorAccess}
              translators={adminData.translators}
              initialMemberIds={adminData.memberIds}
            />
          </div>
        )}

        {isAdmin && activeTab === "api" && (
          <div className="px-5 py-6 sm:px-7">
            <ApiCiPanel
              projectId={project.id}
              projectSlug={project.slug}
              sourceLocale={project.sourceLocale}
              exampleTargetLocale={exampleTargetLocale}
              appUrl={adminData.appUrl}
              apiKeys={adminData.apiKeys}
            />
          </div>
        )}

        {isAdmin && activeTab === "settings" && (
          <div className="px-5 py-6 sm:px-7">
            <TranslationContextPanel
              projectId={project.id}
              initialContext={project.translationContext ?? ""}
            />
          </div>
        )}
      </div>

      {translateRequest && (
        <AutoTranslateModal
          projectId={project.id}
          providers={providers}
          locales={locales}
          request={translateRequest}
          onClose={() => setTranslateRequest(null)}
        />
      )}

      {/* Shared Project Modals */}
      {isAdmin && createKeyOpen && (
        <CreateKeyModal
          onClose={() => setCreateKeyOpen(false)}
          projects={[{ ...project, namespaces }]}
        />
      )}

      {isAdmin && addLocaleOpen && (
        <AddLocaleModal
          projectId={project.id}
          presets={availableLocalePresets}
          onClose={() => setAddLocaleOpen(false)}
        />
      )}

      {isAdmin && (
        <ImportModal
          open={importOpen}
          onClose={() => setImportOpen(false)}
          projectId={project.id}
          sourceLocale={project.sourceLocale}
          locales={locales}
          namespaces={namespaces}
        />
      )}

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        projectSlug={project.slug}
        sourceLocale={project.sourceLocale}
        locales={locales}
        namespaces={namespaces}
      />

      {isAdmin && (
        <DeleteProjectModal
          open={deleteOpen}
          onClose={() => setDeleteOpen(false)}
          projectId={project.id}
          projectName={project.name}
          projectSlug={project.slug}
        />
      )}
    </div>
  );
}
