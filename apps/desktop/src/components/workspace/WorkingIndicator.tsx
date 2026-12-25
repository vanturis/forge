import { useContext, memo, useEffect, useState, type ReactNode } from "react";
import { ArrowDownToLine, Bot, ChevronDown, ChevronUp, PanelRightOpen, Hourglass, MessageSquareText, MessagesSquare, RefreshCw, Square, SquareTerminal } from "lucide-react";
import type { ApiRetry, BackgroundTask, SubagentProgress } from "@forge/protocol";
import { call } from "@/lib/queries";
import { errorMessage } from "@/lib/rpc";
import { toast } from "@/stores/toast";
import { useUi, type TaskView } from "@/stores/ui";
import { cn, formatTokens } from "@/lib/utils";
import { contextItems } from "@/lib/context-menu";
import type { MenuItem } from "@/components/ui/dropdown";
import { Button } from "@/components/ui/button";
import { Kbd, Tooltip } from "@/components/ui/misc";
import { ChatRow } from "./ChatRow";
import { AgentContext, AgentMark } from "@/lib/agents";
import { PROVIDER_TONE } from "@/components/providers/provider-tone";
import { useLatestFirst } from "./latest-first";
import { formatElapsed, pickPhrase, retryText } from "./working";
import { t } from "@/i18n";

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** What opens when a background task is clicked: a subagent's history or a command's output. */
export function taskViewOf(task: BackgroundTask, sessionId: string | undefined): TaskView | null {
  if (!sessionId) return null;
  if (task.taskType === "local_agent") return task.toolUseId ? { kind: "agent", sessionId, toolUseId: task.toolUseId, title: task.description } : null;
  return { kind: "shell", sessionId, taskId: task.taskId, toolUseId: task.toolUseId, title: task.description };
}

/** Right-click entries of a task: open it, write to it, and what its row offers besides. */
export function taskMenu(task: TaskView | null, more: MenuItem[] = []): MenuItem[] {
  if (!task) return more;
  const openTask = useUi.getState().openTask;
  return [
    task.kind === "agent"
      ? { label: t.chat.working.openSubagentHistory, icon: <MessagesSquare className="h-3.5 w-3.5" />, onSelect: () => openTask(task) }
      : { label: t.chat.tool.viewOutput, icon: <SquareTerminal className="h-3.5 w-3.5" />, onSelect: () => openTask(task) },
    { label: t.chat.working.writeMessage, icon: <MessageSquareText className="h-3.5 w-3.5" />, onSelect: () => openTask({ ...task, compose: true }) },
    ...(task.kind === "agent" && !useUi.getState().agentBoard ? [{ label: t.chat.board.open, icon: <PanelRightOpen className="h-3.5 w-3.5" />, onSelect: () => useUi.getState().openAgentBoard({ sessionId: task.sessionId, toolUseId: task.toolUseId }) }] : []),
    ...more,
  ];
}

const NO_AGENTS: SubagentProgress[] = [];
/** Rows shown while a long task list is folded; a list one row longer is shown whole, hiding a single row saves nothing. */
const FOLDED_ROWS = 3;

/**
 * Many background tasks or subagents would push the chat out of view: past FOLDED_ROWS + 1 the list
 * folds to the rows with the latest news, and unfolded it scrolls within a fixed height. `follow`: the
 * session whose subagents can also be followed in the panel beside the chat.
 */
function useFolded<T>(items: T[], follow: string | null) {
  const [open, setOpen] = useState(false);
  const foldable = items.length > FOLDED_ROWS + 1;
  const shown = foldable && !open ? items.slice(0, FOLDED_ROWS) : items;
  const toggle = (foldable || follow) && (
    <ChatRow>
      <div className="flex items-center gap-4">
      {foldable && (
      <button
        type="button"
        className="flex items-center gap-1 text-subtle underline-offset-2 hover:text-fg hover:underline"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        {open ? t.ui.showFewer : t.chat.working.moreTasks(items.length - FOLDED_ROWS)}
      </button>
      )}
      {follow && (
        <button type="button" className="text-subtle underline-offset-2 hover:text-fg hover:underline" onClick={() => useUi.getState().openAgentBoard({ sessionId: follow, toolUseId: null })}>
          {t.chat.board.open}
        </button>
      )}
      </div>
    </ChatRow>
  );
  return { shown, toggle, scrolls: foldable && open };
}

/** Name of a task; a button that opens its own history when there is one. */
function TaskTitle({ task, className, children }: { task: TaskView | null; className?: string; children: ReactNode }) {
  const openTask = useUi((s) => s.openTask);
  if (!task) return <span className={cn("min-w-0 truncate", className)}>{children}</span>;
  return (
    <button
      type="button"
      className={cn("min-w-0 truncate text-left underline-offset-2 hover:underline", className)}
      title={task.kind === "agent" ? t.chat.working.openSubagentHistory : t.chat.tool.viewOutput}
      onClick={() => openTask(task)}
    >
      {children}
    </button>
  );
}

