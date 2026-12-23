import type { QueryClient } from "@tanstack/react-query";
import { AlertTriangle, RefreshCw, TrendingUp } from "lucide-react";
import { loginDaysLeft, type PlanUsage, type UsageWindow } from "@forge/protocol";
import type { MenuItem } from "@/components/ui/dropdown";
import { refreshUsage, useSettings, useUsage } from "@/lib/queries";
import { limitTime } from "@/lib/rate-limit";
import { Meter, MeterSkeleton, usageTone } from "@/components/ui/meter";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { forecastLabel, forecastSentence, windowsRunningOut } from "@/lib/usage-forecast";
import { relativeTime } from "@/lib/utils";
import { useUi } from "@/stores/ui";
import { Button } from "@/components/ui/button";
import { locale, t } from "@/i18n";

export const resetText = (iso: string | null) => {
  if (!iso) return undefined;
  const date = new Date(iso).toLocaleString(locale, { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  return (Date.parse(iso) <= Date.now() ? t.usage.resetPast : t.usage.resetFuture)(relativeTime(iso), date);
};

export function WindowDetail({ w }: { w: UsageWindow }) {
  const reset = resetText(w.resetsAt);
  const label = forecastLabel(w);
  return (
    <>
      {reset && <div>{reset}</div>}
      <div className={label?.limit ? "text-warning" : undefined}>{forecastSentence(w)}</div>
    </>
  );
}

/** What drives the usage, from Claude Code's scan of local sessions. Known causes in FORGE's words, named sources (an agent, a plugin) in the CLI's. */
function UsageAdvice({ usage }: { usage: PlanUsage }) {
  const advice = usage.advice?.slice(0, 4) ?? [];
  if (!advice.length) return null;
  const known = t.usage.advice.known as Record<string, string | undefined>;
  return (
    <div className="space-y-1.5">
      <div className="text-small font-semibold">{t.usage.advice.title}</div>
      <ul className="space-y-1">
        {advice.map((a) => (
          <li key={`${a.key}:${a.title}`} className="flex items-baseline gap-2 text-small text-muted">
            <span className="w-9 shrink-0 text-right font-mono text-small text-subtle">{Math.round(a.pct)} %</span>
            <span className="min-w-0">
              {known[a.key] ?? a.title}
              {!known[a.key] && a.detail ? <span className="text-subtle"> ({a.detail})</span> : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Every window of the plan usage with its reset and the limit forecast, followed by when it was read.
 * Shared by Settings → Claude Code and /usage.
 */
export function UsageWindows({ usage }: { usage: PlanUsage }) {
  return (
    <div className="space-y-4">
      <LoginExpiryWarning usage={usage} />
      {usage.windows.map((w) => (
        <Meter key={w.key} label={w.label} value={w.utilization} detail={<WindowDetail w={w} />} toneOf={usageTone} precise />
      ))}
      <UsageAdvice usage={usage} />
      <div className="text-caption text-subtle">{t.usage.fetched(relativeTime(usage.fetchedAt))}</div>
    </div>
  );
}

/**
 * The stored Claude sign-in ends soon (credential_expires_at of the last turn): says when and offers to
 * sign in again, so sessions and agents do not fail in the middle of their work.
 */
export function LoginExpiryWarning({ usage }: { usage: PlanUsage | undefined }) {
  const days = loginDaysLeft(usage);
  if (days === null || !usage?.loginExpiresAt) return null;
  const date = new Date(usage.loginExpiresAt).toLocaleString(locale, { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  return (
    <div role="alert" className="flex items-start gap-3 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-body">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
      <div className="min-w-0 flex-1">
        <div className="font-semibold">{t.usage.loginEnds.title(days)}</div>
        <div className="text-small text-muted">{t.usage.loginEnds.detail(date)}</div>
      </div>
      <Button size="sm" variant="outline" className="shrink-0" onClick={() => useUi.getState().openClaudeLogin("switch")}>
        {t.usage.loginEnds.action}
      </Button>
    </div>
  );
}

/** `plan`: with the line of the plan name above the windows, as in /usage. */
export function UsageWindowsSkeleton({ windows = 2, plan = false }: { windows?: number; plan?: boolean }) {
  return (
    <SkeletonRegion label={t.usage.skeletonLabel} className="space-y-4">
      {plan && <Skeleton className="h-3 w-24" />}
      {Array.from({ length: windows }, (_, i) => (
        <MeterSkeleton key={i} lines={2} />
      ))}
      <Skeleton className="h-2.5 w-28" />
    </SkeletonRegion>
  );
}

/**
 * Notice before more work starts (a parallel agent): which windows run full before their reset at the
 * current pace. Only informs; nothing without such a forecast.
 */
export function LimitForecastWarning() {
  const usage = useUsage();
  const warn = useSettings().data?.limitWarnings ?? true;
  const full = windowsRunningOut(usage.data);
  if (!warn || !full.length) return null;
  return (
    <div role="alert" className="flex items-start gap-3 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-body">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
      <div className="min-w-0 flex-1">
        <div className="font-semibold">{t.usage.forecastWarning.title}</div>
        <div className="text-small text-muted">
          {t.usage.forecastWarning.detail(full.map((w) => t.usage.forecastWarning.window(w.label, forecastLabel(w)!.text, w.resetsAt ? limitTime(w.resetsAt) : null)).join(". "))}
        </div>
      </div>
    </div>
  );
}

/** Menu entries on a usage display: read the numbers now, and open the forecast in the settings. */
export function usageItems(qc: QueryClient, openForecast?: () => void): MenuItem[] {
  const items: MenuItem[] = [{ label: t.usage.refresh, icon: <RefreshCw className="h-3.5 w-3.5" />, onSelect: () => void refreshUsage(qc) }];
  if (openForecast) items.push({ label: t.usage.viewForecast, icon: <TrendingUp className="h-3.5 w-3.5" />, onSelect: openForecast });
  return items;
}

/** Why there are no numbers: the error from Claude Code, or no plan. */
export function usageUnavailableText(usage: PlanUsage): string {
  return usage.error ?? t.usage.unavailable;
}
