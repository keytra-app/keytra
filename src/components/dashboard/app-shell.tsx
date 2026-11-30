"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { CreateProjectModal } from "@/components/dashboard/create-project-modal";
import {
  QuickActionsModal,
  type SidebarLocale,
  type SidebarProject,
} from "@/components/dashboard/quick-actions-modal";
import { CreateKeyModal } from "@/components/keys/create-key-modal";
import { UpdateModal } from "@/components/system/update-modal";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  ArrowUpRightIcon,
  BoltIcon,
  BookOpenIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronsUpDownIcon,
  LayoutGridIcon,
  LogOutIcon,
  MenuIcon,
  PanelLeftIcon,
  PlusIcon,
  RefreshIcon,
  SparklesIcon,
  UserIcon,
  UsersIcon,
  XIcon,
} from "@/components/ui/icons";
import { logoutAction } from "@/lib/auth/actions";
import type { CurrentUser } from "@/lib/auth/session";
import { formatPercent } from "@/lib/format";
import type { UpdateStatus } from "@/lib/version";

const API_DOCS_URL = "https://github.com/keytra-app/keytra#readme";
/** sessionStorage: one background update check per browser session. */
const UPDATE_CACHE_KEY = "keytra:update-status";
/** localStorage: latestVersion whose update notice was dismissed. */
const UPDATE_DISMISS_KEY = "keytra:update-dismissed";
/** localStorage: explicit expand/collapse choices per project id. */
const EXPANDED_KEY = "keytra:sidebar-expanded";

export type ShellUser = CurrentUser & { avatarUrl: string | null };

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

function roleLabel(role: CurrentUser["role"]): string {
  return role === "admin" ? "Admin" : "Translator";
}

