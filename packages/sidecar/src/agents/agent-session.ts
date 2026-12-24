import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { PROVIDER_NAMES, type ContextUsage, type PermissionMode, type ProviderId, type SlashCommand } from "@forge/protocol";
import { FORGE_MCP, type OutgoingMessage, type RuntimeSession, type SessionSink, type StartOptions } from "../claude/runtime.js";
import { meterKey, tokenMeters, type TokenMeter } from "../claude/token-meter.js";
import { tr } from "../i18n/index.js";
import { ANTIGRAVITY_REMOTE_URL, type AgyRemote, type AgyRemoteOptions } from "./agy-remote.js";
import type { CodexHub, HubStatus } from "./codex-hub.js";
import { CannotGoBack } from "./conversations.js";
import type { AgentDriver, BackgroundCommand, DriverHost, DriverOptions, DriverPrompt, DriverQuestion, ToolRequest, TurnEnd } from "./driver.js";
import type { ForgeMcpAccess, ForgeMcpCall, ForgeMcpResult, ForgeMcpServer } from "./forge-mcp-server.js";
import { ASK_USER, leadTools, PRESENT_PLAN } from "./lead-tools.js";
import { readsOnly } from "./read-only.js";
import type { GuardedCall } from "./remote-guard.js";
import type { ToolImage } from "./tool-images.js";

const MAX_RULES_CHARS = 128 * 1024;

/** They show themselves as the cards of AskUserQuestion and ExitPlanMode. */
const OWN_CARDS = new Set([ASK_USER, PRESENT_PLAN].map((n) => `mcp__${FORGE_MCP}__${n}`));
const IMAGE_TYPES: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif" };
const MAX_READ_IMAGE = 10 * 1024 * 1024;
/** Calls that change something, in the words of Claude Code's tools. */
const EDITS = new Set(["Write", "Edit", "MultiEdit"]);
const COMMANDS = new Set(["Bash", "PowerShell"]);

export interface AgentSessionDeps {
  agent: ProviderId;
  platform: NodeJS.Platform;
  home: string;
  driver(o: DriverOptions, host: DriverHost): AgentDriver;
  subagentEffort?: string | null;
  /** keeps an image the program made, so the chat shows it like one Claude ordered */
  image?(o: { toolUseId: string; file: string; prompt: string; model: string | null }): Promise<void>;
  /** the conversation so far as text, when the program has none to go on with; without the message about to be sent */
  history?(except: string | null): string | null;
  /** notes the files around a turn, for going back to it */
  snapshots?: { begin(uuid: string): Promise<void>; end(uuid: string): Promise<void> };
  /** a turn is over */
  worked?(): void;
  /** removes conversations made only for side questions, once the program is gone */
  discard?(conversationIds: string[]): void;
  /** where the program reaches FORGE's tools; without it the session has none */
  mcp?: Pick<ForgeMcpServer, "offer">;
  /** without it only what the program asks about is checked */
  hook?(session: AgentSession): SessionHook;
  /** Remote Control: what the phone steers the session with; without it the program has none */
  remote?: RemoteAccess;
  /** keeps the images of a tool result, so the chat can show them; says how many */
  keepImages?(toolUseId: string, images: ToolImage[]): Promise<number>;
}

/** FORGE's check in front of every call of the program, see program-hooks.ts. */
export interface SessionHook {
  /** tells the program's hook whose calls these are */
  env: Record<string, string>;
  args(): Promise<string[]>;
  release(): void;
}

/** How the phone reaches a session: Codex through a process all sessions share, Antigravity through a mode of its own. */
export interface RemoteAccess {
  hub?: CodexHub;
  /** starts the phone's mode for a conversation */
  agy?(o: Omit<AgyRemoteOptions, "guard" | "history">): AgyRemote;
  /** the session's conversation, for calls the program's hook asks about */
  register(conversationId: string, session: AgentSession): void;
  unregister(session: AgentSession): void;
}

/**
 * A session another provider's program leads. It speaks to FORGE in the messages of Claude Code's SDK,
 * so timeline, cards, policy, approvals, tests and commits work the same whoever leads.
 */
export class AgentSession implements RuntimeSession, DriverHost {
  get agent(): ProviderId {
    return this.d.agent;
  }

