import { beforeEach, describe, expect, it, vi } from "vitest";
import type { HookCallback, Options } from "@anthropic-ai/claude-agent-sdk";
import type * as SdkModule from "@anthropic-ai/claude-agent-sdk";
import type { SessionSink } from "../src/claude/runtime.js";

/** No CLI is spawned here: query() is replaced by fakes that never answer unless told to. */
const sdk = vi.hoisted(() => ({
  calls: [] as Array<{ options: Options; q: FakeQuery }>,
  extra: {} as Record<string, unknown>,
  renameSession: vi.fn(async () => {}),
  archiveSession: vi.fn(async () => {}),
  unarchiveSession: vi.fn(async () => {}),
  listSessions: vi.fn(async () => [] as unknown[]),
}));

interface FakeQuery {
  closed: number;
  close(): void;
  [key: string]: unknown;
}

vi.mock("@anthropic-ai/claude-agent-sdk", async (orig) => ({
  HOOK_EVENTS: (await orig<typeof SdkModule>()).HOOK_EVENTS,
  query: ({ options }: { options: Options }) => {
    const never = () => new Promise(() => {});
    const q: FakeQuery = {
      closed: 0,
      close() {
        this.closed++;
      },
      initializationResult: never,
      supportedCommands: never,
      [Symbol.asyncIterator]: () => ({ next: never }),
      ...sdk.extra,
    };
    sdk.calls.push({ options, q });
    return q;
  },
  listSessions: sdk.listSessions,
  deleteSession: vi.fn(),
  renameSession: sdk.renameSession,
  archiveSession: sdk.archiveSession,
  unarchiveSession: sdk.unarchiveSession,
  getSessionMessages: vi.fn(),
  createSdkMcpServer: vi.fn(() => ({})),
  tool: vi.fn(),
}));

const { AgentSdkRuntime, REMOTE_UNAVAILABLE, USAGE_UNAVAILABLE, REPLAY_FLAG, fullWindowSettings, mcpShares, withStderr } = await import("../src/claude/runtime.js");

const opts = { cwd: process.cwd(), env: {}, claudePath: "claude" };
const last = () => sdk.calls.at(-1)!;

beforeEach(() => {
  sdk.calls.length = 0;
  sdk.extra = {};
});

describe("one-shot CLI calls", () => {
  it("abort and close a probe that does not answer in time", async () => {
    const rt = new AgentSdkRuntime({ oneShotTimeoutMs: 30 });
    await expect(rt.probe(opts)).rejects.toThrow(/Claude-Code-Abfrage: Claude Code hat nicht innerhalb von/);
    expect(last().q.closed).toBe(1);
    expect(last().options.abortController?.signal.aborted).toBe(true);
  });

  it("time out completions, slash command lookups and usage the same way", async () => {
    const rt = new AgentSdkRuntime({ oneShotTimeoutMs: 30 });
    await expect(rt.complete("hi", { ...opts, model: "haiku" })).rejects.toThrow(/nicht innerhalb von/);
    expect(last().q.closed).toBe(1);
    await expect(rt.commands(opts)).rejects.toThrow(/Slash-Commands laden/);
    sdk.extra = { usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET: () => new Promise(() => {}) };
    await expect(rt.planUsage(opts)).rejects.toThrow(/Plan-Auslastung/);
    expect(sdk.calls.every((c) => c.q.closed === 1)).toBe(true);
  });

  it("return the answer and close the process when the CLI is quick", async () => {
    sdk.extra = { supportedCommands: async () => [{ name: "review", description: "Code prüfen" }] };
    const rt = new AgentSdkRuntime({ oneShotTimeoutMs: 1_000 });
    await expect(rt.commands(opts)).resolves.toEqual([{ name: "review", description: "Code prüfen", argumentHint: "" }]);
    expect(last().q.closed).toBe(1);
    expect(last().options.abortController?.signal.aborted).toBe(false);
  });

  it("report plan usage as unavailable when the CLI lacks the experimental call", async () => {
    const rt = new AgentSdkRuntime();
    await expect(rt.planUsage(opts)).rejects.toThrow(USAGE_UNAVAILABLE);
    expect(last().q.closed).toBe(1);
  });
});

