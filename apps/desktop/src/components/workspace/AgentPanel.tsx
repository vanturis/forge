import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, CircleSlash, X } from "lucide-react";
import type { Session, SessionEvent } from "@forge/protocol";
import { contextItems } from "@/lib/context-menu";
import { useExitPresence } from "@/lib/timing-hooks";
import { cn } from "@/lib/utils";
import { useUi } from "@/stores/ui";
import { Button } from "@/components/ui/button";
import { Collapse } from "@/components/ui/collapse";
import { PixelFire } from "@/components/ui/pixels";
import { t } from "@/i18n";
import { agentRunFold, agentRuns, pickStage, type AgentRun } from "./agent-runs";
import { IncrementalItems } from "./chat-items";
import { workLabel, type ToolItem } from "./focus-items";
import { Markdown } from "./Markdown";
import { agentCall, agentCallFold } from "./TaskThread";
import { taskMenu } from "./WorkingIndicator";
import { formatElapsed } from "./working";

/** Subagents that stand open by themselves: the ones where something happens. */
const OPEN_ROWS = 3;
/** length of the panel's way out (.agent-panel in styles.css) */
const LEAVE_MS = 320;

/** All subagents of the session beside the chat, each once: what it does, and its words while there is news. */
export function AgentPanel({ sessionId, session, events, projectDir }: { sessionId: string; session: Session | null; events: SessionEvent[]; projectDir: string }) {
  const board = useUi((s) => (s.agentBoard?.sessionId === sessionId ? s.agentBoard : null));
  const presence = useExitPresence(!!board, LEAVE_MS);
  // Leaving the session closes it, like the history of a task.
  useEffect(() => () => {
    if (useUi.getState().agentBoard?.sessionId === sessionId) useUi.getState().openAgentBoard(null);
  }, [sessionId]);
  if (!presence.mounted) return null;
  return (
    <aside aria-label={t.chat.board.title} className="agent-panel" data-leaving={presence.leaving || undefined}>
      <Runs first={board?.toolUseId ?? null} sessionId={sessionId} session={session} events={events} projectDir={projectDir} />
    </aside>
  );
}