  private driver: AgentDriver;
  private readonly options: DriverOptions;
  private readonly ready: Promise<void>;
  private readonly queue: OutgoingMessage[] = [];
  private mode: PermissionMode;
  private model: string | null;
  private busy = false;
  private closed = false;
  private stopping = false;
  /** counts the stops: what was sent before one does not run after it */
  private stops = 0;
  /** a message left the queue and its turn is not over */
  private turning = false;
  private planNoted = false;
  private lastText = "";
  private steps = 0;
  private usage: ContextUsage | null = null;
  private readonly meter: TokenMeter;
  private readonly meterKey = meterKey("session");
  /** texts already begun, so their first piece opens the block */
  private readonly texts = new Set<string>();
  /** what the user allowed for the rest of the session */
  private readonly allowed = new Set<string>();
  private aborter = new AbortController();
  private access: (ForgeMcpAccess & { release(): void }) | null = null;
  /** what FORGE's tools gave back; the program may pass on less of it */
  private readonly results = new Map<string, { text: string; images: ToolImage[]; isError: boolean }>();
  /** calls shown elsewhere */
  private readonly hidden = new Set<string>();
  /** files whose content is shown as an image once the call is done */
  private readonly imageReads = new Map<string, string>();
  /** commands that went on after their turn, by the call that started them */
  private readonly leftRunning = new Map<string, string>();
  /** results still being written; the turn ends after them */
  private readonly writing = new Set<Promise<void>>();
  /** the user accepted the plan: the same turn goes on with doing it */
  private planAccepted = false;
  /** read once before the first message: the conversation the program does not know */
  private replay: string | null = null;
  private instructions = "";
  /** servers or skills changed, and the program only notices when it starts */
  private stale = false;
  /** it had a turn, so its program has stored it */
  private spoken: boolean;
  private remoteOn = false;
  /** the phone has the conversation; the program FORGE talks to is gone meanwhile */
  private parked: AgyRemote | null = null;
  /** a turn the phone started: since when, and the message FORGE filed it under */
  private outside: { startedAt: number; uuid: string } | null = null;
  private readonly hook: SessionHook | null;
  /** the program took FORGE's hook when it started */
  private hooked = false;
  /** calls FORGE was asked about, by the hook or by the program itself */
  private readonly checked = new Set<string>();
  /** changing calls that run, to see at their end whether FORGE was asked */
  private readonly unchecked = new Map<string, string>();
  /** calls the hook showed that the user has to allow; the program has to ask about them next */
  private readonly toAsk = new Set<string>();
  private toldUnasked = false;
  /** said once: the program did something without asking; the user may go on after that */
  private breach: string | null = null;
  private breached = false;
  /** the files as they were before this turn; nothing changes them until they are noted */
  private noted: Promise<void> = Promise.resolve();

