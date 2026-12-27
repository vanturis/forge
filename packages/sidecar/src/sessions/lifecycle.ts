import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { AGENT_NAMES, EffortLevel, enabledAgents, ForgeError, isTmpChat, leadAgent, providerDefaults, providerOf, TMP_CHAT_TAG, type AgentId, type Attachment, type Project, type ProviderId, type Session, type TextSpan } from "@forge/protocol";
import { replayText, surviving } from "../agents/history.js";
import type { AgentRuntime } from "../agents/index.js";
import { PROVIDER_BLOCKING_TAGS } from "./provider-tools.js";
import { fallbackFor, type ClaudeRuntime, type OutgoingMessage, type RuntimeSession, type SessionSink, type SessionTool, type StartOptions } from "../claude/runtime.js";
import { Normalizer } from "../claude/normalize.js";
import { locateClaude, sessionEnv } from "../claude/environment.js";
import type { SessionRecord } from "../persistence/db.js";
import { blockedTools, effectivePermissionMode, resolveProfile, type ProfileConfig, NO_PROMPTS_TAG, PROJECT_FILES_ONLY_TAG } from "../policy/profiles.js";
import { claudePlansDir } from "../policy/guard.js";
import type { ProjectManager } from "../projects/project-manager.js";
import { denyPending, type ApprovalGate } from "./approvals.js";
import { BUSY, closeLive, describeRuntimeError, endLive, isAuthFailure, remotePlaceholderTitle, titleFrom, type LiveSession } from "./live-session.js";
import { isInjected, type RemoteBridge } from "./remote-bridge.js";
import type { RuntimeCatalog } from "./runtime-catalog.js";
import type { SessionCore } from "./session-core.js";
import type { SessionStream } from "./stream.js";
import { startedAgents } from "./task-message.js";
import type { TurnAutomation } from "./turn-automation.js";
import type { BuiltTurn, MessageSource, TaskTurn, TurnDispatch } from "./turns.js";
import { tr } from "../i18n/index.js";

export interface StartParams {
  projectId: string;
  prompt: string;
  /** who leads the session; missing: Claude Code */
  agent?: AgentId;
  model?: string | null;
  effort?: string | null;
  planOnly?: boolean;
  resumeClaudeSessionId?: string;
  attachments?: Attachment[];
  /** names of providers in the prompt that are only words */
  plain?: TextSpan[];
}

export interface LifecycleParts {
  automation: TurnAutomation;
  remote: RemoteBridge;
  turns: TurnDispatch;
  approvals: ApprovalGate;
  stream: SessionStream;
  catalog: RuntimeCatalog;
  /** FORGE tools and start context for a session's CLI */
  sessionTools?: (rec: SessionRecord) => { tools: SessionTool[]; context: string } | null;
  /** something keeps the program from starting right now (it is being updated): resolves when it is over; null when nothing does */
  startHold?: (agent: AgentId) => Promise<void> | null;
}

/**
 * Every temporary chat works in a folder of its own inside the tmp project: the files an earlier chat left
 * are not in its view, and Claude Code keeps its transcripts and memory per folder.
 */
async function tmpChatDir(tmpDir: string, sessionId: string): Promise<string> {
  const dir = path.join(tmpDir, `chat-${sessionId.slice(0, 8)}`);
  try {
    await mkdir(dir, { recursive: true });
  } catch {
    throw new ForgeError("PATH_NOT_ACCESSIBLE", tr().system.projects.noAccess(dir));
  }
  return dir;
}

/** An effort Claude Code knows; other providers have levels of their own. */
const claudeEffort = (effort: string | null | undefined) => EffortLevel.safeParse(effort).data ?? null;

/** Starting, resuming, stopping and ending the CLI process of a session. */
export class SessionLifecycle {
  /** start/resume in progress per session; a second resume or send waits for it instead of starting another CLI */
  private attaching = new Map<string, Promise<unknown>>();
  /**
   * Sessions whose conversation Claude Code could not find to resume (resume_target_not_found); the next
   * message starts a new one. Only in memory: after a restart the CLI reports it once more.
   */
  private readonly lostConversations = new Set<string>();
  /** sessions whose program lacks a part of the chat: the last event it knows, null for none; read with the next message */
  private readonly behind = new Map<string, number | null>();
  private readonly automation: TurnAutomation;
  private readonly remote: RemoteBridge;
  private readonly turns: TurnDispatch;
  private readonly approvals: ApprovalGate;
  private readonly stream: SessionStream;
  private readonly catalog: RuntimeCatalog;
  private readonly sessionTools: LifecycleParts["sessionTools"];
  private readonly startHold: LifecycleParts["startHold"];

