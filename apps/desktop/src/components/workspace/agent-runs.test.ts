import { describe, expect, it } from "vitest";
import type { Session, SessionEvent, SessionEventBody } from "@forge/protocol";
import { agentRuns, pickStage, sortRuns, type AgentRun } from "./agent-runs";

const T0 = Date.parse("2026-12-25T10:00:00Z");
let seq = 0;
const ev = (s: number, body: Record<string, unknown>) => ({ seq: ++seq, ts: new Date(T0 + s * 1000).toISOString(), body: body as unknown as SessionEventBody }) as SessionEvent;
const start = (s: number, id: string) => ev(s, { type: "tool.use", toolUseId: id, name: "Agent", input: { description: `Agent ${id}` }, parentToolUseId: null });
const step = (s: number, id: string) => ev(s, { type: "tool.use", toolUseId: `${id}-${s}`, name: "Read", input: { file_path: "a.ts" }, parentToolUseId: id });
const end = (s: number, id: string, text = "ok", isError = false) => ev(s, { type: "tool.result", toolUseId: id, isError, content: { text, truncated: false } });
const live = { live: true, subagents: [], background: [] } as unknown as Session;
const run = (id: string, lastAt: number, state: AgentRun["state"] = "running"): AgentRun => ({ toolUseId: id, title: id, type: null, state, startedAt: 0, lastAt, calls: 0, lastUse: null, summary: null });

describe("agentRuns", () => {
  it("knows state, steps and the last sign of life of each subagent", () => {
    const runs = agentRuns([start(0, "a"), start(1, "b"), step(2, "a"), step(5, "a"), end(6, "b", "kaputt", true)], live, T0 + 10_000);
    expect(runs.map((r) => [r.toolUseId, r.state, r.calls, r.lastAt - T0])).toEqual([["a", "running", 2, 5000], ["b", "failed", 0, 6000]]);
    expect(runs[0]!.lastUse?.name).toBe("Read");
  });

  it("does not take the launch notice of a background subagent for its end", () => {
    const events = [start(0, "a"), end(1, "a", "Async agent launched successfully.")];
    expect(agentRuns(events, live, T0)[0]!.state).toBe("running");
    const done = ev(9, { type: "background.task", taskId: "t", description: "", state: "completed", summary: "fertig", toolUseId: "a" });
    expect(agentRuns([...events, done], live, T0)[0]!.state).toBe("done");
  });

  it("shows running subagents whose start is not loaded, and none as running once the session ended", () => {
    const s = { live: true, background: [], subagents: [{ taskId: "k", toolUseId: "x", description: "Alt", agentType: null, summary: "liest", lastTool: null, toolUses: 3, startedAt: new Date(T0).toISOString() }] } as unknown as Session;
    expect(agentRuns([], s, T0)[0]).toMatchObject({ toolUseId: "x", title: "Alt", calls: 3, summary: "liest", state: "running" });
    expect(agentRuns([start(0, "a")], { ...s, live: false } as Session, T0)[0]!.state).toBe("stopped");
  });
});

describe("agent panel", () => {
  it("sorts working ones first, the latest change on top", () => {
    expect(sortRuns([run("a", 1), run("b", 9, "done"), run("c", 5)]).map((r) => r.toolUseId)).toEqual(["c", "a", "b"]);
  });

  it("keeps who works in place and replaces only finished or quiet ones", () => {
    const now = 100_000;
    const runs = [run("a", now - 1000), run("b", now - 60_000), run("c", now, "done"), run("d", now), run("e", now - 500)];
    expect(pickStage(["a", "b", "c"], runs, now, 3)).toEqual(["a", "d", "e"]);
    // Nobody busier is waiting: a quiet one stays.
    expect(pickStage(["b"], [run("b", 0), run("x", 0)], now, 1)).toEqual(["b"]);
    // All done: the last ones stay readable.
    expect(pickStage([], [run("a", 1, "done"), run("b", 2, "done")], now, 4)).toEqual(["b", "a"]);
  });
});
