import type { QueryClient } from "@tanstack/react-query";
import type { DevServerState } from "@forge/protocol";
import { providerOf, type Diagnostics, type ResultOf, type ServerEvent, type Session, type Settings, type StartUpdate } from "@forge/protocol";
import { useMcpLogin } from "@/stores/mcp-login";
import { useSessionEvents } from "@/stores/session-events";
import { useImageDialog } from "@/stores/image-dialog";
import { devOutputKey, useDevOutput } from "@/stores/dev-output";
import { useTokenRate } from "@/stores/token-rate";
import { shownSessions, useUi } from "@/stores/ui";
import { toast } from "@/stores/toast";
import { call, keys } from "./queries";
import { openExternal } from "./native";
import { rpc } from "./rpc";
import { playSound } from "./sounds";
import { notifyAutoContinue, notifyDone, notifyKind, notifySession, shouldNotify } from "./notifications";
import { announceLearnedTemplates } from "./template-learning";
import { handleChatWindowRequest, isChatWindow } from "./chat-windows";
import { agentAutoMerged, agentTurnEnded } from "./agent-review";
import { installFull, installUpdate } from "./app-install";
import { t } from "@/i18n";

const GIT_REFRESH_DELAY_MS = 400;
const EVICT_INTERVAL_MS = 60_000;
/** Session buffers kept besides the shown ones, for switching back without a wait. */
const MAX_IDLE_BUFFERS = 5;

/** Tools that never change files: their results need no git refresh (each one costs a git status). */
const READ_ONLY_TOOLS = new Set(["Read", "Grep", "Glob", "LS", "WebFetch", "WebSearch", "TodoWrite", "ToolSearch", "AskUserQuestion", "BashOutput", "TaskOutput"]);

/** Debounced git refresh, one timer per project so a burst in project B does not swallow A's refresh. */
export function createGitRefresher(qc: QueryClient, delayMs = GIT_REFRESH_DELAY_MS) {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const readOnlyCalls = new Set<string>();
  return {
    toolStarted(toolUseId: string, name: string) {
      if (!READ_ONLY_TOOLS.has(name)) return;
      // Calls whose result never came (session stopped) would pile up otherwise.
      if (readOnlyCalls.size > 500) readOnlyCalls.clear();
      readOnlyCalls.add(toolUseId);
    },
    /** false for a read-only tool: nothing to refresh */
    toolChangesFiles(toolUseId: string) {
      return !readOnlyCalls.delete(toolUseId);
    },
    schedule(projectId: string) {
      const prev = timers.get(projectId);
      if (prev) clearTimeout(prev);
      timers.set(
        projectId,
        setTimeout(() => {
          timers.delete(projectId);
          void qc.invalidateQueries({ queryKey: keys.git(projectId) });
          void qc.invalidateQueries({ queryKey: keys.project(projectId) });
          void qc.invalidateQueries({ queryKey: ["diff", projectId] });
          refreshFiles(qc, projectId);
        }, delayMs),
      );
    },
    dispose() {
      for (const t of timers.values()) clearTimeout(t);
      timers.clear();
    },
  };
}

/** File tree and opened file; what is not on screen is only marked stale. */
function refreshFiles(qc: QueryClient, projectId: string) {
  void qc.invalidateQueries({ queryKey: ["files", projectId] });
  void qc.invalidateQueries({ queryKey: ["file", projectId] });
}

type GitRefresher = ReturnType<typeof createGitRefresher>;

/**
 * Reloads one project and puts it into the project list. Refetching the whole list would run a git
 * status in every project after each turn.
 */
export async function refreshProjectInList(qc: QueryClient, projectId: string) {
  try {
    const p = await qc.fetchQuery({ queryKey: keys.project(projectId), queryFn: () => call("projects.get", { projectId }), staleTime: 0 });
    const list = qc.getQueryData<ResultOf<"projects.list">>(keys.projects);
    if (list?.some((x) => x.id === p.id)) qc.setQueryData(keys.projects, list.map((x) => (x.id === p.id ? p : x)));
    else void qc.invalidateQueries({ queryKey: keys.projects });
  } catch {
    void qc.invalidateQueries({ queryKey: keys.projects });
  }
}

