import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ProviderRun, ProvidersSettings } from "@forge/protocol";
import { GitEngine } from "../src/git/git.js";
import { antigravity } from "../src/providers/antigravity.js";
import { codex, innerCommand } from "../src/providers/codex.js";
import { resolveImageTarget } from "../src/providers/image-target.js";
import { ProviderRuns, type RunRequest } from "../src/providers/provider-runs.js";
import { providerEnv, ProviderService } from "../src/providers/provider-service.js";
import type { ProviderAdapter, ProviderEvent, ProviderJob } from "../src/providers/types.js";
import { providerTools } from "../src/sessions/provider-tools.js";
import { git, initRepo, tempDir } from "./helpers.js";

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures", "providers");
const fixture = (name: string) => path.join(FIXTURES, `${name}.jsonl`);

function replay(adapter: ProviderAdapter, name: string): ProviderEvent[] {
  const read = adapter.reader();
  return readFileSync(fixture(name), "utf8").split("\n").filter(Boolean).flatMap((l) => read(JSON.parse(l) as Record<string, unknown>));
}
const of = <T extends ProviderEvent["type"]>(events: ProviderEvent[], type: T) => events.filter((e): e is Extract<ProviderEvent, { type: T }> => e.type === type);

const JOB: ProviderJob = { prompt: "Prüfe a.ts", write: false, image: false, model: null, threadId: null, references: [] };
const CTX = { platform: "win32" as const, home: "/nobody", cwd: "/work", env: {}, logFile: "/tmp/tool.log" };

describe("recorded output of the providers' tools", () => {
  it("reads a read-only run of Antigravity whose writes were refused", () => {
    const e = replay(antigravity, "antigravity-read");
    expect(of(e, "thread")).toEqual([{ type: "thread", id: "6a8a5363-9a3d-4296-9bbf-d2e5cc03ace0" }]);
    expect(of(e, "file")).toEqual([]);
    expect(of(e, "step").map((s) => s.kind)).toEqual(expect.arrayContaining(["read", "edit", "command"]));
    expect(of(e, "denied").length).toBeGreaterThan(0);
    expect(of(e, "end")).toEqual([{ type: "end", ok: true, answer: expect.stringMatching(/denied/) }]);
  });

  it("names the file Antigravity changed and what it was not allowed to write", () => {
    const e = replay(antigravity, "antigravity-write-denied");
    expect(of(e, "file").map((f) => f.path)).toEqual([expect.stringMatching(/a\.ts$/)]);
    expect(of(e, "denied")[0]!.what).toMatch(/outside-ag-rw\.txt$/);
    expect(of(e, "end")).toEqual([{ type: "end", ok: true, answer: null }]);
  });

  it("shows Antigravity's image subagent as an image step", () => {
    expect(of(replay(antigravity, "antigravity-image"), "step").every((s) => s.kind === "image")).toBe(true);
  });

  it("reads a writing run of Codex: final answer, changed files, commands without their shell", () => {
    const e = replay(codex, "codex-write");
    expect(of(e, "file").map((f) => f.path)).toEqual([expect.stringMatching(/a\.ts$/)]);
    expect(of(e, "text").at(-1)!.text).toMatch(/access denied/);
    expect(of(e, "step").some((s) => s.kind === "command" && /powershell/i.test(s.detail))).toBe(false);
    expect(of(e, "end")).toEqual([{ type: "end", ok: true, answer: null }]);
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
  let limit: number;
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
    limit = 0;
    const cli = path.join(FIXTURES, "fake-cli.mjs");
    const viaNode = (a: ProviderAdapter): ProviderAdapter => ({
      ...a,
      statusArgs: [cli, ...a.statusArgs],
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
    runs = new ProviderRuns({ dir: path.join(tmp.dir, "runs"), service, git: new GitEngine(), imagesPerDay: () => limit, emit: (r) => emitted.push(r) });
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
    expect(run.files).toEqual(["a.ts", "b.ts", "neu.ts"]);
  });

  it("lets only one job write in a folder", async () => {
    fake.hang = true;
    const first = await runs.start({ provider: "antigravity", kind: "task", prompt: "eins", cwd });
    await expect(start({ kind: "task" })).rejects.toThrow();
    await runs.stop(first.run.id);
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
    const quiet = new ProviderRuns({ dir: path.join(tmp.dir, "quiet"), service, git: new GitEngine(), imagesPerDay: () => 0, emit: () => {}, silenceMs: 300 });
    const run = await (await quiet.start({ provider: "antigravity", kind: "ask", prompt: "eins", cwd })).done;
    expect(run).toMatchObject({ status: "failed", error: expect.stringMatching(/1/) });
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

  it("stops at the daily limit, also for images asked for at the same time", async () => {
    limit = 1;
    const both = await Promise.allSettled([imageJob(), imageJob()]);
    expect(both.filter((r) => r.status === "fulfilled").length).toBeLessThanOrEqual(1);
    limit = 2;
    if (!both.some((r) => r.status === "fulfilled")) await imageJob();
    expect((await imageJob()).status).toBe("done");
    await expect(imageJob()).rejects.toThrow(/2/);
  });

  describe("tools for Claude", () => {
    let tags: string[];
    beforeEach(() => (tags = []));
    const tools = () => providerTools({ id: "s1", projectId: "p1", cwd }, () => tags, { service, runs, imageProvider: () => null });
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