  constructor(
    private readonly d: AgentSessionDeps,
    private readonly o: StartOptions,
    private readonly sink: SessionSink,
  ) {
    this.meter = tokenMeters[d.agent];
    this.mode = o.permissionMode;
    this.model = o.model;
    this.spoken = !!o.resume;
    if (o.firstMessage) {
      this.queue.push(o.firstMessage);
      this.busy = true;
    }
    this.hook = d.hook?.(this) ?? null;
    this.options = { program: o.claudePath, cwd: o.cwd, env: { ...o.env, ...this.hook?.env }, ...(this.hook ? { hookArgs: () => this.hang() } : {}), home: d.home, platform: d.platform, model: o.model, effort: o.effort, subagentEffort: d.subagentEffort ?? null, mode: o.permissionMode, fast: o.fastMode === true, resume: o.resume };
    this.driver = this.newDriver();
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

  /** Without the hook the program still asks before it changes something, so the session runs; the user is told. */
  private async hang(): Promise<string[]> {
    try {
      const args = await this.hook!.args();
      this.hooked = true;
      return args;
    } catch {
      this.hooked = false;
      // After the start of the conversation: the chat shows nothing before it.
      void this.ready.then(() => this.notice(tr().core.providers.hookMissing(PROVIDER_NAMES[this.d.agent])), () => {});
      return [];
    }
  }

  private notice(content: string) {
    this.emit({ type: "system", subtype: "informational", level: "warning", content });
  }

  /** A replaced program may still say something, above all that it is gone; only the current one ends the session. */
  private newDriver(): AgentDriver {
    let mine: AgentDriver | null = null;
    const host = new Proxy(this as DriverHost, {
      get: (target, key) => {
        const value = Reflect.get(target, key) as unknown;
        if (typeof value !== "function") return value;
        return (...args: unknown[]) => (key === "exit" && mine && (mine !== this.driver || this.parked) ? undefined : (value as (...a: unknown[]) => unknown).apply(target, args));
      },
    });
    mine = this.d.driver(this.options, host);
    return mine;
  }

  /** Starts the program again on the same conversation: some read servers and skills only then. */
  private async restart() {
    this.stale = false;
    const old = this.driver;
    const before = this.options.resume;
    // A conversation without a turn is stored nowhere, so there is nothing to go on with.
    if (!this.spoken) this.options.resume = null;
    this.options.hub = this.inHub() ? (this.d.remote?.hub ?? null) : null;
    this.driver = this.newDriver();
    old.kill();
    const { conversationId } = await this.driver.open({ mcp: this.access, instructions: this.instructions, before: null });
    this.options.resume = conversationId;
    if (conversationId !== before) this.announce(conversationId);
    this.d.remote?.register(conversationId, this);
  }

  private announce(conversationId: string) {
    this.emit({ type: "system", subtype: "init", session_id: conversationId, model: this.model ?? "", permissionMode: this.mode, cwd: this.o.cwd, tools: [], claude_code_version: null, apiKeySource: null });
  }

  private async open() {
    const m = tr().core.providers;
    const tools = this.d.mcp ? [...(this.o.tools ?? []), ...(this.o.denyPrompts ? [] : leadTools({ ask: (q) => this.ask(q), planning: () => this.mode === "plan", plan: (p) => this.present(p) }))] : [];
    if (this.d.mcp && tools.length) this.access = await this.d.mcp.offer(tools, (c) => this.callTool(c));
    if (this.closed) return this.release();
    const has = (...p: string[]) => existsSync(path.join(this.o.cwd, ...p));
    // Programs that do not know CLAUDE.md get it told, as Claude Code does with it.
    const rules = this.driver.readsClaudeMd || has("AGENTS.md") ? "" : await readFile(path.join(this.o.cwd, "CLAUDE.md"), "utf8").catch(() => "");
    const instructions = [m.leadNote(!tools.length && has(".forge", "knowledge")), rules.trim() && m.leadRules(rules.trim().slice(0, MAX_RULES_CHARS)), this.o.context, tools.length && !this.o.denyPrompts ? m.leadToolsNote : ""].filter(Boolean).join("\n\n");
    this.instructions = instructions;
    const { conversationId, model } = await this.connect(instructions);
    this.options.resume = conversationId;
    this.model = model ?? this.model;
    this.d.remote?.register(conversationId, this);
    this.announce(conversationId);
  }

  private async connect(instructions: string) {
    const extras = { mcp: this.access, instructions, before: this.o.resumeAt ?? null };
    try {
      if (!this.options.resume) this.replay = this.d.history?.(this.o.firstMessage?.uuid ?? null) ?? null;
      return await this.driver.open(extras);
    } catch (e) {
      if (!(e instanceof CannotGoBack)) throw e;
      // Anew, with the chat up to that point as text.
      this.options.resume = null;
      this.replay = this.d.history?.(this.o.firstMessage?.uuid ?? null) ?? null;
      return this.driver.open({ ...extras, before: null });
    }
  }

  private emit(m: Record<string, unknown>) {
    if (!this.closed) this.sink.onMessage(m);
  }

  private end(error: Error | null) {
    if (this.closed) return;
    this.closed = true;
    this.meter.forget(this.meterKey);
    this.aborter.abort();
    this.release();
    this.d.remote?.unregister(this);
    this.hook?.release();
    this.parked?.kill();
    const left = this.driver?.leftovers?.() ?? [];
    if (left.length) this.d.discard?.([...left]);
    this.sink.onEnd(error);
  }

  private release() {
    this.access?.release();
    this.access = null;
  }

  // ---------- turns

  sendMessage(msg: OutgoingMessage) {
    if (!this.busy) {
      this.queue.push(msg);
      void this.ready.then(() => this.work(), () => {});
      return;
    }
    // Sent while it works: into the running turn where the program can, else right after it.
    const { stops } = this;
    void this.ready.then(async () => {
      if (this.parked || !(await this.driver.steer(await this.promptOf(msg)))) {
        if (stops !== this.stops) return;
        this.queue.push(msg);
        void this.work();
      }
    }, () => {});
  }

  private working = false;
  private async work() {
    // A turn from the phone goes first; its end calls again.
    if (this.working || this.outside) return;
    this.working = true;
    try {
      for (let msg = this.queue.shift(); msg && !this.closed && !this.outside; msg = this.queue.shift()) await this.turn(msg);
    } finally {
      this.working = false;
    }
    await this.settle();
  }

  // ---------- Remote Control

  /**
   * Only once ChatGPT took the computer. Then it stays, also after Remote Control was switched off: the shared
   * process holds the conversation until its last session is gone, and no other could go on with it.
   */
  private inHub(): boolean {
    return !!this.options.hub || (this.remoteOn && this.d.remote?.hub?.status.state === "connected");
  }

  /** Changes of the program behind the session, one after the other: a message must not meet one half way. */
  private lane: Promise<unknown> = Promise.resolve();
  private exclusive<T>(job: () => Promise<T>): Promise<T> {
    const next = this.lane.then(job, job);
    this.lane = next.catch(() => {});
    return next;
  }

  /** While nothing runs: moves the session to where the phone finds it, or back. */
  private settle(): Promise<void> {
    return this.exclusive(async () => {
      if (this.closed || this.busy || !this.d.remote) return;
      // A new process would end what runs in the background; it moves once that is over.
      if (this.d.remote.hub && this.inHub() !== !!this.options.hub) await (this.leftRunning.size ? undefined : this.restart());
      else if (this.d.remote.agy && this.remoteOn && !this.parked && this.spoken && this.options.resume) this.park(this.options.resume);
      else if (!this.remoteOn) await this.wake();
    }).catch((e: unknown) => this.end(e instanceof Error ? e : new Error(String(e))));
  }

  private park(conversationId: string) {
    const phone = this.d.remote!.agy!({
      options: this.options,
      conversationId,
      mcp: this.access,
      instructions: this.instructions,
      host: this,
      check: (call, toolUseId) => this.guard(call, toolUseId),
      onStatus: (state, message) => this.parked === phone && this.bridge(state, message),
    });
    this.parked = phone;
    this.driver.kill();
    void phone.start().catch((e: unknown) => this.bridge("error", e instanceof Error ? e.message : String(e)));
  }

  /** Starts the program FORGE talks to again when the phone had the conversation; only inside `exclusive`. */
  private async wake() {
    const phone = this.parked;
    if (!phone) return;
    await phone.stop();
    this.parked = null;
    if (!this.closed) await this.restart();
  }

  /** The shared connection to ChatGPT changed. */
  hubChanged({ state, message }: HubStatus) {
    if (!this.remoteOn || this.closed) return;
    this.bridge(state, message);
    if (state === "connected") void this.ready.then(() => this.settle(), () => {});
  }

  private bridge(state: "connecting" | "connected" | "error", message?: string | null) {
    this.emit({ type: "system", subtype: "bridge_state", state: state === "connecting" ? "reconnecting" : state, ...(message ? { error: message } : {}) });
  }

  /** FORGE's blocklist for a call the program did not have to ask about, whoever ordered it. */
  async guard(call: GuardedCall, toolUseId: string): Promise<string | null> {
    this.checked.add(toolUseId);
    // Checked and asked about when they arrive.
    if (call.name.startsWith(`mcp__${FORGE_MCP}__`)) return null;
    await this.noted;
    const blocked = await this.sink.preToolUse(call.name, call.input, toolUseId).catch(() => ({ message: tr().core.sessions.guardError }));
    if (blocked) return blocked.message;
    const edit = EDITS.has(call.name);
    if (this.mode === "plan" && edit) return tr().core.providers.planNoEdits;
    // From the phone the program asks there.
    const command = COMMANDS.has(call.name) && this.driver.asksEveryCommand;
    if (!this.parked && this.mode !== "bypassPermissions" && (edit || command) && !this.settled({ kind: edit ? "edit" : "command", name: call.name, input: call.input })) this.toAsk.add(toolUseId);
    return null;
  }

  outsideMessage(uuid: string, words: string) {
    if (this.closed) return;
    if (!this.busy) {
      this.busy = true;
      this.outside = { startedAt: Date.now(), uuid };
      this.begin();
      this.noted = this.d.snapshots?.begin(uuid) ?? Promise.resolve();
      this.emit({ type: "command_lifecycle", state: "started", command_uuid: uuid });
    }
    this.emit({ type: "user", isReplay: true, uuid, message: { role: "user", content: words } });
  }

  outsideEnd(end: TurnEnd) {
    const turn = this.outside;
    if (!turn) return;
    void this.finish(end, turn.startedAt, turn.uuid).then(() => {
      this.outside = null;
      return this.work();
    });
  }

  private begin() {
    this.spoken = true;
    this.stopping = false;
    this.aborter = new AbortController();
    this.lastText = "";
    this.steps = 0;
    this.meter.resume(this.writer());
  }

  /** in the token meter: the session, or one of its subagents */
  private writer(parent = "") {
    return `${this.meterKey}:${parent}`;
  }

  private async turn(msg: OutgoingMessage) {
    this.busy = true;
    this.turning = true;
    const { stops } = this;
    const stopped = (): TurnEnd | null => (stops === this.stops ? null : { ok: false, interrupted: true });
    try {
      // Coming back from the phone starts the program anew anyway.
      await this.exclusive(async () => (this.parked ? this.wake() : this.stale ? this.restart() : undefined));
    } catch (e) {
      return this.end(e instanceof Error ? e : new Error(String(e)));
    }
    this.begin();
    const startedAt = Date.now();
    // Stopped while its program was starting again.
    if (stopped()) return this.finish(stopped()!, startedAt, msg.uuid);
    // Names the turn for the chat before its first word; needed for one that waited behind another.
    this.emit({ type: "stream_event", event: { type: "message_start", message: { id: `turn-${randomUUID()}` } } });
    const prompt = await this.promptOf(msg);
    this.planAccepted = false;
    this.noted = this.d.snapshots?.begin(msg.uuid) ?? Promise.resolve();
    let end = stopped() ?? (/^\/compact(?:\s|$)/.test(msg.text) ? await this.driver.compact() : await this.driver.prompt(prompt));
    // Like Claude Code after an accepted plan: it goes on by itself, with the rights it has now.
    while (end.ok && this.planAccepted && !this.stopping && !this.closed) {
      this.planAccepted = false;
      const first = end.usage;
      end = await this.driver.prompt({ text: tr().core.providers.planGo, images: [] });
      this.planNoted = false;
      if (first && end.usage) {
        const u = end.usage;
        end = { ...end, usage: { inputTokens: first.inputTokens + u.inputTokens, outputTokens: first.outputTokens + u.outputTokens, cacheReadTokens: first.cacheReadTokens + u.cacheReadTokens, cacheWriteTokens: first.cacheWriteTokens + u.cacheWriteTokens } };
      }
    }
    await this.finish(end, startedAt, msg.uuid);
  }

  private async finish(end: TurnEnd, startedAt: number, uuid: string) {
    await Promise.all(this.writing);
    if (uuid) void this.d.snapshots?.end(uuid);
    this.busy = false;
    this.turning = false;
    if (this.breach) end = { ...end, ok: false, interrupted: false, error: this.breach };
    this.breach = null;
    this.checked.clear();
    this.toAsk.clear();
    this.unchecked.clear();
    this.meter.finish(this.writer(), end.usage?.outputTokens ?? null);
    this.meter.forget(this.meterKey);
    this.d.worked?.();
    this.texts.clear();
    this.results.clear();
    this.hidden.clear();
    this.imageReads.clear();
    if (this.closed) return;
    const failed = !end.ok;
    // Without a time: FORGE asks the provider for it (AutoContinue).
    if (end.limit) this.emit({ type: "rate_limit_event", rate_limit_info: { status: "rejected" } });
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
    if (this.replay) texts.push(this.replay);
    this.replay = null;
    if (this.mode === "plan" && !this.planNoted) texts.push(m.leadPlanNote(!!this.access && !this.o.denyPrompts));
    if (this.mode !== "plan" && this.planNoted) texts.push(m.leadPlanOver);
    this.planNoted = this.mode === "plan";
    const images: DriverPrompt["images"] = [];
    for (const b of msg.blocks) {
      if (b.type === "text") texts.push(b.text);
      else if (b.type === "image" && b.source.type === "base64") images.push({ data: b.source.data, mimeType: b.source.media_type });
      else if (b.type === "document" && b.source.type === "base64") texts.push(m.attachedAt(await this.store(b.source.data)));
    }
    // The chat shows the images of a message again later.
    if (images.length) await this.d.keepImages?.(messageImages(msg.uuid), images).catch(() => 0);
    return { text: msg.text, notes: texts, images, uuid: msg.uuid };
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
    this.meter.wrote(this.writer(), delta.length);
    this.emit({ type: "stream_event", event: { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: delta } } });
  }

