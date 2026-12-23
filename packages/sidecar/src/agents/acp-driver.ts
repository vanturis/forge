import type { PermissionMode } from "@forge/protocol";
import { obj, text } from "../providers/types.js";
import type { AgentDriver, DriverHost, DriverOptions, DriverPrompt, ToolRequest, TurnEnd, TurnUsage } from "./driver.js";
import { JsonRpc, type Json } from "./json-rpc.js";

const CONNECT_MS = 60_000;

const list = (v: unknown): Json[] => (Array.isArray(v) ? v : []).map(obj);
/** "/D:/x" and file URLs, as agy writes some paths on Windows */
const plainPath = (p: string) => p.replace(/^\/(?=[A-Za-z]:[\\/])/, "");

/** agy puts this before what the command printed; the card shows the exit code by its color */
const OUTPUT_FRAME = /^Command exited with code -?\d+\.\s*(?:Command output:\r?\n)?/;

interface Call {
  name: string;
  kind: ToolRequest["kind"];
  input: Record<string, unknown>;
  shown: boolean;
  ended: boolean;
}

/**
 * A program that speaks the Agent Client Protocol (https://agentclientprotocol.com), here `agy acp`. It
 * always runs in the mode that asks before edits and commands: the answer comes from FORGE's policy,
 * the session's mode or the user.
 */
export class AcpDriver implements AgentDriver {
  private readonly rpc: JsonRpc;
  private sessionId = "";
  private readonly calls = new Map<string, Call>();
  /** the answer being written; a new messageId or a tool ends it */
  private message: { id: string; text: string } | null = null;
  private thoughts = 0;
  private replaying = false;
  private name: string | null = null;
  private readonly shell: string;

  constructor(
    args: string[],
    private readonly o: DriverOptions,
    private readonly host: DriverHost,
  ) {
    this.shell = o.platform === "win32" ? "PowerShell" : "Bash";
    this.rpc = new JsonRpc({
      program: o.program,
      args,
      cwd: o.cwd,
      env: o.env,
      onNotify: (method, params) => {
        if (method === "session/update" && !this.replaying) this.update(obj(params.update));
      },
      onRequest: (method, params) => this.requested(method, params),
      onExit: (code, stderr) => host.exit(code === 0 ? null : new Error(stderr || `exit ${code ?? "?"}`)),
    });
  }

