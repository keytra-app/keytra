"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useMemo, useState } from "react";
import { CreateProjectModal } from "@/components/dashboard/create-project-modal";
import { getInitials } from "@/components/dashboard/quick-actions-modal";
import { CreateKeyModal } from "@/components/keys/create-key-modal";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ArrowUpRightIcon, GlobeIcon, KeyIcon, PlusIcon, SearchIcon } from "@/components/ui/icons";
import { TickGauge } from "@/components/ui/metric-visuals";
import { ProgressBar } from "@/components/ui/progress-bar";
import { TabButton } from "@/components/ui/tab-button";
import { formatPercent, formatRelativeTime } from "@/lib/format";
import { formatPercentage } from "@/lib/i18n/locales";
import type { LocaleProgress } from "@/lib/projects/progress";
import type { DashboardProject } from "@/lib/projects/queries";

type DashboardTab = "all" | "attention";
type ProjectStatusKind = "complete" | "in_progress" | "outdated" | "empty";
type StatusFilter = "all" | ProjectStatusKind;
type SortOption = "name" | "health_asc" | "health_desc" | "keys_desc";

type EnrichedProject = {
  project: DashboardProject;
  translatedSlots: number;
  outdatedSlots: number;
  missingSlots: number;
  totalSlots: number;
  completion: number;
  needsAttention: boolean;
  status: ProjectStatusKind;
};

const STATUS_META: Record<ProjectStatusKind, { label: string; variant: BadgeVariant }> = {
  complete: { label: "Vollständig", variant: "success" },
  in_progress: { label: "In Arbeit", variant: "info" },
  outdated: { label: "Veraltet", variant: "outdated" },
  empty: { label: "Leer", variant: "neutral" },
};

function enrichProject(project: DashboardProject): EnrichedProject {
  let translatedSlots = 0;
  let outdatedSlots = 0;
  let missingSlots = 0;
  let totalSlots = 0;

  for (const locale of project.locales) {
    translatedSlots += locale.translated;
    outdatedSlots += locale.outdated;
    missingSlots += locale.missing;
    totalSlots += locale.total;
  }

  const isEmpty = project.totalKeys === 0;
  const hasOutdated = outdatedSlots > 0;
  const hasMissing = missingSlots > 0;
  const needsAttention = hasOutdated || hasMissing;

  const status: ProjectStatusKind = isEmpty
    ? "empty"
    : hasOutdated
      ? "outdated"
      : hasMissing || project.locales.length === 0
        ? "in_progress"
        : "complete";

  const completion = formatPercentage(translatedSlots, totalSlots);

  return {
    project,
    translatedSlots,
    outdatedSlots,
    missingSlots,
    totalSlots,
    completion,
    needsAttention,
    status,
  };
}

function localePillTone({ translated, outdated, missing, total }: LocaleProgress): string {
  if (outdated > 0) {
    return "border-[#F4DF9E] bg-[#FEF9E8] text-[#8A5800] hover:border-[#E7C666] hover:bg-[#FEF5DC]";
  }
  if (total > 0 && missing === 0) {
    return "border-[#C6EAD3] bg-[#F1FBF4] text-[#1B7A43] hover:border-[#9ADCB3] hover:bg-[#E6F6EC]";
  }
  if (translated === 0) {
    return "border-[#E4E4EA] bg-[#F7F7FA] text-[#52525B] hover:border-[#CFCFD8] hover:bg-[#EFEFF4] hover:text-[#141416]";
  }
  return "border-[#CFE0FB] bg-[#F3F8FE] text-[#1D63D6] hover:border-[#A9C8F8] hover:bg-[#E7F1FE]";
}

