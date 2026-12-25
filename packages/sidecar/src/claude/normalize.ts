import type { ModelTokens, SessionEventBody } from "@forge/protocol";
import { tr } from "../i18n/index.js";

const MAX_TOOL_RESULT = 20_000;
const MAX_NOTICE = 2_000;
/** messages kept for `supersedes`; a retraction names messages of the running turn */
const MAX_EMITTED = 400;
/** per string field of a tool input; a Write of a large file would otherwise land in the DB in full */
export const MAX_INPUT_STRING = 20_000;

/** Shortens long string fields (also nested, e.g. MultiEdit edits) of a tool input for storing. */
export function truncateInput(input: Record<string, unknown>, max = MAX_INPUT_STRING): { input: Record<string, unknown>; truncated: boolean } {
  let truncated = false;
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") {
      if (v.length <= max) return v;
      truncated = true;
      return v.slice(0, max) + tr().core.claude.truncationMark;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  const out = walk(input) as Record<string, unknown>;
  return { input: truncated ? out : input, truncated };
}

/**
 * Converts raw Claude Code stream messages (SDK `SDKMessage` / CLI stream-json lines)
 * into FORGE session events. Deliberately typed loosely: the wire format grows with
 * every CLI release and unknown messages must be ignored, not crash the session.
 */
export class Normalizer {
  private currentMessageId: string | null = null;
  /** text block indices seen via stream events, per API message, in order */
  private streamedTextIdx = new Map<string, number[]>();
  private finalTextCount = new Map<string, number>();
  private thinkingSeen = new Set<string>();
  /** taskId -> description of tasks Claude moved to the background */
  private backgroundTasks = new Map<string, string>();
  /** SDK message uuid -> what the message put into the timeline, so a later message can take it back */
  private emitted = new Map<string, { texts: string[]; toolUseIds: string[] }>();
  /** calls of the running turn shown as not checked by auto mode; the result lists them again */
  private uncheckedShown = new Set<string>();

  /**
   * `agentCalls`: subagent task id -> the Agent call that first started it. A new process of a session gets
   * those of the earlier ones (startedAgents), or a subagent resumed from there would lose its steps.
   */
  constructor(private readonly agentCalls = new Map<string, string>()) {}

  /**
   * The call a task belongs to. SendMessage resumes a finished subagent as a task with the same id,
   * started by the SendMessage call; its steps still name the first Agent call, so the task stays with it.
   */
  taskCall(m: Record<string, unknown>): { toolUseId: string | null; resumed: boolean } {
    const taskId = str(m.task_id);
    const toolUseId = str(m.tool_use_id);
    if (!taskId) return { toolUseId, resumed: false };
    const first = this.agentCalls.get(taskId);
    if (first) return { toolUseId: first, resumed: m.subtype === "task_started" && toolUseId !== first };
    if (m.subtype === "task_started" && toolUseId && (m.task_type === "local_agent" || typeof m.subagent_type === "string")) this.agentCalls.set(taskId, toolUseId);
    return { toolUseId, resumed: false };
  }

  normalize(raw: unknown): SessionEventBody[] {
    if (!raw || typeof raw !== "object") return [];
    const m = raw as Record<string, unknown>;
    switch (m.type) {
      case "system":
        return this.system(m);
      case "stream_event":
        return this.stream(m);
      case "assistant":
        return this.assistant(m);
      case "user":
        return this.user(m);
      case "result": {
        const unchecked = this.uncheckedDenials(m.permission_denials);
        this.endTurn();
        return [...unchecked, this.result(m)];
      }
      case "rate_limit_event": {
        const info = (m.rate_limit_info ?? {}) as Record<string, unknown>;
        return [
          {
            type: "rate_limit",
            status: str(info.status) ?? "unknown",
            resetsAt: num(info.resetsAt),
            limitType: str(info.rateLimitType),
            utilization: limitUtilization(info),
            ...(info.isUsingOverage === true || info.overageInUse === true ? { overageInUse: true } : {}),
          },
        ];
      }
      case "active_goal": {
        const v = (m.value ?? null) as Record<string, unknown> | null;
        return [{ type: "goal", condition: v ? (str(v.condition) ?? "") : null, iterations: v ? (num(v.iterations) ?? 0) : 0, reason: v ? str(v.last_reason) : null }];
      }
      default:
        return [];
    }
  }

