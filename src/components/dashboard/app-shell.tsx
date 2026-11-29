"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { CreateProjectModal } from "@/components/dashboard/create-project-modal";
import {
  getInitials,
  QuickActionsModal,
  type SidebarProject,
} from "@/components/dashboard/quick-actions-modal";
import { CreateKeyModal } from "@/components/keys/create-key-modal";
import { SidebarVersion } from "@/components/system/sidebar-version";
import { UpdateModal } from "@/components/system/update-modal";
import {
  ArrowUpRightIcon,
  BoltIcon,
  BookOpenIcon,
  LayoutGridIcon,
  LogOutIcon,
  MenuIcon,
  PanelLeftIcon,
  SparklesIcon,
  UsersIcon,
  XIcon,
} from "@/components/ui/icons";
import { logoutAction } from "@/lib/auth/actions";
import type { CurrentUser } from "@/lib/auth/session";
import type { UpdateStatus } from "@/lib/version";

const MAX_SIDEBAR_PROJECTS = 5;
const API_DOCS_URL = "https://github.com/keytra-app/keytra#readme";

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

function roleLabel(role: CurrentUser["role"]): string {
  return role === "admin" ? "Admin" : "Übersetzer";
}

export function AppShell({
  user,
  projects,
  version,
  updateCheck,
  children,
}: {
  user: CurrentUser;
  projects: SidebarProject[];
  version: string;
  /** Admins only. Streamed, so GitHub never delays the page. */
  updateCheck: Promise<UpdateStatus> | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickActionsOpen, setQuickActionsOpen] = useState(false);
  const [createProjectOpen, setCreateProjectOpen] = useState(false);
  const [createKeyOpen, setCreateKeyOpen] = useState(false);
  const [updateOpen, setUpdateOpen] = useState(false);
  const [update, setUpdate] = useState<UpdateStatus | null>(null);

  const isAdmin = user.role === "admin";
  const sidebarProjects = projects.slice(0, MAX_SIDEBAR_PROJECTS);
  const isDashboardActive = pathname === "/";
  const isUsersActive = pathname.startsWith("/settings/users");
  const isTranslationActive = pathname.startsWith("/settings/translation");

  useEffect(() => {
    void updateCheck?.then(setUpdate);
  }, [updateCheck]);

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

  function renderSidebarContent(isCompact: boolean, isMobile = false) {
    const versionLabel = (
      <SidebarVersion
        version={version}
        updateAvailable={update?.status === "ok" && update.updateAvailable}
        compact={isCompact}
        onOpen={isAdmin ? openUpdate : undefined}
      />
    );

    return (
      <div className="flex h-full flex-col">
        {/* Top brand bar + collapse/close */}
        <div
          className={`flex h-14 shrink-0 items-center ${
            isCompact ? "justify-center px-2" : "justify-between px-3.5"
          }`}
        >
          {isCompact ? (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              title="Sidebar ausklappen"
              aria-label="Sidebar ausklappen"
              className="group flex h-8 w-8 items-center justify-center rounded-lg bg-[#141416] font-mono text-xs font-semibold text-white shadow-[0_1px_2px_rgba(20,20,22,0.16)] transition-colors hover:bg-[#27272A] cursor-pointer"
            >
              <span className="group-hover:hidden">K</span>
              <PanelLeftIcon className="hidden h-4 w-4 group-hover:block" />
            </button>
          ) : (
            <>
              <Link
                href="/"
                onClick={() => isMobile && setMobileOpen(false)}
                className="flex items-center gap-2.5 rounded-lg py-1 pr-2 text-[#141416] transition-opacity hover:opacity-85"
              >
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#141416] font-mono text-xs font-semibold text-white shadow-[0_1px_2px_rgba(20,20,22,0.16)]">
                  K
                </span>
                <span className="text-[15px] font-semibold tracking-tight">Keytra</span>
              </Link>

              {isMobile ? (
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Navigation schließen"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#8E8E98] transition-colors hover:bg-[#EAEAEF] hover:text-[#141416] cursor-pointer"
                >
                  <XIcon className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setCollapsed(true)}
                  title="Sidebar einklappen"
                  aria-label="Sidebar einklappen"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#8E8E98] transition-colors hover:bg-[#EAEAEF] hover:text-[#141416] cursor-pointer"
                >
                  <PanelLeftIcon className="h-4 w-4" />
                </button>
              )}
            </>
          )}
        </div>

        {/* Quick Actions Trigger */}
        <div className={`shrink-0 pb-3 ${isCompact ? "px-3" : "px-3"}`}>
          <button
            type="button"
            onClick={openQuickActions}
            title="Schnellaktionen (/)"
            aria-label="Schnellaktionen öffnen"
            className={`flex h-9 w-full items-center rounded-lg border border-[#E4E4EA] bg-white text-xs font-medium text-[#52525B] shadow-[0_1px_2px_rgba(20,20,22,0.03)] transition-colors hover:border-[#D4D4DC] hover:text-[#141416] cursor-pointer ${
              isCompact ? "justify-center px-0" : "justify-between px-2.5"
            }`}
          >
            <span className="flex items-center gap-2">
              <BoltIcon className="h-3.5 w-3.5 shrink-0 text-[#141416]" />
              {!isCompact && <span>Schnellaktionen</span>}
            </span>
            {!isCompact && (
              <kbd className="rounded border border-[#E8E8EC] bg-[#F4F4F6] px-1.5 py-0.5 font-mono text-[10px] leading-none font-medium text-[#8E8E98]">
                /
              </kbd>
            )}
          </button>
        </div>

        {/* Scrollable Workspace & Team sections */}
        <nav
          aria-label="Hauptnavigation"
          className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3 py-1"
        >
          {/* Workspace Section */}
          <div>
            {!isCompact && (
              <p className="mb-1.5 px-2.5 text-[11px] font-medium text-[#8E8E98]">Arbeitsbereich</p>
            )}
            <div className="space-y-0.5">
              <Link
                href="/"
                onClick={() => isMobile && setMobileOpen(false)}
                title={isCompact ? `Dashboard (${projects.length})` : undefined}
                className={`flex h-8.5 items-center rounded-lg transition-colors ${
                  isCompact ? "justify-center px-0" : "justify-between px-2.5"
                } ${
                  isDashboardActive
                    ? "bg-[#EAEAEF] font-medium text-[#141416]"
                    : "text-[#52525B] hover:bg-[#EAEAEF]/65 hover:text-[#141416]"
                }`}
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

            {/* Projects sub-list */}
            <div className="mt-3">
              {!isCompact && (
                <div className="mb-1 flex items-center justify-between px-2.5">
                  <span className="text-[11px] font-medium text-[#8E8E98]">Projekte</span>
                  {projects.length > MAX_SIDEBAR_PROJECTS && (
                    <Link
                      href="/"
                      onClick={() => isMobile && setMobileOpen(false)}
                      className="text-[11px] text-[#8E8E98] transition-colors hover:text-[#141416]"
                    >
                      Alle ({projects.length})
                    </Link>
                  )}
                </div>
              )}

              {sidebarProjects.length === 0 ? (
                !isCompact && (
                  <p className="px-2.5 py-1.5 text-xs text-[#8E8E98]">Noch keine Projekte</p>
                )
              ) : (
                <div className="space-y-0.5">
                  {sidebarProjects.map((project) => {
                    const href = `/projects/${project.slug}`;
                    const isProjectActive = pathname === href || pathname.startsWith(`${href}/`);
                    const initials = getInitials(project.name);

                    return (
                      <Link
                        key={project.id}
                        href={href}
                        onClick={() => isMobile && setMobileOpen(false)}
                        title={isCompact ? project.name : undefined}
                        className={`flex h-8.5 items-center rounded-lg transition-colors ${
                          isCompact ? "justify-center px-0" : "gap-2.5 px-2.5"
                        } ${
                          isProjectActive
                            ? "bg-[#EAEAEF] font-medium text-[#141416]"
                            : "text-[#52525B] hover:bg-[#EAEAEF]/65 hover:text-[#141416]"
                        }`}
                      >
                        <span
                          className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] text-[10px] font-semibold tracking-tight transition-colors ${
                            isProjectActive
                              ? "bg-[#141416] text-white"
                              : "bg-[#E4E4EB] text-[#52525B]"
                          }`}
                        >
                          {initials}
                        </span>
                        {!isCompact && <span className="truncate text-[13px]">{project.name}</span>}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Team Section (Admin & Quick Links cleanly separated) */}
          {isAdmin && (
            <div className="border-t border-[#E6E6EC] pt-4">
              {!isCompact && (
                <p className="mb-1.5 px-2.5 text-[11px] font-medium text-[#8E8E98]">Team</p>
              )}
              <div className="space-y-0.5">
                <Link
                  href="/settings/users"
                  onClick={() => isMobile && setMobileOpen(false)}
                  title={isCompact ? "Mitglieder & Einladungen" : undefined}
                  className={`flex h-8.5 items-center rounded-lg transition-colors ${
                    isCompact ? "justify-center px-0" : "gap-2.5 px-2.5"
                  } ${
                    isUsersActive
                      ? "bg-[#EAEAEF] font-medium text-[#141416]"
                      : "text-[#52525B] hover:bg-[#EAEAEF]/65 hover:text-[#141416]"
                  }`}
                >
                  <UsersIcon
                    className={`h-4 w-4 shrink-0 ${
                      isUsersActive ? "text-[#141416]" : "text-[#71717A]"
                    }`}
                  />
                  {!isCompact && (
                    <span className="truncate text-[13px]">Mitglieder & Einladungen</span>
                  )}
                </Link>

                <Link
                  href="/settings/translation"
                  onClick={() => isMobile && setMobileOpen(false)}
                  title={isCompact ? "KI & Übersetzung" : undefined}
                  className={`flex h-8.5 items-center rounded-lg transition-colors ${
                    isCompact ? "justify-center px-0" : "gap-2.5 px-2.5"
                  } ${
                    isTranslationActive
                      ? "bg-[#EAEAEF] font-medium text-[#141416]"
                      : "text-[#52525B] hover:bg-[#EAEAEF]/65 hover:text-[#141416]"
                  }`}
                >
                  <SparklesIcon
                    className={`h-4 w-4 shrink-0 ${
                      isTranslationActive ? "text-[#141416]" : "text-[#71717A]"
                    }`}
                  />
                  {!isCompact && <span className="truncate text-[13px]">KI & Übersetzung</span>}
                </Link>

                <a
                  href={API_DOCS_URL}
                  target="_blank"
                  rel="noreferrer"
                  title={isCompact ? "API Docs" : undefined}
                  className={`flex h-8.5 items-center rounded-lg text-[#52525B] transition-colors hover:bg-[#EAEAEF]/65 hover:text-[#141416] ${
                    isCompact ? "justify-center px-0" : "justify-between px-2.5"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <BookOpenIcon className="h-4 w-4 shrink-0 text-[#71717A]" />
                    {!isCompact && <span className="truncate text-[13px]">API-Doku</span>}
                  </span>
                  {!isCompact && (
                    <ArrowUpRightIcon className="h-3.5 w-3.5 shrink-0 text-[#8E8E98]" />
                  )}
                </a>
              </div>
            </div>
          )}
        </nav>

        {/* Bottom pinned user footer */}
        <div className="shrink-0 border-t border-[#E6E6EC] p-3">
          <div
            className={`flex items-center ${
              isCompact ? "flex-col gap-2" : "justify-between gap-2"
            }`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                title={`${user.name} (${roleLabel(user.role)})`}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E4E4EB] text-xs font-semibold text-[#141416]"
              >
                {getInitials(user.name)}
              </span>
              {!isCompact && (
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-[#141416]">{user.name}</p>
                  <div className="flex items-center gap-1 text-[11px] text-[#8E8E98]">
                    <span className="truncate">{roleLabel(user.role)}</span>
                    <span aria-hidden="true">·</span>
                    {versionLabel}
                  </div>
                </div>
              )}
            </div>
            {isCompact && versionLabel}

            <form action={logoutAction}>
              <button
                type="submit"
                title="Abmelden"
                aria-label="Abmelden"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#8E8E98] transition-colors hover:bg-[#EAEAEF] hover:text-[#141416] cursor-pointer"
              >
                <LogOutIcon className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-[#F4F4F6] text-[#141416] lg:h-dvh lg:flex-none lg:flex-row lg:overflow-hidden">
      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 bg-[#F4F4F6] px-3.5 lg:hidden">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Navigation öffnen"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#52525B] transition-colors hover:bg-[#EAEAEF] hover:text-[#141416] cursor-pointer"
          >
            <MenuIcon className="h-4 w-4" />
          </button>
          <Link href="/" className="flex items-center gap-2 text-[#141416]">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#141416] font-mono text-[11px] font-semibold text-white">
              K
            </span>
            <span className="text-sm font-semibold tracking-tight">Keytra</span>
          </Link>
        </div>

        <button
          type="button"
          onClick={openQuickActions}
          aria-label="Schnellaktionen öffnen"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E4E4EA] bg-white px-2.5 text-xs font-medium text-[#52525B] shadow-[0_1px_2px_rgba(20,20,22,0.03)] cursor-pointer"
        >
          <BoltIcon className="h-3.5 w-3.5 text-[#141416]" />
          <span>Suche</span>
        </button>
      </header>

      {/* Mobile Drawer */}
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

      {/* Desktop Persistent Sidebar */}
      <aside
        className={`hidden shrink-0 flex-col bg-[#F4F4F6] transition-[width] duration-200 lg:flex ${
          collapsed ? "w-[68px]" : "w-[240px]"
        }`}
      >
        {renderSidebarContent(collapsed)}
      </aside>

      {/* Right Inset White Main Panel */}
      <div className="flex min-w-0 flex-1 flex-col bg-[#F4F4F6] md:p-2.5 lg:pl-0">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-t-2xl border-t border-[#E8E8EC] bg-white md:rounded-2xl md:border md:shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <main className="flex flex-1 flex-col overflow-y-auto">{children}</main>
        </div>
      </div>

      {/* Quick Actions Command Palette */}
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
          onChecked={setUpdate}
          onClose={() => setUpdateOpen(false)}
        />
      )}

      {/* Admin Quick-Action Modals */}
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
