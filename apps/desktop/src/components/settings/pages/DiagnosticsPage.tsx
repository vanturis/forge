import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleDashed, CircleSlash, RefreshCw, XCircle } from "lucide-react";
import { AGENT_IDS, AGENT_NAMES, leadAgent, providerOf, type AgentId, type Diagnostics, type ToolCheck } from "@forge/protocol";
import { AgentMark } from "@/lib/agents";
import { AgentTabs } from "../AgentTabs";
import { Button } from "@/components/ui/button";
import { LoadError } from "@/components/ui/load-error";
import { Badge } from "@/components/ui/misc";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { useProviderUsage } from "@/components/usage/ProviderUsage";
import { call, keys, useDiagnostics, useSettings } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { cn } from "@/lib/utils";
import { toast } from "@/stores/toast";
import { Group } from "../layout";
import { t } from "@/i18n";

const sv = t.views.settings;

type AgentState = Diagnostics["agents"][number];

export function DiagnosticsPage() {
  const diag = useDiagnostics();
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const lead = leadAgent(useSettings().data);
  const [chosen, setShown] = useState<AgentId | null>(null);
  const shown = chosen ?? lead;
  // The programs name the plan only together with the limits; the diagnostics know it from the last reading.
  const usage = useProviderUsage(true).data;
  const refresh = async () => {
    setRefreshing(true);
    try {
      // First the plans: the diagnostics take them from this reading. Without limits everything else still counts.
      const plans = await call("providers.usage", { refresh: true }).catch(() => null);
      if (plans) qc.setQueryData(keys.providerUsage, plans);
      qc.setQueryData(keys.diagnostics, await call("system.diagnostics", { refresh: true }));
    } catch (e) {
      toast.error(sv.diagnosticsFailed, errorMessage(e));
    } finally {
      setRefreshing(false);
    }
  };
  const d = diag.data;
  return (
    <Group
      title={sv.diagnosticsTitle}
      description={sv.diagnosticsDescription}
      action={
        <Button size="sm" variant="ghost" onClick={() => void refresh()} loading={refreshing}>
          <RefreshCw className="h-3.5 w-3.5" /> {sv.recheck}
        </Button>
      }
    >
      {diag.isLoading && <DiagnosticsSkeleton />}
      {diag.isError && (
        <LoadError query={diag} className="p-4" />
      )}
      {d && (
        <>
          <div className="flex flex-col gap-1.5 px-4 py-3.5 text-body">
            <InfoRow label="System" value={d.platform} />
            <InfoRow label="Node.js (Sidecar)" value={d.nodeVersion} />
            <InfoRow label={sv.dataFolder} value={<span className="block truncate font-mono text-small" title={d.dataDir}>{d.dataDir}</span>} />
            <ToolRow label="git" check={d.git} />
            <ToolRow label="GitHub CLI" check={d.gh} extra={d.gh.found ? (d.gh.authenticated ? <Badge tone="success">{sv.signedIn}</Badge> : <Badge tone="warning">{sv.notSignedIn}</Badge>) : null} />
            <ToolRow label="Python" check={d.python} />
          </div>
          {d.agents.map((a) => (
            <Agent key={a.agent} a={a} plan={usage?.find((u) => u.provider === providerOf(a.agent))?.plan ?? a.signIn.plan} />
          ))}
          <div className="px-4 py-3.5">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-3">
              <span className="text-small text-muted">{sv.capabilities}</span>
              <AgentTabs agents={d.agents.map((a) => a.agent)} value={shown} onChange={setShown} label={sv.capabilities} />
            </div>
            <div className="divide-y divide-border rounded-lg border border-border">
              {d.agents.find((a) => a.agent === shown)?.capabilities.map((c) => (
                <div key={c.key} className="flex items-start gap-2 px-3 py-1.5 text-body">
                  {c.state === "supported" ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
                  ) : c.state === "partial" ? (
                    <CircleDashed className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
                  ) : (
                    <CircleSlash className="mt-0.5 h-3.5 w-3.5 shrink-0 text-subtle" />
                  )}
                  <span className="w-44 shrink-0">{c.label}</span>
                  <span className={cn("min-w-0 flex-1 pt-px text-small", c.state === "unavailable" ? "text-subtle" : "text-muted")}>{c.note}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </Group>
  );
}

/** One program FORGE works with, under its mark: the same rows for each. */
function Agent({ a, plan }: { a: AgentState; plan: string | null }) {
  return (
    <div role="group" aria-label={AGENT_NAMES[a.agent]} className="flex flex-col gap-1.5 px-4 py-3.5 text-body">
      <div className="mb-0.5 flex items-center gap-2 font-semibold">
        <AgentMark agent={a.agent} size={16} /> {AGENT_NAMES[a.agent]} {!a.enabled && <Badge>{sv.agentOff}</Badge>}
      </div>
      <ToolRow label={sv.program} check={a.check} optional={!a.enabled} />
      <InfoRow label={sv.signInLabel} value={<SignIn a={a} plan={plan} />} />
      <InfoRow label={sv.apiKeys} value={a.keysStripped.length ? <span className="flex flex-wrap items-center gap-2">{a.keysStripped.map((k) => <Badge key={k}>{sv.keyStripped(k)}</Badge>)}</span> : <span className="text-muted">{sv.noKeys}</span>} />
    </div>
  );
}

function SignIn({ a, plan }: { a: AgentState; plan: string | null }) {
  const { loggedIn, method, error } = a.signIn;
  if (error) return <span className="text-danger">{error}</span>;
  if (loggedIn === null) return <span className="text-subtle">{sv.notChecked}</span>;
  if (!loggedIn)
    return (
      <span className="flex flex-wrap items-center gap-2">
        <Badge tone="warning">{sv.notSignedIn}</Badge>
        <span className="text-muted">{sv.signInWhere}</span>
      </span>
    );
  const account = method === "account" ? sv.account[a.agent] : method === "apiKey" ? sv.apiKey : method;
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Badge tone="success">{sv.signedIn}</Badge>
      <span className="text-muted">{[account, plan && t.lib.plan(plan)].filter(Boolean).join(", ")}</span>
    </span>
  );
}

/** Same rows and boxes as the loaded diagnostics: six info rows, every program, then the capability list. */
function DiagnosticsSkeleton() {
  return (
    <SkeletonRegion label={sv.loadingDiagnostics} className="divide-y divide-border">
      <div className="flex flex-col gap-1.5 px-4 py-3.5">
        {[45, 30, 70, 40, 35, 50].map((w, i) => (
          <SkeletonRow key={i} w={w} />
        ))}
      </div>
      {AGENT_IDS.map((a) => (
        <div key={a} className="flex flex-col gap-1.5 px-4 py-3.5">
          <Skeleton className="mb-1.5 h-4 w-32" />
          <SkeletonRow w={40} />
          <SkeletonRow w={35} />
          <SkeletonRow w={20} />
        </div>
      ))}
      <div className="px-4 py-3.5">
        <Skeleton className="mb-2 h-3 w-64" />
        <div className="divide-y divide-border rounded-lg border border-border">
          {[55, 40, 65, 35, 50].map((w, i) => (
            <div key={i} className="flex h-8 items-center gap-2 px-3">
              <Skeleton className="h-3.5 w-3.5 shrink-0 rounded-full" />
              <div className="w-44 shrink-0">
                <Skeleton className="h-3 w-32" />
              </div>
              <Skeleton className="h-2.5" style={{ width: `${w}%` }} />
            </div>
          ))}
        </div>
      </div>
    </SkeletonRegion>
  );
}

function SkeletonRow({ w }: { w: number }) {
  return (
    <div className="flex h-5 items-center gap-3">
      <div className="w-40 shrink-0">
        <Skeleton className="h-3 w-28" />
      </div>
      <Skeleton className="h-3" style={{ width: `${w}%` }} />
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="w-40 shrink-0 py-px text-muted">{label}</span>
      <span className="min-w-0 flex-1 break-words">{value}</span>
    </div>
  );
}

function ToolRow({ label, check, extra, optional = false }: { label: string; check: ToolCheck; extra?: ReactNode; /** missing is no fault */ optional?: boolean }) {
  return (
    <InfoRow
      label={label}
      value={
        check.found ? (
          <span className="flex flex-wrap items-center gap-2">
            <CheckCircle2 className="h-3.5 w-3.5 text-success" />
            {check.version ?? check.error ?? sv.found}
            {check.bundled ? <Badge tone="accent">{sv.bundled}</Badge> : <Badge>System</Badge>}
            {extra}
          </span>
        ) : (
          <span className={cn("flex items-center gap-2", optional ? "text-subtle" : "text-danger")}>
            <XCircle className="h-3.5 w-3.5" /> {sv.notFound}
          </span>
        )
      }
    />
  );
}
