import type { BackgroundTask } from "@forge/protocol";
import type { InterruptInfo } from "../claude/runtime.js";
import type { AutoContinue } from "./auto-continue.js";
import type { ContextRecovery } from "./context-recovery.js";
import { isAuthFailure, pruneSeenUuids, type LiveSession } from "./live-session.js";
import type { PermissionModes } from "./permission-mode.js";
import type { RateLimitTracker } from "./rate-limit.js";
import type { RemoteBridge } from "./remote-bridge.js";
import type { RuntimeCatalog } from "./runtime-catalog.js";
import type { SessionCore } from "./session-core.js";
import { toolActivity } from "./task-activity.js";
import type { TurnAutomation } from "./turn-automation.js";
import type { TurnDispatch } from "./turns.js";

/** A suggestion is one short message; anything longer is not worth showing in the composer. */
const MAX_SUGGESTION = 300;
/** Thinking frames come several times a second and carry only a rough progress value. */
const THINKING_PUBLISH_MS = 1000;

export interface StreamParts {
  automation: TurnAutomation;
  remote: RemoteBridge;
  turns: TurnDispatch;
  modes: PermissionModes;
  catalog: RuntimeCatalog;
  autoContinue: AutoContinue;
  limits: RateLimitTracker;
  recovery: ContextRecovery;
}

/** Turns the CLI's message stream into timeline events and session state (status, context, background tasks). */
export class SessionStream {
  private readonly automation: TurnAutomation;
  private readonly remote: RemoteBridge;
  private readonly turns: TurnDispatch;
  private readonly modes: PermissionModes;
  private readonly catalog: RuntimeCatalog;
  private readonly autoContinue: AutoContinue;
  private readonly limits: RateLimitTracker;
  private readonly recovery: ContextRecovery;
  /** sessions whose current turn got an answer the API refused for the sign-in */
  private readonly authFailed = new WeakSet<LiveSession>();

  constructor(
    private readonly core: SessionCore,
    parts: StreamParts,
  ) {
    this.automation = parts.automation;
    this.remote = parts.remote;
    this.turns = parts.turns;
    this.modes = parts.modes;
    this.catalog = parts.catalog;
    this.autoContinue = parts.autoContinue;
    this.limits = parts.limits;
    this.recovery = parts.recovery;
  }

