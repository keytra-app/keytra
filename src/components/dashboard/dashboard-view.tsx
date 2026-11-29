"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { CreateProjectModal } from "@/components/dashboard/create-project-modal";
import { getInitials } from "@/components/dashboard/quick-actions-modal";
import { CreateKeyModal } from "@/components/keys/create-key-modal";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  ArrowUpRightIcon,
  GlobeIcon,
  KeyIcon,
  MoreHorizontalIcon,
  PlusIcon,
  SearchIcon,
  UsersIcon,
} from "@/components/ui/icons";
import { MiniSparkline, TickGauge } from "@/components/ui/metric-visuals";
import { ProgressBar } from "@/components/ui/progress-bar";
import { TabButton } from "@/components/ui/tab-button";
import { formatPercent } from "@/lib/format";
import type { DashboardProject } from "@/lib/projects/queries";

type DashboardTab = "all" | "attention";
type ProjectStatusKind = "complete" | "in_progress" | "outdated";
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
  complete: { label: "Complete", variant: "success" },
  in_progress: { label: "In progress", variant: "info" },
  outdated: { label: "Outdated", variant: "outdated" },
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

  const hasOutdated = outdatedSlots > 0;
  const hasMissing = missingSlots > 0;
  const needsAttention = hasOutdated || hasMissing;

  const status: ProjectStatusKind = hasOutdated
    ? "outdated"
    : hasMissing || (project.totalKeys > 0 && project.locales.length === 0)
      ? "in_progress"
      : "complete";

  const completion =
    totalSlots > 0
      ? Math.round((translatedSlots / totalSlots) * 100)
      : project.totalKeys === 0
        ? 100
        : 0;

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

