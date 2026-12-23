import { MessageSquare } from "lucide-react";
import { ELICITATION_TOOL, type ResultOf } from "@forge/protocol";
import { AgentContext, SessionMark } from "@/lib/agents";
import { usePendingRequests } from "@/lib/queries";
import { contextItems } from "@/lib/context-menu";
import { clockTime } from "@/lib/utils";
import { useUi } from "@/stores/ui";
import { Button } from "@/components/ui/button";
import { SectionTitle } from "@/components/ui/misc";
import { ProjectIcon } from "@/components/projects/ProjectIcon";
import type { ChatItem } from "./chat-items";
import { ElicitationCard, PlanCard, QuestionCard } from "./InteractiveCards";
import { ApprovalBlock } from "./ToolCard";
import { t } from "@/i18n";

type Pending = ResultOf<"sessions.pending">[number];

/**
 * Everything the sessions wait for, of all sessions, to be answered right here. The same cards as in the
 * chat, which shows them as well: what is typed or picked in one place is there in the other.
 */
export function PendingRequests() {
  const pending = usePendingRequests().data ?? [];
  if (!pending.length) return null;
  return (
    <section aria-label={t.views.home.waitingForYou}>
      <SectionTitle>{t.views.home.waitingForYou}</SectionTitle>
      <div className="stagger flex flex-col gap-3">
        {pending.map((p) => (
          <PendingCard key={p.request.requestId} pending={p} />
        ))}
      </div>
    </section>
  );
}

function PendingCard({ pending: p }: { pending: Pending }) {
  const openProject = useUi((s) => s.openProject);
  const open = () => openProject(p.projectId, p.sessionId);
  return (
    <article
      className="rounded-xl border border-border bg-surface p-3 shadow-sm"
      onContextMenu={contextItems(() => [{ label: t.views.home.openChat, icon: <MessageSquare className="h-3.5 w-3.5" />, onSelect: open }])}
    >
      <header className="mb-2.5 flex min-w-0 items-center gap-2.5">
        <ProjectIcon id={p.projectId} name={p.projectName} size={24} className="rounded-md" />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5 text-body font-semibold">
            <SessionMark agent={p.agent} />
            <span className="truncate">{p.title ?? t.views.common.untitled}</span>
          </div>
          <div className="truncate text-caption text-subtle">
            {p.projectName} · {t.views.home.since(clockTime(p.ts))}
          </div>
        </div>
        <Button size="sm" variant="ghost" onClick={open}>
          <MessageSquare className="h-3.5 w-3.5" /> {t.views.home.openChat}
        </Button>
      </header>
      <AgentContext.Provider value={p.agent ?? "claude"}>
        <RequestCard pending={p} />
      </AgentContext.Provider>
    </article>
  );
}

function RequestCard({ pending: { request: req, sessionId, cwd, ts } }: { pending: Pending }) {
  if (req.toolName === ELICITATION_TOOL) return <ElicitationCard req={req} resolved={null} sessionId={sessionId} />;
  if (req.toolName === "AskUserQuestion" || req.toolName === "ExitPlanMode") {
    const item: Extract<ChatItem, { kind: "tool" }> = {
      kind: "tool",
      key: req.requestId,
      ts,
      use: { type: "tool.use", toolUseId: req.toolUseId, name: req.toolName, input: req.input, parentToolUseId: null },
      result: null,
      approval: { req, resolved: null },
      blocked: null,
      todos: null,
      superseded: false,
    };
    return req.toolName === "ExitPlanMode" ? <PlanCard item={item} sessionId={sessionId} /> : <QuestionCard item={item} sessionId={sessionId} />;
  }
  return <ApprovalBlock req={req} resolved={null} sessionId={sessionId} projectDir={cwd} />;
}
