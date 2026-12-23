import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeftRight, CheckCircle2, ChevronDown, CircleDashed, Download, ExternalLink, LogIn, LogOut, RefreshCw, TriangleAlert } from "lucide-react";
import { AGENT_NAMES, PROVIDER_IDS, PROVIDER_NAMES, PROVIDER_VENDORS, SUBAGENT_EFFORT_PROVIDERS, type AgentId, type Diagnostics, type EffortLevel, type MethodName, type ParamsOf, type ProviderId, type ProviderState, type Settings } from "@forge/protocol";
import { ProviderTile } from "@/components/providers/ProviderLogo";
import { Button } from "@/components/ui/button";
import { Collapse } from "@/components/ui/collapse";
import { Input } from "@/components/ui/input";
import { Badge, ErrorBanner, IconTile, Spinner } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { providerPlan, UsageLines, useProviderUsage } from "@/components/usage/ProviderUsage";
import { ClaudeMark } from "@/components/workspace/ClaudeMark";
import { AgentMark, defaultAgent, leadingAgents } from "@/lib/agents";
import { openExternal } from "@/lib/native";
import { call, keys, useDiagnostics, useProviders, useRuntimeInfo, useUsage } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { cn, planLabel } from "@/lib/utils";
import { toast } from "@/stores/toast";
import { useUi } from "@/stores/ui";
import { ClaudeSetupCard } from "./ClaudeSetupCard";
import { Group, Row } from "./layout";
import { effortOptions, fromChoice, modelOptions, toChoice } from "./model-options";
import type { PageProps } from "./sections";
import { t } from "@/i18n";

const tp = t.providers.settings;
const sv = t.views.settings;
const AUTO = "auto";

type SetupMethod = Extract<MethodName, "providers.install" | "providers.login" | "providers.cancelSetup" | "providers.logout">;
type Health = "ok" | "todo" | "busy" | "warning";

/** Every AI FORGE works with, the same way: who it is, whether it is ready, and what can be set. */
export function ProviderSettings({ s, save }: PageProps) {
  return (
    <>
      <p className="-mt-1 text-body text-muted">{tp.intro}</p>
      <Group title={tp.leadTitle} description={tp.leadDescription}>
        <Row label={tp.leadLabel}>
          <Select<AgentId> value={defaultAgent(s)} onChange={(v) => void save({ defaultAgent: v })} className="w-64" options={leadingAgents(s).map((a) => ({ value: a, label: AGENT_NAMES[a], icon: <AgentMark agent={a} size={16} /> }))} aria-label={tp.leadLabel} />
        </Row>
        <Row label={tp.smallLabel} description={tp.smallDescription}>
          <Select<AgentId | typeof AUTO>
            value={s.smallTasksAgent ?? AUTO}
            onChange={(v) => void save({ smallTasksAgent: v === AUTO ? null : v })}
            className="w-64"
            options={[{ value: AUTO, label: tp.smallAuto }, ...leadingAgents(s).map((a) => ({ value: a, label: AGENT_NAMES[a], icon: <AgentMark agent={a} size={16} /> }))]}
            aria-label={tp.smallLabel}
          />
        </Row>
      </Group>
      <ClaudeCard s={s} save={save} lead={defaultAgent(s) === "claude"} />
      <ProviderCards s={s} />
    </>
  );
}

/** The other providers; in the settings and in the setup assistant. */
export function ProviderCards({ s }: { s: Settings }) {
  const providers = useProviders();
  return (
    <>
      {PROVIDER_IDS.map((id) => {
        const state = providers.data?.find((p) => p.id === id);
        return state ? <ProviderCardRow key={id} p={state} lead={defaultAgent(s) === id} /> : providers.isError ? <ErrorBanner key={id}>{errorMessage(providers.error)}</ErrorBanner> : <CardSkeleton key={id} />;
      })}
    </>
  );
}

