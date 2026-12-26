import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  createSdkMcpServer,
  tool as sdkTool,
  listSessions as sdkListSessions,
  deleteSession as sdkDeleteSession,
  renameSession as sdkRenameSession,
  archiveSession as sdkArchiveSession,
  unarchiveSession as sdkUnarchiveSession,
  forkSession as sdkForkSession,
  getSessionMessages,
  getSubagentMessages,
  listSubagents,
  query,
  type AgentDefinition,
  type CanUseTool,
  type ElicitationRequest,
  type ElicitationResult,
  type HookCallback,
  type PermissionResult,
  type PermissionUpdate,
  type Query,
  type SDKControlInitializeResponse,
  type SDKUserMessage,
  type SpawnedProcess,
  type SpawnOptions,
} from "@anthropic-ai/claude-agent-sdk";
import type { Capability, ContextUsage, EffortLevel, ExternalSession, ForgeUsagePurpose, PermissionMode, PlanUsage, RewindResult, SlashCommand } from "@forge/protocol";
import type { z } from "zod";
import type { ContentBlock } from "./attachments.js";
import { readRateLimitTier } from "./diagnostics.js";
import { toPlanUsage } from "./usage.js";
import { mainTranscript, subagentId, subagentTranscripts } from "./transcripts.js";
import { claudeHome } from "../config/claude-config.js";
import { AsyncQueue } from "./async-queue.js";
import { meterKey, tokenMeter } from "./token-meter.js";
import { GROUP_SPAWN, killTree, PIPE_GRACE_MS } from "../util/proc.js";
import { tr } from "../i18n/index.js";
import { de } from "../i18n/de/index.js";

/** What FORGE asks Claude for outside a session; recorded with the call (claude_usage.purpose). */
export type AssistPurpose = ForgeUsagePurpose;

export type CompleteOptions = Pick<StartOptions, "cwd" | "env" | "claudePath"> & { model: string; purpose?: AssistPurpose; effort?: EffortLevel };

export interface StartOptions {
  cwd: string;
  model: string | null;
  /** Claude Code: an EffortLevel; other programs have words of their own */
  effort: string | null;
  /** Fast Mode (settings.fastMode); an SDK session has it only when asked for */
  fastMode?: boolean;
  permissionMode: PermissionMode;
  /** Claude session id to resume; null starts a fresh conversation */
  resume: string | null;
  /** with resume: the conversation goes on after this transcript entry; everything later is dropped */
  resumeAt?: string | null;
  disallowedTools: string[];
  env: Record<string, string>;
  claudePath: string;
  firstMessage: OutgoingMessage | null;
  /** FORGE tools for this session (MCP server "forge", tool names mcp__forge__<name>) */
  tools?: SessionTool[];
  /**
   * Appended to Claude Code's system prompt. Not a SessionStart hook: the SDK never calls SessionStart
   * callbacks passed in `hooks` (checked with SDK 0.3.296). The CLI records the prompt on the first
   * request, so a resumed session keeps the text of its start until the next compaction.
   */
  context?: string | null;
  /** model the CLI switches to when the main one is overloaded (must differ from it) */
  fallbackModel?: string | null;
  /** file tools refuse paths outside the working directories; `allow` are further working directories */
  confineFiles?: { allow: string[] };
  /** false turns off Claude Code's compaction of long idle conversations */
  idleCompaction?: boolean;
  /** compact only near the full window; `models` are canonical model names (claude-opus-5-5) to name one by one */
  fullContextWindow?: { models: string[] };
  /** Claude Code sends its guess at the user's next message after a turn (prompt_suggestion) */
  promptSuggestions?: boolean;
  /** a call that would wait for an approval is denied at once; Claude gets no questions and no plan tools */
  denyPrompts?: boolean;
  /** false: Claude Code neither reads nor writes its auto memory (temporary chats start without what earlier ones left) */
  autoMemory?: boolean;
  /** subagents the session can start besides Claude Code's own */
  agents?: Record<string, AgentDefinition>;
}

/**
 * Fallback on overload: Opus falls back to Sonnet. Other models get none (the fallback would be the
 * bigger and slower model, or the same one); unknown or default models neither, the CLI refuses a
 * fallback equal to the main model.
 */
export function fallbackFor(model: string | null): string | null {
  return model && /opus/i.test(model) ? "sonnet" : null;
}

/** A tool FORGE offers inside a coding session. */
export interface SessionTool {
  name: string;
  description: string;
  shape: Record<string, z.ZodType>;
  /** allowed without asking (read-only or harmless); the others go through the normal approvals */
  autoAllow: boolean;
  /**
   * Claude Code may start several calls of one answer at the same time. It only does that for tools marked
   * read-only, and then it no longer asks in plan mode: a tool that changes something has to refuse there itself.
   */
  parallel?: boolean;
  run(args: Record<string, unknown>, call?: ToolCallInfo): Promise<string | ToolOutput>;
}

/** The call behind a tool run: its id in the chat, and a signal that fires when the user stops the turn (or the task it became). */
export interface ToolCallInfo {
  toolUseId: string | null;
  signal?: AbortSignal;
}

/** A tool result with images (base64) after the text, e.g. a screenshot. */
export interface ToolOutput {
  text: string;
  images?: Array<{ data: string; mimeType: string }>;
}

export const FORGE_MCP = "forge";

export interface ApprovalRequest {
  requestId: string;
  toolUseId: string;
  toolName: string;
  input: Record<string, unknown>;
  title: string | null;
  description: string | null;
  reason: string | null;
  suppressAlwaysAllow: boolean;
}

