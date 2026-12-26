import path from "node:path";
import { describe, expect, it } from "vitest";
import { AGENT_FEATURES, AGENT_IDS, PROVIDER_IDS } from "@forge/protocol";
import type { DriverHost, DriverOptions } from "../src/agents/driver.js";
import { agentCapabilities } from "../src/agents/capabilities.js";
import { signInOf } from "../src/claude/diagnostics.js";
import { CannotGoBack, CONVERSATIONS } from "../src/agents/conversations.js";
import { DRIVERS } from "../src/agents/index.js";
import { PROGRAM_HOOKS } from "../src/agents/program-hooks.js";
import { providerConfigs } from "../src/config/providers/index.js";
import { ProviderService } from "../src/providers/provider-service.js";

const nowhere = path.join(import.meta.dirname, "gibt-es-nicht");
const options: DriverOptions = { program: process.execPath, cwd: import.meta.dirname, env: {}, home: nowhere, platform: process.platform, model: null, effort: null, subagentEffort: null, mode: "default", fast: false, resume: null, hookArgs: () => new Promise(() => {}) };
const host = new Proxy({}, { get: () => () => {} }) as DriverHost;

/**
 * Interface, phone and sidecar believe AGENT_FEATURES. These hold the table to what the code can do, for every
 * provider there is: a feature switched on without its method would only show when somebody clicks it.
 */
describe.each(PROVIDER_IDS)("what AGENT_FEATURES says about %s", (id) => {
  const f = AGENT_FEATURES[id];
  const driver = DRIVERS[id](options, host);

  it("is what its driver has", async () => {
    expect(!!driver.stopTask && !!driver.taskOutput).toBe(f.backgroundCommands);
    expect(await driver.setFast(true)).toBe(f.fastMode);
    expect(!!driver.rename).toBe(f.conversationTitles);
    driver.kill();
  });

  it("is what its stored conversations allow", async () => {
    const talk = CONVERSATIONS[id];
    expect(!!talk.rename && !!talk.archive).toBe(f.conversationTitles);
    const refused = await talk.fork({ program: nowhere, cwd: import.meta.dirname, env: {} }, "x", "y").catch((e: unknown) => e);
    expect(refused instanceof CannotGoBack).toBe(!f.forkAtMessage);
  });

  it("is what its configuration and the diagnostics say", () => {
    const service = new ProviderService({ settings: () => Object.fromEntries(PROVIDER_IDS.map((p) => [p, { enabled: true, path: null, model: null }])) as never, saveSettings: () => {}, emit: () => {}, home: nowhere });
    expect(!!providerConfigs(service)[id].mcpLogin).toBe(f.mcpLogin);
    const state = Object.fromEntries(agentCapabilities(id).map((c) => [c.key, c.state]));
    expect(state).toMatchObject({ sessionSend: f.messagesWhileWorking ? "supported" : "partial", fork: f.forkAtMessage ? "supported" : "partial", background: f.backgroundCommands ? "supported" : "unavailable", fastMode: f.fastMode ? "supported" : "unavailable" });
    expect(agentCapabilities(id).filter((c) => !c.note)).toEqual([]);
  });

  it("comes with FORGE's check in front of every call", () => {
    expect(PROGRAM_HOOKS[id].args).toBeTypeOf("function");
  });
});

describe("the diagnostics", () => {
  it("list the same abilities for every program, each with a note", () => {
    const keysOf = (id: (typeof AGENT_IDS)[number]) => agentCapabilities(id).map((c) => c.key);
    for (const id of AGENT_IDS) {
      expect(keysOf(id)).toEqual(keysOf("claude"));
      expect(agentCapabilities(id).filter((c) => !c.note || !c.label)).toEqual([]);
      expect(agentCapabilities(id).at(-1)!.label).toContain(AGENT_FEATURES[id].remote.app);
    }
  });

  it("tell the sign-in of Claude Code like that of the others", () => {
    const auth = { checked: true, loggedIn: true, authMethod: "claude.ai", subscriptionType: "max", rateLimitTier: "default_claude_max_20x", apiProvider: null, error: null };
    expect(signInOf(auth)).toEqual({ loggedIn: true, method: "account", plan: "Ultra", error: null });
    expect(signInOf({ ...auth, authMethod: "api_key", subscriptionType: null })).toMatchObject({ method: "apiKey", plan: null });
    expect(signInOf({ ...auth, loggedIn: false })).toEqual({ loggedIn: false, method: null, plan: null, error: null });
    expect(signInOf({ ...auth, checked: false, loggedIn: false }).loggedIn).toBeNull();
  });
});
