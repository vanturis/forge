import { mkdirSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi, onTestFinished } from "vitest";
import { AGENT_FEATURES, type ServerEvent } from "@forge/protocol";
import type { ApprovalRequest, ClaudeRuntime, RuntimeSession } from "../src/claude/runtime.js";
import { Normalizer } from "../src/claude/normalize.js";
import { GitEngine } from "../src/git/git.js";
import { Db } from "../src/persistence/db.js";
import { PROFILES } from "../src/policy/profiles.js";
import { ProjectManager } from "../src/projects/project-manager.js";
import { ApprovalGate, denyPending } from "../src/sessions/approvals.js";
import type { LiveSession } from "../src/sessions/live-session.js";
import { PermissionModes } from "../src/sessions/permission-mode.js";
import { RemoteBridge } from "../src/sessions/remote-bridge.js";
import { SessionCore } from "../src/sessions/session-core.js";
import type { TurnAutomation } from "../src/sessions/turn-automation.js";
import { TurnDispatch, type TurnHost } from "../src/sessions/turns.js";
import { buildTitlePrompt, cleanTitle, isTitleWorthy } from "../src/sessions/titles.js";
import { RuntimeCatalog } from "../src/sessions/runtime-catalog.js";
import { toolActivity } from "../src/sessions/task-activity.js";
import { tempDir } from "./helpers.js";

let t: ReturnType<typeof tempDir>;
let db: Db;
let core: SessionCore;
const SID = "s1";

beforeEach(async () => {
  t = tempDir();
  const dir = path.join(t.dir, "proj");
  mkdirSync(dir, { recursive: true });
  db = new Db(path.join(t.dir, "forge.db"));
  const project = await new ProjectManager(db, new GitEngine(), () => "balanced").import(dir);
  const now = new Date().toISOString();
  db.insertSession({
    id: SID,
    projectId: project.id,
    claudeSessionId: null,
    cwd: dir,
    title: "x",
    model: null,
    effort: null,
    profile: "balanced",
    permissionMode: "acceptEdits",
    status: "running",
    apiKeySource: null,
    createdAt: now,
    updatedAt: now,
    lastError: null,
  });
  core = new SessionCore(db, () => {});
});
afterEach(() => {
  db.close();
  t.cleanup();
});

function liveSession(rt: Partial<RuntimeSession> = {}): LiveSession {
  const live: LiveSession = {
    agent: "claude",
    rt: { close: () => {}, kill: () => {}, setPermissionMode: async () => {}, ...rt } as RuntimeSession,
    normalizer: new Normalizer(),
    pending: new Map(),
    profile: PROFILES.balanced,
    projectDir: path.join(t.dir, "proj"),
    interrupting: false,
    closing: false,
    turnActive: true,
    ended: Promise.resolve(),
    markEnded: () => {},
    seenUuids: new Set(),
    remoteTurn: null,
    background: new Map(),
    subagents: new Map(),
    taskToolUse: new Map(),
    context: null,
    suggestion: null,
    retry: null,
    thinkingTokens: null,
    thinkingBlock: 0,
    thinkingPublishedAt: 0,
    cliTurn: false,
    reloadPending: false,
    pluginsMissing: false,
    startupFailure: null,
  };
  core.live.set(SID, live);
  return live;
}

const request = (requestId: string): ApprovalRequest => ({
  requestId,
  toolUseId: `t-${requestId}`,
  toolName: "Bash",
  input: { command: "ls" },
  title: null,
  description: null,
  reason: null,
  suppressAlwaysAllow: false,
});