  constructor(
    private readonly core: SessionCore,
    private readonly projects: ProjectManager,
    private readonly runtime: ClaudeRuntime,
    parts: LifecycleParts,
  ) {
    this.automation = parts.automation;
    this.remote = parts.remote;
    this.turns = parts.turns;
    this.approvals = parts.approvals;
    this.stream = parts.stream;
    this.catalog = parts.catalog;
    this.sessionTools = parts.sessionTools;
    this.startHold = parts.startHold;
  }

  /** Programs of other providers that can lead a session; set once they are there (app.ts). */
  agents: AgentRuntime | null = null;

  /** The program that leads the session. For another provider also the check that it may work in this project. */
  private async programOf(agent: AgentId, tags: readonly string[], missing: string): Promise<string> {
    if (agent === "claude") {
      const settings = this.core.db.getSettings();
      if (!enabledAgents(settings).includes("claude")) throw new ForgeError("CONFLICT", tr().core.providers.disabled(AGENT_NAMES.claude));
      const claudePath = locateClaude(settings.claudePath);
      if (!claudePath) throw new ForgeError("CLAUDE_NOT_INSTALLED", missing);
      return claudePath;
    }
    const blocking = tags.find((t) => PROVIDER_BLOCKING_TAGS.includes(t));
    if (blocking) throw new ForgeError("POLICY_DENIED", tr().core.providers.blockedByTag(blocking));
    if (!this.agents) throw new ForgeError("NOT_FOUND", tr().core.providers.notInstalled(AGENT_NAMES[agent]));
    return this.agents.ready(agent);
  }

  /** Who leads sessions FORGE starts by itself (a merge conflict, failed checks): the same as new ones of the user. */
  private defaultAgent(): AgentId {
    return this.agents ? leadAgent(this.core.db.getSettings()) : "claude";
  }

  /** Model and effort of a new session: what the start names (null: the program's own), else the defaults of whoever leads it. */
  private choice(agent: AgentId, params: StartParams, project: Pick<Project, "defaultModel" | "defaultEffort" | "providerModels">) {
    const settings = this.core.db.getSettings();
    const own = agent === "claude" ? { model: project.defaultModel ?? settings.defaultModel ?? null, effort: project.defaultEffort ?? settings.defaultEffort ?? null } : providerDefaults(agent, project, settings.providers);
    const effort = agent === "claude" && params.effort ? (claudeEffort(params.effort) ?? undefined) : params.effort;
    return { model: params.model === undefined ? own.model : params.model, effort: effort === undefined ? own.effort : effort };
  }

  /** Runs `job` as the one start/resume of the session; others wait for it in resume(). */
  private async exclusive<T>(sessionId: string, job: () => Promise<T>): Promise<T> {
    const p = job();
    this.attaching.set(sessionId, p);
    try {
      return await p;
    } finally {
      if (this.attaching.get(sessionId) === p) this.attaching.delete(sessionId);
    }
  }