  textEnd(id: string, text: string, parent?: string) {
    if (!parent) this.lastText = text;
    // A subagent's text comes whole.
    else this.meter.wrote(this.writer(parent), text.length);
    this.emit({ type: "assistant", ...within(parent), message: { id, content: [{ type: "text", text }] } });
  }

  thinking(id: string, delta = "") {
    this.opened(id, "thinking");
    this.meter.wrote(this.writer(), delta.length);
  }

  output(tokens: number, parent?: string) {
    this.meter.settle(this.writer(parent), tokens);
  }

  tool(toolUseId: string, name: string, input: Record<string, unknown>, parent?: string) {
    if (!parent) this.steps++;
    this.meter.wrote(this.writer(parent), JSON.stringify(input).length);
    if (name === "Agent") this.meter.resume(this.writer(toolUseId));
    if (OWN_CARDS.has(name)) return void this.hidden.add(toolUseId);
    if (EDITS.has(name) || COMMANDS.has(name)) this.unchecked.set(toolUseId, COMMANDS.has(name) ? String(input.command) : "");
    if (name === "Read" && IMAGE_TYPES[path.extname(String(input.file_path)).toLowerCase()]) this.imageReads.set(toolUseId, path.resolve(this.o.cwd, String(input.file_path)));
    this.emit({ type: "assistant", ...within(parent), message: { id: `tool-${toolUseId}`, content: [{ type: "tool_use", id: toolUseId, name, input }] } });
  }