  private remember(uuid: string | null, texts: string[], toolUseIds: string[]) {
    if (!uuid || (!texts.length && !toolUseIds.length)) return;
    this.emitted.set(uuid, { texts, toolUseIds });
    if (this.emitted.size > MAX_EMITTED) this.emitted.delete(this.emitted.keys().next().value!);
  }

  /** The event that takes back what the messages with these uuids showed; nothing when none of them showed anything. */
  private retract(uuids: unknown): SessionEventBody[] {
    const texts: string[] = [];
    const toolUseIds: string[] = [];
    for (const u of Array.isArray(uuids) ? uuids : []) {
      const e = typeof u === "string" ? this.emitted.get(u) : undefined;
      if (!e) continue;
      this.emitted.delete(u as string);
      texts.push(...e.texts);
      toolUseIds.push(...e.toolUseIds);
    }
    return texts.length || toolUseIds.length ? [{ type: "messages.superseded", texts, toolUseIds }] : [];
  }

  /** Per-message bookkeeping is only needed within a turn; a long session would otherwise grow it forever. */
  private endTurn() {
    this.currentMessageId = null;
    this.streamedTextIdx.clear();
    this.finalTextCount.clear();
    this.thinkingSeen.clear();
    this.uncheckedShown.clear();
  }

  /**
   * A call auto mode refused. Only the classifier's refusals: FORGE's guard reports its own, and rules or
   * modes refuse what the user set up. The denial code is internal in the SDK but says "not checked".
   */
  private autoDenied(m: Record<string, unknown>): SessionEventBody[] {
    if (m.decision_reason_type !== "classifier") return [];
    const toolUseId = str(m.tool_use_id);
    const code = str(m.denial_code) ?? "";
    const toolName = str(m.tool_name) ?? "";
    if (code.startsWith("auto_mode_") || code === "classifier_transcript_too_long") {
      if (toolUseId) this.uncheckedShown.add(toolUseId);
      const kind = code.includes("no_check_in_session") ? "no_check_in_session" : "no_verdict";
      return [{ type: "policy.blocked", by: "auto", toolUseId, toolName, rule: "auto-mode-unchecked", message: tr().core.claude.autoModeUnchecked(kind) }];
    }
    const reason = str(m.decision_reason)?.replace(/^\[(.*)\]$/, "$1").trim() || null;
    return [{ type: "policy.blocked", by: "auto", toolUseId, toolName, rule: "auto-mode", message: tr().core.claude.autoModeDenied(reason?.slice(0, MAX_NOTICE) ?? null) }];
  }

  /** Calls the turn result names as not checked by auto mode and no permission_denied message showed. */
  private uncheckedDenials(raw: unknown): SessionEventBody[] {
    if (!Array.isArray(raw)) return [];
    const out: SessionEventBody[] = [];
    for (const d of raw as Array<Record<string, unknown>>) {
      const kind = d?.auto_mode_unchecked;
      if (kind !== "no_check_in_session" && kind !== "no_verdict") continue;
      const toolUseId = str(d.tool_use_id);
      if (toolUseId && this.uncheckedShown.has(toolUseId)) continue;
      out.push({ type: "policy.blocked", by: "auto", toolUseId, toolName: str(d.tool_name) ?? "", rule: "auto-mode-unchecked", message: tr().core.claude.autoModeUnchecked(kind) });
    }
    return out;
  }

