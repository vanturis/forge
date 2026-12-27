import { randomUUID } from "node:crypto";
import os from "node:os";
import path from "node:path";
import type {
  AgentId,
  Attachment,
  ContextUsage,
  ExternalSession,
  KnowledgeEntry,
  PermissionMode,
  PlanUsage,
  RateLimitState,
  RemoteState,
  RuntimeInfo,
  ServerEvent,
  Session,
  SessionUsage,
  SlashCommand,
  PendingRequest,
  TextSpan,
} from "@forge/protocol";
import { AGENT_NAMES, EffortLevel, ForgeError, hasFastMode, idleClosedDetail, isTmpChat, providerOf, shiftSpans } from "@forge/protocol";
import type { ClaudeRuntime } from "../claude/runtime.js";
import { UploadStore } from "../claude/uploads.js";
import { describeUsage, limitWarning } from "../claude/usage.js";
import { SAMPLE_MAX_AGE_MS } from "../claude/usage-forecast.js";
import { sessionUsage } from "../claude/session-usage.js";
import { ContextRecovery } from "./context-recovery.js";
import { findTask, taskNote, type TaskQuery } from "./task-message.js";
import { QUESTION_EVENT_TYPES, sessionQuestions } from "./session-questions.js";
import { subagentEvents } from "./subagent-history.js";
import { messageImagesOf, transcriptImagesOf } from "./transcript-images.js";
import { claudeHome } from "../config/claude-config.js";
import { IdleClose, memoryIsLow } from "./idle-close.js";
import { HISTORY_PAGE_LIMIT, type Db, type SessionRecord } from "../persistence/db.js";
import type { GitEngine } from "../git/git.js";
import type { KnowledgeOverlap } from "../knowledge/knowledge.js";
import type { ProjectManager } from "../projects/project-manager.js";
import { ApprovalGate } from "./approvals.js";
import { AutoContinue } from "./auto-continue.js";
import { ClaudeAssist } from "./claude-assist.js";
import { SessionLifecycle, type StartParams } from "./lifecycle.js";
import { BUSY } from "./live-session.js";
import type { ControlToolset } from "./forge-control.js";
import { KnowledgeCare } from "../knowledge/care.js";
import { AgentRegistry, forgeSessionTools, type DailyReportText, type ProjectToolDeps } from "./forge-tools.js";
import type { ConfirmRequest, ProjectAdminDeps, ProjectRpc } from "./project-admin.js";
import { mentionedDirs, mentionNote } from "./project-refs.js";
import { messageImages } from "../agents/agent-session.js";
import { replayText } from "../agents/history.js";
import type { AgentRuntime } from "../agents/index.js";
import { TurnSnapshots } from "../agents/snapshots.js";
import { providerNote, type ProviderToolDeps } from "./provider-tools.js";
import { WorktreeService } from "../automation/worktrees.js";
import type { WorktreeSetup } from "../automation/worktree-setup.js";
import type { AgentFinisher } from "../automation/agent-finish.js";
import { AgentAutoMerge, autoMergeOn } from "../automation/agent-auto-merge.js";
import { AgentReturn } from "./agent-return.js";
import { pruneSubagentWorktrees } from "../automation/subagent-worktrees.js";
import { UiCompareService, type UiCompareDeps } from "../preview/ui-compare.js";
import { PermissionModes } from "./permission-mode.js";
import { RateLimitTracker } from "./rate-limit.js";
import { RemoteBridge } from "./remote-bridge.js";
import { RuntimeCatalog } from "./runtime-catalog.js";
import { SessionCore } from "./session-core.js";
import { SessionStream } from "./stream.js";
import { TitleRefresh } from "./titles.js";
import { TurnAutomation } from "./turn-automation.js";
import { TurnDispatch, type MessageSource } from "./turns.js";
import { UpdateResume } from "./update-resume.js";
import { de } from "../i18n/de/index.js";
import { tr } from "../i18n/index.js";

/** Entry point for everything session related; wires the session modules and keeps the public API in one place. */
/** how long a scan of terminal transcripts is reused */
const EXTERNAL_CACHE_MS = 20_000;
const OTHERS_CACHE_MS = 30_000;
/** after the start, so deleting leftover agent folders does not compete with opening the app */
const REMAINS_DELAY_MS = 15_000;

/** German wording, as the tests have it; what is sent comes from tr().core.sessions.handoffCompact. */
export const HANDOFF_COMPACT = de.core.sessions.handoffCompact;

export class SessionService {
  private readonly core: SessionCore;
  private readonly assist: ClaudeAssist;
  private readonly catalog: RuntimeCatalog;
  private readonly clock: () => number;
  private readonly automation: TurnAutomation;
  private readonly remote: RemoteBridge;
  private readonly turns: TurnDispatch;
  private readonly modes: PermissionModes;
  private readonly approvals: ApprovalGate;
  private readonly lifecycle: SessionLifecycle;
  private readonly autoContinue: AutoContinue;
  private readonly updateResume: UpdateResume;
  private readonly limits: RateLimitTracker;
  private readonly titles: TitleRefresh;
  private readonly agents: AgentRegistry;
  private readonly worktrees: WorktreeService;
  private readonly idle: IdleClose;
  /** brings the session that started parallel agents back when they are done */
  private readonly agentReturn: AgentReturn;
  /** the session a phone call is about; set by app.ts once the phone exists */
  private callFocus: () => string | null = () => null;
  /** every message that reached a session, from FORGE or the Claude app (template learning) */
  private messageSeen: (source?: string) => void = () => {};
  /** knowledge and dev tools; set by app.ts once those services exist */
  private projectDeps: ProjectToolDeps | null = null;
  /** merges or discards agents; set by app.ts, it needs this service itself */
  private agentFinisher: AgentFinisher | null = null;
  /** merges finished agents in projects with auto-merge; built with the finisher */
  private agentAutoMerge: AgentAutoMerge | null = null;
  /** before/after screenshots around turns that change UI files; set by app.ts once the preview exists */
  private uiCompare: UiCompareService | null = null;
  /** the daily report as text for the tool daily_report; set by app.ts, the report needs this service */
  private dailyReport: DailyReportText | null = null;
  /** manage_projects and remove_project; set by app.ts, they go through the RPC handlers */
  private projectAdmin: ProjectAdminDeps | null = null;
  /** other AI providers for ask_provider, delegate_task and generate_image; set by app.ts */
  private providers: ProviderToolDeps | null = null;
  /** live collaboration with other FORGE installations; set by app.ts, it needs this service itself */
  private startHold: (agent: AgentId) => Promise<void> | null = () => null;

