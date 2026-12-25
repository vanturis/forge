import { useEffect, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download, RefreshCw, TrendingUp, Waypoints } from "lucide-react";
import { enabledAgents, loginDaysLeft, PROVIDER_NAMES, type ProviderId, type UsageWindow } from "@forge/protocol";
import { AuthorAvatar } from "@/components/git/AuthorAvatar";
import { ProviderLogo } from "@/components/providers/ProviderLogo";
import { claudeAccountItems } from "@/components/settings/ClaudeLoginDialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, type MenuItem } from "@/components/ui/dropdown";
import { Figure, ThinBar, toneFill, toneText, usageTone } from "@/components/ui/meter";
import { PixelUsage } from "@/components/ui/pixel-scene";
import { IconTile } from "@/components/ui/misc";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { providerPlan, refreshProviderUsage, useProviderUsage } from "@/components/usage/ProviderUsage";
import { usageItems } from "@/components/usage/UsageWindows";
import { agentOf } from "@/lib/agents";
import { contextItems } from "@/lib/context-menu";
import { call, useClaudeSetup, useClaudeUpdate, useDiagnostics, useGitHubAccount, useLiveSessions, useSettings, useUsage } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { uiSound } from "@/lib/ui-sounds";
import { isWorking } from "@/lib/working";
import { forecastLabel, forecastSentence } from "@/lib/usage-forecast";
import { cn, formatPercent, planLabel, relativeTime } from "@/lib/utils";
import { toast } from "@/stores/toast";
import { useUi, type UsageCardOwner } from "@/stores/ui";
import { TokenRateChip } from "./TokenRate";
import { locale, t } from "@/i18n";

const ts = t.layout.sidebar;

/** the notice that the Claude sign-in ends soon was shown in this window */
let loginWarned = false;

const ownerName = (o: UsageCardOwner) => (o === "claude" ? "Claude Code" : PROVIDER_NAMES[o]);

/** Whose usage the card can show: everyone switched on. From the settings, so no tool starts for it. */
export function useUsageOwners(): UsageCardOwner[] {
  return enabledAgents(useSettings().data);
}

/** What the card shows of one of them. */
interface CardData {
  line: string;
  windows: UsageWindow[];
  loadingLine: boolean;
  loadingUsage: boolean;
  /** below the windows */
  note: string | null;
  items: () => MenuItem[];
}

/** The plan and its limits at the bottom of the sidebar. A click on the mark goes on to the next provider. */
export function UsageCard({ rail = false }: { rail?: boolean }) {
  const owners = useUsageOwners();
  const wanted = useUi((s) => s.usageCard);
  const owner = owners.includes(wanted) ? wanted : owners[0]!;
  // Read ahead once after the start, so the click on the mark shows numbers at once; only a shown card keeps asking.
  useProviderUsage(owners.some((o) => o !== "claude"), owner !== "claude");
  return owner === "claude" ? <ClaudeUsageCard rail={rail} owners={owners} /> : <ProviderUsageCard key={owner} id={owner} rail={rail} owners={owners} />;
}

function ClaudeUsageCard({ rail, owners }: { rail: boolean; owners: UsageCardOwner[] }) {
  const diag = useDiagnostics();
  const setup = useClaudeSetup().data;
  const usage = useUsage();
  const qc = useQueryClient();
  const openSettings = useUi((s) => s.openSettings);
  const d = diag.data;
  let line = ts.statusUnknown;
  if (d) {
    if (!d.claude.found && setup?.task === "install" && setup.phase === "running") line = ts.installing;
    else if (!d.claude.found) line = ts.cliMissing;
    else if (!d.auth.loggedIn) line = ts.notLoggedIn;
    else line = planLabel(d.auth) ?? d.auth.authMethod ?? ts.loggedIn;
  }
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
  return (
    <Card
      owner="claude"
      owners={owners}
      rail={rail}
      line={line}
      windows={usage.data?.available ? usage.data.windows.slice(0, 3) : []}
      loadingLine={diag.isPending}
      loadingUsage={usage.isPending}
      note={loginDays !== null ? t.usage.loginEnds.short(loginDays) : null}
      items={() => [...(d?.auth.loggedIn ? usageItems(qc, () => openSettings("usage")) : []), ...claudeAccountItems(d, () => openSettings("providers"))]}
      footer={<ClaudeUpdateButton />}
    />
  );
}

