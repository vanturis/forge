import { afterEach, describe, expect, it, vi } from "vitest";
import type { Session, Settings } from "@forge/protocol";
import type * as RpcModuleNs from "@/lib/rpc";

const callMock = vi.fn<(method: string, params: unknown) => Promise<unknown>>();
vi.mock("@/lib/rpc", async (orig) => ({ ...(await orig<typeof RpcModuleNs>()), rpc: { call: callMock, subscribe: () => () => {} } }));

const { keys, queryClient } = await import("@/lib/queries");
const { otherAgents, switchAgent } = await import("./session-agent");

const session = { id: "s1", agent: "codex", model: "gpt-x", effort: "high", status: "idle", archived: false, background: [] } as unknown as Session;

afterEach(() => {
  queryClient.clear();
  callMock.mockReset();
});

describe("another provider goes on with a session", () => {
  it("offers who else is switched on, and nobody while the session works", () => {
    const settings = { providers: { codex: { enabled: true }, antigravity: { enabled: false } } } as unknown as Settings;
    expect(otherAgents(session, settings)).toEqual(["claude"]);
    expect(otherAgents({ ...session, agent: undefined }, settings)).toEqual(["codex"]);
    expect(otherAgents({ ...session, status: "running" }, settings)).toEqual([]);
    expect(otherAgents({ ...session, archived: true }, settings)).toEqual([]);
  });

  it("shows the new one at once and goes back when it cannot take over", async () => {
    const shown = () => queryClient.getQueryData<Session>(keys.session("s1"))!;
    queryClient.setQueryData(keys.session("s1"), session);
    let fail!: (e: Error) => void;
    callMock.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
    const done = switchAgent("s1", "claude", "opus");
    expect(callMock).toHaveBeenCalledWith("sessions.setAgent", { sessionId: "s1", agent: "claude", model: "opus" });
    expect(shown()).toMatchObject({ model: "opus", effort: null });
    expect(shown().agent).toBeUndefined();
    fail(new Error("nicht angemeldet"));
    await done;
    expect(shown()).toEqual(session);
  });
});