function KpiCard({
  label,
  value,
  percent,
  children,
}: {
  label: string;
  value: string;
  percent?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 border-[#ECECF0] px-5 py-4 sm:px-7 sm:py-5">
      <span className="text-xs font-medium text-[#71717A]">{label}</span>
      <div className="inline-flex items-baseline gap-2">
        <span className="text-2xl font-semibold tracking-tight text-[#141416] tabular-nums">
          {value}
        </span>
        {percent && (
          <span className="text-xs font-medium text-[#8E8E98] tabular-nums">{percent}</span>
        )}
      </div>
      <div className="flex h-4 items-end text-[11px] text-[#8E8E98]">{children}</div>
    </div>
  );
}

export function DashboardView({
  projects,
  isAdmin,
}: {
  projects: DashboardProject[];
  isAdmin: boolean;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<DashboardTab>("all");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("name");
  const [createProjectOpen, setCreateProjectOpen] = useState(false);
  const [createKeyOpen, setCreateKeyOpen] = useState(false);
  const [nowMs] = useState(() => Date.now());

  const enriched = useMemo(() => projects.map(enrichProject), [projects]);

  const attentionCount = useMemo(
    () => enriched.filter((item) => item.needsAttention).length,
    [enriched],
  );

  const kpis = useMemo(() => {
    const totalKeys = enriched.reduce((sum, item) => sum + item.project.totalKeys, 0);
    const totalSlots = enriched.reduce((sum, item) => sum + item.totalSlots, 0);
    const translatedSlots = enriched.reduce((sum, item) => sum + item.translatedSlots, 0);
    const outdatedSlots = enriched.reduce((sum, item) => sum + item.outdatedSlots, 0);

    // null while there is nothing to translate: shown as "—", not 0% or 100%.
    const percentOfSlots = (n: number) => (totalSlots > 0 ? formatPercentage(n, totalSlots) : null);

    return {
      totalKeys,
      totalSlots,
      translatedSlots,
      translatedPct: percentOfSlots(translatedSlots),
      outdatedSlots,
      outdatedPct: percentOfSlots(outdatedSlots),
    };
  }, [enriched]);

  const visibleProjects = useMemo(() => {
    const q = query.trim().toLowerCase();

    const filtered = enriched.filter((item) => {
      if (activeTab === "attention" && !item.needsAttention) return false;
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (!q) return true;

      const { project } = item;
      return (
        project.name.toLowerCase().includes(q) ||
        project.slug.toLowerCase().includes(q) ||
        project.sourceLocale.toLowerCase().includes(q) ||
        project.locales.some(
          (l) => l.code.toLowerCase().includes(q) || l.name.toLowerCase().includes(q),
        )
      );
    });

    return [...filtered].sort((a, b) => {
      const byName = a.project.name.localeCompare(b.project.name);
      // Empty projects have no progress, so they go last in both directions.
      const emptyLast = Number(a.status === "empty") - Number(b.status === "empty");
      switch (sortBy) {
        case "health_asc":
          return emptyLast || a.completion - b.completion || byName;
        case "health_desc":
          return emptyLast || b.completion - a.completion || byName;
        case "keys_desc":
          return b.project.totalKeys - a.project.totalKeys || byName;
        case "name":
        default:
          return byName;
      }
    });
  }, [activeTab, enriched, query, sortBy, statusFilter]);

  const hasActiveFilters = query.trim().length > 0 || statusFilter !== "all";

  return (
    <div className="flex flex-1 flex-col">
      {/* Panel Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECECF0] px-5 sm:px-7">
        <div role="tablist" aria-label="Projektansichten" className="flex items-center gap-5">
          <TabButton
            active={activeTab === "all"}
            onClick={() => setActiveTab("all")}
            count={projects.length}
          >
            Alle Projekte
          </TabButton>
          <TabButton
            active={activeTab === "attention"}
            onClick={() => setActiveTab("attention")}
            count={attentionCount}
          >
            Handlungsbedarf
          </TabButton>
        </div>

        <div className="flex items-center gap-2 py-2.5">
          {isAdmin && (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setCreateKeyOpen(true)}
                disabled={projects.length === 0}
              >
                <KeyIcon className="h-3.5 w-3.5 text-[#52525B]" />
                <span>Neuer Key</span>
              </Button>
              <Button variant="primary" size="sm" onClick={() => setCreateProjectOpen(true)}>
                <PlusIcon className="h-3.5 w-3.5" />
                <span>Neues Projekt</span>
              </Button>
            </>
          )}
        </div>
      </header>

      {/* 4-Column KPI Strip */}
      <section
        aria-label="Kennzahlen"
        className="grid grid-cols-2 border-b border-[#ECECF0] bg-[#FAFAFC] sm:grid-cols-4 sm:divide-x sm:divide-[#ECECF0] max-sm:[&>*:nth-child(-n+2)]:border-b max-sm:[&>*:nth-child(odd)]:border-r"
      >
        <KpiCard label="Keys gesamt" value={kpis.totalKeys.toLocaleString("de-DE")}>
          <span className="truncate">
            in {projects.length} {projects.length === 1 ? "Projekt" : "Projekten"}
          </span>
        </KpiCard>
        <KpiCard
          label="Übersetzt"
          value={`${kpis.translatedSlots.toLocaleString("de-DE")} / ${kpis.totalSlots.toLocaleString("de-DE")}`}
          percent={formatPercent(kpis.translatedPct)}
        >
          <span className="truncate" title="Übersetzungs-Slots über alle Zielsprachen">
            Slots über alle Zielsprachen
          </span>
        </KpiCard>
        <KpiCard
          label="Veraltet"
          value={kpis.outdatedSlots.toLocaleString("de-DE")}
          percent={formatPercent(kpis.outdatedPct)}
        >
          <TickGauge value={kpis.outdatedPct ?? 0} ticks={32} height={11} showPointer={false} />
        </KpiCard>
        <KpiCard label="Gesamtfortschritt" value={formatPercent(kpis.translatedPct)}>
          <TickGauge value={kpis.translatedPct ?? 0} ticks={32} height={11} showPointer={false} />
        </KpiCard>
      </section>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#ECECF0] px-5 py-3 sm:px-7">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#8E8E98]" />
          <input
            type="search"
            aria-label="Projekte durchsuchen"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Projekte, Slugs oder Sprachen durchsuchen …"
            className="h-8 w-full rounded-lg border border-[#E4E4EA] bg-white pr-3 pl-8 text-xs text-[#141416] placeholder:text-[#8E8E98] outline-none transition-[border-color,box-shadow] focus:border-[#141416] focus:ring-2 focus:ring-[#141416]/8"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Nach Status filtern"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="h-8 rounded-lg border border-[#E4E4EA] bg-white px-3 text-xs font-medium text-[#52525B] outline-none transition-colors hover:border-[#D4D4DC] hover:text-[#141416] focus:border-[#141416] cursor-pointer"
          >
            <option value="all">Status: Alle</option>
            <option value="complete">Vollständig</option>
            <option value="in_progress">In Arbeit</option>
            <option value="outdated">Veraltet</option>
            <option value="empty">Leer</option>
          </select>

          <select
            aria-label="Projekte sortieren"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="h-8 rounded-lg border border-[#E4E4EA] bg-white px-3 text-xs font-medium text-[#52525B] outline-none transition-colors hover:border-[#D4D4DC] hover:text-[#141416] focus:border-[#141416] cursor-pointer"
          >
            <option value="name">Sortierung: Name (A–Z)</option>
            <option value="health_asc">Sortierung: Fortschritt (aufsteigend)</option>
            <option value="health_desc">Sortierung: Fortschritt (absteigend)</option>
            <option value="keys_desc">Sortierung: Meiste Keys</option>
          </select>

          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setQuery("");
                setStatusFilter("all");
              }}
            >
              Zurücksetzen
            </Button>
          )}
        </div>
      </div>

      {/* Projects Table / Empty States */}
      <div className="flex-1">
        {projects.length === 0 ? (
          <EmptyState
            icon={<GlobeIcon className="h-4.5 w-4.5" />}
            title="Keine Projekte vorhanden"
            description={
              isAdmin
                ? "Erstelle dein erstes Projekt, füge Zielsprachen hinzu und synchronisiere deine JSON-Dateien per API."
                : "Bitte einen Administrator darum, dir Zugriff auf ein Projekt zu geben."
            }
          >
            {isAdmin && (
              <Button
                variant="primary"
                size="sm"
                className="mt-1"
                onClick={() => setCreateProjectOpen(true)}
              >
                <PlusIcon className="h-3.5 w-3.5" />
                <span>Neues Projekt</span>
              </Button>
            )}
          </EmptyState>
        ) : visibleProjects.length === 0 ? (
          <EmptyState
            icon={<SearchIcon className="h-4.5 w-4.5" />}
            title={
              activeTab === "attention" && !hasActiveFilters
                ? "Alles auf dem neuesten Stand"
                : "Keine Projekte gefunden"
            }
            description={
              activeTab === "attention" && !hasActiveFilters
                ? "Keines deiner Projekte hat fehlende oder veraltete Übersetzungen."
                : "Passe deine Suche oder Filterkriterien an."
            }
          >
            {(hasActiveFilters || activeTab === "attention") && (
              <Button
                variant="secondary"
                size="xs"
                onClick={() => {
                  setActiveTab("all");
                  setQuery("");
                  setStatusFilter("all");
                }}
              >
                Alle Projekte anzeigen
              </Button>
            )}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#ECECF0] bg-[#FAFAFC]/60 text-[11px] font-medium tracking-[0.04em] text-[#8E8E98] uppercase">
                  <th className="w-[24%] py-2.5 pr-4 pl-5 font-medium sm:pl-7">Projekt</th>
                  <th className="px-4 py-2.5 font-medium">Quelle</th>
                  <th className="w-[28%] px-4 py-2.5 font-medium">Sprachen</th>
                  <th className="px-4 py-2.5 text-right font-medium">Keys</th>
                  <th className="w-[20%] px-4 py-2.5 font-medium">Fortschritt</th>
                  <th className="px-4 py-2.5 font-medium whitespace-nowrap">Aktualisiert</th>
                  <th className="py-2.5 pr-5 pl-4 text-right font-medium sm:pr-7">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFF3]">
                {visibleProjects.map((item) => {
                  const { project } = item;
                  const statusMeta = STATUS_META[item.status];

                  return (
                    <tr
                      key={project.id}
                      onClick={(e) => {
                        // Links inside the row keep their own target.
                        if ((e.target as HTMLElement).closest("a")) return;
                        const href = `/projects/${project.slug}`;
                        if (e.metaKey || e.ctrlKey) window.open(href, "_blank");
                        else router.push(href);
                      }}
                      className="group cursor-pointer transition-colors hover:bg-[#FAFAFC]"
                    >
                      {/* PROJECT */}
                      <td className="py-3.5 pr-4 pl-5 sm:pl-7">
                        <Link
                          href={`/projects/${project.slug}`}
                          className="flex items-center gap-3"
                        >
                          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EFEFF3] text-[11px] font-semibold tracking-tight text-[#141416] transition-colors group-hover:bg-[#E4E4EB]">
                            {getInitials(project.name)}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-[13px] font-medium text-[#141416] group-hover:underline group-hover:decoration-[#D4D4DC] group-hover:underline-offset-4">
                                {project.name}
                              </span>
                              <ArrowUpRightIcon className="h-3 w-3 shrink-0 text-[#8E8E98] opacity-0 transition-opacity group-hover:opacity-100" />
                            </div>
                            <p className="truncate font-mono text-[11px] text-[#8E8E98]">
                              {project.slug}
                            </p>
                          </div>
                        </Link>
                      </td>

                      {/* SOURCE */}
                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center rounded-md bg-[#F0F0F4] px-2 py-0.5 font-mono text-[11px] font-medium text-[#52525B]">
                          {project.sourceLocale}
                        </span>
                      </td>

                      {/* LOCALES */}
                      <td className="px-4 py-3.5">
                        {project.locales.length === 0 ? (
                          <Link
                            href={`/projects/${project.slug}`}
                            className="text-xs text-[#8E8E98] transition-colors hover:text-[#141416]"
                          >
                            Noch keine Sprachen
                          </Link>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {project.locales.slice(0, 5).map((locale) => (
                              <Link
                                key={locale.id}
                                href={`/projects/${project.slug}/translate/${encodeURIComponent(locale.code)}`}
                                title={`${locale.name}: ${locale.translated}/${locale.total} übersetzt (${locale.outdated} veraltet)`}
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium transition-colors ${localePillTone(locale)}`}
                              >
                                <span>{locale.code}</span>
                                <span className="opacity-75 tabular-nums">
                                  {formatPercent(locale.total > 0 ? locale.percentage : null)}
                                </span>
                              </Link>
                            ))}
                            {project.locales.length > 5 && (
                              <Link
                                href={`/projects/${project.slug}`}
                                className="inline-flex items-center rounded-md bg-[#F4F4F6] px-1.5 py-0.5 text-[11px] font-medium text-[#71717A] hover:text-[#141416]"
                              >
                                +{project.locales.length - 5}
                              </Link>
                            )}
                          </div>
                        )}
                      </td>

                      {/* KEYS */}
                      <td className="px-4 py-3.5 text-right font-mono text-xs text-[#52525B] tabular-nums">
                        {project.totalKeys.toLocaleString("de-DE")}
                      </td>

                      {/* PROGRESS */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <ProgressBar
                            translated={item.translatedSlots}
                            outdated={item.outdatedSlots}
                            total={item.totalSlots}
                            className="flex h-1.5 max-w-48 min-w-20 flex-1 bg-[#ECECF0]"
                          />
                          <span className="w-9 font-mono text-xs font-medium text-[#52525B] tabular-nums">
                            {formatPercent(item.totalSlots > 0 ? item.completion : null)}
                          </span>
                        </div>
                      </td>

                      {/* UPDATED */}
                      <td
                        suppressHydrationWarning
                        className="px-4 py-3.5 text-xs whitespace-nowrap text-[#71717A] tabular-nums"
                      >
                        {formatRelativeTime(project.updatedAt, nowMs)}
                      </td>

                      {/* STATUS */}
                      <td className="py-3.5 pr-5 pl-4 text-right sm:pr-7">
                        <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modals */}
      {isAdmin && (
        <CreateProjectModal open={createProjectOpen} onClose={() => setCreateProjectOpen(false)} />
      )}
      {isAdmin && createKeyOpen && projects.length > 0 && (
        <CreateKeyModal
          onClose={() => setCreateKeyOpen(false)}
          projects={projects}
          selectableProject
        />
      )}
    </div>
  );
}