describe("session hooks", () => {
  const sink = (over: Partial<SessionSink>): SessionSink => ({
    onMessage: () => {},
    onApproval: async () => ({ behavior: "allow", scope: "once" }),
    preToolUse: async () => null,
    onEnd: () => {},
    ...over,
  });
  const start = (s: SessionSink) =>
    new AgentSdkRuntime().startSession({ cwd: process.cwd(), model: null, effort: null, permissionMode: "default", resume: null, disallowedTools: [], env: {}, claudePath: "claude", firstMessage: null }, s);
  const hookOf = () => last().options.hooks!.PreToolUse![0]!.hooks[0] as HookCallback;
  const preToolUse = { hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "ls" }, session_id: "s", transcript_path: "", cwd: "" };

  it("deny the tool call when the policy check throws", async () => {
    start(sink({ preToolUse: () => Promise.reject(new Error("DB gesperrt")) }));
    const out = await hookOf()(preToolUse as never, "t1", { signal: new AbortController().signal });
    expect(out).toMatchObject({ hookSpecificOutput: { permissionDecision: "deny", permissionDecisionReason: expect.stringContaining("guard-error") } });
  });

  it("hand who interrupted a turn to the sink, and register the hook only when the sink wants it", async () => {
    const seen: unknown[] = [];
    start(sink({ onInterrupt: (i) => seen.push(i) }));
    const hook = last().options.hooks!.Interrupt![0]!.hooks[0] as HookCallback;
    const input = { hook_event_name: "Interrupt", source: "session", reason: "stop", session_id: "s", transcript_path: "", cwd: "" };
    expect(await hook(input as never, undefined, { signal: new AbortController().signal })).toEqual({});
    expect(seen).toEqual([{ source: "session", reason: "stop", via: null }]);
    start(sink({}));
    expect(last().options.hooks!.Interrupt).toBeUndefined();
  });

  it("let the call through only when the check passes", async () => {
    start(sink({}));
    expect(await hookOf()(preToolUse as never, "t1", { signal: new AbortController().signal })).toEqual({});
  });

  it("spawns the CLI itself so a hung close can kill the process", async () => {
    const rs = start(sink({}));
    const spawnCli = last().options.spawnClaudeCodeProcess!;
    const child = spawnCli({ command: process.execPath, args: ["-e", "setInterval(() => {}, 1000)"], env: { ...process.env }, signal: new AbortController().signal });
    const exited = new Promise((r) => child.once("exit", r));
    rs.kill();
    await exited;
    expect(child.exitCode !== null || child.signalCode != null).toBe(true);
  });

  it("adds the end of stderr to the SDK's exit error", () => {
    expect(withStderr(new Error("Claude Code process exited with code 1"), "Not logged in · Please run /login\n").message).toBe(
      "Claude Code process exited with code 1\nNot logged in · Please run /login",
    );
    expect(withStderr(new Error("x"), "").message).toBe("x");
    expect(withStderr(new Error("x: boom"), "boom").message).toBe("x: boom");
  });

  it("deny an approval whose handling throws", async () => {
    start(sink({ onApproval: () => Promise.reject(new Error("kaputt")) }));
    const canUseTool = last().options.canUseTool!;
    const r = await canUseTool("Bash", { command: "ls" }, { signal: new AbortController().signal, toolUseID: "t1" } as never);
    expect(r).toMatchObject({ behavior: "deny" });
  });

  it("allows FORGE's own harmless tools without asking, also where the CLI asks despite allowedTools (plan mode)", async () => {
    const asked: string[] = [];
    const tool = (name: string, autoAllow: boolean) => ({ name, description: "", shape: {}, autoAllow, run: async () => "" });
    new AgentSdkRuntime().startSession(
      { cwd: process.cwd(), model: null, effort: null, permissionMode: "plan", resume: null, disallowedTools: [], env: {}, claudePath: "claude", firstMessage: null, tools: [tool("knowledge_read", true), tool("start_agent", false)] },
      sink({ onApproval: async (r) => (asked.push(r.toolName), { behavior: "deny", message: "nein" }) }),
    );
    const { canUseTool, allowedTools } = last().options;
    expect(allowedTools).toEqual(["mcp__forge__knowledge_read"]);
    const call = (name: string) => canUseTool!(name, { id: "x" }, { signal: new AbortController().signal, toolUseID: "t1" } as never);
    expect(await call("mcp__forge__knowledge_read")).toEqual({ behavior: "allow", updatedInput: { id: "x" } });
    expect(await call("mcp__forge__start_agent")).toMatchObject({ behavior: "deny" });
    expect(asked).toEqual(["mcp__forge__start_agent"]);
  });

  it("feature-detects Remote Control instead of crashing on a CLI without it", async () => {
    const rs = start(sink({}));
    await expect(rs.setRemoteControl(true, "FORGE")).rejects.toThrow(REMOTE_UNAVAILABLE);
    sdk.extra = { enableRemoteControl: async () => ({ session_url: "https://claude.ai/code/x" }) };
    const rs2 = start(sink({}));
    await expect(rs2.setRemoteControl(true, "FORGE")).resolves.toBe("https://claude.ai/code/x");
  });

  it("feature-detects title generation and renaming", async () => {
    const rs = start(sink({}));
    await expect(rs.generateTitle("Login bauen")).resolves.toBeNull();
    await expect(rs.rename("Login", "c1")).resolves.toBeUndefined();
    const calls: unknown[][] = [];
    sdk.extra = {
      generateSessionTitle: async (...args: unknown[]) => (calls.push(["generate", ...args]), "Login-Seite bauen"),
      renameSession: async (...args: unknown[]) => void calls.push(["rename", ...args]),
    };
    const rs2 = start(sink({}));
    await expect(rs2.generateTitle("Login bauen")).resolves.toBe("Login-Seite bauen");
    await rs2.rename("Login-Seite bauen", "c1");
    await rs2.rename("Login-Seite bauen", null);
    expect(calls).toEqual([
      ["generate", "Login bauen", { persist: false }],
      ["rename", "Login-Seite bauen", "c1"],
      ["rename", "Login-Seite bauen", undefined],
    ]);
  });

  it("writes a title into the transcript of a session without a process", async () => {
    await new AgentSdkRuntime().renameTranscript("c1", "Login-Seite bauen", "C:/proj");
    expect(sdk.renameSession).toHaveBeenCalledWith("c1", "Login-Seite bauen", { dir: "C:/proj" });
  });

  it("sets and removes the archive mark of a transcript, and passes the mark of terminal sessions on", async () => {
    const rt = new AgentSdkRuntime();
    await rt.archiveTranscript("c1", true, "C:/proj");
    expect(sdk.archiveSession).toHaveBeenCalledWith("c1", { dir: "C:/proj" });
    expect(sdk.unarchiveSession).not.toHaveBeenCalled();
    await rt.archiveTranscript("c1", false, "C:/proj");
    expect(sdk.unarchiveSession).toHaveBeenCalledWith("c1", { dir: "C:/proj" });

    sdk.listSessions.mockResolvedValueOnce([
      { sessionId: "a", summary: "Alt", lastModified: 0, archived: true },
      { sessionId: "b", summary: "Zurück", lastModified: 0, archived: false },
      { sessionId: "c", summary: "Nie", lastModified: 0 },
    ]);
    expect((await rt.listSessions("C:/proj")).map((s) => [s.claudeSessionId, s.archived])).toEqual([["a", true], ["b", undefined], ["c", undefined]]);
  });

  it("asks the CLI to echo user messages for Remote Control", () => {
    start(sink({}));
    expect(last().options.extraArgs).toEqual({ [REPLAY_FLAG]: null });
  });
});