  handle(id: string, live: LiveSession, msg: unknown) {
    // A process that was replaced or shut down must not write into the session any more.
    if (this.core.live.get(id) !== live) return;
    const m = msg as Record<string, unknown>;
    if (m.type === "system" && m.subtype === "init") {
      if (live.agent === "claude") this.catalog.noteSystemInit(m);
      if (typeof m.permissionMode === "string") this.modes.noteStartMode(id, m.permissionMode);
      // A plugin Claude Code fetches during a headless first start may load only after a reload (2.1.335).
      if (Array.isArray(m.plugin_errors) && m.plugin_errors.length) live.pluginsMissing = true;
    }
    if (m.type === "result" && typeof m.startup_failure_reason === "string") live.startupFailure = m.startup_failure_reason;
    if (m.type === "system" && m.subtype === "status" && typeof m.permissionMode === "string") this.modes.sync(id, m.permissionMode);
    if (this.remote.handleInput(id, live, m)) return;
    if (m.type === "system" && m.subtype === "background_tasks_changed") {
      this.syncBackgroundTasks(id, live, m.tasks);
      return;
    }
    if (m.type === "system" && (m.subtype === "task_started" || m.subtype === "task_progress" || m.subtype === "task_notification")) this.trackTask(id, live, m);
    if (m.type === "system" && m.subtype === "api_retry") {
      this.noteRetry(id, live, m);
      return;
    }
    if (m.type === "system" && m.subtype === "thinking_tokens") {
      this.noteThinking(id, live, m);
      return;
    }
    if (m.type === "system" && m.subtype === "session_state_changed") {
      this.noteCliState(id, live, m.state);
      return;
    }
    this.noteAnswer(id, live, m);
    // Arrives after the turn's result. One that comes late, into the next turn, is already out of date.
    if (m.type === "prompt_suggestion") {
      const text = typeof m.suggestion === "string" ? m.suggestion.trim() : "";
      if (text && !live.turnActive && this.core.db.getSettings().promptSuggestions) {
        live.suggestion = text.slice(0, MAX_SUGGESTION);
        this.core.publish(this.core.db.getSession(id));
      }
      return;
    }
    if (m.type === "result") this.catalog.noteLoginExpiry(m.credential_expires_at);
    if ((m.type === "result" || (m.type === "system" && m.subtype === "init")) && !m.parent_tool_use_id) this.noteFastMode(id, live, m);
    // A finished background task makes the CLI start a turn on its own, without a user message.
    // A subagent in the background goes on talking after its starter's turn ended; that is not a turn.
    const turnOutput = !m.parent_tool_use_id && (m.type === "assistant" || (m.type === "stream_event" && (m.event as Record<string, unknown> | undefined)?.type === "message_start"));
    if (turnOutput && this.core.db.getSession(id)?.status === "idle") this.turns.markRunning(id, live);
    if (m.type === "assistant" && !m.parent_tool_use_id && m.error === "authentication_failed") this.authFailed.add(live);
    for (const body of live.normalizer.normalize(msg)) {
      // The CLI's text for a stopped turn changes between versions ("[ede_diagnostic] result_type=user …").
      if (body.type === "turn.result" && body.isError && live.interrupting) body.interrupted = true;
      this.core.record(id, body);
      if (body.type === "tool.use") {
        // Here and not in Db.appendEvent: the imported history of a session from outside FORGE is not FORGE's work.
        this.core.db.countStat("toolCalls");
        if (body.parentToolUseId) this.noteSubagentTool(id, live, body.parentToolUseId, toolActivity(body.name, body.input));
      } else if (body.type === "session.init") {
        this.core.publish(
          this.core.db.updateSession(id, {
            claudeSessionId: body.claudeSessionId,
            model: body.model,
            apiKeySource: body.apiKeySource,
          }),
        );
      } else if (body.type === "context.compacted") {
        this.refreshContext(id, live);
      } else if (body.type === "rate_limit") {
        // The state FORGE shows for the account is that of Claude's plan.
        if (live.agent === "claude") this.limits.note(body);
        this.autoContinue.noteRateLimit(id, body);
      } else if (body.type === "turn.result") {
        this.refreshContext(id, live);
        const wasInterrupt = live.interrupting;
        live.interrupting = false;
        live.turnActive = false;
        live.cliTurn = false;
        live.retry = null;
        live.thinkingTokens = null;
        live.thinkingBlock = 0;
        this.remote.endTurn(id, live);
        pruneSeenUuids(live.seenUuids);
        const failed = body.isError && !wasInterrupt;
        const claude = live.agent === "claude";
        const authFailed = claude && (this.authFailed.delete(live) || (body.isError && isAuthFailure(body.text ?? "")));
        if (authFailed && !wasInterrupt) this.core.emit({ event: "claude.authRequired", payload: { sessionId: id } });
        live.subagents.clear();
        // A subagent in the background may wait for an approval beyond the end of the turn.
        const open = [...live.pending.values()].at(-1)?.req;
        this.core.setStatus(id, open ? "waiting_approval" : "idle", open ? (open.title ?? open.toolName) : wasInterrupt ? "Gestoppt" : null, {
          lastError: failed ? (body.text ?? body.subtype) : null,
        });
        if (!wasInterrupt && !body.isError) this.automation.schedule(id);
        else this.automation.noteUnfinished(id);
        this.autoContinue.onTurnResult(id, body, wasInterrupt);
        // The other programs shorten a full conversation themselves.
        if (claude) this.recovery.onTurnResult(id, body, wasInterrupt);
        if (live.pluginsMissing) this.reloadMissingPlugins(live);
        else if (live.reloadPending) this.reloadWhenIdle(live);
      }
    }
  }

  /** The session's process is gone: what waited for its next turn result is void. */
  processEnded(id: string) {
    this.recovery.forget(id);
  }

  /**
   * Loads plugins, skills and MCP servers that changed while the session worked (extensionsChanged without
   * `apply`). Still busy, e.g. a background agent runs on: it stays pending for the next turn end.
   */
  reloadWhenIdle(live: LiveSession) {
    if (live.closing) return;
    live.reloadPending = false;
    void live.rt.reloadPlugins(false).then(
      (servers) => {
        if (servers === "busy") live.reloadPending = true;
        else if (live.agent === "claude") this.catalog.extensionsChanged(servers);
      },
      () => {},
    );
  }

  /**
   * Plugins that did not load at the start, e.g. fetched in the background by this first start: loaded
   * once the first turn has ended, even at the cost of the prompt cache, which is small this early.
   */
  private reloadMissingPlugins(live: LiveSession) {
    if (live.closing) return;
    live.pluginsMissing = false;
    live.reloadPending = false;
    void live.rt.reloadPlugins("idle").then(
      (servers) => {
        if (servers === "busy") live.pluginsMissing = true;
        else if (live.agent === "claude") this.catalog.extensionsChanged(servers);
      },
      () => {},
    );
  }

