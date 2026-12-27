import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PermissionMode, ProviderId, SessionEvent, SessionEventBody } from "@forge/protocol";
import { AcpDriver } from "../src/agents/acp-driver.js";
import { readsOnly } from "../src/agents/read-only.js";
import { AgentSession, type AgentSessionDeps } from "../src/agents/agent-session.js";
import { codexAccess, codexChanges, CodexDriver } from "../src/agents/codex-driver.js";
import { diffSides } from "../src/agents/diff.js";
import { Normalizer } from "../src/claude/normalize.js";
import { tokenMeters } from "../src/claude/token-meter.js";
import type { ApprovalDecision, ApprovalRequest, OutgoingMessage, SessionTool, StartOptions } from "../src/claude/runtime.js";
import { describeTool, ForgeMcpServer } from "../src/agents/forge-mcp-server.js";
import { replayText } from "../src/agents/history.js";
import { TurnSnapshots } from "../src/agents/snapshots.js";
import { ToolImageStore } from "../src/agents/tool-images.js";
import { GitEngine } from "../src/git/git.js";
import { Db } from "../src/persistence/db.js";
import { z } from "zod";
import { antigravityModels } from "../src/providers/antigravity.js";
import { tempDir } from "./helpers.js";

const FAKE = path.join(import.meta.dirname, "fixtures", "agents", "fake-agent.mjs");
const message = (text: string): OutgoingMessage => ({ text, blocks: [], uuid: text });