/** Commands and subagents Claude left running in the background; each can be stopped on its own. */
export const BackgroundIndicator = memo(function BackgroundIndicator({ tasks, sessionId }: { tasks: BackgroundTask[]; sessionId?: string }) {
  const now = useNow();
  const [stopping, setStopping] = useState<Set<string>>(() => new Set());
  const stop = async (taskId: string) => {
    if (!sessionId) return;
    setStopping((s) => new Set(s).add(taskId));
    try {
      await call("sessions.stopTask", { sessionId, taskId });
    } catch (e) {
      toast.error(t.chat.working.taskNotStopped, errorMessage(e));
      setStopping((s) => {
        const next = new Set(s);
        next.delete(taskId);
        return next;
      });
    }
  };
  const inPanel = useUi((s) => !!sessionId && s.agentBoard?.sessionId === sessionId);
  const fold = useFolded(useLatestFirst(inPanel ? tasks.filter((x) => x.taskType !== "local_agent") : tasks), sessionId && !inPanel && tasks.filter((x) => x.taskType === "local_agent").length > 1 ? sessionId : null);
  return (
    <div className="flex flex-col gap-0.5 px-6 pb-4 text-small">
      <div className={cn("flex flex-col gap-0.5", fold.scrolls && "max-h-48 overflow-y-auto")}>
        {fold.shown.map((task) => (
          <ChatRow key={task.taskId} marker={<Hourglass className="animate-soft-pulse h-3.5 w-3.5 text-accent" />}>
            <div
              className="group/task flex min-w-0 items-baseline gap-2"
              onContextMenu={contextItems(() =>
                taskMenu(taskViewOf(task, sessionId), sessionId ? [{ label: t.chat.working.stopTask, icon: <Square className="h-3.5 w-3.5" />, onSelect: () => void stop(task.taskId) }] : []),
              )}
            >
              <TaskTitle task={taskViewOf(task, sessionId)} className="text-fg">
                {t.chat.working.inBackground(task.description)}
              </TaskTitle>
              {task.summary && (
                <span className="min-w-0 truncate text-muted" title={task.summary}>
                  · {task.summary}
                </span>
              )}
              <span className="shrink-0 tabular-nums text-subtle">{t.chat.working.since(formatElapsed(now - new Date(task.startedAt).getTime()))}</span>
              {sessionId && (
                <Tooltip content={t.chat.working.stopTask}>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    className="h-5 w-5 shrink-0 self-center opacity-0 group-hover/task:opacity-100 focus-visible:opacity-100"
                    aria-label={t.chat.working.stopNamed(task.description)}
                    loading={stopping.has(task.taskId)}
                    onClick={() => void stop(task.taskId)}
                  >
                    {!stopping.has(task.taskId) && <Square className="h-3 w-3" />}
                  </Button>
                </Tooltip>
              )}
            </div>
          </ChatRow>
        ))}
      </div>
      {fold.toggle}
      <ChatRow>
        <span className="text-subtle">{t.chat.working.backgroundNote(tasks.length)}</span>
      </ChatRow>
    </div>
  );
});

/** The turning mark of whoever leads and a working phrase that changes now and then; `children` follow the phrase. */
export function WorkingLine({ startedAt, now, children }: { startedAt: string; now: number; children?: ReactNode }) {
  const agent = useContext(AgentContext);
  return (
    <ChatRow
      marker={
        // The turning mark is a square: at an angle its corners reach past the line. Clipped to its own box,
        // it can never give a scrolling parent something to scroll.
        <span className="flex h-[18px] w-[18px] shrink-0 overflow-clip rounded-full">
          <span className="flex motion-safe:animate-spin-slow">
            <AgentMark agent={agent} size={18} />
          </span>
        </span>
      }
    >
      <span className={cn("font-medium", agent === "claude" ? "text-claude" : PROVIDER_TONE[agent].text)}>{pickPhrase(startedAt, now - new Date(startedAt).getTime())} …</span> {children}
    </ChatRow>
  );
}

/** A subagent or background command at work, in the window with its own history or output. */
export function TaskWorking({ startedAt, progress }: { startedAt: string; progress?: string | null }) {
  const now = useNow();
  return (
    <div className="text-small">
      <WorkingLine startedAt={startedAt} now={now}>
        {progress && <span className="text-muted">{progress} </span>}
        <span className="tabular-nums text-subtle">({formatElapsed(now - new Date(startedAt).getTime())})</span>
      </WorkingLine>
    </div>
  );
}

