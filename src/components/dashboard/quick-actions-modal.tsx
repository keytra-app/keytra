"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  CornerDownLeftIcon,
  GlobeIcon,
  KeyIcon,
  LayoutGridIcon,
  PlusIcon,
  SearchIcon,
  UsersIcon,
} from "@/components/ui/icons";
import { formatPercent } from "@/lib/format";

export type SidebarLocale = {
  id: string;
  code: string;
  name: string;
  percentage: number;
};

export type SidebarProject = {
  id: string;
  name: string;
  slug: string;
  sourceLocale: string;
  totalKeys: number;
  namespaces: string[];
  locales: SidebarLocale[];
};

type CommandGroup = "Aktionen" | "Navigation" | "Projekte" | "Zielsprachen";

type CommandItem = {
  id: string;
  group: CommandGroup;
  label: string;
  subtitle?: string;
  monoBadge?: string;
  meta?: string;
  searchText: string;
  icon: ReactNode;
  onSelect: () => void;
};

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "K";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const GROUP_ORDER: CommandGroup[] = ["Aktionen", "Projekte", "Zielsprachen", "Navigation"];

/** Mount only while open so search state starts fresh on every open. */
export function QuickActionsModal({
  onClose,
  projects,
  isAdmin,
  onCreateProject,
  onCreateKey,
}: {
  onClose: () => void;
  projects: SidebarProject[];
  isAdmin: boolean;
  onCreateProject: () => void;
  onCreateKey: () => void;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    inputRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const allItems = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [];

    if (isAdmin) {
      items.push({
        id: "action-new-project",
        group: "Aktionen",
        label: "+ Neues Projekt",
        subtitle: "Neues Übersetzungsprojekt anlegen",
        searchText: "neues projekt erstellen anlegen create project",
        icon: <PlusIcon className="h-4 w-4 text-[#141416]" />,
        onSelect: () => {
          onClose();
          onCreateProject();
        },
      });

      if (projects.length > 0) {
        items.push({
          id: "action-new-key",
          group: "Aktionen",
          label: "+ Neuer Key",
          subtitle: "Übersetzungs-Key direkt anlegen",
          searchText: "neuer key erstellen hinzufügen create key translation",
          icon: <KeyIcon className="h-4 w-4 text-[#141416]" />,
          onSelect: () => {
            onClose();
            onCreateKey();
          },
        });
      }
    }

    for (const project of projects) {
      items.push({
        id: `project-${project.id}`,
        group: "Projekte",
        label: project.name,
        monoBadge: project.slug,
        meta: `${project.totalKeys} Keys`,
        searchText: `${project.name} ${project.slug} ${project.sourceLocale} projekt`,
        icon: (
          <span className="flex h-5 w-5 items-center justify-center rounded-[5px] bg-[#EAEAEF] text-[10px] font-semibold text-[#141416]">
            {getInitials(project.name)}
          </span>
        ),
        onSelect: () => {
          onClose();
          router.push(`/projects/${project.slug}`);
        },
      });
    }

    for (const project of projects) {
      for (const locale of project.locales) {
        items.push({
          id: `locale-${project.id}-${locale.id}`,
          group: "Zielsprachen",
          label: `${project.name} · ${locale.name}`,
          monoBadge: locale.code,
          meta: formatPercent(project.totalKeys > 0 ? locale.percentage : null),
          searchText: `${project.name} ${project.slug} ${locale.code} ${locale.name} sprache übersetzen editor`,
          icon: <GlobeIcon className="h-4 w-4 text-[#52525B]" />,
          onSelect: () => {
            onClose();
            router.push(`/projects/${project.slug}/translate/${encodeURIComponent(locale.code)}`);
          },
        });
      }
    }

    items.push({
      id: "nav-dashboard",
      group: "Navigation",
      label: "Dashboard",
      subtitle: "Projektübersicht öffnen",
      searchText: "dashboard start übersicht home projekte",
      icon: <LayoutGridIcon className="h-4 w-4 text-[#52525B]" />,
      onSelect: () => {
        onClose();
        router.push("/");
      },
    });

    if (isAdmin) {
      items.push({
        id: "nav-team",
        group: "Navigation",
        label: "Mitglieder & Einladungen",
        subtitle: "Team, Rollen und Einladungslinks verwalten",
        searchText: "team members invites mitglieder einladungen benutzer users settings",
        icon: <UsersIcon className="h-4 w-4 text-[#52525B]" />,
        onSelect: () => {
          onClose();
          router.push("/settings/users");
        },
      });
    }

    return items;
  }, [isAdmin, onClose, onCreateKey, onCreateProject, projects, router]);

  const filtered = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (terms.length === 0) return allItems;
    return allItems.filter((item) => {
      const haystack = item.searchText.toLowerCase();
      return terms.every((term) => haystack.includes(term));
    });
  }, [allItems, query]);

  const grouped = useMemo(() => {
    return GROUP_ORDER.map((group) => ({
      group,
      items: filtered.filter((item) => item.group === group),
    })).filter((section) => section.items.length > 0);
  }, [filtered]);

  const flatItems = useMemo(() => grouped.flatMap((section) => section.items), [grouped]);
  const safeActiveIndex = Math.min(activeIndex, Math.max(0, flatItems.length - 1));

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (flatItems.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      flatItems[safeActiveIndex]?.onSelect();
    }
  }

  let runningIndex = 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#141416]/30 px-4 pt-[12vh] backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={handleKeyDown}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Schnellaktionen"
        className="flex max-h-[70dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E8E8EC] bg-white shadow-[var(--shadow-floating)]"
      >
        <div className="flex items-center gap-2.5 border-b border-[#ECECF0] px-4 py-3">
          <SearchIcon className="h-4 w-4 shrink-0 text-[#8E8E98]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Springe zu Projekt, Zielsprache oder Aktion …"
            className="w-full bg-transparent text-sm text-[#141416] placeholder:text-[#8E8E98] outline-none"
          />
          <kbd className="shrink-0 rounded border border-[#E8E8EC] bg-[#F4F4F6] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#8E8E98]">
            Esc
          </kbd>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          {grouped.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-[#8E8E98]">
              Keine Treffer für „{query}“.
            </div>
          ) : (
            <div className="space-y-3 py-1">
              {grouped.map((section) => (
                <div key={section.group}>
                  <p className="px-2.5 pb-1 text-[11px] font-medium text-[#8E8E98]">
                    {section.group}
                  </p>
                  <ul className="space-y-0.5">
                    {section.items.map((item) => {
                      const itemIndex = runningIndex++;
                      const isActive = itemIndex === safeActiveIndex;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onMouseEnter={() => setActiveIndex(itemIndex)}
                            onClick={item.onSelect}
                            className={`flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer ${
                              isActive
                                ? "bg-[#F4F4F6] text-[#141416]"
                                : "text-[#52525B] hover:bg-[#F9F9FB]"
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                                {item.icon}
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="truncate text-[13px] font-medium text-[#141416]">
                                    {item.label}
                                  </span>
                                  {item.monoBadge && (
                                    <span className="shrink-0 rounded bg-[#F0F0F4] px-1.5 py-0.5 font-mono text-[11px] text-[#52525B]">
                                      {item.monoBadge}
                                    </span>
                                  )}
                                </div>
                                {item.subtitle && (
                                  <p className="truncate text-[11px] text-[#8E8E98]">
                                    {item.subtitle}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              {item.meta && (
                                <span className="font-mono text-[11px] tabular-nums text-[#8E8E98]">
                                  {item.meta}
                                </span>
                              )}
                              {isActive && (
                                <CornerDownLeftIcon className="h-3.5 w-3.5 text-[#8E8E98]" />
                              )}
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#ECECF0] bg-[#F9F9FB] px-4 py-2 text-[11px] text-[#8E8E98]">
          <span>↑↓ Navigieren · ↵ Öffnen</span>
          <span className="font-mono">Keytra Schnellaktionen</span>
        </div>
      </div>
    </div>
  );
}