  async open() {
    const hello = await this.rpc.call("initialize", { protocolVersion: 1, clientInfo: { name: "forge", title: "FORGE", version: "1" }, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false } }, CONNECT_MS);
    const params = { cwd: this.o.cwd, mcpServers: [] };
    let r: Json;
    if (this.o.resume) {
      const can = obj(obj(hello.agentCapabilities).sessionCapabilities);
      // Loading plays the whole conversation back, which the chat already shows.
      this.replaying = true;
      r = await this.rpc.call(can.resume ? "session/resume" : "session/load", { sessionId: this.o.resume, ...params }, CONNECT_MS);
      this.replaying = false;
      this.sessionId = this.o.resume;
    } else {
      r = await this.rpc.call("session/new", params, CONNECT_MS);
      this.sessionId = text(r.sessionId);
    }
    if (this.o.model) await this.option("model", this.o.model);
    if (this.o.effort) await this.option("thought_level", this.o.effort);
    await this.setMode(this.o.mode);
    const current = list(r.configOptions).find((c) => c.id === "model");
    return { conversationId: this.sessionId, model: this.o.model ?? (text(current?.currentValue) || null) };
  }

  private async option(configId: string, value: string) {
    await this.rpc.call("session/set_config_option", { sessionId: this.sessionId, configId, value }, CONNECT_MS);
  }

  async prompt(p: DriverPrompt): Promise<TurnEnd> {
    try {
      const r = await this.rpc.call("session/prompt", {
        sessionId: this.sessionId,
        prompt: [{ type: "text", text: p.text }, ...p.images.map((i) => ({ type: "image", data: i.data, mimeType: i.mimeType }))],
      });
      const reason = text(r.stopReason);
      return { ok: reason === "end_turn", interrupted: reason === "cancelled", error: reason === "end_turn" || reason === "cancelled" ? null : reason, usage: usageOf(obj(r.usage)) };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    } finally {
      this.endMessage();
      for (const [id, c] of this.calls) if (c.shown && !c.ended) this.host.toolEnd(id, "", true);
      this.calls.clear();
    }
  }

  async steer() {
    return false;
  }

  async interrupt() {
    this.rpc.notify("session/cancel", { sessionId: this.sessionId });
  }

  async setModel(model: string) {
    this.o.model = model;
    await this.option("model", model);
    // A model starts with its own default level.
    if (this.o.effort) await this.option("thought_level", this.o.effort);
  }

  async setEffort(effort: string | null) {
    this.o.effort = effort;
    if (effort) await this.option("thought_level", effort);
  }

  async setMode(mode: PermissionMode) {
    this.o.mode = mode;
    await this.option("mode", mode === "plan" ? "plan" : "default");
  }

  title() {
    return this.name;
  }

  kill(sync?: boolean) {
    this.rpc.kill(sync);
  }

  private endMessage() {
    if (this.message?.text) this.host.textEnd(this.message.id, this.message.text);
    this.message = null;
  }

  private update(u: Json) {
    switch (u.sessionUpdate) {
      case "agent_message_chunk": {
        const id = text(u.messageId) || (this.message?.id ?? `m${Date.now()}`);
        const chunk = text(obj(u.content).text);
        if (this.message && this.message.id !== id) this.endMessage();
        this.message ??= { id, text: "" };
        this.message.text += chunk;
        this.host.textDelta(id, chunk);
        break;
      }
      case "agent_thought_chunk":
        this.host.thinking(text(u.messageId) || `t${++this.thoughts}`);
        break;
      case "tool_call":
      case "tool_call_update":
        this.tool(u);
        break;
      case "plan":
        this.host.todos(list(u.entries).map((e) => ({ content: text(e.content), status: e.status === "completed" ? "completed" : e.status === "in_progress" ? "in_progress" : "pending" })));
        break;
      case "usage_update":
        if (typeof u.used === "number" && typeof u.size === "number") this.host.context(u.used, u.size);
        break;
      case "session_info_update":
        this.name = text(u.title) || this.name;
        break;
    }
  }

  /** The call in the words of Claude Code's tools. */
  private describe(u: Json): Pick<Call, "name" | "kind" | "input"> {
    const raw = obj(u.rawInput);
    const file = plainPath(text(obj(list(u.locations)[0]).path) || text(raw.Path) || text(raw.path));
    const diffs = list(u.content).filter((c) => c.type === "diff");
    switch (u.kind) {
      case "execute":
        return { name: this.shell, kind: "command", input: { command: text(raw.CommandLine) || text(raw.command) || text(u.title), ...(text(raw.toolSummary) ? { description: raw.toolSummary } : {}) } };
      case "edit":
      case "delete":
      case "move": {
        const file_path = plainPath(text(diffs[0]?.path)) || file;
        const same = diffs.filter((d) => (plainPath(text(d.path)) || file) === file_path);
        // One call can change several places of a file.
        if (same.length > 1) return { name: "MultiEdit", kind: "edit", input: { file_path, edits: same.map((d) => ({ old_string: text(d.oldText), new_string: text(d.newText) })) } };
        const before = text(diffs[0]?.oldText);
        const after = diffs[0] ? text(diffs[0].newText) : text(raw.Content);
        return before ? { name: "Edit", kind: "edit", input: { file_path, old_string: before, new_string: after } } : { name: "Write", kind: "edit", input: { file_path, content: after } };
      }
      case "read":
        return { name: "Read", kind: "other", input: { file_path: file || text(u.title) } };
      case "search":
        return { name: "Grep", kind: "other", input: { pattern: text(raw.Query) || text(raw.pattern) || text(u.title), ...(file ? { path: file } : {}) } };
      case "fetch":
        return { name: "WebFetch", kind: "other", input: { url: text(raw.Url) || text(raw.url) || text(u.title) } };
      default:
        return { name: text(u.name) || text(u.title) || "tool", kind: "other", input: raw };
    }
  }

  private tool(u: Json) {
    const id = text(u.toolCallId);
    const old = this.calls.get(id);
    if (old?.ended) return;
    const call: Call = old ?? { ...this.describe(u), shown: false, ended: false };
    if (!call.shown && old) Object.assign(call, this.describe(u));
    this.calls.set(id, call);
    const done = u.status === "completed" || u.status === "failed";
    // An edit shows its lines only once it asks or is done.
    if (call.kind !== "edit" || done) this.show(id, call);
    if (!done) return;
    call.ended = true;
    const output = obj(u.rawOutput);
    const exit = output.exit_code;
    this.host.toolEnd(id, call.kind === "edit" ? "" : text(output.output).replace(OUTPUT_FRAME, "") || list(u.content).map((c) => text(obj(c.content).text)).filter(Boolean).join("\n"), u.status === "failed" || (typeof exit === "number" && exit !== 0));
  }

  private show(id: string, call: Call) {
    if (call.shown) return;
    call.shown = true;
    this.endMessage();
    this.host.tool(id, call.name, call.input);
  }

  private async requested(method: string, p: Json): Promise<unknown> {
    if (method !== "session/request_permission") throw new Error("not supported");
    const u = obj(p.toolCall);
    const id = text(u.toolCallId);
    const call: Call = this.calls.get(id) ?? { ...this.describe(u), shown: false, ended: false };
    if (!call.shown) Object.assign(call, this.describe(u));
    this.calls.set(id, call);
    this.show(id, call);
    let ok = await this.host.approve({ toolUseId: id, kind: call.kind, name: call.name, input: call.input });
    // Should a call ever touch further files, each of them has to pass as well.
    const others = new Set(list(u.content).filter((c) => c.type === "diff").map((d) => plainPath(text(d.path))).filter((f) => f && f !== call.input.file_path));
    for (const file_path of call.kind === "edit" ? others : []) ok &&= await this.host.approve({ toolUseId: id, kind: "edit", name: "Edit", input: { file_path } });
    const options = list(p.options);
    const wanted = options.find((x) => x.kind === (ok ? "allow_once" : "reject_once")) ?? options.find((x) => text(x.kind).startsWith(ok ? "allow" : "reject"));
    return { outcome: wanted ? { outcome: "selected", optionId: wanted.optionId } : { outcome: "cancelled" } };
  }
}

const usageOf = (u: Json): TurnUsage => ({
  inputTokens: Number(u.inputTokens ?? 0),
  outputTokens: Number(u.outputTokens ?? 0),
  cacheReadTokens: Number(u.cachedReadTokens ?? 0),
  cacheWriteTokens: Number(u.cachedWriteTokens ?? 0),
});
