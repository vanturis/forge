import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useShallow } from "zustand/react/shallow";
import { BookOpen, Bot, CalendarDays, ChevronDown, ChevronRight, Columns2, FileText, FlaskConical, FolderTree, GitBranch, GitMerge, LayoutGrid, Maximize2, MessageSquare, Settings2, SquareTerminal, Star, Tag, Wrench, X } from "lucide-react";
import { isTmpChat, type ProfileId } from "@forge/protocol";
import { TempChatIcon } from "./TempChat";
import { call, keys, useProject, useProjects } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { agentLabel } from "@/lib/project-tree";
import { cn, shortPath } from "@/lib/utils";
import { MAIN_AREA, SIDEBAR_RAIL_WIDTH, SIDEBAR_WIDTH, useUi, workspaceTabsFor, type SplitPane, type WorkspaceTab } from "@/stores/ui";
import { useAgentReview } from "@/stores/agent-review";
import { toast } from "@/stores/toast";
import { Button } from "@/components/ui/button";
import { DropdownMenu, type MenuItem } from "@/components/ui/dropdown";
import { Bar, BAR_CHIP, BarDivider } from "@/components/ui/bar";
import { TabBar, type TabDef } from "@/components/ui/tabs";
import { contextItems } from "@/lib/context-menu";
import { DevToolsBadge } from "@/components/devtools/DevToolsBadge";
import { BarSlot } from "./bar-slots";
import { Badge, Tooltip } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/skeleton";
import { ProjectIcon } from "@/components/projects/ProjectIcon";
import { PROFILE_IDS, PROFILE_INFO, ProfileIcon, useAutoModeOffered } from "@/components/projects/ProfileBadge";
import { RemoteControlButton } from "@/components/workspace/RemoteControl";
import { InTitleBar } from "@/components/layout/TitleBar";
import { hasTitleBar } from "@/lib/title-bar";
import { AppButtons } from "@/components/layout/Page";
import { useSplitLayout } from "./chat-slot";
import { t } from "@/i18n";

const m = t.workspace.header;
const wv = t.views.workspace;

/** The tab is stored for the whole app, not per project: a project without git shows the chat instead of Agenten or Git. */
export function useWorkspaceTab(project: { gitEnabled: boolean }): WorkspaceTab {
  const stored = useUi((s) => s.workspaceTab);
  return workspaceTabsFor(project).includes(stored) ? stored : "chat";
}

/** Below this width of the main area the right sidebar does not fit next to the chat. */
const NARROW_WIDTH = 1024;