  async start(params: StartParams): Promise<Session> {
    // Awaited only when something holds, so a start keeps its timing otherwise.
    const agent = params.agent ?? (params.resumeClaudeSessionId ? "claude" : this.defaultAgent());
    const held = this.startHold?.(agent);
    if (held) await held;
    const { db } = this.core;
    const project = this.projects.requireExisting(params.projectId);
    const profile = resolveProfile(project.profile, project.tags);
    const claudePath = await this.programOf(agent, project.tags, tr().core.sessions.claudeNotFoundCheckPath);

    const now = new Date().toISOString();
    const { model, effort } = this.choice(agent, params, project);
    const planOnly = params.planOnly ?? project.tags.includes("plan-first");
    const permissionMode = effectivePermissionMode(profile, planOnly);
    const id = randomUUID();
    const rec: SessionRecord = {
      id,
      projectId: project.id,
      ...(agent !== "claude" ? { agent } : {}),
      claudeSessionId: params.resumeClaudeSessionId ?? null,
      cwd: isTmpChat(project) && !params.resumeClaudeSessionId ? await tmpChatDir(project.path, id) : project.path,
      title: titleFrom(params.prompt) || remotePlaceholderTitle(),
      archived: false,
      model,
      effort,
      profile: profile.id,
      permissionMode,
      status: "starting",
      apiKeySource: null,
      createdAt: now,
      updatedAt: now,
      lastError: null,
    };
    db.insertSession(rec);

    await this.exclusive(rec.id, async () => {
      if (params.resumeClaudeSessionId) await this.importHistory(rec.id, params.resumeClaudeSessionId, project.path, agent);
      // Idle sessions keep their CLI process but do not touch files; only busy ones can collide.
      const others = [...this.core.live.entries()].filter(([id, l]) => l.projectDir === project.path && BUSY.includes(db.getSession(id)?.status ?? "stopped")).length;
      let first: BuiltTurn | null;
      try {
        first = params.prompt ? await this.turns.build(rec.id, params.prompt, params.attachments ?? [], true, undefined, params.plain?.length ? { plain: params.plain } : undefined) : null;
      } catch (e) {
        db.updateSession(rec.id, { status: "error", lastError: e instanceof Error ? e.message : String(e) });
        throw e;
      }
      if (first) this.turns.record(rec.id, first);
      if (others > 0) {
        this.core.record(rec.id, { type: "status", status: "starting", detail: tr().core.sessions.othersInFolder(others) });
      }
      this.attach(rec, profile, claudePath, params.resumeClaudeSessionId ?? null, first?.msg ?? null);
    });
    return this.core.get(rec.id);
  }

  /** Continues a stored session (also after an app restart) with a new prompt. */
  async resume(sessionId: string, prompt: string | null, attachments: Attachment[] = [], source?: MessageSource, task?: TaskTurn): Promise<Session> {
    // A message to a running process starts nothing and goes through.
    const held = this.core.live.has(sessionId) ? null : this.startHold?.(this.core.db.getSession(sessionId)?.agent ?? "claude");
    if (held) await held;
    // A start/resume of this session is in flight (double Enter, UI and forge_control): wait for it, then send to it.
    for (let p = this.attaching.get(sessionId); p; p = this.attaching.get(sessionId)) await p.catch(() => {});
    if (this.core.live.has(sessionId)) return prompt === null ? this.core.get(sessionId) : this.turns.send(sessionId, prompt, attachments, source, task);
    const { db } = this.core;
    const rec = db.getSession(sessionId);
    if (!rec) throw new ForgeError("SESSION_NOT_FOUND", tr().core.sessions.notFound);
    // Without a conversation the program goes on from FORGE's own timeline: after a switch, or a branch it could not make.
    if (!rec.claudeSessionId && !rec.agent && !db.listEventsOfTypes(sessionId, ["assistant.text", "agent.switched"]).length) {
      throw new ForgeError("CLAUDE_RUNTIME", tr().core.sessions.noClaudeSessionId);
    }
    if (!existsSync(rec.cwd)) throw new ForgeError("PATH_NOT_ACCESSIBLE", tr().core.sessions.cwdGone(rec.cwd));
    const project = this.projects.requireExisting(rec.projectId);
    const profile = resolveProfile(project.profile, project.tags);
    const permissionMode = rec.permissionMode === "plan" ? "plan" : profile.permissionMode;
    const lost = this.lostConversations.delete(sessionId);
    const claudeSessionId = lost ? null : rec.claudeSessionId;
    await this.exclusive(sessionId, async () => {
      // Inside: a second message meanwhile has to find this start and wait for it.
      const claudePath = await this.programOf(rec.agent ?? "claude", project.tags, tr().core.sessions.claudeNotFound);
      const hold = this.automation.isBusy(sessionId);
      if (!lost) this.noteBehind(rec, claudeSessionId);
      const first = prompt === null ? null : await this.turns.build(sessionId, prompt, attachments, !hold, source, task);
      if (first) this.turns.record(sessionId, first);
      db.updateSession(sessionId, { status: "starting", lastError: null, permissionMode });
      // The session keeps its original cwd even if the project moved; path assignment stays stable.
      const live = this.attach({ ...rec, permissionMode, profile: profile.id }, profile, claudePath, claudeSessionId, hold || !first ? null : this.turns.withNote(sessionId, first.msg));
      if (first && hold) this.turns.hold(sessionId, live, first.msg);
    });
    return this.core.get(sessionId);
  }

