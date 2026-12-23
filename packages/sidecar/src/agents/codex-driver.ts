import type { PermissionMode } from "@forge/protocol";
import { greetCodex } from "../providers/codex-server.js";
import { innerCommand, sandboxArgs, subagentArgs } from "../providers/codex.js";
import { obj, text } from "../providers/types.js";
import { diffSides } from "./diff.js";
import type { AgentDriver, DriverHost, DriverOptions, DriverPrompt, TurnEnd, TurnUsage } from "./driver.js";
import { JsonRpc, type Json } from "./json-rpc.js";

const CONNECT_MS = 60_000;

/**
 * With "untrusted" Codex asks before every edit and every command that does more than read, in each
 * sandbox (checked with 0.180.0), so FORGE's policy and approvals decide as they do for Claude Code. Without
 * questions means the same as there: no sandbox, but the policy still sees every step. On Windows the sandbox
 * also stops commands that start others ("spawn EPERM" for node --test, pnpm, builds), so an approved command
 * runs without it there.
 */
export function codexAccess(mode: PermissionMode, platform: NodeJS.Platform) {
  if (mode === "plan") return { sandbox: "read-only", approvalPolicy: "never", policy: { type: "readOnly", networkAccess: false } };
  if (mode === "bypassPermissions" || platform === "win32") return { sandbox: "danger-full-access", approvalPolicy: "untrusted", policy: { type: "dangerFullAccess" } };
  return { sandbox: "workspace-write", approvalPolicy: "untrusted", policy: { type: "workspaceWrite", writableRoots: [], networkAccess: true, excludeTmpdirEnvVar: false, excludeSlashTmp: false } };
}

interface Change {
  id: string;
  name: string;
  input: Record<string, unknown>;
}

/** One card per changed file. */
export function codexChanges(item: Json): Change[] {
  const list = (Array.isArray(item.changes) ? item.changes : []).map(obj);
  return list.map((c, i) => {
    const file_path = text(c.path);
    const diff = text(c.diff);
    const id = list.length > 1 ? `${text(item.id)}-${i + 1}` : text(item.id);
    const kind = text(obj(c.kind).type);
    if (kind === "add") return { id, name: "Write", input: { file_path, content: diff } };
    const { before, after } = kind === "delete" ? { before: diff, after: "" } : diffSides(diff);
    return { id, name: "Edit", input: { file_path, old_string: before, new_string: after } };
  });
}

const usageOf = (u: Json): TurnUsage => ({
  inputTokens: Math.max(0, Number(u.inputTokens ?? 0) - Number(u.cachedInputTokens ?? 0)),
  outputTokens: Number(u.outputTokens ?? 0),
  cacheReadTokens: Number(u.cachedInputTokens ?? 0),
  cacheWriteTokens: Number(u.cacheWriteInputTokens ?? 0),
});
const minus = (a: TurnUsage, b: TurnUsage): TurnUsage => ({
  inputTokens: Math.max(0, a.inputTokens - b.inputTokens),
  outputTokens: Math.max(0, a.outputTokens - b.outputTokens),
  cacheReadTokens: Math.max(0, a.cacheReadTokens - b.cacheReadTokens),
  cacheWriteTokens: Math.max(0, a.cacheWriteTokens - b.cacheWriteTokens),
});
const NOTHING: TurnUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };

/** Codex over `codex app-server`, the interface of OpenAI's own editor extensions. */
export class CodexDriver implements AgentDriver {
  private readonly rpc: JsonRpc;
  private threadId = "";
  private turnId: string | null = null;
  private endTurn: ((e: TurnEnd) => void) | null = null;
  private readonly changes = new Map<string, Change[]>();
  /** tokens of the whole conversation, and where the running turn began */
  private total = NOTHING;
  private atStart = NOTHING;
  private lastError: string | null = null;
  private readonly shell: string;

  constructor(
    private readonly o: DriverOptions,
    private readonly host: DriverHost,
    args = ["app-server", ...sandboxArgs(o.platform, o.home, o.env), ...subagentArgs(o.subagentEffort)],
  ) {
    this.shell = o.platform === "win32" ? "PowerShell" : "Bash";
    this.rpc = new JsonRpc({
      program: o.program,
      args,
      cwd: o.cwd,
      env: o.env,
      onNotify: (method, params) => this.notified(method, params),
      onRequest: (method, params) => this.requested(method, params),
      onExit: (code, stderr) => {
        this.endTurn?.({ ok: false, error: stderr || null });
        host.exit(code === 0 ? null : new Error(stderr || `codex app-server: ${code ?? "?"}`));
      },
    });
  }