function ProviderUsageCard({ id, rail, owners }: { id: ProviderId; rail: boolean; owners: UsageCardOwner[] }) {
  const qc = useQueryClient();
  const usage = useProviderUsage();
  const openSettings = useUi((s) => s.openSettings);
  const u = usage.data?.find((x) => x.provider === id);
  const line = u ? (u.error ? ts.usageMissing : (providerPlan(u) ?? ts.loggedIn)) : usage.isError ? ts.usageMissing : ts.notLoggedIn;
  return (
    <Card
      owner={id}
      owners={owners}
      rail={rail}
      line={line}
      windows={u?.windows.slice(0, 3) ?? []}
      loadingLine={usage.isPending}
      loadingUsage={usage.isPending}
      note={null}
      items={() => [
        { label: t.usage.refresh, icon: <RefreshCw className="h-3.5 w-3.5" />, onSelect: () => void refreshProviderUsage(qc) },
        { label: t.usage.viewForecast, icon: <TrendingUp className="h-3.5 w-3.5" />, onSelect: () => openSettings("usage") },
        { label: ts.providerSettings, icon: <Waypoints className="h-3.5 w-3.5" />, onSelect: () => openSettings("providers") },
      ]}
    />
  );
}

/** Keyed: the next mark pops in when the card changes hands. */
function SmallMark({ owner }: { owner: UsageCardOwner }) {
  return (
    <span key={owner} className="grid animate-pop-in place-items-center">
      <ProviderLogo id={owner} className="h-5 w-5" />
    </span>
  );
}