  constructor(
    private readonly db: Db,
    private readonly projects: ProjectManager,
    private readonly git: GitEngine,
    private readonly runtime: ClaudeRuntime,
    emit: (e: ServerEvent) => void,
    /** wall clock; tests move it to simulate waiting and sleep */
    now: () => number = Date.now,
    /** where long texts and large attachments go for Claude to read; app.ts puts it into the data folder */
    uploads: UploadStore = new UploadStore(path.join(os.tmpdir(), "forge-uploads")),
  ) {
    this.clock = now;
    const core = (this.core = new SessionCore(db, emit));
    const worktrees = (this.worktrees = new WorktreeService(git, projects));
    this.agents = new AgentRegistry(db);
    const record = core.record.bind(core);
    this.limits = new RateLimitTracker(emit, now);
    this.assist = new ClaudeAssist(db, projects, git, runtime);
    this.catalog = new RuntimeCatalog(core, projects, runtime, now);
    this.automation = new TurnAutomation(db, projects, git, {
      record,
      emit,
      suggestCommitMessage: (projectId, paths) => this.assist.suggestCommitMessage(projectId, paths),
      testEnv: (projectId) => this.projectDeps?.dev.testCommandEnv(projectId) ?? {},
      turnDone: async (id, testsOk) => {
        await this.agentTurnDone(id, testsOk);
        // Agents done while this session worked come in now, after its own commit and the merges it made room for.
        this.agentReturn.turnDone(id);
        await this.pruneSubagents(git, id);
        await this.care?.turnDone(id);
      },
      turnStarted: (id) => this.uiCompare?.turnStarted(id),
    });
    this.remote = new RemoteBridge(db, projects, runtime, {
      live: (id) => core.live.get(id),
      liveIds: () => [...core.live.keys()],
      record,
      emit,
      turnStarted: (id, live, fromRemote) => this.turns.cliTurnStarted(id, live, fromRemote),
      userMessage: (id, text) => {
        this.turns.titleFromFirstMessage(id, text);
        this.titles.note(id, text, "remote");
        this.messageSeen("remote");
      },
    });
    this.titles = new TitleRefresh(core, runtime, this.assist, this.remote, now, (rec, title) => {
      const provider = providerOf(rec.agent);
      return provider && rec.claudeSessionId ? this.lifecycle.agents?.renameConversation(provider, rec.claudeSessionId, rec.cwd, title) : undefined;
    });
    this.turns = new TurnDispatch(core, this.automation, this.remote, {
      resume: (id, text, attachments, source, task) => this.lifecycle.resume(id, text, attachments, source, task),
      userMessage: (id, text, source) => {
        this.titles.note(id, text, source);
        this.messageSeen(source);
      },
      spill: (name, data) => uploads.write(name, data),
      keepImages: async (sessionId, uuid, images) => this.lifecycle.agents?.images?.keep(sessionId, messageImages(uuid), images),
      note: (id) => this.agentReturn.takeNote(id),
      unread: (id, uuid) => this.lifecycle.takeUnread(id, uuid),
      mentions: (id, text) => {
        const rec = db.getSession(id);
        return rec ? mentionNote(projects, rec.projectId, text) : null;
      },
      providers: (id, text, plain) => {
        const rec = db.getSession(id);
        // Only Claude has the tools to hand work on.
        return rec && this.providers ? providerNote(text, this.providers.service, db.getProject(rec.projectId)?.tags ?? [], rec.agent, plain) : Promise.resolve(null);
      },
    });
    this.agentReturn = new AgentReturn({
      db,
      parentOf: (id) => {
        const rec = db.getSession(id);
        return rec ? this.agents.parent(rec) : null;
      },
      children: (id) => this.agents.children(id),
      busy: (id) => {
        const live = core.live.get(id);
        return (
          [...BUSY, "stopping"].includes(db.getSession(id)?.status ?? "stopped") ||
          this.automation.isBusy(id) ||
          this.turns.isSending(id) ||
          this.lifecycle.isAttaching(id) ||
          (live?.pending.size ?? 0) > 0
        );
      },
      hasBackground: (id) => (core.live.get(id)?.background.size ?? 0) > 0,
      send: (id, text, turn) => this.turns.send(id, text, [], "auto", turn),
      record,
      done: (id) => emit({ event: "session.done", payload: { sessionId: id } }),
      track: (p) => this.automation.track(p),
    });
    this.modes = new PermissionModes(core, projects, { reopen: (id) => this.lifecycle.resume(id, null) });
    this.approvals = new ApprovalGate(core, git, {
      abortReason: (id) => this.remote.abortReason(id),
      cliSupports: (capability) => this.catalog.cliSupports(capability),
      syncPermissionMode: (id, mode) => this.modes.sync(id, mode),
      projectTags: (id) => {
        const rec = db.getSession(id);
        return (rec && db.getProject(rec.projectId)?.tags) ?? [];
      },
      mentionedDirs: (id) => mentionedDirs(db, projects, id),
      ownServerHint: async (id, command) => {
        const rec = db.getSession(id);
        if (!rec || !this.projectDeps || isTmpChat(projects.get(rec.projectId))) return null;
        return this.projectDeps.dev.ownServerHint(rec.projectId, command, rec.cwd);
      },
    });
    this.autoContinue = new AutoContinue(
      db,
      {
        record,
        publish: (id) => core.publish(db.getSession(id)),
        enabled: () => db.getSettings().autoContinueAfterLimit,
        planUsage: (id) => this.planUsageOf(db.getSession(id)?.agent, true),
        isBusy: (id) => [...BUSY, "stopping"].includes(db.getSession(id)?.status ?? "stopped"),
        send: (id, text) => this.lifecycle.resume(id, text, [], "auto"),
        track: (p) => this.automation.track(p),
      },
      now,
    );
    this.updateResume = new UpdateResume(
      db,
      {
        live: () =>
          [...core.live].map(([id, l]) => ({ id, working: l.turnActive || l.background.size > 0 || l.subagents.size > 0 })),
        isLive: (id) => core.live.has(id),
        record,
        resume: (id, prompt) => this.lifecycle.resume(id, prompt, [], prompt === null ? undefined : "auto"),
        track: (p) => this.automation.track(p),
        version: process.env.FORGE_APP_VERSION ?? null,
      },
      now,
    );
    // User messages arrive from FORGE, the phone and the Claude app; each one ends a pending plan.
    this.idle = new IdleClose(
      {
        minutes: () => db.getSettings().idleCloseMinutes,
        lowMemory: () => this.lowMemory(),
        liveIds: () => [...core.live.keys()],
        inUse: (id) => this.inUse(id),
        close: (id) => this.lifecycle.close(id, idleClosedDetail()),
      },
      now,
    );
    core.onRecord = (id, body) => {
      this.idle.touch(id);
      if (body.type === "user.message" && body.source !== "auto") this.autoContinue.userInput(id);
      // Messages that do not come through send() (the Claude app, a returning agent): Claude Code drops its own mark with the prompt.
      if (body.type === "user.message" && this.db.getSession(id)?.archived) this.core.publish(this.db.updateSession(id, { archived: false }));
      if (body.type === "tool.use") this.uiCompare?.toolUsed(id, body.name, body.input);
      else if (body.type === "turn.result") this.uiCompare?.turnEnded(id);
      else if (body.type === "status" && (body.status === "stopped" || body.status === "error")) {
        this.uiCompare?.drop(id);
        this.providers?.runs.stopSession(id);
      }
    };
    const stream = new SessionStream(core, {
      automation: this.automation,
      remote: this.remote,
      turns: this.turns,
      modes: this.modes,
      catalog: this.catalog,
      autoContinue: this.autoContinue,
      limits: this.limits,
      recovery: new ContextRecovery(core, this.turns, (p) => this.automation.track(p)),
    });
    this.lifecycle = new SessionLifecycle(core, projects, runtime, {
      automation: this.automation,
      remote: this.remote,
      turns: this.turns,
      approvals: this.approvals,
      stream,
      catalog: this.catalog,
      startHold: (agent) => this.startHold(agent),
      sessionTools: (rec) =>
        forgeSessionTools(rec, {
          db,
          projects,
          worktrees,
          agents: this.agents,
          start: (p) => this.start(p),
          send: (id, text) => this.send(id, text),
          record,
          emit,
          project: this.projectDeps,
          finisher: this.agentFinisher,
          report: this.dailyReport,
          admin: this.projectAdmin,
          control: this.control && { toolset: this.control, confirm: (sessionId, req) => this.confirmInChat(sessionId, req) },
          providers: this.providers,
          usage: async () => describeUsage(await this.planUsageOf(rec.agent, false), rec.agent ? { status: "ok", limitType: null, resetsAt: null, utilization: null, updatedAt: null } : this.limits.state()),
          limitWarning: async () => limitWarning(await this.planUsageOf(rec.agent, false)),
        }),
    });
  }

