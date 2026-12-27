import { useContext, useEffect, useState, type ReactNode } from "react";
import { AppWindow, Bot, ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, Copy, Eye, FilePlus, Globe, Hammer, ListTodo, MessagesSquare, Plug, Search, SquarePen, SquareTerminal, Wrench, type LucideIcon } from "lucide-react";
import { AgentContext } from "@/lib/agents";
import { contextItems, copyText } from "@/lib/context-menu";
import { cn, formatDuration } from "@/lib/utils";
import { cardKey, useCardState } from "@/stores/card-state";
import { useUi } from "@/stores/ui";
import { PixelFire } from "@/components/ui/pixels";
import { t } from "@/i18n";
import { mcpCall, type FocusRow } from "./chat-items";
import { currentTool, forgeCall, forgeLabel, mcpLabel, sharedAction, workAction, workFailed, workLabel, workSummary, type ToolItem, type WorkAction } from "./focus-items";
import { useFocusLayout } from "./focus-layout";
import { FORGE_ICON_TONE, ForgeHighlight } from "./forge-highlight";
import { forgeToolView } from "./forge-tool";
import { forgeIcon } from "./ForgeToolCard";
import { MCP_ICON_TONE, McpHighlight, mcpMenu } from "./mcp-highlight";
import { ToolImages } from "./PreviewShot";
import { ToolCard } from "./ToolCard";
import { formatElapsed } from "./working";

const ACTION_ICON: Record<WorkAction, LucideIcon> = {
  read: Eye,
  edit: SquarePen,
  create: FilePlus,
  command: SquareTerminal,
  codeSearch: Search,
  fileSearch: Search,
  web: Globe,
  fetch: Globe,
  browser: AppWindow,
  agent: Bot,
  todo: ListTodo,
  other: Wrench,
};

type Row<K extends FocusRow["kind"]> = Extract<FocusRow, { kind: K }>;