export type ApprovalDecision =
  | {
      behavior: "allow";
      scope: "once" | "session";
      /** replaces the tool input, e.g. AskUserQuestion with the user's answers */
      updatedInput?: Record<string, unknown>;
      /** switches the permission mode with the approval (accepting a plan leaves plan mode) */
      mode?: PermissionMode;
    }
  | { behavior: "deny"; message: string };

/** Callbacks from the runtime into FORGE (the "streamEvents" side of the adapter). */
export interface SessionSink {
  onMessage(msg: unknown): void;
  onApproval(req: ApprovalRequest, signal: AbortSignal): Promise<ApprovalDecision>;
  /** an MCP server asks the user for input; without this the CLI declines such requests by itself */
  onElicitation?(req: ElicitationRequest, signal: AbortSignal): Promise<ElicitationResult>;
  /** the turn was interrupted (Interrupt hook); also FORGE's own interrupt(), which says "user" via "client" */
  onInterrupt?(info: InterruptInfo): void;
  /** hard policy check; runs as PreToolUse hook, so it applies in every permission mode */
  preToolUse(toolName: string, input: Record<string, unknown>, toolUseId: string | null): Promise<{ rule: string; message: string } | null>;
  onEnd(error: Error | null): void;
}

/** Who stopped a turn and how (InterruptHookInput, CLI 2.1.335 and later). */
export interface InterruptInfo {
  source: "user" | "session" | "system";
  reason: "stop" | "permission_denied" | "rewind" | "other";
  via: "terminal" | "client" | null;
}

/** A user turn: text plus optional content blocks (images, PDFs, files) and a client id for rewinding. */
export interface OutgoingMessage {
  text: string;
  blocks: ContentBlock[];
  uuid: string;
  /**
   * FORGE wrote it (agent reports, notes, /compact, continuing after a limit), not the person. Auto mode
   * does not take such a message as the user's wish; without the mark it counts as typed by the user.
   */
  synthetic?: boolean;
}

export interface RuntimeSession {
  sendMessage(msg: OutgoingMessage): void;
  /** restores files to their state before the given user message (file checkpointing) */
  rewindFiles(uuid: string, dryRun: boolean): Promise<RewindResult>;
  supportedCommands(): Promise<SlashCommand[]>;
  /** stops the current turn; the session stays usable. Background tasks keep running (perTaskStopAffordance). */
  interrupt(): Promise<void>;
  /** stops one background task or subagent */
  stopTask(taskId: string): Promise<void>;
  /** the end (last 8 KiB) of what a background shell task printed; only shell and Monitor tasks have one */
  taskOutput(taskId: string): Promise<{ output: string; totalBytes: number; truncated: boolean }>;
  /** moves running foreground work into the background (one tool call, or all); false when nothing matched */
  toBackground(toolUseId?: string): Promise<boolean>;
  /** ends the session and its CLI process */
  close(): void;
  /** ends the CLI process and everything it started right away; for a close() that does not finish */
  kill(): void;
  setModel(model: string): Promise<void>;
  setPermissionMode(mode: PermissionMode): Promise<void>;
  /** null returns to the model's default effort */
  setEffort(effort: string | null): Promise<void>;
  setFastMode(on: boolean): Promise<void>;
  /** a side question (/btw): answered from the conversation without tools, also during a turn; null without an answer */
  sideQuestion(question: string, signal?: AbortSignal): Promise<string | null>;
  /**
   * Loads changed plugins and MCP servers into the running session and returns its servers. Without
   * `apply` it holds back when that would invalidate the prompt cache; the next start picks it up then.
   */
  /**
   * "busy": the session works and nothing was reloaded (only without `apply`); ask again once it is idle.
   * "idle": applies even when that costs the prompt cache, but only while the session is idle.
   */
  reloadPlugins(apply: boolean | "idle"): Promise<Array<{ name: string; status: string }> | "busy">;
  /** connects an MCP server again, e.g. after a sign-in */
  reconnectMcp(name: string): Promise<void>;
  /** context window usage estimated from the last response (cheap, no token-count calls) */
  contextUsage(): Promise<ContextUsage>;
  /** connects this session to claude.ai / the Claude app (Remote Control); returns the session link */
  setRemoteControl(enabled: boolean, name: string): Promise<string | null>;
  /** a short title Claude Code writes for the description; null when this CLI cannot */
  generateTitle(description: string): Promise<string | null>;
  /**
   * sets the title Claude Code (and with Remote Control the Claude app) shows; a no-op when this CLI
   * cannot. With claudeSessionId the CLI refuses it once it moved to another conversation (/clear).
   */
  rename(title: string, claudeSessionId: string | null): Promise<void>;
  initialization(): Promise<SDKControlInitializeResponse>;
}

/** A running sign-in at an MCP server. The CLI process receives the callback, so it lives until `finished`. */
export interface McpLogin {
  /** page to open; null when the server is connected already */
  url: string | null;
  /** true once the server is connected, false when the time ran out or it was cancelled */
  finished: Promise<boolean>;
  cancel(): void;
}