  /** While `hold` returns a promise for a program, no session starts or resumes it; they wait for it. */
  useStartHold(hold: (agent: AgentId) => Promise<void> | null) {
    this.startHold = hold;
  }

  /** A session of the project or one of its worktrees works or waits for a decision. */
  projectBusy(projectId: string): boolean {
    const root = this.projects.all().find((p) => p.id === projectId)?.parentId ?? projectId;
    const ids = this.projects
      .all()
      .filter((p) => p.id === root || p.parentId === root)
      .map((p) => p.id);
    return ids.some((id) => this.db.listSessions(id).some((r) => BUSY.includes(r.status) && this.core.live.has(r.id)));
  }

  /** Knowledge and dev tools for sessions started from now on. */
  useProjectTools(deps: ProjectToolDeps) {
    this.projectDeps = deps;
    this.care = new KnowledgeCare({
      store: deps.knowledge,
      enabled: () => this.db.getSettings().knowledgeCare,
      project: (sessionId) => {
        const rec = this.db.getSession(sessionId);
        return (rec && this.projects.all().find((p) => p.id === rec.projectId)) ?? null;
      },
      busy: (projectId) => this.projectBusy(projectId),
      fix: (projectId, ctx) => this.assist.fixKnowledge(projectId, ctx),
      review: (projectId, ctx) => this.assist.reviewKnowledge(projectId, ctx),
      report: (sessionId, message, ids) => {
        if (!this.db.getSession(sessionId)) return;
        this.core.record(sessionId, { type: "automation", action: "knowledge", ok: true, message, hash: null, files: ids });
        this.automation.noteWork(sessionId, tr().core.knowledge.careNote(message));
      },
    });
  }

  /** Agents started from sessions (start_agent) get their worktree prepared like the main folder. */
  useWorktreeSetup(setup: WorktreeSetup) {
    this.worktrees.useSetup(setup);
  }

  /** Before/after screenshots of the web app around turns that change UI files. */
  useUiCompare(deps: Omit<UiCompareDeps, "enabled" | "session" | "record" | "emit" | "track">): UiCompareService {
    const core = this.core;
    this.uiCompare = new UiCompareService({
      ...deps,
      enabled: () => this.db.getSettings().uiCompare,
      session: (id) => this.db.getSession(id),
      record: core.record.bind(core),
      emit: core.emit,
      track: (p) => this.automation.track(p),
    });
    return this.uiCompare;
  }

  /** The tool daily_report for sessions started from now on. */
  useDailyReport(report: DailyReportText) {
    this.dailyReport = report;
  }

  /** Tools that reach other AI providers, for sessions started from now on, and their programs, which can lead a session themselves. */
  useProviders(deps: ProviderToolDeps, agents: AgentRuntime | null = null) {
    this.providers = deps;
    this.assist.tasks.useProviders(deps.service);
    this.lifecycle.agents = agents;
    if (agents) agents.checkElsewhere = (cwd, call) => this.approvals.guardElsewhere(cwd, call.name, call.input);
    if (agents) agents.snapshots = new TurnSnapshots(this.db, this.git, (id) => {
      const projectId = this.db.getSession(id)?.projectId;
      return !!projectId && this.projects.all().find((p) => p.id === projectId)?.gitEnabled === true;
    });
  }

  private care: KnowledgeCare | null = null;
  private control: ControlToolset | null = null;

  /** forge_info and forge_control for sessions started from now on. */
  useControl(toolset: ControlToolset) {
    this.control = toolset;
  }

  /** manage_projects and remove_project for sessions started from now on. */
  useProjectAdmin(rpc: ProjectRpc) {
    this.projectAdmin = { rpc, confirm: (sessionId, req) => this.confirmInChat(sessionId, req) };
  }

  /**
   * A yes/no question to the user as an approval card, in every profile. Stopping the session denies
   * it like any open prompt (denyPending).
   */
  private async confirmInChat(sessionId: string, req: ConfirmRequest): Promise<boolean> {
    const live = this.core.live.get(sessionId);
    if (!live) return false;
    const requestId = randomUUID();
    const d = await this.approvals.request(
      sessionId,
      live,
      { requestId, toolUseId: `forge-confirm-${requestId}`, toolName: req.toolName, input: req.input, title: req.title, description: req.description, reason: null, suppressAlwaysAllow: true },
      new AbortController().signal,
    );
    return d.behavior === "allow";
  }

  /**
   * The end of an agent's turn: auto-merge (in projects with it), then the agent's result to the session
   * that started it. Read before the merge, which removes the agent's session.
   */
  private async agentTurnDone(id: string, testsOk: boolean) {
    const rec = this.db.getSession(id);
    const parent = rec ? this.agents.parent(rec) : null;
    const project = rec ? this.projects.all().find((p) => p.id === rec.projectId) : null;
    const branch = parent && rec ? await this.worktrees.branchOf(rec.cwd).catch(() => null) : null;
    const snap = parent ? this.agentReturn.snapshot(id, branch) : null;
    const merge = (await this.agentAutoMerge?.turnDone(id, testsOk)) ?? null;
    if (!snap) return;
    // With auto-merge, no result means it did not decide: a new turn of the agent started meanwhile.
    if (!merge && this.agentAutoMerge && project?.parentId && autoMergeOn(this.projects, project)) return;
    // A message to the agent arrived meanwhile: its next end is reported.
    if (this.db.getSession(id) && this.agentReturnBusy(id)) return;
    this.agentReturn.finished(snap, merge, parent);
  }

  /** For the "done" notice: an agent's end brings its session back, so that turn's end tells. */
  agentWakes(id: string): boolean {
    return this.agentReturn.wakes(id);
  }

  agentsExpected(id: string): boolean {
    return this.agentReturn.expects(id);
  }

  private agentReturnBusy(id: string): boolean {
    return [...BUSY, "stopping"].includes(this.db.getSession(id)?.status ?? "stopped") || this.automation.isBusy(id) || this.turns.isSending(id);
  }

  private readonly pruning = new Set<string>();

  /** After a turn in a main project: Claude Code subagent worktrees whose work is merged go away. */
  private async pruneSubagents(git: GitEngine, sessionId: string) {
    const rec = this.db.getSession(sessionId);
    const project = rec ? this.projects.all().find((p) => p.id === rec.projectId) : null;
    if (!project?.exists || !project.gitEnabled || project.parentId || this.pruning.has(project.id)) return;
    this.pruning.add(project.id);
    try {
      await pruneSubagentWorktrees(git, project.path);
    } catch {
      // Tidying up only; the next turn tries again.
    } finally {
      this.pruning.delete(project.id);
    }
  }

  /** finish_agent for sessions started from now on, and auto-merge of finished agents. */
  useAgentFinisher(finisher: AgentFinisher) {
    this.agentFinisher = finisher;
    const core = this.core;
    this.agentAutoMerge = new AgentAutoMerge({
      db: this.db,
      projects: this.projects,
      finisher,
      record: core.record.bind(core),
      emit: core.emit,
      parentOf: (id) => {
        const rec = this.db.getSession(id);
        return rec ? this.agents.parent(rec) : null;
      },
      hasBackground: (id) => (core.live.get(id)?.background.size ?? 0) > 0,
      settled: (id, result) => this.agentReturn.settled(id, result),
    });
    // Remains of merges from before the start; later ones are cleared after every turn.
    const autoMerge = this.agentAutoMerge;
    setTimeout(() => void autoMerge.clearRemains().catch(() => null), REMAINS_DELAY_MS).unref?.();
  }