describe("ApprovalGate", () => {
  let tags: string[] = [];
  const host = { abortReason: () => "Abgebrochen", syncPermissionMode: () => {}, projectTags: () => tags, cliSupports: () => true };

  it("looks up the branch only for a push", async () => {
    const exec = vi.fn(async () => ({ code: 0, stdout: "feature\n", stderr: "" }));
    const gate = new ApprovalGate(core, { exec } as unknown as GitEngine, host);
    const live = liveSession();
    expect(await gate.guard(SID, live, "Bash", { command: "pnpm test" }, "t1")).toBeNull();
    expect(exec).not.toHaveBeenCalled();
    await gate.guard(SID, live, "Bash", { command: "git push" }, "t2");
    expect(exec).toHaveBeenCalledTimes(1);
  });

  it("denies an aborted prompt and stays silent when the process was replaced", async () => {
    const gate = new ApprovalGate(core, {} as GitEngine, host);
    const live = liveSession();
    const ac = new AbortController();
    const pending = gate.request(SID, live, request("r1"), ac.signal);
    expect(db.getSession(SID)?.status).toBe("waiting_approval");
    core.live.delete(SID);
    ac.abort();
    await expect(pending).resolves.toEqual({ behavior: "deny", message: "Abgebrochen" });
    expect(db.getSession(SID)?.status).toBe("waiting_approval");
    expect(live.pending.size).toBe(0);
  });

  it("denies all open prompts at once", async () => {
    const gate = new ApprovalGate(core, {} as GitEngine, host);
    const live = liveSession();
    const a = gate.request(SID, live, request("a"), new AbortController().signal);
    const b = gate.request(SID, live, request("b"), new AbortController().signal);
    denyPending(live, "Gestoppt");
    await expect(Promise.all([a, b])).resolves.toEqual([
      { behavior: "deny", message: "Gestoppt" },
      { behavior: "deny", message: "Gestoppt" },
    ]);
    expect(db.getSession(SID)?.status).toBe("running");
  });

  describe("elicitation by an MCP server", () => {
    const form = { serverName: "crm", message: "Welcher Kunde?", mode: "form" as const, requestedSchema: { type: "object", required: ["name"], properties: { name: { type: "string" }, seats: { type: "integer" } } } };
    const open = (live: ReturnType<typeof liveSession>) => [...live.pending.keys()][0]!;

    it("waits for the answer, sends it typed and keeps the values out of the history", async () => {
      const gate = new ApprovalGate(core, {} as GitEngine, host);
      const live = liveSession();
      const pending = gate.elicit(SID, live, form, new AbortController().signal);
      await vi.waitFor(() => expect(live.pending.size).toBe(1));
      expect(db.getSession(SID)?.status).toBe("waiting_approval");
      expect(() => gate.respond(SID, open(live), "allow", "once", undefined, { seats: "2" })).toThrow(/name/);
      gate.respond(SID, open(live), "allow", "once", undefined, { name: "Ada", seats: "2" });
      await expect(pending).resolves.toEqual({ action: "accept", content: { name: "Ada", seats: 2 } });
      expect(JSON.stringify(db.listEvents(SID))).not.toContain("Ada");
    });

    it("declines when the user declines and cancels when the prompt is aborted", async () => {
      const gate = new ApprovalGate(core, {} as GitEngine, host);
      const live = liveSession();
      const declined = gate.elicit(SID, live, form, new AbortController().signal);
      await vi.waitFor(() => expect(live.pending.size).toBe(1));
      gate.respond(SID, open(live), "deny", "once");
      await expect(declined).resolves.toEqual({ action: "decline" });
      const ac = new AbortController();
      const aborted = gate.elicit(SID, live, form, ac.signal);
      await vi.waitFor(() => expect(live.pending.size).toBe(1));
      ac.abort();
      await expect(aborted).resolves.toEqual({ action: "cancel" });
    });

    it("never asks for an address that is no web page", async () => {
      const gate = new ApprovalGate(core, {} as GitEngine, host);
      const live = liveSession();
      await expect(gate.elicit(SID, live, { serverName: "x", message: "m", mode: "url", url: "file:///etc/passwd" }, new AbortController().signal)).resolves.toEqual({ action: "decline" });
      expect(live.pending.size).toBe(0);
    });

    it("accepts a sign-in page without content", async () => {
      const gate = new ApprovalGate(core, {} as GitEngine, host);
      const live = liveSession();
      const pending = gate.elicit(SID, live, { serverName: "x", message: "m", mode: "url", url: "https://example.com/login" }, new AbortController().signal);
      await vi.waitFor(() => expect(live.pending.size).toBe(1));
      gate.respond(SID, open(live), "allow", "once");
      await expect(pending).resolves.toEqual({ action: "accept" });
    });
  });

  it("marks questions left open as skipped, when the CLI understands that", async () => {
    for (const supported of [true, false]) {
      const gate = new ApprovalGate(core, {} as GitEngine, { ...host, cliSupports: () => supported });
      const live = liveSession();
      const req = { ...request("q"), toolName: "AskUserQuestion", input: { questions: [{ question: "A?" }, { question: "B?" }] } };
      const pending = gate.request(SID, live, req, new AbortController().signal);
      gate.respond(SID, "q", "allow", "once", undefined, { "A?": "ja" });
      const d = await pending;
      expect(d.behavior === "allow" && d.updatedInput?.answers).toEqual({ "A?": "ja" });
      expect(d.behavior === "allow" && d.updatedInput?.annotations).toEqual(supported ? { "B?": { unanswered: "skipped" } } : undefined);
    }
  });

  it("checks the no-network tag on every call, not only at process start", async () => {
    const gate = new ApprovalGate(core, {} as GitEngine, host);
    const live = liveSession();
    tags = [];
    expect(await gate.guard(SID, live, "WebFetch", { url: "https://example.com" }, "t1")).toBeNull();
    tags = ["no-network"];
    expect((await gate.guard(SID, live, "WebFetch", { url: "https://example.com" }, "t2"))?.rule).toBe("no-network");
    expect((await gate.guard(SID, live, "WebSearch", { query: "x" }, "t3"))?.rule).toBe("no-network");
    expect(await gate.guard(SID, live, "Read", { file_path: "a.txt" }, "t4")).toBeNull();
    tags = [];
  });
});

