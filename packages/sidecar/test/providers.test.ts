import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { providerDefaults, type ProviderRun, type ProvidersSettings } from "@forge/protocol";
import { setLanguage } from "../src/i18n/index.js";
import { GitEngine } from "../src/git/git.js";
import { Db } from "../src/persistence/db.js";
import { antigravity, antigravityWindows } from "../src/providers/antigravity.js";
import { claude } from "../src/providers/claude.js";
import { codex, codexAccount, innerCommand } from "../src/providers/codex.js";
import { resolveImageTarget } from "../src/providers/image-target.js";
import { ProviderRuns, type RunRequest } from "../src/providers/provider-runs.js";
import { providerEnv, ProviderService } from "../src/providers/provider-service.js";
import type { ProviderEvent, ProviderAdapter, ProviderJob, RunAdapter } from "../src/providers/types.js";
import { providerNote, providerTools } from "../src/sessions/provider-tools.js";
import { git, initRepo, tempDir } from "./helpers.js";

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures", "providers");
const fixture = (name: string) => path.join(FIXTURES, `${name}.jsonl`);

function replay(adapter: RunAdapter, name: string): ProviderEvent[] {
  const read = adapter.reader();
  return readFileSync(fixture(name), "utf8").split("\n").filter(Boolean).flatMap((l) => read(JSON.parse(l) as Record<string, unknown>));
}
const of = <T extends ProviderEvent["type"]>(events: ProviderEvent[], type: T) => events.filter((e): e is Extract<ProviderEvent, { type: T }> => e.type === type);

const JOB: ProviderJob = { prompt: "Prüfe a.ts", write: false, image: false, model: null, effort: null, subagentEffort: null, threadId: null, references: [] };
const CTX = { platform: "win32" as const, home: "/nobody", cwd: "/work", env: {}, logFile: "/tmp/tool.log" };

describe("recorded output of the providers' tools", () => {
  it("reads a read-only run of Antigravity whose writes were refused", () => {
    const e = replay(antigravity, "antigravity-read");
    expect(of(e, "thread")).toEqual([{ type: "thread", id: "6a8a5363-9a3d-4296-9bbf-d2e5cc03ace0" }]);
    expect(of(e, "file")).toEqual([]);
    expect(of(e, "step").map((s) => s.kind)).toEqual(expect.arrayContaining(["read", "edit", "command"]));
    expect(of(e, "denied").length).toBeGreaterThan(0);
    expect(of(e, "end")).toMatchObject([{ type: "end", ok: true, answer: expect.stringMatching(/denied/) }]);
  });

  it("names the file Antigravity changed and what it was not allowed to write", () => {
    const e = replay(antigravity, "antigravity-write-denied");
    expect(of(e, "file").map((f) => f.path)).toEqual([expect.stringMatching(/a\.ts$/)]);
    expect(of(e, "denied")[0]!.what).toMatch(/outside-ag-rw\.txt$/);
    expect(of(e, "end")).toMatchObject([{ type: "end", ok: true, answer: null }]);
  });

  it("shows Antigravity's image subagent as an image step, and what it said before the answer", () => {
    const e = replay(antigravity, "antigravity-image");
    expect([...new Set(of(e, "step").map((s) => s.kind))].sort()).toEqual(["image", "say"]);
    expect(of(e, "end")[0]!.answer).not.toMatch(/delegated/);
  });

  it("reads a writing run of Codex: final answer, changed files, commands without their shell", () => {
    const e = replay(codex, "codex-write");
    expect(of(e, "file").map((f) => f.path)).toEqual([expect.stringMatching(/a\.ts$/)]);
    expect(of(e, "text").at(-1)!.text).toMatch(/access denied/);
    expect(of(e, "step").some((s) => s.kind === "say")).toBe(true);
    expect(of(e, "step").some((s) => s.kind === "command" && /powershell/i.test(s.detail))).toBe(false);
    expect(of(e, "end")).toMatchObject([{ type: "end", ok: true, answer: null }]);
  });

  it("shows the image tool of Codex and reports a failed turn", () => {
    expect(of(replay(codex, "codex-image"), "step").some((s) => s.kind === "image")).toBe(true);
    expect(codex.reader()({ type: "turn.failed", error: { message: "limit" } })).toEqual([
      { type: "error", message: "limit" },
      { type: "end", ok: false, answer: null },
    ]);
  });

  it("tells an overloaded service from the tool's log", () => {
    expect(of(antigravity.reader()({ event: "step_update", step_update: { step_index: 1, state: "DONE", step_type: "error_message" } }), "step")).toMatchObject([{ kind: "retry" }]);
    const log = "I1223 machine_generate.go:599] Run: attempt 1 failed (transport error (Unavailable, HTTP 503): No capacity available for model gemini-helium-high on the server: UNAVAILABLE (code 503): No capacity\nI1223 other";
    expect(antigravity.reason!(log)).toBe("No capacity available for model gemini-helium-high");
    expect(antigravity.reason!("nothing here")).toBeNull();
  });

  it("strips the shell around a command", () => {
    expect(innerCommand(`"C:\\\\WINDOWS\\\\powershell.exe" -Command 'Get-Content a.ts'`)).toBe("Get-Content a.ts");
    expect(innerCommand(`/bin/bash -lc "ls -la"`)).toBe("ls -la");
    expect(innerCommand(`"C:\\WINDOWS\\powershell.exe" -Command "New-Item .\\\\a.md -Value \\"x\\""`)).toBe('New-Item .\\a.md -Value "x"');
    expect(innerCommand("git status")).toBe("git status");
  });
});