  // ---------- queries

  get(id: string): Session {
    return this.core.get(id);
  }

  /** The project's sessions without the archived ones, which come as their own list. */
  async list(projectId: string): Promise<{ sessions: Session[]; external: ExternalSession[]; archived: Session[] }> {
    const project = this.projects.get(projectId);
    const all = this.db.listSessions(projectId).map((r) => this.core.toSession(r));
    let external: ExternalSession[] = [];
    if (project.exists) {
      const jobs = (await this.providers?.runs.ownThreads().catch(() => null)) ?? [];
      const known = new Set<string | null>([...all.map((s) => s.claudeSessionId), ...this.db.leftConversationIds(projectId), ...jobs]);
      try {
        // What the terminal archived stays hidden here too.
        external = (await this.externalSessions(project.path)).filter((e) => !known.has(e.claudeSessionId) && !e.archived);
      } catch {
        external = [];
      }
      const others = this.externalOfOthers(project.path, projectId).filter((e) => !known.has(e.claudeSessionId));
      if (others.length) external = [...external, ...others].sort((a, b) => b.lastModified.localeCompare(a.lastModified));
    }
    return { sessions: all.filter((s) => !s.archived), external, archived: all.filter((s) => s.archived) };
  }

  /** Transcript scans per project folder, briefly cached: the list is asked for often, the files change rarely. */
  private readonly externalCache = new Map<string, { at: number; list: Promise<ExternalSession[]> }>();

  private readonly othersCache = new Map<string, { at: number; list: ExternalSession[] }>();

  /** Asking the other programs starts them, so the list shows what is known and comes again once they answered. */
  private externalOfOthers(dir: string, projectId: string): ExternalSession[] {
    const hit = this.othersCache.get(dir);
    if (this.lifecycle.agents && (!hit || Date.now() - hit.at > OTHERS_CACHE_MS)) {
      const list = hit?.list ?? [];
      this.othersCache.set(dir, { at: Date.now(), list });
      void this.lifecycle.agents.external(dir).then((next) => {
        this.othersCache.set(dir, { at: Date.now(), list: next });
        if (JSON.stringify(next) !== JSON.stringify(list)) this.core.emit({ event: "project.updated", payload: { projectId } });
      }, () => {});
    }
    return hit?.list ?? [];
  }

  private externalSessions(dir: string): Promise<ExternalSession[]> {
    const hit = this.externalCache.get(dir);
    if (hit && Date.now() - hit.at < EXTERNAL_CACHE_MS) return hit.list;
    const list = this.runtime.listSessions(dir);
    this.externalCache.set(dir, { at: Date.now(), list });
    list.catch(() => this.externalCache.delete(dir));
    return list;
  }

  /** Without `archived` the archive is left out; "only" lists just it, "all" both. */
  listAll(query?: string, status?: string, archived?: "only" | "all") {
    return this.db.listAllSessions(query, status, archived ?? "no").map((r) => ({ ...this.core.toSession(r), projectName: r.projectName }));
  }

  /** Sessions with a running CLI process, across all projects (for the session tabs). */
  listLive() {
    return [...this.core.live.keys()].flatMap((id) => {
      const rec = this.db.getSession(id);
      return rec ? [{ ...this.core.toSession(rec), projectName: this.projects.get(rec.projectId).name }] : [];
    });
  }

  /** What the sessions wait for the user with, the longest waiting first. */
  pendingRequests(): PendingRequest[] {
    return [...this.core.live]
      .flatMap(([id, live]) => {
        const rec = live.pending.size ? this.db.getSession(id) : null;
        if (!rec) return [];
        const projectName = this.projects.get(rec.projectId).name;
        return this.db.listEventsOfTypes(id, ["approval.request"]).flatMap(({ ts, body }) =>
          body.type === "approval.request" && live.pending.has(body.requestId)
            ? [{ sessionId: id, projectId: rec.projectId, projectName, title: rec.title, cwd: rec.cwd, ...(rec.agent ? { agent: rec.agent } : {}), ts, request: body }]
            : [],
        );
      })
      .sort((a, b) => a.ts.localeCompare(b.ts));
  }

  /** The newest events after afterSeq; older ones are paged with beforeSeq. */
  events(id: string, afterSeq?: number, beforeSeq?: number) {
    this.get(id);
    return this.db.listEvents(id, afterSeq, { beforeSeq, limit: HISTORY_PAGE_LIMIT });
  }

  questions(id: string) {
    this.get(id);
    return sessionQuestions(this.db.listEventsOfTypes(id, QUESTION_EVENT_TYPES));
  }

  /** Current context usage of a running session; without a process the last value measured. */
  async contextUsage(sessionId: string): Promise<ContextUsage | null> {
    const live = this.core.live.get(sessionId);
    if (!live) return this.db.getSessionContext(sessionId);
    try {
      live.context = await live.rt.contextUsage();
      this.db.setSessionContext(sessionId, live.context);
    } catch {
      /* keep the last known value */
    }
    return live.context;
  }

  // ---------- Claude Code runtime

  capabilities() {
    return this.catalog.capabilities();
  }

  planUsage(refresh: boolean): Promise<PlanUsage> {
    return this.catalog.planUsage(refresh);
  }

  /** The plan a session runs on: Claude's, or that of the provider that leads it. */
  private planUsageOf(agent: AgentId | undefined, refresh: boolean): Promise<PlanUsage> {
    const provider = providerOf(agent);
    return provider && this.lifecycle.agents ? this.lifecycle.agents.planUsage(provider, refresh) : this.catalog.planUsage(refresh);
  }

  /** Tokens of the session and its estimated share of each usage window. */
  async sessionUsage(sessionId: string): Promise<SessionUsage> {
    const { agent } = this.get(sessionId);
    const at = this.clock();
    // FORGE has no readings over time of the other plans, so it cannot tell the session's share.
    if (agent) return { ...sessionUsage(this.db.agentUsageTotals(sessionId), await this.planUsageOf(agent, false), [], [], sessionId, at), shareUnknown: true };
    const plan = await this.catalog.planUsage(false);
    const since = at - SAMPLE_MAX_AGE_MS;
    return sessionUsage(this.db.sessionUsageTotals(sessionId), plan, this.db.listUsageSamples(since), this.db.claudeCallsSince(new Date(since).toISOString()), sessionId, at);
  }

  runtimeInfo(): Promise<RuntimeInfo | null> {
    return this.catalog.runtimeInfo();
  }

  invalidateRuntimeInfo() {
    this.catalog.invalidate();
  }

  refreshClaudeLogin() {
    return this.catalog.refreshLogin();
  }

  commands(projectId: string | undefined, agent: AgentId = "claude"): Promise<SlashCommand[]> {
    if (agent === "claude") return this.catalog.commands(projectId);
    if (!this.lifecycle.agents) return Promise.resolve([]);
    return this.lifecycle.agents.commands(agent, projectId ? this.projects.requireExisting(projectId).path : process.cwd());
  }

  /** Who writes FORGE's short texts (commit messages, titles, summaries). */
  get tasks() {
    return this.assist.tasks;
  }

  suggestCommitMessage(projectId: string, paths?: string[]) {
    return this.assist.suggestCommitMessage(projectId, paths);
  }

  summarize(sessionId: string) {
    return this.assist.summarize(sessionId);
  }