  /**
   * A turn stopped by someone other than FORGE (Interrupt hook). FORGE's own stop reports "user" via
   * "client" as well; `interrupting` is what tells it apart.
   */
  interrupted(id: string, live: LiveSession, info: InterruptInfo) {
    if (this.core.live.get(id) !== live || live.interrupting || live.closing) return;
    this.core.record(id, { type: "turn.interrupted", source: info.source, reason: info.reason, via: info.via });
  }

  /** A failed API request the CLI sends again: the turn is not stuck, it waits. */
  /** fast_mode_state comes with system/init and every result; a request may turn it off (no usage credits). */
  private noteFastMode(id: string, live: LiveSession, m: Record<string, unknown>) {
    const state = m.fast_mode_state;
    if (state !== "on" && state !== "off" && state !== "cooldown") return;
    const reason = typeof m.fast_mode_disabled_reason === "string" ? m.fast_mode_disabled_reason : null;
    if (live.fast?.state === state && live.fast.reason === reason) return;
    live.fast = { state, reason };
    // A result publishes the session itself when it sets the status.
    if (m.type !== "result") this.core.publish(this.core.db.getSession(id));
  }

  private noteRetry(id: string, live: LiveSession, m: Record<string, unknown>) {
    const attempt = finite(m.attempt);
    if (attempt === null) return;
    live.retry = {
      attempt,
      maxRetries: finite(m.max_retries) ?? attempt,
      retryAt: new Date(Date.now() + Math.max(0, finite(m.retry_delay_ms) ?? 0)).toISOString(),
      errorStatus: finite(m.error_status),
      error: typeof m.error === "string" ? m.error : "unknown",
    };
    // What the failed attempt had thought so far is gone with it.
    if (live.thinkingTokens !== null) live.thinkingTokens = Math.max(0, live.thinkingTokens - live.thinkingBlock) || null;
    live.thinkingBlock = 0;
    this.core.publish(this.core.db.getSession(id));
  }

  /**
   * Thinking of the running turn, summed over its blocks. A block lasts a few seconds between tool calls;
   * the sum stays visible after it, so the line does not flash up and vanish. Frames carry no
   * parent_tool_use_id: a subagent's thinking counts too, and the increments keep the sum right when
   * blocks run at the same time. Outside of a turn nothing would take the value back.
   */
  private noteThinking(id: string, live: LiveSession, m: Record<string, unknown>) {
    const total = finite(m.estimated_tokens);
    if (total === null || !live.turnActive) return;
    const delta = finite(m.estimated_tokens_delta) ?? Math.max(0, total - live.thinkingBlock);
    const started = live.thinkingBlock === 0;
    live.thinkingBlock += delta;
    live.thinkingTokens = (live.thinkingTokens ?? 0) + delta;
    const now = Date.now();
    if (!started && now - live.thinkingPublishedAt < THINKING_PUBLISH_MS) return;
    live.thinkingPublishedAt = now;
    this.core.publish(this.core.db.getSession(id));
  }

  /** An answer that arrives ends the wait for a retry; the end of a block ends the thinking, the sum stays. */
  private noteAnswer(id: string, live: LiveSession, m: Record<string, unknown>) {
    const event = m.type === "stream_event" ? (m.event as Record<string, unknown> | undefined)?.type : null;
    let changed = false;
    if (live.retry && (m.type === "assistant" || event === "message_start")) {
      live.retry = null;
      changed = true;
    }
    // Any thread's end of block: a block still running sends its next frame within a second.
    if (live.thinkingBlock > 0 && (event === "content_block_stop" || event === "message_start" || event === "message_stop")) {
      live.thinkingBlock = 0;
      changed = true;
    }
    if (changed) this.core.publish(this.core.db.getSession(id));
  }

  /**
   * The CLI's own state (CLAUDE_CODE_EMIT_SESSION_STATE_EVENTS). "running" while FORGE shows idle is a turn
   * the CLI started by itself, named about a second before its first output. With a subagent in the
   * background the CLI stays "running" after the result and names no further turn, so the check on the
   * first output in handle() stays.
   */
  private noteCliState(id: string, live: LiveSession, state: unknown) {
    const status = this.core.db.getSession(id)?.status;
    if (state === "running") {
      if (live.closing || status !== "idle") return;
      live.cliTurn = true;
      this.turns.markRunning(id, live);
    } else if (state === "idle" && live.cliTurn) {
      // Ended without a result: nothing else would take the session out of "running".
      live.cliTurn = false;
      live.turnActive = false;
      live.retry = null;
      live.thinkingTokens = null;
      live.thinkingBlock = 0;
      if (status === "running") this.core.setStatus(id, "idle");
    }
  }

  private refreshContext(id: string, live: LiveSession) {
    this.automation.track(
      live.rt.contextUsage().then((context) => {
        if (this.core.live.get(id) !== live) return;
        live.context = context;
        this.core.db.setSessionContext(id, context);
        this.core.publish(this.core.db.getSession(id));
      }),
    );
  }

