import { enabledAgents, ForgeError, methods, PROVIDER_IDS, providerOf, type AgentId, type MethodName, type ParamsOf, type ParsedParamsOf, type ProviderId, type ResultOf, type ServerEvent, type Settings } from "@forge/protocol";
import { agentCapabilities } from "../agents/capabilities.js";
import type { ProviderConfig } from "../config/providers/types.js";
import { startIntegrationSession } from "../git/integration-prompt.js";
import { startFixChecksSession } from "../github/fix-checks.js";
import { PushAll } from "../git/push-all.js";
import { collectDiagnostics, signInOf } from "../claude/diagnostics.js";
import type { Db } from "../persistence/db.js";
import type { GitEngine } from "../git/git.js";
import type { ProjectManager } from "../projects/project-manager.js";
import type { ProjectFolders } from "../projects/project-folders.js";
import type { SessionService } from "../sessions/session-service.js";
import type { UploadStore } from "../claude/uploads.js";
import type { UiCompareService } from "../preview/ui-compare.js";
import type { GitHubService } from "../github/github.js";
import type { ClaudeSetupService } from "../claude/setup.js";
import type { StartUpdateService } from "../agents/start-update.js";
import type { McpService } from "../config/mcp.js";
import type { McpLoginService } from "../config/mcp-login.js";
import type { PluginService } from "../config/plugins.js";
import type { WorktreeService } from "../automation/worktrees.js";
import type { WorktreeSetup } from "../automation/worktree-setup.js";
import type { AgentFinisher } from "../automation/agent-finish.js";
import type { DailyReportService } from "../reports/daily-report.js";
import type { DevServerService } from "../devserver/dev-server.js";
import type { DevToolsService } from "../devtools/dev-tools.js";
import type { TestDbService } from "../devtools/test-db.js";
import type { KnowledgeStore } from "../knowledge/knowledge.js";
import type { PhoneService } from "../phone/phone-service.js";
import type { DictationService } from "../dictation/dictation.js";
import type { Presence } from "../util/presence.js";
import type { DonationsSource } from "../stats/donations.js";
import type { ChatWindowState } from "../util/chat-windows.js";
import type { AppUpdateService } from "../update/app-update.js";
import type { DevChannelService } from "../update/dev-channel.js";
import type { FullInstallService } from "../update/full-install.js";
import type { BackupService } from "../backup/backup.js";
import type { SyncService } from "../sync/sync.js";
import type { TemplateService } from "../templates/templates.js";
import type { TemplateLearner } from "../templates/learner.js";
import type { ProviderService } from "../providers/provider-service.js";
import type { ProviderRuns } from "../providers/provider-runs.js";
import { resolveImageTarget } from "../providers/image-target.js";
import { imageRequest } from "../sessions/provider-tools.js";
import { isSensitivePath } from "../policy/guard.js";
import * as cfg from "../config/claude-config.js";
import { removalInfo, removeProject, removeWorktree } from "../projects/removal.js";
import os from "node:os";
import path from "node:path";
import { tr } from "../i18n/index.js";

export interface Services {
  db: Db;
  git: GitEngine;
  projects: ProjectManager;
  /** group folders, untracked folders, setting a missing project's folder anew */
  folders: ProjectFolders;
  sessions: SessionService;
  uploads: UploadStore;
  uiCompare: UiCompareService;
  providers: ProviderService;
  providerRuns: ProviderRuns;
  dataDir: string;
  github: GitHubService;
  claudeSetup: ClaudeSetupService;
  startUpdate: StartUpdateService;
  mcp: McpService;
  plugins: PluginService;
  mcpLogins: McpLoginService;
  /** configuration of the other providers' programs */
  providerConfigs: Record<ProviderId, ProviderConfig>;
  extensions: { changed(agent?: AgentId): void; watch(dir: string | null): void };
  worktrees: WorktreeService;
  worktreeSetup: WorktreeSetup;
  agentFinish: AgentFinisher;
  reports: DailyReportService;
  /** live collaboration of several FORGE installations on one project */
  devServers: DevServerService;
  devTools: DevToolsService;
  testDb: TestDbService;
  knowledge: KnowledgeStore;
  phone: PhoneService;
  dictation: DictationService;
  presence: Presence;
  donations: Pick<DonationsSource, "get">;
  chatWindows: ChatWindowState;
  updates: AppUpdateService;
  devChannel: DevChannelService;
  installs: FullInstallService;
  backups: BackupService;
  sync: SyncService;
  templates: TemplateService;
  templateLearner: Pick<TemplateLearner, "learn">;
  notifyProject: (projectId: string) => void;
  emit: (e: ServerEvent) => void;
  /** every window takes the new settings, not only the one that saved them */
  notifySettings: (settings: Settings) => void;
}

type Handler<M extends MethodName> = (params: ParsedParamsOf<M>) => Promise<ResultOf<M>> | ResultOf<M>;
export type Handlers = { [M in MethodName]: Handler<M> };

/** Calls a handler from inside the sidecar (the phone) the way the RPC server does: params checked and defaulted first. */
export async function invokeHandler<M extends MethodName>(handlers: Handlers, method: M, params: ParamsOf<M>): Promise<ResultOf<M>> {
  const parsed = methods[method].params.safeParse(params);
  if (!parsed.success) throw new ForgeError("VALIDATION", tr().core.app.invalidInput(parsed.error.issues.map((i) => `${i.path.join(".") || tr().core.app.inputField} ${i.message}`).join("; ")));
  return (handlers[method] as Handler<M>)(parsed.data as ParsedParamsOf<M>);
}

