import { Download, MessageSquareDashed, Plus } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { loginDaysLeft, type UsageWindow } from "@forge/protocol";
import { usageItems } from "@/components/usage/UsageWindows";
import { forecastLabel, forecastSentence } from "@/lib/usage-forecast";
import { call,useClaudeSetup, useClaudeUpdate, useDiagnostics, useGitHubAccount, useLiveSessions, useProjects, useSettings, useUsage } from "@/lib/queries";
import { AuthorAvatar } from "@/components/git/AuthorAvatar";
import { errorMessage } from "@/lib/rpc";
import { toast } from "@/stores/toast";
import { Button } from "@/components/ui/button";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { DropdownMenu } from "@/components/ui/dropdown";
import { claudeAccountItems } from "@/components/settings/ClaudeLoginDialog";
import { contextItems } from "@/lib/context-menu";
import { useUi, type View } from "@/stores/ui";
import { cn, formatPercent, planLabel, relativeTime } from "@/lib/utils";
import { Logo } from "./Logo";
import { AppUpdateCard } from "./AppUpdate";
import { splitProjects } from "@/lib/project-tree";
import { openTempChat } from "@/lib/temp-chat";
import { NAV } from "./nav";
import { OpenSessions, SplitViewEntry } from "./OpenSessions";
import { SearchField } from "./SearchField";
import { DevChannelBadge } from "./DevChannelBadge";
import { SupportButton } from "@/components/settings/SupportSettings";
import { ErrorBoundary } from "./ErrorBoundary";
import { TokenRateChip } from "./TokenRate";
import { ClaudeMark } from "@/components/workspace/ClaudeMark";
import { hasTitleBar } from "@/lib/title-bar";
import { locale, t } from "@/i18n";

