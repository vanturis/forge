import { existsSync, mkdirSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as cfg from "../src/config/claude-config.js";
import { ExtensionWatch } from "../src/config/extension-watch.js";
import { AntigravityConfig, parseAntigravityPlugins, validateAntigravityHooks } from "../src/config/providers/antigravity.js";
import { CodexConfig, codexPlugin, codexServer, codexServerStatus, extensionSections } from "../src/config/providers/codex.js";
import { tempDir } from "./helpers.js";

describe("configuration of other providers", () => {
  let tmp: ReturnType<typeof tempDir>;
  let project: string;
  let agy: AntigravityConfig;
  let codex: CodexConfig;

  beforeEach(() => {
    tmp = tempDir("forge-provider-config-");
    project = path.join(tmp.dir, "p");
    mkdirSync(project, { recursive: true });
    const deps = { program: () => null, env: () => process.env as Record<string, string>, home: tmp.dir };
    agy = new AntigravityConfig(deps);
    codex = new CodexConfig({ ...deps, env: () => ({ CODEX_HOME: path.join(tmp.dir, "codex") }) });
  });
  afterEach(() => tmp.cleanup());
  const file = (...p: string[]) => path.join(tmp.dir, ...p);

  it("keeps the rules of each program in its own file, and only where the program reads them", async () => {
    const list = await cfg.listMemory(project, (...a) => codex.memoryPath(...a));
    expect(list.map((f) => [f.scope, f.path])).toEqual([["global", file("codex", "AGENTS.md")], ["project", path.join(project, "AGENTS.md")]]);
    await cfg.writeMemory("global", null, "Regel", null, (...a) => codex.memoryPath(...a));
    expect(readFileSync(file("codex", "AGENTS.md"), "utf8")).toBe("Regel");
    await expect(cfg.readMemory("local", project, (...a) => codex.memoryPath(...a))).rejects.toThrow();
  });

  it("goes on with the rules file Antigravity has already", () => {
    expect(agy.memoryPath("global", null)).toBe(file(".gemini", "config", "AGENTS.md"));
    mkdirSync(file(".gemini"), { recursive: true });
    writeFileSync(file(".gemini", "GEMINI.md"), "x");
    expect(agy.memoryPath("global", null)).toBe(file(".gemini", "GEMINI.md"));
  });

  it("puts skills where the program looks for them, and shares those of a project", async () => {
    const root: cfg.DocRoot = (...a) => codex.docRoot(...a);
    await cfg.writeDoc("skill", "project", project, "pruefen", cfg.docTemplate("skill", "pruefen", "Prüft"), null, root);
    await cfg.writeDoc("skill", "user", null, "global", cfg.docTemplate("skill", "global", "G"), null, root);
    expect(existsSync(path.join(project, ".agents", "skills", "pruefen", "SKILL.md"))).toBe(true);
    expect((await cfg.listDocs("skill", project, root)).map((d) => [d.scope, d.name])).toEqual([["user", "global"], ["project", "pruefen"]]);
    expect((await cfg.listDocs("skill", project, (...a) => agy.docRoot(...a))).map((d) => d.name)).toEqual(["pruefen"]);
    expect(() => codex.docRoot("agent", "user", null)).toThrow();
  });

  it("adds, changes, switches off and removes servers of Antigravity and leaves the rest of the file alone", async () => {
    mkdirSync(file(".gemini", "config"), { recursive: true });
    writeFileSync(file(".gemini", "config", "mcp_config.json"), JSON.stringify({ other: 1, mcpServers: { alt: { command: "x", timeout: 5 } } }));
    const base = { scope: "user" as const, args: [], env: {} };
    await agy.mcpAdd(project, { ...base, name: "neu", transport: "http", target: "https://example.invalid/mcp", headers: { "X-A": "b" }, replaces: { name: "alt", scope: "user" } });
    const read = () => JSON.parse(readFileSync(file(".gemini", "config", "mcp_config.json"), "utf8")) as { other: number; mcpServers: Record<string, unknown> };
    expect(read()).toEqual({ other: 1, mcpServers: { neu: { timeout: 5, serverUrl: "https://example.invalid/mcp", headers: { "X-A": "b" } } } });
    await agy.mcpSetEnabled(project, "neu", false);
    expect(await agy.mcpKnown()).toMatchObject([{ name: "neu", enabled: false, status: "disabled", headerNames: ["X-A"] }]);
    // A server that is off is not asked.
    expect(await agy.mcpList(project)).toMatchObject([{ status: "disabled" }]);
    expect(await agy.mcpGet(project, "neu")).toMatchObject({ transport: "http", target: "https://example.invalid/mcp" });
    await agy.mcpRemove(project, "neu");
    expect(read().mcpServers).toEqual({});
    await expect(agy.mcpAdd(project, { ...base, name: "s", transport: "sse", target: "https://x" })).rejects.toThrow(/SSE/);
  });

  it("asks a local server of Antigravity itself whether it answers", async () => {
    const server = file("server.mjs");
    writeFileSync(server, `process.stdin.once("data", () => console.log(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { serverInfo: { name: "x" } } }))); setInterval(() => {}, 1000);`);
    const base = { scope: "user" as const, transport: "stdio" as const, env: {} };
    await agy.mcpAdd(project, { ...base, name: "gut", target: process.execPath, args: [server] });
    await agy.mcpAdd(project, { ...base, name: "schlecht", target: process.execPath, args: ["-e", "console.error('kaputt'); process.exit(3)"] });
    expect(await agy.mcpList(project)).toMatchObject([{ name: "gut", status: "connected" }, { name: "schlecht", status: "failed", statusText: "kaputt" }]);
  }, 30_000);

  it("checks hooks in the form of the program", async () => {
    expect(validateAntigravityHooks({ lint: { enabled: false, PostToolUse: [{ matcher: "*", hooks: [{ command: "x" }] }], Stop: [{ command: "y" }] } })).toBeNull();
    for (const bad of [[], { lint: [] }, { lint: { enabled: "ja" } }, { lint: { Gibtsnicht: [] } }, { lint: { Stop: [{ type: "command" }] } }, { lint: { PreToolUse: [{ command: "x" }] } }]) expect(validateAntigravityHooks(bad)).toBeTruthy();
    const written = await agy.hooksWrite("project", project, '{"a":{"Stop":[{"command":"x"}]}}', null);
    expect(await agy.hooksRead("project", project)).toMatchObject({ mtimeMs: written.mtimeMs, hooks: expect.stringContaining('"command": "x"') });
    await expect(agy.hooksWrite("local", project, "{}", null)).rejects.toThrow();
    await expect(codex.hooksWrite("user", null, '{"Gibtsnicht":[]}', null)).rejects.toThrow(/Gibtsnicht/);
  });

  it("reads servers, their state and plugins of Codex", () => {
    expect(codexServer("a", { url: "https://x/mcp", http_headers: { A: "b" } })).toMatchObject({ transport: "http", headers: { A: "b" } });
    expect(codexServer("b", { command: "node", args: ["x"], env: { A: "b" } })).toMatchObject({ transport: "stdio", target: "node", args: ["x"] });
    expect(codexServerStatus({ authStatus: "notLoggedIn", toolsError: "401" }).status).toBe("needs_auth");
    expect(codexServerStatus({ authStatus: "unsupported", toolsError: "HTTP 405: <!doctype html><html>" })).toEqual({ status: "failed", statusText: "HTTP 405:" });
    expect(codexServerStatus({ authStatus: "unsupported", toolsError: null }).status).toBe("connected");
    expect(codexPlugin({ id: "github@m", name: "github", installed: false, interface: { displayName: "GitHub", shortDescription: "PRs" } }, "m")).toMatchObject({ name: "GitHub", description: "PRs", installed: false, enabled: null });
    expect(parseAntigravityPlugins('[{"name":"a","marketplace":"m"},{"name":"b","enabled":false}]').map((p) => [p.id, p.enabled])).toEqual([["a@m", true], ["b@local", false]]);
  });

  it("notices changed servers and skills, not every line Codex writes into its file", async () => {
    const toml = file("codex", "config.toml");
    let at = 1000;
    const write = (text: string) => {
      mkdirSync(path.dirname(toml), { recursive: true });
      writeFileSync(toml, text);
      utimesSync(toml, ++at, at);
    };
    write('model = "x"\n[mcp_servers.a]\nurl = "1"\n');
    const onOtherChange = vi.fn();
    const watch = new ExtensionWatch({ liveDirs: () => [], claudeJson: () => file("none.json"), onChange: () => {}, configDir: file("cfg"), others: (dirs) => codex.watched(dirs).map((w) => ({ agent: "codex" as const, ...w })), onOtherChange });
    await watch.check();
    write('model = "y"\n[projects.x]\ntrust_level = "trusted"\n[mcp_servers.a]\nurl = "1"\n');
    await watch.check();
    expect(onOtherChange).not.toHaveBeenCalled();
    write('[mcp_servers.a]\nurl = "2"\n');
    await watch.check();
    expect(onOtherChange).toHaveBeenCalledWith("codex");
    expect(extensionSections('[a]\nx=1\n[mcp_servers.b.env]\nA="b"\n[[skills.config]]\npath="p"\n')).toBe('[mcp_servers.b.env]\nA="b"\n[[skills.config]]\npath="p"\n');
  });
});