/** Whether the main area is too narrow for the right sidebar; measured by the split view, the window as a fallback. */
export function useNarrow() {
  const mainWidth = useSplitLayout()?.mainWidth ?? null;
  // The sidebar of the app takes its width of the window, less when it is folded to the rail.
  const sidebar = useUi((s) => (s.sidebarCollapsed ? SIDEBAR_RAIL_WIDTH : SIDEBAR_WIDTH));
  const [windowNarrow, setWindowNarrow] = useState(() => window.innerWidth - sidebar < NARROW_WIDTH);
  useEffect(() => {
    const onResize = () => setWindowNarrow(window.innerWidth - sidebar < NARROW_WIDTH);
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [sidebar]);
  return mainWidth !== null ? mainWidth < NARROW_WIDTH : windowNarrow;
}

/**
 * The layout switches side by side: tab row (Chat, Agenten, Git ...) like a ribbon, by default
 * the chat fills the view; bottom panel; right sidebar; a further area of the split view.
 */
function LayoutToggles({ project }: { project: { gitEnabled: boolean } }) {
  const workspaceTab = useWorkspaceTab(project);
  const { toolbarOpen, toggleToolbar, rightPanelOpen, toggleRightPanel, bottomPanelOpen, toggleBottomPanel } = useUi(
    useShallow((s) => ({
      toolbarOpen: s.toolbarOpen,
      toggleToolbar: s.toggleToolbar,
      rightPanelOpen: s.rightPanelOpen,
      toggleRightPanel: s.toggleRightPanel,
      bottomPanelOpen: s.bottomPanelOpen,
      toggleBottomPanel: s.toggleBottomPanel,
    })),
  );
  const narrow = useNarrow();
  const showRight = rightPanelOpen && !narrow && workspaceTab === "chat";
  return (
    <div className="flex shrink-0 items-center gap-0.5">
      <Button
        size="icon-sm"
        variant="ghost"
        onClick={() => toggleToolbar()}
        aria-pressed={toolbarOpen}
        aria-label={m.toolbar}
        title={m.toolbarTitle(toolbarOpen, project.gitEnabled)}
        className={cn(toolbarOpen && "text-accent")}
      >
        <Wrench className="h-4 w-4" />
      </Button>
      <Button
        size="icon-sm"
        variant="ghost"
        onClick={() => toggleBottomPanel()}
        aria-pressed={bottomPanelOpen}
        aria-label={m.bottomBar}
        title={m.bottomBarTitle(bottomPanelOpen)}
        className={cn(bottomPanelOpen && "text-accent")}
      >
        <SquareTerminal className="h-4 w-4" />
      </Button>
      <Button
        size="icon-sm"
        variant="ghost"
        onClick={() => toggleRightPanel()}
        aria-pressed={showRight}
        aria-label={m.rightSidebar}
        disabled={narrow || workspaceTab !== "chat"}
        title={
          narrow
            ? m.sidebarTooNarrow
            : workspaceTab !== "chat"
              ? m.sidebarChatOnly
              : m.sidebarTitle(showRight, project.gitEnabled)
        }
        className={cn(showRight && "text-accent")}
      >
        <FolderTree className="h-4 w-4" />
      </Button>
      <SplitButton />
    </div>
  );
}

/** Opens a further area next to the main one, as long as the view has room for it. */
function SplitButton() {
  const split = useSplitLayout();
  const add = useUi((s) => s.addSplitPane);
  if (!split) return null;
  const full = split.shown >= split.capacity;
  const hint = !full ? m.splitHint(split.shown, split.capacity) : split.capacity > 1 ? m.splitFull(split.capacity) : m.splitNoRoom;
  return (
    <Button size="icon-sm" variant="ghost" aria-label={m.split} disabled={full} onClick={() => add()} title={hint} className={cn(split.shown > 1 && "text-accent")}>
      <Columns2 className="h-4 w-4" />
    </Button>
  );
}

/** The grip in the middle of an area's header: drag it onto another area to swap the two. Only in the split view. */
export function AreaGrip({ area }: { area: string }) {
  const split = useSplitLayout();
  if (!split || split.shown < 2) return null;
  return (
    <button
      type="button"
      aria-label={m.moveArea}
      title={m.moveAreaTitle}
      onPointerDown={(e) => split.startAreaDrag(area, e)}
      // A slim handle in the gap above the controls of the bar, so it never lies over them.
      className="group/grip absolute left-1/2 top-0 z-10 flex h-2 w-14 -translate-x-1/2 cursor-grab items-center justify-center active:cursor-grabbing"
    >
      <span className="h-1 w-8 rounded-full bg-border-strong transition-[background-color,width] duration-120 group-hover/grip:w-12 group-hover/grip:bg-muted" />
    </button>
  );
}

/** Whether the view is split right now; then the switches sit in SplitControlBar instead of the main header. */
export function useSplitActive() {
  return (useSplitLayout()?.shown ?? 1) > 1;
}

/**
 * Bar across the whole split view, above the areas: the layout switches of the main area and the
 * app-wide buttons, so they stay in reach however narrow the areas get.
 */
export function SplitControlBar({ projectId }: { projectId: string }) {
  const project = useProject(projectId).data;
  const shown = useSplitLayout()?.shown ?? 1;
  const closeAll = useUi((s) => s.closeSplitPanes);
  return (
    <Bar className="animate-fade-in gap-3 pl-5">
      <LayoutGrid className="h-4 w-4 shrink-0 text-muted" />
      <span className="min-w-0 truncate text-body font-semibold">{m.splitView}</span>
      <span className="hidden shrink-0 text-small text-subtle md:inline">{m.areas(shown)}</span>
      <Button size="sm" variant="ghost" className="shrink-0" onClick={() => closeAll()} title={m.unsplitTitle}>
        {m.unsplit}
      </Button>
      <div className="flex-1" />
      {project ? (
        <>
          <InTitleBar>
            {isTmpChat(project) ? <SplitButton /> : <LayoutToggles project={project} />}
            <RemoteControlButton project={project} compact={hasTitleBar} />
          </InTitleBar>
        </>
      ) : (
        <div className="flex items-center gap-0.5" aria-hidden>
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-7 w-7" />
          ))}
        </div>
      )}
      <AppButtons divider />
    </Bar>
  );
}

