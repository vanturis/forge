import { ArrowUpCircle, MessageSquareDashed, Menu, PanelLeft, Plus, Search } from "lucide-react";
import { isTmpChat } from "@forge/protocol";
import { type ReactNode } from "react";
import { useShallow } from "zustand/react/shallow";
import { useAppUpdate, useLiveSessions, usePendingRequests, useProjects } from "@/lib/queries";
import { Button } from "@/components/ui/button";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { contextItems } from "@/lib/context-menu";
import { SIDEBAR_RAIL_WIDTH, SIDEBAR_WIDTH, useUi } from "@/stores/ui";
import { cn } from "@/lib/utils";
import { Logo } from "./Logo";
import { AppUpdateCard } from "./AppUpdate";
import { splitProjects } from "@/lib/project-tree";
import { openTempChat } from "@/lib/temp-chat";
import { goTo, NAV, type NavTarget } from "./nav";
import { openGroups, OpenSessions, sessionDotClass, SplitViewEntry } from "./OpenSessions";
import { groupOf, groupTabs } from "@/lib/session-tabs";
import { newChatDraft, unsentDrafts, useDrafts } from "@/stores/drafts";
import { isWorking } from "@/lib/working";
import { ProjectIcon } from "@/components/projects/ProjectIcon";
import { TempChatIcon } from "@/components/workspace/TempChat";
import { SearchField } from "./SearchField";
import { DevChannelBadge } from "./DevChannelBadge";
import { UsageCard } from "./UsageCard";
import { SupportButton } from "@/components/settings/SupportSettings";
import { ErrorBoundary } from "./ErrorBoundary";
import { hasTitleBar } from "@/lib/title-bar";
import { t } from "@/i18n";

/** The chosen entry: its background is the indicator that slides between the rows (NavIndicator). */
const NAV_ACTIVE = "text-fg [&>svg:first-child]:text-accent";
const NAV_ROW = "relative flex h-9 items-center gap-3 rounded-md text-ui font-medium transition-[color,background-color,box-shadow,transform] duration-120 active:scale-[0.98]";
const RAIL_BUTTON = "relative grid h-9 w-9 shrink-0 place-items-center rounded-md transition-[color,background-color,box-shadow,transform] duration-120 active:scale-[0.96]";