/** The frame all of them share: mark, name, state and the main action in one line, everything else unfolds. */
function AgentCard({ mark, name, vendor, badge, health, status, action, control, open: startOpen = false, body, children }: {
  mark: ReactNode;
  name: string;
  vendor: string;
  badge?: ReactNode;
  health: Health;
  status: string;
  /** what is missing: install, sign in */
  action?: ReactNode;
  control?: ReactNode;
  open?: boolean;
  /** always visible below the head */
  body?: ReactNode;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(startOpen);
  const Icon = health === "ok" ? CheckCircle2 : health === "warning" ? TriangleAlert : CircleDashed;
  return (
    <section aria-label={name} className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
      <div className="flex items-center gap-3.5 px-4 py-3.5">
        {mark}
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <h4 className="truncate text-ui font-semibold">{name}</h4>
            <span className="shrink-0 text-small text-subtle">{vendor}</span>
            {badge}
          </div>
          <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-small text-muted">
            {health === "busy" ? <Spinner className="h-3.5 w-3.5 text-accent" /> : <Icon className={cn("h-3.5 w-3.5 shrink-0", health === "ok" ? "text-success" : health === "warning" ? "text-warning" : "text-subtle")} />}
            <span className="truncate">{status}</span>
          </div>
        </div>
        {action}
        {control}
        {children && (
          <Button size="icon-sm" variant="ghost" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={tp.details(name)} title={tp.details(name)}>
            <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
          </Button>
        )}
      </div>
      {body}
      {children && (
        <Collapse open={open}>
          <div className="line-t divide-y divide-border">{children}</div>
        </Collapse>
      )}
    </section>
  );
}

function CardSkeleton() {
  return (
    <SkeletonRegion label={tp.loading} className="flex items-center gap-3.5 rounded-xl border border-border bg-surface px-4 py-3.5 shadow-sm">
      <Skeleton className="h-9 w-9 rounded-md" />
      <div className="flex flex-1 flex-col gap-2">
        <Skeleton className="h-3.5 w-32" />
        <Skeleton className="h-3 w-48" />
      </div>
      <Skeleton className="h-5 w-9 rounded-full" />
    </SkeletonRegion>
  );
}

/** Claude Code comes with FORGE, so it has no switch. */
function ClaudeCard({ s, save, lead }: PageProps & { lead: boolean }) {
  const models = useRuntimeInfo().data?.models ?? [];
  const d = useDiagnostics().data;
  const usage = useUsage().data;
  if (!d) return <CardSkeleton />;
  const ready = d.claude.found && d.auth.loggedIn;
  const version = d.claude.version?.split(" ")[0] ?? null;
  return (
    <AgentCard
      mark={
        <IconTile>
          <ClaudeMark size={24} />
        </IconTile>
      }
      name="Claude Code"
      vendor="Anthropic"
      badge={lead && <Badge>{tp.leads}</Badge>}
      health={ready ? "ok" : "todo"}
      status={ready ? tp.ready(version, planLabel(d.auth)) : d.claude.found ? tp.notSignedIn : tp.notInstalled}
      body={
        ready ? (
          usage?.available === false ? null : (
            <div className="px-4 pb-3.5">
              <UsageLines windows={usage?.windows} />
            </div>
          )
        ) : (
          <div className="line-t px-4 py-3.5">
            <ClaudeSetupCard />
          </div>
        )
      }
    >
      {ready && (
        <Row label={tp.account} description={planLabel(d.auth) ?? undefined}>
          <div className="flex gap-1">
            <Button size="sm" variant="outline" onClick={() => useUi.getState().openClaudeLogin("switch")}>
              <ArrowLeftRight className="h-3.5 w-3.5" /> {t.settings.claudeSetup.switchAccount}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => useUi.getState().setClaudeLogout(true)}>
              <LogOut className="h-3.5 w-3.5" /> {tp.signOut}
            </Button>
          </div>
        </Row>
      )}
      <Row label={tp.model} description={tp.leadModelDescription}>
        <Select value={toChoice(s.defaultModel)} onChange={(v) => void save({ defaultModel: fromChoice(v) })} className="w-64" options={modelOptions(models, sv.claudeCodeDefault)} aria-label={`Claude Code: ${tp.model}`} />
      </Row>
      <Row label={sv.effortLabel} description={sv.effortDescription}>
        <Select value={toChoice(s.defaultEffort)} onChange={(v) => void save({ defaultEffort: fromChoice<EffortLevel>(v) })} className="w-64" options={effortOptions(sv.claudeCodeDefault)} aria-label={`Claude Code: ${sv.effortLabel}`} />
      </Row>
      <Row label={sv.subagentEffortLabel} description={sv.subagentEffortDescription}>
        <Select value={toChoice(s.subagentEffort)} onChange={(v) => void save({ subagentEffort: fromChoice<EffortLevel>(v) })} className="w-64" options={effortOptions(sv.claudeCodeDefault)} aria-label={`Claude Code: ${sv.subagentEffortLabel}`} />
      </Row>
      <PathRow label={sv.claudePathLabel} description={sv.claudePathDescription} placeholder={sv.claudePathPlaceholder} value={s.claudePath} onSave={(v) => void save({ claudePath: v })} />
    </AgentCard>
  );
}

