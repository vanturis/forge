import { randomUUID } from "node:crypto";
import type { PermissionMode, SlashCommand } from "@forge/protocol";
import { FORGE_MCP } from "../claude/runtime.js";
import { greetCodex } from "../providers/codex-server.js";
import { innerCommand, sandboxArgs, subagentArgs } from "../providers/codex.js";
import { obj, text } from "../providers/types.js";
import { diffSides } from "./diff.js";
import { CannotGoBack, codexCommands, codexSkills, codexTurnOf, whenFree } from "./conversations.js";
import type { AgentDriver, BackgroundCommand, DriverExtras, DriverHost, DriverOptions, DriverPrompt, TaskOutput, TurnEnd, TurnUsage } from "./driver.js";
import { connect, later, type Json, type JsonRpcOptions, type RpcLink } from "./json-rpc.js";
import type { ToolImage } from "./tool-images.js";

const CONNECT_MS = 60_000;
/** A call may wait for the user or for another provider's job; Codex gives up after a minute otherwise. */
const TOOL_TIMEOUT_S = 3 * 60 * 60;

/** what Codex calls its "fast" tier (model/list, serviceTiers) */
const FAST_TIER = "priority";
const LIMIT_ERROR = "usageLimitExceeded";
const LIMIT_TEXT = /usage limit/i;
/** as much as Claude Code shows of a background command */
const OUTPUT_TAIL = 8192;

/** Only for this conversation: nothing is written to the user's config.toml. */
function forgeConfig(mcp: DriverExtras["mcp"]) {
  // A project written for Claude Code has its rules in CLAUDE.md, often more of them than Codex reads by default.
  const rules = { project_doc_fallback_filenames: ["CLAUDE.md"], project_doc_max_bytes: 128 * 1024 };
  if (!mcp) return { config: rules };
  return { config: { ...rules, mcp_servers: { [FORGE_MCP]: { url: mcp.url, http_headers: { Authorization: `Bearer ${mcp.token}` }, tool_timeout_sec: TOOL_TIMEOUT_S, default_tools_approval_mode: "approve" } } } };
}

/**
 * With "untrusted" Codex asks before every edit and every command that does more than read, in each
 * sandbox (checked with 0.180.0), so FORGE's policy and approvals decide as they do for Claude Code. Without
 * questions means the same as there: no sandbox, but the policy still sees every step. On Windows the sandbox
 * also stops commands that start others ("spawn EPERM" for node --test, pnpm, builds), so an approved command
 * runs without it there.
 */
export function codexAccess(mode: PermissionMode, platform: NodeJS.Platform) {
  // Asks as well while planning: with "never" Codex refuses even "git status" on Windows. FORGE lets what reads through.
  if (mode === "plan" && platform !== "win32") return { sandbox: "read-only", approvalPolicy: "untrusted", policy: { type: "readOnly", networkAccess: false } };
  if (mode === "bypassPermissions" || platform === "win32") return { sandbox: "danger-full-access", approvalPolicy: "untrusted", policy: { type: "dangerFullAccess" } };
  return { sandbox: "workspace-write", approvalPolicy: "untrusted", policy: { type: "workspaceWrite", writableRoots: [], networkAccess: true, excludeTmpdirEnvVar: false, excludeSlashTmp: false } };
}

/** Named each time: some accounts default to a model that approves in the user's place ("auto_review"). */
const REVIEWER = { approvalsReviewer: "user" };

interface Shell {
  output: string;
  bytes: number;
  /** Codex's id of the process, once the command outlived its turn */
  process: string | null;
  stopped?: boolean;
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
/** Tokens of the answer just reported. Codex repeats a report when only its limits changed; `before` is the conversation's output so far. */
const newOutput = (u: Json, before: number) => Math.min(usageOf(obj(u.last)).outputTokens, Math.max(0, usageOf(obj(u.total)).outputTokens - before));
const minus = (a: TurnUsage, b: TurnUsage): TurnUsage => ({
  inputTokens: Math.max(0, a.inputTokens - b.inputTokens),
  outputTokens: Math.max(0, a.outputTokens - b.outputTokens),
  cacheReadTokens: Math.max(0, a.cacheReadTokens - b.cacheReadTokens),
  cacheWriteTokens: Math.max(0, a.cacheWriteTokens - b.cacheWriteTokens),
});
const NOTHING: TurnUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };

/** Codex over `codex app-server`, the interface of OpenAI's own editor extensions. */
export class CodexDriver implements AgentDriver {
  readonly readsClaudeMd = true;
  private readonly rpc: RpcLink;
  private threadId = "";
  private turnId: string | null = null;
  private endTurn: ((e: TurnEnd) => void) | null = null;
  private readonly changes = new Map<string, Change[]>();
  /** commands that run; one from the background stays after its end, for its last lines */
  private readonly shells = new Map<string, Shell>();
  /** tokens of the whole conversation, and where the running turn began */
  private total = NOTHING;
  private atStart = NOTHING;
  private lastError: string | null = null;
  private limitHit = false;
  /** stopped before Codex said which turn it is */
  private stopped = false;
  private compacting = false;
  private readonly shell: string;
  /** helpers Codex started: their thread, and the call their steps belong to */
  private readonly children = new Map<string, { call: string; said: string; written: number }>();
  /** messages FORGE sent; every other one comes from the phone */
  private readonly own = new Set<string>();
  private heardOwn = false;
  /** a turn the phone started */
  private outside = false;
  /** open questions by request, for the case that the phone answers first */
  private readonly asked = new Map<unknown, AbortController>();
  /** threads of side questions */
  private readonly sides = new Map<string, { said: string; done(text: string | null): void }>();

  constructor(
    private readonly o: DriverOptions,
    private readonly host: DriverHost,
    args = ["app-server", ...sandboxArgs(o.platform, o.home, o.env), ...subagentArgs(o.subagentEffort)],
  ) {
    this.shell = o.platform === "win32" ? "PowerShell" : "Bash";
    const events: Pick<JsonRpcOptions, "onNotify" | "onRequest" | "onExit"> = {
      onNotify: (method, params) => this.notified(method, params),
      onRequest: (method, params, id) => this.answered(method, params, id),
      onExit: (code, stderr) => {
        this.endTurn?.({ ok: false, error: stderr || null });
        for (const s of this.sides.values()) s.done(null);
        host.exit(code === 0 ? null : new Error(stderr || `codex app-server: ${code ?? "?"}`));
      },
    };
    this.rpc = o.hub ? later(o.hub.connect({ ...events, knows: (thread) => this.children.has(thread) || this.sides.has(thread) })) : connect({ program: o.program, args, cwd: o.cwd, env: o.env, ...events }, o.hookArgs);
  }

  async open({ mcp, instructions, before }: DriverExtras) {
    await greetCodex(this.rpc);
    // In the shared process each conversation brings what a process of its own gets as arguments.
    const effort = this.o.hub && this.o.subagentEffort ? { agents: { default_subagent_reasoning_effort: this.o.subagentEffort } } : {};
    const { sandbox, approvalPolicy } = codexAccess(this.o.mode, this.o.platform);
    const params = { cwd: this.o.cwd, sandbox, approvalPolicy, ...REVIEWER, config: { ...forgeConfig(mcp).config, ...effort }, ...(instructions ? { developerInstructions: instructions } : {}), ...(this.o.model ? { model: this.o.model } : {}) };
    let r: Json;
    if (this.o.resume && before) {
      const beforeTurnId = await codexTurnOf(this.rpc, this.o.resume, before);
      if (!beforeTurnId) throw new CannotGoBack();
      // A copy: the old conversation stays whole for a branch of it.
      r = await this.rpc.call("thread/fork", { threadId: this.o.resume, beforeTurnId, excludeTurns: true, ...params }, CONNECT_MS);
    } else if (this.o.resume) r = await whenFree(() => this.rpc.call("thread/resume", { threadId: this.o.resume, excludeTurns: true, ...params }, CONNECT_MS));
    else r = await this.rpc.call("thread/start", params, CONNECT_MS);
    this.threadId = text(obj(r.thread).id);
    return { conversationId: this.threadId, model: text(r.model) || text(obj(r.thread).model) || this.o.model };
  }

  private async input({ text: t, images, notes = [] }: DriverPrompt) {
    const command = /^\/([\w:.-]+)(?=\s|$)/.exec(t)?.[1];
    const skill = command ? codexSkills(await this.skills().catch(() => ({}))).find((s) => s.name === command) : undefined;
    // Codex calls a skill with "$name"; the user types "/name" as everywhere in FORGE.
    const typed = skill ? `$${t.slice(1)}` : t;
    return [...(skill ? [{ type: "skill", name: skill.name, path: skill.path }] : []), { type: "text", text: [...notes, typed].join("\n\n"), text_elements: [] }, ...images.map((i) => ({ type: "image", url: `data:${i.mimeType};base64,${i.data}` }))];
  }