export function createHandlers(s: Services): Handlers {
  /** The user changed something: everything that shows extensions, and running sessions, get it right away. */
  const extensionsChanged = <T,>(result: T, agent?: AgentId): T => {
    s.extensions.changed(agent);
    return result;
  };
  /** another provider's own configuration; null: Claude Code's */
  const configOf = (agent: AgentId | undefined): ProviderConfig | null => {
    const id = providerOf(agent);
    return id && s.providerConfigs[id];
  };
  const rootOf = (agent: AgentId | undefined): cfg.DocRoot | undefined => {
    const c = configOf(agent);
    return c ? (...a) => c.docRoot(...a) : undefined;
  };
  const pathOf = (agent: AgentId | undefined): cfg.MemoryPath | undefined => {
    const c = configOf(agent);
    return c ? (...a) => c.memoryPath(...a) : undefined;
  };
  const unavailable = <T,>(result: T | undefined): T => {
    if (result === undefined) throw new ForgeError("VALIDATION", tr().system.providerConfig.unavailable);
    return result;
  };
  const installed = async (c: ProviderConfig, agent: AgentId | undefined, target: string) => {
    const { url } = await c.plugins.install(target);
    const list = await c.plugins.catalog(false);
    if (url) s.emit({ event: "plugin.signIn", payload: { name: list.find((p) => p.id === target)?.name ?? target, url } });
    return extensionsChanged(list, agent);
  };
  /** Somebody has to lead sessions, so the last provider stays on. */
  const keepOne = (next: Settings) => {
    if (!next.claudeEnabled && !PROVIDER_IDS.some((id) => next.providers[id].enabled)) throw new ForgeError("VALIDATION", tr().core.providers.keepOne);
  };
  let diagCache: Awaited<ReturnType<typeof collectDiagnostics>> | null = null;

  const projectDir = (projectId: string) => s.projects.requireExisting(projectId).path;
  /** Folder of a project that works with git; projects set to work without git refuse every git action. */
  const gitDir = (projectId: string) => s.projects.requireGit(projectId).path;
  const dirOf = (projectId: string | undefined) => (projectId ? projectDir(projectId) : null);
  const resolveInSession = async (projectId: string, e: unknown, push: boolean) => {
    const session = await startIntegrationSession(s.sessions, projectId, e, push);
    if (session) s.notifyProject(projectId);
    return session;
  };
  const gitChanged = async (projectId: string) => {
    s.notifyProject(projectId);
    return s.git.status(gitDir(projectId));
  };
  const pushAll = new PushAll({
    git: s.git,
    projects: () => s.projects.all(),
    suggestCommitMessage: (projectId, paths) => s.sessions.suggestCommitMessage(projectId, paths),
    notifyProject: s.notifyProject,
  });

  return {
    "system.diagnostics": async ({ refresh }) => {
      const settings = s.db.getSettings();
      if (!diagCache || refresh) {
        diagCache = await collectDiagnostics({
          claudePathSetting: settings.claudePath,
          dataDir: s.dataDir,
        });
      }
      const { claude, auth } = diagCache;
      const agents: ResultOf<"system.diagnostics">["agents"] = [
        {
          agent: "claude",
          enabled: enabledAgents(settings).includes("claude"),
          // "2.1.355 (Claude Code)": the name stands next to it already.
          check: { ...claude, version: claude.version?.replace(/\s*\(.*\)$/, "") ?? null },
          signIn: signInOf(auth),
          keysStripped: s.providers.strippedKeys("claude"),
          capabilities: s.sessions.capabilities(),
        },
        ...(await s.providers.list(refresh)).map((p) => ({
          agent: p.id,
          enabled: p.enabled,
          check: { found: !!p.path, bundled: false, version: p.version, path: p.path, error: null },
          signIn: { loggedIn: p.loggedIn, method: p.loggedIn ? (p.apiKey ? "apiKey" : "account") : null, plan: p.loggedIn ? s.providers.knownPlan(p.id) : null, error: null },
          keysStripped: s.providers.strippedKeys(p.id),
          capabilities: agentCapabilities(p.id),
        })),
      ];
      return { ...diagCache, agents };
    },
    "system.runtimeInfo": () => s.sessions.runtimeInfo(),
    "system.usage": ({ refresh }) => s.sessions.planUsage(refresh === true),
    "system.rateLimit": () => s.sessions.rateLimit(),

    "claude.setupState": () => s.claudeSetup.current(),
    "claude.install": () => s.claudeSetup.install(),
    "claude.login": () => s.claudeSetup.login(),
    "claude.checkUpdate": () => s.claudeSetup.checkUpdate(),
    "claude.update": () => s.claudeSetup.update(),
    "startUpdate.state": () => s.startUpdate.current(),
    "startUpdate.resolve": ({ action }) => (action === "retry" ? s.startUpdate.retry() : s.startUpdate.skip()),
    "claude.submitLoginCode": ({ code }) => s.claudeSetup.submitCode(code),
    "claude.cancelSetup": () => s.claudeSetup.cancel(),
    "claude.logout": async () => {
      await s.claudeSetup.logout();
      diagCache = null;
      s.sessions.invalidateRuntimeInfo();
      return s.claudeSetup.current();
    },

    "remote.state": () => s.sessions.remoteState(),
    "remote.start": () => s.sessions.remoteStart(),
    "remote.stop": () => s.sessions.remoteStop(),
    "remote.pair": () => s.sessions.remotePair(),

    "github.account": () => s.github.account(),
    "github.loginState": () => s.github.loginState(),
    "github.startLogin": ({ scopes }) => s.github.startLogin(scopes),
    "github.cancelLogin": () => s.github.cancelLogin(),
    "github.logout": async () => {
      await s.github.logout();
      s.devChannel.forget();
      return { ok: true };
    },
    "github.repos": () => s.github.repos(),
    "github.orgs": () => s.github.orgs(),
    "github.publish": async ({ projectId, private: isPrivate, name, owner }) => {
      const p = s.projects.requireGit(projectId);
      if (!(await s.git.isRepo(p.path))) await s.git.init(p.path);
      if (await s.git.remoteUrl(p.path)) throw new ForgeError("CONFLICT", tr().core.app.hasOrigin);
      if (!(await s.git.hasCommits(p.path))) await s.git.initialCommit(p.path, "chore: Projekt angelegt");
      const url = await s.github.createRepo(p.path, name ?? p.name, isPrivate, owner ?? null);
      s.notifyProject(projectId);
      return { url };
    },
    "git.identity": () => s.git.identity(),
    "git.setIdentity": async ({ name, email }) => {
      await s.git.setIdentity(name, email);
      return s.git.identity();
    },

    "config.memoryList": ({ projectId, agent }) => cfg.listMemory(dirOf(projectId), pathOf(agent)),
    "config.memoryRead": ({ projectId, scope, agent }) => cfg.readMemory(scope, dirOf(projectId), pathOf(agent)),
    "config.memoryWrite": ({ projectId, scope, content, expectedMtimeMs, agent }) => cfg.writeMemory(scope, dirOf(projectId), content, expectedMtimeMs, pathOf(agent)),
    "config.docs": ({ kind, projectId, agent }) => cfg.listDocs(kind, dirOf(projectId), rootOf(agent)),
    "config.docRead": ({ kind, scope, name, projectId, agent }) => cfg.readDoc(kind, scope, dirOf(projectId), name, rootOf(agent)),
    "config.docWrite": ({ kind, scope, name, projectId, content, expectedMtimeMs, agent }) => cfg.writeDoc(kind, scope, dirOf(projectId), name, content, expectedMtimeMs, rootOf(agent)),
    "config.docCreate": ({ kind, scope, name, description, projectId, agent }) =>
      cfg.writeDoc(kind, scope, dirOf(projectId), name, cfg.docTemplate(kind, name, description), null, rootOf(agent)),
    "config.docDelete": async ({ kind, scope, name, projectId, agent }) => {
      await cfg.deleteDoc(kind, scope, dirOf(projectId), name, rootOf(agent));
      return { ok: true };
    },
    "config.hooksRead": ({ scope, projectId, agent }) => configOf(agent)?.hooksRead(scope, dirOf(projectId)) ?? cfg.readHooks(scope, dirOf(projectId)),
    "config.hooksWrite": ({ scope, projectId, hooks, expectedMtimeMs, agent }) =>
      configOf(agent)?.hooksWrite(scope, dirOf(projectId), hooks, expectedMtimeMs) ?? cfg.writeHooks(scope, dirOf(projectId), hooks, expectedMtimeMs),
    "config.hooksTrust": async ({ scope, projectId, agent }) => {
      await configOf(agent)?.hooksTrust?.(scope, dirOf(projectId));
      return { ok: true };
    },
    "mcp.list": ({ projectId, known, agent }) => {
      s.extensions.watch(dirOf(projectId));
      const dir = dirOf(projectId) ?? os.homedir();
      const other = configOf(agent);
      if (other) return known ? other.mcpKnown(dir) : other.mcpList(dir);
      return known ? s.mcp.known(dir) : s.mcp.list(dir);
    },
    "mcp.login": ({ projectId, name, agent }) => s.mcpLogins.start(dirOf(projectId) ?? os.homedir(), name, agent),
    "mcp.loginCancel": ({ name }) => s.mcpLogins.cancel(name),
    "mcp.logout": async ({ projectId, name, agent }) => {
      const dir = dirOf(projectId) ?? os.homedir();
      const other = configOf(agent);
      if (other) return extensionsChanged(await unavailable(other.mcpLogout?.(dir, name)), agent);
      const r = await s.mcp.logout(dir, name);
      s.sessions.reconnectMcp(name);
      return extensionsChanged(r);
    },
    "mcp.get": ({ projectId, name, agent }) => (configOf(agent)?.mcpGet ?? s.mcp.get).call(configOf(agent) ?? s.mcp, dirOf(projectId) ?? os.homedir(), name),
    "mcp.add": async ({ projectId, agent, ...input }) => {
      const dir = dirOf(projectId) ?? os.homedir();
      return extensionsChanged(await (configOf(agent)?.mcpAdd(dir, input) ?? s.mcp.add(dir, input)), agent);
    },
    "mcp.remove": async ({ projectId, name, scope, agent }) => {
      const dir = dirOf(projectId) ?? os.homedir();
      return extensionsChanged(await (configOf(agent)?.mcpRemove(dir, name, scope) ?? s.mcp.remove(dir, name, scope)), agent);
    },
    "mcp.setEnabled": async ({ projectId, name, enabled, agent }) => {
      await unavailable(configOf(agent)?.mcpSetEnabled(dirOf(projectId) ?? os.homedir(), name, enabled));
      return extensionsChanged({ ok: true }, agent);
    },
    "mcp.approve": async ({ projectId, name }) => extensionsChanged(await s.mcp.approve(dirOf(projectId) ?? os.homedir(), name)),
    "plugins.catalog": ({ refresh, agent }) => configOf(agent)?.plugins.catalog(refresh === true) ?? s.plugins.catalog(refresh),
    "plugins.search": ({ query, agent }) => configOf(agent)?.plugins.search?.(query) ?? [],
    "plugins.install": async ({ id, agent }) => {
      const other = configOf(agent);
      return other ? installed(other, agent, id) : extensionsChanged(await s.plugins.install(id));
    },
    "plugins.installFrom": async ({ target, agent }) => {
      const other = configOf(agent);
      return other ? installed(other, agent, target) : extensionsChanged(await s.plugins.install(target));
    },
    "plugins.import": async ({ agent }) => {
      const other = configOf(agent);
      await unavailable(other?.plugins.importFromClaude?.());
      return extensionsChanged(await other!.plugins.catalog(false), agent);
    },
    "plugins.uninstall": async ({ id, agent }) => {
      const other = configOf(agent);
      if (!other) return extensionsChanged(await s.plugins.uninstall(id));
      await other.plugins.uninstall(id);
      return extensionsChanged(await other.plugins.catalog(false), agent);
    },
    "plugins.setEnabled": async ({ id, enabled, agent }) => {
      const other = configOf(agent);
      if (!other) return extensionsChanged(await s.plugins.setEnabled(id, enabled));
      await other.plugins.setEnabled(id, enabled);
      return extensionsChanged(await other.plugins.catalog(false), agent);
    },
    "plugins.options": ({ id }) => s.plugins.options(id),
    "plugins.configure": async ({ id, values }) => extensionsChanged(await s.plugins.configure(id, values)),
    "plugins.update": async ({ id }) => extensionsChanged(await s.plugins.update(id)),
    "plugins.marketplaces": ({ agent }) => (configOf(agent) ? (configOf(agent)!.plugins.marketplaces?.() ?? []) : s.plugins.marketplaces()),
    "plugins.addMarketplace": async ({ source, agent }) => {
      const other = configOf(agent);
      if (!other) return extensionsChanged(await s.plugins.addMarketplace(source));
      await unavailable(other.plugins.addMarketplace?.(source));
      return extensionsChanged(await other.plugins.marketplaces!(), agent);
    },
    "plugins.removeMarketplace": async ({ name, agent }) => {
      const other = configOf(agent);
      if (!other) return extensionsChanged(await s.plugins.removeMarketplace(name));
      await unavailable(other.plugins.removeMarketplace?.(name));
      return extensionsChanged(await other.plugins.marketplaces!(), agent);
    },

    "worktrees.create": ({ projectId, branch }) => s.worktrees.create(s.projects.requireAgents(projectId), branch),
    "worktrees.remove": async ({ projectId, force, deleteBranch }) => {
      const r = await removeWorktree(projectId, force, s, { deleteBranch });
      return { ok: true, ...r };
    },
    "worktrees.setup": ({ projectId }) => s.worktreeSetup.state(projectId),
    "worktrees.prepare": ({ projectId }) => s.worktreeSetup.rerun(projectId),
    "agents.review": ({ projectId }) => s.agentFinish.review(projectId),
    "agents.finish": ({ projectId, action }) => s.agentFinish.finish(projectId, action),
    "sessions.summarize": ({ sessionId }) => s.sessions.summarize(sessionId),
    "sessions.handoff": ({ sessionId }) => s.sessions.handoff(sessionId),
    "reports.daily": (p) => s.reports.build(p),
    "reports.dailySummary": (p) => s.reports.summarize(p),

    "settings.get": () => s.db.getSettings(),
    "settings.update": async (patch) => {
      diagCache = null;
      const channelBefore = s.db.getSettings().updateChannel;
      // Only members of the repository may switch to the dev channel; GitHub is asked every time.
      if (patch.updateChannel === "dev" && channelBefore !== "dev") await s.devChannel.requireAccess();
      if (patch.claudeEnabled === false) keepOne({ ...s.db.getSettings(), claudeEnabled: false });
      const next = s.db.updateSettings(patch);
      if (patch.autoContinueAfterLimit !== undefined) s.sessions.settingsChanged();
      s.notifySettings(next);
      if (patch.syncEnabled !== undefined) s.sync.enabledChanged();
      if (next.updateChannel !== channelBefore) void s.updates.check().catch(() => {});
      return next;
    },

    "projects.list": () => s.projects.list(),
    "projects.get": async ({ projectId }) => s.projects.withStatus(s.projects.get(projectId)),
    "projects.import": async ({ path, gitEnabled, group }) => {
      const p = await s.projects.import(path, null, gitEnabled);
      return group ? s.projects.update(p.id, { group }) : p;
    },
    "projects.inspectFolder": ({ path }) => s.projects.inspectFolder(path),
    "projects.tmpChat": () => s.projects.tmpChat(),
    "projects.create": async ({ github, ...p }) => {
      const project = await s.projects.create({ ...p, gitInit: p.gitInit || !!github });
      if (!github || !project.gitEnabled) return { project, github: null };
      try {
        if (!(await s.git.hasCommits(project.path))) await s.git.initialCommit(project.path, "chore: Projekt angelegt");
        const url = await s.github.createRepo(project.path, project.name, github.private, github.owner);
        return { project, github: { url, error: null } };
      } catch (e) {
        return { project, github: { url: null, error: e instanceof Error ? e.message : String(e) } };
      }
    },
    "projects.clone": ({ url, parentDir, dirName }) => s.projects.clone(url, parentDir, dirName),
    "projects.update": async ({ projectId, moveFolder, ...patch }) => {
      const before = s.projects.get(projectId);
      // The folder first: when it cannot move, the group stays as it was.
      if (moveFolder && patch.group !== undefined && (patch.group ?? null) !== before.group) await s.folders.move(projectId, patch.group ?? null);
      const project = s.projects.update(projectId, patch);
      if (project.profile !== before.profile) await s.sessions.applyProjectProfile(projectId);
      if (project.gitEnabled !== before.gitEnabled) s.sessions.projectGitChanged(projectId, project.gitEnabled);
      if (project.agentsEnabled !== before.agentsEnabled) s.sessions.projectAgentsChanged(projectId, project.agentsEnabled);
      return project;
    },
    "projects.renameGroup": async ({ from, to, moveFolders }) => {
      // Unknown groups fail before a folder moves.
      s.projects.assertGroup(from);
      let note: string | null = null;
      if (moveFolders) {
        if (to) await s.folders.renameGroup(from, to);
        else note = await s.folders.dissolveGroup(from);
      }
      return { count: s.projects.renameGroup(from, to), note };
    },
    "projects.folderPlan": ({ projectIds, group }) => s.folders.plan(projectIds, group),
    "projects.groupFolderInfo": ({ group }) => s.folders.groupInfo(group),
    "projects.sortFoldersPlan": ({ group }) => s.folders.sortPlan(group),
    "projects.sortFolders": ({ projectIds }) => s.folders.sort(projectIds),
    "projects.groupFolders": () => s.folders.groupFolders(),
    "projects.createGroup": ({ group }) => s.folders.createGroup(group),
    "projects.removeEmptyGroup": ({ group }) => s.folders.removeEmptyGroup(group),
    "projects.untracked": () => s.folders.untracked(),
    "projects.hideFolder": ({ path, hidden }) => {
      s.folders.setHidden(path, hidden);
      return { ok: true };
    },
    "projects.relocate": ({ projectId, path }) => s.folders.relocate(projectId, path),
    "projects.removalInfo": ({ projectId }) => removalInfo(projectId, s),
    "projects.remove": ({ projectId, deleteFolder, deleteGitHubRepo }) => removeProject(projectId, { deleteFolder, deleteGitHubRepo }, s),
    "projects.touch": ({ projectId }) => s.projects.touch(projectId),
    "projects.readClaudeMd": ({ projectId }) => s.projects.readClaudeMd(projectId),
    "projects.listFiles": ({ projectId, dir }) => s.projects.listFiles(projectId, dir),
    "projects.allFiles": ({ projectId }) => s.projects.allFiles(projectId),
    "projects.readFile": ({ projectId, path }) => s.projects.readFile(projectId, path),
    "projects.readFileChunk": ({ projectId, path, offset }) => s.projects.readFileChunk(projectId, path, offset),

    "sessions.list": ({ projectId }) => s.sessions.list(projectId),
    "sessions.listAll": ({ query, status, archived }) => s.sessions.listAll(query, status, archived),
    "sessions.listLive": () => s.sessions.listLive(),
    "sessions.pending": () => s.sessions.pendingRequests(),
    "sessions.delete": ({ sessionId, deleteTranscript }) => s.sessions.delete(sessionId, deleteTranscript),
    "sessions.deleteAll": ({ deleteTranscript }) => s.sessions.deleteAll(deleteTranscript),
    "sessions.archive": ({ sessionId, archived }) => s.sessions.archive(sessionId, archived),
    "sessions.get": ({ sessionId }) => s.sessions.get(sessionId),
    "sessions.stopTask": ({ sessionId, taskId }) => s.sessions.stopTask(sessionId, taskId),
    "sessions.taskOutput": ({ sessionId, taskId }) => s.sessions.taskOutput(sessionId, taskId),
    "sessions.subagentHistory": ({ sessionId, toolUseId }) => s.sessions.subagentHistory(sessionId, toolUseId),
    "sessions.messageTask": ({ sessionId, taskId, toolUseId, text, attachments }) => s.sessions.messageTask(sessionId, { taskId, toolUseId }, text, attachments),
    "sessions.toBackground": ({ sessionId, toolUseId }) => s.sessions.toBackground(sessionId, toolUseId),
    "sessions.fork": ({ sessionId, beforeSeq, rewindFiles }) => s.sessions.fork(sessionId, { beforeSeq, rewindFiles }),
    "sessions.events": ({ sessionId, afterSeq, beforeSeq }) => s.sessions.events(sessionId, afterSeq, beforeSeq),
    "sessions.questions": ({ sessionId }) => s.sessions.questions(sessionId),
    "attachments.upload": (p) => s.uploads.put(p),
    "sessions.images": ({ sessionId, seq }) => s.sessions.images(sessionId, seq),
    "sessions.toolImages": ({ sessionId, toolUseId, agentToolUseId }) => s.sessions.toolImages(sessionId, toolUseId, agentToolUseId ?? null),
    "uiCompare.get": ({ sessionId, compareId }) => s.uiCompare.get(sessionId, compareId),
    "uiCompare.image": ({ sessionId, compareId, side }) => s.uiCompare.image(sessionId, compareId, side),
    "uiCompare.retake": ({ sessionId, compareId }) => s.uiCompare.retake(sessionId, compareId),
    "uiCompare.latest": ({ sessionId, projectId }) => s.uiCompare.latest({ sessionId, projectId }),
    "providers.list": ({ refresh }) => s.providers.list(refresh === true),
    "providers.models": ({ provider }) => s.providers.modelsOf(provider),
    "providers.usage": ({ refresh, known }) => (known ? s.providers.knownUsage() : s.providers.usage(refresh === true)),
    "providers.install": ({ provider }) => s.providers.install(provider),
    "providers.login": ({ provider }) => s.providers.login(provider),
    "providers.cancelSetup": ({ provider }) => s.providers.cancelSetup(provider),
    "providers.logout": ({ provider }) => s.providers.logout(provider),
    "providers.configure": ({ provider, ...patch }) => {
      if (patch.enabled === false) {
        const cur = s.db.getSettings();
        keepOne({ ...cur, providers: { ...cur.providers, [provider]: { ...cur.providers[provider], enabled: false } } });
      }
      return s.providers.configure(provider, patch);
    },
    "providers.run": ({ sessionId, toolUseId }) => s.providerRuns.byToolUse(sessionId, toolUseId),
    "providers.runs": (filter) => s.providerRuns.list(filter),
    "providers.diff": ({ runId, path }) => s.providerRuns.diff(runId, path),
    "providers.stopRun": ({ runId }) => s.providerRuns.stop(runId),
    "images.generate": async ({ prompt, provider, aspect, references, projectId }) => {
      const m = tr().core.providers;
      const offered = s.providers.offered();
      const who = provider ?? offered[0];
      if (!who) throw new ForgeError("CONFLICT", m.noneOffered);
      const files = await Promise.all(
        references.map(async (r) => {
          if (r.kind === "image") return s.providerRuns.imageFile(r.imageId);
          // An upload lies in FORGE's own folder, a file in the project; nothing else is sent to a vendor.
          const root = r.kind === "file" ? projectDir(r.projectId) : s.uploads.dir;
          const file = path.resolve(root, r.path);
          const rel = path.relative(root, file);
          if (!rel || rel.startsWith("..") || path.isAbsolute(rel) || isSensitivePath(file)) throw new ForgeError("PATH_INVALID", m.imageUnreadable(path.basename(file)));
          return file;
        }),
      );
      return (await s.providerRuns.start({ ...imageRequest(who, prompt, aspect ?? null, files), projectId: projectId ?? null })).run;
    },
    "images.list": (filter) => s.providerRuns.images(filter),
    "images.read": ({ imageId }) => s.providerRuns.readImage(imageId),
    "images.save": async ({ imageId, projectId, path: wanted, overwrite }) => {
      const root = projectDir(projectId);
      const { mediaType } = await s.providerRuns.readImage(imageId);
      const target = resolveImageTarget(root, wanted, mediaType, overwrite);
      await s.providerRuns.saveImage(imageId, target);
      s.notifyProject(projectId);
      return { path: path.relative(root, target).split(path.sep).join("/") };
    },
    "images.delete": async ({ imageId }) => {
      await s.providerRuns.deleteImage(imageId);
      return { ok: true };
    },
    "sessions.start": (p) => s.sessions.start(p),
    "sessions.sideQuestion": ({ sessionId, question }) => s.sessions.sideQuestion(sessionId, question),
    "sessions.send": ({ sessionId, text, attachments, plain }) => s.sessions.send(sessionId, text, attachments, undefined, plain),
    "sessions.resume": ({ sessionId, prompt, attachments }) => s.sessions.resume(sessionId, prompt, attachments),
    "sessions.rewind": ({ sessionId, messageUuid, dryRun }) => s.sessions.rewind(sessionId, messageUuid, dryRun),
    "sessions.edit": ({ sessionId, seq, text }) => s.sessions.edit(sessionId, seq, text),
    "system.commands": ({ projectId, agent }) => {
      s.extensions.watch(dirOf(projectId));
      return s.sessions.commands(projectId, agent);
    },
    "sessions.stop": ({ sessionId }) => s.sessions.stop(sessionId),
    "sessions.cancelAutoContinue": ({ sessionId }) => s.sessions.cancelAutoContinue(sessionId),
    "sessions.close": ({ sessionId }) => s.sessions.close(sessionId),
    "sessions.setModel": ({ sessionId, model }) => s.sessions.setModel(sessionId, model),
    "sessions.setAgent": ({ sessionId, agent, model }) => s.sessions.setAgent(sessionId, agent, model),
    "sessions.setEffort": ({ sessionId, effort }) => s.sessions.setEffort(sessionId, effort),
    "sessions.setFastMode": ({ sessionId, on }) => s.sessions.setFastMode(sessionId, on),
    "sessions.setPermissionMode": ({ sessionId, mode }) => s.sessions.setPermissionMode(sessionId, mode),
    "sessions.respondApproval": ({ sessionId, requestId, decision, scope, message, answers }) =>
      s.sessions.respondApproval(sessionId, requestId, decision, scope, message, answers),
    "sessions.contextUsage": ({ sessionId }) => s.sessions.contextUsage(sessionId),
    "sessions.usage": ({ sessionId }) => s.sessions.sessionUsage(sessionId),
    "search.sessions": ({ query, limit, ...filter }) => s.db.searchEvents(query, limit, filter),

    "devserver.state": ({ projectId, service }) => s.devServers.state(projectId, service),
    "devserver.start": ({ projectId, service }) => s.devServers.start(projectId, service),
    "devserver.stop": ({ projectId, service }) => s.devServers.stop(projectId, service),
    "devserver.output": ({ projectId, service }) => ({ text: s.devServers.output(projectId, service) }),
    "devserver.services": ({ projectId }) => s.devServers.servicesOf(projectId),

    "devtools.get": ({ projectId }) => s.devTools.get(projectId),
    "devtools.update": ({ projectId, ...patch }) => {
      const next = s.devTools.update(projectId, patch);
      // Other windows, the phone and the sync change it too; the open tab must not keep an old text.
      s.notifyProject(projectId);
      return next;
    },
    "devtools.envFiles": ({ projectId }) => s.devTools.envFiles(projectId),
    "devtools.readEnvFile": async ({ projectId, name }) => ({ text: await s.devTools.readEnvFile(projectId, name) }),

    "testdb.state": ({ projectId }) => s.testDb.state(projectId),
    "testdb.start": ({ projectId }) => s.testDb.start(projectId),
    "testdb.stop": ({ projectId }) => s.testDb.stop(projectId),
    "testdb.reset": ({ projectId }) => s.testDb.reset(projectId),
    "testdb.log": ({ projectId }) => ({ text: s.testDb.log(projectId) }),

    "knowledge.list": ({ projectId }) => s.knowledge.list(projectId),
    "knowledge.read": ({ projectId, id }) => s.knowledge.read(projectId, id),
    "knowledge.save": ({ projectId, ...input }) => s.knowledge.save(projectId, input),
    "knowledge.delete": async ({ projectId, id }) => ({ ok: await s.knowledge.delete(projectId, id) }),
    "knowledge.cleanup": ({ projectId }) => s.knowledge.cleanup(projectId),
    "knowledge.mergeDraft": async ({ projectId, ids }) =>
      s.sessions.draftKnowledgeMerge(s.knowledge.owner(projectId), await Promise.all([...new Set(ids)].map((id) => s.knowledge.read(projectId, id)))),
    "knowledge.mergePlan": ({ projectId }) => {
      const owner = s.knowledge.owner(projectId);
      return s.sessions.planKnowledgeMerge(owner, s.knowledge.entriesSync(owner), s.knowledge.cleanup(owner).overlaps);
    },
    "knowledge.merge": ({ projectId, ids, ...input }) => s.knowledge.merge(projectId, ids, input),
    "knowledge.checkRefs": ({ projectId, id, refresh }) => s.knowledge.staleness(projectId, { ids: id ? [id] : undefined, refresh }),
    "knowledge.markChecked": ({ projectId, id }) => s.knowledge.markChecked(projectId, id),
    "knowledge.fixDraft": async ({ projectId, id }) => s.sessions.draftKnowledgeFix(s.knowledge.owner(projectId), await s.knowledge.fixContext(projectId, id)),

    "templates.list": ({ projectId, all }) => s.templates.list(projectId, all),
    "templates.save": (input) => s.templates.save(input),
    "templates.delete": ({ id }) => ({ ok: s.templates.delete(id) }),
    "templates.reorder": ({ ids }) => s.templates.reorder(ids),
    "templates.learn": () => s.templateLearner.learn(),

    "app.updateState": () => s.updates.get(),
    "app.presence": ({ focused, active, window }) => {
      s.presence.report(window, focused, active);
      if (focused && active) s.phone.userReturned();
      return {};
    },
    "app.chatWindows": ({ sessions, pinned }) => {
      s.chatWindows.report(sessions, pinned);
      return {};
    },
    "app.checkUpdate": () => s.updates.check(),
    "app.downloadUpdate": () => s.updates.download(),
    "app.prepareInstall": ({ cancel, onlyIfIdle }) => {
      const working = onlyIfIdle ? s.sessions.workingCount() + (s.phone.inCall ? 1 : 0) : 0;
      return working ? { sessions: working, working } : s.sessions.prepareUpdateRestart(!cancel);
    },
    "app.installUpdate": ({ now }) => s.updates.requestInstall(now),
    "app.changelog": () => s.updates.changelog(),
    "app.donations": () => s.donations.get(),
    "app.installState": () => s.installs.get(),
    "app.checkInstall": () => s.installs.check(),
    "app.downloadFullInstaller": () => s.installs.download(),
    "app.useLocalInstaller": ({ path: file }) => s.installs.useLocal(file),
    "app.repairInstall": () => s.installs.requestInstall(),
    "app.devChannel": ({ refresh }) => s.devChannel.state(refresh),
    "app.promoteDev": ({ release }) => s.devChannel.promote(release),

    "backup.list": () => s.backups.list(),
    "backup.create": () => s.backups.create("manual"),
    "backup.export": ({ id, path }) => s.backups.exportTo(path, id),
    "backup.inspect": ({ path }) => s.backups.inspect(path),
    "backup.restore": async ({ id, path, parts }) => {
      const r = await s.backups.restore({ id, path }, parts);
      diagCache = null;
      return r;
    },

    "sync.status": () => s.sync.status(),
    "sync.now": () => s.sync.now(),
    "sync.probe": () => s.sync.probe(),
    "sync.cloneProject": ({ key }) => s.sync.cloneProject(key),
    "sync.setPassphrase": ({ passphrase }) => s.sync.setPassphrase(passphrase),
    "sync.resetRemote": ({ passphrase }) => s.sync.resetRemote(passphrase),
    "sync.forceLocal": ({ key, expectRemove }) => s.sync.forceLocal(key, expectRemove),
    "sync.keep": ({ key }) => s.sync.keep(key),
    "sync.versions": () => s.sync.versions(),
    "sync.restoreVersion": ({ sha, parts }) => s.sync.restoreVersion(sha, parts),

    "phone.config": () => s.phone.config(),
    "phone.saveConfig": (patch) => s.phone.saveConfig(patch),
    "phone.state": () => s.phone.state(),
    "phone.setEnabled": ({ enabled }) => s.phone.setEnabled(enabled),
    "phone.testCall": () => s.phone.testCall(),
    "phone.hangup": () => s.phone.hangup(),
    "phone.deskTest": () => s.phone.deskTest(),
    "phone.calls": ({ limit }) => s.phone.calls(limit),
    "voice.prewarm": (p) => {
      s.dictation.prewarm(p);
      return {};
    },
    "voice.start": (p) => s.dictation.start(p),
    "voice.audio": ({ id, pcm }) => {
      s.dictation.audio(id, pcm);
      return {};
    },
    "voice.stop": ({ id }) => s.dictation.stop(id),
    "voice.cancel": ({ id }) => {
      s.dictation.cancel(id);
      return {};
    },

    "git.status": ({ projectId }) => s.git.status(gitDir(projectId)),
    "git.diff": ({ projectId, path, staged }) => s.git.diff(gitDir(projectId), path, staged),
    "git.stage": async ({ projectId, paths }) => {
      await s.git.stage(gitDir(projectId), paths);
      return gitChanged(projectId);
    },
    "git.unstage": async ({ projectId, paths }) => {
      await s.git.unstage(gitDir(projectId), paths);
      return gitChanged(projectId);
    },
    "git.commit": async ({ projectId, message, paths, allowSensitive }) => {
      const r = await s.git.commit(gitDir(projectId), message, paths, allowSensitive);
      s.notifyProject(projectId);
      return r;
    },
    "git.log": ({ projectId, limit }) => s.git.log(gitDir(projectId), limit),
    "git.commitFiles": ({ projectId, commit }) => s.git.commitFiles(gitDir(projectId), commit),
    "git.commitDiff": ({ projectId, commit, path, origPath }) => s.git.commitDiff(gitDir(projectId), commit, path, origPath),
    "git.authorAvatars": async ({ projectId, limit }) => {
      const dir = gitDir(projectId);
      return s.github.authorAvatars(await s.git.remoteUrl(dir), await s.git.log(dir, limit));
    },
    "git.restoreTo": async ({ projectId, commit }) => {
      const busy = s.sessions
        .listAll()
        .some((x) => x.projectId === projectId && x.live && (x.status === "running" || x.status === "waiting_approval"));
      if (busy) throw new ForgeError("SESSION_BUSY", tr().core.app.busyRestore);
      const r = await s.git.restoreTo(gitDir(projectId), commit);
      s.notifyProject(projectId);
      return r;
    },
    "git.branches": ({ projectId }) => s.git.branches(gitDir(projectId)),
    "git.deleteBranch": async ({ projectId, branch, force }) => {
      await s.git.deleteBranch(gitDir(projectId), branch, force);
      s.notifyProject(projectId);
      return s.git.branches(gitDir(projectId));
    },
    "git.checkout": async ({ projectId, branch, create }) => {
      const busy = s.sessions
        .listAll()
        .some((x) => x.projectId === projectId && x.live && (x.status === "running" || x.status === "waiting_approval"));
      if (busy) throw new ForgeError("SESSION_BUSY", tr().core.app.busyCheckout);
      await s.git.checkout(gitDir(projectId), branch, create);
      return gitChanged(projectId);
    },
    "git.suggestCommitMessage": ({ projectId, paths }) => {
      s.projects.requireGit(projectId);
      return s.sessions.suggestCommitMessage(projectId, paths);
    },
    "git.push": async ({ projectId, allowProtected }) => {
      try {
        const r = await s.git.push(gitDir(projectId), allowProtected);
        s.notifyProject(projectId);
        return { branch: r.branch, integrated: r.integrated, session: null };
      } catch (e) {
        const session = await resolveInSession(projectId, e, true);
        if (!session) throw e;
        return { branch: null, integrated: null, session };
      }
    },
    "git.pull": async ({ projectId, strategy }) => {
      try {
        const r = await s.git.pull(gitDir(projectId), strategy);
        s.notifyProject(projectId);
        return { ...r, session: null };
      } catch (e) {
        const session = await resolveInSession(projectId, e, false);
        if (!session) throw e;
        return { output: tr().core.app.mergingInSession, integrated: null, session };
      }
    },
    "git.fetch": async ({ projectId }) => {
      await s.git.fetch(gitDir(projectId));
      return gitChanged(projectId);
    },
    "git.incoming": async ({ projectId }) => {
      const r = await s.git.incoming(gitDir(projectId));
      // the fetch moved origin's refs: ahead/behind in the Git tab are new
      s.notifyProject(projectId);
      return r;
    },
    "git.resetToRemote": async ({ projectId }) => {
      const busy = s.sessions
        .listAll()
        .some((x) => x.projectId === projectId && x.live && (x.status === "running" || x.status === "waiting_approval"));
      if (busy) throw new ForgeError("SESSION_BUSY", tr().core.app.busyReset);
      const r = await s.git.resetToRemote(gitDir(projectId));
      s.notifyProject(projectId);
      return r;
    },
    "git.unpushed": () => pushAll.unpushed(),
    "git.pushAll": ({ projectIds, allowProtected }) => pushAll.pushAll(projectIds, allowProtected),
    "github.pr": ({ projectId }) => s.github.prForBranch(gitDir(projectId)),
    "github.fixChecks": async ({ projectId }) => {
      const session = await startFixChecksSession(s, s.projects.requireGit(projectId));
      s.notifyProject(projectId);
      return { session };
    },
    "github.suggestPr": ({ projectId }) => {
      s.projects.requireGit(projectId);
      return s.sessions.suggestPullRequest(projectId);
    },
    "github.createPr": async ({ projectId, title, body, base, draft }) => {
      const dir = gitDir(projectId);
      const head = await s.git.currentBranch(dir);
      if (!head) throw new ForgeError("GIT_FAILED", tr().core.app.noBranch);
      if (head === base) throw new ForgeError("VALIDATION", tr().core.app.sameBranch);
      // The PR needs the branch on GitHub; pushing a feature branch is always allowed.
      await s.git.push(dir, false);
      const url = await s.github.createPr(dir, { title, body, base, head, draft });
      s.notifyProject(projectId);
      return { url };
    },
    "git.setRemote": async ({ projectId, url }) => {
      await s.git.setRemoteUrl(gitDir(projectId), url);
      return gitChanged(projectId);
    },
    "git.init": async ({ projectId }) => {
      await s.git.init(gitDir(projectId));
      return gitChanged(projectId);
    },
  };
}
