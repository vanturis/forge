import { useEffect, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AGENT_NAMES, providerOf, type AgentId, type ContextUsage, type PermissionMode, type Project, type ProviderId, type Session } from "@forge/protocol";
import { errorMessage } from "@/lib/rpc";
import { call, keys, useDiagnostics, useProviders, useRuntimeInfo, useUsage } from "@/lib/queries";
import { useModelLabel } from "@/lib/models";
import { formatTokens, planLabel } from "@/lib/utils";
import { Dialog } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/misc";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Meter, MeterSkeleton, usageTone } from "@/components/ui/meter";
import { McpTab } from "@/components/extensions/McpTab";
import { extensionKeys } from "@/components/extensions/sections";
import { providerPlan, useProviderUsage } from "@/components/usage/ProviderUsage";
import { McpLoginButton } from "@/components/extensions/McpLogin";
import { UsageWindows, UsageWindowsSkeleton, usageUnavailableText, WindowDetail } from "@/components/usage/UsageWindows";
import { SessionUsageDetails } from "@/components/usage/SessionUsage";
import { ProfileBadge } from "@/components/projects/ProfileBadge";
import { contextTone } from "./ContextMeter";
import { compactSession } from "./useSendMessage";
import { useChatSurface } from "./chat-surface";
import { t } from "@/i18n";

interface InfoProps {
  project: Project;
  session: Session | null;
  /** who leads the chat: usage, status and servers are those of that program */
  agent: AgentId;
  onClose: () => void;
}

/**
 * Slash commands FORGE answers itself with a dialog over the chat, like the panels of /usage or /context
 * in the terminal. A new one only needs an entry here: it shows up in the slash menu and never goes to Claude.
 */
export interface InfoCommand {
  name: string;
  title: string;
  description: string;
  Body: (p: InfoProps) => ReactNode;
}

export const INFO_COMMANDS: InfoCommand[] = [
  { name: "usage", title: t.chat.info.usage.title, description: t.chat.info.usage.description, Body: UsageBody },
  { name: "context", title: t.chat.info.context.title, description: t.chat.info.context.description, Body: ContextBody },
  { name: "status", title: t.chat.info.status.title, description: t.chat.info.status.description, Body: StatusBody },
  { name: "mcp", title: t.chat.info.mcp.title, description: t.chat.info.mcp.description, Body: McpBody },
];

/**
 * The info command typed as the whole input ("/usage"), or null. `custom`: the name of a user or
 * project command of the same name the user picked; it goes to Claude instead.
 */
export function infoCommand(text: string, custom?: string | null): InfoCommand | null {
  const m = /^\/(\w+)$/.exec(text.trim());
  const name = m?.[1]!.toLowerCase();
  if (!name || name === custom?.toLowerCase()) return null;
  return INFO_COMMANDS.find((c) => c.name === name) ?? null;
}

/** Opens over the chat and blurs it; closing hands the focus back to the composer (Radix does that). */
export function InfoCommandDialog({ command, project, session, agent, onClose }: { command: InfoCommand | null } & InfoProps) {
  const surface = useChatSurface();
  // The last command stays rendered while the dialog fades out.
  const [shown, setShown] = useState(command);
  if (command && command !== shown) setShown(command);
  const Body = shown?.Body;
  return (
    <Dialog
      open={!!command}
      onOpenChange={(o) => !o && onClose()}
      title={shown?.title ?? ""}
      description={shown ? `/${shown.name}` : undefined}
      container={surface}
      overlayClassName="chat-dialog-overlay bg-overlay/40"
      className="w-140"
    >
      {Body && <Body project={project} session={session} agent={agent} onClose={onClose} />}
    </Dialog>
  );
}

