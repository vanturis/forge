import type { PermissionMode, SlashCommand } from "@forge/protocol";
import { FORGE_MCP } from "../claude/runtime.js";
import { compareVersions } from "../claude/update.js";
import { obj, text } from "../providers/types.js";
import { acpCommands, CannotGoBack } from "./conversations.js";
import type { AgentDriver, DriverExtras, DriverHost, DriverOptions, DriverPrompt, ToolRequest, TurnEnd, TurnUsage } from "./driver.js";
import { connect, type Json, type RpcLink } from "./json-rpc.js";

const CONNECT_MS = 60_000;

const list = (v: unknown): Json[] => (Array.isArray(v) ? v : []).map(obj);
/** "/D:/x" and file URLs, as agy writes some paths on Windows */
const plainPath = (p: string) => p.replace(/^\/(?=[A-Za-z]:[\\/])/, "");

/** agy puts this before what the command printed; the card shows the exit code by its color */
export const OUTPUT_FRAME = /^Command exited with code -?\d+\.\s*(?:Command output:\r?\n)?/;

/** agy looks up how an MCP tool is called in files of its own first; that is no step of the work */
const TOOL_LOOKUP = /[\\/]antigravity-cli[\\/]mcp[\\/]/;

interface Call {
  name: string;
  kind: ToolRequest["kind"];
  input: Record<string, unknown>;
  shown: boolean;
  ended: boolean;
  /** a call of FORGE's tools has been matched with this card */
  taken?: boolean;
  parent?: string;
}

/** Google answers a used up plan with an error of its API. */
const LIMIT_TEXT = /RESOURCE_EXHAUSTED|quota[^.]*(?:exhausted|exceeded|reached)|(?:reached|exceeded)[^.]*(?:quota|usage limit)/i;
/** Since then a prompt sent while another one runs goes into its turn (measured with 1.6.4). */
const JOINS_SINCE = "1.6.4";

/** One prompt of a turn. A message into the running turn is the next one: it takes the turn over, and the one before ends early. */
interface Prompted {
  end: Promise<TurnEnd>;
  over: boolean;
  next?: Prompted;
}

/** a step of a subagent: the id of its conversation, then the call */
const NESTED = /^([0-9a-f-]{36}):/;

/**
 * A program that speaks the Agent Client Protocol (https://agentclientprotocol.com), here `agy acp`. It
 * always runs in the mode that asks before edits and commands: the answer comes from FORGE's policy,
 * the session's mode or the user.
 */
export class AcpDriver implements AgentDriver {
  readonly asksEveryCommand = true;
  private readonly rpc: RpcLink;
  private sessionId = "";
  private readonly calls = new Map<string, Call>();
  /** the answer being written; a new messageId or a tool ends it */
  private message: { id: string; text: string } | null = null;
  private thoughts = 0;
  private replaying = false;
  private name: string | null = null;
  private readonly shell: string;
  private available: SlashCommand[] = [];
  /** the subagents of this turn: their conversations, once the first step names one, and the calls that started them */
  private readonly children = new Map<string, string>();
  private readonly unnamed: string[] = [];
  private readonly sides = new Map<string, string>();
  private readonly left: string[] = [];
  /** the last prompt of the running turn */
  private last: Prompted | null = null;
  private joins = false;
  /** open approvals; the program takes no message until they are answered */
  private asking = 0;
  private answered: Array<() => void> = [];
  /** messages into the turn go one after the other */
  private joining: Promise<unknown> = Promise.resolve();

  constructor(
    args: string[],
    private readonly o: DriverOptions,
    private readonly host: DriverHost,
  ) {
    this.shell = o.platform === "win32" ? "PowerShell" : "Bash";
    this.rpc = connect({
      program: o.program,
      args,
      cwd: o.cwd,
      env: o.env,
      onNotify: (method, params) => {
        if (method !== "session/update" || this.replaying) return;
        const u = obj(params.update);
        const side = text(params.sessionId);
        // Another conversation in the same program: a side question.
        if (this.sessionId && side && side !== this.sessionId) {
          if (u.sessionUpdate === "agent_message_chunk") this.sides.set(side, (this.sides.get(side) ?? "") + text(obj(u.content).text));
          return;
        }
        this.update(u);
      },
      onRequest: (method, params) => this.requested(method, params),
      onExit: (code, stderr) => host.exit(code === 0 ? null : new Error(stderr || `exit ${code ?? "?"}`)),
    }, o.hookArgs);
  }

  async open({ mcp, instructions, before }: DriverExtras) {
    if (before) throw new CannotGoBack();
    const hello = await this.rpc.call("initialize", { protocolVersion: 1, clientInfo: { name: "forge", title: "FORGE", version: "1" }, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false } }, CONNECT_MS);
    const version = text(obj(hello.agentInfo).version);
    this.joins = !!version && compareVersions(version, JOINS_SINCE) >= 0;
    const params = {
      cwd: this.o.cwd,
      mcpServers: mcp ? [{ type: "http", name: FORGE_MCP, url: mcp.url, headers: [{ name: "Authorization", value: `Bearer ${mcp.token}` }] }] : [],
      ...(instructions ? { _meta: { antigravity: { systemPrompt: { append: instructions } } } } : {}),
    };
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