  /**
   * Goes on from an earlier point with a new prompt (an edited message): the process ends, a new one
   * resumes the transcript up to `resumeAt` and gets the prompt. Without `resumeAt` the conversation
   * starts over. `beforePrompt` runs right before the prompt reaches the timeline.
   */
  async restartAt(sessionId: string, resumeAt: string | null, prompt: string, beforePrompt: () => void, plain: TextSpan[] = []): Promise<Session> {
    const held = this.startHold?.(this.core.db.getSession(sessionId)?.agent ?? "claude");
    if (held) await held;
    for (let p = this.attaching.get(sessionId); p; p = this.attaching.get(sessionId)) await p.catch(() => {});
    const { db } = this.core;
    const rec = db.getSession(sessionId);
    if (!rec) throw new ForgeError("SESSION_NOT_FOUND", tr().core.sessions.notFound);
    if (!existsSync(rec.cwd)) throw new ForgeError("PATH_NOT_ACCESSIBLE", tr().core.sessions.cwdGone(rec.cwd));
    const live = this.core.live.get(sessionId);
    if (live) {
      this.remote.drop(sessionId);
      this.automation.dropHeld(sessionId, tr().core.sessions.messageEdited);
      // The interrupt ends the turn cleanly and the transcript is written; the process need not take its 7 s to close.
      if (live.turnActive) await this.stop(sessionId);
      await endLive(live, 1_500);
      if (this.core.live.has(sessionId)) throw new ForgeError("SESSION_BUSY", tr().core.sessions.wontEnd);
    }
    const project = this.projects.requireExisting(rec.projectId);
    const profile = resolveProfile(project.profile, project.tags);
    const permissionMode = rec.permissionMode === "plan" ? "plan" : profile.permissionMode;
    const resume = resumeAt ? rec.claudeSessionId : null;
    await this.exclusive(sessionId, async () => {
      // Inside: a second message meanwhile has to find this start and wait for it.
      const claudePath = await this.programOf(rec.agent ?? "claude", project.tags, tr().core.sessions.claudeNotFound);
      beforePrompt();
      this.noteBehind(rec, resume);
      const hold = this.automation.isBusy(sessionId);
      const first = await this.turns.build(sessionId, prompt, [], !hold, undefined, plain.length ? { plain } : undefined);
      this.turns.record(sessionId, first);
      db.updateSession(sessionId, { status: "starting", lastError: null, permissionMode, ...(resume ? {} : { claudeSessionId: null }) });
      const next = { ...rec, claudeSessionId: resume, permissionMode, profile: profile.id };
      const started = this.attach(next, profile, claudePath, resume, hold ? null : this.turns.withNote(sessionId, first.msg), resume ? resumeAt : null);
      if (hold) this.turns.hold(sessionId, started, first.msg);
    });
    return this.core.get(sessionId);
  }

  /** Before a start: does the program lack a part of the chat? The others ask for the whole of it by themselves (agent-session.ts). */
  private noteBehind(rec: SessionRecord, resume: string | null) {
    this.behind.delete(rec.id);
    if (!resume) {
      if (!rec.agent) this.behind.set(rec.id, null);
      return;
    }
    // Without the tool calls: a long session has a hundred MB of them.
    const events = surviving(this.core.db.listEventsOfTypes(rec.id, ["message.edited", "assistant.text", "agent.switched"]));
    const last = events.findLast((e) => e.body.type === "agent.switched");
    if (last?.body.type !== "agent.switched" || last.body.since === null) return;
    // An answer since the switch: the program has read it.
    if (!events.some((e) => e.seq > last.seq && e.body.type === "assistant.text")) this.behind.set(rec.id, last.body.since);
  }

  /** What the session's program does not know of the chat yet, told once with the message `uuid`. */
  takeUnread(sessionId: string, uuid: string): string | null {
    const since = this.behind.get(sessionId);
    if (since === undefined) return null;
    this.behind.delete(sessionId);
    return replayText(this.core.db.listHistory(sessionId), uuid, since);
  }

