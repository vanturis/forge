import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Gauge } from "lucide-react";
import type { SessionUsage, SessionUsageWindow } from "@forge/protocol";
import { keys, useSessionUsage } from "@/lib/queries";
import { contextItems } from "@/lib/context-menu";
import { Dialog } from "@/components/ui/dialog";
import { LoadError } from "@/components/ui/load-error";
import { InfoTip, LabelWithInfo, Tooltip } from "@/components/ui/misc";
import { HEAT, PixelBar, type Heat } from "@/components/ui/pixel-bar";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { useSessionUsageDialog } from "@/stores/session-usage";
import { resetText, usageItems } from "./UsageWindows";
import { cn, formatTokens, relativeTime } from "@/lib/utils";
import { locale, t } from "@/i18n";

const percent = (n: number) => n.toLocaleString(locale, { maximumFractionDigits: 1 });

/**
 * Next to the context meter: the session's estimated share of the first usage window (5 hours, the week
 * on plans without a 5-hour limit), or its tokens without a plan. Hovering lists every window, a click opens the details.
 */
export function SessionUsageMeter({ sessionId, title }: { sessionId: string; title: string | null }) {
  const qc = useQueryClient();
  const q = useSessionUsage(sessionId);
  const open = () => useSessionUsageDialog.getState().open(sessionId, title);
  if (!q.data) return q.isPending ? <Skeleton className="h-7 w-14 shrink-0 rounded-md" /> : null;
  const u = q.data;
  if (u.totalTokens === 0) return null;
  // Of other plans FORGE knows how full they are, not what this session took.
  const first = u.shareUnknown ? undefined : u.windows[0];
  const m = t.usage.session;
  return (
    <Tooltip
      content={
        <div className="space-y-1 py-0.5">
          <div className="font-semibold">{m.tooltipHead(formatTokens(u.totalTokens))}</div>
          {u.windows.map((w) => (
            <div key={w.key} className="text-muted">
              {u.shareUnknown ? m.tooltipWindowTotal(w.label, percent(w.utilization)) : m.tooltipWindow(w.label, percent(w.share))}
            </div>
          ))}
          <div className="pt-1 text-subtle">{m.tooltipHint}</div>
        </div>
      }
    >
      <button
        type="button"
        onClick={open}
        onContextMenu={contextItems(() => [{ label: m.open, icon: <Gauge className="h-3.5 w-3.5" />, onSelect: open }, ...usageItems(qc)])}
        aria-label={first ? m.meterAria(percent(first.share), first.label) : m.tooltipHead(formatTokens(u.totalTokens))}
        className="flex h-7 shrink-0 items-center gap-1 rounded-md px-1.5 text-caption text-muted transition-colors hover:bg-surface-2 hover:text-fg"
      >
        <Gauge className="h-3.5 w-3.5" />
        <span className="whitespace-nowrap tabular-nums">{first ? m.meterLabel(percent(first.share)) : formatTokens(u.totalTokens)}</span>
      </button>
    </Tooltip>
  );
}

/**
 * Tokens of the session by kind and its share of every usage window; in the dialog and in /usage.
 * `planShown`: the plan's limits already stand above, only this session's share would be new.
 */
export function SessionUsageDetails({ sessionId, planShown }: { sessionId: string; planShown?: boolean }) {
  const qc = useQueryClient();
  const q = useSessionUsage(sessionId);
  // Opening is a request for the current numbers.
  useEffect(() => void qc.invalidateQueries({ queryKey: keys.sessionUsage(sessionId) }), [qc, sessionId]);
  if (q.isError && !q.data) return <LoadError query={q} title={t.usage.session.failed} />;
  if (!q.data) return <SessionUsageSkeleton />;
  return <UsageBreakdown u={q.data} planShown={planShown} />;
}