  /** A subagent's tool call becomes the progress line of its task (foreground or background). */
  private noteSubagentTool(id: string, live: LiveSession, parentToolUseId: string, summary: string) {
    let changed = false;
    for (const [taskId, agent] of live.subagents) {
      if (agent.toolUseId !== parentToolUseId || agent.summary === summary) continue;
      live.subagents.set(taskId, { ...agent, summary });
      changed = true;
    }
    for (const [taskId, bg] of live.background) {
      if (bg.toolUseId !== parentToolUseId || bg.summary === summary) continue;
      live.background.set(taskId, { ...bg, summary });
      changed = true;
    }
    if (changed) this.core.publish(this.core.db.getSession(id));
  }

  /**
   * Subagents of the turn and the progress of every task. task_progress comes after each tool call
   * of a subagent; a summary in it comes from MCP tasks (a CLI with agentProgressSummaries would add
   * model-written ones). The session is published only when something visible changed.
   */
  private trackTask(id: string, live: LiveSession, m: Record<string, unknown>) {
    const taskId = typeof m.task_id === "string" ? m.task_id : null;
    if (!taskId) return;
    const s = (v: unknown) => (typeof v === "string" && v ? v : null);
    let changed = false;
    if (m.subtype === "task_started") {
      const call = live.normalizer.taskCall(m);
      const toolUseId = call.toolUseId;
      if (toolUseId) {
        live.taskToolUse.set(taskId, toolUseId);
        const bg = live.background.get(taskId);
        if (bg && bg.toolUseId !== toolUseId) {
          live.background.set(taskId, { ...bg, toolUseId });
          this.core.publish(this.core.db.getSession(id));
        }
      }
      // Backgrounded work is listed by background_tasks_changed; foreground subagents only here.
      const isAgent = m.task_type === "local_agent" || typeof m.subagent_type === "string";
      if (m.is_backgrounded === true || !isAgent || call.resumed) return;
      live.subagents.set(taskId, {
        taskId,
        toolUseId,
        description: s(m.description) ?? "Subagent",
        agentType: s(m.subagent_type),
        summary: null,
        lastTool: null,
        toolUses: 0,
        startedAt: new Date().toISOString(),
      });
      changed = true;
    } else if (m.subtype === "task_progress") {
      const usage = (m.usage ?? {}) as Record<string, unknown>;
      const summary = s(m.summary);
      const tokens = typeof usage.total_tokens === "number" ? usage.total_tokens : null;
      const agent = live.subagents.get(taskId);
      if (agent) {
        const next = {
          ...agent,
          summary: summary ?? agent.summary,
          lastTool: s(m.last_tool_name) ?? agent.lastTool,
          toolUses: typeof usage.tool_uses === "number" ? usage.tool_uses : agent.toolUses,
          tokens: tokens ?? agent.tokens ?? null,
        };
        changed = next.summary !== agent.summary || next.lastTool !== agent.lastTool || next.toolUses !== agent.toolUses || next.tokens !== agent.tokens;
        live.subagents.set(taskId, next);
      }
      const bg = live.background.get(taskId);
      if (bg && ((summary && summary !== bg.summary) || (tokens !== null && tokens !== bg.tokens))) {
        live.background.set(taskId, { ...bg, summary: summary ?? bg.summary, tokens: tokens ?? bg.tokens ?? null });
        changed = true;
      }
    } else {
      live.taskToolUse.delete(taskId);
      changed = live.subagents.delete(taskId);
    }
    if (changed) this.core.publish(this.core.db.getSession(id));
  }

  /** The CLI sends the full list on every change; start times are kept for tasks already known. */
  private syncBackgroundTasks(id: string, live: LiveSession, raw: unknown) {
    const next = new Map<string, BackgroundTask>();
    for (const t of Array.isArray(raw) ? (raw as Array<Record<string, unknown>>) : []) {
      const taskId = typeof t.task_id === "string" ? t.task_id : null;
      if (!taskId) continue;
      next.set(taskId, {
        taskId,
        description: typeof t.description === "string" && t.description ? t.description : "Hintergrundaufgabe",
        taskType: typeof t.task_type === "string" ? t.task_type : "unknown",
        toolUseId: live.taskToolUse.get(taskId) ?? null,
        startedAt: live.background.get(taskId)?.startedAt ?? new Date().toISOString(),
        summary: live.background.get(taskId)?.summary ?? null,
        tokens: live.background.get(taskId)?.tokens ?? null,
      });
    }
    live.background = next;
    this.core.publish(this.core.db.getSession(id));
  }
}

function finite(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}
