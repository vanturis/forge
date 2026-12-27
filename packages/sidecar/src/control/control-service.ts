import {
  activeColorScheme,
  AGENT_FEATURES,
  AGENT_IDS,
  AGENT_NAMES,
  BackupPart,
  colorSchemes,
  convertRemoteUrl,
  EffortLevel,
  ForgeError,
  GIT_TAGS,
  isTmpChat,
  leadAgent,
  loginDaysLeft,
  matchingFiles,
  PROVIDER_IDS,
  providerOf,
  redactRemoteUrl,
  REMOTE_APPS,
  remoteKind,
  SEARCH_MARK_END,
  SEARCH_MARK_START,
  SUBAGENT_EFFORT_PROVIDERS,
  SUPPORT_LINKS,
  type AgentId,
  type MethodName,
  type ParamsOf,
  type Project,
  type ResultOf,
  type ServerEvent,
  type Settings,
  type UsageWindow,
} from "@forge/protocol";
import type { Db } from "../persistence/db.js";
import { limitWarning, percentText } from "../claude/usage.js";
import type { ProjectManager } from "../projects/project-manager.js";
import type { SessionService } from "../sessions/session-service.js";
import type { DevServerService } from "../devserver/dev-server.js";
import type { TestDbService } from "../devtools/test-db.js";
import type { DevToolsService } from "../devtools/dev-tools.js";
import type { GitHubService } from "../github/github.js";
import { removeWorktree } from "../projects/removal.js";
import { slugify, type WorktreeService } from "../automation/worktrees.js";
import type { AgentFinisher } from "../automation/agent-finish.js";
import { isArtifactPath, isSensitiveFile, type GitEngine } from "../git/git.js";
import { startIntegrationSession } from "../git/integration-prompt.js";
import { startFixChecksSession } from "../github/fix-checks.js";
import { ZodError } from "zod";
import type { ChatWindowState } from "../util/chat-windows.js";
import { bestByName, excerptData, lastAnswer, nameScore, pendingText, timelineNotes } from "./session-info.js";
import { envNames, mergeEnv, removeEnvLine, setEnvLine } from "../devtools/env-text.js";
import { asData, AUTOMATION_TAG_IDS, automationTagLabel, policyRuleLabel, type ControlToolset, type ForgeSettingsPatch } from "./tools.js";
import { modelNamed } from "../providers/types.js";
import { tr } from "../i18n/index.js";
import { AUTO_MERGE_TAG } from "../automation/agent-auto-merge.js";
import { localDate, reportText } from "../reports/daily-report.js";
import { tokenMeters } from "../claude/token-meter.js";
import { toolActivity } from "../sessions/task-activity.js";

/** longest daily report handed to the AI of a session */
const REPORT_MAX = 6000;
/** sessions whose history Claude reads for a question over forge_info */
const ASK_SESSIONS = 3;
/** words of the question looked up one by one */
const ASK_WORDS = 12;
/** longest answer handed back */
const ASK_ANSWER_MAX = 1500;

/** A FORGE RPC method as the UI calls it: same checks, defaults and side effects as in the app. */
export type ControlRpc = <M extends MethodName>(method: M, params: ParamsOf<M>) => Promise<ResultOf<M>>;

export interface ControlServiceDeps {
  db: Db;
  projects: ProjectManager;
  sessions: SessionService;
  devServers: DevServerService;
  testDb?: TestDbService;
  /** test environment and test database settings; without it dev_settings is not available */
  devTools?: Pick<DevToolsService, "get" | "update" | "change" | "envFiles" | "readEnvFile">;
  /** pull requests; without it pull_request is not available */
  github?: Pick<GitHubService, "prForBranch" | "createPr" | "failedChecks">;
  git: GitEngine;
  worktrees: WorktreeService;
  /** merges or discards agents; without it finish_agent is not available */
  agentFinish?: Pick<AgentFinisher, "finish">;
  /** the rest of FORGE (projects, settings, extensions, backups, updates ...); without it those tools are not available */
  rpc?: ControlRpc;
  emit(e: ServerEvent): void;
  log(message: string): void;
  /** the desktop's chat windows; without it chat_window is not available */
  chatWindows?: Pick<ChatWindowState, "get" | "request">;
}

/** The session whose AI steers FORGE. */
interface ToolUser {
  /** S1, S2 ... -> session id, as told so far */
  refs: Map<string, string>;
  /** the session it is about right now */
  focus: string | null;
  /** the session the tools run in; it cannot stop, close or write to itself */
  self: string;
  /** Irreversible things: `act` runs only after the user said yes to `what`. */
  confirm(what: string, act: () => Promise<string>): Promise<string>;
}

/** A reset time: "um 14:30" today, else with the weekday. */
function dayTime(iso: string): string {
  const m = tr().control;
  const d = new Date(iso);
  const time = d.toLocaleTimeString(m.locale, { hour: "2-digit", minute: "2-digit" });
  if (d.toDateString() === new Date().toDateString()) return m.time.today(time);
  return m.time.weekday(d.toLocaleDateString(m.locale, { weekday: "long" }), time);
}

