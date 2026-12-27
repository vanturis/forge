import { describe, expect, it } from "vitest";
import type { ChatItem } from "./chat-items";
import { commandProgram, currentTool, focusItems, forgeLabel, mcpLabel, workLabel, workSummary, type ToolItem } from "./focus-items";
import { t } from "@/i18n";

const user = (key: string): ChatItem => ({ kind: "user", key, seq: 1, text: key, ts: "2026-01-01T10:00:00Z", uuid: null, attachments: [], remote: false, auto: false, edited: false, task: null, agents: null, providers: null });
const answer = (key: string, text = key, streaming = false): ChatItem => ({ kind: "assistant", key, seq: 2, text, streaming, ts: "2026-01-01T10:00:30Z" });
const result = (key: string, isError = false): ChatItem => ({ kind: "result", key, ts: "2026-01-01T10:01:00Z", body: { type: "turn.result", isError, durationMs: 60_000 } }) as unknown as ChatItem;
const tool = (key: string, name = "Bash", input: Record<string, unknown> = {}, res: { text?: string; isError?: boolean; images?: number } | null = {}): ToolItem =>
  ({
    kind: "tool",
    key,
    ts: "2026-01-01T10:00:10Z",
    use: { type: "tool.use", toolUseId: key, name, input, parentToolUseId: null },
    result: res && { type: "tool.result", toolUseId: key, isError: res.isError ?? false, content: { text: res.text ?? "", truncated: false, images: res.images } },
    approval: null,
    blocked: null,
    todos: null,
    superseded: false,
  }) as unknown as ToolItem;

const NONE: ReadonlySet<string> = new Set();
const keys = (items: ChatItem[]) => items.map((i) => `${i.kind}:${i.key}`);

describe("focusItems", () => {
  const turn = [user("u1"), answer("a1"), tool("t1"), tool("t2", "Read", { file_path: "a.png" }, { images: 1 }), answer("a2"), result("r1")];

  it("folds a finished turn to the answer and its images", () => {
    const rows = focusItems(turn, false, NONE);
    expect(keys(rows)).toEqual(["user:u1", "fold:f-u1", "images:i-f-u1", "assistant:a2"]);
    expect(rows[1]).toMatchObject({ running: false, open: false, durationMs: 60_000 });
  });

  it("lists the steps in order once the fold is open", () => {
    expect(keys(focusItems(turn, false, new Set(["f-u1"])))).toEqual(["user:u1", "fold:f-u1", "assistant:a1", "work:w-t1", "images:i-t1", "assistant:a2"]);
  });

  it("keeps what FORGE did apart from Claude's own steps", () => {
    const read = (key: string, id: string) => tool(key, "mcp__forge__knowledge_read", { id });
    const rows = focusItems([user("u1"), tool("t1"), read("k1", "a"), read("k2", "b"), tool("t2"), tool("p", "mcp__forge__preview_console")], true, NONE);
    expect(keys(rows).slice(2)).toEqual(["work:w-t1", "work:w-k1", "work:w-t2"]);
    expect(rows[3]).toMatchObject({ tools: [{ key: "k1" }, { key: "k2" }] });
    expect(forgeLabel((rows[3] as unknown as { tools: ToolItem[] }).tools).refs).toBe("a, b");
  });

  it("gives the calls to an MCP server a line of their own", () => {
    const rows = focusItems([user("u1"), tool("t1"), tool("c1", "mcp__coolify__list_deployments"), tool("c2", "mcp__coolify__get_deployment"), tool("g1", "mcp__github__create_issue", { title: "Bug" }), tool("t2")], true, NONE);
    expect(keys(rows).slice(2)).toEqual(["work:w-t1", "work:w-c1", "work:w-g1", "work:w-t2"]);
    const label = (i: number) => mcpLabel((rows[i] as unknown as { tools: ToolItem[] }).tools);
    expect(label(3)).toEqual({ title: "coolify", refs: "list_deployments, get_deployment" });
    expect(label(4)).toEqual({ title: "github", refs: "create_issue: Bug" });
  });

  it("leaves a plain answer without a head", () => {
    expect(keys(focusItems([user("u1"), answer("a1"), result("r1")], false, NONE))).toEqual(["user:u1", "assistant:a1"]);
  });

  it("shows the running turn live and folds only the ones before", () => {
    const rows = focusItems([...turn, user("u2"), answer("a3"), tool("t3", "Edit", { file_path: "x.ts" }, null)], true, NONE);
    expect(keys(rows).slice(4)).toEqual(["user:u2", "fold:f-u2", "assistant:a3", "work:w-t3"]);
    expect(rows.at(-1)).toMatchObject({ live: true });
    expect(rows.find((r) => r.key === "f-u2")).toMatchObject({ running: true });
  });

  it("says that Claude thinks while nothing else moves", () => {
    expect(focusItems([user("u1")], true, NONE).at(-1)?.kind).toBe("thinking");
    expect(focusItems([user("u1"), answer("a1")], true, NONE).at(-1)?.kind).toBe("thinking");
    expect(focusItems([user("u1"), answer("a1", "a1", true)], true, NONE).at(-1)?.kind).toBe("assistant");
  });

  it("never folds questions, open approvals and failures away", () => {
    const question = tool("q", "AskUserQuestion");
    const waiting = { ...tool("w"), approval: { req: {}, resolved: null } } as unknown as ChatItem;
    const rows = focusItems([user("u1"), tool("t1"), question, waiting, answer("a1"), result("r1", true)], false, NONE);
    expect(keys(rows)).toEqual(["user:u1", "fold:f-u1", "tool:q", "tool:w", "assistant:a1", "result:r1"]);
  });

  it("gives work after a turn's end a turn of its own", () => {
    const rows = focusItems([...turn, tool("t9"), answer("a9"), result("r9")], false, NONE);
    expect(keys(rows).slice(4)).toEqual(["fold:f-t9", "assistant:a9"]);
  });
});