export function Sidebar() {
  const view = useUi((s) => s.view);
  const shownWindow = useUi((s) => (s.settingsOpen ? "settings" : s.extensionsOpen ? "extensions" : null));
  const setNewProject = useUi((s) => s.setNewProject);
  const rail = useUi((s) => s.sidebarCollapsed);
  const toggleSidebar = useUi((s) => s.toggleSidebar);
  const projects = useProjects();
  const live = useLiveSessions();
  const liveCount = live.data?.length ?? 0;
  // Agents (worktrees) belong to their project and are not counted on their own.
  const list = splitProjects(projects.data ?? []).roots;
  const activeProjectId = useUi((s) => s.activeProjectId);
  const hasSplit = useUi((s) => s.splitPanes.length > 0);
  const hasDraft = useDrafts((s) => unsentDrafts(s.drafts).some((key) => groupOf(newChatDraft(key)?.projectId ?? "", projects.data)));
  const hasOpen = liveCount > 0 || hasDraft || (activeProjectId !== null && (view === "workspace" || hasSplit));
  const pending = usePendingRequests().data?.length ?? 0;
  const counts: Partial<Record<NavTarget, { n: number; label: string; urgent?: boolean }>> = {
    home: { n: pending, label: t.layout.sidebar.pendingCount(pending), urgent: true },
    projects: { n: list.length, label: t.layout.sidebar.projectCount(list.length) },
    sessions: { n: liveCount, label: t.layout.sidebar.openSessionCount(liveCount) },
  };
  const isActive = (v: NavTarget) => (shownWindow ? v === shownWindow : view === v || (v === "projects" && view === "workspace"));
  const activeIndex = NAV.findIndex((n) => isActive(n.view));
  const menu = contextItems(() => [
    { label: rail ? t.layout.sidebar.expand : t.layout.sidebar.collapse, icon: <PanelLeft className="h-3.5 w-3.5" />, hint: t.layout.actions.ctrl("B"), onSelect: () => toggleSidebar() },
  ]);

  // One frame for both states: its width slides, the content inside keeps its own width and fades in.
  const frame = (width: number, className: string, children: ReactNode) => (
    <aside
      style={{ width }}
      className="clear-ground clear-panel shrink-0 select-none overflow-hidden transition-[width] duration-200 ease-snappy"
      onContextMenu={menu}
    >
      <div key={width} style={{ width }} className={cn("flex h-full animate-fade-in flex-col", className)}>
        {children}
      </div>
    </aside>
  );

  if (rail)
    return frame(
      SIDEBAR_RAIL_WIDTH,
      "items-center pb-2.5 pt-2.5",
      <>
        {/* With FORGE's own title bar the fold switch and the search sit up there. */}
        {!hasTitleBar && (
          <>
            <SidebarToggle className="mb-1" />
            <button onClick={() => useUi.getState().setPaletteOpen(true)} aria-label={t.layout.searchField.label} title={t.layout.searchField.label} className={cn(RAIL_BUTTON, "mb-2 text-muted hover:bg-surface-2 hover:text-fg")}>
              <Search className="h-4.5 w-4.5" />
            </button>
          </>
        )}
        <nav className="relative flex flex-col gap-0.5" aria-label={t.layout.sidebar.mainNav}>
          <NavIndicator index={activeIndex} className="inset-x-0 top-0" />
          {NAV.map((n) => {
            const active = isActive(n.view);
            const count = counts[n.view];
            return (
              <button
                key={n.view}
                data-nav={n.view}
                onClick={() => goTo(n.view)}
                aria-current={active ? "page" : undefined}
                aria-label={n.label}
                title={count && count.n > 0 ? `${n.label}\n${count.label}` : n.label}
                className={cn(RAIL_BUTTON, active ? NAV_ACTIVE : "text-muted hover:bg-surface-2 hover:text-fg")}
              >
                <n.Icon className="h-4.5 w-4.5" />
                {count?.urgent && count.n > 0 && <span aria-hidden className="absolute right-1 top-1 h-2 w-2 animate-soft-pulse rounded-full bg-warning ring-2 ring-backdrop" />}
              </button>
            );
          })}
        </nav>
        <span aria-hidden className="my-2.5 h-px w-6 shrink-0 bg-border" />
        <div className="flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto [scrollbar-width:none]">
          <ErrorBoundary>
            <RailProjects />
          </ErrorBoundary>
          <button onClick={() => void openTempChat()} aria-label={t.layout.sidebar.tempChat} title={t.layout.sidebar.tempChatTitle} className={cn(RAIL_BUTTON, "text-subtle hover:bg-surface-2 hover:text-fg")}>
            <MessageSquareDashed className="h-4 w-4" />
          </button>
          <button onClick={() => setNewProject("import")} aria-label={t.layout.sidebar.addProject} title={t.layout.sidebar.addProject} className={cn(RAIL_BUTTON, "text-subtle hover:bg-surface-2 hover:text-fg")}>
            <Plus className="h-4 w-4" />
          </button>
        </div>
        <RailUpdate />
        <UsageCard rail />
      </>,
    );

  return frame(
    SIDEBAR_WIDTH,
    "",
    <>
      {/* With FORGE's own title bar (Windows) logo, fold switch, search and support sit up there. */}
      {!hasTitleBar && (
        <>
          <div className="flex items-center justify-between pb-3 pl-4.5 pr-2.5 pt-4">
            <Logo height={30} />
            <SidebarToggle />
          </div>
          <div className="flex items-center gap-1.5 px-2.5">
            <div className="min-w-0 flex-1">
              <SearchField />
            </div>
            <SupportButton />
          </div>
        </>
      )}

      <nav className="relative flex flex-col gap-0.5 px-2.5 pt-2.5" aria-label={t.layout.sidebar.mainNav}>
        <NavIndicator index={activeIndex} className="inset-x-2.5 top-2.5" />
        {NAV.map((n) => {
          const active = isActive(n.view);
          const count = counts[n.view];
          const badge = count && count.n > 0 ? count : null;
          return (
            <button
              key={n.view}
              data-nav={n.view}
              onClick={() => goTo(n.view)}
              aria-current={active ? "page" : undefined}
              title={badge?.label}
              // Same weight active or not: a bolder label would make the text jump.
              className={cn(NAV_ROW, "px-2.5", active ? NAV_ACTIVE : "text-muted hover:bg-surface-2 hover:text-fg")}
            >
              <n.Icon className="h-4.5 w-4.5 shrink-0" />
              <span className="flex-1 text-left">{n.label}</span>
              {badge && <span className={cn("inline-grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-caption tabular-nums", badge.urgent ? "bg-warning-soft font-semibold text-warning" : active ? "bg-accent-soft font-semibold text-accent" : "bg-surface-3 text-muted")}>{badge.n}</span>}
            </button>
          );
        })}
      </nav>

      <div className="min-h-0 flex-1 overflow-y-auto px-2.5 pt-4">
        <div className="flex items-center justify-between pb-1 pl-2.5 pr-0.5">
          <span className="text-small font-medium text-subtle">{t.layout.sidebar.opened}</span>
          <div className="flex items-center gap-0.5">
            <Button size="icon-sm" variant="ghost" onClick={() => void openTempChat()} className="h-6 w-6 text-subtle hover:bg-surface-2" aria-label={t.layout.sidebar.tempChat} title={t.layout.sidebar.tempChatTitle}>
              <MessageSquareDashed className="h-4 w-4" />
            </Button>
            <Button size="icon-sm" variant="ghost" onClick={() => setNewProject("import")} className="h-6 w-6 text-subtle hover:bg-surface-2" aria-label={t.layout.sidebar.addProject} title={t.layout.sidebar.addProject}>
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <ErrorBoundary>
          <SplitViewEntry />
          <OpenSessions />
        </ErrorBoundary>
        {/* While these load, OpenSessions shows its skeleton in place of the hint. */}
        {!hasOpen && !live.isPending && !projects.isPending && (
          // Adding a project and a temporary chat are the two buttons right above.
          <p className="animate-fade-in px-2.5 pb-3 text-small text-subtle [animation-delay:140ms]">{t.layout.sidebar.noneOpen}</p>
        )}
      </div>

      <AppUpdateCard />
      <UsageCard />
      <DevChannelBadge />
    </>,
  );
}