describe("sessions another provider leads", () => {
  let tmp: ReturnType<typeof tempDir>;
  let log: string;
  let events: SessionEventBody[];
  let raw: Array<Record<string, unknown>>;
  let asked: ApprovalRequest[];
  let decision: ApprovalDecision;
  let blocked: string | null;
  let ended: Array<Error | null>;
  let kept: Array<[string, number]>;
  let replay: string | null;
  let session: AgentSession | null;

  beforeEach(() => {
    tmp = tempDir("forge-agents-");
    mkdirSync(tmp.dir, { recursive: true });
    log = path.join(tmp.dir, "log.jsonl");
    events = [];
    raw = [];
    asked = [];
    decision = { behavior: "allow", scope: "once" };
    blocked = null;
    ended = [];
    kept = [];
    replay = null;
    session = null;
  });
  afterEach(async () => {
    session?.kill();
    await new Promise((r) => setTimeout(r, 100));
    tmp.cleanup();
  });

  /** The real drivers; node runs the fake program in place of the real one. */
  const drivers: Record<ProviderId, AgentSessionDeps["driver"]> = {
    codex: (o, h) => new CodexDriver(o, h, [FAKE, "codex", log]),
    antigravity: (o, h) => new AcpDriver([FAKE, "acp", log], o, h),
  };

  const mcp = new ForgeMcpServer();
  afterAll(() => mcp.close());

  function start(agent: ProviderId, mode: PermissionMode = "default", opts: Partial<StartOptions> = {}, hold?: () => Promise<void>, hookArgs?: () => Promise<string[]>) {
    const n = new Normalizer();
    session = new AgentSession(
      { agent, platform: "win32", home: tmp.dir, driver: drivers[agent], mcp, history: () => replay, keepImages: async (id, images) => (kept.push([id, images.length]), images.length), ...(hookArgs ? { hook: () => ({ env: {}, args: hookArgs, release: () => {} }) } : {}) },
      { cwd: tmp.dir, model: null, effort: null, permissionMode: mode, resume: null, disallowedTools: [], env: process.env as Record<string, string>, claudePath: process.execPath, firstMessage: message("los"), ...opts },
      {
        onMessage: (m) => {
          raw.push(m as Record<string, unknown>);
          events.push(...n.normalize(m));
        },
        onApproval: async (req) => {
          asked.push(req);
          await hold?.();
          return decision;
        },
        preToolUse: async (_name, input) => (blocked && JSON.stringify(input).includes(blocked) ? { rule: "x", message: "nein" } : null),
        onEnd: (e) => ended.push(e),
      },
    );
    return session;
  }
  const results = () => events.filter((e) => e.type === "turn.result");
  const until = async (ok: () => boolean) => {
    for (let i = 0; i < 150 && !ok(); i++) await new Promise((r) => setTimeout(r, 25));
    expect(ok(), JSON.stringify({ events, ended: ended.map(String) })).toBe(true);
  };
  const tools = () => events.flatMap((e) => (e.type === "tool.use" ? [[e.name, e.input]] : []));
  const sent = (method: string) => readFileSync(log, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as { method?: string; params: Record<string, unknown> }).filter((m) => m.method === method);

  it("shows a turn of Codex like one of Claude Code, and asks before edits and commands", async () => {
    start("codex");
    await until(() => results().length === 1);
    expect(events[0]).toMatchObject({ type: "session.init", claudeSessionId: "t-1", model: "gpt-x" });
    expect(events.flatMap((e) => (e.type === "assistant.delta" ? [e.text] : [])).join("")).toBe("Ich ändere.");
    expect(tools()).toEqual([
      ["Edit", { file_path: `${tmp.dir}/a.ts`, old_string: "eins\nzwei", new_string: "eins\ndrei" }],
      ["PowerShell", { command: "npm publish" }],
    ]);
    expect(asked.map((a) => a.toolName)).toEqual(["Edit", "PowerShell"]);
    expect(results()[0]).toMatchObject({ isError: false, text: "accept accept", inputTokens: 40, cacheReadTokens: 60, outputTokens: 5 });
    expect((await session!.contextUsage()).percentage).toBeCloseTo(10.5);
  });

  it("counts the output of each program for its own provider", async () => {
    const codex = vi.spyOn(tokenMeters.codex, "settle");
    const agy = vi.spyOn(tokenMeters.antigravity, "finish");
    const claude = vi.spyOn(tokenMeters.claude, "wrote");
    start("codex");
    await until(() => results().length === 1);
    // once from its report, and nothing more at the end of the turn
    expect(codex.mock.calls.map(([, n]) => n)).toEqual([5, 0]);
    session!.kill();
    start("antigravity");
    await until(() => results().length === 2);
    expect(agy).toHaveBeenCalledWith(expect.any(String), 3);
    expect(claude).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it("lets the policy refuse a command before anybody is asked", async () => {
    blocked = "npm publish";
    start("codex", "bypassPermissions");
    await until(() => results().length === 1);
    expect(results()[0]).toMatchObject({ text: "accept decline" });
    expect(asked).toEqual([]);
    expect(sent("turn/start")[0]!.params).toMatchObject({ approvalPolicy: "untrusted", sandboxPolicy: { type: "dangerFullAccess" } });
  });

  it("has Codex ask the user, never a model in the user's place", async () => {
    start("codex");
    await until(() => results().length === 1);
    for (const method of ["thread/start", "turn/start"]) expect(sent(method)[0]!.params).toMatchObject({ approvalPolicy: "untrusted", approvalsReviewer: "user" });
  });

  it("does not ask for a command that only reads, but shows it to the policy", async () => {
    start("codex", "default", { firstMessage: message("LESEN") });
    await until(() => results().length === 1);
    expect(asked.map((a) => a.toolName)).toEqual(["Edit"]);
    expect(results()[0]).toMatchObject({ text: "accept accept" });
  });

  it("does not ask for edits inside the folder once they are accepted", async () => {
    decision = { behavior: "deny", message: "nein" };
    start("antigravity", "acceptEdits");
    await until(() => results().length === 1);
    expect(asked).toEqual([]);
    expect(results()[0]).toMatchObject({ text: "Fertig allow" });
  });

  it("changes nothing in plan mode and says so to the program", async () => {
    start("antigravity", "plan");
    await until(() => results().length === 1);
    expect(asked).toEqual([]);
    expect(results()[0]).toMatchObject({ text: "Fertig deny" });
    // Told why, in the same turn.
    expect(JSON.stringify(sent("session/prompt").at(-1)!.params)).toContain("Im Planmodus wird nichts geändert");
    expect(sent("session/set_config_option").at(-1)!.params).toMatchObject({ configId: "mode", value: "plan" });
    expect(JSON.stringify(sent("session/prompt")[0]!.params)).toMatch(/Planmodus|Plan mode/);
  });

  it("reads the Agent Client Protocol: edit with its lines, command with its output, title, context", async () => {
    start("antigravity");
    await until(() => results().length === 1);
    expect(tools()).toEqual([
      ["Edit", { file_path: `${tmp.dir}/a.ts`, old_string: "alt", new_string: "neu" }],
      ["PowerShell", { command: "git --version" }],
    ]);
    expect(events.flatMap((e) => (e.type === "tool.result" ? [[e.content.text, e.isError]] : []))).toEqual([["", false], ["git 2", false]]);
    expect(await session!.generateTitle("x")).toBe("Neuer Titel");
    expect((await session!.contextUsage()).percentage).toBe(25);
  });

  it("shows every change of a call and lets each file pass the policy", async () => {
    blocked = "/etc/hosts";
    start("antigravity", "bypassPermissions", { firstMessage: message("MEHR") });
    await until(() => results().length === 1);
    expect(tools()[0]).toEqual(["MultiEdit", { file_path: `${tmp.dir}/a.ts`, edits: [{ old_string: "alt", new_string: "neu" }, { old_string: "x", new_string: "y" }] }]);
    expect(results()[0]).toMatchObject({ text: "Fertig deny" });
  });

  it("goes on with a conversation without showing it again, with the chosen model and effort", async () => {
    start("antigravity", "default", { resume: "s-1", model: "gemini-y", effort: "high" });
    await until(() => results().length === 1);
    expect(events.some((e) => (e.type === "assistant.text" || e.type === "assistant.delta") && e.text.includes("schon da"))).toBe(false);
    expect(sent("session/set_config_option").map((m) => [m.params.configId, m.params.value])).toEqual([["model", "gemini-y"], ["thought_level", "high"], ["mode", "default"]]);
  });

  it.each(["codex", "antigravity"] as const)("stops a turn of %s and takes the next message", async (agent) => {
    start(agent, "default", { firstMessage: message("HANG") });
    await until(() => existsSync(log) && sent(agent === "codex" ? "turn/start" : "session/prompt").length > 0);
    await new Promise((r) => setTimeout(r, 150));
    await session!.interrupt();
    await until(() => results().length === 1);
    expect(results()[0]).toMatchObject({ isError: true });
    session!.sendMessage(message("weiter"));
    await until(() => results().length === 2);
    expect(results()[1]).toMatchObject({ isError: false });
    session!.close();
    expect(ended).toEqual([null]);
  });

  it.each(["codex", "antigravity"] as const)("ends a start of %s that is stopped, and takes the next message", async (agent) => {
    start(agent, "default", { firstMessage: message("HANG") });
    // The program has not even answered yet.
    await session!.interrupt();
    expect(results()).toMatchObject([{ isError: true }]);
    session!.sendMessage(message("weiter"));
    await until(() => results().length === 2);
    expect(results()[1]).toMatchObject({ isError: false });
    expect(readFileSync(log, "utf8")).not.toContain("HANG");
  });

  it.each(["codex", "antigravity"] as const)("stops a message to %s in the moment it is sent", async (agent) => {
    start(agent);
    await until(() => results().length === 1);
    session!.sendMessage(message("HANG"));
    await session!.interrupt();
    expect(results()).toHaveLength(2);
    session!.sendMessage(message("HANG zwei"));
    // Out of the queue, but Codex has not said yet which turn it is.
    await Promise.resolve();
    await new Promise((r) => setImmediate(r));
    await session!.interrupt();
    await until(() => results().length === 3);
    session!.sendMessage(message("weiter"));
    await until(() => results().length === 4);
    expect(results().map((r) => r.isError)).toEqual([false, true, true, false]);
  });

  it("puts a message into the running turn of Antigravity, as one turn with all its tokens", async () => {
    start("antigravity", "default", { firstMessage: message("LANGE") });
    await until(() => existsSync(log) && sent("session/prompt").length === 1);
    session!.sendMessage(message("dies"));
    await until(() => results().length === 1);
    expect(results()[0]).toMatchObject({ isError: false, inputTokens: 11, outputTokens: 22 });
    expect(events.filter((e) => e.type === "assistant.text").map((e) => e.text)).toEqual(["auch dies"]);
    await new Promise((r) => setTimeout(r, 100));
    expect(results()).toHaveLength(1);
  });

  it("keeps a message for Antigravity until an open approval is answered", async () => {
    let allow!: () => void;
    const open = new Promise<void>((r) => (allow = r));
    start("antigravity", "default", { firstMessage: message("LANGE FRAGE") }, async () => open);
    await until(() => asked.length === 1);
    session!.sendMessage(message("dies"));
    await new Promise((r) => setTimeout(r, 100));
    expect(sent("session/prompt")).toHaveLength(1);
    allow();
    await until(() => results().length === 1);
    expect(events.filter((e) => e.type === "assistant.text").map((e) => e.text)).toEqual(["auch dies"]);
  });

  it("sends it after the turn where the program is too old to take it", async () => {
    start("antigravity", "default", { firstMessage: message("HANG"), env: { ...(process.env as Record<string, string>), FAKE_AGY: "1.6.3" } });
    await until(() => existsSync(log) && sent("session/prompt").length === 1);
    session!.sendMessage(message("dies"));
    await new Promise((r) => setTimeout(r, 100));
    expect(sent("session/prompt")).toHaveLength(1);
  });

  it("stops a program that runs something without asking, once, and says so", async () => {
    start("antigravity", "bypassPermissions", { firstMessage: message("UNGEFRAGT") }, undefined, async () => []);
    await until(() => results().length === 1);
    expect(results()[0]).toMatchObject({ isError: true });
    expect(JSON.stringify(results()[0])).toMatch(/Antigravity hat den Befehl „npm publish“ ausgeführt, ohne FORGE zu fragen/);
    // The user has read it and goes on.
    session!.sendMessage(message("UNGEFRAGT"));
    await until(() => results().length === 2);
    expect(results()[1]).toMatchObject({ isError: false });
  });

  it("tells the user once when a program shows a change to the hook but no longer asks about it", async () => {
    for (const [mode, told] of [["default", 1], ["acceptEdits", 1], ["bypassPermissions", 0]] as const) {
      events = [];
      const s = start("antigravity", mode, { firstMessage: message("HANG") }, undefined, async () => []);
      await until(() => existsSync(log) && sent("session/prompt").length > 0);
      const run = async (id: string, name: string, input: Record<string, unknown>) => {
        expect(await s.guard({ name, input }, id)).toBeNull();
        s.tool(id, name, input);
        s.toolEnd(id, "", false);
      };
      await run("1", "PowerShell", { command: "git status" });
      expect(events.filter((e) => e.type === "cli.notice")).toHaveLength(0);
      await run("2", "PowerShell", { command: "npm publish" });
      await run("3", "Write", { file_path: "/woanders/a.ts" });
      expect(events.filter((e) => e.type === "cli.notice")).toHaveLength(told);
      s.kill();
    }
  });

  it("runs without the hook a program does not take, and tells the user", async () => {
    start("codex", "default", {}, undefined, async () => Promise.reject(new Error("x")));
    await until(() => results().length === 1);
    expect(results()[0]).toMatchObject({ isError: false });
    expect(events.filter((e) => e.type === "cli.notice").map((e) => e.text)).toEqual([expect.stringMatching(/^Diese Version von Codex nimmt die Prüfung von FORGE nicht an/)]);
    expect(asked.length).toBeGreaterThan(0);
  });

  it("gives FORGE's context and the project's rules to the program as system instructions", async () => {
    writeFileSync(path.join(tmp.dir, "CLAUDE.md"), "Antworte kurz.");
    start("antigravity", "default", { context: "KONTEXT" });
    await until(() => results().length === 1);
    expect(JSON.stringify(sent("session/new")[0]!.params._meta)).toMatch(/CLAUDE\.md.*Antworte kurz\..*KONTEXT/);
    expect(JSON.stringify(sent("session/prompt")[0]!.params)).not.toContain("KONTEXT");
  });

  const note: SessionTool = { name: "save_note", description: "Notiz", shape: { text: z.string() }, autoAllow: false, run: async (a, call) => `${String(a.text)} ${call?.toolUseId}` };
  const shot: SessionTool = { name: "shot", description: "Bild", shape: {}, autoAllow: true, run: async () => ({ text: "da", images: [{ data: "eA==", mimeType: "image/png" }] }) };
  const call = (name: string, args: object) => message(`TOOL ${name} ${JSON.stringify(args)}`);

  it.each([
    ["codex", "i-1"],
    ["antigravity", "k-1"],
  ] as const)("lets %s use FORGE's tools and asks the user itself", async (agent, id) => {
    start(agent, "default", { tools: [note, shot], firstMessage: call("save_note", { text: "hallo" }) });
    await until(() => results().length === 1);
    expect(tools()).toEqual([["mcp__forge__save_note", { text: "hallo" }]]);
    expect(asked.map((a) => [a.toolName, a.toolUseId])).toEqual([["mcp__forge__save_note", id]]);
    expect(results()[0]).toMatchObject({ text: `ok: hallo ${id}` });
    session!.sendMessage(call("shot", {}));
    await until(() => results().length === 2);
    expect(asked).toHaveLength(1);
    expect(kept).toEqual([[id, 1]]);
    expect(events.findLast((e) => e.type === "tool.result")).toMatchObject({ content: { images: 1 } });
  });

  it("does not run a tool the user or the policy refused, and tells the program why", async () => {
    let ran = 0;
    decision = { behavior: "deny", message: "lieber nicht" };
    start("codex", "default", { tools: [{ ...note, run: async () => (ran++, "") }], firstMessage: call("save_note", { text: "a" }) });
    await until(() => results().length === 1);
    expect(results()[0]).toMatchObject({ text: "error: lieber nicht" });
    blocked = "geheim";
    decision = { behavior: "allow", scope: "once" };
    session!.sendMessage(call("save_note", { text: "geheim" }));
    await until(() => results().length === 2);
    expect(results()[1]).toMatchObject({ text: "error: nein" });
    expect(ran).toBe(0);
  });

  it("shows a question with choices as the card of Claude Code", async () => {
    decision = { behavior: "allow", scope: "once", updatedInput: { answers: { "Rot?": "Blau" } } };
    start("antigravity", "default", { firstMessage: call("ask_user", { questions: [{ question: "Rot?", options: [{ label: "Rot" }, { label: "Blau" }] }] }) });
    await until(() => results().length === 1);
    expect(tools().map(([n]) => n)).toEqual(["AskUserQuestion"]);
    expect(String(results()[0]!.text)).toContain("Blau");
  });

  it("goes on by itself once the plan is accepted, in the mode the user gave", async () => {
    decision = { behavior: "allow", scope: "once", mode: "acceptEdits" };
    start("codex", "plan", { firstMessage: call("present_plan", { plan: "Schritt 1" }) });
    await until(() => results().length === 1);
    expect(asked[0]).toMatchObject({ toolName: "ExitPlanMode", input: { plan: "Schritt 1" } });
    expect(sent("turn/start")).toHaveLength(2);
    expect(tools().map(([n]) => n)).toEqual(["ExitPlanMode", "Edit", "PowerShell"]);
  });

  it("refuses edits of Codex while planning and tells it why", async () => {
    start("codex", "plan");
    await until(() => results().length === 1);
    expect(results()[0]).toMatchObject({ text: "decline accept" });
    expect(asked.map((a) => a.toolName)).toEqual(["PowerShell"]);
    expect(JSON.stringify(sent("turn/steer")[0]!.params)).toMatch(/Edit.*(Planmodus|plan mode)/);
  });

  it("stays in plan mode when the plan comes back with a comment", async () => {
    decision = { behavior: "deny", message: "kürzer" };
    start("codex", "plan", { firstMessage: call("present_plan", { plan: "Schritt 1" }) });
    await until(() => results().length === 1);
    expect(String(results()[0]!.text)).toContain("kürzer");
    expect(sent("turn/start")).toHaveLength(1);
  });

  it("asks nobody in a project without questions", async () => {
    start("codex", "default", { denyPrompts: true, tools: [note], firstMessage: call("save_note", { text: "a" }) });
    await until(() => results().length === 1);
    expect(asked).toEqual([]);
    expect(String(results()[0]!.text)).toMatch(/^error: /);
  });

  it.each(["codex", "antigravity"] as const)("shows the subagents of %s as cards with their steps inside", async (agent) => {
    start(agent, "bypassPermissions", { firstMessage: message("HELFER") });
    await until(() => results().length === 1);
    const uses = events.flatMap((e) => (e.type === "tool.use" ? [[e.name, e.toolUseId, e.parentToolUseId]] : []));
    expect(uses[0]).toEqual(["Agent", "sub-1", null]);
    expect(uses[1]).toMatchObject(["PowerShell", expect.any(String), "sub-1"]);
    expect(events.filter((e) => e.type === "tool.result").map((e) => e.isError)).toEqual([false, false]);
    expect(results()[0]).toMatchObject({ isError: false });
  });

  it.each(["codex", "antigravity"] as const)("answers a side question of %s outside the conversation", async (agent) => {
    start(agent);
    await until(() => results().length === 1);
    const before = events.length;
    expect(await session!.sideQuestion("was?")).toBe("nebenbei");
    expect(events.length).toBe(before);
  });

  it.each(["codex", "antigravity"] as const)("shortens the conversation of %s with /compact", async (agent) => {
    start(agent, "default", { firstMessage: message("/compact bitte") });
    await until(() => results().length === 1);
    expect(events.find((e) => e.type === "context.compacted")).toMatchObject({ trigger: "manual" });
  });

  it("goes back to before a message with Codex, and with a replay where the program cannot", async () => {
    replay = "BISHER";
    start("codex", "default", { resume: "t-0", resumeAt: "zwei" });
    await until(() => results().length === 1);
    expect(sent("thread/fork")[0]!.params).toMatchObject({ threadId: "t-0", beforeTurnId: "u-2" });
    expect(JSON.stringify(sent("turn/start")[0]!.params.input)).not.toContain("BISHER");
    session!.kill();
    start("codex", "default", { resume: "t-0", resumeAt: "dazu" });
    await until(() => results().length === 2);
    expect(JSON.stringify(sent("turn/start")[1]!.params.input)).toContain("BISHER");
    session!.kill();
    start("antigravity", "default", { resume: "s-0", resumeAt: "zwei" });
    await until(() => results().length === 3);
    expect(JSON.stringify(sent("session/prompt")[0]!.params)).toContain("BISHER");
    expect(sent("session/new")).toHaveLength(1);
  });

  const tasks = () => events.flatMap((e) => (e.type === "background.task" ? [[e.taskId, e.state]] : []));
  const toolResults = () => events.filter((e) => e.type === "tool.result");

  it("lists a command of Codex that outlives its turn, reads its output and stops it", async () => {
    const s = start("codex", "bypassPermissions", { firstMessage: message("DAUER") });
    await until(() => results().length === 1);
    expect(events.find((e) => e.type === "background.task")).toMatchObject({ taskId: "x-7", toolUseId: "x-7", description: "pnpm dev", state: "started" });
    // The card is closed: the turn is over.
    expect(toolResults()).toHaveLength(1);
    expect(raw.findLast((m) => m.subtype === "background_tasks_changed")).toMatchObject({ tasks: [{ task_id: "x-7", task_type: "local_bash" }] });
    expect(await s.taskOutput("x-7")).toEqual({ output: "bereit\n", totalBytes: 7, truncated: false });
    await s.stopTask("x-7");
    await until(() => tasks().length === 2);
    expect(tasks()[1]).toEqual(["x-7", "stopped"]);
    expect(sent("thread/backgroundTerminals/terminate")[0]!.params).toEqual({ threadId: "t-1", processId: "21869" });
    expect(raw.findLast((m) => m.subtype === "background_tasks_changed")).toMatchObject({ tasks: [] });
    expect(toolResults()).toHaveLength(1);
    expect((await s.taskOutput("x-7")).output).toBe("bereit\n");
  });

  it("notices when a background command of Codex ends by itself", async () => {
    const s = start("codex", "bypassPermissions", { firstMessage: message("DAUER") });
    await until(() => results().length === 1);
    s.sendMessage(message("ENDE"));
    await until(() => results().length === 2);
    expect(tasks()).toEqual([["x-7", "started"], ["x-7", "completed"]]);
  });

  it("does not ask Codex about background commands when none is open", async () => {
    start("codex", "bypassPermissions");
    await until(() => results().length === 1);
    expect(sent("thread/backgroundTerminals/list")).toEqual([]);
  });

  it("gives Codex the title, unless the session moved to another conversation", async () => {
    const s = start("codex");
    await until(() => results().length === 1);
    await s.rename("Login bauen", "t-1");
    await s.rename("Falsch", "t-alt");
    expect(sent("thread/name/set").map((m) => m.params)).toEqual([{ threadId: "t-1", name: "Login bauen" }]);
  });

  it("says that Antigravity gives no access to background commands", async () => {
    const s = start("antigravity");
    await until(() => results().length === 1);
    await expect(s.stopTask("x")).rejects.toThrow();
    await expect(s.rename("x", null)).resolves.toBeUndefined();
  });

  it("calls a skill of Codex typed with a slash, and its review", async () => {
    start("codex", "default", { firstMessage: { text: "/pdf lesen", blocks: [{ type: "text", text: "HINWEIS" }], uuid: "u" } });
    await until(() => results().length === 1);
    expect(sent("turn/start")[0]!.params).toMatchObject({ clientUserMessageId: "u", input: [{ type: "skill", name: "pdf" }, { type: "text", text: "HINWEIS\n\n$pdf lesen" }] });
    expect((await session!.supportedCommands()).map((c) => c.name)).toEqual(["compact", "review", "pdf"]);
    session!.sendMessage(message("/review"));
    await until(() => results().length === 2);
    expect(sent("review/start")[0]!.params).toMatchObject({ target: { type: "uncommittedChanges" } });
  });

  it("puts a command before FORGE's notes for Antigravity", async () => {
    start("antigravity", "default", { firstMessage: { text: "/goal x", blocks: [{ type: "text", text: "HINWEIS" }], uuid: "u" } });
    await until(() => results().length === 1);
    expect((sent("session/prompt")[0]!.params.prompt as Array<{ text: string }>).map((b) => b.text)).toEqual(["/goal x", "HINWEIS"]);
  });

  it("reports the plan's limit, so FORGE can go on after it", async () => {
    start("codex", "default", { firstMessage: message("LIMIT") });
    await until(() => results().length === 1);
    expect(events.find((e) => e.type === "rate_limit")).toMatchObject({ status: "rejected" });
    expect(results()[0]).toMatchObject({ isError: true });
  });

  it("asks Codex for its fast tier only when the session has it on", async () => {
    start("codex", "default", { fastMode: true });
    await until(() => results().length === 1);
    await session!.setFastMode(false);
    session!.sendMessage(message("noch"));
    await until(() => results().length === 2);
    expect(sent("turn/start").map((m) => m.params.serviceTier)).toEqual(["priority", null]);
  });

  it("tells the conversation from FORGE's timeline, without what an edit took back", () => {
    const ev = (seq: number, body: object) => ({ seq, sessionId: "s", ts: "", body }) as SessionEvent;
    const list = [ev(1, { type: "user.message", text: "eins", uuid: "a" }), ev(2, { type: "assistant.text", messageId: "m", index: 0, text: "ja" }), ev(3, { type: "user.message", text: "falsch", uuid: "b" }), ev(4, { type: "message.edited", fromSeq: 3 }), ev(5, { type: "user.message", text: "neu", uuid: "c" })];
    const text = replayText(list, "c")!;
    expect(text).toContain("eins");
    expect(text).toContain("ja");
    expect(text).not.toMatch(/falsch|neu\n/);
    expect(replayText(list.slice(2), "c")).toBeNull();
  });

  it("puts back only what the session's turns changed", async () => {
    const repo = path.join(tmp.dir, "repo");
    mkdirSync(path.join(repo, "sub"), { recursive: true });
    const git = new GitEngine();
    const put = (f: string, s: string) => writeFileSync(path.join(repo, f), s);
    put("sub/a.txt", "1\n");
    put("frei.txt", "1\n");
    await git.exec(repo, ["init", "-q"]);
    const db = new Db(":memory:");
    const now = new Date().toISOString();
    db.insertProject({ id: "p", name: "p", path: repo, createdAt: now, favorite: false, tags: [], technologies: [], profile: "balanced", gitEnabled: true, agentsEnabled: true, knowledgeEnabled: true, lastOpenedAt: null, defaultModel: null, defaultEffort: null, testCommand: null, devCommand: null, parentId: null, group: null } as never, repo);
    db.insertSession({ id: "s", projectId: "p", claudeSessionId: null, cwd: repo, title: "", archived: false, model: null, effort: null, profile: "balanced", permissionMode: "default", status: "idle", apiKeySource: null, createdAt: now, updatedAt: now, lastError: null });
    const snaps = new TurnSnapshots(db, git, () => true);
    const cwd = path.join(repo, "sub");
    await snaps.begin("s", "u1", repo);
    put("sub/a.txt", "2\n");
    put("sub/neu.txt", "x\n");
    await snaps.end("s", "u1", repo);
    put("frei.txt", "vom Nutzer\n");
    const dry = await snaps.rewind("s", "u1", repo, true);
    expect(dry).toMatchObject({ canRewind: true, insertions: 2, deletions: 1 });
    expect(dry.filesChanged.map((f) => path.basename(f)).sort()).toEqual(["a.txt", "neu.txt"]);
    expect(readFileSync(path.join(repo, "sub/a.txt"), "utf8")).toBe("2\n");
    await snaps.rewind("s", "u1", repo, false);
    expect(readFileSync(path.join(repo, "sub/a.txt"), "utf8")).toBe("1\n");
    expect(existsSync(path.join(repo, "sub/neu.txt"))).toBe(false);
    expect(readFileSync(path.join(repo, "frei.txt"), "utf8")).toBe("vom Nutzer\n");
    expect(await snaps.rewind("s", "u1", repo, true)).toMatchObject({ canRewind: false });
    expect(await snaps.rewind("s", "fehlt", repo, true)).toMatchObject({ canRewind: false });
    // A project in a subfolder of its repository.
    await snaps.begin("s", "u2", cwd);
    put("sub/a.txt", "3\n");
    await snaps.end("s", "u2", cwd);
    expect(await snaps.rewind("s", "u2", cwd, false)).toMatchObject({ canRewind: true });
    expect(readFileSync(path.join(repo, "sub/a.txt"), "utf8")).toBe("1\n");
    db.close();
  });

  it("answers only with the token of the session, and no web page", async () => {
    const seen: string[] = [];
    const a = await mcp.offer([note], async (c) => (seen.push(String(c.args.text)), { out: "ok" }));
    const post = (headers: Record<string, string>, params: object) =>
      fetch(a.url, { method: "POST", headers, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params }) });
    const auth = { authorization: `Bearer ${a.token}` };
    const good = { name: "save_note", arguments: { text: "x" } };
    expect((await post({}, good)).status).toBe(401);
    expect((await post({ authorization: "Bearer falsch" }, good)).status).toBe(401);
    expect((await post({ ...auth, origin: "https://example.com" }, good)).status).toBe(401);
    expect(await (await post(auth, good)).json()).toMatchObject({ result: { isError: false } });
    expect(await (await post(auth, { name: "save_note", arguments: {} })).json()).toMatchObject({ result: { isError: true } });
    expect(await (await post(auth, { name: "gibtsnicht" })).json()).toHaveProperty("error");
    a.release();
    expect((await post(auth, good)).status).toBe(401);
    expect(seen).toEqual(["x"]);
  });

  it("describes a tool as MCP wants it", () => {
    expect(describeTool(note)).toEqual({ name: "save_note", description: "Notiz", inputSchema: { type: "object", properties: { text: { type: "string" } }, required: ["text"] } });
    expect(describeTool(shot)).toMatchObject({ annotations: { readOnlyHint: true } });
  });

  it("keeps the images of a result for a month, per session", async () => {
    const store = new ToolImageStore(path.join(tmp.dir, "images"));
    expect(await store.keep("s", "../../x", [{ data: "eA==", mimeType: "image/png" }, { data: "eQ==", mimeType: "text/html" }])).toBe(1);
    expect(await store.read("s", "../../x")).toEqual([{ mediaType: "image/png", base64: "eA==" }]);
    expect(await store.read("t", "../../x")).toBeNull();
    await store.prune();
    expect(await store.read("s", "../../x")).not.toBeNull();
    await store.prune(Date.now() + 31 * 24 * 60 * 60_000);
    expect(await store.read("s", "../../x")).toBeNull();
  });

  it("reports a program that does not start", async () => {
    start("antigravity", "default", { cwd: path.join(tmp.dir, "fehlt") });
    await until(() => ended.length === 1);
    expect(ended[0]).toBeInstanceOf(Error);
  });
});

