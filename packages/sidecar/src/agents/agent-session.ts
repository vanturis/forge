import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { ContextUsage, PermissionMode, ProviderId } from "@forge/protocol";
import type { OutgoingMessage, RuntimeSession, SessionSink, StartOptions } from "../claude/runtime.js";
import { tr } from "../i18n/index.js";
import type { AgentDriver, DriverHost, DriverOptions, DriverPrompt, DriverQuestion, ToolRequest } from "./driver.js";
import { readsOnly } from "./read-only.js";

export interface AgentSessionDeps {
  agent: ProviderId;
  platform: NodeJS.Platform;
  home: string;
  driver(o: DriverOptions, host: DriverHost): AgentDriver;
  subagentEffort?: string | null;
  /** keeps an image the program made, so the chat shows it like one Claude ordered */
  image?(o: { toolUseId: string; file: string; prompt: string; model: string | null }): Promise<void>;
}

/**
 * A session another provider's program leads. It speaks to FORGE in the messages of Claude Code's SDK,
 * so timeline, cards, policy, approvals, tests and commits work the same whoever leads.
 */
export class AgentSession implements RuntimeSession, DriverHost {
  private readonly driver: AgentDriver;
  private readonly ready: Promise<void>;
  private readonly queue: OutgoingMessage[] = [];
  private mode: PermissionMode;
  private model: string | null;
  private busy = false;
  private closed = false;
  private stopping = false;
  private fresh: boolean;
  private planNoted = false;
  private lastText = "";
  private steps = 0;
  private usage: ContextUsage | null = null;
  /** texts already begun, so their first piece opens the block */
  private readonly texts = new Set<string>();
  /** what the user allowed for the rest of the session */
  private readonly allowed = new Set<string>();
  private aborter = new AbortController();

  constructor(
    private readonly d: AgentSessionDeps,
    private readonly o: StartOptions,
    private readonly sink: SessionSink,
  ) {
    this.mode = o.permissionMode;
    this.model = o.model;
    this.fresh = !o.resume;
    if (o.firstMessage) {
      this.queue.push(o.firstMessage);
      this.busy = true;
    }
    this.driver = d.driver({ program: o.claudePath, cwd: o.cwd, env: o.env, home: d.home, platform: d.platform, model: o.model, effort: o.effort, subagentEffort: d.subagentEffort ?? null, mode: o.permissionMode, resume: o.resume }, this);
    this.ready = this.open();
    this.ready.then(
      () => void this.work(),
      (e: unknown) => {
        if (this.closed) return;
        this.end(e instanceof Error ? e : new Error(String(e)));
        this.driver.kill();
      },
    );
  }

  private async open() {
    const { conversationId, model } = await this.driver.open();
    this.model = model ?? this.model;
    this.emit({ type: "system", subtype: "init", session_id: conversationId, model: this.model ?? "", permissionMode: this.mode, cwd: this.o.cwd, tools: [], claude_code_version: null, apiKeySource: null });
  }

  private emit(m: Record<string, unknown>) {
    if (!this.closed) this.sink.onMessage(m);
  }

  private end(error: Error | null) {
    if (this.closed) return;
    this.closed = true;
    this.aborter.abort();
    this.sink.onEnd(error);
  }

  // ---------- turns

  sendMessage(msg: OutgoingMessage) {
    if (!this.busy) {
      this.queue.push(msg);
      void this.ready.then(() => this.work(), () => {});
      return;
    }
    // Sent while it works: into the running turn where the program can, else right after it.
    void this.ready.then(async () => {
      if (!(await this.driver.steer(await this.promptOf(msg)))) {
        this.queue.push(msg);
        void this.work();
      }
    }, () => {});
  }

  private working = false;
  private async work() {
    if (this.working) return;
    this.working = true;
    try {
      for (let msg = this.queue.shift(); msg && !this.closed; msg = this.queue.shift()) await this.turn(msg);
    } finally {
      this.working = false;
    }
  }

