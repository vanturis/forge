import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownToLine, ArrowUp, Bot, History, Paperclip, Square } from "lucide-react";
import { withoutImageMarks, type SessionEvent, type SessionEventBody } from "@forge/protocol";
import { call, keys, useOlderHistory, useSession, useSessionHistory, useSettings } from "@/lib/queries";
import { EventFold } from "@/lib/event-fold";
import { errorMessage } from "@/lib/rpc";
import { toast } from "@/stores/toast";
import { useUi, type TaskView } from "@/stores/ui";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip } from "@/components/ui/misc";
import { useDrafts } from "@/stores/drafts";
import { cn, formatTokens } from "@/lib/utils";
import { AttachmentList } from "./AttachmentList";
import { useAttachments } from "./useAttachments";
import { useImageMarks } from "./image-marks";
import { formatElapsed } from "./working";
import { IncrementalItems } from "./chat-items";
import { ItemView } from "./ChatItemView";
import { Markdown } from "./Markdown";
import { FollowScroll } from "./FollowScroll";
import { LatestRows } from "./LatestRows";
import { TaskWorking } from "./WorkingIndicator";
import { t } from "@/i18n";

const NO_EVENTS: SessionEvent[] = [];
/** how often a running background command's output is read again */
const OUTPUT_POLL_MS = 1500;

type Body<T extends SessionEventBody["type"]> = Extract<SessionEventBody, { type: T }>;

/** Own history of a subagent or background command of this session, over the chat. */
export function TaskThreadDialog({ sessionId, projectDir }: { sessionId: string; projectDir: string }) {
  const task = useUi((s) => (s.taskView?.sessionId === sessionId ? s.taskView : null));
  const openTask = useUi((s) => s.openTask);
  // Leaving the session closes its task view; it would otherwise reopen on the way back.
  useEffect(() => () => {
    if (useUi.getState().taskView?.sessionId === sessionId) useUi.getState().openTask(null);
  }, [sessionId]);
  return (
    <Dialog
      open={!!task}
      onOpenChange={(open) => !open && openTask(null)}
      title={task?.title ?? ""}
      description={task?.kind === "shell" ? t.chat.task.shellDescription : t.chat.task.agentDescription}
      className="h-[80vh] w-225"
      bodyClassName="flex flex-col overflow-hidden p-0"
    >
      {task?.kind === "agent" ? (
        <FollowScroll key={task.toolUseId} className="px-5 py-4">
          <AgentThread task={task} projectDir={projectDir} />
        </FollowScroll>
      ) : task?.kind === "shell" ? (
        <FollowScroll key={task.taskId} className="px-5 py-4">
          <ShellOutput task={task} />
        </FollowScroll>
      ) : null}
      {task && <TaskComposer key={`composer-${task.kind === "agent" ? task.toolUseId : task.taskId}`} task={task} />}
    </Dialog>
  );
}