/** The limit forecast of a usage window in words. */
export function forecastText(w: UsageWindow): string {
  const m = tr().control;
  const f = w.forecast;
  if (!f) return m.time.forecastNone;
  if (f.outcome === "limit" && f.limitAt) return m.time.forecastLimit(dayTime(f.limitAt));
  return m.time.forecastOk;
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function dateTime(iso: string): string {
  return new Date(iso).toLocaleString(tr().control.locale, { dateStyle: "short", timeStyle: "short" });
}

/** "" and "default" clear a setting, so it falls back to the global one */
function clearable(v: string): string | null {
  const t = v.trim();
  return !t || t.toLowerCase() === "default" ? null : t;
}

/**
 * One match by exact value, else by a part of it; several or none is an error naming the candidates.
 * `what`: e.g. { none: "Kein Skill", many: "Skills" }; the first key is the name that is shown.
 */
function pickOne<T>(items: T[], query: string, keys: (x: T) => string[], what: { none: string; many: string }): T {
  const m = tr().control;
  const q = query.trim().toLowerCase();
  const exact = items.filter((x) => keys(x).some((k) => k.toLowerCase() === q));
  const hits = exact.length ? exact : items.filter((x) => keys(x).some((k) => k.toLowerCase().includes(q)));
  if (q && hits.length === 1) return hits[0]!;
  const names = (xs: T[]) => xs.slice(0, 6).map((x) => keys(x)[0]).join(", ");
  if (q && hits.length > 1) throw new Error(m.common.pickMany(what.many, query, asData(names(hits))));
  const known = items.length ? m.common.pickKnown(asData(names(items)), items.length > 6) : "";
  throw new Error(q ? m.common.pickNone(what.none, query, known) : m.common.pickWhich(known));
}

function statusText(s: { status: string; live: boolean }): string {
  const m = tr().control.common.status;
  return s.status === "running" || s.status === "starting"
    ? m.working
    : s.status === "waiting_approval"
      ? m.waiting
      : s.status === "idle" && s.live
        ? m.idle
        : s.status === "error"
          ? m.error
          : m.ended;
}

/** A GitHub organisation by name ("vanturis") against the account's organisations; none or the account itself: the personal account. */
async function resolveOwner(call: ControlRpc, name: string | undefined): Promise<string | null> {
  const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const q = plain(name ?? "");
  if (!q) return null;
  const acc = await call("github.account", {});
  if (acc && plain(acc.login) === q) return null;
  const orgs = await call("github.orgs", {});
  const what = tr().control.common.what;
  return pickOne(orgs, q, (o) => [o.login, plain(o.login)], { none: what.githubOrgNone, many: what.githubOrgMany }).login;
}


/** A global setting in words. */
function settingText(s: Settings, key: keyof ForgeSettingsPatch | "alwaysOnTop"): string {
  const m = tr().control;
  switch (key) {
    case "defaultModel":
      return m.settings.defaultModel(s.defaultModel);
    case "defaultAgent":
      return m.settings.defaultAgent(AGENT_NAMES[s.defaultAgent]);
    case "smallTasksAgent":
      return m.settings.smallTasksAgent(s.smallTasksAgent && AGENT_NAMES[s.smallTasksAgent]);
    case "defaultEffort":
      return m.settings.defaultEffort(s.defaultEffort);
    case "defaultProfile":
      return m.settings.defaultProfile(s.defaultProfile);
    case "defaultProjectDir":
      return s.defaultProjectDir ? m.settings.projectDir(asData(s.defaultProjectDir)) : m.settings.noProjectDir;
    case "language":
      return m.settings.language(m.settings.languageNames[s.language]);
    case "sounds":
      return m.settings.sounds(s.sounds);
    case "uiSounds":
      return m.settings.uiSounds(s.uiSounds);
    case "desktopNotifications":
      return m.settings.desktopNotifications(s.desktopNotifications);
    case "enterToSend":
      return s.enterToSend ? m.settings.enterSends : m.settings.enterNewLine;
    case "focusChat":
      return m.settings.focusChat(s.focusChat);
    case "inlineImages":
      return m.settings.inlineImages(s.inlineImages);
    case "autoContinueAfterLimit":
      return m.settings.autoContinue(s.autoContinueAfterLimit);
    case "limitWarnings":
      return m.settings.limitWarnings(s.limitWarnings);
    case "subagentEffort":
      return m.settings.subagentEffort(s.subagentEffort);
    case "idleCompaction":
      return m.settings.idleCompaction(s.idleCompaction);
    case "promptSuggestions":
      return m.settings.promptSuggestions(s.promptSuggestions);
    case "autoBackgroundTasks":
      return m.settings.autoBackgroundTasks(s.autoBackgroundTasks);
    case "fullContextWindow":
      return m.settings.fullContextWindow(s.fullContextWindow);
    case "bashBackgroundMinutes":
      return m.settings.bashBackground(s.bashBackgroundMinutes);
    case "idleCloseMinutes":
      return s.idleCloseMinutes > 0 ? m.settings.idleClose(s.idleCloseMinutes) : m.settings.idleOpen;
    case "longSessionTokens":
      return s.longSessionTokens > 0 ? m.settings.longSession(Math.round(s.longSessionTokens / 1000)) : m.settings.longSessionOff;
    case "updateChecks":
      return m.settings.updateChecks(s.updateChecks);
    case "updateChannel":
      return m.settings.updateChannel(s.updateChannel);
    case "claudeEnabled":
      return m.settings.claudeEnabled(s.claudeEnabled);
    case "knowledgeCare":
      return m.settings.knowledgeCare(s.knowledgeCare);
    case "askPushOnClose":
      return m.settings.askPushOnClose(s.askPushOnClose);
    case "usageStats":
      return m.settings.usageStats(s.usageStats);
    case "colorScheme": {
      const scheme = activeColorScheme(s);
      return m.settings.colorScheme(scheme.custom ? asData(scheme.name) : scheme.name);
    }
    case "transparency":
      return m.settings.transparency[s.transparency];
    case "lowPower":
      return m.settings.lowPower(s.lowPower);
    case "debugLogs":
      return m.settings.debugLogs(s.debugLogs);
    case "uiCompare":
      return m.settings.uiCompare(s.uiCompare);
    case "alwaysOnTop":
      return m.settings.alwaysOnTop(s.alwaysOnTop);
    case "policyRule":
    case "policyRuleOn":
      return s.disabledPolicyRules.length ? m.settings.policyOff(s.disabledPolicyRules.map((r) => policyRuleLabel(r)).join(", ")) : m.settings.policyAllOn;
  }
}

/** No name in it hands work to another AI provider. */
const wholeText = (text: string) => [{ start: 0, end: text.length }];

/**
 * What the user can do in FORGE, as functions for the AI that leads a session (forge_info and forge_control,
 * sessions/forge-control.ts): everything goes through the same RPC methods as the interface, answers are text.
 */
export class ControlService {
  constructor(private readonly d: ControlServiceDeps) {}

  /** The short name (S1, S2 ...) of a session for this user of the tools. */
  private refFor(a: Pick<ToolUser, "refs">, id: string): string {
    for (const [r, sid] of a.refs) if (sid === id) return r;
    const r = `S${a.refs.size + 1}`;
    a.refs.set(r, id);
    return r;
  }

  /** The tools for the AI of one session. `ask` shows the user a card. */
  toolsetFor(o: { sessionId: string; ask(what: string): Promise<boolean> }): ControlToolset {
    return this.toolset({
      refs: new Map(),
      focus: null,
      self: o.sessionId,
      confirm: async (what, act) => ((await o.ask(what)) ? act() : tr().core.forgeTools.controlDeclined),
    });
  }

  private toolset(a: ToolUser): ControlToolset {
    const sessions = this.d.sessions;
    const db = this.d.db;
    const refFor = (id: string) => this.refFor(a, id);
    const resolve = (ref: string) => {
      const m = tr().control;
      const raw = ref.trim();
      if (!raw) throw new Error(m.common.whichSession);
      const key = raw.toUpperCase().replace(/\s+/g, "");
      if (/^S?\d+$/.test(key)) {
        const r = key.startsWith("S") ? key : `S${key}`;
        const id = a.refs.get(r);
        if (!id) throw new Error(m.common.refUnknown(r));
        return sessions.get(id);
      }
      const q = raw.toLowerCase();
      const all = sessions.listAll();
      const exact = all.filter((s) => (s.title ?? "").toLowerCase() === q);
      let hits = exact.length ? exact : all.filter((s) => (s.title ?? "").toLowerCase().includes(q) || s.projectName.toLowerCase().includes(q));
      if (!hits.length) {
        // A dictated or shortened name; a close title still means that session.
        const { best, close } = bestByName(raw, all, (s) => `${s.title ?? ""} ${s.projectName}`);
        hits = best ? [best] : close;
      }
      if (!hits.length) throw new Error(m.common.noSession(raw));
      if (hits.length > 1) {
        const names = hits.slice(0, 5).map((s) => `${refFor(s.id)} ${asData(s.title ?? m.untitled)}`);
        throw new Error(m.common.manySessions(raw, names.join(", ")));
      }
      return hits[0]!;
    };
    /** Like resolve, for what a session cannot do to itself in the middle of its own turn. */
    const another = (ref: string) => {
      const s = resolve(ref);
      if (s.id === a.self) throw new Error(tr().core.forgeTools.controlSelf);
      return s;
    };
    /** What a subagent did: from the timeline, or from its transcript when the timeline lacks its steps. */
    const subagentSteps = async (sessionId: string, r: string, task: string | undefined): Promise<string> => {
      const m = tr().control.tasks;
      const events = sessions.events(sessionId);
      const calls = events.flatMap((e) =>
        e.body.type === "tool.use" && (e.body.name === "Agent" || e.body.name === "Task") && !e.body.parentToolUseId
          ? [{ toolUseId: e.body.toolUseId, description: typeof e.body.input.description === "string" ? e.body.input.description : m.subagent }]
          : [],
      );
      if (!calls.length) throw new Error(m.noAgents(r));
      const q = (task ?? "").trim().toLowerCase();
      const hits = q ? calls.filter((c) => c.description.toLowerCase().includes(q)) : calls;
      const call = hits.at(-1);
      if (!call) throw new Error(m.notFound(task ?? "", r, calls.map((c) => asData(c.description)).join(", ")));
      let bodies = events.map((e) => e.body).filter((b) => (b.type === "tool.use" || b.type === "assistant.text") && b.parentToolUseId === call.toolUseId);
      if (!bodies.length) bodies = (await sessions.subagentHistory(sessionId, call.toolUseId)).events.map((e) => e.body);
      const tools = bodies.flatMap((b) => (b.type === "tool.use" ? [toolActivity(b.name, b.input)] : []));
      const last = bodies.flatMap((b) => (b.type === "assistant.text" ? [b.text] : [])).at(-1);
      const desc = asData(call.description);
      if (!tools.length && !last) return m.noSteps(desc);
      return m.steps(desc, tools.length, tools.length ? excerptData(tools.slice(-8).join("; "), 800) : null, last ? excerptData(last, 800) : null);
    };
    /**
     * A project by name. Worktrees (agents) are named "<project> · <branch>"; one only counts when the
     * name has its branch part, so "shop" means the project and not every agent of it.
     */
    const findProject = (name: string, withMissing = false) => {
      const m = tr().control.common;
      const q = name.trim().toLowerCase();
      const all = this.d.projects.all().filter((p) => p.exists || withMissing);
      const roots = all.filter((p) => !p.parentId);
      const known = () => m.known(roots.map((x) => x.name).join(", "));
      if (!q) throw new Error(m.whichProject(known()));
      const exact = all.filter((x) => x.name.toLowerCase() === q);
      if (exact.length === 1) return exact[0]!;
      const words = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
      const namesBranch = (wt: (typeof all)[number]) => {
        const parent = words(all.find((p) => p.id === wt.parentId)?.name ?? "");
        const asked = parent && words(q).startsWith(parent) ? words(q).slice(parent.length).trim() : words(q);
        const own = words(wt.name);
        const branch = parent && own.startsWith(parent) ? own.slice(parent.length).trim() : own;
        return !!asked && branch.includes(asked);
      };
      const hits = exact.length ? exact : [...roots.filter((x) => x.name.toLowerCase().includes(q)), ...all.filter((x) => x.parentId && namesBranch(x))];
      if (hits.length === 1) return hits[0]!;
      const preferred = hits.filter((x) => !x.parentId);
      if (preferred.length === 1) return preferred[0]!;
      if (hits.length > 1) throw new Error(m.manyProjects(name, hits.map((x) => x.name).join(", ")));
      throw new Error(m.noProject(name, known()));
    };
    /**
     * The project of a session (also an agent's worktree) when one is named, else the project by name.
     * `withMissing`: also one whose folder is gone, for what is done about just that.
     */
    const target = (projectName: string, o?: { session?: string }, withMissing = false) => {
      if (!o?.session?.trim()) return findProject(projectName, withMissing);
      const s = resolve(o.session);
      const p = this.d.projects.get(s.projectId);
      if (!p.exists && !withMissing) throw new Error(tr().control.common.folderGone(refFor(s.id)));
      return p;
    };
    const minutesSince = (iso: string) => {
      const m = tr().control.common;
      const n = Math.round((Date.now() - Date.parse(iso)) / 60_000);
      return n < 1 ? m.justNow : n === 1 ? m.oneMinute : m.minutes(n);
    };
    const tail = (text: string, lines: number) => text.split(/\r?\n/).filter((l) => l.trim()).slice(-lines).join("\n");
    /** Runs a tool; errors become text for whoever leads the session. */
    const run = async (fn: () => Promise<string>): Promise<string> => {
      try {
        return await fn();
      } catch (e) {
        return tr().control.error(errorText(e));
      }
    };
    /**
     * Irreversible actions (deleting folders, repositories, sessions, branches with commits, removing
     * from FORGE) run only after the user confirmed them. `what` is what they are told.
     */
    const askUser = (what: string, act: () => Promise<string>) => a.confirm(what, act);
    const projectChanged = (projectId: string) => this.d.emit({ event: "project.updated", payload: { projectId } });
    const call: ControlRpc = (method, params) => {
      if (!this.d.rpc) throw new Error(tr().control.common.unavailable);
      return this.d.rpc(method, params);
    };
    /** a project when one or a session is named, else null (global) */
    const optionalTarget = (projectName: string | undefined, o?: { session?: string }) => (projectName?.trim() || o?.session?.trim() ? target(projectName ?? "", o) : null);
    const projectText = (p: Project) => {
      const m = tr().control.projects;
      return [
        m.profile(p.profile),
        m.model(p.defaultModel),
        m.effort(p.defaultEffort),
        ...PROVIDER_IDS.flatMap((id) => {
          const own = p.providerModels?.[id];
          return own?.model || own?.effort ? [m.providerModel(AGENT_NAMES[id], own.model, own.effort)] : [];
        }),
        p.testCommand ? m.testCommand(asData(p.testCommand)) : m.noTestCommand,
        p.devCommand ? m.devCommand(asData(p.devCommand)) : m.devDetected,
        ...(p.projectFile ? [m.projectFile] : []),
        p.gitEnabled ? m.withGit : m.withoutGit,
        ...(p.parentId || p.agentsEnabled ? [] : [m.withoutAgents]),
        ...(p.parentId || p.knowledgeEnabled ? [] : [m.withoutKnowledge]),
        ...(p.group ? [m.group(p.group)] : []),
      ].join(", ");
    };
    /** Git, pull requests and agents are refused for a project set up without git. */
    const gitOff = (p: Project) => tr().control.common.gitOff(p.name);
    /** the user's prompts in a session, oldest first, as far as they can be branched or rewound to */
    const prompts = async (sessionId: string) => {
      let list: Array<{ seq: number; uuid: string; text: string }> = [];
      for (const { seq, body } of await call("sessions.events", { sessionId })) {
        if (body.type === "user.message" && body.uuid) list.push({ seq, uuid: body.uuid, text: body.text });
        // An edited prompt and what followed it are no longer part of the conversation.
        else if (body.type === "message.edited") {
          const from = body.fromSeq;
          list = list.filter((p) => p.seq < from);
        }
      }
      return list;
    };
    const promptBack = async (sessionId: string, n: number) => {
      const list = await prompts(sessionId);
      const hit = list[list.length - n];
      const m = tr().control.common;
      if (!hit) throw new Error(list.length ? m.onlyMessages(refFor(sessionId), list.length) : m.noMessage(refFor(sessionId)));
      return hit;
    };
    const backups = async () => (await call("backup.list", {})).sort((x, y) => y.createdAt.localeCompare(x.createdAt));
    const updateText = (st: ResultOf<"app.updateState">) => {
      const m = tr().control.system;
      if (!st.installable) return m.devVersion(st.currentVersion);
      if (st.phase === "error") return tr().control.error(st.message ?? m.updateCheckFailed);
      if (st.phase === "checking") return m.checking;
      if (!st.latest || st.phase === "uptodate" || st.phase === "idle") return m.upToDate(st.currentVersion);
      const state = st.phase === "ready" ? m.ready : st.phase === "downloading" ? m.downloading : "";
      return m.available(st.latest.version, st.currentVersion, state) + (st.channel === "dev" ? m.devUpdate : st.latest.channelSwitch ? m.stableSwitch : "");
    };
    const installText = (st: ResultOf<"app.installState">) => {
      const m = tr().control.system;
      if (!st.checkable) return m.installDev;
      if (st.complete === null) return m.installChecking;
      if (st.complete) return m.installComplete;
      const what = m.installIncomplete(st.problems.map((p) => p.label).join(", "));
      if (st.phase === "searching") return m.installSearching(what);
      const inst = st.installer;
      if (!inst) return `${what} ${st.message ?? m.noInstaller}`;
      const from = inst.source === "local" ? m.installerLocal(inst.version) : m.installerRemote(inst.version, inst.size ? Math.max(1, Math.round(inst.size / 1048576)) : null);
      const then = inst.then ? m.installerThen(inst.then) : "";
      return m.installRepairHint(what, from, then);
    };
    const removal = { projects: this.d.projects, sessions, worktrees: this.d.worktrees, devServers: this.d.devServers };

    /** The model as named in the request, among those of whoever leads. */
    const modelOf = async (agent: AgentId, said: string | undefined): Promise<string | undefined> => {
      const wanted = said?.trim();
      if (!wanted || agent === "claude") return wanted || undefined;
      return modelNamed(wanted, await call("providers.models", { provider: agent }));
    };
    return {
      status: () =>
        run(async () => {
          const live = sessions.listLive();
          const recent = sessions
            .listAll()
            .filter((s) => !s.live)
            .slice(0, 3);
          const m = tr().control;
          if (!live.length && !recent.length) return m.status.none;
          const line = (s: (typeof live)[number]) => {
            const pending = s.status === "waiting_approval" ? m.status.open(pendingText(db, s.id, true)) : "";
            return m.status.line(refFor(s.id), asData(s.title ?? m.untitled), s.projectName, statusText(s), pending);
          };
          return [live.length ? live.map(line).join("\n") : m.status.noActive, recent.length ? m.status.recent(recent.map(line).join("\n")) : ""]
            .filter(Boolean)
            .join("\n");
        }),
      details: (ref, o) =>
        run(async () => {
          const m = tr().control;
          const s = resolve(ref);
          const project = this.d.projects.get(s.projectId);
          const last = lastAnswer(db, s.id);
          const setup = [s.model ? m.details.model(s.model) : "", s.permissionMode ? m.details.mode(s.permissionMode) : ""].filter(Boolean).join(", ");
          const kind = (taskType: string) => (/bash|shell/i.test(taskType) ? m.details.command : /agent/i.test(taskType) ? m.details.subagentKind : taskType);
          const tasks = [
            ...s.subagents.map((t) => m.details.subagent(asData(t.description), minutesSince(t.startedAt), t.summary ? excerptData(t.summary, 200) : "")),
            ...s.background.map((t) => m.details.background(kind(t.taskType), asData(t.description), minutesSince(t.startedAt), t.summary ? excerptData(t.summary, 200) : "")),
          ];
          const summary = o?.summary ? (await sessions.summarize(s.id)).summary : "";
          let context = "";
          try {
            const c = await sessions.contextUsage(s.id);
            if (c) context = m.details.context(Math.round(c.percentage));
          } catch {
            // Only a measurement; details work without it.
          }
          let usage = "";
          try {
            const u = await sessions.sessionUsage(s.id);
            const windows = u.windows.map((w) => m.details.usageWindow(w.label, m.details.percent(w.share))).join(", ");
            if (u.totalTokens > 0) usage = m.details.usage(m.details.tokens(u.totalTokens), windows);
          } catch {
            // Same as the context: a measurement.
          }
          return [
            m.details.head(refFor(s.id), asData(s.title ?? m.untitled), project.name, statusText(s), setup, context),
            usage,
            summary ? m.details.summary(excerptData(summary, 2000)) : "",
            m.details.last(last ? excerptData(last, 1500) : null),
            s.status === "waiting_approval" ? m.details.open(pendingText(db, s.id)) : "",
            tasks.length ? m.details.tasks(tasks.join("\n")) : "",
            s.retry && s.status === "running" ? m.details.retry(s.retry.attempt, s.retry.maxRetries, s.retry.error === "overloaded") : "",
            s.thinkingTokens != null && s.status === "running" && !s.retry ? m.details.thinking(m.details.tokens(s.thinkingTokens), s.thinking === true) : "",
            s.suggestion && s.status === "idle" ? m.details.suggestion(excerptData(s.suggestion, 300)) : "",
            ...timelineNotes(db, s.id),
          ]
            .filter(Boolean)
            .join("\n");
        }),
      sendMessage: (ref, text, onlyWords) =>
        run(async () => {
          const s = another(ref);
          if (!text.trim()) return tr().control.session.emptyMessage;
          await sessions.send(s.id, text, [], undefined, onlyWords ? wholeText(text) : undefined);
          return tr().control.session.sent(refFor(s.id));
        }),
      sideQuestion: (ref, question) =>
        run(async () => {
          const m = tr().control.session;
          const s = resolve(ref);
          if (!question.trim()) return m.emptyMessage;
          const { answer } = await sessions.sideQuestion(s.id, question.trim());
          return answer ? m.sideAnswer(refFor(s.id), excerptData(answer, 3000)) : m.sideNoAnswer(refFor(s.id));
        }),
      tempChat: (prompt, o) =>
        run(async () => {
          const m = tr().control.session;
          if (!prompt.trim()) return m.emptyPrompt;
          const found = await call("projects.tmpChat", {});
          projectChanged(found.id);
          const s = await sessions.start({ projectId: found.id, prompt, model: o?.model?.trim() || undefined, effort: o?.effort });
          a.focus = s.id;
          return m.started(refFor(s.id), found.name);
        }),
      startSession: (projectName, prompt, o) =>
        run(async () => {
          const m = tr().control.session;
          const found = findProject(projectName);
          if (!prompt.trim()) return m.emptyPrompt;
          const settings = this.d.db.getSettings();
          const agent = o?.ledBy ?? leadAgent(settings);
          const model = await modelOf(agent, o?.model);
          const effort = o?.effort;
          if (o?.agent && !found.gitEnabled) return m.agentNeedsGit(gitOff(found));
          if (o?.agent && !(found.parentId ? this.d.projects.get(found.parentId) : found).agentsEnabled) return m.agentsOff(found.name);
          if (!o?.agent) {
            const s = await sessions.start({ projectId: found.id, prompt, agent, model, effort, planOnly: o?.planOnly, plain: o?.onlyWords ? wholeText(prompt) : undefined });
            a.focus = s.id;
            return m.started(refFor(s.id), found.name);
          }
          // A parallel agent: own worktree and branch next to the project (as in the Agents tab), from
          // where the named project or worktree stands.
          const root = found.parentId ? this.d.projects.get(found.parentId) : found;
          const branch = `agent/${slugify(prompt, 32)}-${Date.now().toString(36).slice(-4)}`;
          const wt = await this.d.worktrees.create(this.d.projects.requireExisting(root.id), branch, { fromDir: found.path, withChanges: o?.withChanges === true });
          projectChanged(wt.id);
          let s;
          try {
            s = await sessions.start({ projectId: wt.id, prompt, agent, model, effort, planOnly: o?.planOnly, plain: o?.onlyWords ? wholeText(prompt) : undefined });
          } catch (e) {
            // Nothing was done in it yet: an empty worktree and branch would only be left to clean up by hand.
            await removeWorktree(wt.id, true, removal, { deleteBranch: true }).catch((err: unknown) => this.d.log(`Steuerung: Worktree ${wt.name} nicht entfernt: ${errorText(err)}`));
            projectChanged(wt.id);
            projectChanged(root.id);
            throw e;
          }
          a.focus = s.id;
          const warning = db.getSettings().limitWarnings ? await sessions.planUsage(false).then((u) => limitWarning(u), () => null) : null;
          return m.agentStarted(refFor(s.id), root.name, warning);
        }),
      stop: (ref) =>
        run(async () => {
          const s = another(ref);
          if (!["starting", "running", "waiting_approval", "stopping"].includes(s.status)) return tr().control.session.notRunning(refFor(s.id));
          await sessions.stop(s.id);
          return tr().control.session.stopped(refFor(s.id));
        }),
      close: (ref) =>
        run(async () => {
          const s = another(ref);
          sessions.close(s.id);
          return tr().control.session.closed(refFor(s.id));
        }),
      sessionSettings: (ref, patch) =>
        run(async () => {
          const m = tr().control.session;
          const s = resolve(ref);
          const done: string[] = [];
          const lead = s.agent ?? "claude";
          const model = await modelOf(patch.ledBy ?? lead, patch.model);
          if (patch.ledBy && patch.ledBy !== lead) {
            await sessions.setAgent(s.id, patch.ledBy, model ?? null);
            done.push(m.ledBy(AGENT_NAMES[patch.ledBy]), ...(model ? [m.model(model)] : []));
          } else if (model) {
            await sessions.setModel(s.id, model);
            done.push(m.model(model));
          }
          if (patch.effort) {
            await sessions.setEffort(s.id, patch.effort);
            done.push(m.effort(patch.effort));
          }
          if (patch.fastMode !== undefined) {
            await sessions.setFastMode(s.id, patch.fastMode);
            done.push(patch.fastMode ? m.fastOn : m.fastOff);
          }
          if (patch.permissionMode) {
            await sessions.setPermissionMode(s.id, patch.permissionMode);
            done.push(m.mode(patch.permissionMode));
          }
          if (!done.length) return m.nothingToChange;
          return m.settingsSet(refFor(s.id), done.join(", "));
        }),
      cancelAutoContinue: (ref) =>
        run(async () => {
          const s = resolve(ref);
          sessions.cancelAutoContinue(s.id);
          return tr().control.session.autoContinueCancelled(refFor(s.id));
        }),
      backgroundTask: (ref, action, task, text) =>
        run(async () => {
          const m = tr().control.tasks;
          const s = resolve(ref);
          const r = refFor(s.id);
          const all = [
            ...s.background.map((t) => ({ taskId: t.taskId, toolUseId: t.toolUseId, description: t.description, background: true, command: /bash|shell/i.test(t.taskType), summary: t.summary })),
            ...s.subagents.map((t) => ({ taskId: t.taskId, toolUseId: t.toolUseId, description: t.description, background: false, command: false, summary: t.summary })),
          ];
          const names = (list: typeof all) => list.map((t) => asData(t.description)).join(", ");
          if (action === "steps") return subagentSteps(s.id, r, task);
          const find = () => {
            if (!all.length) throw new Error(m.none(r));
            const q = (task ?? "").trim().toLowerCase();
            if (!q && all.length === 1) return all[0]!;
            if (!q) throw new Error(m.which(names(all)));
            const hits = all.filter((t) => t.taskId.toLowerCase() === q || t.description.toLowerCase().includes(q));
            if (hits.length === 1) return hits[0]!;
            throw new Error(hits.length ? m.many(names(hits)) : m.notFound(task ?? "", r, names(all)));
          };
          if (action === "to_background") {
            const t = task?.trim() ? find() : null;
            if (t?.background) return m.alreadyBackground(asData(t.description));
            const { moved } = await sessions.toBackground(s.id, t?.toolUseId ?? undefined);
            return moved ? m.moved(r) : m.nothingToMove(r);
          }
          if (action === "message" && !text?.trim()) throw new Error(m.noText);
          const t = find();
          if (action === "message") {
            await sessions.messageTask(s.id, { taskId: t.taskId }, text!.trim());
            return t.command ? m.messageCommand(asData(t.description), r) : m.messageAgent(asData(t.description));
          }
          if (action === "stop") {
            await sessions.stopTask(s.id, t.taskId);
            return m.stopped(asData(t.description), r);
          }
          // Subagents have no command output; their progress line is what they are doing now.
          if (!t.command) return t.summary ? m.lastSummary(asData(t.description), excerptData(t.summary, 500)) : m.noSummary(asData(t.description));
          const out = await sessions.taskOutput(s.id, t.taskId);
          if (!out.output.trim()) return m.noOutput(asData(t.description));
          return m.output(asData(t.description), excerptData(tail(out.output, 30), 3000));
        }),
      alwaysOnTop: (action) =>
        run(async () => {
          if (action !== "status") {
            const next = this.d.db.updateSettings({ alwaysOnTop: action === "on" });
            // The main window applies it to itself; chat windows are pinned one by one.
            this.d.emit({ event: "settings.updated", payload: next });
          }
          return this.d.db.getSettings().alwaysOnTop ? tr().control.windows.onTop : tr().control.windows.notOnTop;
        }),
      chatWindow: (action, ref) =>
        run(async () => {
          const windows = this.d.chatWindows;
          const m = tr().control.windows;
          if (!windows) return m.desktopOnly;
          const st = windows.get();
          if (action === "status") {
            if (!st.sessions.length) return m.none;
            const one = (id: string) => {
              const s = sessions.listAll().find((x) => x.id === id);
              const name = s ? `${refFor(id)} ${asData(s.title ?? tr().control.untitled)}` : m.deleted;
              return st.pinned.includes(id) ? m.pinned(name) : name;
            };
            return m.list(st.sessions.map(one).join(", "));
          }
          const s = resolve(ref ?? "");
          const r = refFor(s.id);
          const open = st.sessions.includes(s.id);
          const pinned = st.pinned.includes(s.id);
          const target = { projectId: s.projectId, sessionId: s.id, title: s.title };
          if (action === "open") {
            if (open) return m.alreadyOpen(r);
            windows.request("open", target);
            return m.opening(r);
          }
          if (action === "close") {
            if (!open) return m.notOpen(r);
            windows.request("close", target);
            return m.closed(r);
          }
          if (action === "pin") {
            if (pinned) return m.alreadyPinned(r);
            windows.request("pin", target);
            return open ? m.pinnedNow(r) : m.openPinned(r);
          }
          if (!pinned) return m.notPinned(r);
          windows.request("unpin", target);
          return m.unpinned(r);
        }),
      remote: (action) =>
        run(async () => {
          if (action === "pair_codex") {
            const { code } = await sessions.remotePair();
            return tr().control.remote.pairCode(code);
          }
          if (action === "on" && !sessions.remoteState().enabled && !sessions.remoteCandidates().length) return tr().control.remote.needsSession;
          const st = action === "on" ? await sessions.remoteStart() : action === "off" ? await sessions.remoteStop() : sessions.remoteState();
          const m = tr().control.remote;
          if (!st.enabled) return m.off;
          const connected = st.sessions.filter((x) => x.state !== "error");
          const apps = AGENT_IDS.flatMap((a) => {
            const n = connected.filter((x) => (x.agent ?? "claude") === a).length;
            return n ? [m.inApp(n, REMOTE_APPS[a])] : [];
          });
          const failed = st.sessions.filter((x) => x.state === "error");
          return [
            m.on(apps),
            failed.length ? m.failed(failed.map((x) => `${refFor(x.sessionId)} (${x.message ?? m.error})`).join(", ")) : "",
            st.sessions.length === 0 ? m.noneRunning : "",
          ]
            .filter(Boolean)
            .join(" ");
        }),
      devServer: (projectName, action, o) =>
        run(async () => {
          const p = target(projectName, o);
          const dev = this.d.devServers;
          const m = tr().control.dev;
          if (action === "setup" || action === "prepare") {
            if (!p.parentId) return m.notAgent(p.name);
            const st = action === "prepare" ? await call("worktrees.prepare", { projectId: p.id }) : await call("worktrees.setup", { projectId: p.id });
            if (!st) return m.noSetup(p.name);
            const steps = st.steps.filter((x) => x.status !== "pending").map((x) => `${x.label}: ${m.stepWord[x.status]}${x.detail ? ` (${excerptData(x.detail, 300)})` : ""}`);
            const head = action === "prepare" ? m.prepareRestarted(p.name) : st.status === "running" ? m.setupRunning(p.name) : st.status === "failed" ? m.setupFailed(p.name) : m.setupDone(p.name);
            return [head, ...steps, st.devPort ? m.devPort(st.devPort) : ""].filter(Boolean).join(" ");
          }
          const all = this.d.devTools?.get(p.id).services ?? [];
          const service = o?.process?.trim() ? pickOne(all, o.process, (s) => [s.name, s.id], { none: m.noProcess, many: m.manyProcesses }) : null;
          // Each process answers with its name behind the project's.
          const name = service ? `${p.name}, ${service.name}` : p.name;
          if (action === "output") {
            const out = dev.output(p.id, service?.id);
            return out.trim() ? m.output(name, excerptData(tail(out, 30), 3000)) : m.noOutput(name);
          }
          if (action === "stop" || action === "restart") await dev.stop(p.id, service?.id);
          if (action === "stop") return m.stopped(name);
          const st = action === "status" ? await dev.state(p.id, service?.id) : await dev.start(p.id, service?.id);
          const others = action === "status" && !service && all.length ? ` ${m.processes((await dev.servicesOf(p.id)).map((s, i) => m.processState(all[i]!.name, s.status === "running")).join(", "))}` : "";
          if (st.status === "running") return m.running(name, action === "restart", st.url || null) + others;
          const why = st.error ?? (st.exitCode !== null ? m.exitCode(st.exitCode) : "");
          if (action !== "status") return m.notStarted(name, why, m.hint);
          return (st.status === "stopped" ? m.notRunning(name) : m.ended(name, why, m.hint)) + others;
        }),
      testDatabase: (projectName, action, o) =>
        run(async () => {
          const p = target(projectName, o);
          const db = this.d.testDb;
          const m = tr().control.testDb;
          if (!db) return m.unavailable;
          if (action === "status") {
            const st = db.state(p.id);
            if (st.status === "running") return m.running(p.name);
            if (st.status === "installing") return m.installing(st.progress !== null ? Math.round(st.progress * 100) : null);
            if (st.status === "starting") return m.starting(p.name);
            if (st.status === "stopping") return m.stopping(p.name);
            if (st.status === "failed") return m.failed(p.name, st.error ?? null);
            return st.initialized ? m.stoppedState(p.name) : m.none(p.name);
          }
          if (action === "log") {
            const log = db.log(p.id);
            return log.trim() ? m.log(p.name, excerptData(tail(log, 20), 2500)) : m.logEmpty(p.name);
          }
          if (action === "stop") {
            await db.stop(p.id);
            return m.stopped(p.name);
          }
          if (action === "reset") {
            const wasRunning = db.isRunning(p.id);
            await db.reset(p.id);
            if (wasRunning) await db.start(p.id);
            return m.reset(p.name, wasRunning);
          }
          if (action === "restart") {
            await db.stop(p.id);
            await db.start(p.id);
            return m.restarted(p.name);
          }
          await db.start(p.id);
          return m.started(p.name);
        }),
      devSettings: (projectName, patch, o) =>
        run(async () => {
          const p = target(projectName, o);
          const tools = this.d.devTools;
          const ds = tr().control.devSettings;
          if (!tools) return ds.unavailable;
          const database = {
            ...(patch.withDevServer !== undefined ? { withDevServer: patch.withDevServer } : {}),
            ...(patch.port !== undefined ? { port: patch.port } : {}),
            ...(patch.name?.trim() ? { name: patch.name.trim() } : {}),
            ...(patch.envVar !== undefined ? { envVar: patch.envVar.trim() || null } : {}),
          };
          let env: string | undefined;
          if (patch.envSet?.trim() || patch.envRemove?.trim() || patch.envFromFile?.trim()) {
            env = tools.get(p.id).env;
            const fromFile = patch.envFromFile?.trim();
            if (fromFile) {
              const files = await tools.envFiles(p.id);
              const file = pickOne(files, fromFile, (f) => [f, f.replace(/^\.env\.?/, "")], { none: tr().control.common.what.envNone, many: tr().control.common.what.envMany });
              env = mergeEnv(env, await tools.readEnvFile(p.id, file));
            }
            const set = patch.envSet?.trim();
            if (set) {
              const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/s.exec(set);
              if (!m) return ds.envFormat;
              env = setEnvLine(env, m[1]!, `${m[1]}=${m[2]!.trim()}`);
            }
            const remove = patch.envRemove?.trim();
            if (remove) {
              if (!envNames(env).includes(remove)) return ds.envMissing(remove);
              env = removeEnvLine(env, remove);
            }
          }
          const process = patch.process?.trim();
          if (process) {
            const known = tools.get(p.id).services.find((s) => s.name.toLowerCase() === process.toLowerCase());
            const r = await tools.change(p.id, patch.processRemove ? { removeServices: [process] } : { services: [{ name: known?.name ?? process, command: patch.processCommand, cwd: patch.processFolder, url: patch.processUrl, withDevServer: patch.processWithDevServer }] });
            for (const id of r.removed) await this.d.devServers.forget(p.id, id);
            projectChanged(p.parentId ?? p.id);
          }
          const changed = !!process || patch.useEnv !== undefined || Object.keys(database).length > 0 || env !== undefined;
          let cfg;
          try {
            cfg = changed ? tools.update(p.id, { useEnv: patch.useEnv, database, ...(env !== undefined ? { env } : {}) }) : tools.get(p.id);
          } catch (e) {
            if (e instanceof ZodError) throw new Error(e.issues.map((i) => i.message).join("; "), { cause: e });
            throw e;
          }
          const d = cfg.database;
          // Names only: values are often keys and passwords.
          const vars = envNames(cfg.env);
          const text = [
            ds.useEnv(cfg.useEnv),
            vars.length ? ds.vars(asData(vars.join(", "))) : "",
            ds.database(d.port, d.name, d.withDevServer, d.envVar || null),
            cfg.services.length ? ds.processes(asData(cfg.services.map((s) => `${s.name}: ${s.command}`).join("; "))) : "",
          ]
            .filter(Boolean)
            .join(" ");
          if (!changed) return `${p.name}: ${text}`;
          // The settings belong to the project a worktree comes from; the UI keeps them under that id.
          projectChanged(p.parentId ?? p.id);
          const restart = (patch.port !== undefined || !!patch.name?.trim()) && this.d.testDb?.isRunning(p.id) ? ds.nextStart : "";
          // Agents share their project's settings and test database.
          return ds.saved(!!p.parentId, text, restart);
        }),
      projectAutomation: (projectName, patch, o) =>
        run(async () => {
          const named = target(projectName, o);
          // auto-merge is read from the main project; on a worktree the switch would do nothing.
          const p = patch.tag === AUTO_MERGE_TAG && named.parentId ? this.d.projects.get(named.parentId) : named;
          const am = tr().control.automation;
          const on = (tags: string[]) => AUTOMATION_TAG_IDS.filter((t) => tags.includes(t)).map((t) => automationTagLabel(t));
          const state = (tags: string[]) => (on(tags).length ? am.on(on(tags).join(", ")) : am.none);
          if (!patch.tag) return `${p.name}: ${state(p.tags)}`;
          if (patch.on && !p.gitEnabled && GIT_TAGS.includes(patch.tag)) return am.needsGit(gitOff(p), automationTagLabel(patch.tag));
          if (patch.on === undefined) return am.state(p.name, automationTagLabel(patch.tag), p.tags.includes(patch.tag));
          const tags = patch.on ? [...new Set([...p.tags, patch.tag])] : p.tags.filter((t) => t !== patch.tag);
          const next = this.d.projects.update(p.id, { tags });
          projectChanged(p.id);
          return am.switched(automationTagLabel(patch.tag), p.name, !!patch.on, state(next.tags));

        }),
      git: (projectName, action, o) =>
        run(async () => {
          const gm = tr().control.git;
          if (action === "account") {
            const acc = await call("github.account", {});
            if (!acc) return gm.notSignedIn;
            const orgs = await call("github.orgs", {}).catch(() => []);
            const inOrgs = orgs.length ? gm.orgs(asData(orgs.map((o) => o.login).join(", "))) : "";
            return gm.account(acc.login, acc.name || null, inOrgs);
          }
          if (action === "identity") {
            const name = o?.name?.trim();
            const email = o?.email?.trim();
            if (name || email) {
              if (!name || !email) return gm.identityNeedsBoth;
              const id = await call("git.setIdentity", { name, email });
              return gm.identitySet(id.name ?? "", id.email ?? "");
            }
            const id = await call("git.identity", {});
            return id.name || id.email ? gm.identity(id.name ?? null, id.email ?? null) : gm.noIdentity;
          }
          if (action === "unpushed" || action === "push_all") {
            const open = await call("git.unpushed", {});
            if (!open.length) return gm.allPushed;
            if (action === "unpushed") return gm.unpushed(open.map((u) => gm.unpushedLine(u.name, u.branch, u.changed, u.ahead)).join("\n"));
            const done = await call("git.pushAll", { projectIds: open.map((u) => u.projectId), allowProtected: o?.allowProtected === true });
            return gm.pushAllDone(done.map((r) => gm.pushAllLine(r.name, r.committed && asData(r.committed), r.pushed, r.error && asData(r.error))).join("\n"));
          }
          const p = target(projectName, o);
          if (!p.gitEnabled) return gitOff(p);
          const git = this.d.git;
          if (action === "fetch") {
            const inc = await call("git.incoming", { projectId: p.id });
            if (!inc) {
              const { summary: s } = await call("git.fetch", { projectId: p.id });
              return s.behind ? gm.behind(p.name, s.behind) : gm.upToDate(p.name);
            }
            const own = [inc.ahead ? gm.notPushed(inc.ahead) : "", inc.changedCount ? gm.changedCount(inc.changedCount) : ""].filter(Boolean).join(", ");
            if (!inc.behind) return gm.upToDate(p.name);
            const subjects = inc.commits.slice(0, 5).map((c) => `${c.subject} (${c.author})`);
            return gm.incoming(p.name, inc.branch, inc.behind, asData(subjects.join("; ")), own);
          }
          if (action === "reset_to_remote") {
            const busy = sessions.listAll().some((x) => x.projectId === p.id && x.live && (x.status === "running" || x.status === "waiting_approval"));
            if (busy) return gm.sessionBusyReset(p.name);
            const branch = (await git.currentBranch(p.path)) ?? "";
            return askUser(gm.confirmReset(p.name, branch), async () => {
              const r = await call("git.resetToRemote", { projectId: p.id });
              return gm.resetDone(p.name, r.branch, r.stashed, r.backupBranch);
            });
          }
          if (action === "branches") {
            const list = await call("git.branches", { projectId: p.id });
            if (!list.length) return gm.noBranches(p.name);
            const current = list.find((b) => b.current)?.name;
            const others = list.filter((b) => !b.current).map((b) => b.name);
            const rest = others.length ? gm.otherBranches(asData(others.slice(0, 15).join(", ")), others.length - 15) : "";
            return gm.branches(p.name, list.length, current, rest);
          }
          if (action === "delete_branch") {
            const branch = o?.branch?.trim();
            if (!branch) return gm.whichBranch;
            const del = async () => {
              await call("git.deleteBranch", { projectId: p.id, branch, force: o?.force === true });
              return gm.branchDeleted(branch, p.name);
            };
            // Without force git refuses a branch whose commits are nowhere else; with force they are gone.
            if (o?.force !== true) return await del();
            return askUser(gm.confirmDeleteBranch(asData(branch), p.name), del);
          }
          if (action === "diff") {
            const st = await call("git.status", { projectId: p.id });
            if (!st.files.length) return gm.noChanges(p.name);
            if (!o?.path?.trim()) {
              const names = st.files.slice(0, 15).map((f) => f.path);
              return gm.changedFiles(p.name, asData(names.join(", ")), st.files.length - 15);
            }
            const f = pickOne(st.files, o.path.replace(/\\/g, "/"), (x) => [x.path], { none: tr().control.common.what.changedNone, many: tr().control.common.what.changedMany });
            if (f.kind === "untracked") return gm.untracked(asData(f.path));
            if (isSensitiveFile(f.path)) return gm.sensitiveChanged(asData(f.path));
            const d = await call("git.diff", { projectId: p.id, path: f.path, staged: f.staged && !f.unstaged });
            if (d.binary) return gm.binary(asData(f.path));
            const lines = d.lines.filter((l) => l.kind === "add" || l.kind === "del").map((l) => `${l.kind === "add" ? gm.added : gm.removed}: ${l.text}`);
            return gm.diff(asData(f.path), d.additions, d.deletions, lines.length ? excerptData(lines.slice(0, 60).join("\n"), 3000) : "");
          }
          /** hash, position in the log (1 = newest) or words of the subject; null when the log has no such position */
          const commitHash = async (ref: string): Promise<string | null> => {
            if (!/^\d{1,2}$/.test(ref) && /^[0-9a-f]{7,40}$/i.test(ref)) return ref;
            const commits = await call("git.log", { projectId: p.id, limit: 30 });
            const c = /^\d{1,2}$/.test(ref) ? commits[Number(ref) - 1] : pickOne(commits, ref, (x) => [x.subject, x.shortHash], { none: tr().control.common.what.commitNone, many: tr().control.common.what.commitMany });
            return c?.hash ?? null;
          };
          if (action === "show") {
            const ref = o?.commit?.trim() || "1";
            const hash = await commitHash(ref);
            if (!hash) return gm.noCommit(p.name, ref);
            const d = await call("git.commitFiles", { projectId: p.id, commit: hash });
            if (o?.path?.trim()) {
              const f = pickOne(d.files, o.path.replace(/\\/g, "/"), (x) => [x.path], { none: tr().control.common.what.commitFileNone, many: tr().control.common.what.commitFileMany });
              if (isSensitiveFile(f.path)) return gm.sensitive(asData(f.path));
              if (f.binary) return gm.binary(asData(f.path));
              const diff = await call("git.commitDiff", { projectId: p.id, commit: hash, path: f.path, origPath: f.origPath ?? undefined });
              const lines = diff.lines.filter((l) => l.kind === "add" || l.kind === "del").map((l) => `${l.kind === "add" ? gm.added : gm.removed}: ${l.text}`);
              return gm.commitFileDiff(asData(f.path), diff.additions, diff.deletions, lines.length ? excerptData(lines.slice(0, 60).join("\n"), 3000) : "");
            }
            if (!d.files.length) return gm.commitNoFiles(p.name);
            const add = d.files.reduce((n, f) => n + f.additions, 0);
            const del = d.files.reduce((n, f) => n + f.deletions, 0);
            const names = d.files.slice(0, 15).map((f) => `${f.path} (+${f.additions} -${f.deletions})`);
            const rest = d.files.length > 15 ? tr().control.common.andMore(d.files.length - 15) : "";
            const body = d.body ? gm.commitBody(excerptData(d.body, 1500)) : "";
            return gm.commitFiles(d.files.length, add, del, asData(names.join(", ")), rest, body);
          }
          if (action === "restore") {
            const ref = o?.commit?.trim();
            if (!ref) return gm.whichCommit;
            const hash = await commitHash(ref);
            if (!hash) return gm.noCommit(p.name, ref);
            const r = await call("git.restoreTo", { projectId: p.id, commit: hash });
            return gm.restored(p.name, asData(r.subject), r.changed, !!r.stashed);
          }
          if (action === "init") {
            await call("git.init", { projectId: p.id });
            return gm.initialized(p.name);
          }
          if (action === "publish") {
            const isPrivate = o?.private !== false;
            const owner = await resolveOwner(call, o?.owner);
            await call("github.publish", { projectId: p.id, private: isPrivate, name: o?.name?.trim() || undefined, owner: owner ?? undefined });
            return gm.published(p.name, isPrivate, owner);
          }
          if (action === "remote") {
            const current = await git.remoteUrl(p.path);
            const url = o?.remove ? null : o?.url?.trim() || (o?.protocol && current ? convertRemoteUrl(current, o.protocol) : undefined);
            if (url === undefined) {
              if (o?.protocol) return current ? gm.remoteNotConvertible(p.name, asData(redactRemoteUrl(current))) : gm.noRemote(p.name);
              return current ? gm.remote(p.name, asData(redactRemoteUrl(current)), remoteKind(current)) : gm.noRemote(p.name);
            }
            if (url === null && current === null) return gm.noRemote(p.name);
            await call("git.setRemote", { projectId: p.id, url });
            return url === null ? gm.remoteRemoved(p.name, asData(redactRemoteUrl(current!))) : gm.remoteSet(p.name, asData(redactRemoteUrl(url)), remoteKind(url));
          }
          if (action === "status") {
            const { summary: s } = await git.status(p.path);
            const sync = [s.ahead ? gm.notPushed(s.ahead) : "", s.behind ? gm.newerOnServer(s.behind) : ""].filter(Boolean);
            const parts = [gm.branch(s.branch ?? null), s.changedCount ? gm.changedCount(s.changedCount) : gm.clean, ...sync, s.conflicted ? gm.conflicts : ""];
            return gm.status(p.name, parts.filter(Boolean).join(", "));
          }
          if (action === "log") {
            const commits = await git.log(p.path, 5);
            if (!commits.length) return gm.noCommits(p.name);
            return gm.log(p.name, commits.map((c) => gm.logLine(asData(`${c.subject} (${c.author})`), dateTime(c.date))).join("\n"));
          }
          if (action === "checkout") {
            const branch = o?.branch?.trim();
            if (!branch) return gm.whichCheckout;
            const busy = sessions.listAll().some((x) => x.projectId === p.id && x.live && (x.status === "running" || x.status === "waiting_approval"));
            if (busy) return gm.sessionBusy(p.name);
            await git.checkout(p.path, branch, o?.create === true);
            projectChanged(p.id);
            return gm.checkedOut(p.name, branch, o?.create === true);
          }
          /** origin's commits did not go in automatically: Claude takes over, as in the Git tab */
          const handOver = async (e: unknown, push: boolean) => {
            const s = await startIntegrationSession(sessions, p.id, e, push);
            if (!s) throw e;
            projectChanged(p.id);
            a.focus = s.id;
            return gm.handOver(refFor(s.id), push);
          };
          if (action === "commit") {
            const st = await git.status(p.path);
            // Secrets and build output are never committed this way; the answer names what was left out.
            const skipped = st.files.filter((f) => isSensitiveFile(f.path) || isArtifactPath(f.path)).map((f) => f.path);
            const paths = st.files.map((f) => f.path).filter((f) => !skipped.includes(f));
            if (!paths.length) return skipped.length ? gm.onlySkipped(skipped.join(", ")) : gm.noChanges(p.name);
            const message = o?.message?.trim() || (await sessions.suggestCommitMessage(p.id, paths)).message;
            await git.commit(p.path, message, paths, false);
            projectChanged(p.id);
            return gm.committed(p.name, asData(message.split("\n")[0]!), skipped.join(", "));
          }
          if (action === "push") {
            let r: Awaited<ReturnType<GitEngine["push"]>>;
            try {
              r = await git.push(p.path, o?.allowProtected === true);
            } catch (e) {
              return handOver(e, true);
            }
            projectChanged(p.id);
            const took = r.integrated ? gm.integrated(r.integrated.remoteCommits) : "";
            return gm.pushed(r.branch, p.name, took);
          }
          let r: Awaited<ReturnType<GitEngine["pull"]>>;
          try {
            r = await git.pull(p.path, o?.merge === true ? "merge" : "rebase");
          } catch (e) {
            return handOver(e, false);
          }
          projectChanged(p.id);
          return `${p.name}: ${r.output}`;
        }),
      pullRequest: (projectName, action, o) =>
        run(async () => {
          const p = target(projectName, o);
          if (!p.gitEnabled) return gitOff(p);
          const gh = this.d.github;
          const pm = tr().control.pr;
          if (!gh) return pm.unavailable;
          const git = this.d.git;
          const head = await git.currentBranch(p.path);
          if (!head) return pm.noBranch(p.name);
          if (action === "fix_checks") {
            const s = await startFixChecksSession({ github: gh, sessions }, p);
            projectChanged(p.id);
            a.focus = s.id;
            return pm.fixing(refFor(s.id));
          }
          const pr = await gh.prForBranch(p.path);
          if (action === "status") {
            if (!pr) return pm.none(head);
            const state = pr.state === "OPEN" ? (pr.draft ? pm.openDraft : pm.open) : pr.state === "MERGED" ? pm.merged : pr.state === "CLOSED" ? pm.closed : pr.state;
            const c = pr.checks;
            const checks = !c.total
              ? pm.noChecks
              : c.failed
                ? pm.checksFailed(c.failed, c.total)
                : c.pending
                  ? pm.checksPending(c.pending, c.total)
                  : pm.checksGreen(c.total);
            const review = pr.reviewDecision === "APPROVED" ? pm.approved : pr.reviewDecision === "CHANGES_REQUESTED" ? pm.changesRequested : pr.reviewDecision === "REVIEW_REQUIRED" ? pm.reviewRequired : "";
            return pm.status(pr.number, asData(pr.title), pr.head, pr.base, state, checks, review);
          }
          if (pr?.state === "OPEN") return pm.exists(head, pr.number, asData(pr.title));
          const base = await git.defaultBranch(p.path);
          if (head === base) return pm.onBase(p.name, base);
          const draft = await sessions.suggestPullRequest(p.id);
          // The PR needs the branch on GitHub; pushing a feature branch is always allowed.
          await git.push(p.path, false);
          await gh.createPr(p.path, { title: draft.title, body: draft.body, base: draft.base, head: draft.head, draft: o?.draft === true });
          projectChanged(p.id);
          return pm.created(asData(draft.title), draft.head, draft.base, !!o?.draft);
        }),
      removeAgent: (projectName, o) =>
        run(async () => {
          const p = target(projectName, o);
          const ag = tr().control.agents;
          if (!p.parentId) return ag.notWorktreeRemove(p.name);
          const parentId = p.parentId;
          const removeIt = async () => {
            const r = await removeWorktree(p.id, o?.force === true, removal, { deleteBranch: o?.deleteBranch === true });
            // The removed one too: windows only reload the project an event names.
            projectChanged(p.id);
            projectChanged(parentId);
            const branch = r.deletedBranch ? ag.branchDeleted(r.deletedBranch) : r.branchError ? ag.branchError(r.branchError) : ag.branchKept;
            return ag.removed(p.name, branch);
          };
          if (o?.force !== true && o?.deleteBranch !== true) return await removeIt();
          const lost = [o?.force === true && ag.lostChanges, o?.deleteBranch === true && ag.lostBranch].filter(Boolean).join(ag.and);
          return askUser(ag.confirmRemove(p.name, lost), removeIt);
        }),
      finishAgent: (projectName, action, o) =>
        run(async () => {
          const p = target(projectName, o);
          const ag = tr().control.agents;
          if (!p.parentId) return ag.notWorktree(p.name);
          if (action === "review") {
            const r = await call("agents.review", { projectId: p.id });
            const facts = [
              ag.commits(r.ahead, r.branch ?? null, r.filesChanged),
              r.uncommitted ? ag.uncommitted(r.uncommitted) : "",
              r.behind ? ag.behind(r.targetBranch ?? null, r.behind) : "",
              r.busy ? ag.busy : "",
            ].filter(Boolean);
            return [
              ag.review(p.name, facts.join(", ")),
              r.commits.length ? ag.lastCommits(asData(r.commits.slice(0, 3).map((c) => c.subject).join("; "))) : "",
              r.summary.trim() ? ag.summary(excerptData(r.summary, 1500)) : "",
              r.mergeBlocker ? ag.blocked(r.mergeBlocker) : ag.canMerge(r.targetBranch ?? null),
            ]
              .filter(Boolean)
              .join("\n");
          }
          const finisher = this.d.agentFinish;
          if (!finisher) return ag.finishUnavailable;
          const finish = async () => (await finisher.finish(p.id, action)).message;
          if (action === "merge") return await finish();
          return askUser(ag.confirmDiscard(p.name), finish);
        }),
      projects: () =>
        run(async () => {
          const all = this.d.projects.all().filter((p) => p.exists);
          const pj = tr().control.projects;
          if (!all.length) return pj.none;
          const live = sessions.listLive();
          const lines = await Promise.all(
            all.map(async (p) => {
              const n = live.filter((s) => s.projectId === p.id).length;
              const branch = p.gitEnabled ? await this.d.git.currentBranch(p.path).catch(() => null) : null;
              const dev = await this.d.devServers.state(p.id).then(
                (st) => st.status === "running",
                () => false,
              );
              return [p.name, p.group ? pj.group(p.group) : "", branch ? pj.branch(branch) : p.gitEnabled ? "" : pj.noGit, dev ? pj.devRunning : "", n ? pj.active(n) : ""].filter(Boolean).join(", ");
            }),
          );
          return lines.join("\n");
        }),
      project: (projectName, action, o) =>
        run(async () => {
          const pj = tr().control.projects;
          const parentDir = async () => {
            const dir = o?.path?.trim() || (await call("settings.get", {})).defaultProjectDir;
            if (!dir) throw new Error(pj.whichFolder);
            return dir;
          };
          if (action === "create") {
            const name = o?.name?.trim();
            if (!name) return pj.whatName;
            const withGitHub = !!o?.github && o.git !== false;
            const owner = withGitHub ? await resolveOwner(call, o?.owner) : null;
            const r = await call("projects.create", { name, parentDir: await parentDir(), gitInit: o?.git !== false, gitEnabled: o?.git !== false, github: withGitHub ? { private: o?.github === "private", owner } : null });
            projectChanged(r.project.id);
            const gh = !r.github ? "" : r.github.url ? pj.githubCreated(o?.github === "public", owner) : pj.githubFailed(r.github.error ?? null);
            return pj.created(r.project.name, r.project.gitEnabled, gh);
          }
          if (action === "import") {
            const dir = o?.path?.trim();
            if (!dir) return pj.whichDir;
            const withGitHub = !!o?.github && o.git !== false;
            const owner = withGitHub ? await resolveOwner(call, o?.owner) : null;
            const p = await call("projects.import", { path: dir, gitEnabled: o?.git !== false });
            projectChanged(p.id);
            const forcedGit = o?.git === false && p.gitEnabled ? pj.forcedGit : "";
            const done = pj.imported(p.name, p.gitEnabled, forcedGit);
            if (!withGitHub) return done;
            try {
              await call("github.publish", { projectId: p.id, private: o?.github === "private", owner: owner ?? undefined });
              projectChanged(p.id);
              return `${done}${pj.githubCreated(o?.github === "public", owner)}`;
            } catch (e) {
              return `${done}${pj.githubFailed(e instanceof Error ? e.message : String(e))}`;
            }
          }
          if (action === "clone") {
            const raw = o?.url?.trim();
            if (!raw) return pj.whichRepo;
            let url = raw;
            if (!/:\/\/|@|\.git$/i.test(raw)) {
              // A loose name ("shop api") against the repositories of the GitHub account.
              const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
              const repos = await call("github.repos", {});
              const repo = pickOne(repos, plain(raw), (r) => [r.fullName, plain(r.fullName.split("/").pop() ?? ""), plain(r.fullName)], { none: tr().control.common.what.repoNone, many: tr().control.common.what.repoMany });
              url = repo.cloneUrl;
            }
            const p = await call("projects.clone", { url, parentDir: await parentDir(), dirName: o?.name?.trim() || undefined });
            projectChanged(p.id);
            return pj.cloned(p.name);
          }
          if (action === "rename_group" || action === "dissolve_group") {
            const from = o?.group?.trim();
            if (!from) return pj.whichGroup;
            const to = action === "rename_group" ? o?.name?.trim() : null;
            if (to === "" || to === undefined) return pj.whatGroupName;
            const members = this.d.projects.all().filter((x) => x.group?.toLowerCase() === from.toLowerCase());
            // Folders move only when told so; unasked FORGE asks first.
            const info = await call("projects.groupFolderInfo", { group: from });
            if (info.exists && o?.moveFolder === undefined) return pj.askMoveFolders(asData(info.path ?? ""));
            const blocked = o?.moveFolder ? info.moves.find((m) => m.blocker) : undefined;
            if (blocked?.blocker) return pj.folderBlocked(blocked.blocker);
            const { count, note } = await call("projects.renameGroup", { from, to, moveFolders: o?.moveFolder === true });
            for (const x of members) projectChanged(x.id);
            const name = members[0]?.group ?? from;
            const moved = o?.moveFolder && info.exists ? (to ? pj.foldersMoved(1) : info.moves.length ? pj.foldersMoved(info.moves.length) : "") : "";
            return `${to ? pj.groupRenamed(name, to, count) : pj.groupDissolved(name, count)}${moved}${note ? pj.folderNote(note) : ""}`;
          }
          if (action === "create_group") {
            const name = o?.name?.trim() || o?.group?.trim();
            if (!name) return pj.whatGroupName;
            const r = await call("projects.createGroup", { group: name });
            return pj.groupCreated(name, r.path ? asData(r.path) : null);
          }
          if (action === "sort_folders") {
            const group = o?.group?.trim() || null;
            const plan = await call("projects.sortFoldersPlan", { group });
            if (!plan.moves.length) return pj.sortNothing;
            const list = plan.moves.map((mv) => (mv.blocker ? `${mv.name} (${mv.blocker})` : `${mv.name} -> ${mv.to}`)).join("; ");
            if (o?.moveFolder !== true) return pj.sortAsk(asData(list));
            const ids = plan.moves.filter((mv) => !mv.blocker).map((mv) => mv.projectId);
            const r = await call("projects.sortFolders", { projectIds: ids });
            for (const id of ids) projectChanged(id);
            const skipped = [...plan.moves.filter((mv) => mv.blocker).map((mv) => `${mv.name} (${mv.blocker})`), ...r.failed.map((f) => `${f.name} (${f.error})`)];
            return `${pj.sorted(r.moved)}${skipped.length ? pj.sortFailed(asData(skipped.join("; "))) : ""}`;
          }
          if (action === "folders") {
            const r = await call("projects.untracked", {});
            const missing = this.d.projects.all().filter((x) => !x.exists && !x.parentId && !isTmpChat(x));
            const list = r.folders.map((f) => pj.untrackedItem(f.name, f.group, f.missingProject?.name ?? null)).join("; ");
            const gone = missing.length ? pj.missingFolders(missing.map((x) => x.name).join(", ")) : "";
            return `${r.folders.length ? pj.untracked(asData(list)) : pj.noUntracked}${gone}`;
          }
          if (action === "add_folder" || action === "hide_folder" || action === "show_folder") {
            const r = await call("projects.untracked", {});
            const pool = action === "show_folder" ? r.hidden : r.folders;
            const needle = (o?.path ?? o?.name ?? "").trim().toLowerCase();
            if (!needle) return pj.whichUntracked;
            const f = pickOne(pool, needle, (x) => [x.path.toLowerCase(), x.name.toLowerCase()], { none: tr().control.common.what.folderNone, many: tr().control.common.what.folderMany });
            if (action === "add_folder") {
              const p = await call("projects.import", { path: f.path, gitEnabled: true, group: f.group });
              projectChanged(p.id);
              return pj.imported(p.name, p.gitEnabled, "");
            }
            await call("projects.hideFolder", { path: f.path, hidden: action === "hide_folder" });
            return action === "hide_folder" ? pj.folderHidden(asData(f.name)) : pj.folderShown(asData(f.name));
          }
          const p = target(projectName, o, action === "relocate" || action === "remove" || action === "info");
          if (action === "relocate") {
            let dir = o?.path?.trim();
            if (!dir) {
              const r = await call("projects.untracked", {});
              dir = [...r.folders, ...r.hidden].find((f) => f.missingProject?.id === p.id)?.path;
              if (!dir) return pj.noSuggestion(p.name);
            }
            const next = await call("projects.relocate", { projectId: p.id, path: dir });
            projectChanged(next.id);
            return pj.relocated(next.name, asData(next.path));
          }
          if (action === "group") {
            // A worktree shows under its project's group, so the project is the one that moves.
            const owner = p.parentId ?? p.id;
            const group = o?.group?.trim() || null;
            const plan = await call("projects.folderPlan", { projectIds: [owner], group });
            const mv = plan.moves[0];
            if (mv && o?.moveFolder === undefined) return pj.askMoveFolders(asData(`${mv.from} -> ${mv.to}`));
            if (mv?.blocker && o?.moveFolder) return pj.folderBlocked(mv.blocker);
            const next = await call("projects.update", { projectId: owner, group, moveFolder: o?.moveFolder === true });
            projectChanged(next.id);
            const moved = mv && o?.moveFolder ? pj.foldersMoved(1) : "";
            return `${next.group ? pj.grouped(next.name, next.group) : pj.ungrouped(next.name)}${moved}`;
          }
          if (action === "info") return pj.info(p.name, !!p.favorite, !!p.parentId, projectText(p));
          if (action === "remove") {
            if (p.parentId) return pj.isWorktree(p.name);
            const deleteFolder = o?.deleteFolder === true;
            const deleteGitHubRepo = o?.deleteGitHubRepo === true;
            const remove = async () => {
              const r = await call("projects.remove", { projectId: p.id, deleteFolder, deleteGitHubRepo });
              projectChanged(p.id);
              return [pj.removed(p.name), r.folderDeleted ? pj.folderDeleted : pj.folderKept, r.githubDeleted ? pj.repoDeleted : ""]
                .filter(Boolean)
                .join(" ");
            };
            // Even without folder or repository: the session history in FORGE goes with it.
            if (!deleteFolder && !deleteGitHubRepo) return askUser(pj.confirmRemove(p.name), remove);
            const info = await call("projects.removalInfo", { projectId: p.id });
            if (deleteGitHubRepo && !info.githubRepo) return pj.noRepo(p.name);
            if (deleteGitHubRepo && !info.githubSignedIn) return pj.notSignedIn;
            if (deleteGitHubRepo && !info.githubCanDelete) return pj.needsDeleteRepo;
            if (deleteFolder && info.folderBlocker) return tr().control.error(info.folderBlocker);
            const what = [deleteFolder && pj.deleteFolder(p.name), deleteGitHubRepo && pj.deleteRepo(asData(info.githubRepo ?? ""))]
              .filter(Boolean)
              .join(pj.and);
            return askUser(pj.confirmDelete(what), remove);
          }
          if (action === "rename") {
            const name = o?.name?.trim();
            if (!name) return pj.whatName;
            const next = await call("projects.update", { projectId: p.id, name });
            projectChanged(p.id);
            return pj.renamed(p.name, next.name);
          }
          if (action === "favorite") {
            const favorite = o?.favorite !== false;
            await call("projects.update", { projectId: p.id, favorite });
            projectChanged(p.id);
            return favorite ? pj.favorite(p.name) : pj.noFavorite(p.name);
          }
          const effort = o?.defaultEffort;
          const provider = o?.provider;
          const before = provider ? { model: null, effort: null, ...p.providerModels?.[provider] } : null;
          const models =
            provider && before
              ? o.defaultModel !== undefined || effort
                ? { providerModels: { [provider]: { model: o.defaultModel === undefined ? before.model : ((await modelOf(provider, clearable(o.defaultModel) ?? undefined)) ?? null), effort: effort ? (effort === "default" ? null : effort) : before.effort } } }
                : {}
              : {
                  ...(o?.defaultModel !== undefined ? { defaultModel: clearable(o.defaultModel) } : {}),
                  ...(effort === "default" ? { defaultEffort: null } : EffortLevel.safeParse(effort).success ? { defaultEffort: EffortLevel.parse(effort) } : {}),
                };
          const patch = {
            ...(o?.profile ? { profile: o.profile } : {}),
            ...models,
            ...(o?.testCommand !== undefined ? { testCommand: o.testCommand.trim() || null } : {}),
            ...(o?.devCommand !== undefined ? { devCommand: o.devCommand.trim() || null } : {}),
            ...(o?.git !== undefined ? { gitEnabled: o.git } : {}),
            ...(o?.agents !== undefined ? { agentsEnabled: o.agents } : {}),
            ...(o?.knowledge !== undefined ? { knowledgeEnabled: o.knowledge } : {}),
          };
          if (!Object.keys(patch).length) return pj.settings(p.name, projectText(p));
          const next = await call("projects.update", { projectId: p.id, ...patch });
          projectChanged(p.id);
          const saved = pj.saved(next.name, projectText(next));
          return p.agentsEnabled && !next.agentsEnabled ? `${saved} ${pj.agentsOffWarning}` : saved;
        }),
      files: (projectName, action, o) =>
        run(async () => {
          const p = target(projectName, o);
          const fm = tr().control.files;
          const rel = (o?.path ?? "").trim().replace(/\\/g, "/").replace(/^\.?\/+/, "");
          if (action === "read") {
            if (!rel) return fm.whichFile;
            // Keys would go to the speech service and be read out, like the values of dev_settings.
            if (isSensitiveFile(rel)) return fm.sensitive(asData(rel));
            const f = await call("projects.readFile", { projectId: p.id, path: rel });
            if (f.binary) return fm.notText(asData(rel));
            if (!f.content.trim()) return fm.empty(asData(rel));
            return fm.content(asData(rel), !!f.truncated, excerptData(f.content, 4000));
          }
          if (action === "find") {
            if (!rel) return fm.whichFile;
            const { files } = await call("projects.allFiles", { projectId: p.id });
            const hits = matchingFiles(files, rel);
            if (!hits.length) return fm.noMatch(p.name, asData(rel));
            const shown = hits.slice(0, 10).map((f) => f.path);
            return fm.found(hits.length, asData(shown.join(", ")), hits.length - 10);
          }
          const entries = await call("projects.listFiles", { projectId: p.id, dir: rel });
          if (!entries.length) return rel ? fm.emptyDir(asData(rel)) : fm.emptyProject(p.name);
          const list = (xs: string[]) => `${xs.slice(0, 40).join(", ")}${xs.length > 40 ? tr().control.common.andMore(xs.length - 40) : ""}`;
          const dirs = entries.filter((e) => e.isDir).map((e) => e.name);
          const files = entries.filter((e) => !e.isDir).map((e) => e.name);
          return asData([dirs.length ? fm.dirs(list(dirs)) : "", files.length ? fm.list(list(files)) : ""].filter(Boolean).join(" "));
        }),
      claudeMd: (projectName, action, o) =>
        run(async () => {
          const p = optionalTarget(projectName, o);
          const cm = tr().control.claudeMd;
          if (action === "list") {
            const files = await call("config.memoryList", { projectId: p?.id, agent: o?.provider });
            return files.map((f) => `${f.label}: ${f.exists ? cm.exists : cm.missing}`).join("\n");
          }
          const scope = o?.scope ?? (p ? "project" : "global");
          if (scope !== "global" && !p) return tr().control.common.whichFor;
          const projectId = scope === "global" ? undefined : p?.id;
          const where = scope === "global" ? cm.global : scope === "local" ? cm.local(p!.name) : cm.project(p!.name);
          const doc = await call("config.memoryRead", { projectId, scope, agent: o?.provider });
          if (action === "read") return doc.content.trim() ? cm.read(where, excerptData(doc.content, 4000)) : cm.empty(where);
          const text = o?.text?.trim();
          if (!text) return cm.whatToAdd;
          const content = doc.content.trim() ? `${doc.content.trimEnd()}\n\n${text}\n` : `${text}\n`;
          await call("config.memoryWrite", { projectId, scope, agent: o?.provider, content, expectedMtimeMs: doc.mtimeMs });
          return cm.added(where);
        }),
      sessions: (action, o) =>
        run(async () => {
          const sm = tr().control.sessions;
          if (action === "day_report") {
            const p = o?.project?.trim() ? findProject(o.project) : null;
            const today = new Date();
            const date = localDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() - Math.max(0, Math.round(o?.daysBack ?? 0))));
            if (o?.summary) {
              const r = await call("reports.dailySummary", { projectId: p?.id, date });
              return sm.summary(asData(r.summary));
            }
            // One block for the whole report: titles, commit messages and questions in it are data.
            const text = reportText(await call("reports.daily", { projectId: p?.id, date }), { ref: refFor });
            return text.length > REPORT_MAX ? sm.reportCut(asData(text.slice(0, REPORT_MAX)), text.length) : asData(text);
          }
          if (action === "list") {
            const p = o?.project?.trim() ? findProject(o.project) : null;
            const query = o?.query?.trim().toLowerCase();
            let external = 0;
            let list: Array<{ id: string; title: string | null; status: string; live: boolean; updatedAt: string; projectName: string }>;
            if (p) {
              const r = await call("sessions.list", { projectId: p.id });
              external = r.external.length;
              list = r.sessions
                .filter((s) => (!query || (s.title ?? "").toLowerCase().includes(query)) && (!o?.status || s.status === o.status))
                .map((s) => ({ ...s, projectName: p.name }));
            } else list = await call("sessions.listAll", { query: query || undefined, status: o?.status });
            list = [...list].sort((x, y) => y.updatedAt.localeCompare(x.updatedAt));
            const outside = external ? sm.external(external) : "";
            if (!list.length) return sm.noMatch(outside);
            const lines = list.slice(0, 10).map((s) => sm.line(refFor(s.id), asData(s.title ?? tr().control.untitled), p ? null : s.projectName, statusText(s), dateTime(s.updatedAt)));
            return `${list.length > 10 ? sm.newest(list.length) : ""}${lines.join("\n")}${outside}`;
          }
          if (action === "archive_list" || action === "unarchive") {
            const p = o?.project?.trim() ? findProject(o.project) : null;
            const archive = (await call("sessions.listAll", { archived: "only" })).filter((s) => !p || s.projectId === p.id);
            if (action === "archive_list") {
              const query = o?.query?.trim().toLowerCase();
              const list = archive.filter((s) => !query || (s.title ?? "").toLowerCase().includes(query));
              if (!list.length) return query ? sm.archiveNoMatch : sm.archiveEmpty;
              const lines = list.slice(0, 10).map((s) => sm.archiveLine(refFor(s.id), asData(s.title ?? tr().control.untitled), p ? null : s.projectName, dateTime(s.updatedAt)));
              return `${sm.archiveCount(list.length)}${lines.join("\n")}`;
            }
            // Archived sessions are in no other list, so a title is looked up in the archive itself.
            const raw = o?.session?.trim() ?? "";
            if (!raw) throw new Error(tr().control.common.whichSession);
            const known = /^S?\d+$/i.test(raw.replace(/\s+/g, "")) ? resolve(raw) : null;
            const q = raw.toLowerCase();
            const exact = archive.filter((s) => (s.title ?? "").toLowerCase() === q);
            const hits = known ? [known] : exact.length ? exact : archive.filter((s) => (s.title ?? "").toLowerCase().includes(q));
            if (!hits.length) return sm.notInArchive(raw);
            if (hits.length > 1) {
              throw new Error(tr().control.common.manySessions(raw, hits.slice(0, 5).map((s) => `${refFor(s.id)} ${asData(s.title ?? tr().control.untitled)}`).join(", ")));
            }
            const s = hits[0]!;
            if (!s.archived) return sm.notArchived(refFor(s.id));
            await call("sessions.archive", { sessionId: s.id, archived: false });
            return sm.unarchived(refFor(s.id));
          }
          if (action === "archive") {
            const s = resolve(o?.session ?? "");
            if (s.archived) return sm.alreadyArchived(refFor(s.id));
            await call("sessions.archive", { sessionId: s.id, archived: true });
            if (a.focus === s.id) a.focus = null;
            return sm.archived(refFor(s.id));
          }
          const transcripts = o?.keepTranscript === true ? sm.keepTranscripts : sm.deleteTranscripts;
          const s = action === "delete" || action === "rewind" || action === "edit" ? another(o?.session ?? "") : resolve(o?.session ?? "");
          const r = refFor(s.id);
          if (action === "delete") {
            return askUser(sm.confirmDelete(r, asData(s.title ?? tr().control.untitled), transcripts), async () => {
              const res = await call("sessions.delete", { sessionId: s.id, deleteTranscript: o?.keepTranscript !== true });
              if (a.focus === s.id) a.focus = null;
              return res.deleted ? sm.deleted(r, !!res.transcriptDeleted) : sm.notDeleted(r);
            });
          }
          if (action === "ui_compare" || action === "ui_compare_retake") {
            const c = await call("uiCompare.latest", { sessionId: s.id });
            if (!c) return sm.noCompare(r);
            if (action === "ui_compare_retake") {
              await call("uiCompare.retake", { sessionId: s.id, compareId: c.id });
              return sm.retake(r);
            }
            const files = sm.uiFiles(c.files.length);
            const state =
              c.status === "ready" ? sm.compareReady : c.status === "capturing" ? sm.compareCapturing : c.status === "unchanged" ? sm.compareUnchanged : sm.compareFailed(asData(c.error ?? sm.unknownError));
            return sm.compare(r, dateTime(c.createdAt), asData(c.url), files, asData(c.files.slice(0, 5).join(", ")), state);
          }
          if (action === "rewind") {
            const prompt = await promptBack(s.id, o?.messagesBack ?? 1);
            const res = await call("sessions.rewind", { sessionId: s.id, messageUuid: prompt.uuid, dryRun: false });
            if (!res.canRewind) return sm.cannotRewind(r, res.error ?? null);
            if (!res.filesChanged.length) return sm.nothingToRewind(r);
            return sm.rewound(r, excerptData(prompt.text, 120), res.filesChanged.length);
          }
          if (action === "edit") {
            const text = o?.text?.trim();
            if (!text) return sm.editText;
            const prompt = await promptBack(s.id, o?.messagesBack ?? 1);
            await call("sessions.edit", { sessionId: s.id, seq: prompt.seq, text });
            return sm.edited(excerptData(prompt.text, 120), r);
          }
          if (action === "handoff") {
            const tokens = s.context?.totalTokens;
            const next = await call("sessions.handoff", { sessionId: s.id });
            a.focus = next.id;
            const size = tokens ? sm.handoffSize(Math.round(tokens / 1000)) : "";
            return sm.handedOff(r, refFor(next.id), size);
          }
          const before = o?.messagesBack ? await promptBack(s.id, o.messagesBack) : null;
          const res = await call("sessions.fork", { sessionId: s.id, beforeSeq: before?.seq, rewindFiles: o?.rewindFiles === true });
          const files = res.filesChanged?.length ? sm.forkFiles(res.filesChanged.length) : "";
          if (!res.session) return sm.forkNothing(files);
          a.focus = res.session.id;
          const cut = before && res.prompt ? sm.forkCut(excerptData(res.prompt, 300)) : "";
          return sm.forked(refFor(res.session.id), r, files, cut);
        }),
      extensions: (kind, action, o) =>
        run(async () => {
          const p = optionalTarget(o?.project, o);
          const xm = tr().control.extensions;
          const projectId = p?.id;
          const name = () => {
            const n = o?.name?.trim();
            if (!n) throw new Error(xm.whichName);
            return n;
          };
          const only = (actions: string) => xm.only(actions);
          const agent = providerOf(o?.provider);
          const who = agent ? { agent } : {};
          if (kind === "mcp") {
            if (action === "list") {
              const list = await call("mcp.list", { ...who, projectId });
              const state = xm.mcpState;
              return list.length
                ? xm.mcpList(asData(list.map((m) => `${m.name} ${state[m.status]}${m.scope ? ` (${xm.mcpScope[m.scope]})` : ""}`).join(", ")))
                : xm.mcpNone;
            }
            if (action === "login") {
              const server = name();
              const r = await call("mcp.login", { ...who, projectId, name: server });
              return r.url ? xm.mcpLoginStarted(server) : xm.mcpLoginNotNeeded(server);
            }
            if (action === "logout") {
              await call("mcp.logout", { ...who, projectId, name: name() });
              return xm.mcpLoggedOut(name());
            }
            if (action !== "add" && action !== "remove" && action !== "read" && action !== "enable" && !(agent && action === "disable")) return only(xm.mcpOnly);
            const whereOf = (scope: "user" | "project" | "local") =>
              !p || scope === "user" ? xm.mcpScope[scope] : scope === "project" ? xm.inProject(p.name) : xm.localIn(p.name);
            if (action === "read") {
              const c = await call("mcp.get", { ...who, projectId, name: name() });
              const auth = [
                Object.keys(c.headers).length ? xm.mcpHeaders(Object.keys(c.headers).join(", ")) : "",
                Object.keys(c.env).length ? xm.mcpEnv(Object.keys(c.env).join(", ")) : "",
                c.oauth ? xm.mcpOauth : "",
              ].join("");
              const target = [c.target, ...c.args].join(" ");
              return xm.mcpRead(c.name, c.transport, asData(target), whereOf(c.scope), auth);
            }
            if (agent && (action === "enable" || action === "disable")) {
              await call("mcp.setEnabled", { agent, projectId, name: name(), enabled: action === "enable" });
              return xm.pluginSwitched(name(), action === "enable");
            }
            if (action === "enable") {
              if (!p) return tr().control.common.whichFor;
              const c = await call("mcp.get", { ...who, projectId, name: name() });
              if (c.scope !== "project") return xm.mcpApproveProject;
              await call("mcp.approve", { projectId: p.id, name: c.name });
              return xm.mcpApproved(c.name, p.name);
            }
            if (action === "add") {
              const scope = agent ? "user" : (o?.scope ?? (p ? "local" : "user"));
              if (scope !== "user" && !p) return tr().control.common.whichFor;
              const serverTarget = o?.target?.trim();
              if (!serverTarget) return xm.whichTarget;
              const transport = o?.transport ?? (/^https?:\/\//i.test(serverTarget) ? "http" : "stdio");
              const token = o?.token?.trim();
              if (token && transport === "stdio") return xm.mcpTokenStdio;
              const args = o?.args?.trim() ? o.args.trim().split(/\s+/) : [];
              const headers: Record<string, string> = token ? { Authorization: `Bearer ${token.replace(/^bearer\s+/i, "")}` } : {};
              const r = await call("mcp.add", { ...who, projectId, name: name(), scope, transport, target: serverTarget, args, env: {}, headers });
              return r.ok ? xm.mcpAdded(name(), whereOf(scope)) : tr().control.error(excerptData(r.output, 400));
            }
            const scope = o?.scope ?? (await call("mcp.get", { ...who, projectId, name: name() })).scope;
            if (scope !== "user" && !p) return tr().control.common.whichFor;
            const where = whereOf(scope);
            const r = await call("mcp.remove", { ...who, projectId, name: name(), scope });
            return r.ok ? xm.mcpRemoved(name(), where) : tr().control.error(excerptData(r.output, 400));
          }
          if (kind === "skill" || kind === "agent") {
            const [one, many] = kind === "skill" ? [xm.skill, xm.skills] : [xm.agent, xm.agents];
            const docs = await call("config.docs", { ...who, kind, projectId });
            if (action === "list") {
              if (!docs.length) return xm.none(many);
              return xm.docList(many, asData(docs.map((d) => `${d.name}${d.scope === "project" ? xm.projectMark : ""}${d.description ? `: ${d.description.slice(0, 160)}` : ""}`).join("\n")));
            }
            if (action === "add") {
              const scope = o?.scope === "user" || !p ? "user" : "project";
              const docName = slugify(name(), 64);
              if (!docName) return xm.nameNeedsLetters;
              await call("config.docCreate", { ...who, kind, scope, name: docName, description: o?.description?.trim() ?? "", projectId });
              return xm.docCreated(one, docName, scope === "project" ? xm.inProject(p!.name) : xm.global);
            }
            if (action !== "read" && action !== "remove") return only(xm.docOnly(many));
            const doc = pickOne(docs, name(), (d) => [d.name, d.name.replace(/-/g, " ")], { none: xm.docNone(one), many });
            if (action === "read") {
              const d = await call("config.docRead", { ...who, kind, scope: doc.scope, name: doc.name, projectId });
              return xm.docRead(one, doc.name, excerptData(d.content, 3000));
            }
            await call("config.docDelete", { ...who, kind, scope: doc.scope, name: doc.name, projectId });
            return xm.docDeleted(one, doc.name);
          }
          if (kind === "command") {
            if (action !== "list") return only(xm.commandOnly);
            const own = (await call("system.commands", { ...who, projectId })).filter((c) => !c.builtin);
            return own.length ? xm.commands(asData(own.map((c) => `${c.name}${c.description ? `: ${c.description.slice(0, 120)}` : ""}`).join("\n"))) : xm.noCommands;
          }
          if (kind === "hook") {
            if (action !== "list" && action !== "read") return only(xm.hookOnly);
            const scope = o?.scope ?? (p ? "project" : "user");
            if (scope !== "user" && !p) return tr().control.common.whichFor;
            const r = await call("config.hooksRead", { ...who, scope, projectId });
            let events: Record<string, unknown> = {};
            try {
              const parsed: unknown = JSON.parse(r.hooks || "{}");
              if (parsed && typeof parsed === "object") events = parsed as Record<string, unknown>;
            } catch {
              // Shown as text below.
            }
            const names = Object.entries(events).map(([e, v]) => `${e} (${Array.isArray(v) ? v.length : 1})`);
            const hookWhere = scope === "user" ? xm.global : xm.hooksIn(p!.name);
            if (!names.length && !r.hooks.trim().replace(/^\{\s*\}$/, "")) return xm.noHooks(hookWhere);
            return xm.hooks(hookWhere, asData(names.join(", ")), action === "read" ? excerptData(r.hooks, 2000) : "");
          }
          if (kind === "marketplace") {
            if (action === "list" || action === "read") {
              const list = await call("plugins.marketplaces", { ...who });
              return list.length ? xm.marketplaces(asData(list.map((x) => `${x.name} (${x.location})`).join(", "))) : xm.noMarketplaces;
            }
            if (action === "add") {
              const source = o?.target?.trim() || name();
              await call("plugins.addMarketplace", { ...who, source });
              return xm.marketplaceAdded(asData(source));
            }
            if (action === "remove") {
              await call("plugins.removeMarketplace", { ...who, name: name() });
              return xm.marketplaceRemoved(name());
            }
            return only(xm.marketplaceOnly);
          }
          if (action === "import") {
            if (!agent || AGENT_FEATURES[agent].plugins !== "source") return xm.importOnly;
            const list = await call("plugins.import", { agent });
            return xm.plugins(asData(list.map((x) => x.name).join(", ")));
          }
          if (agent && AGENT_FEATURES[agent].plugins === "source" && action === "add") {
            const target = o?.target?.trim() || name();
            await call("plugins.installFrom", { agent, target });
            return xm.pluginInstalled(target);
          }
          const listed = await call("plugins.catalog", { ...who });
          // Some catalogs are too large to list; what is asked for is looked up there.
          const wanted = (o?.query ?? o?.name ?? "").trim();
          const catalog = agent && AGENT_FEATURES[agent].plugins === "search" && wanted.length >= 2 && (action === "list" || action === "read" || action === "add") ? [...listed, ...(await call("plugins.search", { agent, query: wanted })).filter((x) => !listed.some((l) => l.id === x.id))] : listed;
          const pluginState = (x: (typeof catalog)[number]) => (!x.installed ? xm.notInstalled : x.enabled === false ? xm.installedOff : xm.installed);
          if (action === "list" || action === "read") {
            const q = (o?.query ?? o?.name ?? "").trim().toLowerCase();
            if (q) {
              const hits = catalog.filter((x) => `${x.name} ${x.description}`.toLowerCase().includes(q)).slice(0, 8);
              return hits.length ? asData(hits.map((x) => `${x.name}, ${pluginState(x)}: ${x.description.slice(0, 160)}`).join("\n")) : xm.noPlugin(q);
            }
            const installed = catalog.filter((x) => x.installed);
            return installed.length ? xm.plugins(asData(installed.map((x) => `${x.name}${x.enabled === false ? xm.pluginOff : ""}`).join(", "))) : xm.noPlugins;
          }
          const plugin = pickOne(catalog, name(), (x) => [x.name, x.id], { none: tr().control.common.what.pluginNone, many: tr().control.common.what.pluginMany });
          if (action === "add") {
            if (plugin.installed) return xm.alreadyInstalled(plugin.name);
            await call("plugins.install", { ...who, id: plugin.id });
            return xm.pluginInstalled(plugin.name);
          }
          if (!plugin.installed) return xm.pluginNotInstalled(plugin.name);
          if (agent && (action === "update" || action === "configure")) return xm.claudeOnly;
          if (action === "update") {
            await call("plugins.update", { id: plugin.id });
            return xm.pluginUpdated(plugin.name);
          }
          if (action === "configure") {
            const options = await call("plugins.options", { id: plugin.id });
            const given = Object.entries(o?.values ?? {});
            if (!given.length) {
              if (!options.length) return xm.pluginNoSettings(plugin.name);
              return xm.pluginSettings(plugin.name, asData(options.map((x) => `${x.key}: ${x.title}, ${x.sensitive ? (x.isSet ? xm.pluginSecretSet : xm.pluginSecretUnset) : x.value || xm.pluginValueEmpty}`).join("; ")));
            }
            // A key passed in here would end up in the session's transcript.
            const secret = given.find(([k]) => options.find((x) => x.key === k)?.sensitive);
            if (secret) return xm.pluginSecretOnComputer(secret[0]);
            const unknown = given.find(([k]) => !options.some((x) => x.key === k));
            if (unknown) return xm.pluginUnknownSetting(unknown[0]);
            await call("plugins.configure", { id: plugin.id, values: Object.fromEntries(given) });
            return xm.pluginConfigured(plugin.name);
          }
          if (action === "remove") {
            await call("plugins.uninstall", { ...who, id: plugin.id });
            return xm.pluginRemoved(plugin.name);
          }
          await call("plugins.setEnabled", { ...who, id: plugin.id, enabled: action === "enable" });
          return xm.pluginSwitched(plugin.name, action === "enable");
        }),
      forgeSettings: (patch) =>
        run(async () => {
          const cur = await call("settings.get", {});
          const update: Partial<Settings> = {};
          const changed: Array<keyof ForgeSettingsPatch> = [];
          const flags = ["claudeEnabled", "sounds", "uiSounds", "desktopNotifications", "enterToSend", "inlineImages", "focusChat", "autoContinueAfterLimit", "limitWarnings", "idleCompaction", "fullContextWindow", "promptSuggestions", "autoBackgroundTasks", "updateChecks", "debugLogs", "uiCompare", "knowledgeCare", "askPushOnClose", "usageStats", "lowPower"] as const;
          for (const k of flags) {
            const v = patch[k];
            if (v === undefined) continue;
            update[k] = v;
            changed.push(k);
          }
          if (patch.usageStats !== undefined) update.usageStatsAsked = true;
          if (patch.defaultModel !== undefined) {
            update.defaultModel = clearable(patch.defaultModel);
            changed.push("defaultModel");
          }
          if (patch.defaultAgent) {
            update.defaultAgent = patch.defaultAgent;
            changed.push("defaultAgent");
          }
          if (patch.smallTasksAgent) {
            update.smallTasksAgent = patch.smallTasksAgent === "auto" ? null : patch.smallTasksAgent;
            changed.push("smallTasksAgent");
          }
          if (patch.defaultEffort) {
            update.defaultEffort = patch.defaultEffort === "default" ? null : patch.defaultEffort;
            changed.push("defaultEffort");
          }
          if (patch.subagentEffort) {
            update.subagentEffort = patch.subagentEffort === "default" ? null : patch.subagentEffort;
            changed.push("subagentEffort");
          }
          if (patch.idleCloseMinutes !== undefined) {
            update.idleCloseMinutes = Math.min(1440, Math.max(0, Math.round(patch.idleCloseMinutes)));
            changed.push("idleCloseMinutes");
          }
          if (patch.bashBackgroundMinutes !== undefined) {
            update.bashBackgroundMinutes = Math.min(120, Math.max(30, Math.round(patch.bashBackgroundMinutes)));
            changed.push("bashBackgroundMinutes");
          }
          if (patch.longSessionTokens !== undefined) {
            update.longSessionTokens = Math.min(2_000_000, Math.max(0, Math.round(patch.longSessionTokens)));
            changed.push("longSessionTokens");
          }
          if (patch.updateChannel) {
            update.updateChannel = patch.updateChannel;
            changed.push("updateChannel");
          }
          if (patch.language) {
            update.language = patch.language;
            changed.push("language");
          }
          if (patch.defaultProfile) {
            update.defaultProfile = patch.defaultProfile;
            changed.push("defaultProfile");
          }
          if (patch.defaultProjectDir !== undefined) {
            update.defaultProjectDir = patch.defaultProjectDir.trim() || null;
            changed.push("defaultProjectDir");
          }
          if (patch.colorScheme !== undefined) {
            const want = patch.colorScheme.trim().toLowerCase();
            const all = colorSchemes(cur.customSchemes);
            const scheme = all.find((x) => x.id === want || x.name.toLowerCase() === want) ?? all.find((x) => want.length > 2 && x.name.toLowerCase().includes(want));
            if (!scheme) throw new Error(tr().control.settings.noColorScheme(asData(patch.colorScheme), all.map((x) => (x.custom ? asData(x.name) : x.name)).join(", ")));
            update.colorScheme = scheme.id;
            changed.push("colorScheme");
          }
          if (patch.transparency !== undefined) {
            update.transparency = patch.transparency;
            changed.push("transparency");
          }
          const rule = patch.policyRule;
          if (rule && patch.policyRuleOn === undefined && !changed.length) return tr().control.settings.rule(policyRuleLabel(rule), !cur.disabledPolicyRules.includes(rule));
          if (rule && patch.policyRuleOn !== undefined) {
            const off = cur.disabledPolicyRules.filter((r) => r !== rule);
            update.disabledPolicyRules = patch.policyRuleOn ? off : [...off, rule];
            changed.push("policyRule");
          }
          if (!changed.length) return `${(["defaultAgent", "smallTasksAgent", "defaultModel", "defaultEffort", "defaultProfile", "defaultProjectDir", ...flags, "updateChannel", "subagentEffort", "idleCloseMinutes", "bashBackgroundMinutes", "longSessionTokens", "language", "alwaysOnTop", "colorScheme", "transparency", "policyRule"] as const).map((k) => settingText(cur, k)).join(", ")}.`;
          const next = await call("settings.update", update);
          return tr().control.settings.saved(changed.map((k) => settingText(next, k)).join(", "));
        }),
      providers: (action, o) =>
        run(async () => {
          const pm = tr().control.providers;
          const name = (id: AgentId) => AGENT_NAMES[id];
          const short = (s: string) => excerptData(s, 160);
          switch (action) {
            case "enable":
            case "disable":
              if (!o.provider) return pm.which;
              await call("providers.configure", { provider: o.provider, enabled: action === "enable" });
              return pm.switched(name(o.provider), action === "enable");
            case "install":
              if (!o.provider) return pm.which;
              await call("providers.install", { provider: o.provider });
              return pm.installing(name(o.provider));
            case "set_model": {
              if (!o.provider) return pm.which;
              const clear = (v: string | undefined) => (v === "default" ? null : v);
              const model = o.model === "default" ? null : await modelOf(o.provider, o.model);
              const next = await call("providers.configure", { provider: o.provider, ...(model !== undefined ? { model } : {}), ...(o.effort ? { effort: clear(o.effort) } : {}), ...(o.subagentEffort && SUBAGENT_EFFORT_PROVIDERS.includes(o.provider) ? { subagentEffort: clear(o.subagentEffort) } : {}) });
              return pm.modelSet(name(o.provider), next.model, next.effort, SUBAGENT_EFFORT_PROVIDERS.includes(o.provider) ? (next.subagentEffort ?? "default") : null);
            }
            case "usage": {
              const usage = (await call("providers.usage", {})).filter((u) => !o.provider || u.provider === o.provider);
              return usage.length ? usage.map((u) => pm.usage(name(u.provider), u.plan, u.windows.map((w) => ({ label: w.label, percent: Math.round(w.utilization), forecast: w.forecast ? forecastText(w) : null })), u.error)).join(" ") : pm.noUsage;
            }
            case "jobs": {
              const jobs = await call("providers.runs", { limit: 5 });
              return jobs.length ? jobs.map((r) => pm.job(name(r.provider), r.status, r.kind, short(r.prompt))).join(". ") : pm.noJobs;
            }
            case "stop": {
              const job = (await call("providers.runs", { limit: 20 })).find((r) => r.status === "running" && (!o.provider || r.provider === o.provider));
              if (!job) return pm.nothingRuns;
              await call("providers.stopRun", { runId: job.id });
              return pm.stopped(name(job.provider));
            }
            case "image": {
              if (!o.prompt?.trim()) return pm.needPrompt;
              const job = await call("images.generate", { prompt: o.prompt, provider: o.provider, aspect: o.aspect, projectId: o.project ? findProject(o.project).id : undefined });
              return pm.imageStarted(name(job.provider));
            }
            case "images": {
              const images = await call("images.list", { limit: 5 });
              return images.length ? images.map((i) => pm.image(short(i.prompt), i.width, i.height, !!i.savedAs)).join(". ") : pm.noImages;
            }
            case "save_image": {
              if (!o.project || !o.path) return pm.needTarget;
              const newest = (await call("images.list", { limit: 1 }))[0];
              if (!newest) return pm.noImages;
              return pm.saved(asData((await call("images.save", { imageId: newest.id, projectId: findProject(o.project).id, path: o.path })).path));
            }
            default:
              return `${(await call("providers.list", { refresh: true })).map((s) => pm.state(name(s.id), !!s.path, s.loggedIn, s.enabled)).join(". ")}.`;
          }
        }),
      forgeSystem: (action, o) =>
        run(async () => {
          const sy = tr().control.system;
          if (action === "diagnostics") {
            const d = await call("system.diagnostics", { refresh: true });
            const shown = d.agents.filter((a) => a.enabled || a.check.found);
            const facts = [
              ...shown.map((a) => sy.agent({ name: AGENT_NAMES[a.agent], found: a.check.found, version: a.check.version, ...a.signIn, enabled: a.enabled, keys: a.keysStripped.length > 0 })),
              d.git.found ? sy.gitThere(d.git.version || null) : sy.gitMissing,
              d.gh.found ? (d.gh.authenticated === false ? sy.ghNotSignedIn : sy.ghThere) : sy.ghMissing,
              d.python.found ? sy.pythonThere(d.python.version ?? null, !!d.python.bundled) : sy.pythonMissing,
            ].filter(Boolean);
            const missing = shown.flatMap((a) => {
              const labels = a.capabilities.filter((c) => c.state === "unavailable").map((c) => c.label);
              return labels.length ? [`${AGENT_NAMES[a.agent]}: ${labels.join(", ")}`] : [];
            });
            return sy.diagnostics(facts.join(", "), missing.join("; "));
          }
          if (action === "update_check") return updateText(await call("app.checkUpdate", {}));
          if (action === "update_download") return updateText(await call("app.downloadUpdate", {}));
          if (action === "update_install" || action === "update_install_now") {
            const now = action === "update_install_now";
            const st = await call("app.installUpdate", { now });
            return sy.installing(st.latest ? st.latest.version : null, now);
          }
          if (action === "install_check") return installText(await call("app.checkInstall", {}));
          if (action === "support") {
            const bare = (url: string) => url.replace(/^https:\/\//, "");
            const given = await call("app.donations", {}).catch(() => null);
            const euros = given ? new Intl.NumberFormat(tr().control.locale, { style: "currency", currency: "EUR" }).format(given.cents / 100) : null;
            const sum = given ? sy.donated(euros ?? "", given.count) : "";
            return sy.support(bare(SUPPORT_LINKS.donate), sum, bare(SUPPORT_LINKS.feedback));
          }
          if (action === "dev_status" || action === "dev_promote") {
            const dev = await call("app.devChannel", { refresh: true });
            const channel = (await call("settings.get", {})).updateChannel;
            if (!dev.allowed) return sy.devNotAllowed(dev.message ?? "");
            if (dev.ahead === null) return sy.devUnknown(dev.message ?? "");
            if (action === "dev_promote" && channel !== "dev") return sy.devPromoteOff;
            if (action === "dev_status" || dev.ahead === 0) return sy.devStatus(channel === "dev", dev.ahead, dev.behind ?? 0, dev.commits.slice(0, 5).join("; "));
            // Changes main for everyone on the stable channel: only after the user said yes.
            return askUser(
              sy.confirmPromote(dev.ahead),
              async () => {
                const r = await call("app.promoteDev", { release: true });
                return sy.promoted(r.mode === "fast-forward", r.releaseStarted);
              },
            );
          }
          if (action === "install_repair") {
            const st = await call("app.checkInstall", {});
            if (!st.checkable || st.complete !== false || !st.installer) return installText(st);
            // The restart interrupts this session: only after the user said yes.
            return askUser(
              sy.confirmRepair(st.installer.version),
              async () => {
                await call("app.repairInstall", {});
                return sy.repairing;
              },
            );
          }
          if (action === "changelog") {
            const c = await call("app.changelog", {});
            if (!c) return sy.noNewVersion;
            if (c.status === "writing") return sy.writingChangelog;
            if (c.status === "ready" && c.text) return sy.changelog(c.tag, excerptData(c.text, 3000));
            const notes = (await call("app.updateState", {})).latest?.notes;
            if (notes?.trim()) return sy.releaseNotes(c.tag, excerptData(notes, 3000));
            if (c.commits.length) return sy.commits(c.tag, excerptData(c.commits.slice(0, 15).join("\n"), 3000));
            return tr().control.error(c.message ?? sy.noDescription);
          }
          if (action === "claude_check") {
            const atStart = (await call("startUpdate.state", {})).items.find((i) => i.agent === "claude");
            if (atStart?.phase === "failed") return sy.programs([sy.program(AGENT_NAMES.claude, atStart)], "failed", false);
            const st = await call("claude.setupState", {});
            if (st.phase === "running" && st.task !== "login") return st.task === "install" ? sy.claudeInstalling : sy.claudeUpdating;
            const last = st.task === "update" || st.task === "install" ? (st.phase === "error" ? sy.lastFailed(st.message ?? null) : "") : "";
            const u = await call("claude.checkUpdate", {});
            if (!u.installed) return sy.claudeNotInstalled(last);
            if (u.error) return sy.claudeLatestUnknown(u.installed, u.error, last);
            return `${u.available ? sy.claudeAvailable(u.latest ?? "", u.installed) : sy.claudeCurrent(u.installed)}${last}`;
          }
          if (action === "programs_check" || action === "programs_retry" || action === "programs_skip") {
            const before = await call("startUpdate.state", {});
            if (!before.items.length) return sy.programsNone;
            const waits = before.phase === "running" || before.phase === "failed";
            if (action === "programs_skip") {
              if (!waits) return sy.programsNothing;
              await call("startUpdate.resolve", { action: "skip" });
              return sy.programsSkipped;
            }
            if (action === "programs_retry" && !before.items.some((i) => i.phase === "failed")) return sy.programsNothing;
            const s = action === "programs_retry" ? await call("startUpdate.resolve", { action: "retry" }) : before;
            return sy.programs(s.items.map((i) => sy.program(AGENT_NAMES[i.agent], i)), s.phase, s.skippable);
          }
          if (action === "claude_update") {
            // The update of FORGE's start failed and the window still waits for an answer: this is the retry.
            if ((await call("startUpdate.state", {})).items.some((i) => i.agent === "claude" && i.phase === "failed")) {
              await call("startUpdate.resolve", { action: "retry" });
              return sy.claudeUpdateStarted;
            }
            try {
              await call("claude.update", {});
            } catch (e) {
              if (!(e instanceof ForgeError && e.code === "CLAUDE_NOT_INSTALLED")) throw e;
              await call("claude.install", {});
              return sy.claudeInstallStarted;
            }
            return sy.claudeUpdateStarted;
          }
          if (action === "claude_logout") {
            // Signing in again needs the browser, so this cannot be undone from here.
            return askUser(
              sy.confirmLogout,
              async () => {
                await call("claude.logout", {});
                return sy.loggedOut;
              },
            );
          }
          if (action === "backup_create") {
            const b = await call("backup.create", {});
            return sy.backupCreated(b.parts.map((x) => x.label).join(", "));
          }
          if (action === "sync_on" || action === "sync_off") {
            const on = action === "sync_on";
            if (on && !(await call("github.account", {}))) return sy.syncNeedsGitHub;
            await call("settings.update", { syncEnabled: on, syncAsked: true });
            return on ? sy.syncOn : sy.syncOffKept;
          }
          if (action === "sync_status" || action === "sync_now") {
            const st = action === "sync_now" ? await call("sync.now", {}) : await call("sync.status", {});
            if (st.phase === "off") return sy.syncOff;
            if (st.phase === "no-github") return sy.syncNoGitHub;
            if (st.phase === "needs-passphrase") return sy.syncPassphrase(st.error ?? "");
            const when = st.phase === "syncing" ? sy.syncing : st.phase === "error" ? sy.syncFailed(st.error ?? null) : st.lastSyncAt ? sy.lastSync(dateTime(st.lastSyncAt)) : sy.neverSynced;
            const facts = [
              st.remote ? sy.writtenBy(when, asData(st.remote.device)) : when,
              st.available.length ? sy.missingHere(st.available.map((p) => asData(p.name)).join(", ")) : "",
              st.localOnly.length ? sy.onlyHere(st.localOnly.map((x) => asData(x.label)).join(", ")) : "",
            ].filter(Boolean);
            return sy.syncFacts(facts.join(". "));
          }
          if (action === "sync_clone") {
            const st = await call("sync.status", {});
            const want = o?.project?.trim();
            if (!want) return sy.whichProject;
            const hit = pickOne(st.available, want.toLowerCase(), (p) => [p.name.toLowerCase(), p.key], { none: tr().control.common.what.missingNone, many: tr().control.common.what.missingMany });
            const p = await call("sync.cloneProject", { key: hit.key });
            projectChanged(p.id);
            return sy.cloned(p.name);
          }
          const localOnlyItem = async () => {
            const st = await call("sync.status", {});
            return pickOne(st.localOnly, o!.project!.trim().toLowerCase(), (x) => [x.label.toLowerCase(), x.key], { none: tr().control.common.what.localNone, many: tr().control.common.what.localMany });
          };
          if (action === "sync_keep") {
            if (!o?.project?.trim()) return sy.whatToKeep;
            const item = await localOnlyItem();
            await call("sync.keep", { key: item.key });
            return sy.kept(item.label);
          }
          if (action === "sync_force") {
            const item = o?.project?.trim() ? await localOnlyItem() : null;
            const st = await call("sync.status", {});
            if (!st.enabled) return sy.syncIsOff;
            const removes = item ? [item] : st.localOnly;
            const what = item
              ? sy.forceItem(item.label, item.kind === "project")
              : sy.forceAll(removes.length ? removes.map((x) => asData(x.label)).join(", ") : null);
            // The projects named now are the ones removed; if that changed until the answer, nothing happens.
            const expectRemove = item ? undefined : removes.filter((x) => x.kind === "project").map((x) => x.key);
            // Removing from FORGE takes the session history with it: confirmed by the user, like deleting.
            return askUser(
              sy.forceConfirm(what),
              async () => {
                await call("sync.forceLocal", { key: item?.key, expectRemove });
                return item ? sy.forcedItem(item.label) : sy.forcedAll;
              },
            );
          }
          if (action === "sync_versions" || action === "sync_restore") {
            const versions = await call("sync.versions", {});
            if (action === "sync_versions") {
              if (!versions.length) return sy.noVersions;
              return versions
                .slice(0, 5)
                .map((v, i) => sy.versionLine(i + 1, dateTime(v.date), v.device ? asData(v.device) : null))
                .join("\n");
            }
            const nr = o?.backup?.trim();
            if (!nr) return sy.whichVersion;
            const v = /^\d+$/.test(nr) ? versions[Number(nr) - 1] : versions.find((x) => x.sha.startsWith(nr));
            if (!v) return sy.noVersion(nr);
            const parts = o?.parts ?? BackupPart.options;
            const r = await call("sync.restoreVersion", { sha: v.sha, parts });
            return sy.restoredVersion(dateTime(v.date), r.restored.map((x) => sy.backupParts[x]).join(", "), r.notes.join(" "));
          }
          const list = await backups();
          if (action === "backup_list") {
            if (!list.length) return sy.noBackups;
            return list
              .slice(0, 5)
              .map((b, i) => sy.backupLine(i + 1, dateTime(b.createdAt), sy.backupReasons[b.reason], b.appVersion))
              .join("\n");
          }
          const key = o?.backup?.trim();
          if (!key) return sy.whichBackup;
          const b = /^\d+$/.test(key) ? list[Number(key) - 1] : list.find((x) => x.id === key);
          if (!b?.id) return sy.noBackup(key);
          const inside = b.parts.map((x) => x.part);
          const parts = (o?.parts ?? inside).filter((x) => inside.includes(x));
          if (!parts.length) return sy.notInBackup;
          const r = await call("backup.restore", { id: b.id, parts });
          return sy.restoredBackup(dateTime(b.createdAt), r.restored.map((x) => sy.backupParts[x]).join(", "), r.notes.join(" "));
        }),
      search: (query, o) =>
        run(async () => {
          const sr = tr().control.search;
          if (!query.trim()) return sr.what;
          const plain = (snippet: string) => snippet.split(SEARCH_MARK_START).join("").split(SEARCH_MARK_END).join("");
          if (o?.session?.trim()) {
            // In one session: its places, newest first.
            const s = resolve(o.session);
            const hits = db.searchEvents(query, 5, { sessionId: s.id, phrase: o.phrase, order: "time" });
            if (!hits.length) return sr.noneInSession(refFor(s.id));
            return [sr.sessionHeader(refFor(s.id), asData(s.title ?? tr().control.untitled)), ...hits.map((h) => sr.sessionLine(dateTime(h.ts), h.role === "assistant" && h.agent ? AGENT_NAMES[h.agent] : sr.roles[h.role], excerptData(plain(h.snippet), 300)))].join("\n");
          }
          const p = o?.project?.trim() ? findProject(o.project) : null;
          const lines: string[] = [];
          const seen = new Set<string>();
          // One line per session, its best hit first.
          for (const h of db.searchEvents(query, 30, { projectId: p?.id, phrase: o?.phrase })) {
            if (seen.has(h.sessionId) || lines.length >= 5) continue;
            seen.add(h.sessionId);
            lines.push(sr.line(refFor(h.sessionId), asData(h.sessionTitle ?? tr().control.untitled), h.projectName, excerptData(plain(h.snippet), 300), h.archived === true));
          }
          if (lines.length) return lines.join("\n");
          return p ? sr.noneInProject(p.name) : sr.none;
        }),
      ask: (question, o) =>
        run(async () => {
          const ak = tr().control.ask;
          if (!question.trim()) return ak.what;
          const all = sessions.listAll();
          let picked: Array<{ id: string; title: string | null }>;
          if (o?.session?.trim()) picked = [resolve(o.session)];
          else {
            const p = o?.project?.trim() ? findProject(o.project) : null;
            const projectOf = new Map(this.d.projects.all().map((x) => [x.id, x.parentId ?? x.id]));
            const candidates = p ? all.filter((s) => s.projectId === p.id || projectOf.get(s.projectId) === p.id) : all;
            const score = new Map<string, number>();
            const add = (id: string, n: number) => score.set(id, (score.get(id) ?? 0) + n);
            const words = [...new Set(question.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [])].slice(0, ASK_WORDS);
            for (const w of words) {
              // Word by word: a question rarely has all its words in one place. A word found in many sessions says little.
              const ids = new Set(db.recentSessionsWith(w, 100, p?.id));
              for (const id of ids) add(id, 1 / ids.size);
              for (const s of candidates) add(s.id, nameScore(w, s.title ?? ""));
            }
            if (a.focus) add(a.focus, 0.5);
            for (const s of candidates) if (s.live) add(s.id, 0.2);
            const ranked = candidates.filter((s) => (score.get(s.id) ?? 0) > 0).sort((x, y) => (score.get(y.id) ?? 0) - (score.get(x.id) ?? 0));
            // Nothing fits: the newest sessions are still the best guess for "what is going on".
            picked = (ranked.length ? ranked : candidates).slice(0, ASK_SESSIONS);
          }
          if (!picked.length) return ak.noSessions;
          const label = (s: { id: string; title: string | null }) => `${refFor(s.id)} ${s.title ?? tr().control.untitled}`;
          const { answer } = await sessions.answerQuestion(question, picked.map((s) => ({ id: s.id, label: label(s) })));
          if (picked.length === 1) a.focus = picked[0]!.id;
          return ak.answer(asData(picked.map(label).join(", ")), excerptData(answer, ASK_ANSWER_MAX));
        }),
      usage: () =>
        run(async () => {
          const u = await sessions.planUsage(false);
          const um = tr().control.usage;
          const limit = sessions.rateLimit();
          const reached = limit.status === "reached" ? um.reached(limit.resetsAt ? dayTime(limit.resetsAt) : null) : "";
          const rates = AGENT_IDS.map((id) => ({ name: AGENT_NAMES[id], n: Math.round(tokenMeters[id].rate()) })).filter((x) => x.n > 0);
          const rate = rates.length ? um.rate(rates) : um.noRate;
          const loginDays = loginDaysLeft(u);
          const login = loginDays !== null ? um.loginEnds(loginDays) : "";
          if (!u.available || !u.windows.length) return [reached || um.unavailable(u.error ?? null), rate, login].filter(Boolean).join("\n");
          const windows = u.windows.map((w) => um.window(w.label, percentText(w.utilization), w.resetsAt ? dayTime(w.resetsAt) : null, forecastText(w)));
          return [reached, ...windows, rate, login].filter(Boolean).join("\n");
        }),
    };
  }
}