  toolEnd(toolUseId: string, text: string, isError: boolean, images: ToolImage[] = [], parent?: string) {
    this.meter.resume(this.writer(parent));
    if (this.hidden.has(toolUseId)) return;
    this.verify(toolUseId, isError);
    const own = this.results.get(toolUseId);
    const file = isError ? undefined : this.imageReads.get(toolUseId);
    const shown = own?.images.length ? own.images : images;
    const result = (count: number) =>
      this.emit({
        type: "user",
        ...within(parent),
        message: {
          content: [
            { type: "tool_result", tool_use_id: toolUseId, content: count ? [{ type: "text", text: own?.text ?? text }, ...Array.from({ length: count }, () => ({ type: "image" }))] : (own?.text ?? text), is_error: own?.isError ?? isError },
          ],
        },
      });
    if (!this.d.keepImages || (!shown.length && !file)) return result(0);
    // Kept first: the card asks for them as soon as the result is there.
    const job = (async () => this.d.keepImages!(toolUseId, shown.length ? shown : await imageFile(file!)))()
      .catch(() => 0)
      .then(result)
      .finally(() => this.writing.delete(job));
    this.writing.add(job);
  }

  /**
   * Everything FORGE promises about these sessions rests on the program asking before it changes something, and
   * the programs update themselves. Should one stop asking, its first such call ends the turn, with the reason.
   */
  private verify(toolUseId: string, isError: boolean) {
    const command = this.unchecked.get(toolUseId);
    this.unchecked.delete(toolUseId);
    if (command !== undefined && !isError && this.toAsk.has(toolUseId) && !this.toldUnasked) {
      // The blocklist has seen it. A rule the user saved in the program can be the reason, or an update of it.
      this.toldUnasked = true;
      this.notice(tr().core.providers.notAsked(PROVIDER_NAMES[this.d.agent], command));
    }
    // One card per file of a patch: they share the id of their call.
    if (command === undefined || isError || this.breached || this.checked.has(toolUseId) || this.checked.has(toolUseId.replace(/-\d+$/, ""))) return;
    // Without the hook a program may run what only reads unasked, by a list of its own.
    if (command && (!this.hooked || readsOnly(command))) return;
    this.breached = true;
    this.breach = tr().core.providers.ranUnasked(PROVIDER_NAMES[this.d.agent], command);
    void this.driver.interrupt().catch(() => {});
  }