  private system(m: Record<string, unknown>): SessionEventBody[] {
    // Only backgrounded tasks: foreground tool calls report task_started/task_notification too.
    if (m.subtype === "task_started") {
      const call = this.taskCall(m);
      // A subagent resumed by SendMessage runs on its own, like one in the background.
      if (m.is_backgrounded !== true && !call.resumed) return [];
      const taskId = str(m.task_id) ?? "";
      const description = str(m.description) ?? this.backgroundTasks.get(taskId) ?? "Hintergrundaufgabe";
      this.backgroundTasks.set(taskId, description);
      return [{ type: "background.task", taskId, description, state: "started", summary: null, toolUseId: call.toolUseId }];
    }
    if (m.subtype === "task_notification") {
      const taskId = str(m.task_id) ?? "";
      const usage = (m.usage ?? null) as Record<string, unknown> | null;
      const call = this.taskCall(m).toolUseId;
      // What a subagent used, foreground or background.
      const used: SessionEventBody[] =
        usage && call && typeof usage.total_tokens === "number"
          ? [{ type: "task.usage", toolUseId: call, tokens: usage.total_tokens, toolUses: num(usage.tool_uses) ?? 0, durationMs: num(usage.duration_ms) ?? 0 }]
          : [];
      // Left open by an earlier process (FORGE restarted, the session was closed): this one never saw it start.
      const unfinished = m.reason === "unfinished_at_resume" || m.reason === "worker_restart";
      const description = this.backgroundTasks.get(taskId) ?? (unfinished ? tr().core.claude.unfinishedTask(str(m.task_type)) : undefined);
      if (description === undefined) return used;
      this.backgroundTasks.delete(taskId);
      const status = str(m.status);
      const state = status === "completed" ? "completed" : status === "failed" ? "failed" : "stopped";
      const durationMs = num(m.duration_ms);
      return [
        {
          type: "background.task",
          taskId,
          description,
          state,
          summary: str(m.summary),
          toolUseId: call,
          ...(durationMs !== null ? { durationMs } : {}),
          ...(unfinished ? { unfinished: true } : {}),
        },
        ...used,
      ];
    }
    if (m.subtype === "permission_denied") return this.autoDenied(m);
    if (m.subtype === "compact_boundary") {
      const meta = (m.compact_metadata ?? {}) as Record<string, unknown>;
      return [{ type: "context.compacted", trigger: meta.trigger === "auto" ? "auto" : "manual", preTokens: num(meta.pre_tokens), postTokens: num(meta.post_tokens) }];
    }
    if (m.subtype === "informational") {
      const level = m.level === "warning" || m.level === "suggestion" ? m.level : m.level === "notice" ? "notice" : null;
      const text = str(m.content)?.trim();
      // "info" is for the CLI's transcript view; a notice bound to a tool call is its progress line.
      if (!level || !text || (level === "notice" && m.tool_use_id)) return [];
      const tag = str(m.tag);
      return [{ type: "cli.notice", level, text: text.slice(0, MAX_NOTICE), ...(tag ? { tag } : {}) }];
    }
    if (m.subtype === "model_refusal_fallback") {
      const gone = this.retract(m.retracted_message_uuids);
      // "revert" and "sticky" only come from older CLIs and say nothing the retry did not.
      if (m.direction !== "retry") return gone;
      return [
        ...gone,
        {
          type: "model.refusal",
          model: str(m.original_model) ?? "",
          fallbackModel: str(m.fallback_model),
          scope: m.scope === "local" ? "local" : "session",
          category: str(m.api_refusal_category),
          explanation: str(m.api_refusal_explanation)?.slice(0, MAX_NOTICE) ?? null,
        },
      ];
    }
    if (m.subtype === "model_refusal_no_fallback") {
      return [
        {
          type: "model.refusal",
          model: str(m.original_model) ?? "",
          fallbackModel: null,
          scope: "session",
          category: str(m.api_refusal_category),
          explanation: str(m.api_refusal_explanation)?.slice(0, MAX_NOTICE) ?? null,
        },
      ];
    }
    if (m.subtype === "session_writes_lost") {
      return [{ type: "writes.lost", errorCode: str(m.error_code) ?? "unknown", lost: Array.isArray(m.lost) ? m.lost.filter((l): l is string => typeof l === "string") : [] }];
    }
    if (m.subtype === "memory_recall") {
      const memories = (Array.isArray(m.memories) ? m.memories : []).flatMap((x) => {
        const e = (x ?? {}) as Record<string, unknown>;
        return typeof e.path === "string" ? [{ path: e.path, scope: str(e.scope) ?? "personal" }] : [];
      });
      return memories.length ? [{ type: "memory.recall", mode: m.mode === "synthesize" ? "synthesize" : "select", memories: memories.slice(0, 50) }] : [];
    }
    if (m.subtype !== "init") return [];
    return [
      {
        type: "session.init",
        claudeSessionId: str(m.session_id) ?? "",
        model: str(m.model) ?? "",
        permissionMode: str(m.permissionMode) ?? "",
        cwd: str(m.cwd) ?? "",
        tools: Array.isArray(m.tools) ? m.tools.filter((t): t is string => typeof t === "string") : [],
        claudeCodeVersion: str(m.claude_code_version),
        apiKeySource: str(m.apiKeySource),
      },
    ];
  }

