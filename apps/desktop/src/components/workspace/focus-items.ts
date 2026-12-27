import { t } from "@/i18n";
import { mcpCall, relativeToProject, toolDisplayName, toolSummary, type ChatItem } from "./chat-items";
import { forgeToolName, forgeToolView, previewShot } from "./forge-tool";

/**
 * The focus view of the chat (modelled on T3 Code): what Claude says stays, what it does becomes one
 * plain line per group of tool calls, without code or diffs. A finished turn folds its work behind
 * "Worked for …", so only the answer and the images are left.
 */

export type ToolItem = Extract<ChatItem, { kind: "tool" }>;

export type WorkAction = "read" | "edit" | "create" | "command" | "codeSearch" | "fileSearch" | "web" | "fetch" | "browser" | "agent" | "todo" | "other";

const ACTIONS: Record<string, WorkAction> = {
  Read: "read",
  Edit: "edit",
  MultiEdit: "edit",
  NotebookEdit: "edit",
  Write: "create",
  Bash: "command",
  PowerShell: "command",
  Grep: "codeSearch",
  Glob: "fileSearch",
  WebSearch: "web",
  WebFetch: "fetch",
  Task: "agent",
  Agent: "agent",
  TodoWrite: "todo",
};

export function workAction(name: string): WorkAction {
  const known = ACTIONS[name];
  if (known) return known;
  return forgeToolName(name)?.startsWith("preview_") ? "browser" : "other";
}

/** Programs whose first argument says what they do: "git status", "pnpm test". */
const WITH_SUBCOMMAND = new Set(["git", "gh", "npm", "pnpm", "yarn", "bun", "npx", "cargo", "docker", "dotnet", "go", "uv", "pip", "kubectl"]);

/** The program a shell command runs, without a leading cd, variables and path; null when there is none to name. */
export function commandProgram(command: string): string | null {
  let rest = command.trim();
  for (;;) {
    const lead = /^(?:cd|Set-Location|pushd)\s+(?:"[^"]*"|'[^']*'|[^\s;&|]+)\s*(?:&&|;|\n)\s*/.exec(rest) ?? /^\w+=(?:"[^"]*"|'[^']*'|\S*)\s+/.exec(rest);
    if (!lead) break;
    rest = rest.slice(lead[0].length);
  }
  const words = /^&?\s*(?:"([^"]+)"|'([^']+)'|([^\s;&|]+))(?:\s+([a-z][\w:-]*))?/i.exec(rest);
  const word = words?.[1] ?? words?.[2] ?? words?.[3];
  if (!word || !/^[\w./\\:~ -]+$/.test(word)) return null;
  const program = (word.split(/[\\/]/).pop() ?? word).replace(/\.(exe|cmd|bat)$/i, "");
  if (!program) return null;
  return words?.[4] && WITH_SUBCOMMAND.has(program) ? `${program} ${words[4]}` : program;
}

const fileName = (path: string) => path.split(/[\\/]/).pop() || path;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** One tool call in words, e.g. "Bearbeitet App.tsx" while it runs and "App.tsx bearbeitet" afterwards. */
export function workLabel(tool: ToolItem, running: boolean, projectDir?: string): string {
  const { name, input } = tool.use;
  const f = t.chat.focus;
  const action = workAction(name);
  const say = (target: string) => (running ? f.running[action] : f.done[action])(target);
  switch (action) {
    case "read":
    case "edit":
    case "create":
      return say(fileName(relativeToProject(str(input.file_path) || str(input.notebook_path), projectDir)));
    case "command":
      // Claude describes most commands in a few words; that says more than the program.
      return str(input.description) || say(commandProgram(str(input.command)) ?? f.aCommand);
    case "agent":
      return say(str(input.description) || str(input.subagent_type));
    case "todo":
      return say("");
    case "codeSearch":
    case "fileSearch":
      return say(str(input.pattern));
    case "web":
      return say(str(input.query));
    case "fetch":
      return say(str(input.url).replace(/^https?:\/\/(?:www\.)?/, ""));
    default: {
      const forge = forgeToolName(name);
      if (forge) {
        const view = forgeToolView(forge, input, tool.result ? { text: tool.result.content.text, isError: tool.result.isError } : null);
        return view.ref ? `${view.title}: ${view.ref}` : view.title;
      }
      const summary = toolSummary(name, input, projectDir).split("\n")[0]!;
      return summary ? `${toolDisplayName(name)}: ${summary}` : toolDisplayName(name);
    }
  }
}

