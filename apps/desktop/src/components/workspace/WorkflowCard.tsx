import { useMemo } from "react";
import { Copy, ExternalLink, Workflow } from "lucide-react";
import type { SessionEvent } from "@forge/protocol";
import { useSession, useSessionHistory } from "@/lib/queries";
import { openExternal } from "@/lib/native";
import { contextItems, copyText } from "@/lib/context-menu";
import { Badge } from "@/components/ui/misc";
import { FileLink } from "./file-links";
import { t } from "@/i18n";

type Tone = "neutral" | "accent" | "success" | "warning" | "danger";

export interface WorkflowInfo {
  /** meta.name of the script, or the saved workflow the call names */
  name: string | null;
  description: string | null;
  phases: string[];
  /** a saved workflow (input.name) instead of a script */
  saved: string | null;
  resumes: string | null;
  runId: string | null;
  taskId: string | null;
  scriptPath: string | null;
  sessionUrl: string | null;
  remote: boolean;
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
/** A value after "Label:" on a line of the Workflow tool's answer (checked with Claude Code 2.1.337). */
const line = (text: string, label: string) => new RegExp(`^${label}:\\s*(.+)$`, "m").exec(text)?.[1]?.trim() ?? null;

/**
 * What the Workflow call and its answer tell: meta.name, description and phase titles from the script
 * (a pure literal by the tool's rules), the run and task ids and the stored script from the answer.
 */
export function parseWorkflow(input: Record<string, unknown>, resultText: string | null): WorkflowInfo {
  const script = str(input.script) ?? "";
  const meta = /export\s+const\s+meta\s*=\s*\{([\s\S]*?)\n?\}\s*;?\s*(?:\n|$)/.exec(script)?.[1] ?? "";
  const field = (key: string) => new RegExp(`\\b${key}\\s*:\\s*(['"\`])((?:(?!\\1).)*)\\1`).exec(meta)?.[2] ?? null;
  const phasesBlock = /\bphases\s*:\s*\[([\s\S]*?)\]/.exec(meta)?.[1] ?? "";
  const phases = [...phasesBlock.matchAll(/\btitle\s*:\s*(['"`])((?:(?!\1).)*)\1/g)].map((m) => m[2]!);
  const text = resultText ?? "";
  const scriptPath = line(text, "Script file") ?? str(input.scriptPath);
  const sessionUrl = /https:\/\/\S+/.exec(line(text, "Session URL") ?? "")?.[0] ?? null;
  return {
    name: field("name") ?? str(input.name) ?? (scriptPath ? scriptPath.replace(/^.*[\\/]/, "").replace(/-wf_[^.]+\.js$|\.js$/, "") : null),
    description: field("description"),
    phases,
    saved: str(input.name),
    resumes: str(input.resumeFromRunId),
    runId: line(text, "Run ID"),
    taskId: /\bTask ID:\s*(\S+)/.exec(text)?.[1] ?? null,
    scriptPath,
    sessionUrl,
    remote: /remote|cloud/i.test(text.split("\n")[0] ?? "") || !!sessionUrl,
  };
}

/** The workflow's state: its background task while it runs, its end from the task's last event. */
function workflowState(events: readonly SessionEvent[], toolUseId: string, running: boolean, result: { isError: boolean } | null): { label: string; tone: Tone } {
  const c = t.chat.cards.workflow;
  if (!result) return { label: c.waiting, tone: "accent" };
  if (result.isError) return { label: c.notStarted, tone: "danger" };
  if (running) return { label: c.running, tone: "accent" };
  let end: string | null = null;
  for (const e of events) if (e.body.type === "background.task" && e.body.toolUseId === toolUseId) end = e.body.state;
  if (end === "completed") return { label: c.done, tone: "success" };
  if (end === "failed") return { label: c.failed, tone: "danger" };
  if (end === "stopped") return { label: c.stopped, tone: "neutral" };
  return { label: c.launched, tone: "neutral" };
}

const NO_EVENTS: SessionEvent[] = [];

/** A run of the Workflow tool: name, phases and state instead of the raw script. */
export function WorkflowCard({ sessionId, toolUseId, input, result }: { sessionId: string; toolUseId: string; input: Record<string, unknown>; result: { text: string; isError: boolean } | null }) {
  const c = t.chat.cards.workflow;
  const info = useMemo(() => parseWorkflow(input, result?.text ?? null), [input, result?.text]);
  const session = useSession(sessionId).data ?? null;
  const events = useSessionHistory(sessionId).buffer?.events ?? NO_EVENTS;
  const running = !!session?.background.some((b) => b.toolUseId === toolUseId);
  const state = workflowState(events, toolUseId, running, result);
  const shownState = info.remote && state.label === c.launched ? { label: c.remote, tone: "neutral" as Tone } : state;
  const menu = contextItems(() => [
    ...(info.runId ? [{ label: c.copyRunId, icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => void copyText(info.runId!) }] : []),
    ...(info.scriptPath ? [{ label: c.copyScript, icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => void copyText(info.scriptPath!) }] : []),
    ...(info.sessionUrl ? [{ label: c.openSession, icon: <ExternalLink className="h-3.5 w-3.5" />, onSelect: () => void openExternal(info.sessionUrl!) }] : []),
  ]);
  return (
    <div className="rounded-md border border-border bg-surface" role="group" aria-label={c.title(info.name)} onContextMenu={menu}>
      <div className="flex items-center gap-2 px-3 py-2 text-body">
        <Workflow className="h-4 w-4 shrink-0 text-accent" />
        <span className="min-w-0 truncate font-semibold">{c.title(info.name)}</span>
        <Badge tone={shownState.tone} className={shownState.label === c.running || shownState.label === c.waiting ? "animate-soft-pulse" : undefined}>
          {shownState.label}
        </Badge>
        {info.phases.length > 0 && <span className="ml-auto shrink-0 text-small text-subtle">{c.phases(info.phases.length)}</span>}
      </div>
      {(info.description || info.phases.length > 0 || info.saved || info.resumes) && (
        <div className="space-y-1.5 border-t border-border px-3 py-2.5">
          {info.description && <div className="text-body text-muted">{info.description}</div>}
          {info.saved && !info.description && <div className="text-body text-muted">{c.named(info.saved)}</div>}
          {info.resumes && <div className="text-small text-subtle">{c.resumes(info.resumes)}</div>}
          {info.phases.length > 0 && (
            <ol className="flex flex-wrap items-center gap-1.5 text-small text-muted">
              {info.phases.map((p, i) => (
                <li key={i} className="flex items-center gap-1.5">
                  {i > 0 && <span aria-hidden className="text-subtle">›</span>}
                  <span className="rounded-sm bg-surface-2 px-1.5 py-0.5">{p}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
      {(info.runId || info.scriptPath) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border px-3 py-2 text-small text-subtle">
          {info.runId && <span className="font-mono">{c.run(info.runId)}</span>}
          {info.scriptPath && (
            <span className="min-w-0 truncate">
              {c.script}:{" "}
              <FileLink fileRef={{ path: info.scriptPath.replace(/\\/g, "/"), line: null, bare: false, isFile: true }} className="font-mono">
                {info.scriptPath.replace(/^.*[\\/]/, "")}
              </FileLink>
            </span>
          )}
        </div>
      )}
      {result?.isError && <div className="border-t border-border px-3 py-2 text-small text-danger">{result.text}</div>}
    </div>
  );
}
