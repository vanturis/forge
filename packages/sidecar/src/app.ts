import { rm } from "node:fs/promises";
import path from "node:path";
import { AGENT_IDS, enabledAgents, ForgeError, ForgeUsagePurpose, leadAgent, PROVIDER_IDS, providerOf, type AgentId, type ProviderId, type ServerEvent } from "@forge/protocol";
import { providerRoots } from "./config/config-files.js";
import { providerConfigs } from "./config/providers/index.js";
import { codexHome } from "./providers/codex.js";
import { SAMPLE_MAX_AGE_MS } from "./claude/usage-forecast.js";
import { AgentSdkRuntime, type ClaudeRuntime } from "./claude/runtime.js";
import { UploadStore } from "./claude/uploads.js";
import { GitEngine } from "./git/git.js";
import { GitHubService } from "./github/github.js";
import { ClaudeSetupService } from "./claude/setup.js";
import { StartUpdateService } from "./agents/start-update.js";
import { McpService } from "./config/mcp.js";
import { claudeJsonPath } from "./util/paths.js";
import { ExtensionWatch } from "./config/extension-watch.js";
import { McpLoginService } from "./config/mcp-login.js";
import { PluginService } from "./config/plugins.js";
import { WorktreeService } from "./automation/worktrees.js";
import { claudeHome } from "./config/claude-config.js";
import { WorktreeSetup } from "./automation/worktree-setup.js";
import { AgentFinisher } from "./automation/agent-finish.js";
import { DailyReportService, reportText } from "./reports/daily-report.js";
import { DevServerService } from "./devserver/dev-server.js";
import { DevToolsService } from "./devtools/dev-tools.js";
import { TestDbService } from "./devtools/test-db.js";
import { DevEnvironment } from "./devtools/environment.js";
import { PreviewService } from "./preview/preview.js";
import { pruneProfiles } from "./preview/browser.js";
import { KnowledgeStore } from "./knowledge/knowledge.js";
import { RefChecker } from "./knowledge/staleness.js";
import { DriftChecker } from "./knowledge/drift.js";
import { PhoneService } from "./phone/phone-service.js";
import { JobWatcher } from "./sessions/job-done.js";
import { tokenMeter, tokenMeters } from "./claude/token-meter.js";
import { DictationService } from "./dictation/dictation.js";
import { Presence } from "./util/presence.js";
import { ChatWindowState } from "./util/chat-windows.js";
import { DonationsSource } from "./stats/donations.js";
import { AppUpdateService } from "./update/app-update.js";
import { DevChannelService } from "./update/dev-channel.js";
import { FullInstallService } from "./update/full-install.js";
import { UsageStatsService, usageStatsFile } from "./stats/usage-stats.js";
import { modelTokens } from "./claude/normalize.js";
import { SecretStore } from "./phone/secrets.js";
import { hasOwnClaude, locateClaude, sessionEnv } from "./claude/environment.js";
import { readAuth, readPlanOrAuth } from "./claude/diagnostics.js";
import { ASSIST_MODEL } from "./sessions/claude-assist.js";
import { BackupService } from "./backup/backup.js";
import { SyncService } from "./sync/sync.js";
import { SyncKey } from "./sync/crypto.js";
import { TemplateService } from "./templates/templates.js";
import { TemplateLearner } from "./templates/learner.js";
import { AgentRuntime } from "./agents/index.js";
import { ToolImageStore } from "./agents/tool-images.js";
import { ProviderService } from "./providers/provider-service.js";
import { agentTokens } from "./providers/types.js";
import { ProviderRuns } from "./providers/provider-runs.js";

/** The key from the sync password, in the secret store (DPAPI) next to the phone's secrets. */
const SYNC_KEY_SECRET = "sync-key";