  background(commands: BackgroundCommand[]) {
    for (const { id, command } of commands) {
      this.leftRunning.set(id, command);
      this.emit({ type: "system", subtype: "task_started", task_id: id, tool_use_id: id, description: command, task_type: "local_bash", is_backgrounded: true });
      this.toolEnd(id, tr().core.providers.inBackground, false);
    }
    this.listBackground();
  }

  backgroundEnd(id: string, status: "completed" | "failed" | "stopped", durationMs: number | null) {
    if (!this.leftRunning.delete(id)) return;
    this.emit({ type: "system", subtype: "task_notification", task_id: id, tool_use_id: id, status, ...(durationMs !== null ? { duration_ms: durationMs } : {}) });
    this.listBackground();
    void this.ready.then(() => this.settle(), () => {});
  }

  private listBackground() {
    this.emit({ type: "system", subtype: "background_tasks_changed", tasks: [...this.leftRunning].map(([task_id, description]) => ({ task_id, description, task_type: "local_bash" })) });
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

  compacted(trigger: "manual" | "auto" = "auto") {
    this.emit({ type: "system", subtype: "compact_boundary", compact_metadata: { trigger } });
  }

  retry(error: string) {
    this.emit({ type: "system", subtype: "api_retry", attempt: 1, max_retries: 1, retry_delay_ms: 0, error });
  }

  exit(error: Error | null) {
    this.end(error);
  }

  // ---------- questions

  async approve(req: ToolRequest): Promise<boolean> {
    const { ok, why } = await this.decide(req);
    // The program only learns "refused" from its own question; the reason keeps it from trying again another way.
    if (!ok && why && !this.stopping && !req.signal?.aborted) void this.driver.steer({ text: tr().core.providers.refusedBecause(req.name, why), images: [] }).catch(() => false);
    return ok;
  }

  private async decide(req: ToolRequest): Promise<{ ok: boolean; why?: string }> {
    this.checked.add(req.toolUseId);
    this.toAsk.delete(req.toolUseId);
    const m = tr().core.providers;
    const yes = { ok: true };
    await this.noted;
    const blocked = await this.sink.preToolUse(req.name, req.input, req.toolUseId).catch(() => ({ rule: "guard-error", message: tr().core.sessions.guardError }));
    if (blocked) return { ok: false, why: blocked.message };
    if (req.kind === "edit" && this.mode === "plan") return { ok: false, why: m.planNoEdits };
    if (this.settled(req)) return yes;
    if (this.o.denyPrompts && this.mode !== "bypassPermissions") return { ok: false, why: m.nobodyAsked };
    const signal = req.signal ? AbortSignal.any([req.signal, this.aborter.signal]) : this.aborter.signal;
    const d = await this.sink.onApproval({ requestId: randomUUID(), toolUseId: req.toolUseId, toolName: req.name, input: req.input, title: null, description: null, reason: req.reason ?? null, suppressAlwaysAllow: false }, signal);
    if (d.behavior !== "allow") return { ok: false, why: d.message };
    if (d.scope === "session") this.allowed.add(allowKey(req));
    return yes;
  }

  /** Allowed without a question: by the mode, by what it is, or by what the user said before. */
  private settled(req: Pick<ToolRequest, "kind" | "name" | "input" | "readOnly">): boolean {
    if (req.readOnly || (req.kind === "command" && readsOnly(String(req.input.command)))) return true;
    const inside = req.kind !== "edit" || this.inside(req.input.file_path);
    return inside && ((req.kind === "edit" && this.mode !== "default") || this.allowed.has(allowKey(req)));
  }

  /** One of FORGE's own tools: checked and asked about here, whatever the program thinks of it. */
  private async callTool({ tool, args, callId, signal }: ForgeMcpCall): Promise<ForgeMcpResult> {
    const name = `mcp__${FORGE_MCP}__${tool.name}`;
    const toolUseId = callId ?? this.driver.callIdOf?.(name, args) ?? `forge-${randomUUID()}`;
    const done = (r: { text: string; images: ToolImage[]; isError: boolean }): ForgeMcpResult => {
      this.results.set(toolUseId, r);
      return { out: { text: r.text, images: r.images }, isError: r.isError };
    };
    const { ok, why } = await this.decide({ toolUseId, kind: "other", name, input: args, readOnly: tool.autoAllow });
    if (!ok) return done({ text: why || tr().core.sessions.deniedByUser, images: [], isError: true });
    try {
      const out = await tool.run(args, { toolUseId, signal: AbortSignal.any([signal, this.aborter.signal]) });
      return done(typeof out === "string" ? { text: out, images: [], isError: false } : { text: out.text, images: out.images ?? [], isError: false });
    } catch (e) {
      return done({ text: tr().core.claude.toolError(e instanceof Error ? e.message : String(e)), images: [], isError: true });
    }
  }

  private async present(plan: string): Promise<string> {
    const m = tr().core.providers;
    const toolUseId = `plan-${randomUUID()}`;
    this.tool(toolUseId, "ExitPlanMode", { plan });
    const d = await this.sink.onApproval({ requestId: randomUUID(), toolUseId, toolName: "ExitPlanMode", input: { plan }, title: null, description: null, reason: null, suppressAlwaysAllow: true }, this.aborter.signal);
    this.toolEnd(toolUseId, d.behavior === "allow" ? "" : d.message, d.behavior !== "allow");
    if (d.behavior !== "allow") return m.planRejected(d.message);
    await this.setPermissionMode(d.mode ?? "default");
    this.planAccepted = true;
    return m.planAccepted;
  }

  async elicit(q: Parameters<DriverHost["elicit"]>[0]): ReturnType<DriverHost["elicit"]> {
    if (!this.sink.onElicitation || this.o.denyPrompts) return { action: "decline" };
    const r = await this.sink.onElicitation({ serverName: q.serverName, message: q.message, mode: q.mode, ...(q.url ? { url: q.url } : {}), ...(q.schema ? { requestedSchema: q.schema } : {}) }, this.aborter.signal);
    return { action: r.action, ...(r.content ? { content: r.content } : {}) };
  }

  private inside(file: unknown): boolean {
    if (typeof file !== "string" || !file) return false;
    const rel = path.relative(this.o.cwd, path.resolve(this.o.cwd, file));
    return !!rel && !rel.startsWith("..") && !path.isAbsolute(rel);
  }

  async ask(questions: Array<DriverQuestion & { multiSelect?: boolean }>) {
    const toolUseId = `ask-${randomUUID()}`;
    const input = { questions: questions.map((q) => ({ question: q.question, header: q.header, options: q.options, multiSelect: q.multiSelect === true })) };
    this.tool(toolUseId, "AskUserQuestion", input);
    const d = await this.sink.onApproval({ requestId: randomUUID(), toolUseId, toolName: "AskUserQuestion", input, title: null, description: null, reason: null, suppressAlwaysAllow: true }, this.aborter.signal);
    const given = d.behavior === "allow" ? ((d.updatedInput?.answers ?? {}) as Record<string, unknown>) : null;
    this.toolEnd(toolUseId, given ? Object.values(given).map(String).join("\n") : "", !given);
    return given ? Object.fromEntries(questions.flatMap((q) => (given[q.question] !== undefined ? [[q.id, String(given[q.question])]] : []))) : null;
  }

  // ---------- control

  async interrupt() {
    this.stopping = true;
    this.stops++;
    const waiting = this.queue.splice(0).length > 0;
    this.aborter.abort();
    if (!this.turning && !this.outside) {
      // The program is still starting, or the message had not left yet: nothing runs that could report its end.
      if (waiting || this.busy) await this.finish({ ok: false, interrupted: true }, Date.now(), "");
      return;
    }
    await this.ready.catch(() => {});
    // Antigravity's own mode takes no "stop" from outside: ending it is the way.
    if (this.parked) return this.exclusive(() => this.wake()).then(() => this.settle());
    await this.driver.interrupt();
  }

  close() {
    this.parked?.kill();
    this.driver.kill();
    this.end(null);
  }

  kill() {
    this.parked?.kill(true);
    this.driver.kill(true);
    this.end(null);
  }

  async setModel(model: string) {
    await this.apply(() => this.driver.setModel(model));
    this.model = model;
  }

  async setEffort(effort: string | null) {
    await this.apply(() => this.driver.setEffort(effort));
  }

  async setPermissionMode(mode: PermissionMode) {
    await this.apply(() => this.driver.setMode(mode));
    this.mode = mode;
  }

  /** A change of the session; the phone's mode starts again with it. */
  private async apply<T>(job: () => Promise<T>): Promise<T> {
    await this.ready;
    if (this.outside && this.parked) throw new Error(tr().core.providers.waitsForTurn(PROVIDER_NAMES[this.d.agent]));
    if (!this.parked) {
      await this.lane;
      if (!this.parked) return job();
    }
    try {
      return await this.exclusive(async () => {
        await this.wake();
        return job();
      });
    } finally {
      void this.settle();
    }
  }

  async contextUsage(): Promise<ContextUsage> {
    if (!this.usage) throw new Error("unknown");
    return this.usage;
  }

  async generateTitle(description: string) {
    await this.ready;
    return this.driver.title() ?? (await this.apply(() => this.driver.side(tr().core.providers.titlePrompt(description))));
  }

  async sideQuestion(question: string, signal?: AbortSignal) {
    return this.apply(() => this.driver.side(tr().core.providers.sideNote(question), signal));
  }

  async supportedCommands(): Promise<SlashCommand[]> {
    await this.ready;
    return this.driver.commands();
  }

  async setFastMode(on: boolean) {
    await this.ready;
    if (!(await this.driver.setFast(on)) && on) throw new Error(tr().core.providers.noFastMode);
  }

  /** Servers and skills of the program's own; FORGE's tools stay as they are. */
  async reloadPlugins(apply: boolean | "idle") {
    if (this.busy && apply !== true) return "busy" as const;
    await this.ready;
    // Parked it starts anew before the next message anyway.
    if (this.parked || !(await this.driver.reload())) this.stale = !this.parked;
    return [];
  }

  async reconnectMcp() {
    await this.reloadPlugins(true);
  }

  async stopTask(taskId: string) {
    if (!this.driver.stopTask) this.unsupported();
    await this.driver.stopTask(taskId);
  }

  async taskOutput(taskId: string) {
    if (!this.driver.taskOutput) this.unsupported();
    return this.driver.taskOutput(taskId);
  }

  async rename(title: string, conversationId: string | null) {
    await this.ready;
    if (this.parked || (conversationId && conversationId !== this.options.resume)) return;
    await this.driver.rename?.(title);
  }

  // ---------- only Claude Code has these; files go back through TurnSnapshots

  private unsupported(): never {
    throw new Error(tr().core.providers.onlyClaude);
  }
  async rewindFiles() {
    return { canRewind: false, error: tr().core.providers.onlyClaude, filesChanged: [], insertions: 0, deletions: 0 };
  }
  async toBackground() {
    return false;
  }
  /** The state comes as a message of its own, like Claude Code's. */
  async setRemoteControl(on: boolean): Promise<string | null> {
    if (!this.d.remote) throw new Error(tr().core.providers.onlyClaude);
    this.remoteOn = on;
    await this.ready;
    if (on && this.d.remote.hub) {
      await this.d.remote.hub.enable();
      const { state, message } = this.d.remote.hub.status;
      this.bridge(state, message);
    }
    await this.settle();
    return on && this.d.remote.agy ? ANTIGRAVITY_REMOTE_URL : null;
  }
  async initialization(): Promise<never> {
    return this.unsupported();
  }
}

/** What "for this session" covers: this very command, all edits inside the folder, or this tool. */
const allowKey = (req: Pick<ToolRequest, "kind" | "name" | "input">) => (req.kind === "command" ? `command:${String(req.input.command)}` : req.kind === "edit" ? "edit" : `tool:${req.name}`);

async function imageFile(file: string): Promise<ToolImage[]> {
  if ((await stat(file)).size > MAX_READ_IMAGE) return [];
  return [{ data: (await readFile(file)).toString("base64"), mimeType: IMAGE_TYPES[path.extname(file).toLowerCase()]! }];
}

/** The key under which the images of a user's message are kept. */
export const messageImages = (uuid: string) => `message:${uuid}`;

/** Marks a step of a subagent the way Claude Code's SDK does. */
const within = (parent: string | undefined) => (parent ? { parent_tool_use_id: parent } : {});
