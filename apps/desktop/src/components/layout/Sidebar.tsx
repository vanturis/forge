import { ArrowUpCircle, Download, MessageSquareDashed, Menu, PanelLeft, Plus, Search } from "lucide-react";
import { isTmpChat } from "@forge/protocol";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import { loginDaysLeft, type UsageWindow } from "@forge/protocol";
import { usageItems } from "@/components/usage/UsageWindows";
import { forecastLabel, forecastSentence } from "@/lib/usage-forecast";
import { call, useAppUpdate, useClaudeSetup, useClaudeUpdate, useDiagnostics, useGitHubAccount, useLiveSessions, useProjects, useSettings, useUsage } from "@/lib/queries";
import { AuthorAvatar } from "@/components/git/AuthorAvatar";
import { errorMessage } from "@/lib/rpc";
import { toast } from "@/stores/toast";
import { Button } from "@/components/ui/button";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { Figure, SegmentedBar, ThinBar, toneFill, toneText, usageTone } from "@/components/ui/meter";
import { IconTile } from "@/components/ui/misc";
import { DropdownMenu } from "@/components/ui/dropdown";
import { claudeAccountItems } from "@/components/settings/ClaudeLoginDialog";
import { contextItems } from "@/lib/context-menu";
import { SIDEBAR_RAIL_WIDTH, SIDEBAR_WIDTH, useUi, type View } from "@/stores/ui";
import { cn, formatPercent, planLabel, relativeTime } from "@/lib/utils";
import { Logo } from "./Logo";
import { AppUpdateCard } from "./AppUpdate";
import { splitProjects } from "@/lib/project-tree";
import { openTempChat } from "@/lib/temp-chat";
import { NAV } from "./nav";
import { openGroups, OpenSessions, sessionDotClass, SplitViewEntry } from "./OpenSessions";
import { groupOf, groupTabs } from "@/lib/session-tabs";
import { isWorking } from "@/lib/working";
import { ProjectIcon } from "@/components/projects/ProjectIcon";
import { TempChatIcon } from "@/components/workspace/TempChat";
import { SearchField } from "./SearchField";
import { DevChannelBadge } from "./DevChannelBadge";
import { SupportButton } from "@/components/settings/SupportSettings";
import { ErrorBoundary } from "./ErrorBoundary";
import { TokenRateChip } from "./TokenRate";
import { ClaudeMark } from "@/components/workspace/ClaudeMark";
import { hasTitleBar } from "@/lib/title-bar";
import { locale, t } from "@/i18n";

/** The chosen entry: its background is the indicator that slides between the rows (NavIndicator). */
const NAV_ACTIVE = "text-fg [&>svg:first-child]:text-accent";
const NAV_ROW = "relative flex h-9 items-center gap-3 rounded-md text-ui font-medium transition-[color,background-color,box-shadow,transform] duration-120 active:scale-[0.98]";
const RAIL_BUTTON = "relative grid h-9 w-9 shrink-0 place-items-center rounded-md transition-[color,background-color,box-shadow,transform] duration-120 active:scale-[0.96]";