  /**
   * Hands the session to another program. The old process ends; the new one starts with the next message and
   * reads the chat so far. One that led the session before goes on with its own conversation from then.
   */
  async switchAgent(sessionId: string, agent: AgentId, model: string | null): Promise<Session> {
    for (let p = this.attaching.get(sessionId); p; p = this.attaching.get(sessionId)) await p.catch(() => {});
    const { db } = this.core;
    await this.exclusive(sessionId, async () => {
      const rec = db.getSession(sessionId);
      if (!rec) throw new ForgeError("SESSION_NOT_FOUND", tr().core.sessions.notFound);
      const from = rec.agent ?? "claude";
      if (from === agent) return;
      const project = this.projects.requireExisting(rec.projectId);
      // Before anything changes: it may be switched off, not installed or not signed in.
      await this.programOf(agent, project.tags, tr().core.sessions.claudeNotFound);
      const live = this.core.live.get(sessionId);
      if (live) {
        this.remote.drop(sessionId);
        await endLive(live, 1_500);
        if (this.core.live.has(sessionId)) throw new ForgeError("SESSION_BUSY", tr().core.sessions.wontEnd);
      }
      const events = db.listHistory(sessionId);
      const lost = this.lostConversations.delete(sessionId);
      // What it was told but never answered it may not know: then it counts as left before that.
      const now = db.getSession(sessionId)!;
      const switched = surviving(events).findLast((e) => e.body.type === "agent.switched");
      const answered = !switched || surviving(events).some((e) => e.seq > switched.seq && e.body.type === "assistant.text");
      const knows = !answered && switched.body.type === "agent.switched" ? (switched.body.since ?? 0) : (events.at(-1)?.seq ?? 0);
      if (now.claudeSessionId && !lost) db.leaveConversation(sessionId, { agent: from, conversation: now.claudeSessionId, leftSeq: knows });
      // A conversation still holds what an edit took back since: that one is of no use any more.
      const back = db.leftConversations(sessionId).find((c) => c.agent === agent && !events.some((e) => e.body.type === "message.edited" && e.seq > c.leftSeq && e.body.fromSeq <= c.leftSeq));
      if (back) db.dropLeftConversation(sessionId, back.conversation);
      const choice = this.choice(agent, { projectId: rec.projectId, prompt: "", model }, project);
      db.setSessionContext(sessionId, null);
      db.updateSession(sessionId, { agent, claudeSessionId: back?.conversation ?? null, ...choice, fastMode: false, apiKeySource: null, status: "stopped", lastError: null });
      this.core.record(sessionId, { type: "agent.switched", from, to: agent, model: choice.model, since: back?.leftSeq ?? null });
      this.core.publish(db.getSession(sessionId));
    });
    return this.core.get(sessionId);
  }