/** Crew (live collaboration) was removed; its records and keys would otherwise stay forever. */
async function removeCrewLeftovers(dataDir: string, secrets: SecretStore) {
  await rm(path.join(dataDir, "crew"), { recursive: true, force: true }).catch(() => undefined);
  for (const name of Object.keys(secrets.encrypted())) if (name.startsWith("crew-")) await secrets.set(name, null).catch(() => undefined);
}
import { Db } from "./persistence/db.js";
import { ProjectManager } from "./projects/project-manager.js";
import { ProjectFolders } from "./projects/project-folders.js";
import { TmpChatCleanup } from "./projects/tmp-chat-cleanup.js";
import { createHandlers, invokeHandler, type Handlers } from "./rpc/handlers.js";
import { RpcServer, type Writer } from "./rpc/server.js";
import { SessionService } from "./sessions/session-service.js";
import { setLanguage, tr } from "./i18n/index.js";

export interface App {
  server: RpcServer;
  sessions: SessionService;
  db: Db;
  /** sessions at work plus a running phone call: what must not be cut off without being asked for */
  working(): number;
  /** Lets post-turn work and the phone finish (within limitMs), then ends all child processes and closes the DB. */
  shutdown(limitMs?: number): Promise<void>;
}

/** Upper bound for a clean shutdown; the desktop shell is waiting for the sidecar to exit. */
export const SHUTDOWN_LIMIT_MS = 5_000;
const SEARCH_COPY_FIRST_MS = 30_000;
const SEARCH_COPY_STEP_MS = 50;