describe("plan and limits", () => {
  it("reads what Codex reports, also limits of single models", () => {
    const week = { usedPercent: 1, windowDurationMins: 10080, resetsAt: 1798641453 };
    const codexLimit = { limitName: null, primary: { usedPercent: 7, windowDurationMins: 300, resetsAt: 1798054653 }, secondary: week, planType: "plus" };
    const a = codexAccount({ account: { type: "chatgpt", email: "a@example.invalid", planType: "plus" } }, { rateLimits: codexLimit, rateLimitsByLimitId: { codex: codexLimit, x: { limitName: "GPT-6", primary: week, secondary: null } } });
    expect(a).toMatchObject({ plan: "Plus", account: "a@example.invalid" });
    expect(a.windows.map((w) => [w.minutes, w.scope, w.utilization])).toEqual([[300, null, 7], [10080, null, 1], [10080, "GPT-6", 1]]);
    expect(a.windows[0]!.resetsAt).toBe("2026-12-23T19:37:33.000Z");
    expect(codexAccount({}, {})).toEqual({ plan: null, account: null, windows: [] });
  });

  it("turns what is left at Antigravity into what is used", () => {
    const bucket = { id: "gemini-weekly", window: "weekly", remaining_fraction: 0.75, reset_time: "2026-12-30T14:38:33Z" };
    const out = JSON.stringify({ command: { name: "usage", data: { groups: [{ name: "Gemini Models", buckets: [bucket] }] } } });
    expect(antigravityWindows(out)).toEqual([{ minutes: 10080, scope: "Gemini", utilization: 25, resetsAt: "2026-12-30T14:38:33Z" }]);
  });
});

describe("effort of the helpers a provider starts", () => {
  it("goes to Codex as its own setting, and only when it is set", () => {
    const args = (subagentEffort: string | null) => codex.run({ ...JOB, subagentEffort }, CTX).args;
    expect(args("low")).toContain('agents.default_subagent_reasoning_effort="low"');
    expect(args(null).join(" ")).not.toContain("subagent");
  });
});

describe("arguments of a run", () => {
  it("never switches a provider's protection off", () => {
    for (const a of [antigravity, codex]) {
      for (const write of [true, false]) expect(a.run({ ...JOB, write }, CTX).args.join(" ")).not.toMatch(/dangerously|yolo|danger-full-access/);
    }
  });

  it("denies Antigravity writing by rule, not by mode, and keeps the prompt out of the arguments", () => {
    const settings = (write: boolean) => {
      const { args, input } = antigravity.run({ ...JOB, write }, CTX);
      expect(args.join(" ")).not.toContain("a.ts");
      expect(JSON.parse(input)).toEqual({ event: "user", message: { content: JOB.prompt } });
      return JSON.parse(args[args.indexOf("--settings") + 1]!) as { allowNonWorkspaceAccess: boolean; permissions: { deny: string[] } };
    };
    expect(settings(false).permissions.deny).toEqual(expect.arrayContaining(["write_file(*)", "command(*)"]));
    expect(settings(true).permissions.deny).not.toContain("write_file(*)");
    expect(settings(true).permissions.deny).toContain("command(*)");
    expect(settings(true).allowNonWorkspaceAccess).toBe(false);
  });

  it("picks the sandbox of Codex, on Windows with the one that needs no administrator", () => {
    const line = (job: Partial<ProviderJob>, platform: NodeJS.Platform) => codex.run({ ...JOB, ...job }, { ...CTX, platform }).args.join(" ");
    expect(line({}, "win32")).toContain("--sandbox read-only");
    expect(line({ write: true }, "win32")).toContain("--sandbox workspace-write");
    expect(line({}, "win32")).toContain('windows.sandbox="unelevated"');
    expect(line({}, "linux")).not.toContain("windows.sandbox");
    expect(line({ threadId: "t1" }, "linux")).toMatch(/resume t1 -$/);
    expect(codex.run({ ...JOB, image: true }, CTX).input).toBe(`$imagegen ${JOB.prompt}`);
  });

  it("takes API keys out of the environment, so the plan is used", () => {
    const env = providerEnv({ PATH: "/bin", OPENAI_API_KEY: "a", CODEX_API_KEY: "b", GEMINI_API_KEY: "c", GOOGLE_API_KEY: "d" });
    expect(Object.keys(env).filter((k) => k.endsWith("API_KEY"))).toEqual([]);
  });
});