describe("translations", () => {
  it("knows commands that certainly only read, and asks for the rest", () => {
    for (const c of ["Get-Content src/math.test.js; Get-Content package.json", "rg --files -g '*test*' -g 'package.json'", "git status --short", "Get-ChildItem src | Select-Object -First 5", "cat a.ts"]) expect(readsOnly(c), c).toBe(true);
    for (const c of ["", "node --test", "cat a > b", "Get-Content a; Remove-Item b", "rg --pre evil x", "git diff --output=x", "git log -o x", "git checkout .", "cat $(evil)", "cat \\\\server\\share\\x", "Get-ChildItem | ForEach-Object { evil }", "ls & evil", "ls\nevil", "catx"]) expect(readsOnly(c), c).toBe(false);
  });

  it("has Codex ask in every mode that may change something, and lets it only read while planning", () => {
    for (const platform of ["win32", "darwin", "linux"] as const) {
      for (const mode of ["default", "acceptEdits", "auto", "bypassPermissions"] as const) expect(codexAccess(mode, platform).approvalPolicy).toBe("untrusted");
      // Not "never": Codex would refuse to read as well. Edits are refused by FORGE.
      expect(codexAccess("plan", platform)).toMatchObject({ sandbox: platform === "win32" ? "danger-full-access" : "read-only", approvalPolicy: "untrusted" });
    }
    expect(codexAccess("default", "darwin").sandbox).toBe("workspace-write");
  });

  it("splits a diff into before and after", () => {
    expect(diffSides("@@ -1 +1 @@\n a\n-b\n+c\n")).toEqual({ before: "a\nb", after: "a\nc" });
  });

  it("makes one card per changed file", () => {
    expect(codexChanges({ id: "c", changes: [{ path: "a", kind: { type: "add" }, diff: "neu\n" }, { path: "b", kind: { type: "delete" }, diff: "alt" }] })).toEqual([
      { id: "c-1", name: "Write", input: { file_path: "a", content: "neu\n" } },
      { id: "c-2", name: "Edit", input: { file_path: "b", old_string: "alt", new_string: "" } },
    ]);
  });

  it("joins the levels of an Antigravity model", () => {
    expect(antigravityModels("Fetching available models...\ngemini-helium-high\tGemini Helium (High)\ngemini-helium-low\tGemini Helium (Low)\nplain\tPlain")).toEqual([
      { value: "gemini-helium", label: "Gemini Helium", efforts: ["low", "high"], defaultEffort: null },
      { value: "plain", label: "Plain", efforts: [], defaultEffort: null },
    ]);
  });
});
