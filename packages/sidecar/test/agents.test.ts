import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { PermissionMode, ProviderId, SessionEventBody } from "@forge/protocol";
import { AcpDriver } from "../src/agents/acp-driver.js";
import { readsOnly } from "../src/agents/read-only.js";
import { AgentSession, type AgentSessionDeps } from "../src/agents/agent-session.js";
import { codexAccess, codexChanges, CodexDriver } from "../src/agents/codex-driver.js";
import { diffSides } from "../src/agents/diff.js";
import { Normalizer } from "../src/claude/normalize.js";
import type { ApprovalDecision, ApprovalRequest, OutgoingMessage, StartOptions } from "../src/claude/runtime.js";
import { antigravityModels } from "../src/providers/antigravity.js";
import { tempDir } from "./helpers.js";

const FAKE = path.join(import.meta.dirname, "fixtures", "agents", "fake-agent.mjs");
const message = (text: string): OutgoingMessage => ({ text, blocks: [], uuid: text });

describe("sessions another provider leads", () => {
  let tmp: ReturnType<typeof tempDir>;
  let log: string;
  let events: SessionEventBody[];
  let asked: ApprovalRequest[];
  let decision: ApprovalDecision;
  let blocked: string | null;
  let ended: Array<Error | null>;
  let session: AgentSession | null;

  beforeEach(() => {
    tmp = tempDir("forge-agents-");
    mkdirSync(tmp.dir, { recursive: true });
    log = path.join(tmp.dir, "log.jsonl");
    events = [];
    asked = [];
    decision = { behavior: "allow", scope: "once" };
    blocked = null;
    ended = [];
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

  function start(agent: ProviderId, mode: PermissionMode = "default", opts: Partial<StartOptions> = {}) {
    const n = new Normalizer();
    session = new AgentSession(
      { agent, platform: "win32", home: tmp.dir, driver: drivers[agent] },
      { cwd: tmp.dir, model: null, effort: null, permissionMode: mode, resume: null, disallowedTools: [], env: process.env as Record<string, string>, claudePath: process.execPath, firstMessage: message("los"), ...opts },
      {
        onMessage: (m) => events.push(...n.normalize(m)),
        onApproval: async (req) => {
          asked.push(req);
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

  it("lets the policy refuse a command before anybody is asked", async () => {
    blocked = "npm publish";
    start("codex", "bypassPermissions");
    await until(() => results().length === 1);
    expect(results()[0]).toMatchObject({ text: "accept decline" });
    expect(asked).toEqual([]);
    expect(sent("turn/start")[0]!.params).toMatchObject({ approvalPolicy: "untrusted", sandboxPolicy: { type: "dangerFullAccess" } });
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
    expect(await session!.generateTitle()).toBe("Neuer Titel");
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

  it("names the project's rules once, when the program would not find them itself", async () => {
    writeFileSync(path.join(tmp.dir, "CLAUDE.md"), "x");
    start("antigravity");
    await until(() => results().length === 1);
    session!.sendMessage(message("noch was"));
    await until(() => results().length === 2);
    expect(sent("session/prompt").map((m) => JSON.stringify(m.params).includes("CLAUDE.md"))).toEqual([true, false]);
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
      expect(codexAccess("plan", platform)).toMatchObject({ sandbox: "read-only", policy: { type: "readOnly" } });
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