/** The FORGE tool behind a call that gets the FORGE box; the browser of the preview counts as Claude's own work. */
export function forgeCall(x: ToolItem): string | null {
  const forge = forgeToolName(x.use.name);
  return forge && workAction(x.use.name) === "other" ? forge : null;
}

/** Calls of one FORGE tool in a row: what it did once, then everything it did it to. */
export function forgeLabel(tools: readonly ToolItem[]): { title: string; refs: string } {
  const views = tools.map((x) => forgeToolView(forgeCall(x)!, x.use.input, x.result ? { text: x.result.content.text, isError: x.result.isError } : null));
  return { title: views.at(-1)!.title, refs: [...new Set(views.flatMap((v) => v.ref ?? []))].join(", ") };
}

/** What keeps a call out of Claude's own steps, in a box of its own: the same FORGE tool, or the same MCP server. */
function boxOf(x: ToolItem): string | null {
  const forge = forgeCall(x);
  if (forge) return `forge:${forge}`;
  const mcp = mcpCall(x.use.name);
  return mcp && `mcp:${mcp.server}`;
}

/** Calls to one MCP server in a row: the server once, then its tools; a single call says what it was about. */
export function mcpLabel(tools: readonly ToolItem[]): { title: string; refs: string } {
  const calls = tools.map((x) => mcpCall(x.use.name)!);
  const only = tools.length === 1 ? tools[0]! : null;
  const summary = only ? toolSummary(only.use.name, only.use.input).split("\n")[0]! : "";
  const refs = [...new Set(calls.map((c) => c.tool))].join(", ");
  return { title: calls[0]!.server, refs: summary ? `${refs}: ${summary}` : refs };
}

export function workFailed(tool: ToolItem): boolean {
  return !!tool.blocked || !!tool.result?.isError || tool.approval?.resolved?.decision === "deny";
}

/** Looking something up ends almost at once; beside another running call it is not what Claude works on. */
const LOOKUPS = new Set<WorkAction>(["read", "codeSearch", "fileSearch", "todo"]);

/** The call the live line names: the latest running one, changes and commands before lookups, otherwise the last one. */
export function currentTool(tools: readonly ToolItem[]): ToolItem {
  const running = tools.filter((x) => !x.result && !x.blocked);
  return running.findLast((x) => !LOOKUPS.has(workAction(x.use.name))) ?? running.at(-1) ?? tools.at(-1)!;
}

/** Changes and commands say most about a group, lookups less, unknown tools least. */
const PRIORITY: Record<WorkAction, number> = { edit: 0, create: 0, command: 0, agent: 0, read: 1, codeSearch: 1, fileSearch: 1, web: 1, fetch: 1, browser: 1, todo: 2, other: 2 };
const FILE_ACTIONS = new Set<WorkAction>(["read", "edit", "create"]);