export function Sidebar() {
  const view = useUi((s) => s.view);
  const setView = useUi((s) => s.setView);
  const setNewProject = useUi((s) => s.setNewProject);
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

  return (
    <aside className="flex w-64 shrink-0 select-none flex-col overflow-hidden rounded-2xl border border-border bg-shell-side shadow-sm">
      {/* With FORGE's own title bar (Windows) the logo sits up there; search and support stay here. */}
      {!hasTitleBar && (
        <div className="flex items-center px-5 pb-4 pt-5">
          <Logo height={34} />
        </div>
      )}

      <div className={cn("flex items-center gap-1.5 px-3", hasTitleBar && "pt-3")}>
        <div className="min-w-0 flex-1">
          <SearchField />
        </div>
        <SupportButton />
      </div>

      <nav className="flex flex-col gap-0.5 px-3 pt-3" aria-label={t.layout.sidebar.mainNav}>
        {NAV.map((n) => {
          const active = view === n.view || (n.view === "projects" && view === "workspace");
          const count = counts[n.view];
          const badge = count && count.n > 0 ? count : null;
          return (
            <button
              key={n.view}
              onClick={() => setView(n.view)}
              aria-current={active ? "page" : undefined}
              title={badge?.label}
              className={cn(
                // Same weight active or not: a bolder label would make the text jump.
                "flex h-10 items-center gap-3 rounded-full px-3.5 text-ui font-medium transition-[color,background-color,box-shadow,transform] duration-120 active:scale-[0.98]",
                active ? "bg-accent text-accent-fg shadow-md" : "text-muted hover:bg-surface-2 hover:text-fg",
              )}
            >
              <n.Icon className="h-4.5 w-4.5 shrink-0" />
              <span className="flex-1 text-left">{n.label}</span>
              {badge && (
                <span className={cn("inline-grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-caption tabular-nums", active ? "bg-accent-fg/20 text-accent-fg" : "bg-surface-3 text-muted")}>{badge.n}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pt-5">
        <div className="flex items-center justify-between pb-1.5 pl-3.5 pr-1">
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
            <p className="px-3.5 pb-3 text-small text-subtle">{t.layout.sidebar.noneOpen}</p>
            <Button
              variant="outline"
              onClick={() => setNewProject("import")}
              className="h-10 w-full justify-start gap-3 border-dashed px-3.5 text-body-lg font-normal text-muted shadow-none hover:border-border-strong hover:bg-transparent hover:text-fg"
            >
              <Plus className="h-4 w-4" /> {t.layout.sidebar.addProject}
            </Button>
            <Button
              variant="outline"
              onClick={() => void openTempChat()}
              title={t.layout.sidebar.tempChatTitle}
              className="mt-1.5 h-10 w-full justify-start gap-3 border-dashed px-3.5 text-body-lg font-normal text-muted shadow-none hover:border-border-strong hover:bg-transparent hover:text-fg"
            >
              <MessageSquareDashed className="h-4 w-4" /> {t.layout.sidebar.tempChat}
            </Button>
          </>
        )}
      </div>

      <ClaudeStatusCard />
      <DevChannelBadge />
    </aside>
  );
}

/** the notice that the Claude sign-in ends soon was shown in this window */
let loginWarned = false;

function ClaudeStatusCard() {
  const diag = useDiagnostics();
  const setup = useClaudeSetup().data;
  const usage = useUsage();
  const qc = useQueryClient();
  const openSettings = useUi((s) => s.openSettings);
  const d = diag.data;
  let tone = "bg-danger";
  let line = t.layout.sidebar.statusUnknown;
  if (d) {
    if (!d.claude.found && setup?.task === "install" && setup.phase === "running") {
      tone = "bg-warning animate-soft-pulse";
      line = t.layout.sidebar.installing;
    } else if (!d.claude.found) {
      tone = "bg-danger";
      line = t.layout.sidebar.cliMissing;
    } else if (!d.auth.loggedIn) {
      tone = "bg-danger";
      line = t.layout.sidebar.notLoggedIn;
    } else {
      tone = d.apiKeyEnvPresent && !d.apiKeyStripped ? "bg-warning" : "bg-success";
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
  const top = tightest(windows);
  const others = windows.filter((w) => w !== top);
  const summary = (
    // The menu hands focus back to the button when it closes; the global focus outline would frame the card.
    <button className="flex flex-col gap-4 text-left focus-visible:outline-none" title={t.layout.sidebar.cardTitle}>
      <div className="flex w-full items-center gap-3">
        <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-surface-3">
          <ClaudeMark size={18} />
          {!diag.isPending && <span className={cn("absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-surface-2", tone)} />}
        </span>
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
          <div className="flex h-6 items-end justify-between">
            <Skeleton className="h-3 w-14" />
            <Skeleton className="h-5 w-12" />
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
        className="mx-3 mb-3 mt-2.5 flex flex-col gap-4 rounded-xl border border-border bg-surface-2 p-4 shadow-sm transition-colors duration-120 hover:border-border-strong"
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

type Tone = "danger" | "warning" | "normal";

function usageTone(value: number): Tone {
  return value >= 95 ? "danger" : value >= 80 ? "warning" : "normal";
}

function usageTitle(w: UsageWindow): string {
  return [w.resetsAt ? resetText(w.resetsAt) : null, forecastSentence(w)].filter(Boolean).join("\n");
}

function toneText(tone: Tone): string {
  return tone === "danger" ? "text-danger" : tone === "warning" ? "text-warning" : "text-fg";
}

function toneBg(tone: Tone): string {
  return tone === "danger" ? "bg-danger" : tone === "warning" ? "bg-warning" : "bg-accent";
}

/** The window closest to its limit; on a tie the first (the shorter one). */
function tightest(windows: UsageWindow[]): UsageWindow | undefined {
  return windows.reduce<UsageWindow | undefined>((top, w) => (!top || w.utilization > top.utilization ? w : top), undefined);
}

const SEGMENTS = 24;

/**
 * The window closest to its limit, large: name and share, a segmented meter, and below it when it
 * resets (or, near the limit, the forecast) with the live output beside it.
 */
function UsageHero({ w }: { w: UsageWindow }) {
  const value = Math.min(100, Math.max(0, w.utilization));
  const tone = usageTone(w.utilization);
  const filled = value > 0 ? Math.max(1, Math.round((value / 100) * SEGMENTS)) : 0;
  const warn = useSettings().data?.limitWarnings ?? true;
  const forecast = warn ? forecastLabel(w) : null;
  return (
    <div title={usageTitle(w)} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={w.label}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 truncate text-small text-muted">{w.label}</span>
        <span className={cn("shrink-0 text-[22px] font-semibold leading-none tracking-tight tabular-nums", toneText(tone))}>
          {formatPercent(w.utilization)}
          <span className="ml-0.5 text-small font-medium text-muted">%</span>
        </span>
      </div>
      <div className="mt-2.5 flex h-2 gap-[3px]" aria-hidden>
        {Array.from({ length: SEGMENTS }, (_, i) => (
          <span key={i} className={cn("flex-1 rounded-[2px] transition-colors duration-300", i < filled ? toneBg(tone) : "bg-fg/[0.08]")} />
        ))}
      </div>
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
        <div className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-fg/[0.08]">
          <div className={cn("h-full rounded-full", tone === "normal" ? "bg-fg/45" : toneBg(tone))} style={{ width: `${value}%` }} />
        </div>
        <span className={cn("w-11 shrink-0 text-right text-small tabular-nums", tone === "normal" ? "text-fg/80" : toneText(tone))}>{formatPercent(w.utilization)} %</span>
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