function Rows({ rows }: { rows: Array<[string, ReactNode]> }) {
  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-body">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted">{k}</dt>
          <dd className="min-w-0 break-words">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function UsageBody(p: InfoProps) {
  const id = providerOf(p.agent);
  return id ? <ProviderUsageBody id={id} session={p.session} /> : <ClaudeUsageBody {...p} />;
}

/** The plan of the provider that leads the session, and what the session used. */
function ProviderUsageBody({ id, session }: { id: ProviderId; session: Session | null }) {
  const usage = useProviderUsage();
  const own = usage.data?.find((u) => u.provider === id);
  const problem = own?.error ?? (usage.isError ? errorMessage(usage.error) : null);
  if (!own && !problem && usage.isPending) return <UsageWindowsSkeleton plan />;
  const plan = providerPlan(own);
  return (
    <div className="space-y-4">
      {plan && <div className="text-body text-muted">{plan}</div>}
      {problem || !own?.windows.length ? (
        <div className="text-body text-muted">{problem ? t.providers.usage.failed(problem) : t.providers.usage.none}</div>
      ) : (
        own.windows.map((w) => <Meter key={w.key} label={w.label} value={w.utilization} detail={<WindowDetail w={w} />} toneOf={usageTone} precise />)
      )}
      {session && (
        <div className="space-y-3 border-t border-border pt-4">
          <div className="text-body font-semibold">{t.usage.session.sectionTitle}</div>
          <SessionUsageDetails sessionId={session.id} planShown />
        </div>
      )}
    </div>
  );
}

function ClaudeUsageBody({ session }: InfoProps) {
  const qc = useQueryClient();
  const usage = useUsage();
  const diag = useDiagnostics();
  // Opening the dialog is a request for the current numbers, not the ones from up to 5 minutes ago.
  useEffect(() => void qc.invalidateQueries({ queryKey: keys.usage }), [qc]);
  if (!usage.data) return <UsageWindowsSkeleton plan />;
  const plan = diag.data ? planLabel(diag.data.auth) : null;
  return (
    <div className="space-y-4">
      {!usage.data.available ? (
        <div className="text-body text-muted">{usageUnavailableText(usage.data)}</div>
      ) : (
        <>
          {plan && <div className="text-body text-muted">{plan}</div>}
          <UsageWindows usage={usage.data} />
        </>
      )}
      {session && (
        <div className="space-y-3 border-t border-border pt-4">
          <div className="text-body font-semibold">{t.usage.session.sectionTitle}</div>
          <SessionUsageDetails sessionId={session.id} />
        </div>
      )}
    </div>
  );
}

function useContextUsage(session: Session | null) {
  return useQuery({
    queryKey: ["contextUsage", session?.id],
    queryFn: () => call("sessions.contextUsage", { sessionId: session!.id }),
    enabled: !!session,
    placeholderData: session?.context ?? undefined,
  });
}

const KIND_LABEL: Record<ContextUsage["categories"][number]["kind"], string> = t.chat.info.context.kinds;

function ContextBody({ session, onClose }: InfoProps) {
  const ctx = useContextUsage(session);
  if (!session) return <div className="text-body text-muted">{t.chat.info.context.noSession}</div>;
  if (ctx.isLoading)
    return (
      <SkeletonRegion label={t.chat.info.context.loading} className="space-y-4">
        <MeterSkeleton />
        <div className="divide-y divide-border">
          {[45, 35, 55, 30, 40].map((w) => (
            <div key={w} className="flex h-8 items-center gap-4">
              <Skeleton className="h-3" style={{ width: `${w}%` }} />
              <Skeleton className="ml-auto h-2.5 w-14" />
              <Skeleton className="h-3 w-12" />
            </div>
          ))}
        </div>
      </SkeletonRegion>
    );
  const usage = ctx.data;
  if (!usage) return <div className="text-body text-muted">{t.chat.info.context.noReport}</div>;
  const order = { used: 0, deferred: 1, buffer: 2, free: 3 } as const;
  const categories = [...usage.categories].sort((a, b) => order[a.kind] - order[b.kind] || b.tokens - a.tokens);
  return (
    <div className="space-y-4">
      <Meter label={t.chat.info.context.window} value={usage.percentage} detail={t.chat.info.context.tokensOf(formatTokens(usage.totalTokens), formatTokens(usage.maxTokens))} toneOf={contextTone} />
      <table className="w-full text-body">
        <tbody className="divide-y divide-border">
          {categories.map((c) => (
            <tr key={`${c.kind}:${c.name}`}>
              <td className="py-1.5">{c.name}</td>
              <td className="py-1.5 text-caption text-subtle">{KIND_LABEL[c.kind]}</td>
              <td className="py-1.5 text-right tabular-nums text-muted">{formatTokens(c.tokens)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!!usage.mcpServers?.length && (
        <div className="space-y-1.5">
          <div className="text-small font-semibold">{t.chat.info.context.mcpTitle}</div>
          <table className="w-full text-body">
            <tbody className="divide-y divide-border">
              {usage.mcpServers.map((m) => (
                <tr key={m.name}>
                  <td className="py-1.5">{m.name}</td>
                  <td className="py-1.5 text-right tabular-nums text-muted">{formatTokens(m.tokens)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {session.live && (
        <div className="flex justify-end">
          <Button
            disabled={session.status !== "idle"}
            title={session.status !== "idle" ? t.chat.info.context.compactWhenIdle : undefined}
            onClick={() => {
              onClose();
              void compactSession(session.id);
            }}
          >
            {t.chat.info.context.compactNow}
          </Button>
        </div>
      )}
    </div>
  );
}

const MODE_LABEL: Record<PermissionMode, string> = t.chat.info.status.modes;

function StatusBody(p: InfoProps) {
  const id = providerOf(p.agent);
  return id ? <ProviderStatusBody {...p} id={id} /> : <ClaudeStatusBody {...p} />;
}

function ProviderStatusBody({ id, project, session }: InfoProps & { id: ProviderId }) {
  const s = t.chat.info.status;
  const state = useProviders().data?.find((x) => x.id === id);
  const servers = useQuery({ queryKey: [...extensionKeys.mcp(id, project.id), "known"], queryFn: () => call("mcp.list", { projectId: project.id, agent: id, known: true }) });
  if (!state)
    return (
      <SkeletonRegion label={s.loading} className="space-y-3">
        {[45, 60, 35, 70, 50].map((w) => (
          <Skeleton key={w} className="h-3" style={{ width: `${w}%` }} />
        ))}
      </SkeletonRegion>
    );
  const rows: Array<[string, ReactNode]> = [
    [AGENT_NAMES[id], state.path ? (state.version ?? s.unknownVersion) : s.notFound],
    [s.account, state.loggedIn ? s.loggedIn : s.loggedOut],
    [s.project, project.name],
    [s.folder, <span className="font-mono text-small">{session?.cwd ?? project.path}</span>],
    [s.profile, <ProfileBadge profile={session?.profile ?? project.profile} />],
  ];
  if (session)
    rows.push(
      [s.model, session.model ? (state.models.find((m) => m.value === session.model)?.label ?? session.model) : s.defaultValue],
      [s.effort, session.effort ?? s.defaultValue],
      [s.mode, MODE_LABEL[session.permissionMode]],
      [s.sessionId, <span className="font-mono text-small">{session.claudeSessionId ?? s.noSessionId}</span>],
    );
  rows.push([t.chat.info.mcp.title, servers.data?.length ? servers.data.map((x) => x.name).join(", ") : servers.isLoading ? <Skeleton className="h-3 w-32" /> : s.mcpNone]);
  return <Rows rows={rows} />;
}

function ClaudeStatusBody({ project, session }: InfoProps) {
  const diag = useDiagnostics();
  const runtime = useRuntimeInfo();
  const modelLabel = useModelLabel();
  if (!diag.data)
    return (
      <SkeletonRegion label={t.chat.info.status.loading} className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2">
        {Array.from({ length: session ? 10 : 6 }, (_, i) => (
          <div key={i} className="contents">
            <div className="flex h-5 items-center">
              <Skeleton className="h-3" style={{ width: 56 + ((i * 23) % 40) }} />
            </div>
            <div className="flex h-5 items-center">
              <Skeleton className="h-3" style={{ width: `${30 + ((i * 37) % 45)}%` }} />
            </div>
          </div>
        ))}
      </SkeletonRegion>
    );
  const d = diag.data;
  const login = !d.auth.loggedIn ? t.chat.info.status.loggedOut : (planLabel(d.auth) ?? d.auth.authMethod ?? t.chat.info.status.loggedIn);
  const mcp = runtime.data?.mcpServers ?? [];
  const rows: Array<[string, ReactNode]> = [
    ["Claude Code", d.claude.found ? (d.claude.version ?? t.chat.info.status.unknownVersion) : t.chat.info.status.notFound],
    [t.chat.info.status.account, login],
    [t.chat.info.status.project, project.name],
    [t.chat.info.status.folder, <span className="font-mono text-small">{session?.cwd ?? project.path}</span>],
    [t.chat.info.status.profile, <ProfileBadge profile={session?.profile ?? project.profile} />],
  ];
  if (session) {
    rows.push(
      [t.chat.info.status.model, session.model ? modelLabel(session.model) : t.chat.info.status.defaultValue],
      [t.chat.info.status.effort, session.effort ?? t.chat.info.status.defaultValue],
      [t.chat.info.status.mode, MODE_LABEL[session.permissionMode]],
      [t.chat.info.status.sessionId, <span className="font-mono text-small">{session.claudeSessionId ?? t.chat.info.status.noSessionId}</span>],
    );
  }
  rows.push([
    t.chat.info.mcp.title,
    runtime.isLoading ? (
      <SkeletonRegion label={t.chat.info.mcp.loading} className="flex h-5 items-center">
        <Skeleton className="h-3 w-32" />
      </SkeletonRegion>
    ) : mcp.length ? (
      t.chat.info.status.mcpConnected(mcp.filter((s) => s.status === "connected").length, mcp.length)
    ) : (
      t.chat.info.status.mcpNone
    ),
  ]);
  return <Rows rows={rows} />;
}

const MCP_STATUS: Record<string, { label: string; tone: "success" | "warning" | "danger" | "neutral" }> = {
  connected: { label: t.chat.info.mcp.connected, tone: "success" },
  pending: { label: t.chat.info.mcp.pending, tone: "neutral" },
  "needs-auth": { label: t.chat.info.mcp.needsAuth, tone: "warning" },
  failed: { label: t.chat.info.mcp.failed, tone: "danger" },
  disabled: { label: t.chat.info.mcp.disabled, tone: "neutral" },
};

function McpBody(p: InfoProps) {
  // The same list as under Extensions, with everything one can do there.
  return providerOf(p.agent) ? <McpTab agent={p.agent} projectId={p.project.id} /> : <ClaudeMcpBody {...p} />;
}

function ClaudeMcpBody({ project }: InfoProps) {
  const runtime = useRuntimeInfo();
  if (runtime.isLoading)
    return (
      <SkeletonRegion label={t.chat.info.mcp.loading} className="divide-y divide-border">
        {[40, 28, 52].map((w) => (
          <div key={w} className="flex h-9 items-center justify-between gap-3">
            <Skeleton className="h-3" style={{ width: `${w}%` }} />
            <Skeleton className="h-5 w-20 rounded-full" />
          </div>
        ))}
      </SkeletonRegion>
    );
  const servers = runtime.data?.mcpServers ?? [];
  if (!servers.length) return <div className="text-body text-muted">{t.chat.info.mcp.empty}</div>;
  return (
    <ul className="divide-y divide-border">
      {servers.map((s) => {
        const st = MCP_STATUS[s.status] ?? { label: s.status, tone: "neutral" as const };
        return (
          <li key={s.name} className="flex items-center justify-between gap-3 py-2 text-body">
            <span className="min-w-0 flex-1 truncate font-mono text-small">{s.name}</span>
            {s.status === "needs-auth" && <McpLoginButton name={s.name} projectId={project.id} />}
            <Badge tone={st.tone}>{st.label}</Badge>
          </li>
        );
      })}
    </ul>
  );
}