  private attach(rec: SessionRecord, profile: ProfileConfig, claudePath: string, resume: string | null, first: OutgoingMessage | null, resumeAt: string | null = null): LiveSession {
    let markEnded = () => {};
    const ended = new Promise<void>((r) => (markEnded = r));
    const agent = rec.agent ?? "claude";
    const live: LiveSession = {
      agent,
      rt: null as unknown as RuntimeSession,
      normalizer: new Normalizer(resume ? startedAgents(this.core.db.listTaskEvents(rec.id)) : undefined),
      pending: new Map(),
      profile,
      projectDir: rec.cwd,
      interrupting: false,
      closing: false,
      turnActive: !!first,
      ended,
      markEnded,
      seenUuids: new Set(this.core.db.listUserMessageUuids(rec.id)),
      remoteTurn: null,
      background: new Map(),
      subagents: new Map(),
      taskToolUse: new Map(),
      context: null,
      suggestion: null,
      retry: null,
      thinkingTokens: null,
      thinkingBlock: 0,
      thinkingPublishedAt: 0,
      cliTurn: false,
      reloadPending: false,
      pluginsMissing: false,
      startupFailure: null,
    };
    this.core.live.set(rec.id, live);
    const sink = this.sinkFor(rec.id, live);
    let extra: { tools: SessionTool[]; context: string } | null;
    try {
      extra = this.sessionTools?.(rec) ?? null;
    } catch (e) {
      // Without FORGE tools the session still works as a plain Claude Code session; the timeline says why.
      extra = null;
      this.core.record(rec.id, { type: "status", status: "starting", detail: tr().core.sessions.forgeToolsUnavailable(e instanceof Error ? e.message : String(e)) });
    }
    const settings = this.core.db.getSettings();
    const tags = this.projects.get(rec.projectId).tags;
    try {
      live.rt = this.startProcess(agent, rec)(
        {
          cwd: rec.cwd,
          model: rec.model,
          effort: agent === "claude" ? claudeEffort(rec.effort) : rec.effort,
          fastMode: rec.fastMode === true,
          permissionMode: rec.permissionMode,
          resume,
          resumeAt,
          disallowedTools: blockedTools(profile, tags),
          env: {
            ...(agent === "claude" ? sessionEnv() : this.agents!.env()),
            ...(settings.subagentEffort ? { CLAUDE_CODE_SUBAGENT_EFFORT: settings.subagentEffort } : {}),
            // Also what lets an SDK session run a long MCP call as a background task (task_type "mcp_task").
            ...(settings.autoBackgroundTasks ? { CLAUDE_AUTO_BACKGROUND_TASKS: "1" } : {}),
            // Only lengthens: Claude Code keeps 30 min for anything lower and caps it at 2 h (measured with 2.1.337).
            ...(settings.bashBackgroundMinutes > 30 ? { BASH_DEFAULT_BACKGROUND_TIMEOUT_MS: String(settings.bashBackgroundMinutes * 60_000) } : {}),
            // system/session_state_changed: names a turn the CLI starts by itself before its first output.
            CLAUDE_CODE_EMIT_SESSION_STATE_EVENTS: "1",
            // Calls auto mode could not check end the turn as an error otherwise; FORGE shows them on the
            // tool card (permission_denials[].auto_mode_unchecked) and the turn ends normally.
            CLAUDE_CODE_DISABLE_UNCHECKED_ACTIONS_ERROR: "1",
          },
          idleCompaction: settings.idleCompaction,
          ...(settings.fullContextWindow ? { fullContextWindow: { models: [...this.catalog.modelIds(), ...(rec.model ? [rec.model] : [])] } } : {}),
          promptSuggestions: settings.promptSuggestions,
          // Plan mode needs its own approval (ExitPlanMode), which the CLI withholds together with the prompts.
          denyPrompts: tags.includes(NO_PROMPTS_TAG) && rec.permissionMode !== "plan",
          // A temporary chat starts like a ghost chat: nothing an earlier one noted to memory.
          ...(tags.includes(TMP_CHAT_TAG) ? { autoMemory: false } : {}),
          // The plan file of plan mode lies outside the project; without it a session could not finish a plan.
          ...(tags.includes(PROJECT_FILES_ONLY_TAG) ? { confineFiles: { allow: [claudePlansDir()] } } : {}),
          claudePath,
          firstMessage: first,
          fallbackModel: fallbackFor(rec.model),
          tools: extra?.tools,
          context: extra?.context ?? null,
        },
        sink,
      );
    } catch (e) {
      if (this.core.live.get(rec.id) === live) this.core.live.delete(rec.id);
      const msg = e instanceof Error ? e.message : String(e);
      this.core.record(rec.id, { type: "error", message: msg, retryable: true });
      this.core.setStatus(rec.id, "error", msg, { lastError: msg });
      throw new ForgeError("CLAUDE_RUNTIME", msg);
    }
    if (first) this.automation.noteTurnStart(rec.id);
    this.core.setStatus(rec.id, first ? "running" : "idle");
    if (this.remote.enabled()) void this.remote.bridge(rec.id);
    if (agent !== "claude") return live;
    live.rt
      .initialization()
      .then((init) => this.catalog.noteInitialization(init))
      .catch(() => {});
    return live;
  }

  /** The runtime of whoever leads: everything after it works on the same messages. */
  private startProcess(agent: AgentId, rec: SessionRecord): (o: StartOptions, sink: SessionSink) => RuntimeSession {
    if (agent === "claude") return (o, sink) => this.runtime.startSession(o, sink);
    return (o, sink) => this.agents!.startSession(agent satisfies ProviderId, { sessionId: rec.id, projectId: rec.projectId, history: (except) => replayText(this.core.db.listHistory(rec.id), except) }, o, sink);
  }