  answerQuestion(question: string, sessions: Array<{ id: string; label: string }>) {
    return this.assist.answerQuestion(question, sessions);
  }

  summarizeDailyReport(prompt: string, cwd: string) {
    return this.assist.summarizeDailyReport(prompt, cwd);
  }

  suggestPullRequest(projectId: string) {
    return this.assist.suggestPullRequest(projectId);
  }

  draftKnowledgeMerge(projectId: string, entries: KnowledgeEntry[]) {
    return this.assist.mergeKnowledge(projectId, entries);
  }

  planKnowledgeMerge(projectId: string, entries: KnowledgeEntry[], pairs: KnowledgeOverlap[]) {
    return this.assist.planKnowledgeMerge(projectId, entries, pairs);
  }

  draftKnowledgeFix(projectId: string, ctx: Parameters<ClaudeAssist["fixKnowledge"]>[1]) {
    return this.assist.fixKnowledge(projectId, ctx);
  }

  // ---------- lifecycle

  start(params: StartParams): Promise<Session> {
    return this.lifecycle.start(params);
  }

  async resume(sessionId: string, prompt: string | null, attachments: Attachment[] = []): Promise<Session> {
    // Only an archived session waits here: the message must count as "being sent" right away (idle check).
    if (this.db.getSession(sessionId)?.archived) await this.archive(sessionId, false);
    return this.lifecycle.resume(sessionId, prompt, attachments);
  }

  async send(sessionId: string, text: string, attachments: Attachment[] = [], source?: MessageSource, plain?: TextSpan[]): Promise<Session> {
    if (this.db.getSession(sessionId)?.archived) await this.archive(sessionId, false);
    return this.turns.send(sessionId, text, attachments, source, plain?.length ? { plain } : undefined);
  }

  // ---------- archive

  /**
   * Moves a session into the archive or back. An archived session is left out of every list and keeps
   * its history. A working session is refused; an idle process ends, as after the idle time. Claude Code
   * gets the same mark, so the terminal hides the session too.
   */
  async archive(sessionId: string, archived: boolean): Promise<Session> {
    const rec = this.db.getSession(sessionId);
    if (!rec) throw new ForgeError("SESSION_NOT_FOUND", tr().core.sessions.notFound);
    if (rec.archived === archived) return this.get(sessionId);
    if (archived) {
      if (this.isWorking(sessionId)) throw new ForgeError("SESSION_BUSY", tr().core.sessions.archiveBusy);
      // A planned continuation would bring the session back by itself.
      this.autoContinue.cancel(sessionId, tr().core.sessions.autoContinueArchived);
      this.lifecycle.close(sessionId, tr().core.sessions.archivedDetail);
    }
    this.core.publish(this.db.updateSession(sessionId, { archived }));
    const left = this.db.leftConversations(sessionId).map((c) => ({ agent: c.agent, id: c.conversation }));
    for (const { agent, id } of [...(rec.claudeSessionId ? [{ agent: rec.agent, id: rec.claudeSessionId }] : []), ...left]) {
      // The program's own mark is an extra: without it the session is archived in FORGE all the same.
      const provider = providerOf(agent);
      await (provider ? this.lifecycle.agents?.archiveConversation(provider, id, rec.cwd, archived) : this.runtime.archiveTranscript(id, archived, rec.cwd))?.catch(() => {});
    }
    return this.get(sessionId);
  }

  /** A turn, an approval, background work or the work after a turn (tests, commit) is under way. */
  private isWorking(id: string): boolean {
    const live = this.core.live.get(id);
    if (this.agentReturnBusy(id) || this.lifecycle.isAttaching(id)) return true;
    return !!live && !live.closing && (live.turnActive || live.pending.size > 0 || live.background.size > 0 || live.subagents.size > 0);
  }

  stop(sessionId: string): Promise<Session> {
    this.autoContinue.cancel(sessionId, tr().core.sessions.autoContinueStopped);
    return this.lifecycle.stop(sessionId);
  }

  // ---------- automatic continuation after a usage limit

  cancelAutoContinue(sessionId: string): Session {
    this.get(sessionId);
    this.autoContinue.cancel(sessionId, tr().core.sessions.autoContinueCancelled);
    return this.get(sessionId);
  }

  /** Switching the setting off drops all pending plans right away instead of at the next check. */
  settingsChanged() {
    if (!this.db.getSettings().autoContinueAfterLimit) this.autoContinue.cancelAll(tr().core.sessions.autoContinueOff);
  }

  /** Starts the periodic checks (due continuations, passed limit resets, idle processes); the app calls this once. */
  startBackgroundChecks() {
    this.autoContinue.start(() => this.limits.tick());
    this.idle.start();
  }

  /** Ends the processes of idle sessions now; the periodic check calls the same. Returns their ids. */
  checkIdle(): string[] {
    return this.idle.check();
  }

  /** Hears of every message that reached a session; source "auto" for FORGE's own. */
  useMessageListener(listener: (source?: string) => void) {
    this.messageSeen = listener;
  }

  /** The phone tells which session a running call is about; its process stays open meanwhile. */
  useCallFocus(focus: () => string | null) {
    this.callFocus = focus;
  }

  /** Whether idle processes should end early; replaced in tests. */
  lowMemory: () => boolean = memoryIsLow;

  /** Something still needs the session's process, so the idle check leaves it open. */
  private inUse(id: string): boolean {
    const live = this.core.live.get(id);
    if (!live || live.closing) return true;
    if (live.turnActive || live.pending.size > 0 || live.background.size > 0 || live.subagents.size > 0) return true;
    if ([...BUSY, "stopping"].includes(this.db.getSession(id)?.status ?? "stopped")) return true;
    if (this.automation.isBusy(id) || this.lifecycle.isAttaching(id) || this.turns.isSending(id)) return true;
    if (this.db.getAutoContinue(id)?.dueAt) return true;
    if (this.callFocus() === id) return true;
    // A session waits for the parallel agents it started; their results reach it as messages.
    return this.db.listSessionChildren(id).some((c) => {
      const child = this.core.live.get(c);
      return !!child && (child.turnActive || child.background.size > 0 || BUSY.includes(this.db.getSession(c)?.status ?? "stopped"));
    });
  }

  /** Runs due continuations now; the periodic check calls the same. */
  checkAutoContinue() {
    return this.autoContinue.check();
  }

  rateLimit(): RateLimitState {
    return this.limits.state();
  }

  close(sessionId: string): Session {
    return this.lifecycle.close(sessionId);
  }

  closeProject(projectIds: string[]) {
    return this.lifecycle.closeProject(projectIds);
  }

  delete(sessionId: string, deleteTranscript: boolean) {
    // A deleted transcript must not come back as a terminal session from the cache.
    this.externalCache.clear();
    this.autoContinue.forget(sessionId);
    this.titles.forget(sessionId);
    this.agentReturn.forget(sessionId);
    this.uiCompare?.drop(sessionId);
    return this.lifecycle.delete(sessionId, deleteTranscript);
  }

  /**
   * Deletes every session outside the archive: what was put aside to keep goes only one by one.
   * In parallel, because each live one may wait about 10 s for its process to end.
   */
  async deleteAll(deleteTranscript: boolean) {
    const ids = this.db.listSessionIds().filter((id) => !this.db.getSession(id)?.archived);
    const results = await Promise.allSettled(ids.map((id) => this.delete(id, deleteTranscript)));
    const deleted = ids.filter((_, i) => results[i]!.status === "fulfilled");
    const reason = results.find((r): r is PromiseRejectedResult => r.status === "rejected")?.reason as unknown;
    const error = reason === undefined ? null : reason instanceof Error ? reason.message : String(reason);
    return { deleted, failed: ids.length - deleted.length, error };
  }