/** "3 Dateien gelesen, 2 Befehle ausgeführt und 4 weitere Aktionen": the two most telling actions and the rest as a number. */
export function workSummary(tools: readonly ToolItem[]): string {
  const f = t.chat.focus;
  const groups = new Map<WorkAction, ToolItem[]>();
  for (const x of tools) {
    const a = workAction(x.use.name);
    groups.set(a, [...(groups.get(a) ?? []), x]);
  }
  const all = [...groups].map(([action, items], index) => ({
    action,
    index,
    calls: items.length,
    // The same file read three times is one file.
    count: FILE_ACTIONS.has(action) ? new Set(items.map((x) => str(x.use.input.file_path) || str(x.use.input.notebook_path) || x.key)).size : items.length,
  }));
  const shown = [...all].sort((a, b) => PRIORITY[a.action] - PRIORITY[b.action] || a.index - b.index).slice(0, 2).sort((a, b) => a.index - b.index);
  const rest = tools.length - shown.reduce((n, g) => n + g.calls, 0);
  return f.join([...shown.map((g) => f.count[g.action](g.count)), ...(rest > 0 ? [f.more(rest)] : [])]);
}

/** The action all calls of a group share, for its icon; null for a mix. */
export function sharedAction(tools: readonly ToolItem[]): WorkAction | null {
  const first = workAction(tools[0]!.use.name);
  return tools.every((x) => workAction(x.use.name) === first) ? first : null;
}

/** Tool calls with a card of their own: questions, plans, findings, and everything that waits for the user. */
const OWN_CARD = new Set(["AskUserQuestion", "ExitPlanMode", "ReportFindings", "Workflow", "propose_skills"]);

function hasOwnCard(x: ToolItem): boolean {
  return OWN_CARD.has(x.use.name) || (!!x.approval && !x.approval.resolved);
}

function hasImages(x: ToolItem): boolean {
  const r = x.result;
  if (!r || r.isError) return false;
  if ((r.content.images ?? r.content.text.split("\n").filter((l) => l === "[Bild]").length) > 0) return true;
  const forge = forgeToolName(x.use.name);
  return !!forge && previewShot(forge, r.content.text) !== null;
}

/** FORGE shows these elsewhere (a notification has its own card). */
function isHidden(x: ToolItem): boolean {
  const forge = forgeToolName(x.use.name);
  return !!forge && !x.blocked && !x.approval && forgeToolView(forge, x.use.input, null).hidden;
}

/** Stays on screen when the turn folds: what the user said, has to decide or should not miss. */
function alwaysShown(it: ChatItem): boolean {
  switch (it.kind) {
    case "tool":
      return hasOwnCard(it);
    case "approval":
      return !it.resolved;
    case "notice":
      return it.tone === "warning" || it.tone === "danger";
    case "check":
      return !it.body.ok;
    case "result":
      return it.body.isError;
    case "assistant":
    case "blocked":
      return false;
    default:
      return true;
  }
}

/** Images shown for a finished turn; the last ones show how it ended. */
const MAX_IMAGES = 12;

/** Splits the chat into turns: a prompt starts one, and so does work after a turn's end (a background task that woke Claude). */
function turnsOf(items: readonly ChatItem[]): ChatItem[][] {
  const turns: ChatItem[][] = [];
  let ended = false;
  for (const it of items) {
    if (!turns.length || it.kind === "user" || (ended && (it.kind === "tool" || it.kind === "assistant"))) {
      // Prompts in a row (one sent while Claude worked) each get their place, the work follows the last.
      turns.push([]);
      ended = false;
    }
    turns.at(-1)!.push(it);
    if (it.kind === "result") ended = true;
  }
  return turns;
}

/** Tool calls in a row become one line, those of a FORGE tool or an MCP server one of their own; everything else keeps its place. */
function groupWork(items: readonly ChatItem[], live: boolean, imagesInline: boolean): ChatItem[] {
  const out: ChatItem[] = [];
  let group: ToolItem[] = [];
  const flush = (last: boolean) => {
    if (!group.length) return;
    const first = group[0]!;
    out.push({ kind: "work", key: `w-${first.key}`, ts: first.ts, tools: group, live: live && last });
    const images = imagesInline ? group.filter(hasImages) : [];
    if (images.length) out.push({ kind: "images", key: `i-${first.key}`, ts: first.ts, tools: images.slice(-MAX_IMAGES) });
    group = [];
  };
  for (const it of items) {
    if (it.kind === "result" && !it.body.isError) continue;
    if (it.kind === "assistant" && !it.text.trim()) continue;
    if (it.kind === "tool" && !hasOwnCard(it)) {
      if (isHidden(it)) continue;
      if (group.length && boxOf(group[0]!) !== boxOf(it)) flush(false);
      group.push(it);
      continue;
    }
    flush(false);
    out.push(it);
  }
  flush(true);
  return out;
}