/**
 * The one bar of a project area: project, then the session with its state (filled in by the chat below,
 * see bar-slots), the project's tools as tabs, the session's actions and the permission profile. The main
 * area also carries the layout switches and the app-wide buttons (in the title bar where FORGE draws
 * one); a split pane instead a project switch, "Zum Hauptbereich" and close.
 */
export function WorkspaceHeader({ projectId, pane }: { projectId: string; pane?: SplitPane }) {
  const project = useProject(projectId).data!;
  const qc = useQueryClient();
  const openProjectSettings = useUi((s) => s.openProjectSettings);
  const openReport = useUi((s) => s.openReport);
  const setWorkspaceTab = useUi((s) => s.setWorkspaceTab);
  const split = useSplitActive();
  const controls = !pane && !split;
  const temp = isTmpChat(project);
  // The tools belong to the main area; a temporary chat is only the chat.
  const toolsShown = useUi((s) => s.toolbarOpen) && !pane && !temp;
  const workspaceTab = useWorkspaceTab(project);
  const visibleTabs = workspaceTabsFor(project);

  const sandboxOnly = project.tags.includes("sandbox-only");
  const autoOffered = useAutoModeOffered();

  /** Shows a project change at once; the refetch afterwards brings the stored state, also after an error. */
  const optimistic = (patch: Partial<typeof project>) => qc.setQueryData(keys.project(projectId), (p: typeof project | undefined) => (p ? { ...p, ...patch } : p));

  const setProfile = async (profile: ProfileId) => {
    optimistic({ profile });
    try {
      await call("projects.update", { projectId, profile });
      await qc.invalidateQueries({ queryKey: keys.project(projectId) });
      void qc.invalidateQueries({ queryKey: keys.projects });
      toast.success(m.profileSet(PROFILE_INFO[profile].label), m.profileSetHint);
    } catch (e) {
      void qc.invalidateQueries({ queryKey: keys.project(projectId) });
      toast.error(m.profileNotChanged, errorMessage(e));
    }
  };

  const toggleFavorite = async () => {
    const favorite = !project.favorite;
    optimistic({ favorite });
    try {
      await call("projects.update", { projectId, favorite });
      await qc.invalidateQueries({ queryKey: keys.project(projectId) });
      void qc.invalidateQueries({ queryKey: keys.projects });
    } catch (e) {
      void qc.invalidateQueries({ queryKey: keys.project(projectId) });
      toast.error(m.notSaved, errorMessage(e));
    }
  };

  // The project settings are a tab of the main area.
  const toMain = () => pane && useUi.getState().promoteSplitPane(pane.id);
  const projectItems = (): MenuItem[] => [
    { label: project.favorite ? m.unfavorite : m.favoriteTitle, icon: <Star className={cn("h-3.5 w-3.5", project.favorite && "fill-warning text-warning")} />, onSelect: () => void toggleFavorite() },
    {
      label: m.tagsMenu,
      hint: project.tags.length ? m.tagCount(project.tags.length) : undefined,
      icon: <Tag className="h-3.5 w-3.5" />,
      onSelect: () => {
        toMain();
        openProjectSettings("automation");
      },
    },
    {
      label: m.projectSettings,
      icon: <Settings2 className="h-3.5 w-3.5" />,
      onSelect: () => {
        toMain();
        setWorkspaceTab("settings");
      },
    },
    { label: t.layout.openSessions.dailyReport, icon: <CalendarDays className="h-3.5 w-3.5" />, onSelect: () => openReport(project.parentId ?? project.id) },
  ];

  const name = (
    // Next to the tools a narrow bar (split view) keeps only the project's icon.
    <span role="heading" aria-level={1} className={cn("min-w-0 max-w-52 truncate text-ui font-semibold tracking-tight", toolsShown && "hidden @3xl:inline")} title={`${project.name}\n${shortPath(project.path, 4)}`}>
      {project.name}
    </span>
  );
  const icon = temp ? <TempChatIcon size={26} className="rounded-md" /> : <ProjectIcon id={project.parentId ?? project.id} name={project.name} size={26} className="rounded-md" />;

  const tools = (
    [
      { value: "chat", label: "Chat", icon: <MessageSquare className="h-4 w-4" /> },
      { value: "agents", label: wv.tabAgents, icon: <Bot className="h-4 w-4" /> },
      { value: "git", label: "Git", icon: <GitBranch className="h-4 w-4" />, badge: project.git?.changedCount ? <Badge tone="warning">{project.git.changedCount}</Badge> : undefined },
      { value: "files", label: wv.tabFiles, icon: <FileText className="h-4 w-4" /> },
      { value: "devtools", label: wv.tabDevTools, icon: <FlaskConical className="h-4 w-4" />, badge: <DevToolsBadge project={project} /> },
      { value: "knowledge", label: wv.tabKnowledge, icon: <BookOpen className="h-4 w-4" /> },
      { value: "settings", label: wv.tabSettings, icon: <Settings2 className="h-4 w-4" />, iconOnly: true },
    ] satisfies TabDef<WorkspaceTab>[]
  ).filter((def) => visibleTabs.includes(def.value));

  const room = useRef<HTMLDivElement>(null);
  // What the names would add to the tray, rather too much than too little: 8px a letter plus the gap to the icon.
  const labels = useToolLabels(room, tools.reduce((w, tool) => w + (tool.iconOnly ? 0 : tool.label.length * 8 + 10), 0));

  // Only with a session behind it: another tool than the chat leaves the slot empty.
  const session = (
    <>
      <ChevronRight aria-hidden className="h-3.5 w-3.5 shrink-0 text-subtle [&:has(+[data-bar-slot]:empty)]:hidden" />
      <BarSlot name="lead" />
    </>
  );

  return (
    <Bar rule>
      <AreaGrip area={pane ? pane.id : MAIN_AREA} />
      {/*
        The widths at which words give way to icons are measured here, without the layout switches and the
        app-wide buttons after it: those sit in the title bar on Windows and in this bar elsewhere (macOS,
        Linux), and the same steps must leave the same room on both.
      */}
      <div className="@container flex min-w-0 flex-1 items-center gap-2">
        {/* Project, then its tools, then the session of the chat: the tools keep their place whatever tool is open. */}
        <div className="flex min-w-0 shrink-0 items-center">
          {temp ? (
            <span className="flex min-w-0 items-center gap-2 pl-1 pr-1">
              {icon}
              {name}
            </span>
          ) : pane ? (
            <span className="flex min-w-0 items-center gap-2 pl-1" onContextMenu={contextItems(projectItems)}>
              {icon}
              <ProjectSwitch pane={pane} current={projectId}>
                {name}
              </ProjectSwitch>
            </span>
          ) : (
            <DropdownMenu
              align="start"
              header={shortPath(project.path, 4)}
              items={projectItems()}
              trigger={
                <button
                  className="flex h-9 min-w-0 shrink-0 items-center gap-2 rounded-md pl-1.5 pr-2.5 transition-colors duration-120 hover:bg-surface-3"
                  aria-label={m.projectMenu(project.name)}
                  onContextMenu={contextItems(projectItems)}
                >
                  {icon}
                  {name}
                  {project.favorite && <Star aria-label={m.favorite} className="h-3.5 w-3.5 shrink-0 fill-warning text-warning" />}
                </button>
              }
            />
          )}
        </div>

        {toolsShown && (
          <>
            {/* Names next to the icons only while the bar keeps plenty of room after them (useToolLabels); else the names are tooltips. */}
            <div className="hidden shrink-0 @3xl:flex">
              <TabBar<WorkspaceTab> size="lg" labels={labels} value={workspaceTab} onChange={setWorkspaceTab} tabs={tools} />
            </div>
            {/* A narrow bar (split view) has no room for the tray: the open tool as a chip with the others in its menu. */}
            <div className="shrink-0 @3xl:hidden">
              <DropdownMenu
                align="start"
                header={m.toolbar}
                items={tools.map((tool) => ({ label: tool.label, icon: tool.icon, hint: tool.value === workspaceTab ? m.open : undefined, onSelect: () => setWorkspaceTab(tool.value) }))}
                trigger={
                  <button className={cn(BAR_CHIP, "gap-1.5 px-2.5 [&>svg:first-child]:text-accent")} aria-label={m.toolbar} title={tools.find((tool) => tool.value === workspaceTab)?.label}>
                    {tools.find((tool) => tool.value === workspaceTab)?.icon}
                    <ChevronDown className="h-3.5 w-3.5 text-muted" />
                  </button>
                }
              />
            </div>
          </>
        )}
        <div ref={room} className="flex min-w-0 flex-1 items-center gap-1.5">
          {session}
        </div>

        {!pane && split && (
          <Tooltip content={m.mainAreaTooltip}>
            <span className="hidden shrink-0 @5xl:inline-flex">
              <Badge tone="accent">{m.mainArea}</Badge>
            </span>
          </Tooltip>
        )}
        {project.parentId && (
          <Button size="md" variant="outline" className="h-9 shrink-0 gap-1.5" onClick={() => useAgentReview.getState().request(projectId)} title={m.finishAgentTitle} aria-label={m.finishAgent}>
            <GitMerge className="h-4 w-4" />
            <span className="hidden @6xl:inline">{m.finishAgent}</span>
          </Button>
        )}
        {!temp && (
          <DropdownMenu
            header={m.profileHeader}
            trigger={
              <button className={cn(BAR_CHIP, "shrink-0 px-2.5")} aria-label={m.profileAria(PROFILE_INFO[project.profile].label)} title={m.profileChange}>
                <ProfileIcon profile={project.profile} />
                <span className="hidden @4xl:inline">{PROFILE_INFO[project.profile].label}</span>
              </button>
            }
            items={PROFILE_IDS.map((p) => ({
              label: `${PROFILE_INFO[p].label}${p === project.profile ? m.active : ""}`,
              disabled: (p === "autonomous" && sandboxOnly) || (p === "auto" && !autoOffered && project.profile !== p),
              hint: p === "autonomous" && sandboxOnly ? "sandbox-only" : p === "auto" && !autoOffered && project.profile !== p ? t.projects.profile.autoUnavailableShort : undefined,
              icon: <ProfileIcon profile={p} />,
              onSelect: () => void setProfile(p),
            }))}
          />
        )}
        <BarSlot name="actions" />
        {pane && (
          <>
            <BarDivider />
            <PaneActions pane={pane} />
          </>
        )}
      </div>
      {controls && (
        <>
          {!hasTitleBar && <BarDivider />}
          <InTitleBar>
            {temp ? <SplitButton /> : <LayoutToggles project={project} />}
            <RemoteControlButton project={project} compact={hasTitleBar} />
          </InTitleBar>
          {/* App-wide switches, apart from the project's own controls. */}
          <AppButtons divider />
        </>
      )}
    </Bar>
  );
}

