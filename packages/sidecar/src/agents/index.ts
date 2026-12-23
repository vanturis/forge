import type { ExternalSession, PlanUsage, ProviderId, RewindResult, SessionEventBody, SlashCommand } from "@forge/protocol";
import type { RuntimeSession, SessionSink, StartOptions } from "../claude/runtime.js";
import type { ProviderRuns } from "../providers/provider-runs.js";
import type { ProviderService } from "../providers/provider-service.js";
import { AcpDriver } from "./acp-driver.js";
import { AgentSession, type AgentSessionDeps } from "./agent-session.js";
import { CodexDriver } from "./codex-driver.js";
import { CONVERSATIONS, type ProgramAccess } from "./conversations.js";
import { ForgeMcpServer } from "./forge-mcp-server.js";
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
  ) {}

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
    return new AgentSession(
      {
        agent,
        platform: this.service.platform,
        home: this.service.home,
        driver: this.drivers[agent],
        subagentEffort: this.service.settings(agent).subagentEffort ?? null,
        mcp: this.mcp,
        ...(this.images ? { keepImages: (id, images) => this.images!.keep(sessionId, id, images) } : {}),
        history: ids.history,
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