  private async turn(msg: OutgoingMessage) {
    this.busy = true;
    this.stopping = false;
    this.aborter = new AbortController();
    this.lastText = "";
    this.steps = 0;
    const startedAt = Date.now();
    // Names the turn for the chat before its first word; needed for one that waited behind another.
    this.emit({ type: "stream_event", event: { type: "message_start", message: { id: `turn-${randomUUID()}` } } });
    const prompt = await this.promptOf(msg);
    const end = await this.driver.prompt(prompt);
    this.busy = false;
    this.texts.clear();
    if (this.closed) return;
    const failed = !end.ok;
    this.emit({
      type: "result",
      subtype: failed ? "error_during_execution" : "success",
      is_error: failed,
      duration_ms: Date.now() - startedAt,
      num_turns: Math.max(1, this.steps),
      usage: end.usage ? { input_tokens: end.usage.inputTokens, output_tokens: end.usage.outputTokens, cache_read_input_tokens: end.usage.cacheReadTokens, cache_creation_input_tokens: end.usage.cacheWriteTokens } : {},
      ...(failed ? { errors: [end.error || tr().core.providers.turnFailed(this.stopping || end.interrupted === true)] } : { result: this.lastText }),
    });
  }

  private async promptOf(msg: OutgoingMessage): Promise<DriverPrompt> {
    const m = tr().core.providers;
    const texts: string[] = [];
    if (this.fresh) {
      this.fresh = false;
      const has = (...p: string[]) => existsSync(path.join(this.o.cwd, ...p));
      texts.push(m.leadNote(has("CLAUDE.md") && !has("AGENTS.md"), has(".forge", "knowledge")));
    }
    if (this.mode === "plan" && !this.planNoted) texts.push(m.leadPlanNote);
    if (this.mode !== "plan" && this.planNoted) texts.push(m.leadPlanOver);
    this.planNoted = this.mode === "plan";
    const images: DriverPrompt["images"] = [];
    for (const b of msg.blocks) {
      if (b.type === "text") texts.push(b.text);
      else if (b.type === "image" && b.source.type === "base64") images.push({ data: b.source.data, mimeType: b.source.media_type });
      else if (b.type === "document" && b.source.type === "base64") texts.push(m.attachedAt(await this.store(b.source.data)));
    }
    return { text: [...texts, msg.text].join("\n\n"), images };
  }

  /** A PDF goes as a file: not every program takes one inside a message. */
  private async store(base64: string): Promise<string> {
    const dir = path.join(os.tmpdir(), "forge-attachments");
    await mkdir(dir, { recursive: true });
    const file = path.join(dir, `${randomUUID()}.pdf`);
    await writeFile(file, Buffer.from(base64, "base64"));
    return file;
  }

  // ---------- what the program reports

  private opened(id: string, type: "text" | "thinking") {
    if (this.texts.has(id)) return;
    this.texts.add(id);
    this.emit({ type: "stream_event", event: { type: "message_start", message: { id } } });
    this.emit({ type: "stream_event", event: { type: "content_block_start", index: 0, content_block: { type } } });
  }