describe("where an image is saved", () => {
  let tmp: ReturnType<typeof tempDir>;
  beforeEach(() => {
    tmp = tempDir("forge-image-");
    mkdirSync(path.join(tmp.dir, "p", "public"), { recursive: true });
  });
  afterEach(() => tmp.cleanup());
  const root = () => path.join(tmp.dir, "p");

  it("adds or corrects the extension", () => {
    expect(resolveImageTarget(root(), "public/hero", "image/png", false)).toBe(path.join(root(), "public", "hero.png"));
    expect(resolveImageTarget(root(), "public/hero.png", "image/jpeg", false)).toBe(path.join(root(), "public", "hero.jpg"));
    expect(resolveImageTarget(root(), "public/hero.jpeg", "image/jpeg", false)).toBe(path.join(root(), "public", "hero.jpeg"));
    expect(resolveImageTarget(root(), "new/v1.2", "image/png", false)).toBe(path.join(root(), "new", "v1.2.png"));
  });

  it("stays inside the project and out of .git", () => {
    for (const p of ["../hero", "..", path.join(tmp.dir, "hero"), ".git/hero", "a/../../hero"]) expect(() => resolveImageTarget(root(), p, "image/png", true), p).toThrow();
  });

  it("follows no link out of the project", () => {
    mkdirSync(path.join(tmp.dir, "elsewhere"));
    symlinkSync(path.join(tmp.dir, "elsewhere"), path.join(root(), "link"), "junction");
    expect(() => resolveImageTarget(root(), "link/hero", "image/png", true)).toThrow();
  });

  it("replaces a file only when asked to", () => {
    writeFileSync(path.join(root(), "hero.png"), "x");
    expect(() => resolveImageTarget(root(), "hero", "image/png", false)).toThrow(/hero\.png/);
    expect(resolveImageTarget(root(), "hero", "image/png", true)).toBe(path.join(root(), "hero.png"));
  });
});

/** 1x1 PNG */
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const THREAD = "addebb4d-2719-485b-a9fe-c376fda6e58e";