export interface ClaudeRuntime {
  readonly id: string;
  capabilities(init?: SDKControlInitializeResponse | null, cliCapabilities?: string[]): Capability[];
  /** starts a CLI process; with opts.resume it continues that Claude session */
  startSession(opts: StartOptions, sink: SessionSink): RuntimeSession;
  listSessions(dir: string): Promise<ExternalSession[]>;
  sessionHistory(claudeSessionId: string, dir: string): Promise<unknown[]>;
  /** the transcript of the subagent that the Agent call `toolUseId` started; null when there is none */
  subagentHistory(claudeSessionId: string, dir: string, toolUseId: string): Promise<unknown[] | null>;
  /** removes the CLI's transcript, so the session is gone from `claude --resume` too */
  deleteTranscript(claudeSessionId: string, dir: string): Promise<void>;
  /** writes a new title into the CLI's transcript; for sessions without a running process */
  renameTranscript(claudeSessionId: string, title: string, dir: string): Promise<void>;
  /** marks the CLI's transcript as archived or takes the mark away, so `claude --resume` hides or lists it */
  archiveTranscript(claudeSessionId: string, archived: boolean, dir: string): Promise<void>;
  /**
   * copies a transcript into a new Claude session, up to and including `upToMessageId` (null: all);
   * returns the new session id. The copy has no file checkpoints.
   */
  forkTranscript(claudeSessionId: string, dir: string, upToMessageId: string | null, title: string): Promise<string>;
  /** short-lived probe to read models/commands/account without sending a prompt */
  probe(opts: Pick<StartOptions, "cwd" | "env" | "claudePath">): Promise<SDKControlInitializeResponse>;
  /** slash commands and skills available in a project (custom + those the headless CLI supports) */
  commands(opts: Pick<StartOptions, "cwd" | "env" | "claudePath">): Promise<SlashCommand[]>;
  /** one-shot text completion without tools, e.g. commit messages */
  complete(prompt: string, opts: CompleteOptions): Promise<string>;
  /** one-shot answer as JSON matching `schema` (structured output); the caller validates the shape */
  completeJson(prompt: string, schema: Record<string, unknown>, opts: CompleteOptions): Promise<unknown>;
  /** starts the sign-in at an MCP server; rejects with the CLI's reason */
  mcpLogin(opts: Pick<StartOptions, "cwd" | "env" | "claudePath">, name: string): Promise<McpLogin>;
  /** plan rate-limit windows; uses an experimental SDK call, so callers must tolerate failure */
  planUsage(opts: Pick<StartOptions, "cwd" | "env" | "claudePath">): Promise<PlanUsage>;
}

/** Not in the SDK typings (0.3.x) but used by the official IDE hosts; checked at runtime before use. */
interface RemoteControlQuery {
  enableRemoteControl?: (enabled: boolean, name?: string) => Promise<{ session_url?: unknown } | undefined>;
}

/** Not in the SDK typings (0.3.x); checked at runtime before use. */
interface SessionTitleQuery {
  generateSessionTitle?: (description: string, opts?: { persist?: boolean }) => Promise<unknown>;
  renameSession?: (title: string, sessionId?: string) => Promise<void>;
}

/** Not in the SDK typings (0.3.x); the CLI's get_task_output control request. Checked at runtime before use. */
interface TaskOutputQuery {
  getTaskOutput?: (taskId: string) => Promise<{ output?: unknown; total_bytes?: unknown; truncated?: unknown } | undefined>;
}

/** Not in the SDK typings (0.3.x) but used by the official IDE hosts; checked at runtime before use. */
interface McpAuthQuery {
  mcpAuthenticate?: (serverName: string, redirectUri?: string) => Promise<{ authUrl?: unknown } | undefined>;
}

/** Not in the SDK typings (0.3.337): the CLI's side_question control request (/btw). Checked at runtime before use. */
interface SideQuestionQuery {
  askSideQuestion?: (question: string, opts?: { signal?: AbortSignal }) => Promise<{ response?: unknown } | null>;
}

/** Experimental in SDK 0.3.x and announced to be renamed; checked at runtime before use. */
interface UsageQuery {
  usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET?: Query["usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET"];
}

export const REPLAY_FLAG = "replay-user-messages";
/** German wording of these errors, for callers that compare messages; the thrown text follows the language. */
export const REMOTE_UNAVAILABLE = de.core.claude.remoteUnavailable;
export const USAGE_UNAVAILABLE = de.core.claude.usageUnavailable;

/** Upper bound for one-shot CLI calls (probe, commands, completions, usage); a hung CLI must not block the UI. */
const ONE_SHOT_TIMEOUT_MS = 45_000;
/** How long a sign-in at an MCP server may wait for the person in the browser. */
const MCP_LOGIN_TIMEOUT_MS = 5 * 60_000;
const MCP_LOGIN_POLL_MS = 1_000;

function userMessage(m: OutgoingMessage): SDKUserMessage {
  const content = m.blocks.length ? [...m.blocks, { type: "text", text: m.text }] : m.text;
  const by = m.synthetic ? { isSynthetic: true } : { origin: { kind: "human" as const } };
  return { type: "user", message: { role: "user", content }, parent_tool_use_id: null, session_id: "", uuid: m.uuid, ...by } as SDKUserMessage;
}

/**
 * Context tokens per MCP server, tools and instructions together. Deferred tools take none until they
 * are loaded. Tools carry the normalized server name, instructions the one the user knows.
 */
export function mcpShares(tools: Array<{ serverName: string; tokens: number; isLoaded?: boolean }>, instructions: Array<{ serverName: string; tokens: number }>): Array<{ name: string; tokens: number }> {
  const key = (name: string) => name.replace(/[^a-zA-Z0-9_-]/g, "_");
  const by = new Map<string, { name: string; tokens: number }>();
  const add = (name: string, tokens: number, shown: boolean) => {
    const cur = by.get(key(name)) ?? { name, tokens: 0 };
    by.set(key(name), { name: shown ? name : cur.name, tokens: cur.tokens + tokens });
  };
  for (const t of tools) if (t.isLoaded !== false) add(t.serverName, t.tokens, false);
  for (const i of instructions) add(i.serverName, i.tokens, true);
  return [...by.values()].filter((m) => m.tokens > 0).sort((a, b) => b.tokens - a.tokens);
}

/** What a session keeps of the CLI's stderr for the error message when the process fails. */
const STDERR_TAIL_CHARS = 4000;