describe("fullWindowSettings", () => {
  it("names canonical models without [1m] and keeps a top-level window for the others", () => {
    expect(fullWindowSettings(["claude-opus-5-5", "claude-sonnet-5-5[1m]", "opus", "claude-opus-5-5"])).toEqual({
      autoCompactWindow: 1_000_000,
      modelSettings: { "claude-opus-5-5": { autoCompactWindow: 1_000_000 }, "claude-sonnet-5-5": { autoCompactWindow: 1_000_000 } },
    });
    expect(fullWindowSettings([])).toEqual({ autoCompactWindow: 1_000_000 });
  });

  it("goes into the session's settings only when asked for", () => {
    const base = { cwd: process.cwd(), model: null, effort: null, permissionMode: "default" as const, resume: null, disallowedTools: [], env: {}, claudePath: "claude", firstMessage: null };
    const s = { onMessage: () => {}, onApproval: async () => ({ behavior: "allow" as const, scope: "once" as const }), preToolUse: async () => null, onEnd: () => {} };
    new AgentSdkRuntime().startSession({ ...base, fullContextWindow: { models: ["claude-fable-5-2"] } }, s);
    expect(last().options.settings).toEqual({ autoCompactWindow: 1_000_000, modelSettings: { "claude-fable-5-2": { autoCompactWindow: 1_000_000 } } });
    new AgentSdkRuntime().startSession({ ...base, autoMemory: false }, s);
    expect(last().options.settings).toEqual({ autoMemoryEnabled: false });
    new AgentSdkRuntime().startSession(base, s);
    expect(last().options.settings).toBeUndefined();
  });
});

