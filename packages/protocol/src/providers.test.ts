import { describe, expect, it } from "vitest";
import { enabledAgents, leadAgent } from "./providers.js";

const providers = (codex: boolean, antigravity = false) => ({ codex: { enabled: codex }, antigravity: { enabled: antigravity } });

describe("who is switched on", () => {
  it("treats Claude Code like the others", () => {
    expect(enabledAgents({ claudeEnabled: true, providers: providers(true) })).toEqual(["claude", "codex"]);
    expect(enabledAgents({ claudeEnabled: false, providers: providers(true, true) })).toEqual(["antigravity", "codex"]);
  });

  it("counts settings from before the switch as on, and is never empty", () => {
    expect(enabledAgents(undefined)).toEqual(["claude"]);
    expect(enabledAgents({ providers: providers(false) })).toEqual(["claude"]);
    expect(enabledAgents({ claudeEnabled: false, providers: providers(false) })).toEqual(["claude"]);
  });

  it("lets the chosen one lead only while it is switched on", () => {
    expect(leadAgent({ claudeEnabled: true, defaultAgent: "codex", providers: providers(true) })).toBe("codex");
    expect(leadAgent({ claudeEnabled: true, defaultAgent: "codex", providers: providers(false) })).toBe("claude");
    expect(leadAgent({ claudeEnabled: false, defaultAgent: "claude", providers: providers(true) })).toBe("codex");
  });
});
