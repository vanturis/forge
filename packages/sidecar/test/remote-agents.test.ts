import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { SessionEventBody } from "@forge/protocol";
import { AgentSession, type RemoteAccess } from "../src/agents/agent-session.js";
import { AcpDriver } from "../src/agents/acp-driver.js";
import { AgyRemote, agyRemoteArgs, ANTIGRAVITY_REMOTE_URL } from "../src/agents/agy-remote.js";
import { CodexDriver } from "../src/agents/codex-driver.js";
import { CodexHub, type HubStatus } from "../src/agents/codex-hub.js";
import { antigravityHookCall, codexHookCalls, RemoteGuard } from "../src/agents/remote-guard.js";
import { Normalizer } from "../src/claude/normalize.js";
import type { OutgoingMessage, StartOptions } from "../src/claude/runtime.js";
import { tempDir } from "./helpers.js";

const FAKE = path.join(import.meta.dirname, "fixtures", "agents", "fake-agent.mjs");
const message = (text: string): OutgoingMessage => ({ text, blocks: [], uuid: text });

let tmp: ReturnType<typeof tempDir>;
let log: string;
let events: SessionEventBody[];
let raw: Array<Record<string, unknown>>;
let guard: RemoteGuard;
let cleanup: Array<() => void>;

beforeEach(() => {
  tmp = tempDir("forge-remote-");
  mkdirSync(tmp.dir, { recursive: true });
  log = path.join(tmp.dir, "log.jsonl");
  events = [];
  raw = [];
  guard = new RemoteGuard(path.join(tmp.dir, "remote"));
  cleanup = [() => guard.close()];
});
afterEach(async () => {
  for (const c of cleanup.reverse()) c();
  await new Promise((r) => setTimeout(r, 150));
  tmp.cleanup();
});

const until = async (ok: () => boolean) => {
  for (let i = 0; i < 200 && !ok(); i++) await new Promise((r) => setTimeout(r, 25));
  expect(ok(), JSON.stringify({ events, raw: raw.slice(-5) })).toBe(true);
};
const results = () => events.filter((e) => e.type === "turn.result").length;
const said = () => raw.filter((m) => m.isReplay).map((m) => (m.message as { content: string }).content);
const bridge = () => raw.filter((m) => m.subtype === "bridge_state").map((m) => m.state);
const sent = (method: string) => readFileSync(log, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as { method?: string; params: Record<string, unknown> }).filter((m) => m.method === method);

function start(agent: "codex" | "antigravity", remote: RemoteAccess, opts: Partial<StartOptions> = {}) {
  const n = new Normalizer();
  const session = new AgentSession(
    { agent, platform: "win32", home: tmp.dir, driver: (o, h) => (agent === "codex" ? new CodexDriver(o, h, [FAKE, "codex", log]) : new AcpDriver([FAKE, "acp", log], o, h)), remote },
    { cwd: tmp.dir, model: null, effort: null, permissionMode: "bypassPermissions", resume: null, disallowedTools: [], env: process.env as Record<string, string>, claudePath: process.execPath, firstMessage: message("los"), ...opts },
    {
      onMessage: (m) => {
        raw.push(m as Record<string, unknown>);
        events.push(...n.normalize(m));
      },
      onApproval: async () => ({ behavior: "allow", scope: "once" }),
      preToolUse: async (_name, input) => (JSON.stringify(input).includes("verboten") ? { rule: "x", message: "gesperrt" } : null),
      onEnd: () => {},
    },
  );
  cleanup.push(() => session.kill());
  return session;
}

