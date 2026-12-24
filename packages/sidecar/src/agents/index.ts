import { randomUUID } from "node:crypto";
import type { ExternalSession, PlanUsage, ProviderId, RewindResult, SessionEventBody, SlashCommand } from "@forge/protocol";
import type { RuntimeSession, SessionSink, StartOptions } from "../claude/runtime.js";
import type { ProviderRuns } from "../providers/provider-runs.js";
import type { ProviderService } from "../providers/provider-service.js";
import { tr } from "../i18n/index.js";
import { AcpDriver } from "./acp-driver.js";
import { AgyRemote } from "./agy-remote.js";
import { AgentSession, type AgentSessionDeps, type RemoteAccess, type SessionHook } from "./agent-session.js";
import { CodexHub } from "./codex-hub.js";
import { CodexDriver } from "./codex-driver.js";
import { CONVERSATIONS, type ProgramAccess } from "./conversations.js";
import { ForgeMcpServer } from "./forge-mcp-server.js";
import { codexHookArgs, PROGRAM_HOOKS } from "./program-hooks.js";
import { codexHookCalls, GUARD_KEY, RemoteGuard, type GuardedCall } from "./remote-guard.js";
import type { TurnSnapshots } from "./snapshots.js";
import type { ToolImageStore } from "./tool-images.js";

const COMMANDS_MAX_AGE_MS = 10 * 60_000;

/** How each provider is talked to. Another one that speaks ACP is one line here and an adapter in providers/. */
export const DRIVERS: Record<ProviderId, AgentSessionDeps["driver"]> = {
  codex: (o, host) => new CodexDriver(o, host),
  antigravity: (o, host) => new AcpDriver(["acp"], o, host),
};

interface AgentSessionIds {
  sessionId: string;
  projectId: string;
  /** see AgentSessionDeps.history */
  history(except: string | null): string | null;
}

/** Starts sessions led by another provider's program, and works on their stored conversations. */
export class AgentRuntime {
  constructor(
    private readonly service: ProviderService,
    private readonly runs: Pick<ProviderRuns, "adoptImage">,
    readonly images: ToolImageStore | null = null,
    private readonly drivers = DRIVERS,
    /** where FORGE's hook and Remote Control keep their files; null: neither of them */
    remoteDir: string | null = null,
  ) {
    this.guard = remoteDir ? new RemoteGuard(remoteDir) : null;
  }

  private readonly guard: RemoteGuard | null;
  private hub: CodexHub | null = null;
  /** sessions by the conversation of their program */
  private readonly live = new Map<string, AgentSession>();
  /** the policy for calls in conversations FORGE does not lead, set by session-service.ts */
  checkElsewhere: ((cwd: string, call: GuardedCall) => Promise<string | null>) | null = null;

  // ---------- Remote Control

  private codexHub(): CodexHub {
    if (this.hub) return this.hub;
    const guard = this.guard!;
    guard.listen("codex", "-", async (e) => {
      const session = this.live.get(String(e.session_id ?? ""));
      for (const call of codexHookCalls(e, this.service.platform === "win32" ? "PowerShell" : "Bash")) {
        // A conversation the phone started itself, or a helper of one: checked all the same.
        const refusal = session ? await session.guard(call, String(e.tool_use_id ?? "")) : this.checkElsewhere ? await this.checkElsewhere(String(e.cwd ?? ""), call) : tr().core.remote.noGuard;
        if (refusal) return refusal;
      }
      return null;
    });
    return (this.hub = new CodexHub({
      program: async () => {
        await guard.start();
        return this.service.ready("codex");
      },
      env: () => ({ ...this.service.env(), [GUARD_KEY]: "-" }),
      home: this.service.home,
      hookArgs: (program) => codexHookArgs({ guard, program, home: this.service.home, env: this.service.env() }),
      onStatus: (s) => {
        for (const session of this.live.values()) if (session.agent === "codex") session.hubChanged(s);
      },
    }));
  }

  /** Cuts the phone off from Codex; Antigravity's sessions end theirs one by one. */
  async remoteOff() {
    await this.hub?.disable();
  }

  /** A code that connects the ChatGPT app with this computer. */
  pairCodex(): Promise<{ code: string; expiresAt: string }> {
    if (!this.hub?.active) return Promise.reject(new Error(tr().core.remote.codexNotConnected));
    return this.hub.pair();
  }

  private remoteFor(agent: ProviderId, cwd: string): RemoteAccess | undefined {
    const { guard } = this;
    if (!guard) return undefined;
    const drop = (session: AgentSession) => {
      for (const [id, s] of this.live) if (s === session) this.live.delete(id);
    };
    return {
      register: (id, session) => {
        drop(session);
        this.live.set(id, session);
      },
      unregister: drop,
      ...(agent === "codex" ? { hub: this.codexHub() } : { agy: (o) => new AgyRemote({ ...o, guard, history: () => this.history(agent, o.conversationId, cwd) }) }),
    };
  }

  /** FORGE's check in front of every call of one session's program. */
  private hookOf(agent: ProviderId, program: string, session: AgentSession): SessionHook {
    const guard = this.guard!;
    const hook = PROGRAM_HOOKS[agent];
    const key = randomUUID();
    const shell = this.service.platform === "win32" ? "PowerShell" : "Bash";
    const unlisten = guard.listen(agent, key, async (event) => {
      for (const { id, ...call } of hook.calls(event, shell)) {
        const refusal = await session.guard(call, id);
        if (refusal) return refusal;
      }
      return null;
    });
    return {
      env: { [GUARD_KEY]: key },
      args: async () => {
        await guard.start();
        return hook.args({ guard, key, program, home: this.service.home, env: this.service.env() });
      },
      release: () => {
        unlisten();
        void hook.release?.({ guard, key }).catch(() => {});
      },
    };
  }