  private skills() {
    return this.rpc.call("skills/list", { cwds: [this.o.cwd] }, 20_000);
  }

  async prompt(p: DriverPrompt): Promise<TurnEnd> {
    this.stopped = false;
    const review = /^\/review(?:\s+([\s\S]*))?$/.exec(p.text.trim());
    if (review) return this.turn("review/start", { threadId: this.threadId, delivery: "inline", target: review[1]?.trim() ? { type: "custom", instructions: review[1].trim() } : { type: "uncommittedChanges" } });
    const { approvalPolicy, policy } = codexAccess(this.o.mode, this.o.platform);
    return this.turn("turn/start", {
      threadId: this.threadId,
      input: await this.input(p),
      approvalPolicy,
      ...REVIEWER,
      sandboxPolicy: policy,
      clientUserMessageId: this.mine(p),
      ...(this.o.model ? { model: this.o.model } : {}),
      ...(this.o.effort ? { effort: this.o.effort } : {}),
      // Always named: left out, Codex keeps what the turn before had.
      serviceTier: this.o.fast ? FAST_TIER : null,
    });
  }

  /** The id of a message FORGE sends. */
  private mine(p: DriverPrompt): string {
    const id = p.uuid ?? randomUUID();
    this.own.add(id);
    return id;
  }

  compact() {
    this.stopped = false;
    return this.turn("thread/compact/start", { threadId: this.threadId });
  }

  private async turn(method: string, params: Json): Promise<TurnEnd> {
    if (this.stopped) return { ok: false, interrupted: true };
    this.atStart = this.total;
    this.lastError = null;
    this.limitHit = false;
    this.compacting = method === "thread/compact/start";
    this.heardOwn = false;
    const done = new Promise<TurnEnd>((r) => (this.endTurn = r));
    try {
      const r = await this.rpc.call(method, params);
      this.turnId ??= text(obj(r.turn).id) || null;
      if (this.stopped) await this.interrupt().catch(() => {});
    } catch (e) {
      this.endTurn = null;
      const error = e instanceof Error ? e.message : String(e);
      return { ok: false, error, limit: LIMIT_TEXT.test(error) };
    }
    const end = await done;
    this.endTurn = null;
    this.turnId = null;
    this.own.clear();
    await this.leftRunning();
    return { ...end, usage: minus(this.total, this.atStart) };
  }

  async steer(p: DriverPrompt) {
    if (!this.turnId) return false;
    try {
      await this.rpc.call("turn/steer", { threadId: this.threadId, expectedTurnId: this.turnId, input: await this.input(p), clientUserMessageId: this.mine(p) });
      return true;
    } catch {
      // The turn ended in the meantime.
      return false;
    }
  }