/**
 * Activity line under the chat while a turn runs, like the spinner line of the Claude Code shell.
 * Subagents of the turn are listed below it with their latest progress; each can be sent to the
 * background, so the turn goes on without waiting for it. A request Claude Code sends again after
 * a failure gets its own line: the turn waits, it is not stuck.
 */
export const WorkingIndicator = memo(function WorkingIndicator({
  startedAt,
  subagents = [],
  sessionId,
  retry,
  thinkingTokens,
  thinking = false,
  quiet = false,
}: {
  startedAt: string;
  subagents?: SubagentProgress[];
  sessionId?: string;
  retry?: ApiRetry | null;
  thinkingTokens?: number | null;
  thinking?: boolean;
  /** the chat above already shows that Claude works (focus view): only subagents and retries */
  quiet?: boolean;
}) {
  const now = useNow();
  const elapsed = now - new Date(startedAt).getTime();
  // Subagents shown in the panel beside the chat are not listed a second time.
  const inPanel = useUi((s) => !!sessionId && s.agentBoard?.sessionId === sessionId);
  const agents = useFolded(useLatestFirst(inPanel ? NO_AGENTS : subagents), sessionId && !inPanel && subagents.length > 1 ? sessionId : null);
  const toBackground = async (toolUseId: string | null) => {
    if (!sessionId) return;
    try {
      const r = await call("sessions.toBackground", { sessionId, toolUseId: toolUseId ?? undefined });
      if (!r.moved) toast.info(t.chat.working.nothingMoved, t.chat.working.subagentDone);
    } catch (e) {
      toast.error(t.chat.working.notMoved, errorMessage(e));
    }
  };
  if (quiet && (!subagents.length || inPanel) && !retry) return null;
  return (
    // No scrolling here: a scroll bar would flicker next to the turning mark. Only the unfolded list of subagents scrolls.
    <div data-working-indicator className={cn("shrink-0 overflow-clip px-6 pt-2 text-small", quiet && "chat-lane chat-lane-focus")}>
      {!quiet && <WorkingLine startedAt={startedAt} now={now}>
        <span className="tabular-nums text-subtle">
          ({formatElapsed(elapsed)}
          {thinkingTokens != null && !retry && <> · {(thinking ? t.chat.working.thinking : t.chat.working.thought)(formatTokens(thinkingTokens))}</>} · <Kbd>Esc</Kbd> {t.chat.working.toInterrupt})
        </span>
      </WorkingLine>}
      {retry && (
        <ChatRow marker={<RefreshCw className="h-3.5 w-3.5 text-warning" />}>
          <span className="text-muted" role="status">
            {retryText(retry, now)}
          </span>
        </ChatRow>
      )}
      <div className={cn(agents.scrolls && "max-h-48 overflow-y-auto")}>
      {agents.shown.map((a) => (
        <ChatRow key={a.taskId} marker={<Bot className="h-3.5 w-3.5 text-subtle" />}>
          <div
            className="group/agent flex min-w-0 items-baseline gap-2"
            onContextMenu={contextItems(() =>
              taskMenu(sessionId && a.toolUseId ? { kind: "agent", sessionId, toolUseId: a.toolUseId, title: a.description } : null, sessionId ? [{ label: t.chat.working.toBackground, icon: <ArrowDownToLine className="h-3.5 w-3.5" />, onSelect: () => void toBackground(a.toolUseId) }] : []),
            )}
          >
            <TaskTitle task={sessionId && a.toolUseId ? { kind: "agent", sessionId, toolUseId: a.toolUseId, title: a.description } : null} className="text-fg">
              {a.description}
            </TaskTitle>
            <span className="min-w-0 truncate text-muted" title={a.summary ?? undefined}>
              {a.summary ?? (a.lastTool ? t.chat.working.usesTool(a.lastTool) : t.chat.working.starting)}
            </span>
            <span className="shrink-0 tabular-nums text-subtle">
              {t.chat.working.toolCalls(a.toolUses)} · {formatElapsed(now - new Date(a.startedAt).getTime())}
            </span>
            {sessionId && (
              <Tooltip content={t.chat.working.toBackgroundTooltip}>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  className="h-5 w-5 shrink-0 self-center opacity-0 group-hover/agent:opacity-100 focus-visible:opacity-100"
                  aria-label={t.chat.working.toBackgroundNamed(a.description)}
                  onClick={() => void toBackground(a.toolUseId)}
                >
                  <ArrowDownToLine className="h-3 w-3" />
                </Button>
              </Tooltip>
            )}
          </div>
        </ChatRow>
      ))}
      </div>
      {agents.toggle}
    </div>
  );
});