describe("mcpShares", () => {
  it("adds tools and instructions per server, leaves out unloaded tools, largest first", () => {
    expect(
      mcpShares(
        [
          { serverName: "a", tokens: 10 },
          { serverName: "b", tokens: 500 },
          { serverName: "a", tokens: 20, isLoaded: true },
          { serverName: "c", tokens: 900, isLoaded: false },
        ],
        [{ serverName: "a", tokens: 5 }],
      ),
    ).toEqual([
      { name: "b", tokens: 500 },
      { name: "a", tokens: 35 },
    ]);
  });

  it("joins a server's tools and instructions under the name the user knows", () => {
    expect(mcpShares([{ serverName: "claude_ai_Docs", tokens: 10 }], [{ serverName: "claude.ai Docs", tokens: 5 }])).toEqual([{ name: "claude.ai Docs", tokens: 15 }]);
  });
});

describe("settings given to a session", () => {
  const start = (extra: Record<string, unknown>) => {
    const sink = { onMessage() {}, onApproval: async () => ({ behavior: "deny", message: "" }), preToolUse: async () => null, onEnd() {} } as unknown as SessionSink;
    new AgentSdkRuntime({ readDirs: ["/uploads"] }).startSession({ cwd: process.cwd(), model: null, effort: null, permissionMode: "default", resume: null, disallowedTools: [], env: {}, claudePath: "claude", ...extra } as never, sink);
    return last().options as { settings?: unknown; additionalDirectories?: string[]; onElicitation?: unknown };
  };

  it("adds nothing by default", () => {
    const o = start({ idleCompaction: true });
    expect(o.settings).toBeUndefined();
    expect(o.additionalDirectories).toEqual(["/uploads"]);
    expect(o.onElicitation).toBeUndefined();
  });

  it("turns off idle compaction and confines the file tools on request", () => {
    const o = start({ idleCompaction: false, confineFiles: { allow: ["/plans"] } });
    expect(o.settings).toEqual({ idleCompaction: false, permissions: { blockWritesOutsideWorkingDirectories: true, blockReadsOutsideWorkingDirectories: true } });
    expect(o.additionalDirectories).toEqual(["/uploads", "/plans"]);
  });
});