/** The SDK's exit error ("exited with code 1") with the end of stderr, which usually says why. */
export function withStderr(e: unknown, tail: string): Error {
  const err = e instanceof Error ? e : new Error(String(e));
  const t = tail.trim();
  return !t || err.message.includes(t) ? err : new Error(`${err.message}\n${t}`);
}

export class AgentSdkRuntime implements ClaudeRuntime {
  readonly id = "agent-sdk";
  private readonly oneShotTimeoutMs: number;
  private readonly readDirs: string[];

  /** readDirs: folders every session may read without asking (files FORGE hands to Claude by path) */
  constructor(opts: { oneShotTimeoutMs?: number; readDirs?: string[] } = {}) {
    this.oneShotTimeoutMs = opts.oneShotTimeoutMs ?? ONE_SHOT_TIMEOUT_MS;
    this.readDirs = opts.readDirs ?? [];
  }

  /**
   * Runs a short-lived CLI call with a time limit. On timeout the query is aborted and closed so the
   * CLI process does not linger; the late result or error of `work` is dropped.
   */
  private async oneShot<T>(what: string, q: Query, ac: AbortController, work: Promise<T>, cleanup: () => void = () => {}): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        ac.abort();
        reject(new Error(tr().core.claude.oneShotTimeout(what, Math.round(this.oneShotTimeoutMs / 1000))));
      }, this.oneShotTimeoutMs);
    });
    work.catch(() => {});
    try {
      return await Promise.race([work, timeout]);
    } finally {
      clearTimeout(timer);
      cleanup();
      try {
        q.close();
      } catch {
        /* already closed */
      }
    }
  }

  capabilities(init?: SDKControlInitializeResponse | null, cliCapabilities: string[] = []): Capability[] {
    const commands = init?.commands?.length ?? 0;
    const c = tr().core.claude.capabilities;
    return [
      { key: "session.start", state: "supported", ...c.sessionStart },
      { key: "session.send", state: "supported", ...c.sessionSend },
      { key: "stream.tokens", state: "supported", ...c.streamTokens },
      { key: "stream.tools", state: "supported", ...c.streamTools },
      { key: "approvals", state: "supported", ...c.approvals },
      {
        key: "interrupt",
        label: c.interrupt,
        state: "supported",
        note: cliCapabilities.includes("interrupt_receipt_v1") ? c.interruptReceipt : "interrupt()",
      },
      { key: "resume", state: "supported", ...c.resume },
      { key: "sessions.list", state: "supported", ...c.sessionsList },
      { key: "model.switch", state: "supported", ...c.modelSwitch },
      { key: "permission.modes", state: "supported", ...c.permissionModes },
      { key: "policy.hook", state: "supported", ...c.policyHook },
      {
        key: "slash.commands",
        label: c.slashCommands,
        state: "partial",
        note: init ? c.slashReported(commands) : c.slashUnknown,
      },
      { key: "attachments", state: "supported", ...c.attachments },
      { key: "rewind", state: "supported", ...c.rewind },
      { key: "fork", state: "supported", ...c.fork },
      { key: "questions", state: "supported", ...c.questions },
      { key: "context", state: "supported", ...c.context },
      { key: "remote", state: "supported", ...c.remote },
      { key: "usage", state: "supported", ...c.usage },
      { key: "cost", state: "partial", ...c.cost },
      { key: "terminal", state: "supported", ...c.terminal },
    ];
  }

  startSession(opts: StartOptions, sink: SessionSink): RuntimeSession {
    const input = new AsyncQueue<SDKUserMessage>();
    if (opts.firstMessage) input.push(userMessage(opts.firstMessage));

    const unasked = (opts.tools ?? []).filter((t) => t.autoAllow).map((t) => `mcp__${FORGE_MCP}__${t.name}`);

    const canUseTool: CanUseTool = async (toolName, toolInput, o) => {
      // In plan mode the CLI ignores allowedTools for MCP tools and asks anyway.
      if (unasked.includes(toolName)) return { behavior: "allow", updatedInput: toolInput } satisfies PermissionResult;
      let decision: ApprovalDecision;
      try {
        decision = await sink.onApproval(
          {
            requestId: randomUUID(),
            toolUseId: o.toolUseID,
            toolName,
            input: toolInput,
            title: o.title ?? null,
            description: o.description ?? null,
            reason: o.decisionReason ?? null,
            suppressAlwaysAllow: o.suppressAlwaysAllowRule === true,
          },
          o.signal,
        );
      } catch {
        decision = { behavior: "deny", message: tr().core.claude.approvalFailed };
      }
      if (decision.behavior === "deny") return { behavior: "deny", message: decision.message } satisfies PermissionResult;
      const updates: PermissionUpdate[] = [];
      if (decision.scope === "session" && o.suggestions?.length) {
        // Never let a click persist rules into settings files: session scope only.
        updates.push(...o.suggestions.map((s) => ({ ...s, destination: "session" }) as PermissionUpdate));
      }
      if (decision.mode) updates.push({ type: "setMode", mode: decision.mode, destination: "session" });
      return { behavior: "allow", updatedInput: decision.updatedInput ?? toolInput, ...(updates.length ? { updatedPermissions: updates } : {}) } satisfies PermissionResult;
    };

    const guard: HookCallback = async (hookInput, toolUseId) => {
      if (hookInput.hook_event_name !== "PreToolUse") return {};
      const ti = (hookInput.tool_input && typeof hookInput.tool_input === "object" ? hookInput.tool_input : {}) as Record<string, unknown>;
      let v: { rule: string; message: string } | null;
      try {
        v = await sink.preToolUse(hookInput.tool_name, ti, toolUseId ?? null);
      } catch {
        // Fail closed: a check that could not run must not let the call through.
        v = { rule: "guard-error", message: tr().core.claude.policyCheckFailed };
      }
      if (!v) return {};
      return {
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          permissionDecision: "deny",
          permissionDecisionReason: tr().core.claude.policyDenied(v.rule, v.message),
        },
      };
    };
    const interrupted: HookCallback = async (hookInput) => {
      if (hookInput.hook_event_name !== "Interrupt") return {};
      try {
        sink.onInterrupt?.({ source: hookInput.source, reason: hookInput.reason, via: hookInput.via ?? null });
      } catch {
        /* only shown in the timeline; the CLI ignores the hook's output */
      }
      return {};
    };

    // Spawned here instead of by the SDK so a close that hangs can end the whole process tree. The SDK
    // reads stderr only from its own spawn, so the tail for error messages is kept here.
    let child: ChildProcess | null = null;
    let stderrTail = "";
    let stderrClosed: Promise<void> = Promise.resolve();
    const spawnClaude = (o: SpawnOptions): SpawnedProcess => {
      const c = spawn(o.command, o.args, { cwd: o.cwd, env: o.env, signal: o.signal, stdio: ["pipe", "pipe", "pipe"], windowsHide: true, ...GROUP_SPAWN });
      c.stderr.setEncoding("utf8");
      c.stderr.on("data", (d: string) => {
        stderrTail = (stderrTail + d).slice(-STDERR_TAIL_CHARS);
      });
      c.stderr.on("error", () => {});
      stderrClosed = new Promise((r) => c.stderr.once("close", () => r()));
      child = c;
      return c;
    };

    const q: Query = query({
      prompt: input,
      options: {
        cwd: opts.cwd,
        env: opts.env,
        spawnClaudeCodeProcess: spawnClaude,
        model: opts.model ?? undefined,
        ...(opts.fallbackModel ? { fallbackModel: opts.fallbackModel } : {}),
        ...(opts.effort ? { effort: opts.effort as EffortLevel } : {}),
        permissionMode: opts.permissionMode,
        // Always allowed so a profile switch can move a running session to bypass; without the flag the
        // CLI refuses setPermissionMode("bypassPermissions"). The active mode is still set explicitly.
        allowDangerouslySkipPermissions: true,
        resume: opts.resume ?? undefined,
        ...(opts.resume && opts.resumeAt ? { resumeSessionAt: opts.resumeAt } : {}),
        disallowedTools: opts.disallowedTools,
        // Writes there still go through FORGE's guard for paths outside the project.
        ...(this.readDirs.length || opts.confineFiles?.allow.length ? { additionalDirectories: [...this.readDirs, ...(opts.confineFiles?.allow ?? [])] } : {}),
        includePartialMessages: true,
        enableFileCheckpointing: true,
        // No agentProgressSummaries: in an SDK session they fork the whole subagent conversation every
        // 30 s (the terminal gets a cheap short mode the SDK cannot select). FORGE builds the progress
        // line from the subagent's tool calls instead (sessions/task-activity.ts).
        // FORGE stops tasks one by one (sessions.stopTask); Stop then only ends the turn, not every background task.
        perTaskStopAffordance: true,
        settingSources: ["user", "project", "local"],
        pathToClaudeCodeExecutable: opts.claudePath,
        canUseTool,
        // Auto mode's check is not available (network, model): the user decides on a card instead of a plain refusal.
        ...(opts.denyPrompts ? {} : { askWhenAutoModeCannotCheck: true }),
        ...(opts.promptSuggestions ? { promptSuggestions: true } : {}),
        ...(opts.idleCompaction === false || opts.confineFiles || opts.denyPrompts || opts.fastMode || opts.fullContextWindow || opts.autoMemory === false
          ? {
              settings: {
                ...(opts.idleCompaction === false ? { idleCompaction: false } : {}),
                ...(opts.autoMemory === false ? { autoMemoryEnabled: false } : {}),
                ...(opts.fastMode ? { fastMode: true } : {}),
                ...(opts.fullContextWindow ? fullWindowSettings(opts.fullContextWindow.models) : {}),
                ...(opts.confineFiles || opts.denyPrompts
                  ? {
                      permissions: {
                        ...(opts.confineFiles ? { blockWritesOutsideWorkingDirectories: true, blockReadsOutsideWorkingDirectories: true } : {}),
                        // canUseTool is not asked either: what would prompt is denied by the CLI itself.
                        ...(opts.denyPrompts ? { denyInsteadOfPrompting: true } : {}),
                      },
                    }
                  : {}),
              },
            }
          : {}),
        ...(sink.onElicitation
          ? {
              onElicitation: async (req: ElicitationRequest, o: { signal: AbortSignal }): Promise<ElicitationResult> => {
                try {
                  return await sink.onElicitation!(req, o.signal);
                } catch {
                  return { action: "cancel" };
                }
              },
            }
          : {}),
        ...(opts.agents ? { agents: opts.agents } : {}),
        ...(opts.context ? { systemPrompt: { type: "preset", preset: "claude_code", append: opts.context } } : {}),
        // The guard fails closed by itself; "block" also covers an answer that never reaches the CLI.
        // The SDK refuses a CLI that does not know the option (before 2.1.317), reported as "please update".
        hooks: {
          PreToolUse: [{ onFailure: "block", hooks: [guard] }],
          // A CLI before 2.1.335 does not know the event and never calls it.
          ...(sink.onInterrupt ? { Interrupt: [{ hooks: [interrupted] }] } : {}),
        },
        ...(opts.tools?.length
          ? {
              mcpServers: { [FORGE_MCP]: forgeServer(opts.tools) },
              allowedTools: unasked,
            }
          : {}),
        // Echoes user messages, so messages typed in the Claude app (Remote Control) reach the timeline.
        // A CLI flag, not an SDK option: a CLI without it fails at start, reported as "please update".
        extraArgs: { [REPLAY_FLAG]: null },
      },
    });

    let closed = false;
    const meter = meterKey("session");
    void (async () => {
      try {
        for await (const msg of q) {
          tokenMeter.observe(meter, msg);
          sink.onMessage(msg);
        }
        sink.onEnd(null);
      } catch (e) {
        if (closed) {
          sink.onEnd(null);
        } else {
          // stderr may still be arriving after the exit that ended the stream
          await Promise.race([stderrClosed, new Promise((r) => setTimeout(r, PIPE_GRACE_MS))]);
          sink.onEnd(withStderr(e, stderrTail));
        }
      } finally {
        tokenMeter.forget(meter);
      }
    })();

    return {
      sendMessage: (m) => input.push(userMessage(m)),
      rewindFiles: async (uuid, dryRun) => {
        const r = await q.rewindFiles(uuid, { dryRun });
        return {
          canRewind: r.canRewind,
          error: r.error ?? null,
          filesChanged: r.filesChanged ?? [],
          insertions: r.insertions ?? 0,
          deletions: r.deletions ?? 0,
          // A real run counts both kinds in skippedLinks, a dry run knows only the missing backups.
          ...((r.skippedLinks ?? r.skippedForFailedBackup ?? 0) > 0 ? { skipped: r.skippedLinks ?? r.skippedForFailedBackup } : {}),
        };
      },
      supportedCommands: async () => (await q.supportedCommands()).map(toCommand),
      interrupt: async () => {
        await q.interrupt();
      },
      stopTask: (taskId) => q.stopTask(taskId),
      taskOutput: async (taskId) => {
        const tq = q as unknown as TaskOutputQuery;
        if (typeof tq.getTaskOutput !== "function") throw new Error(tr().core.claude.noTaskOutput);
        const r = await tq.getTaskOutput.call(q, taskId);
        return {
          output: typeof r?.output === "string" ? r.output : "",
          totalBytes: typeof r?.total_bytes === "number" ? r.total_bytes : 0,
          truncated: r?.truncated === true,
        };
      },
      toBackground: (toolUseId) => q.backgroundTasks(toolUseId),
      close: () => {
        if (closed) return;
        closed = true;
        input.end();
        q.close();
      },
      kill: () => {
        if (child) killTree(child);
      },
      setModel: (model) => q.setModel(model),
      setPermissionMode: async (mode) => {
        await q.setPermissionMode(mode);
      },
      setEffort: (effort) => q.applyFlagSettings({ effortLevel: effort as EffortLevel | null }),
      setFastMode: (on) => q.applyFlagSettings({ fastMode: on }),
      sideQuestion: async (question, signal) => {
        const sq = q as unknown as SideQuestionQuery;
        if (typeof sq.askSideQuestion !== "function") throw new Error(tr().core.claude.sideQuestionUnavailable);
        const r = await sq.askSideQuestion.call(q, question, signal ? { signal } : undefined);
        return typeof r?.response === "string" && r.response.trim() ? r.response : null;
      },
      reloadPlugins: async (apply) => {
        try {
          // Noticed in the background, a reload waits for the session to be idle instead of changing the tools of a running turn.
          const r = await q.reloadPlugins(apply === true ? {} : apply === "idle" ? { refuseIfBusy: true } : { holdOnCacheImpact: true, refuseIfBusy: true });
          return (r.mcpServers ?? []).map((s) => ({ name: s.name, status: s.status }));
        } catch (e) {
          if ((e as { errorCode?: unknown } | null)?.errorCode === "reload_plugins_busy") return "busy";
          throw e;
        }
      },
      reconnectMcp: (name) => q.reconnectMcpServer(name),
      contextUsage: async () => {
        const u = await q.getContextUsage({ detail: "summary" });
        return {
          totalTokens: u.totalTokens,
          maxTokens: u.rawMaxTokens || u.maxTokens,
          percentage: u.percentage,
          categories: u.categories.filter((c) => c.tokens > 0).map((c) => ({ name: c.name, tokens: c.tokens, kind: c.kind })),
          mcpServers: mcpShares(u.mcpTools ?? [], u.mcpInstructions ?? []),
          updatedAt: new Date().toISOString(),
        };
      },
      setRemoteControl: async (enabled, name) => {
        const rc = q as unknown as RemoteControlQuery;
        if (typeof rc.enableRemoteControl !== "function") throw new Error(tr().core.claude.remoteUnavailable);
        const r = await rc.enableRemoteControl.call(q, enabled, name);
        return typeof r?.session_url === "string" ? r.session_url : null;
      },
      generateTitle: async (description) => {
        const tq = q as unknown as SessionTitleQuery;
        if (typeof tq.generateSessionTitle !== "function") return null;
        // persist: false, FORGE applies the title itself with rename() so every place shows the same one.
        const title = await tq.generateSessionTitle.call(q, description, { persist: false });
        return typeof title === "string" && title.trim() ? title : null;
      },
      rename: async (title, claudeSessionId) => {
        const tq = q as unknown as SessionTitleQuery;
        if (typeof tq.renameSession !== "function") return;
        await tq.renameSession.call(q, title, claudeSessionId ?? undefined);
      },
      initialization: () => q.initializationResult(),
    };
  }

  async mcpLogin(opts: Pick<StartOptions, "cwd" | "env" | "claudePath">, name: string): Promise<McpLogin> {
    const input = new AsyncQueue<SDKUserMessage>();
    const ac = new AbortController();
    const q: Query = query({
      prompt: input,
      options: { cwd: opts.cwd, env: opts.env, pathToClaudeCodeExecutable: opts.claudePath, settingSources: ["user", "project", "local"], persistSession: false, abortController: ac },
    });
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      input.end();
      ac.abort();
      try {
        q.close();
      } catch {
        /* already closed */
      }
    };
    void (async () => {
      try {
        for await (const _ of q) void _;
      } catch {
        /* ended by end(), or the process failed: the status check runs out */
      }
    })();
    const status = async () => (await q.mcpServerStatus()).find((s) => s.name === name)?.status;
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    try {
      const aq = q as unknown as McpAuthQuery;
      if (typeof aq.mcpAuthenticate !== "function") throw new Error(tr().core.claude.mcpLoginUnavailable);
      const start = async (): Promise<string | null> => {
        // A server is "pending" until the CLI has tried it; only then is it clear whether it wants a sign-in.
        for (let i = 0; i < 20 && (await status()) === "pending"; i++) await sleep(500);
        if ((await status()) === "connected") return null;
        const r = await aq.mcpAuthenticate!.call(q, name);
        return typeof r?.authUrl === "string" ? r.authUrl : null;
      };
      const url = await Promise.race([start(), sleep(this.oneShotTimeoutMs).then(() => Promise.reject(new Error(tr().core.claude.oneShotTimeout(tr().core.claude.mcpLoginWhat, Math.round(this.oneShotTimeoutMs / 1000)))))]);
      if (!url) {
        end();
        return { url: null, finished: Promise.resolve(true), cancel: end };
      }
      const finished = (async () => {
        const until = Date.now() + MCP_LOGIN_TIMEOUT_MS;
        while (!ended && Date.now() < until) {
          await sleep(MCP_LOGIN_POLL_MS);
          if (ended) return false;
          if ((await status().catch(() => null)) === "connected") return true;
        }
        return false;
      })().finally(end);
      return { url, finished, cancel: end };
    } catch (e) {
      end();
      throw e;
    }
  }

  async listSessions(dir: string): Promise<ExternalSession[]> {
    const list = await sdkListSessions({ dir, limit: 50 });
    return list.map((s) => ({
      claudeSessionId: s.sessionId,
      summary: s.customTitle || s.summary || s.firstPrompt || "(ohne Titel)",
      lastModified: new Date(s.lastModified).toISOString(),
      gitBranch: s.gitBranch ?? null,
      cwd: s.cwd ?? null,
      ...(s.archived ? { archived: true } : {}),
    }));
  }

  async sessionHistory(claudeSessionId: string, dir: string): Promise<unknown[]> {
    return getSessionMessages(claudeSessionId, { dir });
  }

  async subagentHistory(claudeSessionId: string, dir: string, toolUseId: string): Promise<unknown[] | null> {
    // Its meta file names the call; without one the transcripts are asked one by one, which takes long with many.
    const main = await mainTranscript(claudeHome(), claudeSessionId, dir);
    const known = main ? (await subagentTranscripts(main, toolUseId)).own[0] : undefined;
    if (known) return getSubagentMessages(claudeSessionId, subagentId(known), { dir });
    // Every message of a subagent's transcript names the Agent call that started it (checked with 2.1.337).
    for (const agentId of await listSubagents(claudeSessionId, { dir })) {
      const first = await getSubagentMessages(claudeSessionId, agentId, { dir, limit: 1 });
      if (first[0]?.parent_tool_use_id === toolUseId) return getSubagentMessages(claudeSessionId, agentId, { dir });
    }
    return null;
  }

  async deleteTranscript(claudeSessionId: string, dir: string): Promise<void> {
    await sdkDeleteSession(claudeSessionId, { dir });
  }

  async renameTranscript(claudeSessionId: string, title: string, dir: string): Promise<void> {
    await sdkRenameSession(claudeSessionId, title, { dir });
  }

  async archiveTranscript(claudeSessionId: string, archived: boolean, dir: string): Promise<void> {
    await (archived ? sdkArchiveSession : sdkUnarchiveSession)(claudeSessionId, { dir });
  }

  async forkTranscript(claudeSessionId: string, dir: string, upToMessageId: string | null, title: string): Promise<string> {
    const r = await sdkForkSession(claudeSessionId, { dir, title, ...(upToMessageId ? { upToMessageId } : {}) });
    return r.sessionId;
  }

  async commands(opts: Pick<StartOptions, "cwd" | "env" | "claudePath">): Promise<SlashCommand[]> {
    const input = new AsyncQueue<SDKUserMessage>();
    const ac = new AbortController();
    const q = query({
      prompt: input,
      options: { cwd: opts.cwd, env: opts.env, pathToClaudeCodeExecutable: opts.claudePath, settingSources: ["user", "project", "local"], strictMcpConfig: true, persistSession: false, abortController: ac },
    });
    return this.oneShot(tr().core.claude.oneShotCommands, q, ac, q.supportedCommands().then((list) => list.map(toCommand)), () => input.end());
  }

  async complete(prompt: string, opts: CompleteOptions): Promise<string> {
    const ac = new AbortController();
    const q = query({
      prompt,
      options: {
        cwd: opts.cwd,
        env: opts.env,
        model: opts.model,
        ...(opts.effort ? { effort: opts.effort } : {}),
        pathToClaudeCodeExecutable: opts.claudePath,
        tools: [],
        maxTurns: 1,
        settingSources: [],
        persistSession: false,
        abortController: ac,
      },
    });
    const meter = meterKey(`complete:${opts.purpose ?? "other"}`);
    const work = (async () => {
      let text = "";
      for await (const m of q) {
        tokenMeter.observe(meter, m);
        if (m.type === "result") {
          if (m.subtype !== "success") throw new Error(tr().core.claude.noAnswer(m.subtype));
          text = m.result;
        }
      }
      return text;
    })();
    return this.oneShot(tr().core.claude.oneShotAnswer, q, ac, work);
  }

  async completeJson(prompt: string, schema: Record<string, unknown>, opts: CompleteOptions): Promise<unknown> {
    const ac = new AbortController();
    const q = query({
      prompt,
      options: {
        cwd: opts.cwd,
        env: opts.env,
        model: opts.model,
        pathToClaudeCodeExecutable: opts.claudePath,
        tools: [],
        outputFormat: { type: "json_schema", schema },
        // The structured answer is delivered through a tool call: one turn for it plus room for a retry.
        maxTurns: 3,
        settingSources: [],
        persistSession: false,
        abortController: ac,
      },
    });
    const meter = meterKey(`complete:${opts.purpose ?? "other"}`);
    const work = (async () => {
      let out: unknown;
      for await (const m of q) {
        tokenMeter.observe(meter, m);
        if (m.type === "result") {
          if (m.subtype !== "success") throw new Error(tr().core.claude.noAnswer(m.subtype));
          out = m.structured_output;
        }
      }
      if (out === undefined) throw new Error(tr().core.claude.noStructuredAnswer);
      return out;
    })();
    return this.oneShot(tr().core.claude.oneShotAnswer, q, ac, work);
  }

  async planUsage(opts: Pick<StartOptions, "cwd" | "env" | "claudePath">): Promise<PlanUsage> {
    const input = new AsyncQueue<SDKUserMessage>();
    const ac = new AbortController();
    const q = query({
      prompt: input,
      options: { cwd: opts.cwd, env: opts.env, pathToClaudeCodeExecutable: opts.claudePath, settingSources: [], persistSession: false, abortController: ac },
    });
    const usage = (q as unknown as UsageQuery).usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET;
    if (typeof usage !== "function") {
      input.end();
      q.close();
      throw new Error(tr().core.claude.usageUnavailable);
    }
    const planUsage = usage.call(q, { skipBehaviors: true }).then(async (raw: unknown) => ({ ...toPlanUsage(raw), rateLimitTier: await readRateLimitTier() }));
    return this.oneShot(tr().core.claude.oneShotUsage, q, ac, planUsage, () => input.end());
  }

  async probe(opts: Pick<StartOptions, "cwd" | "env" | "claudePath">): Promise<SDKControlInitializeResponse> {
    const input = new AsyncQueue<SDKUserMessage>();
    const ac = new AbortController();
    const q = query({
      prompt: input,
      options: {
        cwd: opts.cwd,
        env: opts.env,
        pathToClaudeCodeExecutable: opts.claudePath,
        settingSources: ["user"],
        // Models, commands and the account only: the user's MCP servers would start just to be ended again.
        strictMcpConfig: true,
        persistSession: false,
        abortController: ac,
      },
    });
    return this.oneShot("Claude-Code-Abfrage", q, ac, q.initializationResult(), () => input.end());
  }
}

