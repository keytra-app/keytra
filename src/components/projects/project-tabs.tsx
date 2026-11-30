"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { HistoryPanel } from "@/components/history/history-panel";
import { CreateKeyModal } from "@/components/keys/create-key-modal";
import { AccessPanel } from "@/components/projects/access-panel";
import { AddLocaleModal } from "@/components/projects/add-locale-modal";
import { ApiCiPanel } from "@/components/projects/api-ci-panel";
import { DeleteProjectModal } from "@/components/projects/danger-panel";
import { ExportModal } from "@/components/projects/export-modal";
import { ImportModal } from "@/components/projects/import-modal";
import { KeysPanel } from "@/components/projects/keys-panel";
import { LocalesPanel } from "@/components/projects/locales-panel";
import { OnboardingChecklist } from "@/components/projects/onboarding-checklist";
import { ProjectSettingsPanel } from "@/components/projects/project-settings-panel";
import {
  AutoTranslateModal,
  type AutoTranslateRequest,
} from "@/components/translation/auto-translate-modal";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChevronRightIcon, DownloadIcon, PlusIcon, UploadIcon } from "@/components/ui/icons";
import { TickGauge } from "@/components/ui/metric-visuals";
import { formatPercent } from "@/lib/format";
import { COMMON_LOCALES } from "@/lib/i18n/locales";
import type { ProjectDetail } from "@/lib/projects/queries";
import { sumProgress } from "@/lib/projects/totals";

type TabKey = "locales" | "keys" | "history" | "access" | "api" | "settings";