function Runs({ first, sessionId, session, events, projectDir }: { first: string | null; sessionId: string; session: Session | null; events: SessionEvent[]; projectDir: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const [fold] = useState(agentRunFold);
  const runs = useMemo(() => agentRuns(events, session, now, fold), [events, session, now, fold]);
  // The order stays as they started; only the finished ones go below the others.
  const rows = [...runs.filter((r) => r.state === "running"), ...runs.filter((r) => r.state !== "running")];
  const working = runs.filter((r) => r.state === "running").length;
  const [auto, setAuto] = useState<string[]>([]);
  const next = pickStage(auto, runs.filter((r) => r.state === "running"), now, OPEN_ROWS);
  if (next.join() !== auto.join()) setAuto(next);
  /** what the reader opened or closed by hand */
  const [own, setOwn] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [asked, setAsked] = useState<string | null>(null);
  if (first !== asked) {
    setAsked(first);
    if (first) setOwn(new Map(own).set(first, true));
  }
  const isOpen = (id: string) => own.get(id) ?? next.includes(id);

  const list = useRef<HTMLUListElement>(null);
  const tops = useRef(new Map<string, number>());
  const order = rows.map((r) => r.toolUseId).join();
  // Whoever is done glides down to the others.
  useLayoutEffect(() => {
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const seen = new Map<string, number>();
    for (const el of list.current?.querySelectorAll<HTMLElement>("[data-run]") ?? []) {
      const before = tops.current.get(el.dataset.run!);
      seen.set(el.dataset.run!, el.offsetTop);
      if (!still && before !== undefined && before !== el.offsetTop && typeof el.animate === "function") el.animate([{ transform: `translateY(${before - el.offsetTop}px)` }, { transform: "none" }], { duration: 480, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
    }
    tops.current = seen;
  }, [order]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-12 shrink-0 items-center gap-2 pl-4 pr-2">
        <h2 className="text-body font-medium">{t.chat.board.title}</h2>
        <span className="text-small tabular-nums text-subtle">{working > 0 ? t.chat.board.working(working, runs.length) : runs.length || ""}</span>
        <Button size="icon-sm" variant="ghost" className="ml-auto" onClick={() => useUi.getState().openAgentBoard(null)} aria-label={t.chat.board.close} title={t.chat.board.close}>
          <X className="h-3.5 w-3.5" />
        </Button>
      </header>
      {rows.length ? (
        <ul ref={list} className="relative flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2 pb-2">
          {rows.map((run) => (
            <RunRow key={run.toolUseId} run={run} now={now} open={isOpen(run.toolUseId)} onToggle={() => setOwn(new Map(own).set(run.toolUseId, !isOpen(run.toolUseId)))} events={events} sessionId={sessionId} projectDir={projectDir} />
          ))}
        </ul>
      ) : (
        <p className="px-4 text-body text-subtle">{t.chat.board.none}</p>
      )}
    </div>
  );
}

function Mark({ run }: { run: AgentRun }) {
  if (run.state === "running") return <PixelFire />;
  const Icon = run.state === "done" ? Check : run.state === "failed" ? X : CircleSlash;
  return <Icon aria-hidden className={cn("h-4 w-4 shrink-0", run.state === "failed" ? "text-danger" : "text-subtle")} />;
}

/** What it does right now, in one line; for finished ones how it ended. */
function doing(run: AgentRun, projectDir: string): string {
  if (run.state !== "running") return t.chat.board[run.state];
  if (run.summary) return run.summary;
  return run.lastUse ? workLabel({ kind: "tool", key: run.lastUse.toolUseId, ts: "", use: run.lastUse } as ToolItem, true, projectDir) : t.chat.working.starting;
}

function RunRow({ run, now, open, onToggle, events, sessionId, projectDir }: { run: AgentRun; now: number; open: boolean; onToggle: () => void; events: SessionEvent[]; sessionId: string; projectDir: string }) {
  const task = { kind: "agent" as const, sessionId, toolUseId: run.toolUseId, title: run.title };
  const running = run.state === "running";
  const line = doing(run, projectDir);
  return (
    <li data-run={run.toolUseId} onContextMenu={contextItems(() => taskMenu(task))} className={cn("rounded-lg transition-colors duration-300", open ? "bg-surface-2" : "hover:bg-surface-2")}>
      <button type="button" aria-expanded={open} onClick={onToggle} title={run.title} className="flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left">
        <span className="flex h-5 items-center">
          <Mark run={run} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-3">
            <span className={cn("min-w-0 flex-1 truncate text-body font-medium", !running && "text-muted")}>{run.title}</span>
            {running && <span className="shrink-0 text-caption tabular-nums text-subtle">{formatElapsed(Math.max(0, now - run.startedAt))}</span>}
          </span>
          {/* Keyed: a new step slides in, so the eye finds where something happened. */}
          <span key={line} title={line} className={cn("mt-0.5 block max-w-full animate-slide-up-in truncate text-small", running ? "focus-shine w-fit" : run.state === "failed" ? "text-danger" : "text-subtle")}>
            {line}
          </span>
        </span>
      </button>
      <Collapse open={open}>
        <Words run={run} events={events} onHistory={() => useUi.getState().openTask(task)} />
      </Collapse>
    </li>
  );
}

/** The latest words of a subagent, at the end its answer; the whole history is one click away. */
function Words({ run, events, onHistory }: { run: AgentRun; events: SessionEvent[]; onHistory: () => void }) {
  const [builder] = useState(() => new IncrementalItems(run.toolUseId));
  const items = useMemo(() => builder.build(events), [builder, events]);
  const [callFold] = useState(() => agentCallFold(run.toolUseId));
  const { result } = useMemo(() => agentCall(events, run.toolUseId, callFold), [events, run.toolUseId, callFold]);
  const said = items.findLast((x) => x.kind === "assistant" && !!x.text.trim());
  const text = (run.state !== "running" && result?.text) || (said?.kind === "assistant" ? said.text : "");
  return (
    <div className="flex flex-col items-start gap-2 pb-3 pl-10 pr-3">
      {text && (
        <div className="agent-words w-full text-body text-muted">
          <Markdown text={text} />
        </div>
      )}
      <button type="button" onClick={onHistory} className="rounded-sm text-small text-subtle underline-offset-2 hover:text-fg hover:underline">
        {t.chat.board.history}
      </button>
    </div>
  );
}