export function Sidebar() {
  const view = useUi((s) => s.view);
  const setView = useUi((s) => s.setView);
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
  const hasOpen = liveCount > 0 || (activeProjectId !== null && (view === "workspace" || hasSplit));
  const counts: Partial<Record<View, { n: number; label: string }>> = {
    projects: { n: list.length, label: t.layout.sidebar.projectCount(list.length) },
    sessions: { n: liveCount, label: t.layout.sidebar.openSessionCount(liveCount) },
  };
  const isActive = (v: View) => view === v || (v === "projects" && view === "workspace");
  const activeIndex = NAV.findIndex((n) => isActive(n.view));
  const menu = contextItems(() => [
    { label: rail ? t.layout.sidebar.expand : t.layout.sidebar.collapse, icon: <PanelLeft className="h-3.5 w-3.5" />, hint: t.layout.actions.ctrl("B"), onSelect: () => toggleSidebar() },
  ]);

  // One frame for both states: its width slides, the content inside keeps its own width and fades in.
  const frame = (width: number, className: string, children: ReactNode) => (
    <aside
      style={{ width }}
      className="shrink-0 select-none overflow-hidden rounded-2xl border border-border bg-shell-side shadow-sm transition-[width] duration-200 ease-snappy"
      onContextMenu={menu}
    >
      <div key={width} style={{ width: width - 2 }} className={cn("flex h-full animate-fade-in flex-col", className)}>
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
                onClick={() => setView(n.view)}
                aria-current={active ? "page" : undefined}
                aria-label={n.label}
                title={count && count.n > 0 ? `${n.label}\n${count.label}` : n.label}
                className={cn(RAIL_BUTTON, active ? NAV_ACTIVE : "text-muted hover:bg-surface-2 hover:text-fg")}
              >
                <n.Icon className="h-4.5 w-4.5" />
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
        <ClaudeStatusCard rail />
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
              onClick={() => setView(n.view)}
              aria-current={active ? "page" : undefined}
              title={badge?.label}
              // Same weight active or not: a bolder label would make the text jump.
              className={cn(NAV_ROW, "px-2.5", active ? NAV_ACTIVE : "text-muted hover:bg-surface-2 hover:text-fg")}
            >
              <n.Icon className="h-4.5 w-4.5 shrink-0" />
              <span className="flex-1 text-left">{n.label}</span>
              {badge && <span className={cn("inline-grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-caption tabular-nums", active ? "bg-fg/10 text-fg" : "bg-surface-3 text-muted")}>{badge.n}</span>}
            </button>
          );
        })}
      </nav>

      <div className="min-h-0 flex-1 overflow-y-auto px-2.5 pt-4">
        <div className="flex items-center justify-between pb-1 pl-2.5 pr-0.5">
          <span className="text-caption font-semibold uppercase tracking-[0.08em] text-subtle">{t.layout.sidebar.opened}</span>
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
          <>
            <p className="px-2.5 pb-3 text-small text-subtle">{t.layout.sidebar.noneOpen}</p>
            <Button
              variant="outline"
              onClick={() => setNewProject("import")}
              className="h-9 w-full justify-start gap-3 border-dashed px-2.5 text-body font-normal text-muted shadow-none hover:border-border-strong hover:bg-transparent hover:text-fg"
            >
              <Plus className="h-4 w-4" /> {t.layout.sidebar.addProject}
            </Button>
            <Button
              variant="outline"
              onClick={() => void openTempChat()}
              title={t.layout.sidebar.tempChatTitle}
              className="mt-1.5 h-9 w-full justify-start gap-3 border-dashed px-2.5 text-body font-normal text-muted shadow-none hover:border-border-strong hover:bg-transparent hover:text-fg"
            >
              <MessageSquareDashed className="h-4 w-4" /> {t.layout.sidebar.tempChat}
            </Button>
          </>
        )}
      </div>

      <ClaudeStatusCard />
      <DevChannelBadge />
    </>,
  );
}