export function ProjectTabs({
  detail,
  initialTab = "locales",
}: {
  detail: ProjectDetail;
  initialTab?: "locales" | "history";
}) {
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  const [createKeyOpen, setCreateKeyOpen] = useState(false);
  const [addLocaleOpen, setAddLocaleOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [translateRequest, setTranslateRequest] = useState<AutoTranslateRequest | null>(null);

  const { project, totalKeys, locales, namespaces, keys, adminData, providers } = detail;
  const canTranslate = providers.length > 0 && locales.length > 0;
  const isAdmin = adminData !== null;

  const tabs: { key: TabKey; label: string; count?: number }[] = [
    { key: "locales", label: "Languages", count: locales.length },
    { key: "keys", label: "Keys", count: totalKeys },
    { key: "history", label: "History" },
    ...(isAdmin
      ? [
          { key: "access" as const, label: "Access" },
          { key: "api" as const, label: "API & CI/CD", count: adminData.apiKeys.length },
          { key: "settings" as const, label: "Settings" },
        ]
      : []),
  ];

  const kpis = useMemo(() => {
    const totals = sumProgress(locales);
    return {
      translated: totals.translated,
      outdated: totals.outdated,
      missing: totals.missing,
      translatedPct: totals.pct(totals.translated),
      outdatedPct: totals.pct(totals.outdated),
      missingPct: totals.pct(totals.missing),
      completionPct: totals.pct(totals.translated),
    };
  }, [locales]);

  const availableLocalePresets = useMemo(() => {
    const existingCodes = new Set(
      [project.sourceLocale, ...locales.map((l) => l.code)].map((code) => code.toLowerCase()),
    );
    return COMMON_LOCALES.filter((l) => !existingCodes.has(l.code.toLowerCase()));
  }, [locales, project.sourceLocale]);

  const exampleTargetLocale = locales[0]?.code ?? (project.sourceLocale === "de" ? "en" : "de");

  return (
    <div className="flex flex-1 flex-col">
      {/* Compact Project Identity Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4 pb-2 sm:px-7">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar
            src={project.avatarUrl}
            name={project.name}
            color={project.avatarColor}
            className="h-8 w-8 rounded-lg text-[11px]"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/"
                className="text-xs font-medium text-[#8E8E98] transition-colors hover:text-[#141416]"
              >
                Projects
              </Link>
              <ChevronRightIcon className="h-3 w-3 text-[#C4C4CE]" />
              <h1 className="truncate text-[15px] font-semibold tracking-tight text-[#141416]">
                {project.name}
              </h1>
              <Badge mono>{project.slug}</Badge>
              <span className="inline-flex items-center gap-1 rounded-md border border-[#ECECF0] bg-[#FAFAFC] px-2 py-0.5 text-[11px] text-[#71717A]">
                Source:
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
          <div role="tablist" aria-label="Project sections" className="flex items-center gap-5">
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
        </div>

        <div className="flex flex-wrap items-center gap-2 py-2">
          {isAdmin && (activeTab === "locales" || activeTab === "keys") && (
            <Button
              variant="primary"
              size="sm"
              onClick={() =>
                activeTab === "locales" ? setAddLocaleOpen(true) : setCreateKeyOpen(true)
              }
            >
              <PlusIcon className="h-3.5 w-3.5" />
              <span>{activeTab === "locales" ? "Add language" : "New key"}</span>
            </Button>
          )}

          {isAdmin && (
            <Button variant="secondary" size="sm" onClick={() => setImportOpen(true)}>
              <UploadIcon className="h-3.5 w-3.5 text-[#52525B]" />
              <span>Import</span>
            </Button>
          )}

          <Button variant="secondary" size="sm" onClick={() => setExportOpen(true)}>
            <DownloadIcon className="h-3.5 w-3.5 text-[#52525B]" />
            <span>Export</span>
          </Button>
        </div>
      </header>

      {/* 5-Column Project KPI Strip */}
      <section
        aria-label="Project metrics"
        className="grid grid-cols-2 border-b border-[#ECECF0] bg-[#FAFAFC] sm:grid-cols-5 sm:divide-x sm:divide-[#ECECF0]"
      >
        <div className="flex flex-col justify-between gap-2 border-r border-b border-[#ECECF0] px-5 py-4 sm:border-r-0 sm:border-b-0 sm:px-6 sm:py-4.5">
          <span className="text-xs font-medium text-[#71717A]">Total keys</span>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight text-[#141416] tabular-nums">
              {totalKeys.toLocaleString("en-US")}
            </span>
            <span className="font-mono text-[11px] text-[#8E8E98]">{namespaces.length} ns</span>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2 border-b border-[#ECECF0] px-5 py-4 sm:border-b-0 sm:px-6 sm:py-4.5">
          <span className="text-xs font-medium text-[#71717A]">Translated</span>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight text-[#141416] tabular-nums">
              {kpis.translated.toLocaleString("en-US")}
            </span>
            <span className="text-xs font-medium text-[#1B7A43] tabular-nums">
              {formatPercent(kpis.translatedPct)}
            </span>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2 border-r border-b border-[#ECECF0] px-5 py-4 sm:border-r-0 sm:border-b-0 sm:px-6 sm:py-4.5">
          <span className="text-xs font-medium text-[#71717A]">Outdated</span>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight text-[#141416] tabular-nums">
              {kpis.outdated.toLocaleString("en-US")}
            </span>
            <span className="text-xs font-medium text-[#9A6300] tabular-nums">
              {formatPercent(kpis.outdatedPct)}
            </span>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2 border-b border-[#ECECF0] px-5 py-4 sm:border-b-0 sm:px-6 sm:py-4.5">
          <span className="text-xs font-medium text-[#71717A]">Missing</span>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight text-[#141416] tabular-nums">
              {kpis.missing.toLocaleString("en-US")}
            </span>
            <span className="text-xs font-medium text-[#8E8E98] tabular-nums">
              {formatPercent(kpis.missingPct)}
            </span>
          </div>
        </div>

        <div className="col-span-2 flex flex-col justify-between gap-2 px-5 py-4 sm:col-span-1 sm:px-6 sm:py-4.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-[#71717A]">Progress</span>
            <span className="font-mono text-xs font-semibold text-[#141416] tabular-nums">
              {formatPercent(kpis.completionPct)}
            </span>
          </div>
          <TickGauge value={kpis.completionPct ?? 0} ticks={28} height={12} showPointer />
        </div>
      </section>

      {isAdmin && (
        <OnboardingChecklist
          hasLocales={locales.length > 0}
          hasKeys={totalKeys > 0}
          hasProvider={providers.length > 0}
          onAddLocale={() => setAddLocaleOpen(true)}
          onImport={() => setImportOpen(true)}
          onCreateKey={() => setCreateKeyOpen(true)}
          onOpenApi={() => setActiveTab("api")}
        />
      )}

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
            keys={keys}
            isAdmin={isAdmin}
            onCreateKey={() => setCreateKeyOpen(true)}
            onAutoTranslate={
              canTranslate ? (keyIds) => setTranslateRequest({ keyIds, mode: "open" }) : undefined
            }
          />
        )}

        {activeTab === "history" && (
          <HistoryPanel
            projectSlug={project.slug}
            namespaces={namespaces}
            locales={locales}
            isAdmin={isAdmin}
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
            <ProjectSettingsPanel
              projectId={project.id}
              projectSlug={project.slug}
              initial={{
                name: project.name,
                description: project.description ?? "",
                translationContext: project.translationContext ?? "",
                webhookUrl: project.webhookUrl ?? "",
              }}
              avatarUrl={project.avatarUrl}
              avatarColor={project.avatarColor}
              onDelete={() => setDeleteOpen(true)}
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