/** The full context window Claude Code knows of (1M); a model with a smaller one is capped at its own. */
export const FULL_CONTEXT_WINDOW = 1_000_000;

/**
 * Settings that keep the auto-compact window at the full context. Since 2.1.334 Claude Code's per-model
 * "auto" window is about 400K on most 1M models; the SDK changelog names modelSettings.<model> as the way
 * back. The top-level value covers models not named (and a model switched to later); measured with
 * 2.1.337 it is capped at a model's own window (200K for claude-haiku-4-5).
 */
export function fullWindowSettings(models: string[]): { autoCompactWindow: number; modelSettings?: Record<string, { autoCompactWindow: number }> } {
  const named = [...new Set(models.map((m) => m.replace(/\[1m\]$/i, "")).filter((m) => /^claude-/i.test(m)))];
  return {
    autoCompactWindow: FULL_CONTEXT_WINDOW,
    ...(named.length ? { modelSettings: Object.fromEntries(named.map((m) => [m, { autoCompactWindow: FULL_CONTEXT_WINDOW }])) } : {}),
  };
}

/** What Claude Code tells an MCP tool about its call (checked with CLI 2.1.355; not in the SDK typings). */
function callInfo(extra: unknown): ToolCallInfo {
  const e = (extra ?? {}) as { signal?: unknown; _meta?: Record<string, unknown> };
  const id = e._meta?.["claudecode/toolUseId"];
  return { toolUseId: typeof id === "string" ? id : null, ...(e.signal instanceof AbortSignal ? { signal: e.signal } : {}) };
}

/** The FORGE tools as an in-process MCP server. */
function forgeServer(tools: SessionTool[]) {
  return createSdkMcpServer({
    name: FORGE_MCP,
    version: "1.0.0",
    tools: tools.map((t) =>
      sdkTool(t.name, t.description, t.shape, async (args: Record<string, unknown>, extra: unknown) => {
        let out: string | ToolOutput;
        try {
          out = await t.run(args, callInfo(extra));
        } catch (e) {
          return { content: [{ type: "text" as const, text: tr().core.claude.toolError(e instanceof Error ? e.message : String(e)) }], isError: true };
        }
        const { text, images = [] } = typeof out === "string" ? { text: out } : out;
        return { content: [{ type: "text" as const, text }, ...images.map((i) => ({ type: "image" as const, data: i.data, mimeType: i.mimeType }))] };
      }, t.parallel ? { annotations: { readOnlyHint: true } } : undefined),
    ),
  });
}

/** SessionStart hook: tells Claude what FORGE offers in this session. */
function toCommand(c: { name: string; description: string; argumentHint?: string; builtin?: boolean }): SlashCommand {
  return { name: c.name, description: c.description ?? "", argumentHint: c.argumentHint ?? "", ...(c.builtin === true ? { builtin: true } : {}) };
}