  shutdown() {
    const forUpdate = this.updateResume.noteShutdown();
    this.updateResume.stop();
    this.autoContinue.stop();
    this.idle.stop();
    this.titles.shutdown();
    this.agentAutoMerge?.dispose();
    this.lifecycle.shutdown(forUpdate ? tr().core.sessions.forgeUpdating : undefined);
  }

  // ---------- restart for an update

  /** The desktop shell ends FORGE for an update next (or, with false, does not after all). */
  prepareUpdateRestart(on: boolean) {
    return this.updateResume.prepare(on);
  }

  /** Sessions in a turn, waiting for the user in one, or with background work. */
  workingCount(): number {
    return this.updateResume.working();
  }

  /** Opens the sessions noted at the restart for an update; `holds` keeps them back while another step follows. */
  resumeAfterUpdate(holds?: () => boolean) {
    this.updateResume.start(holds);
  }

  /** Waits for post-turn work (tests, auto-commit) and other background work; used on shutdown and in tests. */
  drain() {
    return this.automation.drain();
  }

  /** Restores the files Claude changed after the given message (SDK file checkpointing). */
  async rewind(sessionId: string, messageUuid: string, dryRun: boolean) {
    const { agent, cwd } = this.get(sessionId);
    // Checkpoints and snapshots each cover only the turns of one program: going back past a switch would restore half of it.
    const events = this.db.listEventsOfTypes(sessionId, ["user.message", "agent.switched"]);
    const at = events.findIndex((e) => e.body.type === "user.message" && e.body.uuid === messageUuid);
    if (at >= 0 && events.slice(at).some((e) => e.body.type === "agent.switched")) return { canRewind: false, error: tr().core.providers.rewindSwitched, filesChanged: [], insertions: 0, deletions: 0 };
    const claude = async () => {
      if (!this.core.live.has(sessionId)) await this.resume(sessionId, null);
      const live = this.core.live.get(sessionId);
      if (!live) throw new ForgeError("SESSION_NOT_FOUND", tr().core.sessions.notActive);
      return live.rt;
    };
    const rt = agent ? null : await claude();
    if (this.db.getSession(sessionId)?.status === "running") throw new ForgeError("SESSION_BUSY", tr().core.sessions.stopBeforeReset);
    const r = rt ? await rt.rewindFiles(messageUuid, dryRun) : await this.lifecycle.agents!.rewind(sessionId, messageUuid, cwd, dryRun);
    if (!dryRun && r.canRewind) this.core.record(sessionId, { type: "files.rewound", toMessageUuid: messageUuid, filesChanged: r.filesChanged });
    if (!dryRun) {
      const rec = this.db.getSession(sessionId);
      if (rec) this.core.emit({ event: "project.updated", payload: { projectId: rec.projectId } });
    }
    return r;
  }

  /**
   * FORGE keeps the images of a message for 30 days (ToolImageStore); those of older ones are in the
   * transcript of Claude Code.
   */
  async images(sessionId: string, seq: number) {
    const rec = this.db.getSession(sessionId);
    if (!rec) throw new ForgeError("SESSION_NOT_FOUND", tr().core.sessions.notFound);
    const ev = this.db.getEvent(sessionId, seq);
    const body = ev?.body;
    const tool = body?.type === "tool.result" ? body.toolUseId : null;
    const message = body?.type === "user.message" ? body.uuid : null;
    if (!tool && !message) throw new ForgeError(rec.agent ? "NOT_FOUND" : "VALIDATION", rec.agent ? tr().core.sessions.imageMissing : tr().core.sessions.noAttachments);
    const kept = await this.lifecycle.agents?.images?.read(sessionId, tool || messageImages(message!));
    if (kept) return kept;
    return this.fromTranscripts(rec, (id) => (tool ? transcriptImagesOf(claudeHome(), id, rec.cwd, tool, null) : messageImagesOf(claudeHome(), id, rec.cwd, message!)));
  }

  /** The conversations the session had with Claude Code, the present one first. */
  private claudeConversations(rec: SessionRecord): string[] {
    const left = this.db.leftConversations(rec.id).flatMap((c) => (c.agent === "claude" ? [c.conversation] : []));
    return !rec.agent && rec.claudeSessionId ? [rec.claudeSessionId, ...left] : left;
  }

  /** Images from the first transcript of Claude Code that has them. */
  private async fromTranscripts<T>(rec: SessionRecord, read: (conversation: string) => Promise<T | null>): Promise<T> {
    const conversations = this.claudeConversations(rec);
    for (const id of conversations) {
      const images = await read(id);
      if (images) return images;
    }
    throw new ForgeError("NOT_FOUND", conversations.length || rec.agent ? tr().core.sessions.imageMissing : tr().core.sessions.imageNotYet);
  }

  /**
   * The images of one tool result, from the session's transcript or, for a call of a subagent, from the
   * subagent's own. Read straight from the transcript files (transcript-images.ts): they grow to hundreds of MB.
   */
  async toolImages(sessionId: string, toolUseId: string, agentToolUseId: string | null) {
    const rec = this.db.getSession(sessionId);
    if (!rec) throw new ForgeError("SESSION_NOT_FOUND", tr().core.sessions.notFound);
    const kept = await this.lifecycle.agents?.images?.read(sessionId, toolUseId);
    // The result reaches the transcript a moment after the event; the frontend asks again.
    return kept ?? this.fromTranscripts(rec, (id) => transcriptImagesOf(claudeHome(), id, rec.cwd, toolUseId, agentToolUseId));
  }

  /** Stops one background task or subagent of a running session. */
  async stopTask(sessionId: string, taskId: string) {
    const live = this.core.live.get(sessionId);
    if (!live) throw new ForgeError("SESSION_NOT_FOUND", tr().core.sessions.notActive);
    await live.rt.stopTask(taskId);
    return { ok: true };
  }

  /**
   * A message to a background task (subagent or command), running or ended. It goes to the session
   * like any message, with a note naming the task; sent mid-turn it joins the turn or waits as usual.
   */
  async messageTask(sessionId: string, q: TaskQuery, text: string, attachments: Attachment[] = []): Promise<Session> {
    if (!q.taskId && !q.toolUseId) throw new ForgeError("VALIDATION", tr().core.sessions.whichTask);
    this.get(sessionId);
    const live = this.core.live.get(sessionId) ?? null;
    const asked = [q.toolUseId, ...[...(live?.background.values() ?? []), ...(live?.subagents.values() ?? [])].map((t) => t.toolUseId)].filter((id): id is string => !!id);
    let target = findTask(this.core.db.listTaskEvents(sessionId, asked), live, q);
    // Named only in the text of an answer (a command moved to the background, an older session).
    if (!target?.ref.toolUseId) target = findTask(this.core.db.listTaskEvents(sessionId, asked, true), live, q);
    if (!target) throw new ForgeError("NOT_FOUND", tr().core.sessions.taskNotFound);
    return this.turns.send(sessionId, text, attachments, undefined, { ref: target.ref, note: taskNote(target) });
  }

  /** What a background command printed so far (its last 8 KiB). */
  async taskOutput(sessionId: string, taskId: string) {
    const live = this.core.live.get(sessionId);
    if (!live) throw new ForgeError("SESSION_NOT_FOUND", tr().core.sessions.notActive);
    return live.rt.taskOutput(taskId);
  }

