import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleDashed, CircleSlash, RefreshCw, XCircle } from "lucide-react";
import type { Diagnostics, ToolCheck } from "@forge/protocol";
import { Button } from "@/components/ui/button";
import { Badge, ErrorBanner } from "@/components/ui/misc";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { call, keys, useDiagnostics } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { cn, planLabel } from "@/lib/utils";
import { toast } from "@/stores/toast";
import { Group } from "../layout";
import { t } from "@/i18n";

const sv = t.views.settings;

export function DiagnosticsPage() {
  const diag = useDiagnostics();
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try {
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
        <div className="p-4">
          <ErrorBanner>{errorMessage(diag.error)}</ErrorBanner>
        </div>
      )}
      {d && (
        <>
          <div className="flex flex-col gap-1.5 px-4 py-3.5 text-body">
            <InfoRow label="System" value={d.platform} />
            <InfoRow label="Node.js (Sidecar)" value={d.nodeVersion} />
            <InfoRow label={sv.dataFolder} value={<span className="block truncate font-mono text-small" title={d.dataDir}>{d.dataDir}</span>} />
            <ToolRow label="Claude Code" check={d.claude} />
            <AuthRow d={d} />
            <InfoRow
              label="ANTHROPIC_API_KEY"
              value={
                !d.apiKeyEnvPresent ? (
                  <Badge tone="success">{sv.notSet}</Badge>
                ) : d.apiKeyStripped ? (
                  <Badge tone="warning">{sv.keyStripped}</Badge>
                ) : (
                  <Badge tone="danger">{sv.keyActive}</Badge>
                )
              }
            />
            <ToolRow label="git" check={d.git} />
            <ToolRow label="GitHub CLI" check={d.gh} extra={d.gh.found ? (d.gh.authenticated ? <Badge tone="success">{sv.signedIn}</Badge> : <Badge tone="warning">{sv.notSignedIn}</Badge>) : null} />
            <ToolRow label="Python" check={d.python} />
          </div>
          <div className="px-4 py-3.5">
            <div className="mb-2 text-small text-muted">{sv.capabilities}</div>
            <div className="divide-y divide-border rounded-lg border border-border">
              {d.capabilities.map((c) => (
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

/** Same rows and boxes as the loaded diagnostics: nine info rows, then the capability list. */
function DiagnosticsSkeleton() {
  return (
    <SkeletonRegion label={sv.loadingDiagnostics} className="divide-y divide-border">
      <div className="flex flex-col gap-1.5 px-4 py-3.5">
        {[45, 30, 70, 40, 35, 50, 30, 45, 25].map((w, i) => (
          <div key={i} className="flex h-5 items-center gap-3">
            <div className="w-40 shrink-0">
              <Skeleton className="h-3 w-28" />
            </div>
            <Skeleton className="h-3" style={{ width: `${w}%` }} />
          </div>
        ))}
      </div>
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

function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="w-40 shrink-0 py-px text-muted">{label}</span>
      <span className="min-w-0 flex-1 break-words">{value}</span>
    </div>
  );
}

function ToolRow({ label, check, extra }: { label: string; check: ToolCheck; extra?: ReactNode }) {
  return (
    <InfoRow
      label={label}
      value={
        check.found ? (
          <span className="flex flex-wrap items-center gap-2">
            <CheckCircle2 className="h-3.5 w-3.5 text-success" />
            {check.version ?? sv.found}
            {check.bundled ? <Badge tone="accent">{sv.bundled}</Badge> : <Badge>System</Badge>}
            {extra}
          </span>
        ) : (
          <span className="flex items-center gap-2 text-danger">
            <XCircle className="h-3.5 w-3.5" /> {sv.notFound}
          </span>
        )
      }
    />
  );
}

function AuthRow({ d }: { d: Diagnostics }) {
  if (!d.auth.checked) return <InfoRow label={sv.signInLabel} value={<span className="text-subtle">{sv.notChecked}</span>} />;
  if (d.auth.error) return <InfoRow label={sv.signInLabel} value={<span className="text-danger">{d.auth.error}</span>} />;
  return (
    <InfoRow
      label={sv.signInLabel}
      value={
        d.auth.loggedIn ? (
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone="success">{sv.signedIn}</Badge>
            <span className="text-muted">
              {d.auth.authMethod === "claude.ai" ? sv.claudeAccount : d.auth.authMethod}
              {d.auth.subscriptionType ? `, ${planLabel(d.auth)}` : ""}
            </span>
          </span>
        ) : (
          <span className="text-danger">{sv.notSignedInHint}</span>
        )
      }
    />
  );
}