  private ask(p: DriverPrompt): Prompted {
    const prompted: Prompted = { over: false, end: this.request(p) };
    void prompted.end.then(() => (prompted.over = true));
    return prompted;
  }

  private async request(p: DriverPrompt): Promise<TurnEnd> {
    try {
      const r = await this.rpc.call("session/prompt", {
        sessionId: this.sessionId,
        // A command counts only at the very beginning.
        prompt: [...(p.text.startsWith("/") ? [p.text, ...(p.notes ?? [])] : [...(p.notes ?? []), p.text]).map((t) => ({ type: "text", text: t })), ...p.images.map((i) => ({ type: "image", data: i.data, mimeType: i.mimeType }))],
      });
      const reason = text(r.stopReason);
      return { ok: reason === "end_turn", interrupted: reason === "cancelled", error: reason === "end_turn" || reason === "cancelled" ? null : reason, usage: usageOf(obj(r.usage)) };
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      return { ok: false, error, limit: LIMIT_TEXT.test(error) };
    }
  }

  async prompt(p: DriverPrompt): Promise<TurnEnd> {
    try {
      let usage: TurnUsage | null = null;
      for (let now = (this.last = this.ask(p)); ; now = now.next) {
        const end = await now.end;
        usage = plus(usage, end.usage);
        if (!now.next) return { ...end, usage };
      }
    } finally {
      this.last = null;
      this.release();
      this.endMessage();
      for (const [id, c] of this.calls) if (c.shown && !c.ended) this.host.toolEnd(id, "", c.name !== "Agent", [], c.parent);
      this.calls.clear();
      this.children.clear();
      this.unnamed.length = 0;
    }
  }

  async compact() {
    const end = await this.prompt({ text: "/compact", images: [] });
    if (end.ok) this.host.compacted("manual");
    return end;
  }

  async side(question: string, signal?: AbortSignal): Promise<string | null> {
    const sessionId = text((await this.rpc.call("session/fork", { sessionId: this.sessionId, cwd: this.o.cwd, mcpServers: [] }, CONNECT_MS)).sessionId);
    this.left.push(sessionId);
    const stop = () => this.rpc.notify("session/cancel", { sessionId });
    signal?.addEventListener("abort", stop, { once: true });
    try {
      if (signal?.aborted) return null;
      await this.rpc.call("session/set_config_option", { sessionId, configId: "mode", value: "plan" }, CONNECT_MS);
      this.sides.set(sessionId, "");
      const r = await this.rpc.call("session/prompt", { sessionId, prompt: [{ type: "text", text: question }] });
      return text(r.stopReason) === "end_turn" ? this.sides.get(sessionId)?.trim() || null : null;
    } finally {
      signal?.removeEventListener("abort", stop);
      this.sides.delete(sessionId);
      void this.rpc.call("session/close", { sessionId }, CONNECT_MS).catch(() => {});
    }
  }

  leftovers() {
    return this.left;
  }

  async commands() {
    return this.available;
  }

  async setFast() {
    return false;
  }

  async reload() {
    return false;
  }

  steer(p: DriverPrompt): Promise<boolean> {
    const joined = this.joining.then(() => this.join(p));
    this.joining = joined;
    return joined;
  }

  private async join(p: DriverPrompt): Promise<boolean> {
    while (this.asking && this.last) await new Promise<void>((r) => this.answered.push(r));
    const before = this.last;
    if (!before || !this.joins) return false;
    const mine = this.ask(p);
    // Known to prompt() at once: the one before may end in the very next message.
    before.next = mine;
    this.last = mine;
    // Accepted, it ends the one before; refused, only this one ends and the turn goes on as it was.
    const taken = await Promise.race([before.end.then(() => true), mine.end.then((e) => e.ok || before.over)]);
    if (!taken) {
      before.next = undefined;
      if (this.last === mine) this.last = before;
    }
    return taken;
  }