describe("runs", () => {
  let tmp: ReturnType<typeof tempDir>;
  let settings: ProvidersSettings;
  let fake: Record<string, unknown>;
  let emitted: ProviderRun[];
  let used: Array<[string, unknown]>;
  let service: ProviderService;
  let runs: ProviderRuns;
  let cwd: string;

  beforeEach(() => {
    tmp = tempDir("forge-providers-");
    cwd = path.join(tmp.dir, "projekt");
    mkdirSync(cwd, { recursive: true });
    const home = path.join(tmp.dir, "home");
    mkdirSync(home);
    writeFileSync(path.join(tmp.dir, "anvil.png"), PNG);
    settings = { antigravity: { enabled: true, path: process.execPath, model: null }, codex: { enabled: false, path: null, model: null } };
    fake = { argsFile: path.join(tmp.dir, "args.jsonl"), inputFile: path.join(tmp.dir, "input.txt") };
    emitted = [];
    used = [];
    const cli = path.join(FIXTURES, "fake-cli.mjs");
    const viaNode = (a: ProviderAdapter): ProviderAdapter => ({
      ...a,
      statusArgs: [cli, ...a.statusArgs],
      loginArgs: [cli, ...a.loginArgs],
      modelArgs: [cli, ...a.modelArgs],
      run: (job, ctx) => {
        const r = a.run(job, ctx);
        return { ...r, args: [cli, ...r.args] };
      },
    });
    service = new ProviderService({
      settings: () => settings,
      saveSettings: (next) => (settings = next),
      emit: () => {},
      adapters: { antigravity: viaNode(antigravity), codex: viaNode(codex) },
      home,
      env: () => ({ ...(process.env as Record<string, string>), FAKE_CLI: JSON.stringify(fake) }),
    });
    runs = new ProviderRuns({ dir: path.join(tmp.dir, "runs"), service, git: new GitEngine(), emit: (r) => emitted.push(r), record: (r, u) => used.push([r.provider, u]) });
  });
  afterEach(() => tmp.cleanup());

  const start = async (req: Partial<RunRequest> = {}) => (await runs.start({ provider: "antigravity", kind: "ask", prompt: "Prüfe a.ts bitte", cwd, sessionId: "s1", toolUseId: "t1", ...req })).done;
  const imageJob = () => {
    fake.replay = fixture("antigravity-image");
    fake.image = { from: path.join(tmp.dir, "anvil.png"), to: path.join(tmp.dir, "home", ".gemini", "antigravity-cli", "brain", THREAD, "anvil.png") };
    return start({ kind: "image", cwd: undefined, projectId: "p1" });
  };

  it("runs a job, keeps it for the chat card and offers its conversation", async () => {
    fake.replay = fixture("antigravity-read");
    const run = await start();
    expect(run).toMatchObject({ status: "done", error: null, threadId: "6a8a5363-9a3d-4296-9bbf-d2e5cc03ace0", files: [] });
    expect(run.answer).toMatch(/denied/);
    expect(readFileSync(String(fake.inputFile), "utf8")).toContain("Prüfe a.ts bitte");
    expect(emitted.at(-1)).toMatchObject({ id: run.id, status: "done" });
    expect(await runs.byToolUse("s1", "t1")).toEqual(run);
    expect(await runs.lastThread("s1", "antigravity")).toBe(run.threadId);
  });

  it("finds what a writing job changed, also a file that was dirty before, and nothing else", async () => {
    await initRepo(cwd);
    for (const f of ["a.ts", "b.ts", "c.ts"]) writeFileSync(path.join(cwd, f), "1");
    await git(cwd, "add", ".");
    await git(cwd, "commit", "-m", "x");
    writeFileSync(path.join(cwd, "b.ts"), "dirty before");
    writeFileSync(path.join(cwd, "c.ts"), "dirty before, untouched");
    fake.replay = fixture("codex-write");
    fake.write = { "a.ts": "2", "b.ts": "changed again", "neu.ts": "3" };
    await new Promise((r) => setTimeout(r, 20));
    const run = await start({ kind: "task" });
    expect(run.files).toEqual([
      { path: "a.ts", additions: 1, deletions: 1 },
      { path: "b.ts", additions: 1, deletions: 1 },
      { path: "neu.ts", additions: 1, deletions: 0 },
    ]);
    const diff = await runs.diff(run.id, "b.ts");
    expect(diff.lines.filter((l) => l.kind === "add" || l.kind === "del").map((l) => l.text)).toEqual(["dirty before", "changed again"]);
    await expect(runs.diff(run.id, "../b.ts")).rejects.toThrow();
  });

  it("lets several jobs write in a folder and shows each only its own changes", async () => {
    await initRepo(cwd);
    for (const f of ["a.ts", "b.ts"]) writeFileSync(path.join(cwd, f), "1");
    await git(cwd, "add", ".");
    await git(cwd, "commit", "-m", "x");
    const edits = (...files: string[]) => files.map((f) => ({ type: "item.completed", item: { id: f, type: "file_change", status: "completed", changes: [{ path: path.join(cwd, f) }] } }));
    const replay = (name: string, files: string[]) => {
      const file = path.join(tmp.dir, name);
      writeFileSync(file, [{ type: "thread.started", thread_id: name }, ...edits(...files), { type: "item.completed", item: { id: "m", type: "agent_message", text: "ok" } }, { type: "turn.completed" }].map((l) => JSON.stringify(l)).join("\n"));
      return file;
    };
    settings.codex = { enabled: true, path: process.execPath, model: null };
    const job = async (name: string, own: string, delayMs: number) => {
      fake.replay = replay(name, [own, "both.ts"]);
      fake.write = { [own]: name, "both.ts": name };
      fake.delayMs = delayMs;
      return runs.start({ provider: "codex", kind: "task", prompt: name, cwd, sessionId: "s1", toolUseId: name });
    };
    const first = await job("eins", "a.ts", 1500);
    const second = await job("zwei", "b.ts", 1500);
    const [a, b] = await Promise.all([first.done, second.done]);
    expect(a.files.map((f) => f.path)).toEqual(["a.ts", "both.ts"]);
    expect(b.files.map((f) => f.path)).toEqual(["b.ts", "both.ts"]);
    expect([a.shared, b.shared]).toEqual([["both.ts"], ["both.ts"]]);
    expect(a.steps[0]?.detail).toBe("a.ts");
  }, 20_000);

  it("limits how many jobs write in a folder", async () => {
    fake.hang = true;
    const jobs = await Promise.all(["1", "2", "3", "4"].map((prompt) => runs.start({ provider: "antigravity", kind: "task", prompt, cwd })));
    await expect(start({ kind: "task" })).rejects.toThrow();
    await Promise.all(jobs.map((j) => runs.stop(j.run.id)));
    await Promise.all(jobs.map((j) => j.done));
    fake.hang = false;
    fake.replay = fixture("antigravity-write");
    expect((await start({ kind: "task" })).status).toBe("done");
  });

  it("stops with the tool call and with the session", async () => {
    fake.hang = true;
    const ac = new AbortController();
    const a = await runs.start({ provider: "antigravity", kind: "ask", prompt: "eins", cwd, signal: ac.signal });
    ac.abort();
    expect(await a.done).toMatchObject({ status: "stopped", error: null });
    const b = await runs.start({ provider: "antigravity", kind: "ask", prompt: "zwei", cwd, sessionId: "s2" });
    runs.stopSession("s2");
    expect((await b.done).status).toBe("stopped");
  });

  it("calls a run failed that ended early, without an answer or without a sign-in", async () => {
    fake.stderr = "Boom\n";
    fake.exit = 3;
    expect(await start()).toMatchObject({ status: "failed", error: "Boom" });
    fake = { ...fake, stderr: "", exit: 0, replay: fixture("antigravity-write-denied") };
    expect((await start()).status).toBe("failed");
    fake = { ...fake, stderr: "Authentication required. Please visit the URL to log in:\n", hang: true };
    const out = await start();
    expect(out.status).toBe("failed");
    expect(out.error).toMatch(/Antigravity/);
  });

  it("gives up on a tool that says nothing any more", async () => {
    fake.hang = true;
    const quiet = new ProviderRuns({ dir: path.join(tmp.dir, "quiet"), service, git: new GitEngine(), emit: () => {}, silenceMs: 300 });
    const run = await (await quiet.start({ provider: "antigravity", kind: "ask", prompt: "eins", cwd })).done;
    expect(run).toMatchObject({ status: "failed", error: expect.stringMatching(/1/) });
  });

  it("reads what Claude Code did as a helper, without the steps of its subagents", () => {
    const events = replay(claude, "claude-task");
    expect(of(events, "thread")).toEqual([{ type: "thread", id: "c-1" }]);
    expect(of(events, "file")).toEqual([{ type: "file", path: "/work/a.txt" }]);
    expect(of(events, "denied")).toEqual([{ type: "denied", what: "Bash: node -e 1" }]);
    expect(of(events, "step").filter((s) => s.kind !== "say").map((s) => [s.id, s.kind, s.failed ?? null])).toEqual([["t1", "read", null], ["t1", "read", false], ["t2", "edit", null], ["t2", "edit", false], ["t3", "command", null], ["t3", "command", true]]);
    expect(events.at(-1)).toEqual({ type: "end", ok: true, answer: "a.txt enthält jetzt zwei." });
  });

  it("gives Claude Code only reading tools for a question", () => {
    const ask = claude.run(JOB, CTX).args;
    expect(ask[ask.indexOf("--tools") + 1]).toBe("Read,Grep,Glob,WebSearch,WebFetch");
    expect(ask).toContain("--strict-mcp-config");
    const task = claude.run({ ...JOB, write: true, model: "opus", threadId: "c-1" }, CTX).args;
    expect(task).toEqual(expect.arrayContaining(["acceptEdits", "opus", "c-1"]));
    expect(task.join(" ")).not.toMatch(/bypass|skip-permissions/);
  });

  it("offers a leading provider everybody but itself, and Claude to nobody but them", async () => {
    settings.codex = { enabled: true, path: process.execPath, model: null };
    const all = new ProviderService({ settings: () => settings, saveSettings: () => {}, emit: () => {}, home: tmp.dir, adapters: { antigravity, codex }, claude: () => ({ path: process.execPath, model: "opus", effort: null, models: async () => [{ value: "opus", label: "Opus 5.6", efforts: [], defaultEffort: null }] }) });
    expect(all.helpers("claude")).toEqual(["antigravity", "codex"]);
    expect(all.helpers("codex")).toEqual(["claude", "antigravity"]);
    expect(await all.helper("claude", null)).toMatchObject({ program: process.execPath, model: "opus" });
    const t = providerTools({ id: "s1", projectId: "p1", cwd, agent: "codex" }, () => [], () => false, { service: all, runs })!;
    const choices = (name: string) => JSON.stringify(z.toJSONSchema(z.object(t.tools.find((x) => x.name === name)!.shape)));
    expect(choices("ask_provider")).toContain('"claude","antigravity"');
    expect(choices("generate_image")).toContain('"antigravity","codex"');
    expect((await providerNote("Lass das Claude mit Opus 5.6 prüfen", all, [], "codex"))?.choices).toEqual([{ provider: "claude", model: "opus", label: "Opus 5.6" }]);
    expect(await providerNote("Lass das Claude prüfen", all, [])).toBeNull();
    expect(await providerNote("Mach das mit Codex", all, [], "codex")).toBeNull();
  });

  it("starts nothing of a provider until a message names it, and keeps its models", async () => {
    const calls = () => (existsSync(String(fake.argsFile)) ? readFileSync(String(fake.argsFile), "utf8").trim().split("\n").length : 0);
    expect(service.offered()).toEqual(["antigravity"]);
    await providerNote("Bau das Menü um", service, []);
    expect(calls()).toBe(0);
    expect(await service.modelsOf("antigravity")).toEqual([{ value: "model-a", label: "Model A", efforts: [], defaultEffort: null }]);
    const asked = calls();
    expect(await service.modelsOf("antigravity")).toHaveLength(1);
    expect(calls()).toBe(asked);
  });

  it("shares plan readings until a turn finishes or a window resets", async () => {
    let now = Date.parse("2026-12-23T10:00:00Z");
    const resetsAt = new Date(now + 30_000).toISOString();
    let reads = 0;
    const account = async () => ({ plan: "plus", account: null, windows: [{ minutes: 300, scope: null, utilization: ++reads, resetsAt }] });
    const service = new ProviderService({
      settings: () => ({ ...settings, codex: { ...settings.antigravity } }),
      saveSettings: () => {}, emit: () => {}, home: tmp.dir, now: () => now,
      adapters: { codex: { ...codex, account }, antigravity },
    });
    const read = async () => (await service.usageFor("codex", false)).windows[0]!.utilization;
    expect(await Promise.all([read(), read()])).toEqual([1, 1]);
    now += 5_000;
    service.noteWork("codex");
    expect(await read()).toBe(2);
    now += 26_000;
    expect(await read()).toBe(3);
    expect(await read()).toBe(3);
  });

  it("says where a window is heading once there are readings, next to Claude's", async () => {
    let now = Date.parse("2026-12-23T10:00:00Z");
    let utilization = 20;
    const db = new Db(path.join(tmp.dir, "usage.db"));
    const resetsAt = new Date(now + 4 * 3_600_000).toISOString();
    const account = async () => ({ plan: "plus", account: null, windows: [{ minutes: 300, scope: null, utilization, resetsAt }] });
    const cli = path.join(FIXTURES, "fake-cli.mjs");
    const service = new ProviderService({
      settings: () => ({ ...settings, codex: { ...settings.antigravity } }),
      saveSettings: () => {},
      emit: () => {},
      home: tmp.dir,
      now: () => now,
      samples: { add: (s, at) => db.addUsageSamples(s, 0, at), list: (since) => db.listUsageSamples(since) },
      env: () => ({ ...(process.env as Record<string, string>), FAKE_CLI: "{}" }),
      adapters: { codex: { ...codex, statusArgs: [cli, "login"], modelArgs: [cli, "models"], account }, antigravity },
    });
    for (let i = 0; i < 2; i++) {
      expect((await service.usageFor("codex", true)).windows[0]!.forecast).toBeUndefined();
      now += 10 * 60_000;
      utilization += 10;
    }
    expect((await service.usageFor("codex", true)).windows[0]!.forecast).toEqual({ outcome: "limit", limitAt: "2026-12-23T11:20:00.000Z", perHour: 60 });
    expect(new Set(db.listUsageSamples(0).map((s) => s.key))).toEqual(new Set(["codex :300"]));
    db.close();
  });

  it("starts a project's sessions with the project's model, else with the one for all projects", () => {
    const all = { codex: { enabled: true, path: null, model: "gpt-a", effort: "high" }, antigravity: { enabled: true, path: null, model: null } };
    expect(providerDefaults("codex", {}, all)).toEqual({ model: "gpt-a", effort: "high" });
    expect(providerDefaults("codex", { providerModels: { codex: { model: null, effort: "low" } } }, all)).toEqual({ model: "gpt-a", effort: "low" });
    // the level for all projects was meant for the model there
    expect(providerDefaults("codex", { providerModels: { codex: { model: "gpt-b", effort: null } } }, all)).toEqual({ model: "gpt-b", effort: null });
    expect(providerDefaults("antigravity", { providerModels: { codex: { model: "gpt-b", effort: null } } }, all)).toEqual({ model: null, effort: null });
  });

  it("has the last usage at once, also after a restart, without the account in the file", async () => {
    const usageFile = path.join(tmp.dir, "usage.json");
    const make = () => new ProviderService({ settings: () => settings, saveSettings: () => {}, emit: () => {}, home: tmp.dir, usageFile, env: () => ({ ...(process.env as Record<string, string>), FAKE_CLI: "{}" }), adapters: { codex, antigravity: { ...antigravity, statusArgs: [path.join(FIXTURES, "fake-cli.mjs"), "login"], modelArgs: [path.join(FIXTURES, "fake-cli.mjs"), "models"], account: async () => ({ plan: null, account: "a@example.invalid", windows: [{ minutes: 300, scope: null, utilization: 12, resetsAt: null }] }) } } });
    const first = make();
    expect(await first.knownUsage()).toEqual([]);
    const [u] = await first.usage();
    expect(u).toMatchObject({ provider: "antigravity", account: "a@example.invalid" });
    expect(await first.knownUsage()).toEqual([u]);
    expect(await make().knownUsage()).toEqual([{ ...u, account: null }]);
    setLanguage("en");
    expect((await make().knownUsage())[0]!.windows[0]!.label).toBe("5 hours");
    setLanguage("de");
    settings.antigravity.enabled = false;
    expect(await make().knownUsage()).toEqual([]);
  });

  it("switches a provider on once the sign-in worked, not when it failed", async () => {
    settings.codex = { enabled: false, path: process.execPath, model: null };
    const on: string[] = [];
    const cli = path.join(FIXTURES, "fake-cli.mjs");
    const s = new ProviderService({
      settings: () => settings,
      saveSettings: (next) => (settings = next),
      emit: () => {},
      switchedOn: (id) => on.push(id),
      home: tmp.dir,
      adapters: { antigravity, codex: { ...codex, loginArgs: [cli, "login"], statusArgs: [cli, "login"], modelArgs: [cli, "models"] } },
      env: () => ({ ...(process.env as Record<string, string>), FAKE_CLI: JSON.stringify(fake) }),
    });
    fake.signedOut = true;
    await s.login("codex");
    await vi.waitFor(async () => expect((await s.state("codex")).setup.phase).toBe("error"), 10_000);
    expect(settings.codex.enabled).toBe(false);
    fake.signedOut = false;
    await s.login("codex");
    await vi.waitFor(async () => expect((await s.state("codex")).setup.phase).toBe("done"), 10_000);
    expect(settings.codex.enabled).toBe(true);
    expect(on).toEqual(["codex"]);
  });

  it("refuses a provider that is switched off or signed out", async () => {
    await expect(start({ provider: "codex" })).rejects.toThrow(/Codex/);
    fake.signedOut = true;
    await expect(start()).rejects.toThrow(/Antigravity/);
  });

  it("keeps the image, saves it into a project and deletes it", async () => {
    const run = await imageJob();
    expect(run).toMatchObject({ status: "done", images: [{ width: 1, height: 1, mediaType: "image/png", projectId: "p1", savedAs: null }] });
    const id = run.images[0]!.id;
    expect((await runs.readImage(id)).base64).toBe(PNG.toString("base64"));
    const target = path.join(cwd, "public", "hero.png");
    await runs.saveImage(id, target);
    expect(readFileSync(target).equals(PNG)).toBe(true);
    expect((await runs.images({ limit: 5 }))[0]!.savedAs).toBe(target);
    await runs.deleteImage(id);
    await expect(runs.readImage(id)).rejects.toThrow();
    expect(existsSync(target)).toBe(true);
  });

  it("does not take an image of an earlier turn for the new one", async () => {
    const run = await imageJob();
    expect(run.images).toHaveLength(1);
    delete fake.image;
    const { utimesSync } = await import("node:fs");
    utimesSync(path.join(tmp.dir, "home", ".gemini", "antigravity-cli", "brain", THREAD, "anvil.png"), 1, 1);
    expect(await start({ kind: "image", cwd: undefined })).toMatchObject({ status: "failed", images: [] });
  });

  describe("tools for Claude", () => {
    let tags: string[];
    let planning: boolean;
    beforeEach(() => {
      tags = [];
      planning = false;
    });
    const tools = () => providerTools({ id: "s1", projectId: "p1", cwd }, () => tags, () => planning, { service, runs });
    const tool = (name: string) => tools()!.tools.find((t) => t.name === name)!;

    it("offers them only with a provider switched on and without a tag FORGE cannot enforce there", () => {
      expect(tools()!.tools.map((t) => [t.name, t.autoAllow])).toEqual([
        ["ask_provider", true],
        ["delegate_task", false],
        ["generate_image", false],
      ]);
      for (const t of ["no-network", "project-files-only"]) {
        tags = [t];
        expect(tools(), t).toBeNull();
      }
      tags = [];
      settings.antigravity.enabled = false;
      expect(tools()).toBeNull();
    });

    it("changes nothing in plan mode, where Claude Code would not ask", async () => {
      planning = true;
      expect(tools()!.tools.every((t) => t.parallel)).toBe(true);
      await expect(tool("delegate_task").run({ task: "Ändere a.ts auf 42" })).rejects.toThrow(/plan/i);
      await expect(tool("generate_image").run({ prompt: "Ein Amboss" })).rejects.toThrow(/plan/i);
      fake.replay = fixture("antigravity-read");
      expect(await tool("ask_provider").run({ task: "Prüfe die Datei a.ts" })).toContain("Antigravity");
    });

    it("holds to a tag set while the session runs", async () => {
      const ask = tool("ask_provider");
      tags = ["no-network"];
      await expect(ask.run({ task: "Prüfe die Datei a.ts" })).rejects.toThrow(/no-network/);
    });

    it("tells Claude the answer and the changed files", async () => {
      fake.replay = fixture("antigravity-write");
      fake.write = {};
      const out = await tool("delegate_task").run({ task: "Ändere a.ts auf 42" }, { toolUseId: "t9" });
      expect(out).toContain("succeeded");
      expect((await runs.byToolUse("s1", "t9"))?.prompt).toBe("Ändere a.ts auf 42");
      expect(used).toEqual([["antigravity", { inputTokens: 16635, outputTokens: 837, cacheReadTokens: 19477, cacheWriteTokens: 0 }]]);
      // The list of terminal conversations leaves out what FORGE ordered itself.
      expect(await runs.ownThreads()).toContain((await runs.byToolUse("s1", "t9"))?.threadId);
    });

    it("hands the work to the provider and model the user names", async () => {
      const out = await providerNote("Bau das mit Antigravity Model A", service, []);
      expect(out?.choices).toEqual([{ provider: "antigravity", model: "model-a", label: "Model A" }]);
      expect(out?.note).toMatch(/provider "antigravity", model "model-a"/);
      expect(out?.note).toContain("delegate_task");
      expect((await providerNote("Bau das mit Anti-Gravty", service, []))?.choices).toMatchObject([{ provider: "antigravity" }]);
      // Taken out by the user: nobody is chosen, and Claude is told so.
      const word = await providerNote("Schreib über Antigravity", service, [], "claude", [{ start: 13, end: 24 }]);
      expect(word?.choices).toEqual([]);
      expect(word?.note).toContain("Antigravity ist hier nur ein Wort");
      expect(await providerNote("Bau das mit Codex", service, [])).toBeNull();
      expect(await providerNote("Bau das mit Antigravity", service, ["no-network"])).toBeNull();
      expect(await providerNote("Bau das", service, [])).toBeNull();
    });

    it("saves the image where Claude asks and shows it", async () => {
      await imageJob();
      const out = await tool("generate_image").run({ prompt: "Ein Amboss", save_to: "public/anvil" });
      expect(out).toMatchObject({ text: expect.stringContaining("public/anvil.png"), images: [{ mimeType: "image/png" }] });
      expect(existsSync(path.join(cwd, "public", "anvil.png"))).toBe(true);
      const again = await tool("generate_image").run({ prompt: "Ein Amboss", save_to: "public/anvil" });
      expect(again).toMatchObject({ text: expect.stringMatching(/Not saved|Nicht im Projekt/) });
      await expect(tool("generate_image").run({ prompt: "Ein Amboss", save_to: "../raus" })).rejects.toThrow();
    });
  });
});