  async open() {
    await greetCodex(this.rpc);
    const { sandbox, approvalPolicy } = codexAccess(this.o.mode, this.o.platform);
    const params = { cwd: this.o.cwd, sandbox, approvalPolicy, ...(this.o.model ? { model: this.o.model } : {}) };
    const r = this.o.resume ? await this.rpc.call("thread/resume", { threadId: this.o.resume, excludeTurns: true, ...params }, CONNECT_MS) : await this.rpc.call("thread/start", params, CONNECT_MS);
    this.threadId = text(obj(r.thread).id);
    return { conversationId: this.threadId, model: text(r.model) || text(obj(r.thread).model) || this.o.model };
  }

  private input({ text: t, images }: DriverPrompt) {
    return [{ type: "text", text: t, text_elements: [] }, ...images.map((i) => ({ type: "image", url: `data:${i.mimeType};base64,${i.data}` }))];
  }

  async prompt(p: DriverPrompt): Promise<TurnEnd> {
    const { approvalPolicy, policy } = codexAccess(this.o.mode, this.o.platform);
    this.atStart = this.total;
    this.lastError = null;
    const done = new Promise<TurnEnd>((r) => (this.endTurn = r));
    try {
      const r = await this.rpc.call("turn/start", {
        threadId: this.threadId,
        input: this.input(p),
        approvalPolicy,
        sandboxPolicy: policy,
        ...(this.o.model ? { model: this.o.model } : {}),
        ...(this.o.effort ? { effort: this.o.effort } : {}),
      });
      this.turnId ??= text(obj(r.turn).id) || null;
    } catch (e) {
      this.endTurn = null;
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
    const end = await done;
    this.endTurn = null;
    this.turnId = null;
    return { ...end, usage: minus(this.total, this.atStart) };
  }

  async steer(p: DriverPrompt) {
    if (!this.turnId) return false;
    try {
      await this.rpc.call("turn/steer", { threadId: this.threadId, expectedTurnId: this.turnId, input: this.input(p) });
      return true;
    } catch {
      // The turn ended in the meantime.
      return false;
    }
  }

  async interrupt() {
    if (this.turnId) await this.rpc.call("turn/interrupt", { threadId: this.threadId, turnId: this.turnId }, 10_000);
  }

  // Taken along by the next turn/start.
  async setModel(model: string) {
    this.o.model = model;
  }

  async setEffort(effort: string | null) {
    this.o.effort = effort;
  }

  async setMode(mode: PermissionMode) {
    this.o.mode = mode;
  }

  title() {
    return null;
  }

  kill(sync?: boolean) {
    this.rpc.kill(sync);
  }

  private notified(method: string, p: Json) {
    // Helpers Codex starts run in threads of their own.
    if (typeof p.threadId === "string" && this.threadId && p.threadId !== this.threadId) return;
    switch (method) {
      case "turn/started":
        this.turnId = text(obj(p.turn).id) || this.turnId;
        break;
      case "item/agentMessage/delta":
        this.host.textDelta(text(p.itemId), text(p.delta));
        break;
      case "item/started":
        this.started(obj(p.item));
        break;
      case "item/completed":
        this.completed(obj(p.item));
        break;
      case "turn/plan/updated":
        this.host.todos((Array.isArray(p.plan) ? p.plan : []).map(obj).map((s) => ({ content: text(s.step), status: s.status === "completed" ? "completed" : s.status === "inProgress" ? "in_progress" : "pending" })));
        break;
      case "thread/tokenUsage/updated": {
        const u = obj(p.tokenUsage);
        this.total = usageOf(obj(u.total));
        if (typeof u.modelContextWindow === "number") this.host.context(Number(obj(u.last).totalTokens ?? 0), u.modelContextWindow);
        break;
      }
      case "error": {
        const message = text(obj(p.error).message);
        if (p.willRetry === true) this.host.retry(message);
        else this.lastError = message;
        break;
      }
      case "turn/completed": {
        const turn = obj(p.turn);
        this.endTurn?.({ ok: turn.status === "completed", interrupted: turn.status === "interrupted", error: text(obj(turn.error).message) || this.lastError });
        break;
      }
    }
  }

  private started(item: Json) {
    const id = text(item.id);
    switch (item.type) {
      case "reasoning":
        this.host.thinking(id);
        break;
      case "commandExecution":
        this.host.tool(id, this.shell, { command: innerCommand(text(item.command)) });
        break;
      case "fileChange": {
        const changes = codexChanges(item);
        this.changes.set(id, changes);
        for (const c of changes) this.host.tool(c.id, c.name, c.input);
        break;
      }
      case "mcpToolCall":
        this.host.tool(id, `mcp__${text(item.server)}__${text(item.tool)}`, obj(item.arguments));
        break;
      case "imageView":
        this.host.tool(id, "Read", { file_path: text(item.path) });
        break;
    }
  }

  private completed(item: Json) {
    const id = text(item.id);
    const failed = item.status === "failed" || item.status === "declined";
    switch (item.type) {
      case "agentMessage":
        if (text(item.text)) this.host.textEnd(id, text(item.text));
        break;
      case "commandExecution":
        this.host.toolEnd(id, text(item.aggregatedOutput), failed || (typeof item.exitCode === "number" && item.exitCode !== 0));
        break;
      case "fileChange":
        for (const c of this.changes.get(id) ?? []) this.host.toolEnd(c.id, "", failed);
        this.changes.delete(id);
        break;
      case "mcpToolCall":
        this.host.toolEnd(id, text(obj(item.error).message) || contentText(obj(item.result).content), failed);
        break;
      case "imageView":
        this.host.toolEnd(id, "", failed);
        break;
      case "webSearch":
        // The query is only known at the end.
        this.host.tool(id, "WebSearch", { query: text(item.query) });
        this.host.toolEnd(id, "", failed);
        break;
      case "imageGeneration":
        if (text(item.savedPath)) this.host.image(id, text(item.savedPath), text(item.revisedPrompt));
        break;
      case "contextCompaction":
        this.host.compacted();
        break;
    }
  }

  private async requested(method: string, p: Json): Promise<unknown> {
    const id = text(p.itemId);
    if (method === "item/commandExecution/requestApproval") {
      const ok = await this.host.approve({ toolUseId: id, kind: "command", name: this.shell, input: { command: innerCommand(text(p.command)) }, reason: text(p.reason) || null, readOnly: onlyReads(p) });
      return { decision: ok ? "accept" : "decline" };
    }
    if (method === "item/fileChange/requestApproval") {
      // Asked once for the patch; every file of it has to pass.
      for (const c of this.changes.get(id) ?? []) {
        if (!(await this.host.approve({ toolUseId: c.id, kind: "edit", name: c.name, input: c.input, reason: text(p.reason) || null }))) return { decision: "decline" };
      }
      return { decision: this.changes.has(id) ? "accept" : "decline" };
    }
    if (method === "item/tool/requestUserInput") {
      const questions = (Array.isArray(p.questions) ? p.questions : []).map(obj);
      const answers = await this.host.ask(
        questions.map((q) => ({ id: text(q.id), header: text(q.header), question: text(q.question), options: (Array.isArray(q.options) ? q.options : []).map(obj).map((x) => ({ label: text(x.label), description: text(x.description) })) })),
      );
      return { answers: Object.fromEntries(Object.entries(answers ?? {}).map(([k, v]) => [k, { answers: [v] }])) };
    }
    throw new Error("not supported");
  }
}

const READING = new Set(["read", "listFiles", "search"]);

/** Codex takes a command apart; one part it does not know makes the whole count as more than reading. */
function onlyReads(p: Json): boolean {
  const actions = Array.isArray(p.commandActions) ? p.commandActions.map(obj) : [];
  // With a reason it asks for more than the command, e.g. to leave the sandbox.
  return !p.reason && actions.length > 0 && actions.every((a) => READING.has(text(a.type)));
}

function contentText(content: unknown): string {
  return (Array.isArray(content) ? content : []).map((c) => text(obj(c).text)).filter(Boolean).join("\n");
}