function localePillTone(outdated: number, missing: number, total: number): string {
  if (outdated > 0) {
    return "border-[#F4DF9E] bg-[#FEF9E8] text-[#8A5800] hover:border-[#E7C666] hover:bg-[#FEF5DC]";
  }
  if (total > 0 && missing === 0) {
    return "border-[#C6EAD3] bg-[#F1FBF4] text-[#1B7A43] hover:border-[#9ADCB3] hover:bg-[#E6F6EC]";
  }
  return "border-[#E4E4EA] bg-[#F7F7FA] text-[#52525B] hover:border-[#CFCFD8] hover:bg-[#EFEFF4] hover:text-[#141416]";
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
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function onMouseDown(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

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

    const translatedPct = totalSlots > 0 ? Math.round((translatedSlots / totalSlots) * 100) : 0;
    const outdatedPct = totalSlots > 0 ? Math.round((outdatedSlots / totalSlots) * 100) : 0;
    const overallHealth =
      totalSlots > 0
        ? Math.round((translatedSlots / totalSlots) * 100)
        : projects.length > 0 && totalKeys === 0
          ? 100
          : 0;

    const keysSpark =
      enriched.length >= 2
        ? enriched.map((item) => item.project.totalKeys)
        : enriched.length === 1 && enriched[0].project.locales.length >= 2
          ? enriched[0].project.locales.map((l) => l.total)
          : enriched.length === 1
            ? [enriched[0].project.totalKeys]
            : [];

    const translatedSpark =
      enriched.length >= 2
        ? enriched.map((item) => item.translatedSlots)
        : enriched.length === 1 && enriched[0].project.locales.length >= 2
          ? enriched[0].project.locales.map((l) => l.translated)
          : totalSlots > 0
            ? [translatedSlots]
            : [];

    return {
      totalKeys,
      translatedSlots,
      translatedPct,
      outdatedSlots,
      outdatedPct,
      overallHealth,
      keysSpark,
      translatedSpark,
    };
  }, [enriched, projects.length]);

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
      switch (sortBy) {
        case "health_asc":
          return a.completion - b.completion || a.project.name.localeCompare(b.project.name);
        case "health_desc":
          return b.completion - a.completion || a.project.name.localeCompare(b.project.name);
        case "keys_desc":
          return (
            b.project.totalKeys - a.project.totalKeys ||
            a.project.name.localeCompare(b.project.name)
          );
        case "name":
        default:
          return a.project.name.localeCompare(b.project.name);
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
            All Projects
          </TabButton>
          <TabButton
            active={activeTab === "attention"}
            onClick={() => setActiveTab("attention")}
            count={attentionCount}
          >
            Needs Attention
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
                <span>New Key</span>
              </Button>
              <Button variant="primary" size="sm" onClick={() => setCreateProjectOpen(true)}>
                <PlusIcon className="h-3.5 w-3.5" />
                <span>New Project</span>
              </Button>
            </>
          )}

          <div ref={menuRef} className="relative">
            <Button
              variant="secondary"
              size="sm"
              aria-label="Weitere Aktionen"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="px-2"
            >
              <MoreHorizontalIcon className="h-4 w-4 text-[#52525B]" />
            </Button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 z-30 mt-1.5 w-48 overflow-hidden rounded-xl border border-[#E8E8EC] bg-white p-1 shadow-[var(--shadow-floating)]"
              >
                {isAdmin && (
                  <Link
                    href="/settings/users"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[#141416] transition-colors hover:bg-[#F4F4F6]"
                  >
                    <UsersIcon className="h-3.5 w-3.5 text-[#52525B]" />
                    <span>Members & Invites</span>
                  </Link>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    router.refresh();
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#141416] transition-colors hover:bg-[#F4F4F6] cursor-pointer"
                >
                  <span>Ansicht aktualisieren</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* 4-Column KPI Strip */}
      <section
        aria-label="Kennzahlen"
        className="grid grid-cols-2 border-b border-[#ECECF0] bg-[#FAFAFC] sm:grid-cols-4 sm:divide-x sm:divide-[#ECECF0]"
      >
        <div className="flex flex-col justify-between gap-3 border-r border-b border-[#ECECF0] px-5 py-4 sm:border-r-0 sm:border-b-0 sm:px-7 sm:py-5">
          <span className="text-xs font-medium text-[#71717A]">Total keys</span>
          <div className="flex items-end justify-between gap-3">
            <span className="text-2xl font-semibold tracking-tight text-[#141416] tabular-nums">
              {kpis.totalKeys.toLocaleString("de-DE")}
            </span>
            <MiniSparkline data={kpis.keysSpark} width={76} height={22} showEndDot />
          </div>
        </div>

        <div className="flex flex-col justify-between gap-3 border-b border-[#ECECF0] px-5 py-4 sm:border-b-0 sm:px-7 sm:py-5">
          <span className="text-xs font-medium text-[#71717A]">Translated</span>
          <div className="flex items-end justify-between gap-3">
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-semibold tracking-tight text-[#141416] tabular-nums">
                {kpis.translatedSlots.toLocaleString("de-DE")}
              </span>
              <span className="text-xs font-medium text-[#8E8E98] tabular-nums">
                {kpis.translatedPct}%
              </span>
            </div>
            <MiniSparkline
              data={kpis.translatedSpark}
              width={76}
              height={22}
              color="#1B7A43"
              showEndDot
            />
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2.5 border-r border-[#ECECF0] px-5 py-4 sm:border-r-0 sm:px-7 sm:py-5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-[#71717A]">Outdated</span>
            <span className="text-xs font-medium text-[#8E8E98] tabular-nums">
              {kpis.outdatedPct}%
            </span>
          </div>
          <div className="space-y-2">
            <span className="block text-2xl font-semibold tracking-tight text-[#141416] tabular-nums">
              {kpis.outdatedSlots.toLocaleString("de-DE")}
            </span>
            <TickGauge value={kpis.outdatedPct} ticks={32} height={11} showPointer={false} />
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2.5 px-5 py-4 sm:px-7 sm:py-5">
          <span className="text-xs font-medium text-[#71717A]">Overall health</span>
          <div className="space-y-1.5">
            <span className="block text-2xl font-semibold tracking-tight text-[#141416] tabular-nums">
              {kpis.overallHealth}%
            </span>
            <TickGauge value={kpis.overallHealth} ticks={32} height={11} showPointer />
          </div>
        </div>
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
            placeholder="Search projects, slugs or locales …"
            className="h-8 w-full rounded-lg border border-[#E4E4EA] bg-white pr-3 pl-8 text-xs text-[#141416] placeholder:text-[#8E8E98] outline-none transition-[border-color,box-shadow] focus:border-[#141416] focus:ring-2 focus:ring-[#141416]/8"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Nach Status filtern"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="h-8 rounded-lg border border-[#E4E4EA] bg-white px-2.5 text-xs font-medium text-[#52525B] outline-none transition-colors hover:border-[#D4D4DC] hover:text-[#141416] focus:border-[#141416] cursor-pointer"
          >
            <option value="all">Status: All</option>
            <option value="complete">Complete</option>
            <option value="in_progress">In progress</option>
            <option value="outdated">Outdated</option>
          </select>

          <select
            aria-label="Projekte sortieren"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="h-8 rounded-lg border border-[#E4E4EA] bg-white px-2.5 text-xs font-medium text-[#52525B] outline-none transition-colors hover:border-[#D4D4DC] hover:text-[#141416] focus:border-[#141416] cursor-pointer"
          >
            <option value="name">Sort: Name (A–Z)</option>
            <option value="health_asc">Sort: Progress (low first)</option>
            <option value="health_desc">Sort: Progress (high first)</option>
            <option value="keys_desc">Sort: Most keys</option>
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
              Reset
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
                <span>New Project</span>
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
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#ECECF0] bg-[#FAFAFC]/60 text-[11px] font-medium tracking-[0.04em] text-[#8E8E98] uppercase">
                  <th className="py-2.5 pr-4 pl-5 font-medium sm:pl-7">Project</th>
                  <th className="px-4 py-2.5 font-medium">Source</th>
                  <th className="px-4 py-2.5 font-medium">Locales</th>
                  <th className="px-4 py-2.5 text-right font-medium">Keys</th>
                  <th className="px-4 py-2.5 font-medium">Progress</th>
                  <th className="py-2.5 pr-5 pl-4 text-right font-medium sm:pr-7">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFF3]">
                {visibleProjects.map((item) => {
                  const { project } = item;
                  const statusMeta = STATUS_META[item.status];

                  return (
                    <tr key={project.id} className="group transition-colors hover:bg-[#FAFAFC]">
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
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium transition-colors ${localePillTone(
                                  locale.outdated,
                                  locale.missing,
                                  locale.total,
                                )}`}
                              >
                                <span>{locale.code}</span>
                                <span className="opacity-75 tabular-nums">
                                  {formatPercent(locale.percentage)}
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
                      <td className="w-40 px-4 py-3.5">
                        {project.locales.length === 0 ? (
                          <span className="text-xs text-[#8E8E98]">—</span>
                        ) : (
                          <div className="flex items-center gap-2.5">
                            <ProgressBar
                              translated={item.translatedSlots}
                              outdated={item.outdatedSlots}
                              total={item.totalSlots}
                              className="flex h-1.5 w-20 shrink-0 bg-[#ECECF0]"
                            />
                            <span className="font-mono text-xs font-medium text-[#52525B] tabular-nums">
                              {item.completion}%
                            </span>
                          </div>
                        )}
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