  /** A subagent's steps from Claude Code's transcript, for a timeline that lacks them. */
  async subagentHistory(sessionId: string, toolUseId: string) {
    const rec = this.db.getSession(sessionId);
    if (!rec) throw new ForgeError("SESSION_NOT_FOUND", tr().core.sessions.notFound);
    for (const id of this.claudeConversations(rec)) {
      const messages = await this.runtime.subagentHistory(id, rec.cwd, toolUseId);
      if (messages) return { found: true, events: subagentEvents(sessionId, messages, toolUseId) };
    }
    return { found: false, events: [] };
  }

  /** A side question to the running session (/btw); stays out of the conversation and does not wait for the turn. */
  async sideQuestion(sessionId: string, question: string): Promise<{ answer: string | null }> {
    if (!this.db.getSession(sessionId)) throw new ForgeError("SESSION_NOT_FOUND", tr().core.sessions.notFound);
    const live = this.core.live.get(sessionId);
    if (!live) throw new ForgeError("SESSION_NOT_FOUND", tr().core.sessions.sideQuestionNotLive);
    return { answer: await live.rt.sideQuestion(question) };
  }

  /** Moves running foreground work into the background, so the turn goes on (Ctrl+B in the terminal). */
  async toBackground(sessionId: string, toolUseId?: string) {
    const live = this.core.live.get(sessionId);
    if (!live) throw new ForgeError("SESSION_NOT_FOUND", tr().core.sessions.notActive);
    return { moved: await live.rt.toBackground(toolUseId) };
  }

  /**
   * A branch of the conversation: a new session with the history before `beforeSeq` (a prompt of the
   * user), or the whole history without it. The original stays as it is. With `rewindFiles` the
   * files go back to the state before that prompt first (forked transcripts carry no checkpoints).
   * Branching before the very first prompt is a fresh session: `session` is null then.
   */
  async fork(sessionId: string, opts: { beforeSeq?: number; rewindFiles?: boolean }): Promise<{ session: Session | null; prompt: string | null; filesChanged: string[] | null }> {
    const rec = this.db.getSession(sessionId);
    if (!rec) throw new ForgeError("SESSION_NOT_FOUND", tr().core.sessions.notFound);
    if (BUSY.includes(rec.status)) throw new ForgeError("SESSION_BUSY", tr().core.sessions.stopBeforeFork);
    const switched = this.db.listEventsOfTypes(sessionId, ["agent.switched"]).at(-1)?.seq ?? 0;
    if (!rec.claudeSessionId && !rec.agent && !switched) throw new ForgeError("VALIDATION", tr().core.sessions.noClaudeHistory);
    /** the program has no conversation up to there: another one led then */
    let elsewhere = !rec.claudeSessionId;
    let prompt: string | null = null;
    let promptUuid: string | null = null;
    /** undefined: copy everything; null: nothing before the prompt */
    let upTo: string | null | undefined;
    if (opts.beforeSeq !== undefined) {
      const ev = this.db.getEvent(sessionId, opts.beforeSeq);
      if (ev?.body.type !== "user.message" || !ev.body.uuid) throw new ForgeError("VALIDATION", tr().core.sessions.cannotForkHere);
      prompt = ev.body.text;
      promptUuid = ev.body.uuid;
      if (opts.beforeSeq < switched) elsewhere = true;
      if (rec.agent || elsewhere) upTo = this.saidBefore(sessionId, opts.beforeSeq) ? promptUuid : null;
      else {
        const messages = (await this.runtime.sessionHistory(rec.claudeSessionId!, rec.cwd)) as Array<{ uuid?: unknown }>;
        const i = messages.findIndex((m) => m.uuid === promptUuid);
        if (i < 0) throw new ForgeError("VALIDATION", tr().core.sessions.messageGoneClear);
        upTo = i > 0 ? String(messages[i - 1]!.uuid) : null;
      }
    }
    let filesChanged: string[] | null = null;
    if (opts.rewindFiles && promptUuid) {
      const r = await this.rewind(sessionId, promptUuid, false);
      filesChanged = r.canRewind ? r.filesChanged : [];
    }
    if (upTo === null) return { session: null, prompt, filesChanged };
    const title = tr().core.sessions.forkTitle(rec.title ?? "Session");
    // Without a copy by its program the branch goes on from FORGE's timeline (lifecycle.ts, history).
    const provider = providerOf(rec.agent);
    const claudeSessionId = elsewhere
      ? null
      : provider
        ? this.lifecycle.agents
          ? await this.lifecycle.agents.fork(provider, rec.claudeSessionId!, rec.cwd, upTo ?? null)
          : null
        : await this.runtime.forkTranscript(rec.claudeSessionId!, rec.cwd, upTo ?? null, title);
    const now = new Date().toISOString();
    const branch = { ...rec, id: randomUUID(), claudeSessionId, title, archived: false, status: "stopped" as const, apiKeySource: null, createdAt: now, updatedAt: now, lastError: null };
    this.db.insertSession(branch);
    this.db.copyEvents(sessionId, branch.id, opts.beforeSeq);
    if (rec.agent || switched) this.db.copyTurnSnapshots(sessionId, branch.id);
    this.core.publish(branch);
    return { session: this.get(branch.id), prompt, filesChanged };
  }

  /**
   * Goes on with a long session in a new one. Every turn sends the whole history again, so a long
   * session costs more with each message. The new session gets a copy of Claude's transcript, and its
   * first turn is /compact with instructions for a handover: Claude Code writes the summary with the
   * full context, so nothing is lost that a transcript excerpt would miss. The chat of the new session
   * starts empty apart from a card linking back; the old session stays as it is.
   */
  async handoff(sessionId: string): Promise<Session> {
    const rec = this.db.getSession(sessionId);
    if (!rec) throw new ForgeError("SESSION_NOT_FOUND", tr().core.sessions.notFound);
    if (BUSY.includes(rec.status)) throw new ForgeError("SESSION_BUSY", tr().core.sessions.stopBeforeHandoff);
    if (!rec.claudeSessionId) throw new ForgeError("VALIDATION", tr().core.sessions.noClaudeHistory);
    const contextTokens = this.get(sessionId).context?.totalTokens ?? null;
    // A handoff of a handoff keeps one suffix, in whichever language the title got it.
    const title = tr().core.sessions.handoffTitle((rec.title ?? "Session").replace(/ \((?:Fortsetzung|continued)\)$/, ""));
    const provider = providerOf(rec.agent);
    const claudeSessionId = provider ? await this.lifecycle.agents!.fork(provider, rec.claudeSessionId, rec.cwd, null) : await this.runtime.forkTranscript(rec.claudeSessionId, rec.cwd, null, title);
    if (!claudeSessionId) throw new ForgeError("CLAUDE_RUNTIME", tr().core.providers.notCopied(AGENT_NAMES[rec.agent ?? "claude"]));
    const now = new Date().toISOString();
    const next = { ...rec, id: randomUUID(), claudeSessionId, title, archived: false, status: "stopped" as const, apiKeySource: null, createdAt: now, updatedAt: now, lastError: null };
    this.db.insertSession(next);
    this.core.record(next.id, { type: "session.handoff", direction: "from", otherSessionId: rec.id, otherTitle: rec.title, contextTokens });
    this.core.record(rec.id, { type: "session.handoff", direction: "to", otherSessionId: next.id, otherTitle: title, contextTokens });
    this.core.publish(next);
    return this.send(next.id, tr().core.sessions.handoffCompact, [], "auto");
  }