  private stream(m: Record<string, unknown>): SessionEventBody[] {
    if (m.parent_tool_use_id) return [];
    const ev = (m.event ?? {}) as Record<string, unknown>;
    const apiId = str(m.api_message_id);
    switch (ev.type) {
      case "message_start": {
        const msg = (ev.message ?? {}) as Record<string, unknown>;
        this.currentMessageId = str(msg.id) ?? apiId;
        return [];
      }
      case "content_block_start": {
        const id = apiId ?? this.currentMessageId;
        const block = (ev.content_block ?? {}) as Record<string, unknown>;
        if (!id) return [];
        if (block.type === "text") {
          const list = this.streamedTextIdx.get(id) ?? [];
          list.push(num(ev.index) ?? list.length);
          this.streamedTextIdx.set(id, list);
        }
        if (block.type === "thinking" && !this.thinkingSeen.has(id)) {
          this.thinkingSeen.add(id);
          return [{ type: "assistant.thinking", messageId: id }];
        }
        return [];
      }
      case "content_block_delta": {
        const id = apiId ?? this.currentMessageId;
        const delta = (ev.delta ?? {}) as Record<string, unknown>;
        if (!id || delta.type !== "text_delta" || typeof delta.text !== "string") return [];
        return [{ type: "assistant.delta", messageId: id, index: num(ev.index) ?? 0, text: delta.text }];
      }
      default:
        return [];
    }
  }

  private assistant(m: Record<string, unknown>): SessionEventBody[] {
    const msg = (m.message ?? {}) as Record<string, unknown>;
    const id = str(msg.id) ?? str(m.uuid) ?? "unknown";
    const parent = str(m.parent_tool_use_id);
    const out: SessionEventBody[] = this.retract(m.supersedes);
    const texts: string[] = [];
    const toolUseIds: string[] = [];
    const content = Array.isArray(msg.content) ? msg.content : [];
    for (const b of content) {
      const block = (b ?? {}) as Record<string, unknown>;
      if (block.type === "text" && typeof block.text === "string") {
        const n = this.finalTextCount.get(id) ?? 0;
        this.finalTextCount.set(id, n + 1);
        const index = this.streamedTextIdx.get(id)?.[n] ?? n;
        // Subagent texts belong to the thread of their Agent call, not to the main chat.
        out.push({ type: "assistant.text", messageId: id, index, text: block.text, ...(parent ? { parentToolUseId: parent } : {}) });
        texts.push(`${id}:${index}`);
      } else if (block.type === "tool_use") {
        if (typeof block.id === "string") toolUseIds.push(block.id);
        const { input, truncated } = truncateInput((block.input && typeof block.input === "object" ? block.input : {}) as Record<string, unknown>);
        out.push({
          type: "tool.use",
          toolUseId: str(block.id) ?? "",
          name: str(block.name) ?? "unknown",
          input,
          parentToolUseId: parent,
          ...(truncated ? { inputTruncated: true } : {}),
        });
      }
    }
    this.remember(str(m.uuid), texts, toolUseIds);
    return out;
  }