function parseJson<T>(raw: string | null): T | null {
  try {
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

// Only this component writes these keys, so notifying on our own writes is enough.
const storageListeners = new Set<() => void>();
function subscribeStorage(listener: () => void) {
  storageListeners.add(listener);
  return () => {
    storageListeners.delete(listener);
  };
}
function writeStorage(kind: "localStorage" | "sessionStorage", key: string, value: string) {
  window[kind].setItem(key, value);
  storageListeners.forEach((listener) => listener());
}
/** A storage item; null on the server and during hydration, so markup never mismatches. */
function useStorageItem(kind: "localStorage" | "sessionStorage", key: string): string | null {
  return useSyncExternalStore(
    subscribeStorage,
    () => window[kind].getItem(key),
    () => null,
  );
}

type Crumb = { parent?: { label: string; href?: string }; label: string; mono?: string };

function getCrumb(pathname: string, projects: SidebarProject[]): Crumb {
  if (pathname.startsWith("/projects/")) {
    const slug = decodeURIComponent(pathname.split("/")[2] ?? "");
    const project = projects.find((p) => p.slug === slug);
    if (!project) return { label: "Projects" };
    return {
      parent: { label: "Projects", href: "/" },
      label: project.name,
      // The slug only adds information when it differs from the name.
      mono: project.slug !== project.name.toLowerCase() ? project.slug : undefined,
    };
  }
  if (pathname.startsWith("/settings/users")) {
    return { parent: { label: "Team" }, label: "Members & Invites" };
  }
  if (pathname.startsWith("/settings/translation")) {
    return { parent: { label: "Team" }, label: "AI & Translators" };
  }
  if (pathname.startsWith("/profile")) {
    return { parent: { label: "Account" }, label: "Profile & Account" };
  }
  return { label: "Dashboard" };
}

/** Green = done, amber = has outdated, gray = nothing yet, blue = in progress. */
function localeTone(locale: SidebarLocale, hasKeys: boolean): { dot: string; bar: string } {
  if (hasKeys && locale.percentage === 100) return { dot: "bg-[#1B7A43]", bar: "bg-[#1B7A43]" };
  if (locale.outdated > 0) return { dot: "bg-[#D99B26]", bar: "bg-[#1D63D6]" };
  if (!hasKeys || locale.percentage === 0) return { dot: "bg-[#C4C4CC]", bar: "bg-[#C4C4CC]" };
  return { dot: "bg-[#1D63D6]", bar: "bg-[#1D63D6]" };
}

const SECTION_LABEL = "text-[10.5px] font-medium tracking-[0.06em] text-[#8E8E98] uppercase";
const NAV_ITEM_ACTIVE = "bg-[#EAEAEF] font-medium text-[#141416]";
const NAV_ITEM_IDLE = "text-[#52525B] hover:bg-[#EAEAEF]/65 hover:text-[#141416]";
const MENU_ITEM_BASE =
  "flex h-8 w-full items-center gap-2.5 rounded-lg px-2 text-left text-[13px] text-[#52525B] outline-none transition-colors cursor-pointer";
const MENU_ITEM = `${MENU_ITEM_BASE} hover:bg-[#F4F4F6] hover:text-[#141416] focus-visible:bg-[#F4F4F6] focus-visible:text-[#141416]`;

export function AppShell({
  user,
  projects,
  version,
  children,
}: {
  user: ShellUser;
  projects: SidebarProject[];
  version: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickActionsOpen, setQuickActionsOpen] = useState(false);
  const [createProjectOpen, setCreateProjectOpen] = useState(false);
  const [createKeyOpen, setCreateKeyOpen] = useState(false);
  const [updateOpen, setUpdateOpen] = useState(false);
  // Fresh result of this page load (also failures), else the session cache.
  const [checkedUpdate, setCheckedUpdate] = useState<UpdateStatus | null>(null);
  const cachedUpdateRaw = useStorageItem("sessionStorage", UPDATE_CACHE_KEY);
  const update = checkedUpdate ?? parseJson<UpdateStatus>(cachedUpdateRaw);
  const dismissedVersion = useStorageItem("localStorage", UPDATE_DISMISS_KEY);
  const expanded =
    parseJson<Record<string, boolean>>(useStorageItem("localStorage", EXPANDED_KEY)) ?? {};

  const isAdmin = user.role === "admin";
  const crumb = getCrumb(pathname, projects);
  const latestVersion =
    update?.status === "ok" && update.updateAvailable ? update.latestVersion : null;
  const showUpdateCta = isAdmin && latestVersion !== null && latestVersion !== dismissedVersion;

  function storeUpdate(next: UpdateStatus) {
    setCheckedUpdate(next);
    // Failures are not cached, so the next page load retries.
    if (next.status !== "error") {
      writeStorage("sessionStorage", UPDATE_CACHE_KEY, JSON.stringify(next));
    }
  }

  // Background update check for admins: once per browser session.
  useEffect(() => {
    if (!isAdmin || sessionStorage.getItem(UPDATE_CACHE_KEY)) return;
    let cancelled = false;
    fetch("/api/system/version")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: UpdateStatus | null) => {
        if (!cancelled && data) storeUpdate(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  // Open the quick actions on "/" outside editable fields.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && mobileOpen) {
        setMobileOpen(false);
        return;
      }

      if (
        e.key === "/" &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !isEditableTarget(e.target) &&
        // Any open dialog (also those of the pages) keeps "/" for itself.
        !document.querySelector('[aria-modal="true"]')
      ) {
        e.preventDefault();
        setMobileOpen(false);
        setQuickActionsOpen(true);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  function openQuickActions() {
    setMobileOpen(false);
    setQuickActionsOpen(true);
  }

  function openUpdate() {
    setMobileOpen(false);
    setUpdateOpen(true);
  }

  function dismissUpdate() {
    if (!latestVersion) return;
    writeStorage("localStorage", UPDATE_DISMISS_KEY, latestVersion);
  }

  function toggleProject(id: string, isOpen: boolean) {
    writeStorage("localStorage", EXPANDED_KEY, JSON.stringify({ ...expanded, [id]: !isOpen }));
  }

  function renderSidebarContent(isCompact: boolean, isMobile = false) {
    const closeMobile = () => isMobile && setMobileOpen(false);
    const isDashboardActive = pathname === "/";

    function navLink(
      href: string,
      label: string,
      icon: (className: string) => ReactNode,
      active: boolean,
    ) {
      return (
        <Link
          href={href}
          onClick={closeMobile}
          title={isCompact ? label : undefined}
          aria-current={active ? "page" : undefined}
          className={`flex h-8.5 items-center rounded-lg transition-colors ${
            isCompact ? "justify-center px-0" : "gap-2.5 px-2.5"
          } ${active ? NAV_ITEM_ACTIVE : NAV_ITEM_IDLE}`}
        >
          {icon(`h-4 w-4 shrink-0 ${active ? "text-[#141416]" : "text-[#71717A]"}`)}
          {!isCompact && <span className="truncate text-[13px]">{label}</span>}
        </Link>
      );
    }

    return (
      <div className="flex h-full flex-col">
        {/* Brand + collapse/close */}
        <div
          className={`flex h-14 shrink-0 items-center ${
            isCompact ? "justify-center px-2" : "justify-between px-3.5"
          }`}
        >
          {isCompact ? (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              title="Expand sidebar"
              aria-label="Expand sidebar"
              className="group flex h-8 w-8 items-center justify-center rounded-lg bg-[#141416] font-mono text-xs font-semibold text-white shadow-[0_1px_2px_rgba(20,20,22,0.16)] transition-colors hover:bg-[#27272A] cursor-pointer"
            >
              <span className="group-hover:hidden">K</span>
              <PanelLeftIcon className="hidden h-4 w-4 group-hover:block" />
            </button>
          ) : (
            <>
              <Link
                href="/"
                onClick={closeMobile}
                className="flex items-center gap-2.5 rounded-lg py-1 pr-2 text-[#141416] transition-opacity hover:opacity-85"
              >
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#141416] font-mono text-xs font-semibold text-white shadow-[0_1px_2px_rgba(20,20,22,0.16)]">
                  K
                </span>
                <span className="text-[15px] font-semibold tracking-tight">Keytra</span>
              </Link>

              <button
                type="button"
                onClick={() => (isMobile ? setMobileOpen(false) : setCollapsed(true))}
                title={isMobile ? "Close navigation" : "Collapse sidebar"}
                aria-label={isMobile ? "Close navigation" : "Collapse sidebar"}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#8E8E98] transition-colors hover:bg-[#EAEAEF] hover:text-[#141416] cursor-pointer"
              >
                {isMobile ? <XIcon className="h-4 w-4" /> : <PanelLeftIcon className="h-4 w-4" />}
              </button>
            </>
          )}
        </div>

        <nav
          aria-label="Main navigation"
          className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3 py-1"
        >
          {/* Workspace */}
          <div>
            {!isCompact && <p className={`mb-1.5 px-2.5 ${SECTION_LABEL}`}>Workspace</p>}
            <Link
              href="/"
              onClick={closeMobile}
              title={isCompact ? `Dashboard (${projects.length})` : undefined}
              aria-current={isDashboardActive ? "page" : undefined}
              className={`flex h-8.5 items-center rounded-lg transition-colors ${
                isCompact ? "justify-center px-0" : "justify-between px-2.5"
              } ${isDashboardActive ? NAV_ITEM_ACTIVE : NAV_ITEM_IDLE}`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <LayoutGridIcon
                  className={`h-4 w-4 shrink-0 ${
                    isDashboardActive ? "text-[#141416]" : "text-[#71717A]"
                  }`}
                />
                {!isCompact && <span className="truncate text-[13px]">Dashboard</span>}
              </span>
              {!isCompact && (
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[11px] leading-none font-medium tabular-nums ${
                    isDashboardActive
                      ? "bg-white/80 text-[#141416]"
                      : "bg-[#EAEAEF]/80 text-[#52525B]"
                  }`}
                >
                  {projects.length}
                </span>
              )}
            </Link>
          </div>

          {/* Projects */}
          <div>
            {!isCompact && (
              <div className="mb-1 flex h-6 items-center justify-between pr-1 pl-2.5">
                <span className={SECTION_LABEL}>Projects</span>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      setCreateProjectOpen(true);
                    }}
                    title="New Project"
                    aria-label="New Project"
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#8E8E98] transition-colors hover:bg-[#EAEAEF] hover:text-[#141416] cursor-pointer"
                  >
                    <PlusIcon className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            {projects.length === 0 ? (
              !isCompact && <p className="px-2.5 py-1.5 text-xs text-[#8E8E98]">No projects yet</p>
            ) : (
              <ul className="space-y-0.5">
                {projects.map((project) => {
                  const href = `/projects/${project.slug}`;
                  const isProjectActive = pathname === href || pathname.startsWith(`${href}/`);
                  const isOpen = !isCompact && (expanded[project.id] ?? isProjectActive);
                  const hasKeys = project.totalKeys > 0;
                  const avatar = (
                    <Avatar
                      src={project.avatarUrl}
                      name={project.name}
                      color={project.avatarColor}
                      className="h-5 w-5 rounded-[5px] text-[10px]"
                    />
                  );

                  if (isCompact) {
                    return (
                      <li key={project.id}>
                        <Link
                          href={href}
                          title={project.name}
                          aria-current={isProjectActive ? "page" : undefined}
                          className={`flex h-8.5 items-center justify-center rounded-lg transition-colors ${
                            isProjectActive ? NAV_ITEM_ACTIVE : NAV_ITEM_IDLE
                          }`}
                        >
                          {avatar}
                        </Link>
                      </li>
                    );
                  }

                  return (
                    <li key={project.id}>
                      <div
                        className={`flex h-8.5 items-center rounded-lg pr-1 transition-colors ${
                          isProjectActive ? NAV_ITEM_ACTIVE : NAV_ITEM_IDLE
                        }`}
                      >
                        <Link
                          href={href}
                          onClick={closeMobile}
                          aria-current={isProjectActive ? "page" : undefined}
                          className="flex h-full min-w-0 flex-1 items-center gap-2.5 rounded-lg pl-2.5 outline-offset-[-2px]"
                        >
                          {avatar}
                          <span className="truncate text-[13px]">{project.name}</span>
                        </Link>
                        <span className="shrink-0 pl-1.5 text-[11px] text-[#8E8E98] tabular-nums">
                          {formatPercent(project.percentage)}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleProject(project.id, isOpen)}
                          aria-expanded={isOpen}
                          aria-label={`${isOpen ? "Collapse" : "Expand"} ${project.name}`}
                          className="ml-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#8E8E98] transition-colors hover:bg-[#E2E2E8] hover:text-[#141416] cursor-pointer"
                        >
                          {isOpen ? (
                            <ChevronDownIcon className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRightIcon className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>

                      {isOpen && (
                        <ul className="mt-0.5 mb-1.5 ml-[19px] space-y-px border-l border-[#E4E4E8] pl-2">
                          {project.locales.length === 0 ? (
                            <li className="px-2 py-1 text-[11px] text-[#8E8E98]">No locales yet</li>
                          ) : (
                            project.locales.map((locale) => {
                              const localeHref = `${href}/translate/${encodeURIComponent(locale.code)}`;
                              const tone = localeTone(locale, hasKeys);
                              return (
                                <li key={locale.id}>
                                  <Link
                                    href={localeHref}
                                    onClick={closeMobile}
                                    title={`${locale.name} (${locale.code})`}
                                    className="flex h-7 items-center gap-2 rounded-md px-2 text-[12px] text-[#52525B] transition-colors hover:bg-[#EAEAEF]/65 hover:text-[#141416]"
                                  >
                                    <span
                                      aria-hidden="true"
                                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${tone.dot}`}
                                    />
                                    <span className="shrink-0 font-mono text-[11px] text-[#141416]">
                                      {locale.code}
                                    </span>
                                    <span className="min-w-0 truncate text-[#71717A]">
                                      {locale.name}
                                    </span>
                                    <span className="ml-auto flex shrink-0 items-center gap-1.5">
                                      <span
                                        aria-hidden="true"
                                        className="h-1 w-6 overflow-hidden rounded-full bg-[#E4E4EA]"
                                      >
                                        <span
                                          className={`block h-full rounded-full ${tone.bar}`}
                                          style={{ width: `${hasKeys ? locale.percentage : 0}%` }}
                                        />
                                      </span>
                                      <span className="w-7 text-right text-[11px] text-[#8E8E98] tabular-nums">
                                        {formatPercent(hasKeys ? locale.percentage : null)}
                                      </span>
                                    </span>
                                  </Link>
                                </li>
                              );
                            })
                          )}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Team (admins) */}
          {isAdmin && (
            <div>
              {!isCompact && <p className={`mb-1.5 px-2.5 ${SECTION_LABEL}`}>Team</p>}
              <div className="space-y-0.5">
                {navLink(
                  "/settings/users",
                  "Members & Invites",
                  (c) => (
                    <UsersIcon className={c} />
                  ),
                  pathname.startsWith("/settings/users"),
                )}
                {navLink(
                  "/settings/translation",
                  "AI & Translators",
                  (c) => (
                    <SparklesIcon className={c} />
                  ),
                  pathname.startsWith("/settings/translation"),
                )}
                <a
                  href={API_DOCS_URL}
                  target="_blank"
                  rel="noreferrer"
                  title={isCompact ? "API Docs" : undefined}
                  className={`flex h-8.5 items-center rounded-lg ${NAV_ITEM_IDLE} transition-colors ${
                    isCompact ? "justify-center px-0" : "justify-between px-2.5"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <BookOpenIcon className="h-4 w-4 shrink-0 text-[#71717A]" />
                    {!isCompact && <span className="truncate text-[13px]">API Docs</span>}
                  </span>
                  {!isCompact && (
                    <ArrowUpRightIcon className="h-3.5 w-3.5 shrink-0 text-[#8E8E98]" />
                  )}
                </a>
              </div>
            </div>
          )}
        </nav>

        {/* Footer: update notice + user menu */}
        <div className="shrink-0 space-y-2 p-3">
          {showUpdateCta &&
            (isCompact ? (
              <button
                type="button"
                onClick={openUpdate}
                title={`Update available: Keytra ${latestVersion}`}
                aria-label={`Update available: Keytra ${latestVersion}`}
                className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4EA] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)] cursor-pointer"
              >
                <span className="h-2 w-2 rounded-full bg-[#1D63D6]" />
              </button>
            ) : (
              <div className="rounded-xl border border-[#E4E4EA] bg-white p-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[12px] font-medium text-[#141416]">
                    <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#1D63D6]" />
                    Update available
                  </span>
                  <button
                    type="button"
                    onClick={dismissUpdate}
                    title="Dismiss"
                    aria-label="Dismiss update notice"
                    className="-mr-1 inline-flex h-5 w-5 items-center justify-center rounded-md text-[#8E8E98] transition-colors hover:bg-[#F0F0F4] hover:text-[#141416] cursor-pointer"
                  >
                    <XIcon className="h-3 w-3" />
                  </button>
                </div>
                <p className="mt-1 text-[12px] text-[#52525B]">
                  Keytra <span className="font-mono text-[#141416]">{latestVersion}</span> is ready
                </p>
                <Button variant="primary" size="xs" className="mt-2 w-full" onClick={openUpdate}>
                  View release
                </Button>
              </div>
            ))}

          <UserMenu
            user={user}
            version={version}
            compact={isCompact}
            onNavigate={closeMobile}
            onCheckUpdates={isAdmin ? openUpdate : undefined}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-dvh overflow-hidden bg-[#F4F4F6] text-[#141416]">
      {/* Mobile drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 flex bg-[#141416]/30 backdrop-blur-[1px] lg:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <aside className="h-full w-[264px] max-w-[85vw] border-r border-[#E8E8EC] bg-[#F4F4F6] shadow-[var(--shadow-floating)]">
            {renderSidebarContent(false, true)}
          </aside>
        </div>
      )}

      {/* Desktop sidebar */}
      <aside
        className={`hidden shrink-0 flex-col bg-[#F4F4F6] transition-[width] duration-200 lg:flex ${
          collapsed ? "w-[68px]" : "w-[248px]"
        }`}
      >
        {renderSidebarContent(collapsed)}
      </aside>

      {/* Inset white main panel */}
      <div className="flex min-w-0 flex-1 flex-col md:p-2.5 lg:pl-0">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white md:rounded-2xl md:border md:border-[#E8E8EC] md:shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <header className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-[#ECECF0] px-5">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation"
                className="-ml-1.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#52525B] transition-colors hover:bg-[#F4F4F6] hover:text-[#141416] cursor-pointer lg:hidden"
              >
                <MenuIcon className="h-4 w-4" />
              </button>
              <nav
                aria-label="Breadcrumb"
                className="flex min-w-0 items-center gap-1.5 text-[13px]"
              >
                {crumb.parent && (
                  <>
                    {crumb.parent.href ? (
                      <Link
                        href={crumb.parent.href}
                        className="shrink-0 text-[#8E8E98] transition-colors hover:text-[#141416]"
                      >
                        {crumb.parent.label}
                      </Link>
                    ) : (
                      <span className="shrink-0 text-[#8E8E98]">{crumb.parent.label}</span>
                    )}
                    <span aria-hidden="true" className="text-[#C4C4CC]">
                      /
                    </span>
                  </>
                )}
                <span aria-current="page" className="truncate font-medium text-[#141416]">
                  {crumb.label}
                </span>
                {crumb.mono && (
                  <span className="truncate font-mono text-[11px] text-[#8E8E98]">
                    {crumb.mono}
                  </span>
                )}
              </nav>
            </div>

            <button
              type="button"
              onClick={openQuickActions}
              title="Quick Actions (/)"
              aria-label="Open Quick Actions"
              className="inline-flex h-8 shrink-0 items-center gap-2 rounded-lg border border-[#E4E4EA] bg-white px-2.5 text-xs font-medium text-[#52525B] shadow-[0_1px_2px_rgba(20,20,22,0.03)] transition-colors hover:border-[#D4D4DC] hover:text-[#141416] cursor-pointer"
            >
              <BoltIcon className="h-3.5 w-3.5 shrink-0 text-[#141416]" />
              <span className="hidden sm:inline">Quick Actions</span>
              <kbd className="hidden rounded border border-[#E8E8EC] bg-[#F4F4F6] px-1.5 py-0.5 font-mono text-[10px] leading-none font-medium text-[#8E8E98] sm:inline">
                /
              </kbd>
            </button>
          </header>

          <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</main>
        </div>
      </div>

      {quickActionsOpen && (
        <QuickActionsModal
          onClose={() => setQuickActionsOpen(false)}
          projects={projects}
          isAdmin={isAdmin}
          onCreateProject={() => setCreateProjectOpen(true)}
          onCreateKey={() => setCreateKeyOpen(true)}
        />
      )}

      {isAdmin && updateOpen && (
        <UpdateModal
          currentVersion={version}
          update={update}
          onChecked={storeUpdate}
          onClose={() => setUpdateOpen(false)}
        />
      )}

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

function UserMenu({
  user,
  version,
  compact,
  onNavigate,
  onCheckUpdates,
}: {
  user: ShellUser;
  version: string;
  compact: boolean;
  onNavigate: () => void;
  /** Admins only: the version endpoint is admin-only. */
  onCheckUpdates?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const role = roleLabel(user.role);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLElement>("a, button")?.focus();

    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      // Keep Escape from also closing the mobile drawer.
      e.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    }
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  function close() {
    setOpen(false);
    onNavigate();
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Account menu for ${user.name}`}
        title={compact ? `${user.name} (${role})` : undefined}
        className={`flex w-full items-center rounded-lg transition-colors hover:bg-[#EAEAEF] focus-visible:bg-[#EAEAEF] cursor-pointer ${
          open ? "bg-[#EAEAEF]" : ""
        } ${compact ? "h-10 justify-center" : "h-11 gap-2.5 px-2"}`}
      >
        <Avatar
          src={user.avatarUrl}
          name={user.name}
          className="h-7 w-7 rounded-full text-[11px]"
        />
        {!compact && (
          <>
            <span className="min-w-0 flex-1 text-left">
              <span className="block truncate text-[13px] font-medium text-[#141416]">
                {user.name}
              </span>
              <span className="block truncate text-[11px] text-[#8E8E98]">{role}</span>
            </span>
            <ChevronsUpDownIcon className="h-3.5 w-3.5 shrink-0 text-[#8E8E98]" />
          </>
        )}
      </button>

      {open && (
        <div
          id={menuId}
          ref={menuRef}
          className={`absolute bottom-full z-30 mb-2 rounded-xl border border-[#E8E8EC] bg-white p-1.5 shadow-lg ${
            compact ? "left-0 w-60" : "inset-x-0"
          }`}
        >
          <div className="flex items-center gap-2.5 px-2 pt-1.5 pb-2.5">
            <Avatar
              src={user.avatarUrl}
              name={user.name}
              className="h-8 w-8 rounded-full text-xs"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-[#141416]">{user.name}</p>
              <p className="truncate text-[11px] text-[#8E8E98]">{user.email}</p>
            </div>
            <span className="shrink-0 rounded-full bg-[#F0F0F4] px-2 py-0.5 text-[10.5px] font-medium text-[#52525B]">
              {role}
            </span>
          </div>
          <div className="my-1 h-px bg-[#ECECF0]" />

          <Link href="/profile" onClick={close} className={MENU_ITEM}>
            <UserIcon className="h-4 w-4 shrink-0 text-[#71717A]" />
            Profile & Account
          </Link>
          {user.role === "admin" && (
            <>
              <Link href="/settings/users" onClick={close} className={MENU_ITEM}>
                <UsersIcon className="h-4 w-4 shrink-0 text-[#71717A]" />
                Team & Invites
              </Link>
              <Link href="/settings/translation" onClick={close} className={MENU_ITEM}>
                <SparklesIcon className="h-4 w-4 shrink-0 text-[#71717A]" />
                AI & Translators
              </Link>
            </>
          )}
          {onCheckUpdates ? (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onCheckUpdates();
              }}
              className={MENU_ITEM}
            >
              <RefreshIcon className="h-4 w-4 shrink-0 text-[#71717A]" />
              <span className="flex-1">Check for updates</span>
              <span className="font-mono text-[11px] text-[#8E8E98]">{version}</span>
            </button>
          ) : (
            <div className="flex h-8 items-center justify-between px-2 text-[12px] text-[#8E8E98]">
              <span>Keytra</span>
              <span className="font-mono text-[11px]">{version}</span>
            </div>
          )}

          <div className="my-1 h-px bg-[#ECECF0]" />
          <form action={logoutAction}>
            <button
              type="submit"
              className={`${MENU_ITEM_BASE} hover:bg-[#FDECEF] hover:text-[#B4234A] focus-visible:bg-[#FDECEF] focus-visible:text-[#B4234A]`}
            >
              <LogOutIcon className="h-4 w-4 shrink-0" />
              Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