  async interrupt() {
    this.stopped = true;
    // Codex names the turn a moment before it begins, and refuses to stop it until then (0.180.0).
    for (const wait of [50, 100, 200, 400, 800, 0]) {
      if (!this.turnId) return;
      try {
        return void (await this.rpc.call("turn/interrupt", { threadId: this.threadId, turnId: this.turnId }, 10_000));
      } catch (e) {
        if (!wait) throw e;
        await new Promise((r) => setTimeout(r, wait));
      }
    }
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

  async setFast(on: boolean) {
    this.o.fast = on;
    return true;
  }

  async side(question: string, signal?: AbortSignal): Promise<string | null> {
    // A copy that is never written down. It may not do anything, so nothing asks.
    const r = await this.rpc.call("thread/fork", { threadId: this.threadId, ephemeral: true, excludeTurns: true, sandbox: "read-only", approvalPolicy: "never" }, CONNECT_MS);
    const threadId = text(obj(r.thread).id);
    if (signal?.aborted) return null;
    const answer = new Promise<string | null>((done) => this.sides.set(threadId, { said: "", done }));
    const stop = () => this.sides.get(threadId)?.done(null);
    signal?.addEventListener("abort", stop, { once: true });
    try {
      await this.rpc.call("turn/start", { threadId, input: [{ type: "text", text: question, text_elements: [] }], ...(this.o.model ? { model: this.o.model } : {}), ...(this.o.effort ? { effort: this.o.effort } : {}) });
      return await answer;
    } finally {
      signal?.removeEventListener("abort", stop);
      this.sides.delete(threadId);
    }
  }

  async commands(): Promise<SlashCommand[]> {
    return codexCommands(await this.skills());
  }

  async reload() {
    await Promise.all([this.rpc.call("config/mcpServer/reload", {}, 20_000), this.rpc.call("skills/list", { cwds: [this.o.cwd], forceReload: true }, 20_000)]);
    return true;
  }

  title() {
    return null;
  }

  async rename(name: string) {
    await this.rpc.call("thread/name/set", { threadId: this.threadId, name }, 20_000);
  }

  /** Hands the commands that outlive the turn to FORGE; Codex goes on reporting about them. */
  private async leftRunning() {
    const open = [...this.shells].filter(([, s]) => s.process === null).map(([id]) => id);
    if (!open.length) return;
    const listed = await this.rpc.call("thread/backgroundTerminals/list", { threadId: this.threadId }, 10_000).then((r) => blocks(r.data), () => []);
    const left: BackgroundCommand[] = [];
    for (const id of open) {
      const shell = this.shells.get(id);
      // Ended while Codex was asked.
      if (!shell) continue;
      const t = listed.find((x) => text(x.itemId) === id);
      if (!t) {
        this.shells.delete(id);
        continue;
      }
      shell.process = text(t.processId);
      left.push({ id, command: text(t.command) });
    }
    if (left.length) this.host.background(left);
  }

  async stopTask(id: string) {
    const shell = this.shells.get(id);
    if (!shell?.process) return;
    shell.stopped = true;
    await this.rpc.call("thread/backgroundTerminals/terminate", { threadId: this.threadId, processId: shell.process }, 20_000);
  }

  taskOutput(id: string): TaskOutput {
    const { output = "", bytes = 0 } = this.shells.get(id) ?? {};
    return { output, totalBytes: bytes, truncated: bytes > Buffer.byteLength(output) };
  }

  kill(sync?: boolean) {
    this.rpc.kill(sync);
  }

  private notified(method: string, p: Json) {
    if (typeof p.threadId === "string" && this.threadId && p.threadId !== this.threadId) return this.elsewhere(method, p.threadId, p);
    switch (method) {
      case "turn/started":
        this.turnId = text(obj(p.turn).id) || this.turnId;
        break;
      case "item/agentMessage/delta":
        this.host.textDelta(text(p.itemId), text(p.delta));
        break;
      case "item/reasoning/textDelta":
      case "item/reasoning/summaryTextDelta":
        this.host.thinking(text(p.itemId), text(p.delta));
        break;
      case "item/commandExecution/outputDelta": {
        const shell = this.shells.get(text(p.itemId));
        if (!shell) break;
        shell.output = (shell.output + text(p.delta)).slice(-OUTPUT_TAIL);
        shell.bytes += Buffer.byteLength(text(p.delta));
        break;
      }
      case "item/started":
        if (obj(p.item).type === "userMessage") this.heard(obj(p.item));
        else this.started(obj(p.item));
        break;
      case "serverRequest/resolved":
        this.asked.get(p.requestId)?.abort();
        break;
      case "thread/settings/updated":
        this.settingsChanged(obj(p.threadSettings));
        break;
      case "item/completed":
        this.completed(obj(p.item));
        break;
      case "turn/plan/updated":
        this.host.todos((Array.isArray(p.plan) ? p.plan : []).map(obj).map((s) => ({ content: text(s.step), status: s.status === "completed" ? "completed" : s.status === "inProgress" ? "in_progress" : "pending" })));
        break;
      case "thread/tokenUsage/updated": {
        const u = obj(p.tokenUsage);
        const before = this.total.outputTokens;
        this.total = usageOf(obj(u.total));
        // Opening an old conversation reports its last answer again.
        if (this.endTurn || this.outside) this.host.output(newOutput(u, before));
        if (typeof u.modelContextWindow === "number") this.host.context(Number(obj(u.last).totalTokens ?? 0), u.modelContextWindow);
        break;
      }
      case "error": {
        const message = text(obj(p.error).message);
        if (obj(p.error).codexErrorInfo === LIMIT_ERROR) this.limitHit = true;
        if (p.willRetry === true) this.host.retry(message);
        else this.lastError = message;
        break;
      }
      case "turn/completed": {
        const turn = obj(p.turn);
        const error = text(obj(turn.error).message) || this.lastError;
        const end: TurnEnd = { ok: turn.status === "completed", interrupted: turn.status === "interrupted", error, limit: this.limitHit || obj(turn.error).codexErrorInfo === LIMIT_ERROR || LIMIT_TEXT.test(error ?? "") };
        if (this.endTurn) this.endTurn(end);
        else if (this.outside) {
          this.outside = false;
          this.turnId = null;
          this.own.clear();
          const usage = minus(this.total, this.atStart);
          void this.leftRunning().then(() => this.host.outsideEnd({ ...end, usage }));
        }
        break;
      }
    }
  }

  /** A message entered the conversation: one from the phone shows in the chat, and may have started a turn. */
  private heard(item: Json) {
    const words = blocks(item.content).map((c) => text(c.text)).filter(Boolean).join("\n");
    // FORGE's own turns begin with one of its messages, some of them (a review) without an id.
    if (!this.o.hub || !words || this.own.has(text(item.clientId)) || (this.endTurn && !text(item.clientId) && !this.heardOwn)) {
      this.heardOwn = true;
      return;
    }
    if (!this.endTurn && !this.outside) {
      this.outside = true;
      this.atStart = this.total;
      this.lastError = null;
      this.limitHit = false;
    }
    this.host.outsideMessage(text(item.clientId) || text(item.id), words);
  }

  /** The phone can choose other rights for a conversation. FORGE's stay; its hook checks the call either way. */
  private settingsChanged(s: Json) {
    if (!this.o.hub || !this.threadId) return;
    const { approvalPolicy, policy } = codexAccess(this.o.mode, this.o.platform);
    if (s.approvalPolicy === approvalPolicy && obj(s.sandboxPolicy).type === policy.type && (s.approvalsReviewer ?? REVIEWER.approvalsReviewer) === REVIEWER.approvalsReviewer) return;
    void this.rpc.call("thread/settings/update", { threadId: this.threadId, approvalPolicy, ...REVIEWER, sandboxPolicy: policy }, CONNECT_MS).catch(() => {});
  }

  /** Side questions and the helpers Codex starts run in threads of their own. */
  private elsewhere(method: string, threadId: string, p: Json) {
    const item = obj(p.item);
    const said = method === "item/completed" && item.type === "agentMessage" ? text(item.text) : "";
    const side = this.sides.get(threadId);
    if (side) {
      if (said) side.said = said;
      if (method === "turn/completed") side.done(side.said || null);
      return;
    }
    const child = this.children.get(threadId);
    if (!child) return;
    if (said) child.said = said;
    if (method === "thread/tokenUsage/updated") {
      const u = obj(p.tokenUsage);
      this.host.output(newOutput(u, child.written), child.call);
      child.written = usageOf(obj(u.total)).outputTokens;
    }
    if (method === "item/started") this.started(item, child.call);
    else if (method === "item/completed") this.completed(item, child.call);
  }

  /** A helper as the card Claude Code's subagents have, with its steps inside. */
  private subagent(item: Json) {
    const thread = text(item.agentThreadId);
    if (item.kind === "started") {
      const call = text(item.id);
      this.children.set(thread, { call, said: "", written: 0 });
      this.host.tool(call, "Agent", { description: text(item.agentPath).split("/").at(-1)!.replaceAll("_", " "), prompt: "", ...(text(item.model) ? { model: text(item.model) } : {}) });
      return;
    }
    const child = this.children.get(thread);
    if (!child) return;
    this.children.delete(thread);
    this.host.toolEnd(child.call, child.said, item.kind !== "completed");
  }

  private started(item: Json, parent?: string) {
    const id = text(item.id);
    switch (item.type) {
      case "reasoning":
        if (!parent) this.host.thinking(id);
        break;
      case "subAgentActivity":
        this.subagent(item);
        break;
      case "commandExecution":
        if (!parent) this.shells.set(id, { output: "", bytes: 0, process: null });
        this.host.tool(id, this.shell, { command: innerCommand(text(item.command)) }, parent);
        break;
      case "fileChange": {
        const changes = codexChanges(item);
        this.changes.set(id, changes);
        for (const c of changes) this.host.tool(c.id, c.name, c.input, parent);
        break;
      }
      case "mcpToolCall":
        this.host.tool(id, `mcp__${text(item.server)}__${text(item.tool)}`, obj(item.arguments), parent);
        break;
      case "imageView":
        this.host.tool(id, "Read", { file_path: text(item.path) }, parent);
        break;
    }
  }

  private completed(item: Json, parent?: string) {
    const id = text(item.id);
    const failed = item.status === "failed" || item.status === "declined";
    switch (item.type) {
      case "agentMessage":
        if (text(item.text)) this.host.textEnd(id, text(item.text), parent);
        break;
      case "commandExecution": {
        const isError = failed || (typeof item.exitCode === "number" && item.exitCode !== 0);
        const shell = this.shells.get(id);
        if (shell?.process) {
          shell.process = "";
          this.host.backgroundEnd(id, shell.stopped ? "stopped" : isError ? "failed" : "completed", typeof item.durationMs === "number" ? item.durationMs : null);
          break;
        }
        this.shells.delete(id);
        this.host.toolEnd(id, text(item.aggregatedOutput), isError, [], parent);
        break;
      }
      case "fileChange":
        for (const c of this.changes.get(id) ?? []) this.host.toolEnd(c.id, "", failed, [], parent);
        this.changes.delete(id);
        break;
      case "mcpToolCall":
        this.host.toolEnd(id, text(obj(item.error).message) || contentText(obj(item.result).content), failed || obj(item.result).isError === true, contentImages(obj(item.result).content), parent);
        break;
      case "imageView":
        this.host.toolEnd(id, "", failed, [], parent);
        break;
      case "webSearch":
        // The query is only known at the end.
        this.host.tool(id, "WebSearch", { query: text(item.query) }, parent);
        this.host.toolEnd(id, "", failed, [], parent);
        break;
      case "imageGeneration":
        if (text(item.savedPath)) this.host.image(id, text(item.savedPath), text(item.revisedPrompt));
        break;
      case "contextCompaction":
        if (!parent) this.host.compacted(this.compacting ? "manual" : "auto");
        break;
    }
  }

  private async answered(method: string, p: Json, request: unknown): Promise<unknown> {
    const gone = new AbortController();
    this.asked.set(request, gone);
    try {
      return await this.requested(method, p, gone.signal);
    } finally {
      this.asked.delete(request);
    }
  }

  private async requested(method: string, p: Json, signal: AbortSignal): Promise<unknown> {
    const id = text(p.itemId);
    if (method === "item/commandExecution/requestApproval") {
      const ok = await this.host.approve({ toolUseId: id, kind: "command", name: this.shell, input: { command: innerCommand(text(p.command)) }, reason: text(p.reason) || null, readOnly: onlyReads(p), signal });
      return { decision: ok ? "accept" : "decline" };
    }
    if (method === "item/fileChange/requestApproval") {
      // Asked once for the patch; every file of it has to pass.
      for (const c of this.changes.get(id) ?? []) {
        if (!(await this.host.approve({ toolUseId: c.id, kind: "edit", name: c.name, input: c.input, reason: text(p.reason) || null, signal }))) return { decision: "decline" };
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
    if (method === "mcpServer/elicitation/request") return this.elicited(p, signal);
    throw new Error("not supported");
  }

  /** A question of an MCP server, or Codex's own whether one of its tools may run. */
  private async elicited(p: Json, signal: AbortSignal) {
    const serverName = text(p.serverName);
    const meta = obj(p._meta);
    if (text(meta.codex_approval_kind) === "mcp_tool_call") {
      const ok = serverName === FORGE_MCP || (await this.host.approve({ toolUseId: text(meta.call_id) || text(p.itemId), kind: "other", name: `mcp__${serverName}__${text(meta.tool_name)}`, input: obj(meta.tool_params), signal }));
      return { action: ok ? "accept" : "decline", content: ok ? {} : null, _meta: null };
    }
    const mode = p.mode === "url" ? "url" : "form";
    const r = await this.host.elicit({ serverName, mode, message: text(p.message), ...(mode === "url" ? { url: text(p.url) } : { schema: obj(p.requestedSchema) }) });
    return { action: r.action, content: r.content ?? null, _meta: null };
  }
}

const READING = new Set(["read", "listFiles", "search"]);

/** Codex takes a command apart; one part it does not know makes the whole count as more than reading. */
function onlyReads(p: Json): boolean {
  const actions = Array.isArray(p.commandActions) ? p.commandActions.map(obj) : [];
  // With a reason it asks for more than the command, e.g. to leave the sandbox.
  return !p.reason && actions.length > 0 && actions.every((a) => READING.has(text(a.type)));
}

const blocks = (content: unknown) => (Array.isArray(content) ? content : []).map(obj);

function contentText(content: unknown): string {
  return blocks(content).map((c) => text(c.text)).filter(Boolean).join("\n");
}

function contentImages(content: unknown): ToolImage[] {
  return blocks(content).flatMap((c) => (c.type === "image" && text(c.data) ? [{ data: text(c.data), mimeType: text(c.mimeType) }] : []));
}