  private user(m: Record<string, unknown>): SessionEventBody[] {
    const msg = (m.message ?? {}) as Record<string, unknown>;
    const content = msg.content;
    if (!Array.isArray(content)) return [];
    const out: SessionEventBody[] = [];
    for (const b of content) {
      const block = (b ?? {}) as Record<string, unknown>;
      if (block.type !== "tool_result") continue;
      const text = toolResultText(block.content);
      const images = Array.isArray(block.content) ? block.content.filter((c) => (c as Record<string, unknown> | null)?.type === "image").length : 0;
      out.push({
        type: "tool.result",
        toolUseId: str(block.tool_use_id) ?? "",
        isError: block.is_error === true,
        content: { text: text.slice(0, MAX_TOOL_RESULT), truncated: text.length > MAX_TOOL_RESULT, ...(images ? { images } : {}) },
      });
    }
    // Taking back a tool result takes back its call: the card shows both.
    this.remember(
      str(m.uuid),
      [],
      out.flatMap((o) => (o.type === "tool.result" && o.toolUseId ? [o.toolUseId] : [])),
    );
    return out;
  }

  private result(m: Record<string, unknown>): SessionEventBody {
    const usage = (m.usage ?? {}) as Record<string, unknown>;
    const list = Array.isArray(m.errors) ? m.errors.filter((e): e is string => typeof e === "string") : null;
    // Calls auto mode could not check mark the turn as failed (CLI 2.1.337); the tool cards show them, the turn itself went fine.
    const onlyUnchecked = m.subtype === "success" && !!list?.length && list.every((e) => e.includes("[auto_mode_unchecked]"));
    const errors = list && !onlyUnchecked ? list.join("\n") : null;
    return {
      type: "turn.result",
      subtype: str(m.subtype) ?? "unknown",
      isError: m.is_error === true && !onlyUnchecked,
      durationMs: num(m.duration_ms),
      numTurns: num(m.num_turns),
      inputTokens: num(usage.input_tokens),
      outputTokens: num(usage.output_tokens),
      cacheReadTokens: num(usage.cache_read_input_tokens),
      cacheWriteTokens: num(usage.cache_creation_input_tokens),
      models: modelTokens(m.modelUsage),
      text: str(m.result) ?? (errors || null),
    };
  }
}

/** modelUsage of an SDK result as ModelTokens per model; undefined when missing or empty. */
export function modelTokens(raw: unknown): Record<string, ModelTokens> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const out: Record<string, ModelTokens> = {};
  for (const [model, v] of Object.entries(raw as Record<string, Record<string, unknown>>)) {
    if (!v || typeof v !== "object") continue;
    out[model] = {
      inputTokens: num(v.inputTokens) ?? 0,
      outputTokens: num(v.outputTokens) ?? 0,
      cacheReadTokens: num(v.cacheReadInputTokens) ?? 0,
      cacheWriteTokens: num(v.cacheCreationInputTokens) ?? 0,
      costUsd: num(v.costUSD) ?? 0,
    };
  }
  return Object.keys(out).length ? out : undefined;
}

function toolResultText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((c) => {
        const block = (c ?? {}) as Record<string, unknown>;
        if (block.type === "text" && typeof block.text === "string") return block.text;
        if (block.type === "image") return "[Bild]";
        return "";
      })
      .filter(Boolean)
      .join("\n");
  }
  return "";
}

/**
 * Percent used of the reported limit. Recorded CLI output sends fractions (0.34) in unifiedWindows,
 * so values up to 1 are read as fractions.
 */
function limitUtilization(info: Record<string, unknown>): number | null {
  const windows = (info.unifiedWindows ?? {}) as Record<string, { utilization?: unknown } | undefined>;
  const type = str(info.rateLimitType);
  const raw = num(info.utilization) ?? (type ? num(windows[type]?.utilization) : null);
  if (raw === null) return null;
  return Math.max(0, Math.min(100, Math.round(raw <= 1 ? raw * 100 : raw)));
}

function str(v: unknown): string | null {
  return typeof v === "string" ? v : null;
}

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}