function UsageBreakdown({ u, planShown }: { u: SessionUsage; planShown?: boolean }) {
  const m = t.usage.session;
  if (u.totalTokens === 0) return <div className="text-body text-muted">{m.none}</div>;
  // From white-hot to cold: what was written new, down to what only came back out of the cache.
  const kinds: Array<{ label: string; value: number; heat: Heat }> = [
    { label: m.input, value: u.inputTokens, heat: "white" },
    { label: m.output, value: u.outputTokens, heat: "hot" },
    { label: m.cacheWrite, value: u.cacheWriteTokens, heat: "warm" },
    { label: m.cacheRead, value: u.cacheReadTokens, heat: "dim" },
  ];
  const usd = u.costUsd > 0 ? u.costUsd.toLocaleString(locale, { style: "currency", currency: "USD" }) : null;
  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-end justify-between gap-4">
          <div className="text-[34px] font-semibold leading-none tracking-tight tabular-nums">
            {formatTokens(u.totalTokens)} <span className="text-body font-normal tracking-normal text-muted">{m.tokens}</span>
          </div>
          <div className="text-right text-small text-muted">
            <div>{m.turns(u.turns)}</div>
            {usd && (
              <div className="flex items-center justify-end gap-1 tabular-nums">
                {m.apiPrice(usd)} <InfoTip>{m.apiValue(usd)}</InfoTip>
              </div>
            )}
          </div>
        </div>
        <PixelBar parts={kinds} rows={5} className="mt-4" label={kinds.map((k) => `${k.label} ${formatTokens(k.value)}`).join(", ")} />
        <dl className="mt-3.5 grid grid-cols-2 gap-x-6 gap-y-2 text-small">
          {kinds.map((k) => (
            <div key={k.label} className="flex min-w-0 items-center gap-2">
              <span aria-hidden className={cn("h-2 w-2 shrink-0 bg-current", HEAT[k.heat])} />
              <dt className="min-w-0 flex-1 truncate text-muted">{k.label}</dt>
              <dd className="shrink-0 font-medium tabular-nums">{formatTokens(k.value)}</dd>
            </div>
          ))}
        </dl>
      </div>
      {planShown && u.shareUnknown ? null : u.windows.length > 0 ? (
        <div className="space-y-3">
          <LabelWithInfo info={u.shareUnknown ? m.estimateNone : m.estimate} className="text-body font-semibold">
            {u.shareUnknown ? m.windowsTitleTotal : m.windowsTitle}
          </LabelWithInfo>
          {u.windows.map((w) => (
            <WindowShare key={w.key} w={w} shareUnknown={u.shareUnknown} />
          ))}
        </div>
      ) : (
        u.planError && <p className="text-small text-subtle">{m.noPlan(u.planError)}</p>
      )}
    </div>
  );
}

/** One limit: this session glows, what the rest of the account used is dim, the free part cold. */
function WindowShare({ w, shareUnknown }: { w: SessionUsageWindow; shareUnknown?: boolean }) {
  const m = t.usage.session;
  const used = Math.min(100, Math.max(0, w.utilization));
  const share = shareUnknown ? 0 : Math.min(used, Math.max(0, w.share));
  const label = shareUnknown ? m.tooltipWindowTotal(w.label, percent(used)) : m.meterAria(percent(w.share), w.label);
  return (
    <div className="rounded-xl bg-surface-2 px-4 py-3.5" title={shareUnknown ? undefined : m.windowDetail(formatTokens(w.tokens), percent(w.utilization))}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-body font-medium">{w.label}</span>
        <span className="shrink-0 text-ui font-semibold tabular-nums">{shareUnknown ? `${percent(used)} %` : m.windowShare(percent(w.share))}</span>
      </div>
      <PixelBar
        className="my-2.5"
        rows={2}
        label={label}
        parts={[
          { value: share, heat: "hot" },
          { value: used - share, heat: shareUnknown ? "hot" : "dim" },
          { value: 100 - used, heat: "cold" },
        ]}
      />
      <div className="flex items-baseline justify-between gap-3 text-caption text-subtle">
        <span className="min-w-0 truncate" title={resetText(w.resetsAt) ?? undefined}>{w.resetsAt ? m.reset(relativeTime(w.resetsAt)) : ""}</span>
        {!shareUnknown && <span className="shrink-0 tabular-nums">{m.account(percent(used))}</span>}
      </div>
    </div>
  );
}

function SessionUsageSkeleton() {
  return (
    <SkeletonRegion label={t.usage.session.loading} className="space-y-6">
      <div>
        <div className="flex h-9 items-end justify-between gap-4">
          <Skeleton className="h-8 w-44" />
          <Skeleton className="h-3 w-24" />
        </div>
        <Skeleton className="mt-4 h-7 rounded-none" />
        <div className="mt-3.5 grid grid-cols-2 gap-x-6 gap-y-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex h-4.5 items-center justify-between gap-4">
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-3 w-10" />
            </div>
          ))}
        </div>
      </div>
      <div className="space-y-3">
        <Skeleton className="h-3.5 w-36" />
        {[0, 1].map((i) => (
          <Skeleton key={i} className="h-23 rounded-xl" />
        ))}
      </div>
    </SkeletonRegion>
  );
}

/** Mounted once per window (App, chat window): the dialog the store asks for. */
export function SessionUsageDialogHost() {
  const { shown, sessionId, title, close } = useSessionUsageDialog();
  return (
    <Dialog open={shown} onOpenChange={(o) => !o && close()} title={t.usage.session.title} description={title ?? undefined}>
      {sessionId && <SessionUsageDetails sessionId={sessionId} />}
    </Dialog>
  );
}