/** Wires all services. Separate from index.ts so tests can run it in-process. */
export function createApp(opts: { dataDir: string; write: Writer; log?: (m: string) => void; runtime?: ClaudeRuntime }): App {
  const db = new Db(path.join(opts.dataDir, "forge.db"));
  try {
    const freed = db.compactIfWorthIt();
    if (freed > 0) opts.log?.(`Datenbank verkleinert um ${Math.round(freed / 1024 ** 2)} MB`);
    const t = Date.now();
    if (db.indexEventTypes()) opts.log?.(`Index der Ereignisse angelegt (${Date.now() - t} ms)`);
  } catch (e) {
    opts.log?.(`Datenbank nicht gepflegt: ${e instanceof Error ? e.message : String(e)}`);
  }
  setLanguage(db.getSettings().language);
  db.markOrphanedSessions();
  const git = new GitEngine();
  git.onCommit = () => db.countStat("commits");
  const projects = new ProjectManager(db, git, () => db.getSettings().defaultProfile, () => db.getSettings().defaultProjectDir, opts.dataDir);
  let server: RpcServer | null = null;
  let phone: PhoneService | null = null;
  let jobs: JobWatcher | null = null;
  let sync: SyncService | null = null;
  const emit = (e: ServerEvent) => {
    // Every path that changes the settings (RPC, phone, sync, backup) announces it here.
    if (e.event === "settings.updated") setLanguage(e.payload.language);
    server?.emit(e);
    phone?.onServerEvent(e);
    jobs?.onServerEvent(e);
    sync?.onServerEvent(e);
  };
  const uploads = new UploadStore(path.join(opts.dataDir, "uploads"));
  const runtime = opts.runtime ?? new AgentSdkRuntime({ readDirs: [uploads.dir] });
  const sessions = new SessionService(db, projects, git, runtime, emit, Date.now, uploads);
  for (const agent of AGENT_IDS) tokenMeters[agent].onRate((perSecond) => emit({ event: "tokens.rate", payload: { agent, perSecond } }));
  // Session turns are recorded with their turn.result event; this catches the calls outside a session.
  tokenMeter.onResult((kind, m) => {
    const [base, purpose] = kind.split(":");
    if (base !== "complete" && base !== "phone") return;
    const usage = (m.usage ?? {}) as Record<string, unknown>;
    const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
    db.recordClaudeUsage({
      kind: base === "phone" ? "phone" : "assist",
      purpose: base === "phone" ? "phone" : (ForgeUsagePurpose.safeParse(purpose).data ?? "other"),
      durationMs: n(m.duration_ms),
      apiCalls: n(m.num_turns),
      inputTokens: n(usage.input_tokens),
      outputTokens: n(usage.output_tokens),
      cacheReadTokens: n(usage.cache_read_input_tokens),
      cacheWriteTokens: n(usage.cache_creation_input_tokens),
      isError: m.is_error === true,
      models: modelTokens(m.modelUsage),
    });
  });
  jobs = new JobWatcher({
    session: (id) => (db.getSession(id) ? sessions.get(id) : null),
    parent: (id) => db.getSessionParent(id),
    children: (id) => db.listSessionChildren(id),
    emit,
    wakes: (id) => sessions.agentWakes(id),
    expects: (id) => sessions.agentsExpected(id),
  });
  sessions.startBackgroundChecks();
  const github = new GitHubService((payload) => {
    if (payload.phase === "done") devChannel.forget();
    emit({ event: "github.login", payload });
  });
  const claudeSetup = new ClaudeSetupService(
    (payload) => {
      // A new or updated Claude Code may bring new models and commands.
      if (payload.phase === "done") sessions.invalidateRuntimeInfo();
      // Whoever signs in wants to use it, as with the other providers.
      if (payload.phase === "done" && payload.task === "login" && !db.getSettings().claudeEnabled) emit({ event: "settings.updated", payload: db.updateSettings({ claudeEnabled: true }) });
      emit({ event: "claude.setup", payload });
    },
    () => db.getSettings(),
  );
  const mcp = new McpService(
    () => locateClaude(db.getSettings().claudePath),
    () => sessionEnv(),
    undefined,
    path.join(opts.dataDir, "mcp-seen.json"),
  );
  const plugins = new PluginService(
    () => locateClaude(db.getSettings().claudePath),
    () => sessionEnv(),
  );
  /** Without a signed-in Claude Code nobody could lead new sessions: the provider just switched on does. */
  const leadWithoutClaude = async (id: ProviderId) => {
    if (leadAgent(db.getSettings()) !== "claude") return;
    const c = claudeFor();
    if (c.path && (await readAuth(c.path, c.env)).loggedIn) return;
    emit({ event: "settings.updated", payload: db.updateSettings({ defaultAgent: id }) });
  };
  const providers = new ProviderService({
    settings: () => db.getSettings().providers,
    saveSettings: (next) => emit({ event: "settings.updated", payload: db.updateSettings({ providers: next }) }),
    emit: (payload) => emit({ event: "provider.updated", payload }),
    claude: () => {
      const s = db.getSettings();
      const models = async () => ((await sessions.runtimeInfo().catch(() => null))?.models ?? []).filter((m) => m.value !== "default").map((m) => ({ value: m.value, label: m.displayName, efforts: m.supportedEffortLevels ?? [], defaultEffort: null }));
      return { path: enabledAgents(s).includes("claude") ? locateClaude(s.claudePath) : null, model: s.defaultModel, effort: s.defaultEffort, models };
    },
    switchedOn: (id) => void leadWithoutClaude(id).catch(() => {}),
    modelsFile: path.join(opts.dataDir, "provider-models.json"),
    usageFile: path.join(opts.dataDir, "provider-usage.json"),
    samples: { add: (samples, now) => db.addUsageSamples(samples, now - SAMPLE_MAX_AGE_MS, now), list: (since) => db.listUsageSamples(since) },
  });
  const startUpdate = new StartUpdateService({
    targets: [
      { agent: "claude", present: () => !!locateClaude(db.getSettings().claudePath), required: () => enabledAgents(db.getSettings()).includes("claude"), check: () => claudeSetup.checkUpdate(), update: (onLine) => claudeSetup.updateToEnd(onLine) },
      ...PROVIDER_IDS.map((id) => providers.updateTarget(id)),
    ],
    emit: (payload) => emit({ event: "startUpdate.changed", payload }),
    log: (m) => opts.log?.(m),
  });
  sessions.useStartHold((agent) => startUpdate.wait(agent));
  providers.useStartHold((id) => startUpdate.wait(id));
  const configs = providerConfigs(providers);
  /** configuration of the other programs that backups and the sync take along */
  const configRoots = providerRoots(providers.home, codexHome(providers.home, providers.env()));
  const mcpLogins = new McpLoginService({
    start: (cwd, name, agent) => {
      const other = providerOf(agent);
      if (!other) return sessions.mcpLogin(cwd, name);
      const login = configs[other].mcpLogin?.(cwd, name);
      if (!login) throw new ForgeError("VALIDATION", tr().system.providerConfig.unavailable);
      return login;
    },
    emit,
    connected: (name, agent) => {
      if (!providerOf(agent)) sessions.reconnectMcp(name);
      extensionsChanged(true, agent);
    },
  });
  const extensionsChanged = (apply: boolean, agent: AgentId = "claude") => {
    if (agent === "claude") plugins.invalidate();
    sessions.extensionsChanged(apply, agent);
    emit({ event: "extensions.changed", payload: {} });
  };
  const extensionWatch = new ExtensionWatch({ liveDirs: () => sessions.liveDirs(), claudeJson: claudeJsonPath, onChange: () => extensionsChanged(false), present: () => presence.isPresent(),
    others: (dirs) => PROVIDER_IDS.filter((id) => db.getSettings().providers[id].enabled).flatMap((id) => configs[id].watched(dirs).map((w) => ({ agent: id, ...w }))),
    onOtherChange: (agent) => extensionsChanged(false, agent),
  });
  extensionWatch.start();
  const worktrees = new WorktreeService(git, projects);
  const devTools = new DevToolsService(db, projects);
  const testDb = new TestDbService({ dataDir: opts.dataDir, devTools, emit: (payload) => emit({ event: "testdb.updated", payload }), log: (m) => opts.log?.(m) });
  const devEnv: DevEnvironment = new DevEnvironment(devTools, testDb, () => devServers, () => worktreeSetup);
  const devServers = new DevServerService(projects, () => sessionEnv(), emit, (projectId, command, service) => devEnv.devServerPrep(projectId, command, service), (projectId) => devTools.get(projectId).services);
  const worktreeSetup: WorktreeSetup = new WorktreeSetup({
    git,
    projects,
    env: () => sessionEnv(),
    emit: (payload) => emit({ event: "worktree.setup", payload }),
    testDb,
    devServers: () => devServers,
    log: (m) => opts.log?.(m),
  });
  worktrees.useSetup(worktreeSetup);
  sessions.useWorktreeSetup(worktreeSetup);
  const knowledge = new KnowledgeStore(projects, (projectId) => emit({ event: "knowledge.updated", payload: { projectId } }), new RefChecker(git, path.join(opts.dataDir, "knowledge-refs.json")), new DriftChecker(git, path.join(opts.dataDir, "knowledge-checked.json")));
  const previewProfiles = path.join(opts.dataDir, "preview-profiles");
  pruneProfiles(previewProfiles, new Set(projects.all().map((p) => p.id)));
  const preview = new PreviewService({ devServer: (projectId) => devServers.state(projectId), profileDir: (projectId) => path.join(previewProfiles, projectId) });
  sessions.useProjectTools({ knowledge, dev: devEnv, preview });
  const uiCompare = sessions.useUiCompare({
    dir: path.join(opts.dataDir, "ui-compare"),
    devServer: (projectId) => devServers.state(projectId),
    hasBrowser: () => preview.hasBrowser(),
    lastViewed: (sessionId) => preview.lastViewed(sessionId),
    capture: (projectId, url) => preview.capture(projectId, url),
    changedPixels: (projectId, a, b) => preview.changedPixels(projectId, a, b),
  });
  void uiCompare.prune().catch(() => null);
  const providerRuns = new ProviderRuns({
    dir: path.join(opts.dataDir, "provider-runs"),
    service: providers,
    git,
    emit: (payload) => emit({ event: "provider.run", payload }),
    record: (run, usage) => {
      const provider = providerOf(run.provider);
      if (provider) providers.noteWork(provider);
      db.recordClaudeUsage({
        ...agentTokens(run.provider, run.model, usage),
        kind: "assist",
        purpose: "job",
        durationMs: run.endedAt ? Math.max(0, Date.parse(run.endedAt) - Date.parse(run.startedAt)) : 0,
        apiCalls: 1,
        isError: run.status === "failed",
      });
    },
  });
  void providerRuns.prune().catch(() => null);
  const toolImages = new ToolImageStore(path.join(opts.dataDir, "tool-images"));
  void toolImages.prune().catch(() => null);
  const agentRuntime = new AgentRuntime(providers, providerRuns, toolImages, undefined, path.join(opts.dataDir, "remote"));
  sessions.useProviders({ service: providers, runs: providerRuns }, agentRuntime);
  const notifyProject = (projectId: string) => emit({ event: "project.updated", payload: { projectId } });
  const agentFinish = new AgentFinisher({ db, git, projects, sessions, worktrees, devServers, notifyProject });
  sessions.useAgentFinisher(agentFinish);
  const templates = new TemplateService({
    db,
    rootOf: (projectId) => projects.get(projectId).parentId ?? projectId,
    emit: (projectId) => emit({ event: "templates.updated", payload: { projectId } }),
  });
  const reports = new DailyReportService({
    db,
    git,
    projects,
    dataDir: opts.dataDir,
    summarize: (prompt, cwd) => sessions.summarizeDailyReport(prompt, cwd),
  });
  sessions.useDailyReport(async (projectId, date) => reportText(await reports.build({ projectId: projectId ?? undefined, date })));
  const presence = new Presence();
  const chatWindows = new ChatWindowState(emit);
  const secrets = new SecretStore(path.join(opts.dataDir, "secrets"));
  /** Keys that belong to this installation alone: never in a backup or the GitHub sync. */
  const localSecret = (name: string) => name === SYNC_KEY_SECRET;
  void removeCrewLeftovers(opts.dataDir, secrets);
  const folders = new ProjectFolders({
    db,
    git,
    projects,
    root: () => db.getSettings().defaultProjectDir,
    liveProjects: () => new Set(sessions.listLive().map((s) => s.projectId)),
    devServerRunning: async (projectId) => devServers.isRunning(projectId),
    claudeDir: claudeHome(),
    claudeJson: claudeJsonPath,
  });
  let handlers: Handlers | null = null;
  phone = new PhoneService({
    rpc: (method, params) => {
      if (!handlers) throw new Error(tr().core.app.starting);
      return invokeHandler(handlers, method, params);
    },
    db,
    projects,
    sessions,
    devServers,
    testDb,
    knowledge,
    git,
    worktrees,
    agentFinish,
    github,
    devTools,
    secrets,
    emit,
    claude: () => {
      const settings = db.getSettings();
      return { path: locateClaude(settings.claudePath), env: sessionEnv(), cwd: opts.dataDir };
    },
    log: (m) => opts.log?.(m),
    userPresent: () => presence.isPresent(),
    chatWindows,
  });
  void phone.init();
  sessions.useCallFocus(() => phone?.callFocus() ?? null);
  sessions.useControl((o) => phone!.chatToolset(o));
  const tmpChatCleanup = new TmpChatCleanup({
    projects: () => projects.all(),
    sessions: (projectId) => db.listSessions(projectId),
    isLive: (id) => sessions.get(id).live,
    deleteSession: (id) => sessions.delete(id, true),
    changed: (projectId) => emit({ event: "project.updated", payload: { projectId } }),
    log: (m) => opts.log?.(m),
  });
  tmpChatCleanup.start();
  // The text copy of the old search index goes in small steps, not while FORGE starts.
  let searchCopyTimer: ReturnType<typeof setTimeout> | null = null;
  const dropSearchCopy = (ms: number) => {
    searchCopyTimer = setTimeout(() => {
      searchCopyTimer = null;
      try {
        if (db.dropOldSearchCopy()) dropSearchCopy(SEARCH_COPY_STEP_MS);
      } catch (e) {
        opts.log?.(`Alte Kopie des Suchindex nicht gelöscht: ${e instanceof Error ? e.message : String(e)}`);
      }
    }, ms);
    searchCopyTimer.unref?.();
  };
  dropSearchCopy(SEARCH_COPY_FIRST_MS);
  projects.nameTmpChats();
  const claudeFor = () => {
    const settings = db.getSettings();
    return { path: locateClaude(settings.claudePath), env: sessionEnv() };
  };
  const templateLearner = new TemplateLearner({
    db,
    templates,
    projects: () => projects.all(),
    ask: async (prompt, schema) => (await sessions.tasks.completeJson(prompt, schema, { cwd: opts.dataDir, model: ASSIST_MODEL, purpose: "templates" })).value,
    learned: (names) => emit({ event: "templates.learned", payload: { names } }),
    log: (m) => opts.log?.(m),
  });
  sessions.useMessageListener((source) => templateLearner.noteMessage(source));
  const devChannel = new DevChannelService({ setting: () => db.getSettings().updateChannel, log: (m) => opts.log?.(m) });
  const updates = new AppUpdateService({
    channel: () => devChannel.effective(),
    chosenChannel: () => db.getSettings().updateChannel,
    emit: (payload) => emit({ event: "update.updated", payload }),
    requestInstall: (now) => emit({ event: "update.install", payload: { now } }),
    enabled: () => db.getSettings().updateChecks,
    log: (m) => opts.log?.(m),
    claudeReady: async () => {
      const who = sessions.tasks.available();
      if (!who) return "no-claude";
      const c = claudeFor();
      return who !== "claude" || (c.path && (await readAuth(c.path, c.env)).loggedIn) || providers.offered().length ? "ok" : "no-login";
    },
    writeChangelog: async (prompt) => (await sessions.tasks.complete(prompt, { cwd: opts.dataDir, model: ASSIST_MODEL, purpose: "changelog" })).text,
  });
  const installs = new FullInstallService({
    emit: (payload) => emit({ event: "install.updated", payload }),
    requestInstall: () => emit({ event: "install.repair", payload: {} }),
    log: (m) => opts.log?.(m),
  });
  const usageStats = new UsageStatsService({
    // Not before the setup assistant is through: right after it, UsageStatsPrompt tells the user about them.
    enabled: () => {
      const s = db.getSettings();
      return s.usageStats && s.setupDone;
    },
    totals: () => db.usageTotals(),
    plan: () => readPlanOrAuth(locateClaude(db.getSettings().claudePath), sessionEnv()),
    // The last reading of the usage: nothing starts for the statistics.
    plans: async () => Object.fromEntries((await providers.knownUsage()).flatMap((u) => (u.plan ? [[u.provider, u.plan]] : []))),
    language: () => db.getSettings().language,
    log: (m) => opts.log?.(m),
    file: usageStatsFile(opts.dataDir),
  });
  const backups = new BackupService({
    providerRoots: () => configRoots,
    dir: path.join(opts.dataDir, "backups"),
    db,
    appVersion: process.env.FORGE_APP_VERSION ?? "dev",
    git,
    // The sync key belongs to the sync password, not to a backup.
    secrets: {
      encrypted: () => Object.fromEntries(Object.entries(secrets.encrypted()).filter(([n]) => !localSecret(n))),
      restoreEncrypted: (files) => secrets.restoreEncrypted(files, Object.keys(secrets.encrypted()).filter(localSecret)),
    },
    log: (m) => opts.log?.(m),
    afterRestore: async (parts) => {
      if (parts.includes("settings")) {
        sessions.settingsChanged();
        emit({ event: "settings.updated", payload: db.getSettings() });
      }
      if (parts.includes("phone")) await phone?.reload();
      if (parts.includes("templates")) emit({ event: "templates.updated", payload: { projectId: null } });
      for (const p of db.listProjects()) emit({ event: "project.updated", payload: { projectId: p.id } });
    },
  });
  const viaHandlers = () => {
    if (!handlers) throw new Error(tr().core.app.starting);
    return handlers;
  };
  sessions.useProjectAdmin((method, params) => invokeHandler(viaHandlers(), method, params));
  sync = new SyncService({
    providerRoots: () => configRoots,
    stateFile: path.join(opts.dataDir, "sync", "state.json"),
    appVersion: process.env.FORGE_APP_VERSION ?? "dev",
    remote: github,
    settings: () => db.getSettings(),
    // Through the handlers: every window gets the change, profiles and git switches take effect.
    updateSettings: (patch) => invokeHandler(viaHandlers(), "settings.update", patch),
    projects: () => projects.all(),
    remoteUrl: (dir) => git.remoteUrl(dir),
    identity: () => git.identity(),
    setIdentity: (name, email) => git.setIdentity(name, email),
    updateProject: async (projectId, { testCommand, devCommand, ...patch }) => {
      // Only into this computer's database: .forge/project.json travels with git, writing it here
      // would leave a change in the repository that clashes with the next pull.
      db.updateProject(projectId, { testCommand, devCommand });
      const p = await invokeHandler(viaHandlers(), "projects.update", { projectId, ...patch });
      notifyProject(projectId);
      return p;
    },
    cloneProject: async (url, parentDir) => {
      const p = await projects.clone(url, parentDir);
      notifyProject(p.id);
      return p;
    },
    removeProject: async (projectId) => {
      await invokeHandler(viaHandlers(), "projects.remove", { projectId, deleteFolder: false, deleteGitHubRepo: false });
      notifyProject(projectId);
    },
    devTools: {
      get: (projectId) => db.getDevTools(projectId),
      update: (projectId, patch) => {
        devTools.update(projectId, patch);
        notifyProject(projectId);
      },
    },
    templates: {
      list: () => db.listTemplates("all"),
      put: (t) => {
        const now = new Date().toISOString();
        db.putTemplate({ ...t, createdAt: db.getTemplate(t.id)?.createdAt ?? now, updatedAt: now });
        emit({ event: "templates.updated", payload: { projectId: t.projectId } });
      },
      remove: (id) => void templates.delete(id),
    },
    phone: {
      config: () => phone!.syncConfig(),
      apply: (config) => phone!.applySyncConfig(config),
      secretsChanged: () => phone!.secretsChanged(),
    },
    secrets: {
      names: () => Object.keys(secrets.encrypted()).filter((n) => !localSecret(n)),
      get: (name) => secrets.get(name),
      set: (name, value) => secrets.set(name, value),
    },
    key: {
      get: async () => {
        const raw = await secrets.get(SYNC_KEY_SECRET);
        const parsed = raw ? SyncKey.safeParse(JSON.parse(raw)) : null;
        return parsed?.success ? parsed.data : null;
      },
      set: (key) => secrets.set(SYNC_KEY_SECRET, key ? JSON.stringify(key) : null),
    },
    safetyBackup: async () => {
      await backups.create("before-restore");
    },
    emit: (payload) => emit({ event: "sync.updated", payload }),
    log: (m) => opts.log?.(m),
  });
  // Only in the desktop app (the shell passes its version); tests and the CLI do not look for updates,
  // write no start backups, do not sync and install nothing.
  // Sessions open at the last restart for an update come back; a second step of the update goes first.
  // They also wait for the updates of the programs at this start: taken later, the marks survive FORGE being closed meanwhile.
  sessions.resumeAfterUpdate(() => updates.holdsResume() || startUpdate.blocking());
  if (process.env.FORGE_APP_VERSION) {
    updates.start();
    installs.start();
    usageStats.start();
    sync.start();
    templateLearner.start();
    void backups.createOnStart().catch((e: unknown) => opts.log?.(`Backup beim Start fehlgeschlagen: ${e instanceof Error ? e.message : String(e)}`));
    // FORGE fetches its own, self-updating Claude Code (official installer) when it has none of its own.
    // A claude only managed by Homebrew/npm is set aside this way, because `claude update` cannot update it.
    // A configured path is left alone.
    const settings = db.getSettings();
    if (!settings.claudePath && !hasOwnClaude()) {
      opts.log?.(locateClaude(null) ? "Claude Code ist extern verwaltet, FORGE installiert eine eigene, aktualisierbare Kopie" : "Claude Code fehlt, Installation startet");
      claudeSetup.install();
    } else if (settings.setupDone) {
      // Only with a CLI that is there and set up: before that the setup assistant leads through the installation.
      void startUpdate.run();
    }
  }
  const dictation = new DictationService({
    emit,
    cliVersion: () => claudeSetup.installedVersion(),
    refreshLogin: () => sessions.refreshClaudeLogin(),
  });
  handlers = createHandlers({
    dictation,
    presence,
    donations: new DonationsSource(),
    chatWindows,
    backups,
    sync,
    templates,
    templateLearner,
    updates,
    devChannel,
    installs,
    mcp,
    plugins,
    mcpLogins,
    providerConfigs: configs,
    extensions: {
      changed: (agent) => {
        // Otherwise its next look reports the same change once more.
        void extensionWatch.sync().catch(() => {});
        extensionsChanged(true, agent);
      },
      watch: (dir) => extensionWatch.watch(dir),
    },
    worktrees,
    worktreeSetup,
    agentFinish,
    reports,
    devServers,
    devTools,
    testDb,
    knowledge,
    phone,
    folders,
    github,
    claudeSetup,
    startUpdate,
    db,
    git,
    projects,
    sessions,
    uploads,
    uiCompare,
    providers,
    providerRuns,
    dataDir: opts.dataDir,
    notifyProject,
    emit,
    notifySettings: (settings) => emit({ event: "settings.updated", payload: settings }),
  });
  server = new RpcServer(handlers, opts.write, opts.log);
  return {
    server,
    sessions,
    db,
    working: () => sessions.workingCount() + (phone?.inCall ? 1 : 0),
    async shutdown(limitMs = SHUTDOWN_LIMIT_MS) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const limit = new Promise<void>((r) => (timer = setTimeout(r, limitMs)));
      // The phone hangs up and unregisters; tests and auto-commits of finished turns get a chance to land.
      // The test databases go down meanwhile: after the drain there is no time left before the shell ends us.
      await Promise.race([Promise.allSettled([sessions.drain(), Promise.resolve().then(() => phone?.shutdown()), testDb.stopAll(), preview.closeAll()]), limit]);
      clearTimeout(timer);
      sessions.shutdown();
      tmpChatCleanup.stop();
      if (searchCopyTimer) clearTimeout(searchCopyTimer);
      for (const agent of AGENT_IDS) tokenMeters[agent].stop();
      updates.stop();
      installs.stop();
      usageStats.stop();
      templateLearner.stop();
      sync?.stop();
      devServers.shutdown();
      worktreeSetup.shutdown();
      preview.shutdown();
      agentRuntime.shutdown();
      void providerRuns.shutdown();
      providers.shutdown();
      testDb.shutdown();
      github.shutdown();
      startUpdate.shutdown();
      claudeSetup.shutdown();
      dictation.shutdown();
      db.close();
    },
  };
}