function Elapsed({ since }: { since: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <span className="tabular-nums">{t.chat.focus.workingFor(formatElapsed(Math.max(0, now - Date.parse(since))))}</span>;
}

/** Head of a turn: how long Claude has been at it, or how long it took, with the folded steps behind it. */
export function FoldRow({ item }: { item: Row<"fold"> }) {
  const layout = useFocusLayout();
  const f = t.chat.focus;
  if (item.running) return <div className="border-b border-border pb-2 text-body text-muted">{item.ts ? <Elapsed since={item.ts} /> : f.working}</div>;
  const label = item.durationMs !== null ? f.workedFor(formatDuration(item.durationMs)) : f.worked;
  const Chevron = item.open ? ChevronDown : ChevronRight;
  const toggle = () => layout?.toggleFold(item.key);
  return (
    <div className="border-b border-border pb-2">
      <button
        type="button"
        aria-expanded={item.open}
        onClick={toggle}
        onContextMenu={contextItems(() => [{ label: item.open ? f.hideSteps : f.showSteps, icon: item.open ? <ChevronsDownUp className="h-3.5 w-3.5" /> : <ChevronsUpDown className="h-3.5 w-3.5" />, onSelect: toggle }])}
        className="flex items-center gap-1 rounded-sm text-body tabular-nums text-muted transition-colors hover:text-fg"
      >
        {label}
        <Chevron className="h-3.5 w-3.5 shrink-0" />
      </button>
    </div>
  );
}

/** An icon and one line of plain text; `live` lets a light run through it. */
function Line({ Icon, children, live = false, failed = false, trailing }: { Icon: LucideIcon; children: ReactNode; live?: boolean; failed?: boolean; trailing?: ReactNode }) {
  return (
    <span className="flex min-h-6 min-w-0 items-center gap-2 text-body">
      <Icon aria-hidden className={cn("h-4 w-4 shrink-0", failed ? "text-danger" : "text-subtle")} />
      <span className={cn("min-w-0 truncate", live ? "focus-shine" : "text-muted transition-colors group-hover/line:text-fg")}>{children}</span>
      {trailing}
    </span>
  );
}

/** What FORGE did, in the box of its cards: it must not read like one more step of Claude. */
function ForgeLine({ tools, live, failed, trailing }: { tools: ToolItem[]; live: boolean; failed: boolean; trailing: ReactNode }) {
  const tone = failed ? "danger" : "accent";
  const { title, refs } = forgeLabel(tools);
  const view = forgeToolView(forgeCall(tools[0]!)!, tools[0]!.use.input, null);
  return (
    <ForgeHighlight tone={tone} inline>
      <span className="flex min-w-0 items-center gap-2 text-body">
        <span aria-hidden className={cn("flex shrink-0", FORGE_ICON_TONE[tone], live && "animate-soft-pulse")}>
          {forgeIcon(view.icon, "h-4 w-4", view.provider)}
        </span>
        <span className="shrink-0 font-medium text-fg">{title}</span>
        {refs && <span className="min-w-0 truncate text-small text-muted">{refs}</span>}
        {trailing}
      </span>
    </ForgeHighlight>
  );
}

/** Calls to one of the user's MCP servers, in the box of their cards. */
function McpLine({ tools, live, failed, trailing }: { tools: ToolItem[]; live: boolean; failed: boolean; trailing: ReactNode }) {
  const tone = failed ? "danger" : "mcp";
  const { title, refs } = mcpLabel(tools);
  return (
    <McpHighlight tone={tone} inline>
      <span className="flex min-w-0 items-center gap-2 text-body">
        <Plug aria-hidden className={cn("h-4 w-4 shrink-0", MCP_ICON_TONE[tone], live && "animate-soft-pulse")} />
        <span className="shrink-0 font-medium text-fg">{title}</span>
        <span className="min-w-0 truncate text-small text-muted">{refs}</span>
        {trailing}
      </span>
    </McpHighlight>
  );
}

const LINE_BUTTON = "group/line flex max-w-full min-w-0 rounded-sm text-left";

/** Tool calls in a row as one line; a click lists them. While Claude works it names the current step. */
export function WorkRow({ item, sessionId, live, projectDir }: { item: Row<"work">; sessionId: string; live: boolean; projectDir: string }) {
  const layout = useFocusLayout();
  const [open, setOpen] = useCardState(cardKey(sessionId, item.key, "open"), false);
  const f = t.chat.focus;
  const { tools } = item;
  const single = tools.length === 1;
  const current = item.live ? currentTool(tools) : tools[0]!;
  const action = item.live || single ? workAction(current.use.name) : sharedAction(tools);
  const forge = forgeCall(tools[0]!) !== null;
  const agent = useContext(AgentContext);
  const mcp = mcpCall(tools[0]!.use.name) !== null;
  const boxed = forge || mcp;
  const { title, refs } = forge ? forgeLabel(tools) : mcp ? mcpLabel(tools) : { title: "", refs: "" };
  const label = boxed ? [title, refs].filter(Boolean).join(": ") : item.live ? workLabel(current, !current.result, projectDir) : single ? workLabel(current, false, projectDir) : workSummary(tools);
  const failed = item.live ? workFailed(current) : tools.some(workFailed);
  const toggle = () => {
    layout?.hold();
    setOpen(!open);
  };
  const Chevron = open ? ChevronDown : ChevronRight;
  const chevron = <Chevron aria-hidden className={cn("h-3.5 w-3.5 shrink-0 text-subtle transition-opacity", !open && "opacity-0 group-hover/line:opacity-100 group-focus-visible/line:opacity-100")} />;
  return (
    <div>
      <button
        type="button"
        className={cn(LINE_BUTTON, boxed && "my-0.5 rounded-lg")}
        aria-expanded={open}
        aria-label={failed ? f.withFailure(label) : label}
        title={label}
        onClick={toggle}
        onContextMenu={contextItems(() => [
          { label: open ? f.hideSteps : f.showSteps, icon: open ? <ChevronsDownUp className="h-3.5 w-3.5" /> : <ChevronsUpDown className="h-3.5 w-3.5" />, onSelect: toggle },
          { label: f.copySteps, icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => copyText(tools.map((x) => workLabel(x, false, projectDir)).join("\n")) },
          ...(mcp ? mcpMenu(tools[0]!.use.name, agent) : []),
        ])}
      >
        {forge ? (
          <ForgeLine tools={tools} live={item.live} failed={failed} trailing={chevron} />
        ) : mcp ? (
          <McpLine tools={tools} live={item.live} failed={failed} trailing={chevron} />
        ) : (
          <Line Icon={action ? ACTION_ICON[action] : Hammer} live={item.live} failed={failed} trailing={chevron}>
            {label}
          </Line>
        )}
      </button>
      {open && (
        <div className="mt-0.5 flex animate-fade-in flex-col pl-6">
          {tools.map((x) => (
            <StepRow key={x.key} tool={x} sessionId={sessionId} live={live} working={item.live} projectDir={projectDir} />
          ))}
        </div>
      )}
    </div>
  );
}

/** One call of an opened group. A click shows its full card; a subagent opens its own history instead. */
function StepRow({ tool, sessionId, live, working, projectDir }: { tool: ToolItem; sessionId: string; live: boolean; working: boolean; projectDir: string }) {
  const layout = useFocusLayout();
  const [open, setOpen] = useCardState(cardKey(sessionId, tool.key, "step"), false);
  const f = t.chat.focus;
  const action = workAction(tool.use.name);
  const running = working && !tool.result && !tool.blocked;
  const failed = workFailed(tool);
  const label = workLabel(tool, running, projectDir);
  const toggle = () => {
    layout?.hold();
    setOpen(!open);
  };
  const openAgent = () => useUi.getState().openTask({ kind: "agent", sessionId, toolUseId: tool.use.toolUseId, title: label });
  const isAgent = action === "agent";
  return (
    <div className="min-w-0">
      <button
        type="button"
        className={LINE_BUTTON}
        aria-expanded={isAgent ? undefined : open}
        aria-label={failed ? f.withFailure(label) : label}
        title={isAgent ? t.chat.working.openSubagentHistory : label}
        onClick={isAgent ? openAgent : toggle}
        onContextMenu={contextItems(() => [
          ...(isAgent ? [{ label: t.chat.working.openSubagentHistory, icon: <MessagesSquare className="h-3.5 w-3.5" />, onSelect: openAgent }] : []),
          { label: open ? t.chat.details.hide : t.chat.details.show, icon: open ? <ChevronsDownUp className="h-3.5 w-3.5" /> : <ChevronsUpDown className="h-3.5 w-3.5" />, onSelect: toggle },
          { label: f.copyStep, icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => copyText(label) },
        ])}
      >
        <Line Icon={mcpCall(tool.use.name) ? Plug : ACTION_ICON[action]} live={running} failed={failed}>
          {label}
        </Line>
      </button>
      {open && (
        <div className="my-1 animate-fade-in">
          <ToolCard item={tool} sessionId={sessionId} sessionLive={live} projectDir={projectDir} />
        </div>
      )}
    </div>
  );
}

/** What Claude looked at or produced as pictures, small and side by side; a click enlarges one. */
export function ImagesRow({ item, sessionId }: { item: Row<"images">; sessionId: string }) {
  return (
    <div className="flex flex-wrap items-start gap-2">
      {item.tools.map((x) => (
        <ToolImages key={x.key} thumb call={{ sessionId, toolUseId: x.use.toolUseId, agentToolUseId: x.use.parentToolUseId }} alt={workLabel(x, false)} />
      ))}
    </div>
  );
}

export function ThinkingRow() {
  return (
    <span className="flex min-h-6 items-center gap-2 text-body">
      <PixelFire />
      <span className="focus-shine">{t.chat.focus.thinking}</span>
    </span>
  );
}