/** The mark behind the chosen entry of the navigation; it slides to the next one. Rows are 36px with 2px between them. */
function NavIndicator({ index, className }: { index: number; className?: string }) {
  if (index < 0) return null;
  return <span aria-hidden className={cn("pointer-events-none absolute h-9 rounded-md bg-surface-3 shadow-xs transition-transform duration-200 ease-snappy", className)} style={{ transform: `translateY(${index * 38}px)` }} />;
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
  if (live.isPending || projects.isPending)
    return (
      <SkeletonRegion label={t.layout.openSessions.loading} className="flex flex-col gap-1">
        <Skeleton className="h-9 w-9 rounded-lg" />
        <Skeleton className="h-9 w-9 rounded-lg" />
      </SkeletonRegion>
    );
  const active = activeProjectId ? groupOf(activeProjectId, projects.data) : null;
  const groups = openGroups(groupTabs(live.data ?? [], null, projects.data), active && { id: active.id, name: active.name });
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
            {lead && <span aria-hidden className={cn("absolute right-1 top-1 h-2 w-2 rounded-full ring-2 ring-sidebar", sessionDotClass(lead))} />}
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

/** the notice that the Claude sign-in ends soon was shown in this window */
let loginWarned = false;

function ClaudeStatusCard({ rail = false }: { rail?: boolean }) {
  const diag = useDiagnostics();
  const setup = useClaudeSetup().data;
  const usage = useUsage();
  const qc = useQueryClient();
  const openSettings = useUi((s) => s.openSettings);
  const d = diag.data;
  let line = t.layout.sidebar.statusUnknown;
  if (d) {
    if (!d.claude.found && setup?.task === "install" && setup.phase === "running") {
      line = t.layout.sidebar.installing;
    } else if (!d.claude.found) {
      line = t.layout.sidebar.cliMissing;
    } else if (!d.auth.loggedIn) {
      line = t.layout.sidebar.notLoggedIn;
    } else {
      line = planLabel(d.auth) ?? d.auth.authMethod ?? t.layout.sidebar.loggedIn;
    }
  }
  const windows = usage.data?.available ? usage.data.windows.slice(0, 3) : [];
  const loginDays = d?.auth.loggedIn ? loginDaysLeft(usage.data) : null;
  // Said once per start; the card and the usage views keep showing it.
  useEffect(() => {
    if (loginDays === null || loginWarned) return;
    loginWarned = true;
    toast.notify({
      tone: "warning",
      title: t.usage.loginEnds.title(loginDays),
      duration: 12_000,
      action: { label: t.usage.loginEnds.action, onClick: () => useUi.getState().openClaudeLogin("switch") },
    });
  }, [loginDays]);
  const items = () => [...(d?.auth.loggedIn ? usageItems(qc, () => openSettings("claude")) : []), ...claudeAccountItems(d, () => openSettings("claude"))];
  const top = primaryWindow(windows);
  const others = windows.filter((w) => w !== top);
  if (rail) {
    const tone = top ? usageTone(top.utilization) : "ok";
    return (
      <div onContextMenu={contextItems(items)}>
        <DropdownMenu
          align="start"
          header={d?.auth.loggedIn ? `Claude Code · ${line}` : "Claude Code"}
          items={items()}
          trigger={
            <button className="flex flex-col items-center gap-1 rounded-lg px-1 py-1 focus-visible:outline-none" aria-label={`Claude Code, ${line}`} title={top ? `Claude Code · ${line}\n${top.label}: ${formatPercent(top.utilization)} %` : `Claude Code · ${line}`}>
              <IconTile>
                <ClaudeMark size={24} />
              </IconTile>
              {usage.isPending ? <Skeleton className="h-2.5 w-7" /> : top && <span className={cn("text-caption tabular-nums", tone === "ok" ? "text-muted" : toneText(tone))}>{formatPercent(top.utilization)} %</span>}
            </button>
          }
        />
      </div>
    );
  }
  const summary = (
    // The menu hands focus back to the button when it closes; the global focus outline would frame the card.
    <button className="flex flex-col gap-4 text-left focus-visible:outline-none" title={t.layout.sidebar.cardTitle}>
      <div className="flex w-full items-center gap-3">
        <IconTile>
          <ClaudeMark size={28} />
        </IconTile>
        <div className="min-w-0 flex-1">
          <div className="text-ui font-semibold leading-tight">Claude Code</div>
          {diag.isPending ? (
            <SkeletonRegion label={t.layout.sidebar.loadingClaude} className="mt-1 flex h-4 items-center">
              <Skeleton className="h-2.5 w-20" />
            </SkeletonRegion>
          ) : (
            <div className="mt-0.5 flex h-4 min-w-0 items-center text-small text-muted">
              <span className="truncate">{line}</span>
            </div>
          )}
        </div>
        <GitHubAvatar />
      </div>
      {usage.isPending ? (
        <SkeletonRegion label={t.layout.sidebar.loadingUsage} className="flex w-full flex-col gap-2">
          <div className="flex h-4.5 items-end justify-between">
            <Skeleton className="h-3 w-14" />
            <Skeleton className="h-4 w-11" />
          </div>
          <Skeleton className="h-2 w-full rounded-[3px]" />
          <Skeleton className="mt-1 h-2.5 w-24" />
        </SkeletonRegion>
      ) : (
        top && (
          <div className="flex w-full flex-col gap-3.5" aria-label={t.layout.sidebar.usageLabel}>
            <UsageHero w={top} />
            {others.length > 0 && (
              <div className="flex flex-col gap-2 border-t border-border pt-3">
                {others.map((w) => (
                  <UsageRow key={w.key} w={w} />
                ))}
              </div>
            )}
          </div>
        )
      )}
      {loginDays !== null && <div className="text-caption text-warning">{t.usage.loginEnds.short(loginDays)}</div>}
    </button>
  );
  return (
    <>
      <AppUpdateCard />
      <div
        className="mx-2.5 mb-2.5 mt-2.5 flex flex-col gap-4 rounded-xl border border-border bg-surface-2 p-3.5 shadow-sm transition-colors duration-120 hover:border-border-strong"
        onContextMenu={contextItems(items)}
      >
        <DropdownMenu align="start" header={d?.auth.loggedIn ? `Claude Code · ${line}` : "Claude Code"} items={items()} trigger={summary} />
        <ClaudeUpdateButton />
      </div>
    </>
  );
}

/** Picture of the signed-in GitHub account; nothing without a login. */
function GitHubAvatar() {
  const account = useGitHubAccount();
  if (account.isPending) return <Skeleton className="h-7 w-7 shrink-0 rounded-full" />;
  const a = account.data;
  if (!a) return null;
  return (
    <span title={t.layout.sidebar.githubAs(a.login)}>
      <AuthorAvatar name={a.name ?? a.login} url={a.avatarUrl} className="h-7 w-7 ring-2 ring-fg/10" />
    </span>
  );
}

function ClaudeUpdateButton() {
  const update = useClaudeUpdate();
  const setup = useClaudeSetup();
  const updating = setup.data?.task === "update" && setup.data.phase === "running";
  const info = update.data;
  if (!updating && !info?.available) return null;
  return (
    <Button
      size="sm"
      variant="primary"
      className="h-9 w-full"
      loading={updating}
      disabled={setup.data?.phase === "running"}
      title={info ? t.layout.sidebar.claudeUpdateTitle(info.installed ?? t.layout.sidebar.unknown, info.latest ?? "", info.channel) : undefined}
      onClick={() => call("claude.update", {}).catch((e: unknown) => toast.error(t.layout.sidebar.updateNotStarted, errorMessage(e)))}
    >
      {updating ? t.layout.sidebar.claudeUpdating : (
        <>
          <Download className="h-3.5 w-3.5 shrink-0" /> <span className="min-w-0 truncate">{t.layout.sidebar.claudeUpdateShort(info?.latest ?? "")}</span>
        </>
      )}
    </Button>
  );
}

/** Tooltip of a usage bar; the stored reset time can already lie in the past until the next update. */
export function resetText(resetsAt: string, now = Date.now()): string {
  const at = new Date(resetsAt).toLocaleString(locale, { weekday: "short", hour: "2-digit", minute: "2-digit" });
  const when = relativeTime(resetsAt, now);
  const left = new Date(resetsAt).getTime() - now;
  if (left <= 0) return t.layout.sidebar.wasReset(when, at);
  // relativeTime says "just now" below 45 seconds, for a reset ahead that reads as "soon".
  return left < 45_000 ? t.layout.sidebar.resetSoon(at) : t.layout.sidebar.willReset(when, at);
}

function usageTitle(w: UsageWindow): string {
  return [w.resetsAt ? resetText(w.resetsAt) : null, forecastSentence(w)].filter(Boolean).join("\n");
}

/**
 * The week across all models is always the large one, so the card does not reorder when a model's window
 * overtakes it (owner's wish); the others keep the sidecar's order below. Without it, the first window.
 */
export function primaryWindow(windows: UsageWindow[]): UsageWindow | undefined {
  return windows.find((w) => w.key === "seven_day") ?? windows[0];
}

/**
 * The main window, large: name and share, a segmented meter, and below it when it
 * resets (or, near the limit, the forecast) with the live output beside it.
 */
function UsageHero({ w }: { w: UsageWindow }) {
  const value = Math.min(100, Math.max(0, w.utilization));
  const tone = usageTone(w.utilization);
  const warn = useSettings().data?.limitWarnings ?? true;
  const forecast = warn ? forecastLabel(w) : null;
  return (
    <div title={usageTitle(w)} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={w.label}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 truncate text-small text-muted">{w.label}</span>
        <Figure value={formatPercent(w.utilization)} tone={tone} />
      </div>
      <SegmentedBar value={value} tone={tone} className="mt-2.5" />
      <div className="mt-2 flex h-5 items-center justify-between gap-2">
        {forecast?.limit ? (
          <span className="min-w-0 truncate text-caption tabular-nums text-warning">{forecast.text}</span>
        ) : (
          <span className="min-w-0 truncate text-caption text-subtle">{w.resetsAt ? resetShort(w.resetsAt) : ""}</span>
        )}
        <TokenRateChip />
      </div>
    </div>
  );
}

/** Any other window: name, a thin bar and the share on one line. */
function UsageRow({ w }: { w: UsageWindow }) {
  const value = Math.min(100, Math.max(0, w.utilization));
  const tone = usageTone(w.utilization);
  const warn = useSettings().data?.limitWarnings ?? true;
  const forecast = warn ? forecastLabel(w) : null;
  return (
    <div title={usageTitle(w)} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={w.label}>
      <div className="flex items-center gap-3 whitespace-nowrap">
        <span className="w-[76px] shrink-0 truncate text-small text-muted">{w.label}</span>
        <ThinBar value={value} className="flex-1" fill={tone === "ok" ? undefined : toneFill(tone)} />
        <span className={cn("w-11 shrink-0 text-right text-small tabular-nums", tone === "ok" ? "text-fg/80" : toneText(tone))}>{formatPercent(w.utilization)} %</span>
      </div>
      {forecast?.limit && <div className="mt-0.5 truncate text-caption tabular-nums text-warning">{forecast.text}</div>}
    </div>
  );
}

/** "Reset in 2 Tagen": short line under the large figure; the tooltip has the exact time. */
function resetShort(resetsAt: string, now = Date.now()): string {
  const left = new Date(resetsAt).getTime() - now;
  return left < 45_000 ? t.layout.sidebar.resetShortSoon : t.layout.sidebar.resetShort(relativeTime(resetsAt, now));
}