/** The frame around the chosen entry of the navigation, its corners in pixel steps; it slides to the next one. Rows are 36px with 2px between them. */
function NavIndicator({ index, className }: { index: number; className?: string }) {
  if (index < 0) return null;
  return <span aria-hidden className={cn("pixel-frame pointer-events-none absolute h-9 transition-transform duration-300 ease-morph", className)} style={{ transform: `translateY(${index * 38}px)` }} />;
}

/** Folds the sidebar to its rail and back (Ctrl+B). In the title bar where FORGE draws one, else at the top of the sidebar. */
export function SidebarToggle({ className }: { className?: string }) {
  const rail = useUi((s) => s.sidebarCollapsed);
  const toggle = useUi((s) => s.toggleSidebar);
  const label = rail ? t.layout.titleBar.expandSidebar : t.layout.titleBar.collapseSidebar;
  return (
    <Button size="icon-sm" variant="ghost" onClick={() => toggle()} aria-pressed={!rail} aria-label={label} title={label} className={className}>
      <Menu className="h-4 w-4" />
    </Button>
  );
}

/** The open projects in the rail: their icons, with the state of the session that needs a look most. */
function RailProjects() {
  const live = useLiveSessions();
  const projects = useProjects();
  const activeProjectId = useUi((s) => (s.view === "workspace" ? s.activeProjectId : null));
  const openProject = useUi((s) => s.openProject);
  const drafts = useDrafts(useShallow((s) => unsentDrafts(s.drafts).flatMap((key) => newChatDraft(key)?.projectId ?? [])));
  if (live.isPending || projects.isPending)
    return (
      <SkeletonRegion label={t.layout.openSessions.loading} className="flex flex-col gap-1">
        <Skeleton className="h-9 w-9 rounded-lg" />
        <Skeleton className="h-9 w-9 rounded-lg" />
      </SkeletonRegion>
    );
  const active = activeProjectId ? groupOf(activeProjectId, projects.data) : null;
  const groups = openGroups(groupTabs(live.data ?? [], null, projects.data), [...drafts.map((id) => groupOf(id, projects.data)), active]);
  return (
    <>
      {groups.map((g) => {
        const lead = g.tabs.find((s) => s.status === "waiting_approval") ?? g.tabs.find((s) => s.status === "error") ?? g.tabs.find((s) => isWorking(s.status) || s.background.length > 0) ?? g.tabs[0];
        const current = g.projectId === active?.id;
        return (
          <button
            key={g.projectId}
            onClick={() => openProject(g.projectId)}
            aria-current={current ? "page" : undefined}
            aria-label={g.projectName}
            title={g.tabs.length ? `${g.projectName}\n${t.layout.sidebar.openSessionCount(g.tabs.length)}` : g.projectName}
            className={cn(RAIL_BUTTON, current ? "bg-surface-3 shadow-xs" : "hover:bg-surface-2")}
          >
            {isTmpChat(projects.data?.find((p) => p.id === g.projectId)) ? <TempChatIcon /> : <ProjectIcon id={g.projectId} name={g.projectName} size={24} className="rounded-md" />}
            {lead && <span aria-hidden className={cn("absolute right-1 top-1 h-2 w-2 rounded-full ring-2 ring-backdrop", sessionDotClass(lead))} />}
          </button>
        );
      })}
    </>
  );
}

/** In the rail an update has no room for its card: an icon that opens the sidebar, where the card is. */
function RailUpdate() {
  const s = useAppUpdate().data;
  if (!s?.latest || !["available", "downloading", "ready"].includes(s.phase)) return null;
  return (
    <button onClick={() => useUi.getState().toggleSidebar(false)} aria-label={t.layout.sidebar.updateInRail} title={t.layout.sidebar.updateInRail} className={cn(RAIL_BUTTON, "mb-1 text-accent hover:bg-surface-2")}>
      <ArrowUpCircle className="h-4.5 w-4.5" />
    </button>
  );
}
