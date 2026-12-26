import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Play, RotateCw, SendHorizontal, Square } from "lucide-react";
import type { DevServerState, Project } from "@forge/protocol";
import { call, keys, useDevServer, useDevServices } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { openExternal } from "@/lib/native";
import { useUi } from "@/stores/ui";
import { toast } from "@/stores/toast";
import { activeDraftKey, useDrafts } from "@/stores/drafts";
import { devOutputKey, useDevOutput } from "@/stores/dev-output";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { t } from "@/i18n";

/** Lines of dev server output handed to Claude; enough for a stack trace, small enough for the prompt. */
const LINES_FOR_CLAUDE = 80;

/** Start and stop of the dev server, or of a further process of the project. */
export function useDevActions(projectId: string, service?: string) {
  const qc = useQueryClient();
  const run = async (method: "devserver.start" | "devserver.stop", errorTitle: string) => {
    try {
      const next = await call(method, { projectId, service });
      if (!service) qc.setQueryData(keys.devServer(projectId), next);
      // Processes that belong to the dev server came up or went with it.
      void qc.invalidateQueries({ queryKey: keys.devServices(projectId) });
    } catch (e) {
      toast.error(errorTitle, errorMessage(e));
    }
  };
  return {
    start: () => {
      // A restart begins with an empty log, like a fresh terminal.
      useDevOutput.getState().set(devOutputKey(projectId, service), "");
      return run("devserver.start", t.workspace.devServer.notStarted);
    },
    stop: () => run("devserver.stop", t.workspace.devServer.notStopped),
  };
}