function AgentThread({ task, projectDir }: { task: Extract<TaskView, { kind: "agent" }>; projectDir: string }) {
  const { buffer } = useSessionHistory(task.sessionId);
  const session = useSession(task.sessionId).data ?? null;
  const events = buffer?.events ?? NO_EVENTS;
  const [builder] = useState(() => new IncrementalItems(task.toolUseId));
  const ownItems = useMemo(() => builder.build(events), [builder, events]);
  const [callFold] = useState(() => agentCallFold(task.toolUseId));
  const { use, result } = useMemo(() => agentCall(events, task.toolUseId, callFold), [events, task.toolUseId, callFold]);
  const { hasOlder, loading, loadOlder } = useOlderHistory(task.sessionId);
  const live = session?.subagents.find((a) => a.toolUseId === task.toolUseId) ?? session?.background.find((b) => b.toolUseId === task.toolUseId) ?? null;
  const [openedAt] = useState(() => new Date().toISOString());
  const running = !result && !!session?.live;
  const prompt = typeof use?.input.prompt === "string" ? use.input.prompt : null;
  // A finished subagent without steps in the timeline (session from the terminal, older FORGE): its transcript has them.
  const needsTranscript = !!buffer?.loaded && !ownItems.length && !running && !!session?.claudeSessionId;
  const transcript = useQuery({
    queryKey: ["subagentHistory", task.sessionId, task.toolUseId],
    queryFn: () => call("sessions.subagentHistory", { sessionId: task.sessionId, toolUseId: task.toolUseId }),
    enabled: needsTranscript,
    retry: false,
    staleTime: Infinity,
  });
  const transcriptItems = useMemo(() => (transcript.data?.found ? new IncrementalItems(task.toolUseId).build(transcript.data.events) : null), [transcript.data, task.toolUseId]);
  const fromTranscript = !ownItems.length && !!transcriptItems?.length;
  const items = fromTranscript ? transcriptItems! : ownItems;

  if (!buffer?.loaded) return <AgentThreadSkeleton />;
  return (
    <div className="space-y-4">
      <AgentStatus
        sessionId={task.sessionId}
        toolUseId={task.toolUseId}
        input={use?.input ?? null}
        running={running}
        failed={!!result?.isError}
        steps={items.filter((i) => i.kind === "tool").length}
        live={live}
        startedAt={live?.startedAt ?? null}
      />
      {hasOlder && !use && (
        <div className="flex justify-center">
          <Button size="sm" variant="outline" loading={loading} onClick={() => void loadOlder()}>
            <History className="h-3.5 w-3.5" /> {t.chat.panel.loadOlder}
          </Button>
        </div>
      )}
      {prompt && (
        <Section label={t.chat.task.prompt}>
          <div className="text-body text-muted">
            <Markdown text={prompt} />
          </div>
        </Section>
      )}
      <Section label={t.chat.task.steps}>
        {needsTranscript && transcript.isPending && <StepsSkeleton />}
        {transcript.error && <p className="mb-2 text-small text-danger">{t.chat.task.transcriptUnreadable(errorMessage(transcript.error))}</p>}
        {fromTranscript && <p className="mb-2 text-small text-subtle">{t.chat.task.fromTranscript}</p>}
        {items.length > 0 && (
          <LatestRows items={items} className="space-y-2">
            {(item) => <ItemView key={item.key} item={item} sessionId={task.sessionId} live={!!session?.live} projectDir={projectDir} />}
          </LatestRows>
        )}
        {!items.length && !running && !(needsTranscript && transcript.isPending) && <p className="text-body text-subtle">{t.chat.task.noSteps}</p>}
        {running && (
          <div className={items.length ? "mt-3" : undefined}>
            <TaskWorking startedAt={live?.startedAt ?? openedAt} progress={live?.summary} />
          </div>
        )}
      </Section>
      {result && (
        <Section label={result.isError ? t.chat.task.error : t.chat.task.result}>
          <div className={result.isError ? "text-body text-danger" : "text-body"}>
            <Markdown text={result.text || t.chat.task.empty} />
          </div>
        </Section>
      )}
    </div>
  );
}

type LiveTask = NonNullable<ReturnType<typeof useSession>["data"]>["subagents"][number] | NonNullable<ReturnType<typeof useSession>["data"]>["background"][number];

/**
 * What the subagent is (type, model), how far it is (state, time, tokens, tool calls) and what can be
 * done with it while it runs: move it to the background, stop it there.
 */