  /** An approval was answered, or the turn that asked is over. */
  private release() {
    for (const go of this.answered.splice(0)) go();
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

  callIdOf(name: string, args: Record<string, unknown>) {
    const open = [...this.calls].filter(([, c]) => c.name === name && !c.ended && !c.taken);
    const same = JSON.stringify(args);
    // Two calls of one tool at the same time differ in what they were given.
    const [id, call] = open.find(([, c]) => JSON.stringify(c.input) === same) ?? open[0] ?? [];
    if (call) call.taken = true;
    return id ?? null;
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
        this.host.thinking(text(u.messageId) || `t${++this.thoughts}`, text(obj(u.content).text));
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
      case "available_commands_update":
        this.available = acpCommands(u);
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
    if (u.name === "invoke_subagent") return { name: "Agent", kind: "other", input: { description: text(raw.Role), prompt: text(raw.Prompt), subagent_type: text(raw.TypeName) } };
    if (text(raw.ServerName) && text(raw.ToolName)) return { name: `mcp__${text(raw.ServerName)}__${text(raw.ToolName)}`, kind: "other", input: argsOf(raw.Arguments) };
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
    const call: Call = old ?? this.newCall(id, u);
    if (!call.shown && old) Object.assign(call, this.describe(u));
    this.calls.set(id, call);
    if (call.name === "Read" && TOOL_LOOKUP.test(text(call.input.file_path))) return;
    const done = u.status === "completed" || u.status === "failed";
    // An edit shows its lines only once it asks or is done.
    if (call.kind !== "edit" || done) this.show(id, call);
    // The call only starts the subagent; its steps come later, and its answer reaches the lead by itself.
    if (!done || (call.name === "Agent" && u.status === "completed")) return;
    call.ended = true;
    const output = obj(u.rawOutput);
    const exit = output.exit_code;
    this.host.toolEnd(id, call.kind === "edit" ? "" : text(u.rawOutput) || text(output.output).replace(OUTPUT_FRAME, "") || list(u.content).map((c) => text(obj(c.content).text)).filter(Boolean).join("\n"), u.status === "failed" || (typeof exit === "number" && exit !== 0), [], call.parent);
  }

  private show(id: string, call: Call) {
    if (call.shown) return;
    call.shown = true;
    this.endMessage();
    this.host.tool(id, call.name, call.input, call.parent);
    if (call.name === "Agent") this.unnamed.push(id);
  }

  private newCall(id: string, u: Json): Call {
    const conversation = NESTED.exec(id)?.[1];
    if (conversation && !this.children.has(conversation)) {
      const started = this.unnamed.shift();
      if (started) this.children.set(conversation, started);
    }
    const parent = conversation && this.children.get(conversation);
    return { ...this.describe(u), shown: false, ended: false, ...(parent ? { parent } : {}) };
  }

  private async requested(method: string, p: Json): Promise<unknown> {
    if (method !== "session/request_permission") throw new Error("not supported");
    const u = obj(p.toolCall);
    // A side question answers from what it knows.
    if (text(p.sessionId) !== this.sessionId) return { outcome: { outcome: "cancelled" } };
    const id = text(u.toolCallId);
    const call: Call = this.calls.get(id) ?? this.newCall(id, u);
    if (!call.shown) Object.assign(call, this.describe(u));
    this.calls.set(id, call);
    this.show(id, call);
    const options = list(p.options);
    const answer = (yes: boolean) => {
      const wanted = options.find((x) => x.kind === (yes ? "allow_once" : "reject_once")) ?? options.find((x) => text(x.kind).startsWith(yes ? "allow" : "reject"));
      return { outcome: wanted ? { outcome: "selected", optionId: wanted.optionId } : { outcome: "cancelled" } };
    };
    // FORGE asks about its own tools when the call arrives there.
    if (call.name.startsWith(`mcp__${FORGE_MCP}__`)) return answer(true);
    this.asking++;
    try {
      return answer(await this.allowed(id, call, u));
    } finally {
      this.asking--;
      // Behind the answer, which goes out right after this.
      if (!this.asking) setTimeout(() => this.release(), 0);
    }
  }

  private async allowed(id: string, call: Call, u: Json): Promise<boolean> {
    let ok = await this.host.approve({ toolUseId: id, kind: call.kind, name: call.name, input: call.input });
    // Should a call ever touch further files, each of them has to pass as well.
    const others = new Set(list(u.content).filter((c) => c.type === "diff").map((d) => plainPath(text(d.path))).filter((f) => f && f !== call.input.file_path));
    for (const file_path of call.kind === "edit" ? others : []) ok &&= await this.host.approve({ toolUseId: id, kind: "edit", name: "Edit", input: { file_path } });
    return ok;
  }
}

const plus = (a: TurnUsage | null, b: TurnUsage | null | undefined): TurnUsage | null =>
  a && b ? { inputTokens: a.inputTokens + b.inputTokens, outputTokens: a.outputTokens + b.outputTokens, cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens, cacheWriteTokens: a.cacheWriteTokens + b.cacheWriteTokens } : (b ?? a);

function argsOf(raw: unknown): Record<string, unknown> {
  if (typeof raw !== "string") return obj(raw);
  try {
    return obj(JSON.parse(raw));
  } catch {
    return {};
  }
}

const usageOf = (u: Json): TurnUsage => ({
  inputTokens: Number(u.inputTokens ?? 0),
  outputTokens: Number(u.outputTokens ?? 0),
  cacheReadTokens: Number(u.cachedReadTokens ?? 0),
  cacheWriteTokens: Number(u.cachedWriteTokens ?? 0),
});