function ProviderCardRow({ p, lead }: { p: ProviderState; lead: boolean }) {
  const qc = useQueryClient();
  const [checking, setChecking] = useState(false);
  const counts = p.enabled && p.loggedIn === true;
  const usageQuery = useProviderUsage(counts);
  const usage = counts ? usageQuery.data?.find((u) => u.provider === p.id) : undefined;
  const chosen = p.models.find((m) => m.value === p.model);
  // Without a model of its own any level one of them knows can be the wish.
  const efforts = chosen ? chosen.efforts : [...new Set(p.models.flatMap((m) => m.efforts))];
  const keepsEffort = (model: string) => !p.effort || model === AUTO || !!p.models.find((m) => m.value === model)?.efforts.includes(p.effort);
  const name = PROVIDER_NAMES[p.id];
  const vendor = PROVIDER_VENDORS[p.id];
  const put = (next: ProviderState) => qc.setQueryData<ProviderState[]>(keys.providers, (cur) => cur?.map((x) => (x.id === next.id ? next : x)));
  const act = async (method: SetupMethod) => {
    try {
      put(await call(method, { provider: p.id }));
    } catch (e) {
      toast.error(name, errorMessage(e));
    }
  };
  const configure = async (patch: Omit<ParamsOf<"providers.configure">, "provider">) => {
    try {
      put(await call("providers.configure", { provider: p.id, ...patch }));
      const d = qc.getQueryData<Diagnostics>(keys.diagnostics);
      // Without Claude Code new sessions would have nobody to lead them.
      if (patch.enabled && d && !(d.claude.found && d.auth.loggedIn) && qc.getQueryData<Settings>(keys.settings)?.defaultAgent === "claude") qc.setQueryData(keys.settings, await call("settings.update", { defaultAgent: p.id }));
      toast.saved();
    } catch (e) {
      toast.error(tp.failed, errorMessage(e));
    }
  };
  const check = async () => {
    setChecking(true);
    try {
      qc.setQueryData(keys.providers, await call("providers.list", { refresh: true }));
    } catch (e) {
      toast.error(tp.unknown, errorMessage(e));
    } finally {
      setChecking(false);
    }
  };
  const busy = p.setup.phase === "running";
  const installing = busy && p.setup.task === "install";
  const failed = p.setup.phase === "error";
  const health: Health = busy ? "busy" : p.loggedIn ? "ok" : p.path && p.loggedIn === null ? "warning" : "todo";
  const status = installing ? tp.installing : busy ? tp.waiting : !p.path ? tp.notInstalled : p.loggedIn === null ? tp.unknown : p.loggedIn ? tp.ready(p.version, providerPlan(usage)) : tp.notSignedIn;

  const action = busy ? (
    <div className="flex shrink-0 gap-1">
      {p.setup.url && (
        <Button size="sm" variant="ghost" onClick={() => void openExternal(p.setup.url!)}>
          <ExternalLink className="h-3.5 w-3.5" /> {tp.openPage}
        </Button>
      )}
      <Button size="sm" variant="ghost" onClick={() => void act("providers.cancelSetup")}>
        {tp.cancel}
      </Button>
    </div>
  ) : !p.path ? (
    <Button size="sm" variant="primary" onClick={() => void act("providers.install")} title={tp.installHint(vendor)}>
      <Download className="h-3.5 w-3.5" /> {tp.install}
    </Button>
  ) : p.loggedIn === false ? (
    <Button size="sm" variant="primary" onClick={() => void act("providers.login")} title={tp.signInHint}>
      <LogIn className="h-3.5 w-3.5" /> {tp.signIn}
    </Button>
  ) : p.loggedIn === null ? (
    <Button size="sm" variant="outline" onClick={() => void check()} loading={checking}>
      <RefreshCw className="h-3.5 w-3.5" /> {tp.refresh}
    </Button>
  ) : null;

  return (
    <AgentCard
      mark={<ProviderTile id={p.id} size="md" />}
      name={name}
      vendor={vendor}
      badge={lead && <Badge>{tp.leads}</Badge>}
      health={health}
      status={status}
      action={action}
      control={<Switch checked={p.enabled} disabled={!p.enabled && !p.loggedIn} onChange={(enabled) => void configure({ enabled })} label={tp.enabled(name)} />}
      body={
        // What switching on means has to be visible before the click, not behind an "i".
        <div className="flex flex-col gap-2.5 px-4 pb-3.5 text-small text-muted">
          {counts && !usageQuery.isError && !usage?.error && <UsageLines windows={usage?.windows} />}
          <p>
            {tp.dataNote(vendor)} {tp.planNote[p.id]}
          </p>
          {failed && <ErrorBanner title={p.setup.task === "login" ? tp.signInFailed : tp.installFailed}>{p.setup.message}</ErrorBanner>}
          {(installing || (failed && p.setup.task === "install")) && p.setup.log.length > 0 && (
            <pre className="max-h-40 w-full overflow-auto rounded-md bg-bg p-2 font-mono text-caption">{p.setup.log.slice(-12).join("\n")}</pre>
          )}
        </div>
      }
    >
      {p.loggedIn && (
        <Row label={tp.account} description={usage?.account ?? tp.accountDescription(vendor)}>
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" onClick={() => void check()} loading={checking}>
              <RefreshCw className="h-3.5 w-3.5" /> {tp.refresh}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void act("providers.logout")}>
              <LogOut className="h-3.5 w-3.5" /> {tp.signOut}
            </Button>
          </div>
        </Row>
      )}
      <Row label={tp.model} description={tp.modelDescription}>
        <Select
          value={p.model ?? AUTO}
          onChange={(v) => void configure({ model: v === AUTO ? null : v, ...(keepsEffort(v) ? {} : { effort: null }) })}
          className="w-64"
          options={[{ value: AUTO, label: tp.modelDefault }, ...p.models, ...(p.model && !p.models.some((m) => m.value === p.model) ? [{ value: p.model, label: p.model }] : [])]}
          aria-label={`${name}: ${tp.model}`}
        />
      </Row>
      {efforts.length > 0 && (
        <Row label={sv.effortLabel} description={tp.effortDescription}>
          <Select
            value={p.effort ?? AUTO}
            onChange={(v) => void configure({ effort: v === AUTO ? null : v })}
            className="w-64"
            options={[{ value: AUTO, label: tp.effortDefault(chosen?.defaultEffort ?? null) }, ...efforts.map((l) => ({ value: l, label: l }))]}
            aria-label={`${name}: ${sv.effortLabel}`}
          />
        </Row>
      )}
      {SUBAGENT_EFFORT_PROVIDERS.includes(p.id) && efforts.length > 0 && (
        <Row label={sv.subagentEffortLabel} description={sv.subagentEffortDescription}>
          <Select
            value={p.subagentEffort ?? AUTO}
            onChange={(v) => void configure({ subagentEffort: v === AUTO ? null : v })}
            className="w-64"
            options={[{ value: AUTO, label: tp.subagentDefault }, ...[...new Set(p.models.flatMap((m) => m.efforts))].map((l) => ({ value: l, label: l }))]}
            aria-label={`${name}: ${sv.subagentEffortLabel}`}
          />
        </Row>
      )}
      <ProviderPath id={p.id} onSave={(path) => void configure({ path })} />
    </AgentCard>
  );
}

function ProviderPath({ id, onSave }: { id: ProviderId; onSave: (path: string | null) => void }) {
  const saved = useQueryClient().getQueryData<Settings>(keys.settings)?.providers[id].path ?? null;
  return <PathRow label={tp.path} description={tp.pathDescription} placeholder={tp.pathPlaceholder} value={saved} onSave={onSave} />;
}

/** Saved when the field is left or with Enter, so a half-typed path is never used. */
function PathRow({ label, description, placeholder, value, onSave }: { label: string; description: string; placeholder: string; value: string | null; onSave: (v: string | null) => void }) {
  const [draft, setDraft] = useState(value ?? "");
  const commit = () => {
    if (draft.trim() !== (value ?? "")) onSave(draft.trim() || null);
  };
  return (
    <Row label={label} description={description}>
      <Input value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} placeholder={placeholder} aria-label={label} className="w-64 font-mono text-small" />
    </Row>
  );
}