export function hostOf(url: string): string {
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

function statusBadge(state: DevServerState) {
  switch (state.status) {
    case "running":
      return <Badge tone="success">{t.workspace.devServer.running}</Badge>;
    case "exited":
      return <Badge tone={state.exitCode === 0 ? "neutral" : "danger"}>{t.workspace.devServer.exited}{state.exitCode !== null ? t.workspace.devServer.exitCode(state.exitCode) : ""}</Badge>;
    case "failed":
      return <Badge tone="danger">{t.workspace.devServer.startFailed}</Badge>;
    default:
      return <Badge>{t.workspace.devServer.stopped}</Badge>;
  }
}

/**
 * Output of the dev server (bottom panel and Dev-Tools tab), with a shortcut to hand the last lines to Claude.
 * `controls={false}` leaves status and start/stop to the tile of the Dev-Tools tab, which also puts its
 * field for the start command in place of the command (`command`).
 */
export function DevServerPanel({ project, controls = true, command, service }: { project: Project; controls?: boolean; command?: ReactNode; /** a further process instead of the dev server */ service?: string }) {
  const main = useDevServer(project.id);
  const services = useDevServices(project.id);
  const query = service ? services : main;
  const state = service ? services.data?.find((s) => s.service === service) : main.data;
  const outputKey = devOutputKey(project.id, service);
  const text = useDevOutput((s) => s.text[outputKey]);
  const { start, stop } = useDevActions(project.id, service);
  const scrollRef = useRef<HTMLPreElement>(null);
  const pinned = useRef(true);

  useEffect(() => {
    if (text !== undefined) return;
    call("devserver.output", { projectId: project.id, service })
      .then((r) => useDevOutput.getState().set(outputKey, r.text))
      .catch(() => useDevOutput.getState().set(outputKey, ""));
  }, [project.id, service, outputKey, text]);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [text]);

  const sendToClaude = () => {
    const lines = (text ?? "").trimEnd().split(/\r?\n/).slice(-LINES_FOR_CLAUDE).join("\n");
    if (!lines.trim()) return;
    const ui = useUi.getState();
    const key = activeDraftKey(project.id, ui.activeSession[project.id]);
    const block = t.workspace.devServer.forClaude(state?.command ?? t.workspace.devServer.name, lines);
    const drafts = useDrafts.getState();
    const cur = drafts.drafts[key]?.text ?? "";
    drafts.setText(key, cur.trim() ? `${cur.trimEnd()}\n\n${block}` : block);
    ui.setWorkspaceTab("chat");
    requestAnimationFrame(() => document.getElementById("composer-input")?.focus());
    toast.info(t.workspace.devServer.addedToMessage, t.workspace.devServer.addedToMessageHint);
  };

  if (query.isLoading)
    return (
      <div className="flex h-full flex-col">
        <div className="flex h-10 shrink-0 items-center gap-2 rule-b px-3" aria-hidden>
          {controls && <Skeleton className="h-5 w-14 rounded-full" />}
          <Skeleton className="h-2.5 w-32" />
          <div className="flex-1" />
          <Skeleton className="h-6 w-20" />
          {controls && <Skeleton className="h-6 w-20" />}
        </div>
        <OutputSkeleton />
      </div>
    );
  if (!state) return null;
  const running = state.status === "running";
  return (
    <div className="@container flex h-full flex-col">
      <div className="flex h-10 shrink-0 items-center gap-2 rule-b px-3 text-small">
        {controls && statusBadge(state)}
        {command ?? <span className="min-w-0 truncate font-mono text-subtle">{state.command ?? state.effectiveCommand ?? t.workspace.devServer.noCommand}</span>}
        {running && state.url && (
          <button onClick={() => void openExternal(state.url!)} className="flex shrink-0 items-center gap-1 font-mono text-accent hover:underline">
            {hostOf(state.url)} <ExternalLink className="h-3 w-3" />
          </button>
        )}
        {!command && <div className="flex-1" />}
        {!controls && running && (
          <Button size="sm" variant="ghost" onClick={() => void stop().then(start)} title={t.workspace.devServer.restartTitle}>
            <RotateCw className="h-3.5 w-3.5" /> <span className="hidden @xl:inline">{t.workspace.devServer.restart}</span>
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={sendToClaude} disabled={!text?.trim()} title={t.workspace.devServer.sendTitle}>
          <SendHorizontal className="h-3.5 w-3.5" /> <span className="hidden @xl:inline">{t.workspace.devServer.send}</span>
        </Button>
        {controls &&
          (running ? (
            <>
              <Button size="sm" variant="ghost" onClick={() => void stop().then(start)} title={t.workspace.devServer.restartTitle}>
                <RotateCw className="h-3.5 w-3.5" /> <span className="hidden @xl:inline">{t.workspace.devServer.restart}</span>
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void stop()} className="hover:text-danger" aria-label={t.workspace.devServer.stop} title={t.workspace.devServer.stop}>
                <Square className="h-3 w-3 fill-current" /> <span className="hidden @xl:inline">{t.workspace.devServer.stop}</span>
              </Button>
            </>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => void start()} disabled={!state.effectiveCommand} aria-label={t.workspace.devServer.start} title={t.workspace.devServer.start}>
              <Play className="h-3.5 w-3.5" /> <span className="hidden @xl:inline">{t.workspace.devServer.start}</span>
            </Button>
          ))}
      </div>
      {text === undefined ? (
        <OutputSkeleton />
      ) : (
        <pre
          ref={scrollRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 30;
          }}
          className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-all px-3 py-2 font-mono text-small leading-[1.45] text-muted"
        >
          {text || (state.effectiveCommand ? t.workspace.devServer.noOutput(state.effectiveCommand) : t.workspace.devServer.noCommandDetected)}
        </pre>
      )}
    </div>
  );
}

/** Log lines at the pre's padding and line height. */
function OutputSkeleton() {
  return (
    <SkeletonRegion label={t.workspace.devServer.loadingOutput} className="flex min-h-0 flex-1 flex-col overflow-hidden px-3 py-2">
      {[55, 70, 40, 62, 30].map((w) => (
        <div key={w} className="flex h-[1.45em] items-center text-small">
          <Skeleton className="h-2.5 rounded-sm" style={{ width: `${w}%` }} />
        </div>
      ))}
    </SkeletonRegion>
  );
}