function Card({ owner, owners, rail, line, windows, loadingLine, loadingUsage, note, items, footer }: CardData & { owner: UsageCardOwner; owners: UsageCardOwner[]; rail: boolean; footer?: ReactNode }) {
  const name = ownerName(owner);
  // Its robot forges while a session of this provider really works.
  const working = (useLiveSessions().data ?? []).some((s) => agentOf(s) === owner && isWorking(s.status));
  const header = `${name} · ${line}`;
  const github = useGitHubAccount().data;
  const show = (next: UsageCardOwner) => {
    uiSound("switch");
    useUi.getState().showUsageOf(next);
  };
  const next = owners[(owners.indexOf(owner) + 1) % owners.length]!;
  const all = (): MenuItem[] => [
    ...(owners.length > 1 ? owners.map((o): MenuItem => ({ label: ownerName(o), icon: <ProviderLogo id={o} className="h-4 w-4" />, checked: o === owner, onSelect: () => show(o) })) : []),
    ...items().map((x, i) => (i === 0 && owners.length > 1 ? { ...x, separatorBefore: true } : x)),
    // Its picture stood in the head of the card; beside the plan it read as the Claude account.
    ...(github
      ? [{ label: ts.githubAs(github.login), icon: <AuthorAvatar name={github.name ?? github.login} url={github.avatarUrl} className="h-3.5 w-3.5" />, onSelect: () => useUi.getState().openSettings("github") }]
      : []),
  ];
  const top = primaryWindow(windows);
  const others = windows.filter((w) => w !== top);
  if (rail) {
    const tone = top ? usageTone(top.utilization) : "ok";
    return (
      <div onContextMenu={contextItems(all)}>
        <DropdownMenu
          align="start"
          header={header}
          items={all()}
          trigger={
            <button className="flex flex-col items-center gap-1 rounded-lg px-1 py-1 focus-visible:outline-none" aria-label={`${name}, ${line}`} title={top ? `${header}\n${top.label}: ${formatPercent(top.utilization)} %` : header}>
              <IconTile>
                <SmallMark owner={owner} />
              </IconTile>
              {loadingUsage ? <Skeleton className="h-2.5 w-7" /> : top && <span className={cn("text-caption tabular-nums", tone === "ok" ? "text-muted" : toneText(tone))}>{formatPercent(top.utilization)} %</span>}
            </button>
          }
        />
      </div>
    );
  }
  const summary = (
    // The menu hands focus back to the button when it closes; the global focus outline would frame the card.
    <button className="flex w-full flex-col text-left focus-visible:outline-none" title={ts.cardTitle(name)}>
      <div className="flex h-8 w-full items-center gap-2">
        {/* Room for the mark, which is a button of its own above this one. */}
        <span aria-hidden className="h-5 w-5 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-body font-semibold">{name}</span>
        {loadingLine ? (
          <SkeletonRegion label={ts.loadingAccount} className="flex shrink-0 items-center">
            <Skeleton className="h-2.5 w-14" />
          </SkeletonRegion>
        ) : (
          <span className="max-w-[60%] shrink-0 truncate text-small text-subtle">{line}</span>
        )}
      </div>
      {loadingUsage ? (
        <SkeletonRegion label={ts.loadingUsage} className="flex w-full flex-col">
          <Skeleton className="mt-[46px] h-2.5 w-full rounded-none" />
          <div className="mt-2.5 flex h-5 items-center justify-between">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-4 w-11" />
          </div>
        </SkeletonRegion>
      ) : (
        top && (
          <div key={owner} className="flex w-full animate-fade-in flex-col" aria-label={ts.usageLabel}>
            <UsageHero w={top} owner={owner} working={working} />
            {others.length > 0 && (
              <div className="mt-2 flex flex-col gap-1.5">
                {others.map((w) => (
                  <UsageRow key={w.key} w={w} claude={owner === "claude"} />
                ))}
              </div>
            )}
          </div>
        )
      )}
      {note && <div className="mt-2 text-caption text-warning">{note}</div>}
    </button>
  );
  return (
    // No box around it: the card is the foot of the sidebar, and its meter the only picture.
    <div className="clear-card relative mx-2.5 mb-1.5 mt-2.5 flex flex-col gap-3 rounded-xl p-2.5 transition-colors duration-120 hover:bg-surface" onContextMenu={contextItems(all)}>
      <DropdownMenu align="start" header={header} items={all()} trigger={summary} />
      {owners.length > 1 ? (
        <button type="button" onClick={() => show(next)} aria-label={ts.showUsageOf(ownerName(next))} title={ts.showUsageOf(ownerName(next))} className="absolute left-2.5 top-4 grid h-5 w-5 place-items-center rounded-sm transition-transform duration-120 hover:scale-110 active:scale-90">
          <SmallMark owner={owner} />
        </button>
      ) : (
        <span className="pointer-events-none absolute left-2.5 top-4 grid h-5 w-5 place-items-center">
          <SmallMark owner={owner} />
        </span>
      )}
      {footer}
    </div>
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

function usageTitle(w: UsageWindow, claude: boolean): string {
  return [w.resetsAt ? resetText(w.resetsAt) : null, w.forecast || claude ? forecastSentence(w) : null].filter(Boolean).join("\n");
}

/**
 * The week across all models is always the large one, so the card does not reorder when a model's window
 * overtakes it (owner's wish); the others keep the sidecar's order below. Without it, the first window.
 */
export function primaryWindow(windows: UsageWindow[]): UsageWindow | undefined {
  return windows.find((w) => w.key === "seven_day") ?? windows[0];
}

/**
 * The main window: its share as glowing iron with the robot at work on it, and below in one line what it is,
 * when it resets (or, near the limit, the forecast) and the number, with the live output beside it.
 */
function UsageHero({ w, owner, working }: { w: UsageWindow; owner: UsageCardOwner; working: boolean }) {
  const value = Math.min(100, Math.max(0, w.utilization));
  const tone = usageTone(w.utilization);
  const warn = useSettings().data?.limitWarnings ?? true;
  const forecast = warn ? forecastLabel(w) : null;
  return (
    <div title={usageTitle(w, owner === "claude")} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={w.label}>
      <PixelUsage value={value} working={working} className={tone === "danger" ? "text-danger" : "text-accent"} />
      <div className="mt-2 flex items-end justify-between gap-2">
        <span className="min-w-0 flex-1">
          <span className="flex h-5 items-center gap-2 text-small text-muted">
            <span className="truncate">{w.label}</span>
            <TokenRateChip agent={owner} />
          </span>
          <span className={cn("block truncate text-caption tabular-nums", forecast?.limit ? "text-warning" : "text-subtle")}>{forecast?.limit ? forecast.text : w.resetsAt ? resetShort(w.resetsAt) : ""}</span>
        </span>
        <Figure value={formatPercent(w.utilization)} tone={tone} />
      </div>
    </div>
  );
}

/** Any other window: name, a thin bar and the share on one line. */
function UsageRow({ w, claude }: { w: UsageWindow; claude: boolean }) {
  const value = Math.min(100, Math.max(0, w.utilization));
  const tone = usageTone(w.utilization);
  const warn = useSettings().data?.limitWarnings ?? true;
  const forecast = warn ? forecastLabel(w) : null;
  return (
    <div title={usageTitle(w, claude)} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={w.label}>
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