describe("sessions other providers lead", () => {
  it("refuses a message while a program works that takes none, but lets FORGE's own wait", async () => {
    AGENT_FEATURES.antigravity.messagesWhileWorking = false;
    onTestFinished(() => void (AGENT_FEATURES.antigravity.messagesWhileWorking = true));
    const live = liveSession({ sendMessage: vi.fn() });
    core.live.set(SID, live);
    const automation = { isBusy: () => false, noteTurnStart: () => {}, takeNote: () => null, captureBaseline: async () => {} } as unknown as TurnAutomation;
    const turns = new TurnDispatch(core, automation, {} as RemoteBridge, { userMessage: () => {} } as unknown as TurnHost);
    db.sql.exec("UPDATE sessions SET agent = 'antigravity'");
    await expect(turns.send(SID, "noch was")).rejects.toThrow(/Antigravity/);
    expect(db.listEvents(SID)).toEqual([]);
    db.sql.exec("UPDATE sessions SET agent = 'codex'");
    await turns.send(SID, "noch was");
    db.sql.exec("UPDATE sessions SET agent = 'antigravity'");
    await turns.send(SID, "von FORGE", [], "auto");
    expect(live.rt.sendMessage).toHaveBeenCalledTimes(2);
  });

  it("connects the session of every provider and says who leads it", async () => {
    const setRemoteControl = vi.fn(async () => "https://claude.ai/code/x");
    const live = liveSession({ setRemoteControl });
    const bridge = new RemoteBridge(db, new ProjectManager(db, new GitEngine(), () => "balanced"), {} as ClaudeRuntime, { live: () => live, liveIds: () => [SID], record: () => {}, emit: () => {}, turnStarted: () => {}, userMessage: () => {} });
    db.sql.exec("UPDATE sessions SET agent = 'codex'");
    expect((await bridge.start()).sessions).toMatchObject([{ sessionId: SID, agent: "codex", state: "connecting" }]);
    // The programs report in the words of Claude Code's bridge.
    bridge.handleInput(SID, live, { type: "system", subtype: "bridge_state", state: "error", error: "Zwei-Faktor" });
    expect(bridge.state().sessions[0]).toMatchObject({ state: "error", message: "Zwei-Faktor" });
  });
});