/** Free width the bar must keep after the names of the tools came in, and below which they go again. */
const LABELS_SHOW_ROOM = 260;
const LABELS_KEEP_ROOM = 120;

/**
 * Whether the tools in the bar show their names: only while the room next to the session (`room`, the
 * stretch between the session and the controls on the right) stays generous with them. The owner wants
 * the names, but not at the price of a crowded bar. Decided with a session in the bar; another tool
 * than the chat has none and keeps the last answer, so the tray does not change when the tool does.
 */
function useToolLabels(room: RefObject<HTMLDivElement | null>, labelWidth: number): boolean {
  const [labels, setLabels] = useState(false);
  useLayoutEffect(() => {
    const el = room.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const lead = el.querySelector<HTMLElement>('[data-bar-slot="lead"] > *');
      if (!lead) return;
      const free = el.clientWidth - lead.offsetWidth;
      setLabels((shown) => (shown ? free >= LABELS_KEEP_ROOM : free >= labelWidth + LABELS_SHOW_ROOM));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    // The session arrives through a portal and changes with its title and remarks.
    const mo = new MutationObserver(() => {
      const lead = el.querySelector<HTMLElement>('[data-bar-slot="lead"] > *');
      if (lead) ro.observe(lead);
      measure();
    });
    mo.observe(el, { childList: true, subtree: true });
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, [room, labelWidth]);
  return labels;
}

/** Projects to pick for a split pane: favourites first, then the most recently opened. Agents come with their main project. */
export function useProjectChoices() {
  const projects = useProjects();
  const list = (projects.data ?? [])
    .filter((p) => !p.parentId)
    .sort((a, b) => Number(b.favorite) - Number(a.favorite) || (b.lastOpenedAt ?? "").localeCompare(a.lastOpenedAt ?? "") || a.name.localeCompare(b.name));
  return { projects: list, all: projects.data ?? [], loading: projects.isPending };
}

/** The name of a split pane's project, as a menu to show another project there. */
function ProjectSwitch({ pane, current, children }: { pane: SplitPane; current: string; children: ReactNode }) {
  const { projects, all } = useProjectChoices();
  const setPane = useUi((s) => s.setSplitPane);
  const root = all.find((p) => p.id === current)?.parentId ?? current;
  const agents = all.filter((p) => p.parentId === root);
  return (
    <DropdownMenu
      align="start"
      header={m.projectInArea}
      trigger={
        <button className="-mx-1 flex min-w-0 items-center gap-1 rounded-md px-1 py-0.5 hover:bg-surface-3" aria-label={m.switchProject}>
          {children}
          <ChevronDown className="ml-1.5 h-3.5 w-3.5 shrink-0 text-muted" />
        </button>
      }
      items={[
        ...projects.slice(0, 25).map((p) => ({
          label: p.name,
          hint: p.id === current ? m.open : p.favorite ? m.favorite : undefined,
          disabled: p.id === current,
          icon: <ProjectIcon id={p.id} name={p.name} size={16} className="rounded" />,
          onSelect: () => setPane(pane.id, p.id),
        })),
        ...agents
          .filter((a) => a.id !== current)
          .map((a) => ({ label: m.agent(agentLabel(a)), icon: <Bot className="h-3.5 w-3.5 text-accent" />, onSelect: () => setPane(pane.id, a.id) })),
        { label: m.pickOther, icon: <Columns2 className="h-3.5 w-3.5" />, onSelect: () => setPane(pane.id, null) },
      ]}
    />
  );
}

/** Swap with the main area, or close the pane; its session keeps running. */
export function PaneActions({ pane }: { pane: SplitPane }) {
  const promote = useUi((s) => s.promoteSplitPane);
  const close = useUi((s) => s.closeSplitPane);
  return (
    <div className="flex shrink-0 items-center gap-0.5">
      {pane.projectId && (
        <Tooltip content={m.promoteTooltip}>
          <Button size="icon-sm" variant="ghost" aria-label={m.promote} onClick={() => promote(pane.id)}>
            <Maximize2 className="h-4 w-4" />
          </Button>
        </Tooltip>
      )}
      <Tooltip content={m.closeTooltip}>
        <Button size="icon-sm" variant="ghost" aria-label={m.closeArea} onClick={() => close(pane.id)}>
          <X className="h-4 w-4" />
        </Button>
      </Tooltip>
    </div>
  );
}
