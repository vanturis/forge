import { useEffect, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Download, RefreshCw, TrendingUp, Waypoints } from "lucide-react";
import { loginDaysLeft, PROVIDER_IDS, PROVIDER_NAMES, type ProviderId, type UsageWindow } from "@forge/protocol";
import { AuthorAvatar } from "@/components/git/AuthorAvatar";
import { ProviderLogo } from "@/components/providers/ProviderLogo";
import { claudeAccountItems } from "@/components/settings/ClaudeLoginDialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, type MenuItem } from "@/components/ui/dropdown";
import { Figure, SegmentedBar, ThinBar, toneFill, toneText, usageTone } from "@/components/ui/meter";
import { IconTile } from "@/components/ui/misc";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { providerPlan, refreshProviderUsage, useProviderUsage } from "@/components/usage/ProviderUsage";
import { usageItems } from "@/components/usage/UsageWindows";
import { ClaudeMark } from "@/components/workspace/ClaudeMark";
import { contextItems } from "@/lib/context-menu";
import { call, useClaudeSetup, useClaudeUpdate, useDiagnostics, useGitHubAccount, useSettings, useUsage } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { uiSound } from "@/lib/ui-sounds";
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

/** Whose usage the card can show: Claude, and the providers switched on. From the settings, so no tool starts for it. */
export function useUsageOwners(): UsageCardOwner[] {
  const providers = useSettings().data?.providers;
  return ["claude", ...PROVIDER_IDS.filter((id) => providers?.[id].enabled)];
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
  const owner = owners.includes(wanted) ? wanted : "claude";
  // Read ahead once after the start, so the click on the mark shows numbers at once; only a shown card keeps asking.
  useProviderUsage(owners.length > 1, owner === "claude" ? false : 5 * 60_000);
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

function Mark({ owner, large }: { owner: UsageCardOwner; large: boolean }) {
  // Keyed: the next mark pops in when the card changes hands.
  return (
    <IconTile>
      <span key={owner} className="grid animate-pop-in place-items-center">
        {owner === "claude" ? <ClaudeMark size={large ? 28 : 24} /> : <ProviderLogo id={owner} className={large ? "h-6 w-6" : "h-5 w-5"} />}
      </span>
    </IconTile>
  );
}

function Card({ owner, owners, rail, line, windows, loadingLine, loadingUsage, note, items, footer }: CardData & { owner: UsageCardOwner; owners: UsageCardOwner[]; rail: boolean; footer?: ReactNode }) {
  const name = ownerName(owner);
  const header = `${name} · ${line}`;
  const show = (next: UsageCardOwner) => {
    uiSound("switch");
    useUi.getState().showUsageOf(next);
  };
  const next = owners[(owners.indexOf(owner) + 1) % owners.length]!;
  const all = (): MenuItem[] => [
    ...(owners.length > 1 ? owners.map((o): MenuItem => ({ label: ownerName(o), icon: o === owner ? <Check className="h-3.5 w-3.5" /> : <span className="w-3.5" />, onSelect: () => show(o) })) : []),
    ...items().map((x, i) => (i === 0 && owners.length > 1 ? { ...x, separatorBefore: true } : x)),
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
              <Mark owner={owner} large={false} />
              {loadingUsage ? <Skeleton className="h-2.5 w-7" /> : top && <span className={cn("text-caption tabular-nums", tone === "ok" ? "text-muted" : toneText(tone))}>{formatPercent(top.utilization)} %</span>}
            </button>
          }
        />
      </div>
    );
  }
  const summary = (
    // The menu hands focus back to the button when it closes; the global focus outline would frame the card.
    <button className="flex w-full flex-col gap-4 text-left focus-visible:outline-none" title={ts.cardTitle(name)}>
      <div className="flex w-full items-center gap-3">
        {/* Room for the mark, which is a button of its own above this one. */}
        <span aria-hidden className="h-9 w-9 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="text-ui font-semibold leading-tight">{name}</div>
          {loadingLine ? (
            <SkeletonRegion label={ts.loadingAccount} className="mt-1 flex h-4 items-center">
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
      {loadingUsage ? (
        <SkeletonRegion label={ts.loadingUsage} className="flex w-full flex-col gap-2">
          <div className="flex h-4.5 items-end justify-between">
            <Skeleton className="h-3 w-14" />
            <Skeleton className="h-4 w-11" />
          </div>
          <Skeleton className="h-2 w-full rounded-[3px]" />
          <Skeleton className="mt-1 h-2.5 w-24" />
        </SkeletonRegion>
      ) : (
        top && (
          <div key={owner} className="flex w-full animate-fade-in flex-col gap-3.5" aria-label={ts.usageLabel}>
            <UsageHero w={top} claude={owner === "claude"} />
            {others.length > 0 && (
              <div className="flex flex-col gap-2 border-t border-border pt-3">
                {others.map((w) => (
                  <UsageRow key={w.key} w={w} claude={owner === "claude"} />
                ))}
              </div>
            )}
          </div>
        )
      )}
      {note && <div className="text-caption text-warning">{note}</div>}
    </button>
  );
  return (
    <div className="relative mx-2.5 mb-2.5 mt-2.5 flex flex-col gap-4 rounded-xl border border-border bg-surface-2 p-3.5 shadow-sm transition-colors duration-120 hover:border-border-strong" onContextMenu={contextItems(all)}>
      <DropdownMenu align="start" header={header} items={all()} trigger={summary} />
      {owners.length > 1 ? (
        <button type="button" onClick={() => show(next)} aria-label={ts.showUsageOf(ownerName(next))} title={ts.showUsageOf(ownerName(next))} className="absolute left-3.5 top-3.5 rounded-md transition-transform duration-120 hover:scale-105 active:scale-90">
          <Mark owner={owner} large />
        </button>
      ) : (
        <span className="pointer-events-none absolute left-3.5 top-3.5">
          <Mark owner={owner} large />
        </span>
      )}
      {footer}
    </div>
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
 * The main window, large: name and share, a segmented meter, and below it when it
 * resets (or, near the limit, the forecast) with the live output beside it.
 */
function UsageHero({ w, claude }: { w: UsageWindow; claude: boolean }) {
  const value = Math.min(100, Math.max(0, w.utilization));
  const tone = usageTone(w.utilization);
  const warn = useSettings().data?.limitWarnings ?? true;
  const forecast = warn ? forecastLabel(w) : null;
  return (
    <div title={usageTitle(w, claude)} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={w.label}>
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
        {/* counts Claude's output only */}
        {claude && <TokenRateChip />}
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