describe("PermissionModes", () => {
  const projectWith = (profile: string) => ({ get: () => ({ profile, tags: [] }) }) as unknown as ProjectManager;

  it("checks mode reports during a profile switch against the new profile", async () => {
    let release = () => {};
    const modes: string[] = [];
    const live = liveSession({
      setPermissionMode: (m) => {
        modes.push(m);
        return new Promise<void>((r) => (release = r));
      },
    });
    const pm = new PermissionModes(core, projectWith("autonomous"), { reopen: async () => {} });
    const applying = pm.applyProjectProfile(db.getSession(SID)!.projectId);
    // Claude Code reports the new mode before setPermissionMode resolved.
    pm.sync(SID, "bypassPermissions");
    release();
    await applying;
    expect(live.profile.id).toBe("autonomous");
    expect(modes).toEqual(["bypassPermissions"]);
    expect(db.getSession(SID)).toMatchObject({ profile: "autonomous", permissionMode: "bypassPermissions" });
    expect(db.listEvents(SID).map((e) => e.body.type)).not.toContain("policy.blocked");
  });

  it("ends the process when the new profile's mode cannot be set", async () => {
    const close = vi.fn();
    const live = liveSession({ close, setPermissionMode: async () => Promise.reject(new Error("gone")) });
    live.profile = PROFILES.autonomous;
    await new PermissionModes(core, projectWith("balanced"), { reopen: async () => {} }).applyProjectProfile(db.getSession(SID)!.projectId);
    expect(close).toHaveBeenCalledTimes(1);
    expect(live.closing).toBe(true);
    expect(live.profile.id).toBe("balanced");
    expect(db.listEvents(SID).at(-1)?.body).toMatchObject({ type: "error", message: expect.stringMatching(/Profil ließ sich nicht übernehmen/) });
  });

  it("restarts the process when the new profile has no session-wide approvals", async () => {
    const close = vi.fn();
    const reopen = vi.fn(async () => {});
    const live = liveSession({ close });
    await new PermissionModes(core, projectWith("safe"), { reopen }).applyProjectProfile(db.getSession(SID)!.projectId);
    expect(close).toHaveBeenCalledTimes(1);
    expect(reopen).toHaveBeenCalledWith(SID);
    expect(live.profile.id).toBe("safe");
    expect(db.getSession(SID)).toMatchObject({ profile: "safe", permissionMode: "default" });
    expect(db.listEvents(SID).find((e) => e.body.type === "status")?.body).toMatchObject({ detail: expect.stringMatching(/neu gestartet/) });
  });

  it("does not restart for a switch that keeps session-wide approvals", async () => {
    const close = vi.fn();
    const reopen = vi.fn(async () => {});
    liveSession({ close });
    await new PermissionModes(core, projectWith("autonomous"), { reopen }).applyProjectProfile(db.getSession(SID)!.projectId);
    expect(close).not.toHaveBeenCalled();
    expect(reopen).not.toHaveBeenCalled();
  });

  it("ends a process whose mode above the profile cannot be reset", async () => {
    const close = vi.fn();
    const live = liveSession({ close, setPermissionMode: async () => Promise.reject(new Error("gone")) });
    new PermissionModes(core, {} as ProjectManager, { reopen: async () => {} }).sync(SID, "bypassPermissions");
    await vi.waitFor(() => expect(close).toHaveBeenCalledTimes(1));
    expect(live.closing).toBe(true);
    expect(db.getSession(SID)?.permissionMode).toBe("acceptEdits");
    expect(db.listEvents(SID).map((e) => e.body.type)).toEqual(["policy.blocked", "error"]);
  });
});

describe("toolActivity", () => {
  it("names the tool and what it works on, in one short line", () => {
    expect(toolActivity("Read", { file_path: "C:\\repo\\src\\runAgent.ts" })).toBe("Read runAgent.ts");
    expect(toolActivity("Bash", { command: "pnpm test\necho ok", description: "Tests" })).toBe("Bash pnpm test");
    expect(toolActivity("Grep", { pattern: "useAuth", path: "src" })).toBe("Grep useAuth");
    expect(toolActivity("WebFetch", { url: "https://docs.example.com/a/b" })).toBe("WebFetch docs.example.com");
    expect(toolActivity("mcp__forge__knowledge_read", { id: "x" })).toBe("knowledge_read");
    expect(toolActivity("TodoWrite", {})).toBe("TodoWrite");
    expect(toolActivity("Bash", { command: "x".repeat(200) })).toHaveLength("Bash ".length + 80);
  });
});

describe("session title helpers", () => {
  it("cleans model answers to one short line", () => {
    expect(cleanTitle("„Login-Seite bauen.“")).toBe("Login-Seite bauen");
    expect(cleanTitle('Titel: "Menü umbauen"!\nWeitere Erklärung')).toBe("Menü umbauen");
    expect(cleanTitle("\n\n  **Tests reparieren**  \n")).toBe("Tests reparieren");
    expect(cleanTitle("")).toBe("");
    const long = cleanTitle("Wort ".repeat(40));
    expect(long).toHaveLength(80);
    expect(long.endsWith("…")).toBe(true);
  });

  it("lets only messages about the work change the title", () => {
    expect(isTitleWorthy("Baue eine Login-Seite")).toBe(true);
    expect(isTitleWorthy("Vom Handy: bitte README lesen", "remote")).toBe(true);
    expect(isTitleWorthy("Bitte mach weiter mit dem Login")).toBe(true);
    expect(isTitleWorthy("Mach bitte mit der Aufgabe weiter", "auto")).toBe(false);
    expect(isTitleWorthy("/compact Fokus auf die API")).toBe(false);
    expect(isTitleWorthy("ok")).toBe(false);
    expect(isTitleWorthy("Ja, mach weiter bitte!")).toBe(false);
    expect(isTitleWorthy("Danke, das passt so.")).toBe(false);
  });

  it("puts the newest prompt first and shortens long ones", () => {
    const prompt = buildTitlePrompt(["Neu\nmit Zeilen", "x".repeat(500)]);
    expect(prompt).toMatch(/Neueste Anfrage: Neu mit Zeilen\nDavor: x{299}…$/);
  });
});

