import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Smartphone } from "lucide-react";
import { AGENT_FEATURES, REMOTE_APPS, type Project, type RemoteSession, type RemoteState } from "@forge/protocol";
import { AgentMark, agentOf } from "@/lib/agents";
import { call, keys } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { openExternal } from "@/lib/native";
import { clockTime, cn } from "@/lib/utils";
import { useUi } from "@/stores/ui";
import { toast } from "@/stores/toast";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ErrorBanner, LabelWithInfo, Spinner } from "@/components/ui/misc";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { t } from "@/i18n";

/**
 * Button + dialog to continue all running sessions on the phone, each in the app of its provider (Remote Control is global).
 * `compact`: only the icon, in the size of the other buttons of the title bar.
 */
export function RemoteControlButton({ project, compact = false }: { project: Project; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const state = useQuery({ queryKey: keys.remote, queryFn: () => call("remote.state", {}) });
  const enabled = state.data?.enabled ?? false;
  const sessions = state.data?.sessions ?? [];
  const connected = sessions.some((s) => s.state === "connected");
  const dot = !enabled
    ? null
    : sessions.some((s) => s.state === "error")
      ? "bg-danger"
      : connected
        ? "bg-success"
        : sessions.length
          ? "bg-warning animate-soft-pulse"
          : "bg-muted";
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={cn(
          "relative flex shrink-0 items-center whitespace-nowrap text-body transition-colors duration-120 hover:bg-surface-3 hover:text-fg",
          compact ? "h-7 w-7 justify-center rounded-full" : "h-9 gap-1.5 rounded-lg px-2.5",
          connected ? "text-success" : "text-muted",
        )}
        title={t.workspace.remote.title}
        aria-label={t.workspace.remote.ariaLabel}
      >
        <Smartphone className={compact ? "h-4 w-4" : "h-3.5 w-3.5"} />
        {!compact && <span className="hidden lg:inline">{t.workspace.remote.button}</span>}
        {dot && <span className={cn("absolute right-1 top-1 h-1.5 w-1.5 rounded-full", dot)} />}
      </button>
      <RemoteDialog open={open} onOpenChange={setOpen} project={project} state={state.data ?? null} loading={state.isLoading} />
    </>
  );
}

const STATE_LABEL: Record<RemoteSession["state"], string> = t.workspace.remote.state;

