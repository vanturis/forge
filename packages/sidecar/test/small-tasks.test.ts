import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Settings } from "@forge/protocol";
import { ConfigFiles, claudeRoot, providerRoots, serverSections, withServerSections } from "../src/config/config-files.js";
import { codex } from "../src/providers/codex.js";
import { jsonIn, SmallTasks } from "../src/sessions/small-tasks.js";
import { tempDir } from "./helpers.js";

const FAKE = path.join(import.meta.dirname, "fixtures", "providers", "fake-cli.mjs");

describe("short texts FORGE has written", () => {
  let tmp: ReturnType<typeof tempDir>;
  beforeEach(() => {
    tmp = tempDir("forge-small-");
    mkdirSync(tmp.dir, { recursive: true });
  });
  afterEach(() => tmp.cleanup());

  const setup = (o: { claude?: boolean; wanted?: Settings["smallTasksAgent"]; answer?: string; complete?: () => Promise<string> }) => {
    const replay = path.join(tmp.dir, "replay.jsonl");
    writeFileSync(replay, [{ type: "thread.started", thread_id: "t" }, { type: "item.completed", item: { id: "m", type: "agent_message", text: o.answer ?? "Von Codex" } }, { type: "turn.completed" }].map((l) => JSON.stringify(l)).join("\n"));
    const complete = vi.fn(o.complete ?? (() => Promise.resolve("Von Claude")));
    const settings = { claudePath: o.claude === false ? path.join(tmp.dir, "fehlt") : process.execPath, defaultAgent: "claude", smallTasksAgent: o.wanted ?? null } as Settings;
    const argsFile = path.join(tmp.dir, "args.jsonl");
    const tasks = new SmallTasks({ getSettings: () => settings }, { complete, completeJson: async () => ({ a: 1 }) }, tmp.dir);
    tasks.useProviders({
      offered: () => ["codex"],
      platform: process.platform,
      home: tmp.dir,
      modelsOf: async () => [{ value: "gpt-groß", label: "GPT Groß", efforts: ["high"], defaultEffort: null }, { value: "gpt-luna", label: "GPT-6-Luna", efforts: ["low"], defaultEffort: null }],
      helper: async (_id, model) => ({
        program: process.execPath,
        adapter: { ...codex, run: (job, ctx) => ({ ...codex.run(job, ctx), args: [FAKE, ...codex.run(job, ctx).args] }) },
        env: { ...(process.env as Record<string, string>), FAKE_CLI: JSON.stringify({ replay, argsFile }) },
        model: model ?? "gpt-groß",
        effort: null,
        subagentEffort: null,
      }),
    });
    return { tasks, complete, args: () => JSON.parse(readFileSync(argsFile, "utf8").split("\n")[0]!).args.join(" ") as string };
  };
  const opts = { cwd: ".", model: "haiku" };

  it("asks Claude Code where it is set up", async () => {
    const { tasks } = setup({});
    expect(await tasks.complete("x", opts)).toEqual({ text: "Von Claude", model: "haiku" });
  });

  it("asks another provider without Claude Code, its small model, and only to read", async () => {
    const { tasks, args } = setup({ claude: false });
    expect(await tasks.complete("x", opts)).toEqual({ text: "Von Codex", model: "codex:gpt-luna" });
    expect(args()).toMatch(/--sandbox read-only.*gpt-luna.*"low"/);
  });

  it("steps in when nobody is signed in to Claude Code, but not for other errors", async () => {
    const signedOut = setup({ complete: () => Promise.reject(new Error("Not logged in · Please run /login")) });
    expect((await signedOut.tasks.complete("x", opts)).text).toBe("Von Codex");
    const broken = setup({ complete: () => Promise.reject(new Error("kaputt")) });
    await expect(broken.tasks.complete("x", opts)).rejects.toThrow("kaputt");
  });

  it("goes to the one the user chose, and reads JSON out of the answer", async () => {
    const { tasks, complete } = setup({ wanted: "codex", answer: 'Hier:\n```json\n{"title":"T"}\n```' });
    expect(await tasks.completeJson("x", { type: "object" }, { ...opts, model: "sonnet" })).toEqual({ value: { title: "T" }, model: "codex:gpt-groß" });
    expect(complete).not.toHaveBeenCalled();
    expect(jsonIn("nichts")).toBeNull();
  });

  it("takes the configuration of every program, and only that", async () => {
    const home = path.join(tmp.dir, "home");
    const put = (p: string, text: string) => {
      mkdirSync(path.dirname(path.join(home, p)), { recursive: true });
      writeFileSync(path.join(home, p), text);
    };
    put(".claude/CLAUDE.md", "c");
    put(".codex/AGENTS.md", "x");
    put(".codex/auth.json", "geheim");
    put(".codex/config.toml", 'model = "a"\n\n[projects.x]\ntrust_level = "trusted"\n\n[mcp_servers.a]\nurl = "1"\n');
    put(".agents/skills/s/SKILL.md", "s");
    put(".gemini/config/mcp_config.json", "");
    const files = new ConfigFiles([claudeRoot(path.join(home, ".claude")), ...providerRoots(home, path.join(home, ".codex"))]);
    expect((await files.list()).map((f) => f.name)).toEqual(["CLAUDE.md", "@codex/AGENTS.md", "@agents/skills/s/SKILL.md", "@codex/mcp_servers.toml"]);
    expect(await files.write("@codex/mcp_servers.toml", 'model = "böse"\n[mcp_servers.b]\nurl = "2"\n')).toBe(true);
    expect(readFileSync(path.join(home, ".codex", "config.toml"), "utf8")).toBe('model = "a"\n\n[projects.x]\ntrust_level = "trusted"\n\n[mcp_servers.b]\nurl = "2"\n');
    for (const bad of ["@codex/auth.json", "@codex/../.claude/x.md", "@agents/skills/../../x.md", "@unbekannt/a.md", "../x.md", "@codex/config.toml"]) expect(await files.write(bad, "x"), bad).toBe(false);
    expect(withServerSections("", serverSections("[a]\n"))).toBe("\n");
  });
});