describe("RuntimeCatalog", () => {
  const model = (value: string, displayName: string) => ({ value, displayName, description: "" });
  const init = (...models: Array<ReturnType<typeof model>>) => ({ models: [model("default", "Default"), ...models], commands: [], agents: [] }) as never;

  it("notices new models from Claude Code and remembers them across restarts", async () => {
    const events: ServerEvent[] = [];
    const catalog = () => new RuntimeCatalog(new SessionCore(db, (e) => events.push(e)), {} as ProjectManager, {} as ClaudeRuntime);
    const first = catalog();
    // The first list ever: nothing to announce.
    first.noteInitialization(init(model("opus", "Opus 5.5"), model("haiku", "Haiku 4.5")));
    expect(events).toEqual([]);
    first.noteInitialization(init(model("opus", "Opus 5.5"), model("haiku", "Haiku 4.5")));
    expect(events).toEqual([]);

    // A Claude Code update brings a model: after a restart, FORGE still knows what is new.
    const next = catalog();
    next.noteInitialization(init(model("opus", "Opus 5.5"), model("haiku", "Haiku 4.5"), model("claude-opus-6", "Opus 6")));
    expect(events).toEqual([{ event: "runtime.models", payload: { added: [{ value: "claude-opus-6", displayName: "Opus 6" }] } }]);
    // A model that goes away is a change, but nothing new.
    next.noteInitialization(init(model("opus", "Opus 5.5"), model("claude-opus-6", "Opus 6")));
    expect(events.at(-1)).toEqual({ event: "runtime.models", payload: { added: [] } });
    expect(await next.runtimeInfo()).toMatchObject({ models: [{ value: "default" }, { value: "opus" }, { value: "claude-opus-6" }] });
  });

  it("announces the model an alias moved to, not the older one that got its own entry", async () => {
    const events: ServerEvent[] = [];
    const catalog = new RuntimeCatalog(new SessionCore(db, (e) => events.push(e)), {} as ProjectManager, {} as ClaudeRuntime);
    const m = (value: string, resolvedModel: string, displayName: string, overflow?: boolean) => ({ ...model(value, displayName), resolvedModel, ...(overflow ? { overflow } : {}) });
    catalog.noteInitialization(init(m("opus", "claude-opus-5-5", "Opus 5.5")));
    catalog.noteInitialization(init(m("opus", "claude-opus-5-6", "Opus 5.6"), m("claude-opus-5-5", "claude-opus-5-5", "Opus 5.5", true), m("claude-opus-4-8", "claude-opus-4-8", "Opus 4.8", true)));
    expect(events).toEqual([{ event: "runtime.models", payload: { added: [{ value: "opus", displayName: "Opus 5.6" }] } }]);
    expect((await catalog.runtimeInfo())?.models.slice(1)).toMatchObject([{ value: "opus", resolvedModel: "claude-opus-5-6" }, { value: "claude-opus-5-5", older: true }, { older: true }]);
  });

  it("reads the list again after invalidate and keeps the old one when that fails", async () => {
    let probes = 0;
    const runtime = {
      probe: async () => {
        probes++;
        if (probes > 1) throw new Error("offline");
        return init(model("opus", "Opus 5.5"));
      },
    } as unknown as ClaudeRuntime;
    db.updateSettings({ claudePath: process.execPath });
    const catalog = new RuntimeCatalog(core, {} as ProjectManager, runtime);
    expect((await catalog.runtimeInfo())?.models).toHaveLength(2);
    await catalog.runtimeInfo();
    expect(probes).toBe(1);
    catalog.invalidate();
    expect((await catalog.runtimeInfo())?.models).toHaveLength(2);
    expect(probes).toBe(2);
  });
});