describe("work in words", () => {
  it("names the program of a command", () => {
    expect(commandProgram('cd "C:/x y" && pnpm test --run')).toBe("pnpm test");
    expect(commandProgram("FOO=1 node x.js")).toBe("node");
    expect(commandProgram('& "C:\\Program Files\\Git\\git.exe" status')).toBe("git status");
    expect(commandProgram("grep -n foo src")).toBe("grep");
    expect(commandProgram("$x = 1")).toBeNull();
  });

  it("prefers Claude's own description and never shows code", () => {
    expect(workLabel(tool("a", "Bash", { command: "ls -la", description: "Dateien auflisten" }), true)).toBe("Dateien auflisten");
    expect(workLabel(tool("b", "Edit", { file_path: "C:\\p\\src\\App.tsx", old_string: "geheim" }), true)).toBe(t.chat.focus.running.edit("App.tsx"));
    expect(workLabel(tool("b", "Edit", { file_path: "/p/src/App.tsx" }), false)).toBe(t.chat.focus.done.edit("App.tsx"));
  });

  it("sums a group up with its two most telling actions", () => {
    const f = t.chat.focus;
    const read = (key: string, file: string) => tool(key, "Read", { file_path: file });
    expect(workSummary([read("1", "a"), read("2", "a"), read("3", "b"), tool("4")])).toBe(f.join([f.count.read(2), f.count.command(1)]));
    expect(workSummary([read("1", "a"), tool("2", "Grep"), tool("3", "Edit", { file_path: "a" }), tool("4")])).toBe(f.join([f.count.edit(1), f.count.command(1), f.more(2)]));
  });

  it("names a running change before a lookup beside it", () => {
    const edit = tool("e", "Edit", {}, null);
    expect(currentTool([edit, tool("r", "Read", {}, null)])).toBe(edit);
    expect(currentTool([tool("x"), tool("y")]).key).toBe("y");
  });
});