function RemoteDialog({
  open,
  onOpenChange,
  project,
  state,
  loading,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  project: Project;
  state: RemoteState | null;
  loading: boolean;
}) {
  const qc = useQueryClient();
  const activeSession = useUi((s) => s.activeSession[project.id] ?? null);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const enabled = state?.enabled ?? false;
  const sessions = [...(state?.sessions ?? [])].sort((a, b) => a.name.localeCompare(b.name));
  const connectedCount = sessions.filter((s) => s.state === "connected").length;
  const current =
    sessions.find((s) => s.sessionId === selected) ??
    sessions.find((s) => s.sessionId === activeSession) ??
    sessions.find((s) => s.projectId === project.id) ??
    sessions[0] ??
    null;

  const act = async (start: boolean) => {
    setBusy(true);
    try {
      qc.setQueryData(keys.remote, await call(start ? "remote.start" : "remote.stop", {}));
    } catch (e) {
      toast.error(t.workspace.remote.errorTitle, errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t.workspace.remote.title}
      description={t.workspace.remote.description}
    >
      <div className="flex flex-col gap-4">
        {loading ? (
          <SkeletonRegion label={t.workspace.remote.loading} className="flex items-center gap-3 rounded-lg border border-border px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="flex h-5 items-center">
                <Skeleton className="h-3.5 w-24" />
              </div>
              <div className="flex h-4 items-center">
                <Skeleton className="h-2.5 w-56" />
              </div>
            </div>
            <Skeleton className="h-8 w-28" />
          </SkeletonRegion>
        ) : (
          <div className="flex items-center gap-3 rounded-lg border border-border px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <LabelWithInfo
                info={t.workspace.remote.info}
                className="flex h-5"
              >
                <span className="text-body">{enabled ? t.workspace.remote.on : t.workspace.remote.off}</span>
              </LabelWithInfo>
              <div className="text-small text-muted">
                {!enabled
                  ? t.workspace.remote.appliesToAll
                  : sessions.length
                    ? t.workspace.remote.connectedOf(connectedCount, sessions.length)
                    : t.workspace.remote.noSession}
              </div>
            </div>
            {enabled ? (
              <Button variant="outline" onClick={() => void act(false)} loading={busy}>
                {t.workspace.remote.turnOff}
              </Button>
            ) : (
              <Button variant="primary" onClick={() => void act(true)} loading={busy}>
                {t.workspace.remote.turnOn}
              </Button>
            )}
          </div>
        )}

        {enabled && !sessions.length && (
          <p className="rounded-lg border border-dashed border-border px-3 py-2.5 text-body text-muted">
            {t.workspace.remote.noneRunning}
          </p>
        )}

        {enabled && sessions.length > 0 && (
          <div className="flex flex-col gap-1">
            {sessions.map((s) => (
              <button
                key={s.sessionId}
                onClick={() => setSelected(s.sessionId)}
                className={cn("flex items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-body hover:bg-surface-3", current?.sessionId === s.sessionId && "bg-surface-3")}
              >
                <StateDot state={s.state} />
                <AgentMark agent={agentOf(s)} size={14} />
                <span className="min-w-0 flex-1 truncate">
                  <span className="text-muted">{s.projectName}: </span>
                  {s.title || t.workspace.remote.sessionFallback}
                </span>
                <span className={cn("shrink-0 text-small", s.state === "error" ? "text-danger" : s.state === "connected" ? "text-success" : "text-muted")}>{STATE_LABEL[s.state]}</span>
              </button>
            ))}
          </div>
        )}

        {enabled && current && <SessionLink key={current.sessionId} session={current} />}
      </div>
    </Dialog>
  );
}

function StateDot({ state }: { state: RemoteSession["state"] }) {
  return <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", state === "connected" ? "bg-success" : state === "error" ? "bg-danger" : "bg-warning animate-soft-pulse")} />;
}

/** ChatGPT finds the computer once a code from here was typed into its app; after that it stays connected. */
function CodexPairing() {
  const m = t.workspace.remote.codex;
  const [code, setCode] = useState<{ code: string; expiresAt: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const pair = async () => {
    setBusy(true);
    try {
      setCode(await call("remote.pair", {}));
    } catch (e) {
      toast.error(m.noCode, errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-3 text-body">
      <p className="text-muted">{m.hint}</p>
      <div className="flex min-h-12 items-center gap-3 rounded-lg border border-border px-3 py-2">
        {code ? (
          <>
            <span className="select-text font-mono text-title tracking-[0.15em]">{code.code}</span>
            <span className="min-w-0 flex-1 text-small text-muted">{m.until(clockTime(code.expiresAt))}</span>
          </>
        ) : (
          <span className="min-w-0 flex-1 text-muted">{m.notPaired}</span>
        )}
        <Button size="sm" variant={code ? "outline" : "primary"} loading={busy} onClick={() => void pair()}>
          {code ? m.newCode : m.pair}
        </Button>
      </div>
      <p className="text-small text-subtle">{m.whole}</p>
    </div>
  );
}

function SessionLink({ session }: { session: RemoteSession }) {
  const agent = agentOf(session);
  const { by } = AGENT_FEATURES[agent].remote;
  const [qr, setQr] = useState<string | null>(null);
  const [shownQr, setShownQr] = useState<string | null>(null);

  useEffect(() => {
    if (!session.url) return setQr(null);
    const css = getComputedStyle(document.documentElement);
    const url = session.url;
    const color = { dark: css.getPropertyValue("--color-fg").trim(), light: css.getPropertyValue("--color-surface").trim() };
    // qrcode loads only when a code is shown.
    void import("qrcode").then(({ default: QRCode }) => QRCode.toDataURL(url, { margin: 1, width: 220, color })).then(setQr);
  }, [session.url]);

  if (session.state === "error") return <ErrorBanner title={t.workspace.remote.connectionFailed}>{session.message ?? t.workspace.remote.couldNotStart}</ErrorBanner>;
  if (session.state === "connecting" || (!session.url && by === "link")) {
    return (
      <div className="flex items-center gap-2 text-small text-muted">
        <Spinner className="h-3.5 w-3.5 shrink-0" /> {agent === "antigravity" ? t.workspace.remote.antigravity.waiting : t.workspace.remote.connecting(REMOTE_APPS[agent])}
      </div>
    );
  }
  if (by === "pairing") return <CodexPairing />;
  return (
    <div className="flex items-start gap-4">
      <div className="relative h-35 w-35 shrink-0">
        {qr && (
          <img
            src={qr}
            alt={t.workspace.remote.qrAlt(REMOTE_APPS[agent])}
            width={140}
            height={140}
            onLoad={() => setShownQr(qr)}
            className={cn("rounded-lg border border-border", shownQr !== qr && "invisible")}
          />
        )}
        {shownQr !== qr && (
          <SkeletonRegion label={t.workspace.remote.loadingQr} className="absolute inset-0">
            <Skeleton className="h-full w-full rounded-lg" />
          </SkeletonRegion>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-2 text-body">
        <div className="truncate font-semibold" title={session.name}>
          {agent === "antigravity" ? session.title || t.workspace.remote.sessionFallback : session.name}
        </div>
        <p className="text-muted">{agent === "antigravity" ? t.workspace.remote.antigravity.hint : t.workspace.remote.nameHint}</p>
        <div>
          <Button size="sm" onClick={() => void openExternal(session.url!)}>
            <ExternalLink className="h-3.5 w-3.5" /> {t.workspace.remote.openBrowser}
          </Button>
        </div>
      </div>
    </div>
  );
}