function AgentStatus({ sessionId, toolUseId, input, running, failed, steps, live, startedAt }: {
  sessionId: string;
  toolUseId: string;
  input: Record<string, unknown> | null;
  running: boolean;
  failed: boolean;
  steps: number;
  live: LiveTask | null;
  startedAt: string | null;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);
  const [busy, setBusy] = useState(false);
  const type = typeof input?.subagent_type === "string" ? input.subagent_type : live && "agentType" in live ? live.agentType : null;
  const model = typeof input?.model === "string" ? input.model : null;
  const tokens = live?.tokens ?? null;
  const toolUses = live && "toolUses" in live ? live.toolUses : steps;
  /** a subagent in the foreground is in session.subagents; one in the background in session.background */
  const inForeground = !!live && "toolUses" in live;
  const act = async (fn: () => Promise<unknown>, failedTitle: string) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast.error(failedTitle, errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const state = running ? t.chat.task.status.running : failed ? t.chat.task.status.failed : t.chat.task.status.done;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-border bg-surface-2 px-3 py-2 text-small">
      <span className="flex items-center gap-1.5 font-semibold text-fg">
        <span aria-hidden className={cn("h-2 w-2 rounded-full", running ? "animate-soft-pulse bg-accent" : failed ? "bg-danger" : "bg-success")} />
        {state}
      </span>
      {type && (
        <span className="flex items-center gap-1 text-muted">
          <Bot className="h-3.5 w-3.5" /> {type}
        </span>
      )}
      {model && <span className="text-muted">{t.chat.task.status.model(model)}</span>}
      {running && startedAt && <span className="tabular-nums text-muted">{formatElapsed(now - new Date(startedAt).getTime())}</span>}
      {toolUses > 0 && <span className="tabular-nums text-muted">{t.chat.task.status.toolUses(toolUses)}</span>}
      {tokens != null && tokens > 0 && <span className="tabular-nums text-muted">{t.chat.task.status.tokens(formatTokens(tokens))}</span>}
      {running && live && (
        <div className="ml-auto flex items-center gap-1.5">
          {inForeground ? (
            <Tooltip content={t.chat.working.toBackgroundTooltip}>
              <Button size="sm" variant="outline" loading={busy} onClick={() => void act(() => call("sessions.toBackground", { sessionId, toolUseId }), t.chat.working.notMoved)}>
                <ArrowDownToLine className="h-3.5 w-3.5" /> {t.chat.task.status.toBackground}
              </Button>
            </Tooltip>
          ) : (
            <Button size="sm" variant="outline" loading={busy} onClick={() => void act(() => call("sessions.stopTask", { sessionId, taskId: live.taskId }), t.chat.working.taskNotStopped)}>
              <Square className="h-3.5 w-3.5" /> {t.chat.working.stopTask}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** Same layout as the thread: the task, then steps as chat rows. */
function AgentThreadSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label={t.chat.task.loading}>
      <Skeleton className="h-9.5 w-full rounded-lg" />
      <SectionSkeleton>
        <Skeleton className="h-3 w-[80%]" />
        <Skeleton className="h-3 w-[55%]" />
      </SectionSkeleton>
      <SectionSkeleton>
        <StepsSkeleton />
      </SectionSkeleton>
    </div>
  );
}

/** Steps as chat rows: a dot and a line each. */
function StepsSkeleton() {
  return (
    <div className="space-y-2" role="status" aria-label={t.chat.task.loading}>
      {[60, 45, 70, 35].map((w, i) => (
        <div key={i} className="flex items-center gap-2.5">
          <Skeleton className="h-3.5 w-3.5 shrink-0 rounded-sm" />
          <Skeleton className="h-3" style={{ width: `${w}%` }} />
        </div>
      ))}
    </div>
  );
}

/** Lines of command output in the mono font. */
function ShellOutputSkeleton() {
  return (
    <div className="space-y-2" role="status" aria-label={t.chat.task.loading}>
      <Skeleton className="h-3 w-48" />
      <div className="space-y-1.5">
        {[75, 60, 85, 40, 65, 50].map((w, i) => (
          <Skeleton key={i} className="h-3" style={{ width: `${w}%` }} />
        ))}
      </div>
    </div>
  );
}

function SectionSkeleton({ children }: { children: ReactNode }) {
  return (
    <div>
      <Skeleton className="mb-2.5 h-2.5 w-16" />
      <div className="space-y-2">{children}</div>
    </div>
  );
}

interface AgentResult {
  isError: boolean;
  text: string;
}

interface CallState {
  use: Body<"tool.use"> | null;
  direct: Body<"tool.result"> | null;
  finished: Body<"background.task"> | null;
  /** the subagent ran as a task: in the background, or resumed by SendMessage after a run in the foreground */
  asTask: boolean;
}

/** What the events say about one Agent call, kept from call to call (EventFold). */
export const agentCallFold = (toolUseId: string) =>
  new EventFold<CallState>(
    () => ({ use: null, direct: null, finished: null, asTask: false }),
    (s, { body: b }) => {
      if (b.type === "tool.use" && b.toolUseId === toolUseId) s.use = b;
      else if (b.type === "tool.result" && b.toolUseId === toolUseId) s.direct = b;
      // A subagent resumed by SendMessage starts again under its first call: its earlier answer is no longer the last one.
      else if (b.type === "background.task" && b.toolUseId === toolUseId) {
        s.asTask = true;
        s.finished = b.state === "started" ? null : b;
      }
    },
  );

/**
 * The Agent call and its outcome. A subagent in the background answers its call at once with a
 * launch notice; its real answer comes with the end of the background task.
 */
export function agentCall(events: readonly SessionEvent[], toolUseId: string, fold = agentCallFold(toolUseId)): { use: Body<"tool.use"> | null; result: AgentResult | null } {
  const { use, direct, finished, asTask } = fold.over(events);
  // The call itself may sit on an older page that is not loaded; the launch notice tells it too.
  const background = asTask || use?.input.run_in_background === true || !!direct?.content.text.startsWith("Async agent launched");
  if (background && !direct?.isError) {
    return { use, result: finished ? { isError: finished.state === "failed", text: finished.summary ?? (finished.state === "stopped" ? t.chat.task.stopped : "") } : null };
  }
  return { use, result: direct && { isError: direct.isError, text: direct.content.text } };
}

function ShellOutput({ task }: { task: Extract<TaskView, { kind: "shell" }> }) {
  const session = useSession(task.sessionId).data ?? null;
  const background = session?.background.find((b) => b.taskId === task.taskId) ?? null;
  const running = !!background;
  const live = !!session?.live;
  const out = useQuery({
    queryKey: ["taskOutput", task.sessionId, task.taskId],
    queryFn: () => call("sessions.taskOutput", { sessionId: task.sessionId, taskId: task.taskId }),
    enabled: live,
    retry: false,
    refetchInterval: running ? OUTPUT_POLL_MS : false,
  });
  // Read once more when the command ends, so its last lines are there.
  const refetch = out.refetch;
  useEffect(() => {
    if (!running && live) void refetch();
  }, [running, live, refetch]);

  if (!session) return <ShellOutputSkeleton />;
  if (!live) return <p className="text-body text-subtle">{t.chat.task.sessionEnded}</p>;
  if (out.error) return <p className="text-body text-danger">{t.chat.task.outputUnreadable(errorMessage(out.error))}</p>;
  if (!out.data) return <ShellOutputSkeleton />;
  return (
    <div className="space-y-2">
      {(!running || out.data.truncated) && (
        <p className="text-small text-subtle">
          {!running && t.chat.task.finished}
          {out.data.truncated && t.chat.task.truncated(Math.round(out.data.totalBytes / 1024))}
        </p>
      )}
      {out.data.output ? (
        <pre className="whitespace-pre-wrap font-mono text-small leading-relaxed text-muted wrap-anywhere">{out.data.output}</pre>
      ) : (
        <p className="text-body text-subtle">
          {running
            ? t.chat.task.noOutputYet
            : t.chat.task.noOutput}
        </p>
      )}
      {background && (
        <div className="pt-1">
          <TaskWorking startedAt={background.startedAt} />
        </div>
      )}
    </div>
  );
}

/** Placeholder and hint of the input, by what can receive the message. */
export function composerText(kind: TaskView["kind"], sent: boolean): { placeholder: string; hint: string } {
  if (kind === "agent")
    return {
      placeholder: t.chat.task.agentPlaceholder,
      hint: sent ? t.chat.task.agentSent : t.chat.task.agentHint,
    };
  return {
    placeholder: t.chat.task.shellPlaceholder,
    hint: sent ? t.chat.task.shellSent : t.chat.task.shellHint,
  };
}

/**
 * Writes to the task, with images and files as in the chat (paste, drop, picker). Claude Code cannot
 * hand a message to a task itself: the session gets it with the task named, and passes it on to a
 * subagent with SendMessage.
 */
function TaskComposer({ task }: { task: TaskView }) {
  const draftKey = `task:${task.sessionId}:${task.kind === "agent" ? task.toolUseId : task.taskId}`;
  // In the draft like the attachments: closing the dialog must not lose it.
  const text = useDrafts((s) => s.drafts[draftKey]?.text ?? "");
  const setText = (next: string) => useDrafts.getState().setText(draftKey, next);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const qc = useQueryClient();
  const enterToSend = useSettings().data?.enterToSend ?? true;
  const attachments = useAttachments(draftKey, { exclusive: true, onImages: (numbers) => marks.insert(numbers) });
  const ref = useRef<HTMLTextAreaElement>(null);
  const marks = useImageMarks({
    field: ref,
    read: () => useDrafts.getState().drafts[draftKey]?.text ?? "",
    write: (next, caret) => {
      setText(next);
      requestAnimationFrame(() => {
        ref.current?.focus();
        ref.current?.setSelectionRange(caret, caret);
      });
    },
    count: attachments.images.length,
  });
  useEffect(() => {
    if (!task.compose) return;
    // After the dialog's own focus handling and a closing palette handing focus back.
    const t = setTimeout(() => ref.current?.focus(), 50);
    return () => clearTimeout(t);
  }, [task]);
  const { placeholder, hint } = composerText(task.kind, sent);
  const hasFiles = attachments.files.length > 0 || attachments.preparing.length > 0;
  const send = async () => {
    const typed = text.trim();
    if ((!typed && !hasFiles) || busy) return;
    setBusy(true);
    try {
      const files = await attachments.settled();
      if (!files) return;
      const next = withoutImageMarks(typed) ? typed : t.chat.task.attachmentsOnly;
      const target = task.kind === "agent" ? { toolUseId: task.toolUseId } : { taskId: task.taskId };
      qc.setQueryData(keys.session(task.sessionId), await call("sessions.messageTask", { sessionId: task.sessionId, ...target, text: next, attachments: files.map((f) => f.attachment) }));
      for (const f of files) if (f.preview) URL.revokeObjectURL(f.preview);
      useDrafts.getState().updateFiles(draftKey, () => []);
      setText("");
      setSent(true);
    } catch (e) {
      toast.error(t.chat.task.messageNotSent, errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="shrink-0 rule-t px-5 py-3">
      <div
        className={cn(
          "relative rounded-xl border bg-surface transition-colors",
          attachments.dragging ? "border-accent bg-accent-soft" : "border-border focus-within:border-accent",
        )}
      >
        {attachments.dragging && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-xl text-body text-accent">{t.chat.composer.dropFiles}</div>
        )}
        <AttachmentList files={attachments.files} preparing={attachments.preparing} onRemove={attachments.remove} images={attachments.images} hot={marks.hot} onHot={marks.setHot} onMark={(n) => marks.insert([n])} />
        <div className="flex items-end gap-1.5 p-1.5">
          <Tooltip content={t.chat.composer.attachTooltip}>
            <Button size="icon" variant="ghost" className="h-9 w-9 shrink-0" onClick={() => void attachments.pick()} aria-label={t.chat.composer.attach} disabled={attachments.full}>
              <Paperclip className="h-4 w-4" />
            </Button>
          </Tooltip>
          <Textarea
            ref={ref}
            value={text}
            className="border-0 bg-transparent shadow-none focus-visible:outline-none"
            onChange={(e) => {
              setText(e.target.value);
              if (sent) setSent(false);
            }}
            onPaste={(e) => {
              const pasted = Array.from(e.clipboardData.files);
              if (pasted.length) {
                e.preventDefault();
                void attachments.addBlobs(pasted);
              }
            }}
            placeholder={placeholder}
            aria-label={placeholder}
            rows={Math.min(6, Math.max(1, text.split("\n").length))}
            onKeyDown={(e) => {
              if (marks.onKey(e)) return;
              if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
              if (enterToSend ? !e.shiftKey && !e.ctrlKey : e.ctrlKey || e.metaKey) {
                e.preventDefault();
                void send();
              }
            }}
          />
          <Button size="icon" variant="primary" className="h-9 w-9 shrink-0" onClick={() => void send()} loading={busy} disabled={!text.trim() && !hasFiles} aria-label={t.chat.composer.sendLabel}>
            {!busy && <ArrowUp className="h-4 w-4" />}
          </Button>
        </div>
      </div>
      <p className="mt-1.5 text-caption text-subtle">{hint}</p>
    </div>
  );
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 text-small font-medium text-subtle">{label}</h3>
      {children}
    </section>
  );
}