  private sinkFor(id: string, live: LiveSession): SessionSink {
    return {
      onMessage: (msg) => this.stream.handle(id, live, msg),
      onApproval: (req, signal) => this.approvals.fromCli(id, live, req, signal),
      onElicitation: (req, signal) => this.approvals.elicit(id, live, req, signal),
      preToolUse: (toolName, input, toolUseId) => this.approvals.guard(id, live, toolName, input, toolUseId),
      onInterrupt: (info) => this.stream.interrupted(id, live, info),
      onEnd: (error) => this.onEnd(id, live, error),
    };
  }

  private onEnd(id: string, live: LiveSession, error: Error | null) {
    live.markEnded();
    const current = this.core.live.get(id) === live;
    if (current) this.core.live.delete(id);
    denyPending(live, tr().core.sessions.sessionEnded);
    live.pending.clear();
    // Replaced by a newer process or shut down: the session's state belongs to someone else now.
    if (!current) return;
    this.remote.drop(id);
    this.stream.processEnded(id);
    if (live.turnActive) this.automation.noteUnfinished(id);
    this.automation.dropHeld(id, tr().core.sessions.sessionEnded);
    if (error) {
      const msg = live.agent === "claude" ? describeRuntimeError(error, live.startupFailure) : `${AGENT_NAMES[live.agent]}: ${error.message.slice(0, 2000)}`;
      // The next message starts a new conversation instead of asking for the lost one again.
      if (live.startupFailure === "resume_target_not_found") this.lostConversations.add(id);
      this.core.record(id, { type: "error", message: msg, retryable: true });
      this.core.setStatus(id, "error", msg, { lastError: msg });
      if (live.agent === "claude" && isAuthFailure(error.message)) this.core.emit({ event: "claude.authRequired", payload: { sessionId: id } });
    } else {
      this.core.setStatus(id, "stopped", live.endDetail ?? null);
    }
  }

  /** A start or resume of the session is in flight. */
  isAttaching(sessionId: string): boolean {
    return this.attaching.has(sessionId);
  }

  async stop(sessionId: string): Promise<Session> {
    const live = this.core.live.get(sessionId);
    const status = this.core.db.getSession(sessionId)?.status;
    // Idle: no turn to stop and no result would follow; "stopping" would stick.
    if (!live || !status || !BUSY.includes(status)) return this.core.get(sessionId);
    const dropped = this.automation.dropHeld(sessionId, "Gestoppt") + this.turns.cancelDeliveries(sessionId);
    if (!live.turnActive) {
      denyPending(live, "Gestoppt");
      if (dropped || status !== "idle") this.core.setStatus(sessionId, "idle", "Gestoppt");
      return this.core.get(sessionId);
    }
    live.interrupting = true;
    denyPending(live, "Gestoppt");
    this.core.setStatus(sessionId, "stopping");
    try {
      await live.rt.interrupt();
      // The turn may have ended just before the interrupt: no result follows, so the flag must not leak into the next turn.
      if (!live.turnActive && live.interrupting) {
        live.interrupting = false;
        if (this.core.live.get(sessionId) === live && this.core.db.getSession(sessionId)?.status === "stopping") this.core.setStatus(sessionId, "idle", "Gestoppt");
      }
    } catch (e) {
      // If interrupt fails the process is in a bad state: end it so the UI is never stuck.
      closeLive(live);
      this.core.record(sessionId, { type: "error", message: tr().core.sessions.stopFailed(describeRuntimeError(e)), retryable: false });
    }
    return this.core.get(sessionId);
  }

  close(sessionId: string, detail?: string): Session {
    const live = this.core.live.get(sessionId);
    if (live && !live.closing) {
      if (detail) live.endDetail = detail;
      closeLive(live);
    }
    return this.core.get(sessionId);
  }

  /** Ends all open sessions of the given projects and waits until their CLI processes are gone. */
  async closeProject(projectIds: string[]) {
    const ids = new Set(projectIds);
    const open = [...this.core.live].filter(([id]) => ids.has(this.core.db.getSession(id)?.projectId ?? ""));
    for (const [id] of open) this.remote.drop(id);
    // A worktree must not be removed while a claude.exe still works in it.
    await Promise.all(open.map(([, l]) => endLive(l)));
  }

