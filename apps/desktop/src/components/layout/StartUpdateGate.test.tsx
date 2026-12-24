import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AGENT_IDS, AGENT_NAMES, type AgentId, type StartUpdate, type StartUpdateItem } from "@forge/protocol";
import type * as RpcModuleNs from "@/lib/rpc";

const callMock = vi.fn();
vi.mock("@/lib/rpc", async (orig) => ({ ...(await orig<typeof RpcModuleNs>()), rpc: { call: (...a: unknown[]) => callMock(...a), subscribe: () => () => {} } }));

const { StartUpdateGate } = await import("./StartUpdateGate");
const { keys } = await import("@/lib/queries");

const item = (agent: AgentId, patch: Partial<StartUpdateItem> = {}): StartUpdateItem => ({ agent, phase: "current", installed: "1.0.0", previous: null, latest: null, message: null, line: null, required: true, ...patch });
const state = (phase: StartUpdate["phase"], first: Partial<StartUpdateItem> = {}, skippable = false): StartUpdate => ({ phase, skippable, items: AGENT_IDS.map((id, i) => item(id, i ? {} : first)) });

let atStart: StartUpdate | Error;
let resolveResult: (action: string) => StartUpdate;
let qc: QueryClient;

function setup() {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <StartUpdateGate starting={<div>FORGE startet</div>}>
        <div>Die App</div>
      </StartUpdateGate>
    </QueryClientProvider>,
  );
}
// The query client tells its listeners a moment later.
const change = (s: StartUpdate) =>
  act(async () => {
    qc.setQueryData(keys.startUpdate, s);
    await new Promise((r) => setTimeout(r, 5));
  });
const resolved = () => callMock.mock.calls.filter(([m]) => m === "startUpdate.resolve").map(([, p]) => (p as { action: string }).action);
const row = (agent: AgentId) => within(screen.getByText(AGENT_NAMES[agent]).closest("li")!);
const opened = () => screen.findByText("Die App", undefined, { timeout: 3_000 });

beforeEach(() => {
  callMock.mockReset();
  resolveResult = (action) => (action === "retry" ? state("running", { phase: "updating" }) : state("done", { phase: "skipped" }));
  callMock.mockImplementation(async (method: string, params: { action: string }) => {
    if (method === "startUpdate.state") {
      if (atStart instanceof Error) throw atStart;
      return atStart;
    }
    if (method === "startUpdate.resolve") return resolveResult(params.action);
    throw new Error(`${method} ist im Test nicht vorgesehen`);
  });
});
afterEach(cleanup);

describe("StartUpdateGate", () => {
  it.each(["idle", "done"] as const)("opens the app at once when the updates are %s before the window is there", async (phase) => {
    atStart = phase === "idle" ? { phase, items: [], skippable: false } : state(phase);
    setup();
    await waitFor(() => expect(screen.queryByText("FORGE startet")).toBeNull());
    expect(screen.getByText("Die App")).toBeTruthy();
  });

  it("lists every program from the start and says what came of each, before the app opens", async () => {
    atStart = { ...state("running", { phase: "checking" }), items: AGENT_IDS.map((id) => item(id, { phase: "checking", installed: null })) };
    setup();
    expect(await screen.findByText("KI-Programme werden aktualisiert")).toBeTruthy();
    for (const id of AGENT_IDS) expect(row(id).getByText("Wird geprüft")).toBeTruthy();

    await change(state("running", { phase: "updating", latest: "1.1.0", line: "Downloading 1.1.0" }));
    expect(row("claude").getByText("Wird aktualisiert")).toBeTruthy();
    expect(row("claude").getByLabelText("Von Version 1.0.0 auf 1.1.0")).toBeTruthy();
    expect(row("claude").getByText("Downloading 1.1.0")).toBeTruthy();
    expect(row(AGENT_IDS[1]!).getByText("Aktuell")).toBeTruthy();
    // No way around it while the updates are on time.
    expect(screen.queryByRole("button")).toBeNull();

    await change(state("done", { phase: "updated", previous: "1.0.0", installed: "1.1.0" }));
    expect(screen.getByText("Alle KI-Programme sind aktuell")).toBeTruthy();
    expect(row("claude").getByText("Aktualisiert")).toBeTruthy();
    expect(screen.queryByText("Die App")).toBeNull();
    expect(await opened()).toBeTruthy();
  });

  it("does not claim that all is current when one could not be checked", async () => {
    atStart = state("running", { phase: "checking" });
    setup();
    await screen.findByText("KI-Programme werden aktualisiert");
    await change(state("done", { phase: "unknown" }));
    expect(screen.getByText("Updates abgeschlossen")).toBeTruthy();
    expect(row("claude").getByText("Nicht geprüft")).toBeTruthy();
    expect(await opened()).toBeTruthy();
  });

  it("offers to go on without a hanging update", async () => {
    atStart = state("running", { phase: "updating" }, true);
    setup();
    fireEvent.click(await screen.findByRole("button", { name: "Ohne Update weiter" }));
    expect(await screen.findByText("Die App")).toBeTruthy();
    expect(resolved()).toEqual(["skip"]);
  });

  it("names the reason of a failed update and lets the user retry or go on", async () => {
    atStart = state("failed", { phase: "failed", message: "Kein Platz auf dem Datenträger." });
    setup();
    expect(await screen.findByText("Ein Update ist fehlgeschlagen")).toBeTruthy();
    expect(row("claude").getByText("Kein Platz auf dem Datenträger.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Erneut versuchen" }));
    expect(await screen.findByText("KI-Programme werden aktualisiert")).toBeTruthy();
    await change(state("failed", { phase: "failed", message: "Wieder nichts." }));
    fireEvent.click(screen.getByRole("button", { name: "Ohne Update weiter" }));
    expect(await screen.findByText("Die App")).toBeTruthy();
    expect(resolved()).toEqual(["retry", "skip"]);
  });

  it("never stays locked when the sidecar does not answer", async () => {
    atStart = new Error("keine Antwort");
    setup();
    expect(await screen.findByText("Die App")).toBeTruthy();
    cleanup();
    atStart = state("failed", { phase: "failed", message: "kaputt" });
    resolveResult = () => {
      throw new Error("keine Antwort");
    };
    setup();
    fireEvent.click(await screen.findByRole("button", { name: "Ohne Update weiter" }));
    expect(await screen.findByText("Die App")).toBeTruthy();
  });

  it("says why a retry could not start and keeps the way out", async () => {
    atStart = state("failed", { phase: "failed", message: "kaputt" });
    resolveResult = () => {
      throw new Error("Es läuft bereits ein Einrichtungsschritt.");
    };
    setup();
    fireEvent.click(await screen.findByRole("button", { name: "Erneut versuchen" }));
    expect(await screen.findByText(/Es läuft bereits ein Einrichtungsschritt/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ohne Update weiter" })).toBeTruthy();
  });
});
