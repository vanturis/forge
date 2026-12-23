import type { ProviderId } from "@forge/protocol";
import type { RuntimeSession, SessionSink, StartOptions } from "../claude/runtime.js";
import type { ProviderRuns } from "../providers/provider-runs.js";
import type { ProviderService } from "../providers/provider-service.js";
import { AcpDriver } from "./acp-driver.js";
import { AgentSession, type AgentSessionDeps } from "./agent-session.js";
import { CodexDriver } from "./codex-driver.js";

/** How each provider is talked to. Another one that speaks ACP is one line here and an adapter in providers/. */
export const DRIVERS: Record<ProviderId, AgentSessionDeps["driver"]> = {
  codex: (o, host) => new CodexDriver(o, host),
  antigravity: (o, host) => new AcpDriver(["acp"], o, host),
};

/** Starts sessions led by another provider's program. */
export class AgentRuntime {
  constructor(
    private readonly service: ProviderService,
    private readonly runs: Pick<ProviderRuns, "adoptImage">,
    private readonly drivers = DRIVERS,
  ) {}

  /** The program, or an error that says what is missing (switched off, not installed, not signed in). */
  ready(agent: ProviderId): Promise<string> {
    return this.service.ready(agent);
  }

  env() {
    return this.service.env();
  }

  startSession(agent: ProviderId, ids: { sessionId: string; projectId: string }, o: StartOptions, sink: SessionSink): RuntimeSession {
    return new AgentSession(
      {
        agent,
        platform: this.service.platform,
        home: this.service.home,
        driver: this.drivers[agent],
        subagentEffort: this.service.settings(agent).subagentEffort ?? null,
        image: (i) => this.runs.adoptImage({ provider: agent, ...ids, ...i }),
      },
      o,
      sink,
    );
  }
}