  /**
   * Removes a session from FORGE: ends its process, deletes the timeline and, if asked, the CLI
   * transcript. Without the transcript deletion it shows up again as a terminal session.
   * The approval audit log is kept.
   */
  async delete(sessionId: string, deleteTranscript: boolean) {
    const rec = this.core.db.getSession(sessionId);
    if (!rec) throw new ForgeError("SESSION_NOT_FOUND", tr().core.sessions.notFound);
    const live = this.core.live.get(sessionId);
    if (live) {
      this.remote.drop(sessionId);
      await endLive(live);
      // Deleting the row while the process still reports would break its event writes.
      if (this.core.live.has(sessionId)) throw new ForgeError("SESSION_BUSY", tr().core.sessions.wontEnd);
    }
    let transcriptDeleted = false;
    if (deleteTranscript && rec.claudeSessionId && !rec.agent) {
      try {
        await this.runtime.deleteTranscript(rec.claudeSessionId, rec.cwd);
        transcriptDeleted = true;
      } catch (e) {
        if (!/not found/i.test(e instanceof Error ? e.message : String(e))) {
          throw new ForgeError("CLAUDE_RUNTIME", tr().core.sessions.transcriptNotDeleted(describeRuntimeError(e)));
        }
      }
    }
    await this.agents?.images?.forget(sessionId);
    const provider = providerOf(rec.agent);
    if (deleteTranscript && rec.claudeSessionId && provider && this.agents) {
      // The program may be gone or signed out; the session goes all the same.
      transcriptDeleted = await this.agents.deleteConversation(provider, rec.claudeSessionId, existsSync(rec.cwd) ? rec.cwd : process.cwd()).then(() => true, () => false);
    }
    if (deleteTranscript) await this.deleteLeft(rec);
    this.automation.forget(sessionId);
    return { deleted: this.core.db.deleteSession(sessionId), transcriptDeleted };
  }

  /** The conversations with programs that led the session earlier; one that is gone already keeps nothing from being deleted. */
  private async deleteLeft(rec: SessionRecord) {
    const cwd = existsSync(rec.cwd) ? rec.cwd : process.cwd();
    for (const { agent, conversation } of this.core.db.leftConversations(rec.id)) {
      const provider = providerOf(agent);
      await (provider ? this.agents?.deleteConversation(provider, conversation, cwd) : this.runtime.deleteTranscript(conversation, rec.cwd))?.catch(() => {});
    }
  }

  /**
   * Ends all CLI processes. The sessions become "interrupted" like after a crash, so they show up as
   * resumable after the next start. Open approvals are denied while the DB is still open.
   */
  shutdown(reason = tr().core.sessions.forgeQuitting) {
    const entries = [...this.core.live];
    this.core.live.clear();
    for (const [id, l] of entries) {
      l.closing = true;
      denyPending(l, reason);
      try {
        l.rt.close();
      } catch {
        /* process may already be gone */
      }
      this.core.db.updateSession(id, { status: "interrupted" });
    }
  }

  /** Imports the transcript of a session started outside FORGE so the timeline is complete. */
  private async importHistory(sessionId: string, claudeSessionId: string, dir: string, agent: AgentId) {
    const provider = providerOf(agent);
    try {
      if (provider) {
        for (const body of (await this.agents?.history(provider, claudeSessionId, dir)) ?? []) this.core.record(sessionId, body);
        return;
      }
      const msgs = await this.runtime.sessionHistory(claudeSessionId, dir);
      const n = new Normalizer();
      for (const m of msgs) {
        const mm = m as Record<string, unknown>;
        if (mm.type === "user" && !isInjected(mm)) {
          const content = (mm.message as Record<string, unknown> | undefined)?.content;
          if (typeof content === "string") this.core.record(sessionId, { type: "user.message", text: content, ...(typeof mm.uuid === "string" ? { uuid: mm.uuid } : {}) });
        }
        for (const body of n.normalize(m)) if (body.type !== "assistant.delta") this.core.record(sessionId, body);
      }
    } catch (e) {
      this.core.record(sessionId, { type: "error", message: tr().core.sessions.historyNotImported(describeRuntimeError(e)), retryable: false });
    }
  }
}
