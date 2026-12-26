import { describe, expect, it, vi } from "vitest";
import { AGENT_IDS, type Project } from "@forge/protocol";
import { startsDevServer } from "../src/devtools/own-server.js";
import { envLine } from "../src/devtools/env-text.js";
import { parseDotenv } from "../src/devtools/dev-tools.js";
import { PHONE_TOOLS, type PhoneToolset } from "../src/phone/tools.js";
import { commandsIn } from "../src/sessions/approvals.js";
import { CONTROL_AREAS, controlTools, needsUser, onlyReads } from "../src/sessions/forge-control.js";
import { forgeSessionTools, type ForgeToolDeps } from "../src/sessions/forge-tools.js";
import type { SessionRecord } from "../src/persistence/db.js";

describe("forge_info and forge_control", () => {
  const calls: string[] = [];
  const toolset = new Proxy({}, { get: (_t, name) => async (...a: unknown[]) => (calls.push(`${String(name)} ${JSON.stringify(a)}`), "ok") }) as PhoneToolset;
  const setup = (allow: boolean) => {
    calls.length = 0;
    const confirm = vi.fn(async () => allow);
    const [info, control] = controlTools("s1", { toolset: () => toolset, confirm });
    return { info: info!, control: control!, confirm };
  };

  it("reaches every part of the phone except answering approvals and what only a call has", () => {
    expect(PHONE_TOOLS.map((t) => t.name).filter((n) => !CONTROL_AREAS.includes(n))).toEqual(["respond", "knowledge", "remember", "call_back", "hang_up"]);
  });

  it("explains an area, reads, and changes nothing over forge_info", async () => {
    const { info } = setup(true);
    expect(await info.run({ area: "git" })).toMatch(/action \(string\): status \| log/);
    expect(await info.run({ area: "git", args: '{"action":"status","project":"web"}' })).toBe("ok");
    expect(await info.run({ area: "git", args: '{"action":"commit","project":"web"}' })).toMatch(/^Nicht ausgeführt/);
    expect(await info.run({ area: "forge_settings", args: '{"sounds":false}' })).toMatch(/^Nicht ausgeführt/);
    expect(calls).toHaveLength(1);
    await expect(info.run({ area: "git", args: "status" })).rejects.toThrow(/JSON-Objekt/);
  });

  it("changes what the user could click, and asks them before it loosens a rule", async () => {
    const yes = setup(true);
    await yes.control.run({ area: "forge_settings", args: '{"sounds":false}' });
    expect(yes.confirm).not.toHaveBeenCalled();
    await yes.control.run({ area: "forge_settings", args: '{"policy_rule":"git-force-push","policy_rule_on":false}' });
    expect(yes.confirm).toHaveBeenCalledOnce();
    expect(calls).toHaveLength(2);

    const no = setup(false);
    expect(await no.control.run({ area: "project", args: '{"action":"settings","project":"web","profile":"autonomous"}' })).toMatch(/^Abgelehnt/);
    expect(calls).toEqual([]);
  });

  it("knows what loosens the rules", () => {
    expect(needsUser("session_settings", { session: "S1", permission_mode: "bypassPermissions" })).toBe(true);
    expect(needsUser("session_settings", { session: "S1", effort: "high" })).toBe(false);
    expect(needsUser("project_automation", { tag: "sandbox-only", on: false })).toBe(true);
    expect(needsUser("project_automation", { tag: "auto-commit", on: false })).toBe(false);
    expect(needsUser("git", { action: "push", allow_protected: true })).toBe(true);
    expect(needsUser("remote_control", { action: "on" })).toBe(true);
    expect(onlyReads("project_automation", { project: "web", tag: "auto-commit" })).toBe(true);
    expect(onlyReads("project_automation", { project: "web", tag: "auto-commit", on: true })).toBe(false);
  });
});

it("finds the commands FORGE is asked to run later, for the blocklist", () => {
  expect(commandsIn("mcp__forge__dev_settings", { dev_command: "a", processes: [{ name: "x", command: "b" }], env_set: ["C=c"] })).toEqual(["a", "b"]);
  expect(commandsIn("mcp__forge__forge_control", { area: "project", args: '{"action":"settings","test_command":"rm -rf ~"}' })).toEqual(["rm -rf ~"]);
  expect(commandsIn("mcp__other__run", { command: "a" })).toEqual([]);
});

describe("every provider gets the same FORGE", () => {
  const project = { id: "p1", parentId: null, exists: false, gitEnabled: true, tags: [], testCommand: null, name: "web" } as unknown as Project;
  const deps = {
    agents: { parent: () => null, children: () => [] },
    projects: { get: () => project, all: () => [project] },
    finisher: { finish: async () => ({ message: "" }) },
    db: { getSettings: () => ({ limitWarnings: true }) },
    usage: async () => "",
    report: async () => "",
    admin: { rpc: async () => ({}), confirm: async () => true },
    control: { toolset: () => ({}), confirm: async () => true },
    emit: () => {},
  } as unknown as ForgeToolDeps;

  it("the same tools with the same inputs, whoever leads the session", () => {
    const of = AGENT_IDS.map((agent) => forgeSessionTools({ id: "s1", projectId: "p1", cwd: "/tmp/web", ...(agent === "claude" ? {} : { agent }) } as SessionRecord, deps));
    const shape = (x: (typeof of)[number]) => x.tools.map((t) => ({ name: t.name, autoAllow: t.autoAllow, inputs: Object.keys(t.shape) }));
    expect(shape(of[0]!).map((t) => t.name)).toEqual(expect.arrayContaining(["start_agent", "finish_agent", "manage_projects", "forge_info", "forge_control", "usage_status", "daily_report"]));
    for (const other of of.slice(1)) {
      expect(shape(other)).toEqual(shape(of[0]!));
      expect(other.context.split("\n")).toHaveLength(of[0]!.context.split("\n").length);
    }
  });
});

describe("a dev server started past FORGE", () => {
  const dir = process.cwd();
  const own = (command: string, dev = "pnpm dev") => startsDevServer(command, dev, dir);

  it("is recognised, also behind other commands and in the background", () => {
    for (const c of ["pnpm dev", "npm run dev", "PORT=3000 pnpm dev", "pnpm install && pnpm dev", "nohup pnpm dev > /tmp/dev.log 2>&1 &", "npx next dev", "pnpm exec vite", "pnpm dev & sleep 5", `cd "${dir}" && pnpm dev`, "timeout 20 pnpm dev", "python manage.py runserver"]) expect(own(c), c).not.toBeNull();
    expect(own("make serve", "make serve")).toBe("make serve");
  });

  it("is something else in another folder or with settings of its own", () => {
    for (const c of ["pnpm build", "vite build", "pnpm exec vite --config preview.config.mjs", "pnpm dev --port 4000", "cd ../other && pnpm dev", "pnpm --filter web dev", "echo pnpm dev", "git commit -m 'pnpm dev'", "next dev --help"]) expect(own(c), c).toBeNull();
  });
});

it("writes variables so that they are read back the same", () => {
  for (const v of ["abc", "a b", "x#y", 'say "hi"', "zeile1\nzeile2", "it's", ""]) expect(parseDotenv(envLine("X", v)).X).toBe(v);
});