  private readonly mcp = new ForgeMcpServer();
  private readonly commandCache = new Map<string, { at: number; value: Promise<SlashCommand[]> }>();
  /** set once sessions and git are there (session-service.ts) */
  snapshots: TurnSnapshots | null = null;

  private async access(agent: ProviderId, cwd: string): Promise<ProgramAccess> {
    return { program: await this.service.ready(agent), cwd, env: this.service.env() };
  }

  /** A copy of the conversation up to the message (null: all of it); null when the program cannot make one. */
  async fork(agent: ProviderId, id: string, cwd: string, before: string | null): Promise<string | null> {
    try {
      return (await CONVERSATIONS[agent].fork(await this.access(agent, cwd), id, before)) || null;
    } catch {
      return null;
    }
  }

  /** Removes a conversation from the program's own list as well. */
  async deleteConversation(agent: ProviderId, id: string, cwd: string) {
    await CONVERSATIONS[agent].delete(await this.access(agent, cwd), id);
  }

  /** The mark in the program's own list, where it has one. */
  async archiveConversation(agent: ProviderId, id: string, cwd: string, archived: boolean) {
    if (CONVERSATIONS[agent].archive) await CONVERSATIONS[agent].archive(await this.access(agent, cwd), id, archived);
  }

  async renameConversation(agent: ProviderId, id: string, cwd: string, title: string) {
    if (CONVERSATIONS[agent].rename) await CONVERSATIONS[agent].rename(await this.access(agent, cwd), id, title);
  }

  async history(agent: ProviderId, id: string, cwd: string): Promise<SessionEventBody[]> {
    return CONVERSATIONS[agent].history(await this.access(agent, cwd), id);
  }

  /** Conversations of this folder from the terminal, of the providers in use. */
  async external(cwd: string): Promise<ExternalSession[]> {
    const lists = this.service.offered().map(async (agent) => CONVERSATIONS[agent].list(await this.access(agent, cwd)).catch(() => []));
    return (await Promise.allSettled(lists)).flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  }

  /** What the program offers with "/" in this folder. */
  commands(agent: ProviderId, cwd: string): Promise<SlashCommand[]> {
    const key = `${agent}:${cwd}`;
    const hit = this.commandCache.get(key);
    if (hit && Date.now() - hit.at < COMMANDS_MAX_AGE_MS) return hit.value;
    const value = this.access(agent, cwd).then((a) => CONVERSATIONS[agent].commands(a));
    this.commandCache.set(key, { at: Date.now(), value });
    value.catch(() => this.commandCache.delete(key));
    return value;
  }

  extensionsChanged() {
    this.commandCache.clear();
  }

  /** The provider's plan in the form FORGE has for Claude's. */
  async planUsage(agent: ProviderId, refresh: boolean): Promise<PlanUsage> {
    const u = await this.service.usageFor(agent, refresh);
    return { available: !u.error && u.windows.length > 0, subscriptionType: u.plan, windows: u.windows, fetchedAt: u.fetchedAt, error: u.error };
  }

  rewind(sessionId: string, uuid: string, cwd: string, dryRun: boolean): Promise<RewindResult> {
    if (!this.snapshots) return Promise.reject(new Error("no snapshots"));
    return this.snapshots.rewind(sessionId, uuid, cwd, dryRun);
  }

  shutdown() {
    this.hub?.close();
    this.guard?.close();
    this.mcp.close();
  }

  /** The program, or an error that says what is missing (switched off, not installed, not signed in). */
  ready(agent: ProviderId): Promise<string> {
    return this.service.ready(agent);
  }

  env() {
    return this.service.env();
  }

  startSession(agent: ProviderId, ids: AgentSessionIds, o: StartOptions, sink: SessionSink): RuntimeSession {
    const snapshots = this.snapshots;
    const { sessionId, projectId } = ids;
    const remote = this.remoteFor(agent, o.cwd);
    return new AgentSession(
      {
        agent,
        platform: this.service.platform,
        home: this.service.home,
        driver: this.drivers[agent],
        subagentEffort: this.service.settings(agent).subagentEffort ?? null,
        mcp: this.mcp,
        ...(remote ? { remote } : {}),
        ...(this.guard ? { hook: (session: AgentSession) => this.hookOf(agent, o.claudePath, session) } : {}),
        ...(this.images ? { keepImages: (id, images) => this.images!.keep(sessionId, id, images) } : {}),
        history: ids.history,
        worked: () => this.service.noteWork(agent),
        ...(snapshots ? { snapshots: { begin: (uuid) => snapshots.begin(sessionId, uuid, o.cwd), end: (uuid) => snapshots.end(sessionId, uuid, o.cwd) } } : {}),
        discard: (conversations) => {
          for (const id of conversations) void this.deleteConversation(agent, id, o.cwd).catch(() => {});
        },
        image: (i) => this.runs.adoptImage({ provider: agent, sessionId, projectId, ...i }),
      },
      o,
      sink,
    );
  }
}
