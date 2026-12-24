import { useState } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { PROVIDER_IDS, PROVIDER_NAMES, type ProviderId, type ProviderUsage, type UsageWindow } from "@forge/protocol";
import { ProviderLogo } from "@/components/providers/ProviderLogo";
import { Group } from "@/components/settings/layout";
import { Button } from "@/components/ui/button";
import { Meter, ThinBar, toneFill, toneText, usageTone } from "@/components/ui/meter";
import { Badge } from "@/components/ui/misc";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { contextItems } from "@/lib/context-menu";
import { call, keys, useProviders } from "@/lib/queries";
import { usageOutdated, usageRefetchIn, USAGE_INTERVAL_MS } from "@/lib/rate-limit";
import { errorMessage } from "@/lib/rpc";
import { cn, formatPercent, relativeTime } from "@/lib/utils";
import { toast } from "@/stores/toast";
import { resetText, UsageWindowsSkeleton, WindowDetail } from "./UsageWindows";
import { t } from "@/i18n";

const tu = t.providers.usage;

/**
 * Plans and limits of the other providers. Asking their tools takes seconds, so until the answer is there
 * the last reading shows, also one from before a restart.
 */
export function useProviderUsage(enabled = true, watch = false) {
  const known = useQuery({ queryKey: keys.providerUsageKnown, queryFn: () => call("providers.usage", { known: true }), staleTime: Infinity, enabled });
  const fresh = useQuery({
    queryKey: keys.providerUsage,
    queryFn: () => call("providers.usage", {}),
    staleTime: 60_000,
    gcTime: Infinity,
    enabled,
    retry: false,
    refetchInterval: (q) => watch && Math.min(USAGE_INTERVAL_MS, ...(q.state.data ?? []).map((u) => usageRefetchIn(u))),
    refetchOnWindowFocus: (q) => watch && !!q.state.data?.some((u) => usageOutdated(u)) && "always",
  });
  const data = fresh.data ?? (known.data?.length ? known.data : undefined);
  return { data, error: fresh.error, isError: fresh.isError && !data, isPending: !data && fresh.isPending };
}

export async function refreshProviderUsage(qc: QueryClient) {
  try {
    qc.setQueryData(keys.providerUsage, await call("providers.usage", { refresh: true }));
  } catch (e) {
    toast.error(t.lib.queries.usageNotRefreshed, errorMessage(e));
  }
}

/** "ChatGPT Plus"; Google's tool does not name the plan. */
export const providerPlan = (u: ProviderUsage | undefined) => (u?.plan ? tu.plan[u.provider](u.plan) : null);

/** The providers switched on, each with its limits, below those of Claude (Settings → Usage). */
export function ProviderUsageGroups() {
  const on = useProviders().data?.filter((p) => p.enabled && p.loggedIn) ?? [];
  const usage = useProviderUsage(on.length > 0);
  return PROVIDER_IDS.filter((id) => on.some((p) => p.id === id)).map((id) => <ProviderUsageGroup key={id} id={id} usage={usage.data?.find((u) => u.provider === id)} error={usage.isError ? errorMessage(usage.error) : null} />);
}

function ProviderUsageGroup({ id, usage, error }: { id: ProviderId; usage: ProviderUsage | undefined; error: string | null }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    setBusy(true);
    await refreshProviderUsage(qc);
    setBusy(false);
  };
  const plan = providerPlan(usage);
  const problem = usage?.error ?? error;
  return (
    <Group
      title={
        <span className="flex items-center gap-2">
          <ProviderLogo id={id} className="h-4 w-4" /> {PROVIDER_NAMES[id]} {plan && <Badge>{plan}</Badge>}
        </span>
      }
      action={
        <Button size="sm" variant="ghost" loading={busy} onClick={() => void refresh()}>
          <RefreshCw className="h-3.5 w-3.5" /> {t.settings.usage.refresh}
        </Button>
      }
    >
      <div className="p-4" onContextMenu={contextItems(() => [{ label: t.usage.refresh, icon: <RefreshCw className="h-3.5 w-3.5" />, onSelect: () => void refresh() }])}>
        {problem || (usage && !usage.windows.length) ? (
          <div className="text-body text-muted">{problem ? tu.failed(problem) : tu.none}</div>
        ) : !usage ? (
          <UsageWindowsSkeleton windows={id === "codex" ? 2 : 1} />
        ) : (
          <div className="space-y-4">
            {usage.windows.map((w) => (
              <Meter key={w.key} label={w.label} value={w.utilization} detail={<WindowDetail w={w} />} toneOf={usageTone} precise />
            ))}
            <div className="text-caption text-subtle">{t.usage.fetched(relativeTime(usage.fetchedAt))}</div>
          </div>
        )}
      </div>
    </Group>
  );
}

/** The limits in one line per window, for the cards under Settings → Providers. undefined: still loading. */
export function UsageLines({ windows }: { windows: ReadonlyArray<Pick<UsageWindow, "key" | "label" | "utilization" | "resetsAt">> | undefined }) {
  if (!windows)
    return (
      <SkeletonRegion label={t.usage.skeletonLabel} className="grid grid-cols-2 gap-x-8 gap-y-2.5">
        {[0, 1].map((i) => (
          <div key={i} className="flex h-5 items-center gap-3">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-1.5 flex-1" />
          </div>
        ))}
      </SkeletonRegion>
    );
  if (!windows.length) return null;
  return (
    <div className="grid grid-cols-2 gap-x-8 gap-y-2.5">
      {windows.map((w) => {
        const tone = usageTone(w.utilization);
        return (
          <div key={w.key} className="flex h-5 min-w-0 items-center gap-3 text-small" title={resetText(w.resetsAt)}>
            <span className="w-24 shrink-0 truncate text-muted">{w.label}</span>
            <ThinBar value={w.utilization} fill={toneFill(tone)} className="flex-1" />
            <span className={cn("w-12 shrink-0 text-right font-semibold tabular-nums", toneText(tone))}>{formatPercent(Math.round(w.utilization * 10) / 10)} %</span>
          </div>
        );
      })}
    </div>
  );
}