describe("the blocklist inside programs a phone steers", () => {
  const hook = (kind: string, key: string, event: object) =>
    new Promise<string>((resolve) => {
      const c = spawn(process.execPath, [path.join(guard.dir, "guard.mjs"), kind, key], { stdio: ["pipe", "pipe", "ignore"] });
      let out = "";
      c.stdout.on("data", (d) => (out += String(d)));
      c.on("close", () => resolve(out));
      c.stdin.end(JSON.stringify(event));
    });

  it("refuses what FORGE refuses, in the words of each program", async () => {
    await guard.start();
    guard.listen("codex", "-", async (e) => (JSON.stringify(e).includes("verboten") ? "nein" : null));
    guard.listen("antigravity", "k", async () => "nein");
    const call = (command: string) => ({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command } });
    const [ok, no, agy, after] = await Promise.all([
      hook("codex", "-", call("ls")),
      hook("codex", "-", call("verboten")),
      hook("antigravity", "k", { hookEventName: "PreToolUse", toolCall: { name: "run_command" } }),
      hook("antigravity", "k", { hookEventName: "PostToolUse", toolCall: { name: "run_command" } }),
    ]);
    expect(ok).toBe("");
    expect(JSON.parse(no).hookSpecificOutput).toMatchObject({ permissionDecision: "deny", permissionDecisionReason: "nein" });
    expect(JSON.parse(agy)).toEqual({ decision: "deny", reason: "nein" });
    expect(JSON.parse(after)).toEqual({});
  });

  it("refuses when FORGE is gone, and answers nobody without the token", async () => {
    await guard.start();
    const { url } = JSON.parse(readFileSync(path.join(guard.dir, "guard.json"), "utf8")) as { url: string };
    expect((await fetch(`${url}/codex/-`, { method: "POST", body: "{}" })).status).toBe(401);
    guard.close();
    expect(JSON.parse(await hook("antigravity", "k", { hookEventName: "PreToolUse", toolCall: { name: "x" } })).decision).toBe("deny");
  });

  it("reads the calls of both programs as those of Claude Code", () => {
    expect(codexHookCalls({ tool_name: "Bash", tool_input: { command: "ls" } }, "PowerShell")).toEqual([{ name: "PowerShell", input: { command: "ls" } }]);
    const patch = "*** Begin Patch\n*** Add File: a.ts\n+x\n*** Update File: b/.env\n*** Move to: c.ts\n@@\n*** End Patch";
    expect(codexHookCalls({ tool_name: "apply_patch", tool_input: { command: patch } }, "Bash").map((c) => [c.name, c.input.file_path])).toEqual([["Write", "a.ts"], ["Edit", "b/.env"], ["Edit", "c.ts"]]);
    expect(antigravityHookCall({ toolCall: { id: "1", name: "run_command", args: { CommandLine: "ls" } } }, "Bash")).toMatchObject({ id: "1", name: "Bash", input: { command: "ls" } });
    expect(antigravityHookCall({ toolCall: { name: "write_file", args: { TargetFile: "C:/x/.env" } } }, "Bash")).toMatchObject({ name: "Write", input: { file_path: "C:/x/.env" } });
  });
});

describe("Codex in the ChatGPT app", () => {
  const hubOf = (env: Record<string, string> = {}) => {
    const statuses: HubStatus[] = [];
    let session: AgentSession | null = null;
    const hub = new CodexHub({ program: async () => process.execPath, env: () => ({ ...(process.env as Record<string, string>), ...env }), home: tmp.dir, hookArgs: async () => [], args: [FAKE, "codex", log], onStatus: (s) => (statuses.push(s), session?.hubChanged(s)) });
    cleanup.push(() => hub.close());
    return { hub, statuses, remote: { hub, register: (_: string, s: AgentSession) => void (session = s), unregister: () => {} } };
  };

  it("moves the session where the phone finds it, and shows a turn from there in the chat", async () => {
    const { hub, remote } = hubOf();
    const s = start("codex", remote);
    await until(() => results() === 1);
    await s.setRemoteControl(true);
    await until(() => sent("thread/resume").length === 1);
    expect(bridge()).toContain("connected");
    expect(await hub.pair()).toMatchObject({ code: "ABCD-1234" });
    // What the app does: a turn FORGE did not start.
    await (hub as unknown as { rpc: { call(m: string, p: object): Promise<unknown> } }).rpc.call("turn/start", { threadId: "t-1", input: [{ type: "text", text: "vom Handy" }] });
    await until(() => results() === 2);
    expect(said()).toEqual(["vom Handy"]);
    expect(raw.filter((m) => m.type === "command_lifecycle")).toHaveLength(1);
    s.sendMessage(message("wieder ich"));
    await until(() => results() === 3);
    expect(said()).toHaveLength(1);
    // Off cuts the phone off; the session goes on in the same process.
    await s.setRemoteControl(false);
    await hub.disable();
    s.sendMessage(message("weiter"));
    await until(() => results() === 4);
  });

  it("moves only once no command runs in the background, which a new process would end", async () => {
    const { hub, remote } = hubOf();
    const s = start("codex", remote, { firstMessage: message("DAUER") });
    await until(() => results() === 1);
    await s.setRemoteControl(true);
    await until(() => hub.status.state === "connected");
    await new Promise((r) => setTimeout(r, 200));
    expect(sent("thread/resume")).toHaveLength(0);
    await s.stopTask("x-7");
    await until(() => sent("thread/resume").length === 1);
  });

  it("says that ChatGPT wants two factors, and leaves the session where it is", async () => {
    const { statuses, remote } = hubOf({ FAKE_MFA: "1" });
    const s = start("codex", remote);
    await until(() => results() === 1);
    await s.setRemoteControl(true);
    await until(() => !!statuses.at(-1)?.message);
    expect(statuses.at(-1)).toMatchObject({ state: "error", message: expect.stringMatching(/Zwei-Faktor/) });
    expect(sent("thread/resume")).toHaveLength(0);
  });
});