/**
 * Puts a changed session into the lists that are on screen instead of refetching them: each refetch
 * of the project's list also scans the Claude transcripts on disk, and approvals change the status
 * twice in a row. A session the list does not know yet (just started) still triggers a refetch.
 */
export function patchSessionLists(qc: QueryClient, s: Session) {
  const list = qc.getQueryData<ResultOf<"sessions.list">>(keys.sessions(s.projectId));
  const archive = list?.archived ?? [];
  if (list && [...list.sessions, ...archive].some((x) => x.id === s.id)) {
    // An archived session changes sides: out of the picker, into the project's archive, and back.
    const put = (side: Session[], here: boolean) => [...side.filter((x) => x.id !== s.id), ...(here ? [s] : [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    qc.setQueryData(keys.sessions(s.projectId), { ...list, sessions: put(list.sessions, !s.archived), archived: put(archive, s.archived) });
  } else void qc.invalidateQueries({ queryKey: keys.sessions(s.projectId) });

  const live = qc.getQueryData<ResultOf<"sessions.listLive">>(keys.liveSessions);
  const known = live?.find((x) => x.id === s.id);
  if (!live || (s.live && !known)) void qc.invalidateQueries({ queryKey: keys.liveSessions });
  else if (!s.live && known) qc.setQueryData(keys.liveSessions, live.filter((x) => x.id !== s.id));
  else if (known) qc.setQueryData(keys.liveSessions, live.map((x) => (x.id === s.id ? { ...s, projectName: x.projectName } : x)));
}

/**
 * Routes one sidecar push event into the query cache and the stores. Every window routes the same
 * events; toasts only show in the main window, otherwise each one would pop up once per window.
 */
export function routeServerEvent(qc: QueryClient, git: GitRefresher, e: ServerEvent) {
  switch (e.event) {
    case "session.event": {
      const chats = useSessionEvents.getState();
      if (chats.buffers[e.payload.sessionId]?.open) chats.apply(e.payload);
      else chats.applyBackground(e.payload);
      const t = e.payload.body.type;
      const kind = notifyKind(e.payload.body);
      if (kind && shouldNotify(e.payload.sessionId, kind)) {
        if (qc.getQueryData<ResultOf<"settings.get">>(keys.settings)?.sounds !== false) playSound(kind);
        void notifySession(qc, e.payload, kind);
      }
      if (t === "approval.request" || t === "approval.resolved") void qc.invalidateQueries({ queryKey: keys.pending });
      if (t === "auto_continue") void notifyAutoContinue(qc, e.payload);
      if (t === "turn.result" && !isChatWindow()) agentTurnEnded(qc, e.payload);
      if (e.payload.body.type === "tool.use") git.toolStarted(e.payload.body.toolUseId, e.payload.body.name);
      if ((e.payload.body.type === "tool.result" && git.toolChangesFiles(e.payload.body.toolUseId)) || t === "turn.result") {
        const s = qc.getQueryData<ResultOf<"sessions.get">>(keys.session(e.payload.sessionId));
        if (s) git.schedule(s.projectId);
      }
      break;
    }
    case "session.done":
      // The daily report counts turns and commits; an open report refetches, others are only marked stale.
      void qc.invalidateQueries({ queryKey: ["report"] });
      // Chat windows get this event too; sound and notification come from the main window only.
      if (!isChatWindow() && shouldNotify(e.payload.sessionId, "done")) {
        if (qc.getQueryData<ResultOf<"settings.get">>(keys.settings)?.sounds !== false) playSound("done");
        void notifyDone(qc, e.payload.sessionId);
      }
      break;
    case "session.updated":
      qc.setQueryData(keys.session(e.payload.id), e.payload);
      patchSessionLists(qc, e.payload);
      // A process that is gone takes its open requests with it.
      if (!e.payload.live && qc.getQueryData<ResultOf<"sessions.pending">>(keys.pending)?.some((p) => p.sessionId === e.payload.id)) void qc.invalidateQueries({ queryKey: keys.pending });
      // Only the Sessions view shows these; inactive queries are just marked stale.
      void qc.invalidateQueries({ queryKey: ["allSessions"] });
      if (e.payload.status === "idle" || e.payload.status === "stopped") {
        git.schedule(e.payload.projectId);
        void refreshProjectInList(qc, e.payload.projectId);
        void qc.invalidateQueries({ queryKey: providerOf(e.payload.agent) ? keys.providerUsage : keys.usage });
        void qc.invalidateQueries({ queryKey: keys.sessionUsage(e.payload.id) });
      }
      break;
    case "github.login":
      qc.setQueryData(keys.githubLogin, e.payload);
      if (e.payload.phase === "done") {
        void qc.invalidateQueries({ queryKey: keys.githubAccount });
        void qc.invalidateQueries({ queryKey: keys.devChannel });
        void qc.invalidateQueries({ queryKey: keys.githubRepos });
        void qc.invalidateQueries({ queryKey: keys.githubOrgs });
        void qc.invalidateQueries({ queryKey: keys.diagnostics });
        void qc.invalidateQueries({ queryKey: keys.syncProbe });
      }
      break;
    case "claude.setup":
      qc.setQueryData(keys.claudeSetup, e.payload);
      // idle without a task is only sent after a logout (also one from the phone or another window)
      if (e.payload.phase === "done" || (e.payload.phase === "idle" && e.payload.task === null)) {
        void call("system.diagnostics", { refresh: true }).then((d) => qc.setQueryData(keys.diagnostics, d));
        void qc.invalidateQueries({ queryKey: keys.usage });
        void qc.invalidateQueries({ queryKey: keys.runtimeInfo });
        void qc.invalidateQueries({ queryKey: keys.claudeUpdate });
      }
      if (isChatWindow()) break;
      // The update of FORGE's start reports on its own screen (StartUpdateGate); this event comes before its end.
      if (qc.getQueryData<StartUpdate>(keys.startUpdate)?.items.some((i) => i.agent === "claude" && i.phase === "updating")) break;
      if (e.payload.task === "update" && e.payload.phase === "done") {
        toast.success(t.lib.serverEvents.claudeUpdated, `${e.payload.message ?? ""} ${t.lib.serverEvents.claudeUpdatedBody}`.trim());
      } else if (e.payload.task === "update" && e.payload.phase === "error") {
        toast.error(t.lib.serverEvents.updateFailed, e.payload.message ?? undefined);
      }
      break;
    case "startUpdate.changed":
      qc.setQueryData(keys.startUpdate, e.payload);
      break;
    case "claude.authRequired":
      void call("system.diagnostics", { refresh: true }).then((d) => qc.setQueryData(keys.diagnostics, d));
      // One dialog in the main window; each window would open the sign-in page on its own otherwise.
      if (!isChatWindow()) useUi.getState().openClaudeLogin("expired");
      break;
    case "remote.updated":
      qc.setQueryData(keys.remote, e.payload);
      break;
    case "settings.updated":
      if (qc.getQueryData<Settings>(keys.settings)?.claudeEnabled !== e.payload.claudeEnabled) void qc.invalidateQueries({ queryKey: keys.diagnostics });
      qc.setQueryData(keys.settings, e.payload);
      break;
    case "ratelimit.updated":
      qc.setQueryData(keys.rateLimit, e.payload);
      break;
    case "tokens.rate":
      useTokenRate.getState().set(e.payload.agent, e.payload.perSecond);
      break;
    case "devserver.updated":
      if (!e.payload.service) qc.setQueryData(keys.devServer(e.payload.projectId), e.payload);
      else {
        const { payload } = e;
        qc.setQueryData<DevServerState[]>(keys.devServices(payload.projectId), (list) => list?.map((s) => (s.service === payload.service ? payload : s)));
      }
      break;
    case "devserver.output":
      useDevOutput.getState().append(devOutputKey(e.payload.projectId, e.payload.service), e.payload.text);
      break;
    case "testdb.updated":
      qc.setQueryData(keys.testDb(e.payload.projectId), e.payload);
      break;
    case "worktree.setup":
      qc.setQueryData(keys.worktreeSetup(e.payload.projectId), e.payload);
      break;
    case "templates.learned":
      if (!isChatWindow()) announceLearnedTemplates(e.payload.names);
      break;
    case "templates.updated":
      // Every list may show it: global ones appear in each project.
      void qc.invalidateQueries({ queryKey: ["templates"] });
      break;
    case "knowledge.updated":
      // List and open entries; an entry Claude just rewrote shows its new text.
      void qc.invalidateQueries({ queryKey: keys.knowledge(e.payload.projectId) });
      break;
    case "update.updated":
      qc.setQueryData(keys.appUpdate, e.payload);
      break;
    case "update.install":
      if (!isChatWindow()) void installUpdate(qc, { now: e.payload.now });
      break;
    case "chatWindow.request":
      if (!isChatWindow()) handleChatWindowRequest(e.payload);
      break;
    case "install.updated":
      qc.setQueryData(keys.appInstall, e.payload);
      break;
    case "install.repair":
      if (!isChatWindow()) void installFull(qc);
      break;
    case "extensions.changed":
      for (const queryKey of [["mcp"], ["plugins"], ["pluginMarketplaces"], ["docs"], ["hooks"], ["commands"], keys.runtimeInfo]) void qc.invalidateQueries({ queryKey });
      break;
    case "plugin.signIn": {
      if (isChatWindow()) break;
      const { name, url } = e.payload;
      const m = t.extensions.marketplace;
      toast.notify({ tone: "info", title: m.signInNeeded(name), body: m.signInHint, action: { label: m.signIn, onClick: () => void openExternal(url) } });
      break;
    }
    case "mcp.login": {
      const { name, state, url } = e.payload;
      useMcpLogin.getState().setWaiting(name, state === "waiting" ? url : null);
      void qc.invalidateQueries({ queryKey: ["mcp"] });
      if (isChatWindow()) break;
      const m = t.extensions.mcpTab.login;
      if (state === "waiting" && url) void openExternal(url);
      else if (state === "done") toast.success(m.done(name));
      else if (state === "expired") toast.info(m.expired(name), m.expiredHint);
      break;
    }
    case "runtime.models": {
      void qc.invalidateQueries({ queryKey: keys.runtimeInfo });
      if (isChatWindow()) break;
      const names = e.payload.added.map((m) => m.displayName);
      if (names.length === 1) toast.info(t.lib.serverEvents.newModel, t.lib.serverEvents.newModelBody(names[0]!));
      else if (names.length > 1) toast.info(t.lib.serverEvents.newModels, t.lib.serverEvents.newModelsBody(names.join(", ")));
      break;
    }
    case "phone.updated": {
      const prev = qc.getQueryData<ResultOf<"phone.state">>(keys.phoneState);
      qc.setQueryData(keys.phoneState, e.payload);
      if (prev?.call && !e.payload.call) void qc.invalidateQueries({ queryKey: keys.phoneCalls });
      break;
    }
    case "sync.updated": {
      const prev = qc.getQueryData<ResultOf<"sync.status">>(keys.sync);
      qc.setQueryData(keys.sync, e.payload);
      if (prev?.lastSyncAt !== e.payload.lastSyncAt) {
        // A finished sync may have written a new state to GitHub, and taken over data from another
        // computer. Forms that keep a cached copy (phone, dev tools) would otherwise save the old one back.
        for (const queryKey of [keys.syncVersions, keys.phoneConfig, keys.gitIdentity, ["devTools"], ["memory"], ["docs"], ["hooks"], ["mcp"]]) {
          void qc.invalidateQueries({ queryKey });
        }
      }
      break;
    }
    case "uiCompare.updated":
      qc.setQueryData(keys.uiCompare(e.payload.sessionId, e.payload.id), e.payload);
      void qc.invalidateQueries({ queryKey: ["uiCompareLatest"] });
      break;
    case "provider.updated": {
      // Signed in, signed out or switched: the limits belong to another account now, or to one more.
      const before = qc.getQueryData<ResultOf<"providers.list">>(keys.providers)?.find((p) => p.id === e.payload.id);
      if (before && (before.loggedIn !== e.payload.loggedIn || before.enabled !== e.payload.enabled)) void qc.invalidateQueries({ queryKey: keys.providerUsage });
      qc.setQueryData<ResultOf<"providers.list">>(keys.providers, (cur) => cur?.map((p) => (p.id === e.payload.id ? e.payload : p)));
      const shown = qc.getQueryData<Diagnostics>(keys.diagnostics)?.agents?.find((a) => a.agent === e.payload.id);
      if (shown && (shown.signIn.loggedIn !== e.payload.loggedIn || shown.enabled !== e.payload.enabled || shown.check.path !== e.payload.path || shown.check.version !== e.payload.version)) void qc.invalidateQueries({ queryKey: keys.diagnostics });
      break;
    }
    case "provider.run": {
      const run = e.payload;
      qc.setQueryData(keys.providerRun(run.id), run);
      if (run.status !== "running" && providerOf(run.provider)) void qc.invalidateQueries({ queryKey: keys.providerUsage });
      if (run.sessionId && run.toolUseId) qc.setQueryData(keys.providerCall(run.sessionId, run.toolUseId), run);
      if (run.kind !== "image" || run.status === "running") break;
      void qc.invalidateQueries({ queryKey: keys.providerImages });
      const dialog = useImageDialog.getState();
      // Asked for in the dialog of this window, which was closed meanwhile.
      if (run.status === "done" && dialog.runId === run.id && !dialog.open) {
        toast.notify({ tone: "success", title: t.providers.image.done, body: run.prompt.slice(0, 80), action: { label: t.providers.image.show, onClick: () => useImageDialog.getState().show() }, duration: 10_000 });
      }
      break;
    }
    case "agent.autoMerge":
      if (!isChatWindow()) agentAutoMerged(e.payload);
      void qc.invalidateQueries({ queryKey: ["report"] });
      break;
    case "project.updated": {
      const id = e.payload.projectId;
      void qc.invalidateQueries({ queryKey: keys.git(id) });
      void qc.invalidateQueries({ queryKey: ["diff", id] });
      refreshFiles(qc, id);
      void qc.invalidateQueries({ queryKey: keys.log(id) });
      void qc.invalidateQueries({ queryKey: keys.branches(id) });
      // Dev tools are kept under the project a worktree belongs to (DevToolsTab); the phone and the sync change them too.
      const project = qc.getQueryData<ResultOf<"projects.get">>(keys.project(id)) ?? qc.getQueryData<ResultOf<"projects.list">>(keys.projects)?.find((p) => p.id === id);
      void qc.invalidateQueries({ queryKey: keys.devTools(project?.parentId ?? id) });
      // Which processes there are and with what the dev server starts. Prefix: the project's worktrees share the settings.
      void qc.invalidateQueries({ queryKey: ["devServices"] });
      void qc.invalidateQueries({ queryKey: keys.devServer(id) });
      void refreshProjectInList(qc, id);
      break;
    }
  }
}

/** The sessions on screen keep their buffer; the rest is evicted by age and comes back from the database. */
export function evictSessionBuffers(max = MAX_IDLE_BUFFERS) {
  useSessionEvents.getState().evict(shownSessions(useUi.getState()), max);
}

type EventSource = Pick<typeof rpc, "subscribe" | "onStatus"> & Partial<Pick<typeof rpc, "onReconnect">>;

/**
 * Subscribes once, outside React: the UI tree unmounts while the sidecar is down, and events must not be
 * lost with it. After a restart all queries refetch and session buffers reload, since events in between
 * were missed and caches with staleTime Infinity would otherwise stay outdated.
 */
export function startServerEvents(qc: QueryClient, source: EventSource = rpc): () => void {
  const git = createGitRefresher(qc);
  const offEvents = source.subscribe((e) => routeServerEvent(qc, git, e));
  let lastUp: boolean | null = null;
  const reload = () => {
    useSessionEvents.getState().markAllStale();
    void qc.invalidateQueries();
  };
  const offStatus = source.onStatus((up) => {
    if (up && lastUp === false) reload();
    lastUp = up;
  });
  const offReconnect = source.onReconnect?.(reload);
  const evictTimer = setInterval(() => evictSessionBuffers(), EVICT_INTERVAL_MS);
  return () => {
    offEvents();
    offStatus();
    offReconnect?.();
    clearInterval(evictTimer);
    git.dispose();
  };
}