  /**
   * An edited prompt: a running turn stops, Claude's conversation goes back to before the prompt and
   * goes on with `text` in the same session. The timeline keeps the old part; the chat hides it.
   */
  async edit(sessionId: string, seq: number, text: string): Promise<Session> {
    const rec = this.db.getSession(sessionId);
    if (!rec) throw new ForgeError("SESSION_NOT_FOUND", tr().core.sessions.notFound);
    const ev = this.db.getEvent(sessionId, seq);
    if (ev?.body.type !== "user.message" || ev.body.source === "auto") throw new ForgeError("VALIDATION", tr().core.sessions.cannotEdit);
    if (!text.trim()) throw new ForgeError("VALIDATION", tr().core.sessions.messageEmpty);
    /** the transcript entry before the prompt; null: the prompt was the first, the conversation starts over */
    let resumeAt: string | null = null;
    // The program looks the message up itself; without it, it goes on from FORGE's timeline.
    // Another one led then: the present one starts anew and reads the chat up to there.
    if (seq < (this.db.listEventsOfTypes(sessionId, ["agent.switched"]).at(-1)?.seq ?? 0)) resumeAt = null;
    else if (rec.agent) resumeAt = this.saidBefore(sessionId, seq) ? (ev.body.uuid ?? null) : null;
    else if (rec.claudeSessionId) {
      const uuid = ev.body.uuid;
      const messages = (await this.runtime.sessionHistory(rec.claudeSessionId, rec.cwd)) as Array<{ uuid?: unknown }>;
      const i = uuid ? messages.findIndex((m) => m.uuid === uuid) : -1;
      if (i < 0) throw new ForgeError("VALIDATION", tr().core.sessions.messageGoneCompact);
      resumeAt = i > 0 ? String(messages[i - 1]!.uuid) : null;
    }
    return this.lifecycle.restartAt(sessionId, resumeAt, text, () => this.core.record(sessionId, { type: "message.edited", fromSeq: seq }), shiftSpans(ev.body.text, text, ev.body.plain ?? [], true));
  }

  /** The user wrote something before this event that still counts (not taken back by an edit). */
  private saidBefore(sessionId: string, seq: number): boolean {
    return replayText(this.db.listHistory(sessionId).filter((e) => e.seq < seq), null) !== null;
  }

  // ---------- settings of a session

  async setModel(sessionId: string, model: string): Promise<Session> {
    const live = this.core.live.get(sessionId);
    if (live) await live.rt.setModel(model);
    this.core.publish(this.db.updateSession(sessionId, { model }));
    return this.get(sessionId);
  }

  /** Another program goes on with the session, with a model of its own. */
  async setAgent(sessionId: string, agent: AgentId, model: string | null): Promise<Session> {
    if ((this.get(sessionId).agent ?? "claude") === agent) return model ? this.setModel(sessionId, model) : this.get(sessionId);
    if (this.isWorking(sessionId) || this.automation.isBusy(sessionId) || this.turns.isSending(sessionId)) throw new ForgeError("SESSION_BUSY", tr().core.sessions.switchBusy);
    await this.lifecycle.switchAgent(sessionId, agent, model);
    // It waited for the limit of the one that led before.
    this.autoContinue.cancel(sessionId, tr().core.sessions.autoContinueSwitched);
    return this.get(sessionId);
  }

  async setEffort(sessionId: string, effort: string | null): Promise<Session> {
    const live = this.core.live.get(sessionId);
    if (!this.get(sessionId).agent && effort !== null && !EffortLevel.safeParse(effort).success) throw new ForgeError("VALIDATION", effort);
    if (live) await live.rt.setEffort(effort);
    this.core.publish(this.db.updateSession(sessionId, { effort }));
    return this.get(sessionId);
  }

  async setFastMode(sessionId: string, on: boolean): Promise<Session> {
    if (on && !hasFastMode(this.get(sessionId).agent)) throw new ForgeError("VALIDATION", tr().core.providers.noFastMode);
    const live = this.core.live.get(sessionId);
    if (live) await live.rt.setFastMode(on);
    this.core.publish(this.db.updateSession(sessionId, { fastMode: on }));
    return this.get(sessionId);
  }

  async setPermissionMode(sessionId: string, mode: PermissionMode): Promise<Session> {
    await this.modes.set(sessionId, mode);
    return this.get(sessionId);
  }

  /** Applies the project's current profile to its open sessions, also in the middle of a turn. */
  applyProjectProfile(projectId: string) {
    return this.modes.applyProjectProfile(projectId);
  }

  /** Running sessions of the project hear with their next message that git was switched on or off. */
  projectGitChanged(projectId: string, enabled: boolean) {
    const text = enabled ? tr().core.sessions.gitOn : tr().core.sessions.gitOff;
    for (const id of this.core.live.keys()) {
      if (this.db.getSession(id)?.projectId === projectId) this.automation.hint(id, text);
    }
  }

  /** Like projectGitChanged: running sessions of the project hear that start_agent is (not) available any more. */
  projectAgentsChanged(projectId: string, enabled: boolean) {
    const text = enabled ? tr().core.sessions.agentsOn : tr().core.sessions.agentsOff;
    for (const id of this.core.live.keys()) {
      if (this.db.getSession(id)?.projectId === projectId) this.automation.hint(id, text);
    }
  }

  /**
   * Plugins, skills or MCP servers changed. `apply`: the user just did it, running sessions load it even
   * though that costs them the prompt cache. Noticed in the background, they only load it where it costs nothing.
   */
  extensionsChanged(apply: boolean, agent: AgentId = "claude") {
    if (agent === "claude") this.catalog.extensionsChanged();
    else this.lifecycle.agents?.extensionsChanged();
    for (const live of this.core.live.values()) {
      // Everybody has a configuration of their own, and loading one again costs Claude Code its prompt cache.
      if (live.closing || live.agent !== agent) continue;
      void live.rt.reloadPlugins(apply).then(
        (servers) => {
          // The stream loads it when the session's turn has ended.
          if (servers === "busy") live.reloadPending = true;
          else if (agent === "claude") this.catalog.extensionsChanged(servers);
        },
        () => {},
      );
    }
  }

  reconnectMcp(name: string) {
    for (const live of this.core.live.values()) if (!live.closing && live.agent === "claude") void live.rt.reconnectMcp(name).catch(() => {});
  }

  mcpLogin(dir: string, name: string) {
    return this.catalog.mcpLogin(dir, name);
  }

  /** folders of running sessions */
  liveDirs(): string[] {
    return [...new Set([...this.core.live.values()].map((l) => l.projectDir))];
  }

  // ---------- approvals

  respondApproval(sessionId: string, requestId: string, decision: "allow" | "deny", scope: "once" | "session", message?: string, answers?: Record<string, string>) {
    return this.approvals.respond(sessionId, requestId, decision, scope, message, answers);
  }

  // ---------- Remote Control (Claude app / claude.ai), global for all running sessions

  remoteState(): RemoteState {
    return this.remote.state();
  }

  /** Running sessions; Remote Control shows each in the app of whoever leads it. */
  remoteCandidates(): string[] {
    return this.remote.candidates();
  }

  remoteStart(): Promise<RemoteState> {
    return this.remote.start();
  }

  async remoteStop(): Promise<RemoteState> {
    const state = await this.remote.stop();
    await this.lifecycle.agents?.remoteOff();
    return state;
  }

  /** A code to type into the ChatGPT app, which then finds the Codex sessions of this computer. */
  async remotePair(): Promise<{ code: string; expiresAt: string }> {
    if (!this.lifecycle.agents) throw new ForgeError("CONFLICT", tr().core.remote.codexNotConnected);
    return this.lifecycle.agents.pairCodex().catch((e: unknown) => {
      throw new ForgeError("CONFLICT", e instanceof Error ? e.message : String(e));
    });
  }
}