describe("Antigravity in its own app", () => {
  it("goes to the phone while idle, follows a turn from there and comes back for FORGE's message", async () => {
    let stored: SessionEventBody[] = [{ type: "assistant.text", messageId: "alt", index: 0, text: "alt" }];
    const s = start("antigravity", {
      register: () => {},
      unregister: () => {},
      agy: (o) => new AgyRemote({ ...o, guard, history: async () => stored, args: (file) => [FAKE, "agy-remote", file] }),
    });
    await until(() => results() === 1);
    expect(await s.setRemoteControl(true)).toBe(ANTIGRAVITY_REMOTE_URL);
    await until(() => bridge().includes("connected"));
    const { url, token } = JSON.parse(readFileSync(path.join(guard.dir, "guard.json"), "utf8")) as { url: string; token: string };
    const hook = async (event: object) => ((await (await fetch(`${url}/antigravity/s-1`, { method: "POST", headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ conversationId: "s-1", lastUserInput: "vom Handy", ...event }) })).json()) as { refusal: string | null }).refusal;
    await hook({ hookEventName: "PreInvocation" });
    expect(await hook({ hookEventName: "PreToolUse", toolCall: { id: "c1", name: "run_command", args: { CommandLine: "ls" } } })).toBeNull();
    await hook({ hookEventName: "PostToolUse", toolCall: { id: "c1" }, result: "da" });
    expect(await hook({ hookEventName: "PreToolUse", toolCall: { id: "c2", name: "run_command", args: { CommandLine: "verboten" } } })).toBe("gesperrt");
    stored = [...stored, { type: "user.message", text: "vom Handy", uuid: "u" }, { type: "assistant.text", messageId: "neu", index: 0, text: "Fertig" }];
    await hook({ hookEventName: "Stop", fullyIdle: true });
    await until(() => results() === 2);
    expect(said()).toEqual(["vom Handy"]);
    expect(events.filter((e) => e.type === "assistant.text").map((e) => e.text)).toContain("Fertig");
    expect(events.filter((e) => e.type === "assistant.text").map((e) => e.text)).not.toContain("alt");
    s.sendMessage(message("wieder ich"));
    await until(() => results() === 3);
    expect(sent("session/resume")).toHaveLength(1);
    // Idle again: back to the phone.
    await until(() => bridge().filter((x) => x === "connected").length === 2);
    await s.setRemoteControl(false);
    await until(() => !existsSync(path.join(guard.dir, "antigravity", "s-1")));
  });

  it("gives the program the rights of the session", () => {
    const o = { model: "gemini-helium", effort: "high" } as Parameters<typeof agyRemoteArgs>[0];
    const args = (mode: string) => agyRemoteArgs({ ...o, mode } as typeof o, "c", "d", "l", true).join(" ");
    expect(args("bypassPermissions")).toMatch(/--remote-control --conversation c --add-dir d .*always-proceed.*mcp\(forge\/\*\).*--model gemini-helium --effort high/);
    expect(args("acceptEdits")).toMatch(/request-review.*--mode accept-edits/);
    expect(args("plan")).toMatch(/--mode plan/);
    expect(args("default")).not.toMatch(/--mode |always-proceed/);
  });
});
