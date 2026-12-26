import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { AgentId, Diagnostics } from "@forge/protocol";
import type * as RpcModuleNs from "@/lib/rpc";

const callMock = vi.fn();
vi.mock("@/lib/rpc", async (orig) => ({
  ...(await orig<typeof RpcModuleNs>()),
  rpc: { call: (...a: unknown[]) => callMock(...a), subscribe: () => () => {} },
}));

const { DiagnosticsPage } = await import("./pages/DiagnosticsPage");

const tool = (version: string | null) => ({ found: version !== null, bundled: false, version, path: version && "/bin/x", error: null });
const agent = (id: AgentId, version: string | null, signIn: Partial<Diagnostics["agents"][number]["signIn"]>, more: Partial<Diagnostics["agents"][number]> = {}): Diagnostics["agents"][number] => ({
  agent: id,
  enabled: true,
  check: tool(version),
  signIn: { loggedIn: true, method: "account", plan: null, error: null, ...signIn },
  keysStripped: [],
  capabilities: [{ key: "sessionStart", label: "Session starten", state: "supported", note: `über ${id}` }],
  ...more,
});

let agents: Diagnostics["agents"];
let plans: unknown[];

beforeEach(() => {
  agents = [agent("claude", "2.1.355", { plan: "Ultra" }), agent("antigravity", "1.6.4", { loggedIn: false, method: null }), agent("codex", "0.180.0", { plan: "Plus" }, { keysStripped: ["OPENAI_API_KEY"] })];
  plans = [];
  callMock.mockReset();
  callMock.mockImplementation(async (method: string) => {
    if (method === "system.diagnostics") return { platform: "Windows", nodeVersion: "v24", dataDir: "D:/forge", git: tool("git 2"), gh: { ...tool("gh 2"), authenticated: true }, python: tool("Python 3"), agents };
    if (method === "settings.get") return { claudeEnabled: true, defaultAgent: "codex", providers: { codex: { enabled: true }, antigravity: { enabled: true } } };
    if (method.startsWith("providers.usage")) return plans;
    return [];
  });
});
afterEach(cleanup);

const view = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <DiagnosticsPage />
    </QueryClientProvider>,
  );
const card = (name: string) => screen.findByRole("group", { name });

describe("DiagnosticsPage", () => {
  it("shows program, sign-in with account and plan, and API keys for every provider alike", async () => {
    view();
    const claude = within(await card("Claude Code"));
    const codex = within(await card("Codex"));
    const antigravity = within(await card("Antigravity"));
    for (const c of [claude, codex, antigravity]) for (const label of ["Programm", "Anmeldung", "API-Keys"]) expect(c.getByText(label)).toBeTruthy();
    expect(claude.getByText("Claude-Konto, Ultra Abo")).toBeTruthy();
    expect(claude.getByText("keine gesetzt")).toBeTruthy();
    expect(codex.getByText("ChatGPT-Konto, Plus Abo")).toBeTruthy();
    expect(codex.getByText("OPENAI_API_KEY gesetzt, wird nicht verwendet")).toBeTruthy();
    expect(antigravity.getByText("nicht angemeldet")).toBeTruthy();
    // The abilities start with whoever leads.
    expect(screen.getByText("über codex")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Claude Code" }));
    expect(screen.getByText("über claude")).toBeTruthy();
  });

  it("takes a plan from a newer reading, names an API key and what is switched off", async () => {
    agents = [agent("claude", null, { loggedIn: null, method: null }, { enabled: false }), agent("codex", "0.180.0", { method: "apiKey" }), agent("antigravity", "1.6.4", {})];
    plans = [{ provider: "antigravity", plan: "Pro", account: null, windows: [], fetchedAt: "2026-12-26T10:00:00Z", error: null }];
    view();
    const claude = within(await card("Claude Code"));
    expect(claude.getByText("ausgeschaltet")).toBeTruthy();
    expect(claude.getByText("nicht gefunden")).toBeTruthy();
    expect(claude.getByText("nicht geprüft")).toBeTruthy();
    expect(within(await card("Codex")).getByText("API-Key")).toBeTruthy();
    expect(await within(await card("Antigravity")).findByText("Google-Konto, Pro Abo")).toBeTruthy();
  });

  it("reads plans and programs again on request", async () => {
    view();
    await card("Codex");
    fireEvent.click(screen.getByRole("button", { name: "Neu prüfen" }));
    await waitFor(() => expect(callMock).toHaveBeenCalledWith("system.diagnostics", { refresh: true }));
    expect(callMock).toHaveBeenCalledWith("providers.usage", { refresh: true });
  });
});