  textDelta(id: string, delta: string) {
    this.opened(id, "text");
    this.emit({ type: "stream_event", event: { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: delta } } });
  }

  textEnd(id: string, text: string) {
    this.lastText = text;
    this.emit({ type: "assistant", message: { id, content: [{ type: "text", text }] } });
  }

  thinking(id: string) {
    this.opened(id, "thinking");
  }

  tool(toolUseId: string, name: string, input: Record<string, unknown>) {
    this.steps++;
    this.emit({ type: "assistant", message: { id: `tool-${toolUseId}`, content: [{ type: "tool_use", id: toolUseId, name, input }] } });
  }

  toolEnd(toolUseId: string, text: string, isError: boolean) {
    this.emit({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: toolUseId, content: text, is_error: isError }] } });
  }

  image(toolUseId: string, file: string, prompt: string) {
    void (async () => {
      // Stored first: the card asks for the image as soon as it is there.
      await this.d.image?.({ toolUseId, file, prompt, model: this.model }).catch(() => {});
      this.tool(toolUseId, "mcp__forge__generate_image", { prompt, provider: this.d.agent });
      this.toolEnd(toolUseId, tr().core.providers.imageKept(file), false);
    })();
  }

  todos(items: Array<{ content: string; status: string }>) {
    if (!items.length) return;
    const id = `todo-${randomUUID()}`;
    this.tool(id, "TodoWrite", { todos: items.map((t) => ({ ...t, activeForm: t.content })) });
    this.toolEnd(id, "", false);
  }

  context(used: number, size: number) {
    const free = Math.max(0, size - used);
    const m = tr().core.providers;
    this.usage = {
      totalTokens: used,
      maxTokens: size,
      percentage: size ? (used / size) * 100 : 0,
      categories: [
        { name: m.contextUsed, tokens: used, kind: "used" },
        { name: m.contextFree, tokens: free, kind: "free" },
      ],
      updatedAt: new Date().toISOString(),
    };
  }

  compacted() {
    this.emit({ type: "system", subtype: "compact_boundary", compact_metadata: { trigger: "auto" } });
  }

  retry(error: string) {
    this.emit({ type: "system", subtype: "api_retry", attempt: 1, max_retries: 1, retry_delay_ms: 0, error });
  }

  exit(error: Error | null) {
    this.end(error);
  }

  // ---------- questions

  async approve(req: ToolRequest): Promise<boolean> {
    const blocked = await this.sink.preToolUse(req.name, req.input, req.toolUseId).catch(() => ({ rule: "guard-error" }));
    if (blocked) return false;
    if (req.kind === "edit") {
      if (this.mode === "plan") return false;
      if (this.mode !== "default" && this.inside(req.input.file_path)) return true;
    }
    if (req.readOnly || (req.kind === "command" && readsOnly(String(req.input.command)))) return true;
    const key = req.kind === "command" ? `command:${String(req.input.command)}` : req.kind === "edit" ? "edit" : `tool:${req.name}`;
    if (this.allowed.has(key) && (req.kind !== "edit" || this.inside(req.input.file_path))) return true;
    const d = await this.sink.onApproval({ requestId: randomUUID(), toolUseId: req.toolUseId, toolName: req.name, input: req.input, title: null, description: null, reason: req.reason ?? null, suppressAlwaysAllow: false }, this.aborter.signal);
    if (d.behavior !== "allow") return false;
    if (d.scope === "session") this.allowed.add(key);
    return true;
  }

  private inside(file: unknown): boolean {
    if (typeof file !== "string" || !file) return false;
    const rel = path.relative(this.o.cwd, path.resolve(this.o.cwd, file));
    return !!rel && !rel.startsWith("..") && !path.isAbsolute(rel);
  }

  async ask(questions: DriverQuestion[]) {
    const toolUseId = `ask-${randomUUID()}`;
    const input = { questions: questions.map((q) => ({ question: q.question, header: q.header, options: q.options, multiSelect: false })) };
    this.tool(toolUseId, "AskUserQuestion", input);
    const d = await this.sink.onApproval({ requestId: randomUUID(), toolUseId, toolName: "AskUserQuestion", input, title: null, description: null, reason: null, suppressAlwaysAllow: true }, this.aborter.signal);
    const given = d.behavior === "allow" ? ((d.updatedInput?.answers ?? {}) as Record<string, unknown>) : null;
    this.toolEnd(toolUseId, given ? Object.values(given).map(String).join("\n") : "", !given);
    return given ? Object.fromEntries(questions.flatMap((q) => (given[q.question] !== undefined ? [[q.id, String(given[q.question])]] : []))) : null;
  }

  // ---------- control

  async interrupt() {
    this.stopping = true;
    this.queue.length = 0;
    this.aborter.abort();
    await this.ready.catch(() => {});
    await this.driver.interrupt();
  }

  close() {
    this.driver.kill();
    this.end(null);
  }

  kill() {
    this.driver.kill(true);
    this.end(null);
  }

  async setModel(model: string) {
    await this.ready;
    await this.driver.setModel(model);
    this.model = model;
  }

  async setEffort(effort: string | null) {
    await this.ready;
    await this.driver.setEffort(effort);
  }

  async setPermissionMode(mode: PermissionMode) {
    await this.ready;
    await this.driver.setMode(mode);
    this.mode = mode;
  }

  async contextUsage(): Promise<ContextUsage> {
    if (!this.usage) throw new Error("unknown");
    return this.usage;
  }

  async generateTitle() {
    return this.driver.title();
  }

  // ---------- only Claude Code has these; the interface does not offer them for other agents

  private unsupported(): never {
    throw new Error(tr().core.providers.onlyClaude);
  }
  async rewindFiles() {
    return { canRewind: false, error: tr().core.providers.onlyClaude, filesChanged: [], insertions: 0, deletions: 0 };
  }
  async supportedCommands() {
    return [];
  }
  async stopTask() {
    this.unsupported();
  }
  async taskOutput(): Promise<never> {
    return this.unsupported();
  }
  async toBackground() {
    return false;
  }
  async setFastMode() {
    this.unsupported();
  }
  async sideQuestion() {
    return this.unsupported();
  }
  async reloadPlugins() {
    return [];
  }
  async reconnectMcp() {}
  async setRemoteControl() {
    return null;
  }
  async rename() {}
  async initialization(): Promise<never> {
    return this.unsupported();
  }
}