const time = (it: ChatItem | undefined) => (it && it.ts ? Date.parse(it.ts) : NaN);

function turnDuration(turn: readonly ChatItem[]): number | null {
  const measured = turn.reduce((ms, it) => ms + (it.kind === "result" ? (it.body.durationMs ?? 0) : 0), 0);
  if (measured > 0) return measured;
  const ms = time(turn.findLast((it) => !!it.ts)) - time(turn.find((it) => !!it.ts));
  return ms > 0 ? ms : null;
}

/** The rows of the focus view. `working`: the last turn is running; `open`: keys of the folds the user opened. */
export function focusItems(items: readonly ChatItem[], working: boolean, open: ReadonlySet<string>): ChatItem[] {
  const turns = turnsOf(items);
  return turns.flatMap((turn, i) => {
    const head = turn[0]!.kind === "user" ? [turn[0]!] : [];
    const rest = turn.slice(head.length);
    const key = `f-${turn[0]!.key}`;
    if (working && i === turns.length - 1) {
      const rows = groupWork(rest, true, true);
      const last = rows.findLast((r) => r.kind !== "images");
      const start: ChatItem = { kind: "fold", key, ts: turn[0]!.ts ?? "", running: true, durationMs: null, open: true, covers: [] };
      // Something always moves at the end: the live line, text that is being written, a card that waits, or this.
      const waits = (last?.kind === "tool" && !last.result) || (last?.kind === "approval" && !last.resolved);
      const busy = (last?.kind === "work" && last.live) || (last?.kind === "assistant" && last.streaming) || waits;
      return [...head, start, ...rows, ...(busy ? [] : [{ kind: "thinking", key: `${key}-thinking`, ts: "" } satisfies ChatItem])];
    }
    const answer = rest.findLast((it) => it.kind === "assistant" && !!it.text.trim());
    const shown = (it: ChatItem) => it === answer || alwaysShown(it);
    const hidden = rest.some((it) => !shown(it) && !(it.kind === "result") && !(it.kind === "assistant" && !it.text.trim()) && !(it.kind === "tool" && isHidden(it)));
    if (!hidden) return [...head, ...groupWork(rest, false, true)];
    const isOpen = open.has(key);
    const covers = isOpen ? [] : rest.filter((it) => !shown(it)).map((it) => it.key);
    const fold: ChatItem = { kind: "fold", key, ts: turn[0]!.ts ?? "", running: false, durationMs: turnDuration(turn), open: isOpen, covers };
    if (isOpen) return [...head, fold, ...groupWork(rest, false, true)];
    const tools = rest.filter((it): it is ToolItem => it.kind === "tool" && !hasOwnCard(it) && hasImages(it)).slice(-MAX_IMAGES);
    const images: ChatItem[] = tools.length ? [{ kind: "images", key: `i-${key}`, ts: tools[0]!.ts, tools }] : [];
    const kept = groupWork(rest.filter(shown), false, false);
    const at = answer ? kept.indexOf(answer) : kept.length;
    return [...head, fold, ...kept.slice(0, at), ...images, ...kept.slice(at)];
  });
}

/** What a row stands for, for the movement between two shapes of the chat (view-morph.ts). */
export function morphKeys(item: ChatItem): string[] {
  if (item.kind === "work") return item.tools.map((x) => x.key);
  if (item.kind === "fold") return [item.key, ...item.covers];
  return [item.key];
}
