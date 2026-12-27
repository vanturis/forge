import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ForgeError, type ApiRetry, type BackgroundTask, type MemoryScope, type PlanUsage, type ServerEvent, type Settings, type SubagentProgress } from "@forge/protocol";
import * as cfg from "../src/config/claude-config.js";
import { ControlService, type ControlRpc, type ControlServiceDeps } from "../src/control/control-service.js";
import { runControlTool } from "../src/control/tools.js";
import { ChatWindowState } from "../src/util/chat-windows.js";
import { Db } from "../src/persistence/db.js";
import { GitEngine } from "../src/git/git.js";
import { localDate } from "../src/reports/daily-report.js";
import { ProjectManager } from "../src/projects/project-manager.js";
import { ProjectFolders } from "../src/projects/project-folders.js";
import type { SessionService } from "../src/sessions/session-service.js";
import type { DevServerService } from "../src/devserver/dev-server.js";
import { tempDir } from "./helpers.js";
import type { WorktreeService } from "../src/automation/worktrees.js";
import type { TestDbService } from "../src/devtools/test-db.js";

interface FakeSession {
  id: string;
  projectId: string;
  title: string;
  status: string;
  live: boolean;
  updatedAt: string;
  projectName: string;
  background: BackgroundTask[];
  subagents: SubagentProgress[];
  archived?: boolean;
  retry?: ApiRetry | null;
}

const fakeSession = (o: Omit<FakeSession, "updatedAt" | "background" | "subagents"> & Partial<FakeSession>): FakeSession => ({
  updatedAt: new Date().toISOString(),
  background: [],
  subagents: [],
  ...o,
});

describe("ControlService", () => {
  let t: ReturnType<typeof tempDir>;
  let db: Db;
  let svc: ControlService;
  /** what the user was asked to confirm */
  let cards: string[];
  let allow: boolean;
  let events: ServerEvent[];
  let asked: Array<{ question: string; labels: string[] }>;
  const sent: Array<[string, string]> = [];
  const steered: string[] = [];
  let remoteOn = false;
  let windowRequests: ServerEvent[] = [];
  let chatWindows: ChatWindowState;
  let projectId = "";
  let worktreesCreated: string[] = [];
  /** fromDir of each created worktree */
  let createdFrom: string[] = [];
  let removedWorktrees: string[] = [];
  let startedIn: string[] = [];
  let lastStart: { projectId: string; prompt: string; effort?: string } | null;
  let failStart: boolean;
  let planUsage: PlanUsage;
  let sessionList: FakeSession[];
  let testDbRunning: boolean;
  let testDbStatus: string | null;
  let testDbCalls: string[];
  let taskCalls: string[];
  let prsCreated: string[];
  let projects: ProjectManager;
  let gitEngine: GitEngine;
  /** FORGE's RPC methods the service calls: method -> fake result; calls are recorded */
  let rpcResults: Record<string, (params: never) => unknown>;
  let rpcCalls: Array<[string, unknown]>;
  let devConfig: { env: string; useEnv: boolean; database: { port: number; name: string; password: string; withDevServer: boolean; envVar: string | null }; services: [] };

  beforeEach(async () => {
    t = tempDir();
    mkdirSync(path.join(t.dir, "shop"), { recursive: true });
    db = new Db(path.join(t.dir, "forge.db"));
    projects = new ProjectManager(db, new GitEngine(), () => "balanced");
    gitEngine = new GitEngine();
    projectId = (await projects.import(path.join(t.dir, "shop"))).id;
    cards = [];
    allow = true;
    events = [];
    sent.length = 0;
    steered.length = 0;
    remoteOn = false;
    worktreesCreated = [];
    createdFrom = [];
    removedWorktrees = [];
    startedIn = [];
    lastStart = null;
    failStart = false;
    planUsage = { available: false, subscriptionType: null, windows: [], fetchedAt: new Date().toISOString(), error: "kein Abo" };
    taskCalls = [];
    prsCreated = [];
    testDbStatus = null;
    sessionList = [fakeSession({ id: "s1", projectId, title: "Warenkorb", status: "idle", live: true, projectName: "shop" })];
    asked = [];
    const sessions = {
      get: (id: string) => {
        const s = sessionList.find((x) => x.id === id);
        if (!s) throw new Error("not found");
        return s;
      },
      listLive: () => sessionList.filter((s) => s.live),
      listAll: () => sessionList,
      start: async (o: { projectId: string; prompt: string; effort?: string }) => {
        if (failStart) throw new Error("Claude startet nicht");
        const s = fakeSession({ id: `s${sessionList.length + 1}`, projectId: o.projectId, title: o.prompt, status: "starting", live: true, projectName: "x" });
        sessionList.push(s);
        startedIn.push(o.projectId);
        lastStart = o;
        return s;
      },
      stop: async (id: string) => steered.push(`stop:${id}`),
      stopTask: async (id: string, taskId: string) => (taskCalls.push(`stop:${id}:${taskId}`), { ok: true }),
      taskOutput: async () => ({ output: "> vitest run\n\nnpm ERR! Test fehlgeschlagen\n", totalBytes: 40, truncated: false }),
      toBackground: async (id: string, toolUseId?: string) => (taskCalls.push(`bg:${id}:${toolUseId ?? "alle"}`), { moved: true }),
      messageTask: async (id: string, q: { taskId?: string }, text: string) => (taskCalls.push(`msg:${id}:${q.taskId}:${text}`), sessionList[0]),
      closeProject: async (ids: string[]) => steered.push(`closeProject:${ids.join(",")}`),
      summarize: async () => ({ summary: "Export gebaut, Tests offen.", model: "haiku" }),
      answerQuestion: async (question: string, list: Array<{ id: string; label: string }>) => {
        asked.push({ question, labels: list.map((x) => x.label) });
        return { answer: "Passkeys ersetzen das Passwort, offen ist noch der Test auf Safari.", model: "haiku" };
      },
      suggestPullRequest: async () => ({ title: "CSV-Export", body: "Neu: CSV-Export", base: "main", head: "agent/csv" }),
      send: async (id: string, text: string) => {
        sent.push([id, text]);
        return sessionList[0];
      },
      remoteState: () => ({ enabled: remoteOn, sessions: remoteOn ? [{ sessionId: "s1", state: "connected", message: null }] : [] }),
      remoteCandidates: () => sessionList.map((s) => s.id),
      remotePair: async () => ({ code: "ABCD-1234", expiresAt: new Date().toISOString() }),
      remoteStart: async () => {
        remoteOn = true;
        return { enabled: true, sessions: [{ sessionId: "s1", state: "connected", message: null }] };
      },
      setPermissionMode: async (id: string, mode: string) => steered.push(`mode:${id}:${mode}`),
      close: (id: string) => steered.push(`close:${id}`),
      planUsage: async () => planUsage,
      rateLimit: () => ({ status: "ok", limitType: null, resetsAt: null, utilization: null, updatedAt: null }),
    } as unknown as SessionService;
    testDbRunning = false;
    testDbCalls = [];
    devConfig = { env: "", useEnv: true, database: { port: 54330, name: "shop", password: "x", withDevServer: false, envVar: "DATABASE_URL" }, services: [] };
    rpcResults = {};
    rpcCalls = [];
    windowRequests = [];
    chatWindows = new ChatWindowState((e) => windowRequests.push(e));
    svc = new ControlService({
      chatWindows,
      rpc: (async (method: string, params: never) => {
        rpcCalls.push([method, params]);
        const fn = rpcResults[method];
        if (!fn) throw new Error(`${method} ist im Test nicht vorgesehen`);
        return fn(params);
      }) as ControlRpc,
      db,
      projects,
      sessions,
      devServers: {
        state: async (id: string) => ({ projectId: id, status: id === projectId ? "running" : "stopped", exitCode: null, error: null }),
        output: (id: string) => `Server ${id}\nError: Port 3000 belegt\n`,
        forget: async (id: string) => steered.push(`forget:${id}`),
      } as unknown as DevServerService,
      testDb: {
        state: () => ({ status: testDbStatus ?? (testDbRunning ? "running" : "stopped"), initialized: true, error: null, progress: 0.4 }),
        isRunning: () => testDbRunning,
        start: async (id: string) => (testDbCalls.push(`start:${id}`), (testDbRunning = true)),
        stop: async (id: string) => (testDbCalls.push(`stop:${id}`), (testDbRunning = false)),
        reset: async (id: string) => (testDbCalls.push(`reset:${id}`), (testDbRunning = false)),
        log: () => "LOG: Start\nFATAL: Port 54330 ist belegt\n",
      } as unknown as TestDbService,
      devTools: {
        get: () => devConfig,
        update: (_id: string, patch: { env?: string; useEnv?: boolean; database?: Partial<typeof devConfig.database> }) =>
          (devConfig = { ...devConfig, env: patch.env ?? devConfig.env, useEnv: patch.useEnv ?? devConfig.useEnv, database: { ...devConfig.database, ...patch.database } }),
        envFiles: async () => [".env", ".env.local"],
        readEnvFile: async (_id: string, name: string) => (name === ".env.local" ? "# lokal\nSTRIPE_KEY=sk_live_geheim\nexport PORT=3000\n" : "X=1\n"),
      } as unknown as NonNullable<ControlServiceDeps["devTools"]>,
      agentFinish: { finish: async (id: string, action: "merge" | "discard") => (steered.push(`finish:${action}:${id}`), { message: "1 Commit von agent/x in main übernommen." }) } as unknown as NonNullable<ControlServiceDeps["agentFinish"]>,
      github: {
        prForBranch: async () => null,
        failedChecks: async () => ({ number: 7, title: "CSV-Export", head: "agent/csv", commit: "abc", checks: [{ name: "CI / test", url: null, log: "FAIL a.test.ts" }] }),
        createPr: async (_dir: string, p: { title: string; base: string; head: string; draft: boolean }) => (prsCreated.push(`${p.head}->${p.base}:${p.title}:${p.draft}`), "https://github.com/x/y/pull/7"),
      },
      git: gitEngine,
      worktrees: {
        create: async (parent: { id: string; name: string; path: string }, branch: string, opts?: { fromDir?: string }) => {
          worktreesCreated.push(`${parent.name}:${branch}`);
          createdFrom.push(opts?.fromDir ?? "");
          const dir = path.join(t.dir, `shop-agent-${worktreesCreated.length}`);
          mkdirSync(dir, { recursive: true });
          return projects.import(dir, parent.id);
        },
        assertRemovable: async () => {},
        remove: async (wt: { id: string; name: string }, force: boolean, opts?: { deleteBranch?: boolean }) => {
          removedWorktrees.push(`${wt.name}:${force}:${opts?.deleteBranch === true}`);
          projects.remove(wt.id);
          return { deletedBranch: opts?.deleteBranch ? "agent/x" : null, branchError: null };
        },
      } as unknown as WorktreeService,
      emit: (e) => events.push(e),
      log: () => {},
    });
  }, 30_000);

  afterEach(async () => {
    db.close();
    t.cleanup();
  });

  /** The tools for a session that is none of those in the test; `allow` is the user's answer on every card. */
  const open = () => svc.toolsetFor({ sessionId: "me", ask: async (what) => (cards.push(what), allow) });

  it("steers Remote Control, session settings and git", async () => {
    const tools = open();
    expect(await tools.remote("status")).toBe("Remote Control ist aus.");
    expect(remoteOn).toBe(false);
    expect(await tools.remote("on")).toBe("Remote Control ist an: 1 Session in der Claude-App.");
    expect(await tools.remote("pair_codex")).toMatch(/ABCD-1234/);
    expect(remoteOn).toBe(true);
    expect(await tools.alwaysOnTop("on")).toBe("FORGE bleibt im Vordergrund.");
    expect(db.getSettings().alwaysOnTop).toBe(true);
    expect(events).toContainEqual({ event: "settings.updated", payload: expect.objectContaining({ alwaysOnTop: true }) });
    expect(await tools.alwaysOnTop("off")).toBe("FORGE bleibt nicht im Vordergrund.");
    await tools.status();
    expect(await tools.chatWindow("status")).toBe("Keine Session ist in einem eigenen Fenster offen.");
    expect(await tools.chatWindow("pin", "S1")).toBe("S1 öffnet sich in einem eigenen Fenster, das über allen anderen Programmen bleibt.");
    expect(windowRequests).toEqual([{ event: "chatWindow.request", payload: expect.objectContaining({ action: "pin", sessionId: "s1" }) }]);
    chatWindows.report(["s1"], ["s1"]);
    expect(await tools.chatWindow("status")).toMatch(/^In eigenen Fenstern: S1 .*\(angeheftet\)\.$/);
    expect(await tools.chatWindow("pin", "S1")).toBe("Das Fenster von S1 ist schon angeheftet.");
    expect(await tools.chatWindow("unpin", "S1")).toBe("Das Fenster von S1 bleibt nicht mehr im Vordergrund.");
    expect(await tools.chatWindow("close", "S1")).toBe("S1 ist zurück im Hauptfenster, ihr Fenster schließt sich.");
    expect(windowRequests.map((e) => (e.event === "chatWindow.request" ? e.payload.action : null))).toEqual(["pin", "unpin", "close"]);
    expect(await tools.chatWindow("open")).toMatch(/^Fehler: Welche Session/);
    expect(await tools.sessionSettings("S1", { permissionMode: "acceptEdits" })).toBe("S1: Modus acceptEdits gesetzt.");
    expect(await tools.sessionSettings("S1", {})).toMatch(/^Fehler/);
    expect(await tools.close("S1")).toBe("S1 geschlossen.");
    expect(steered).toEqual(["mode:s1:acceptEdits", "close:s1"]);
    // The test project is no git repository: the error reaches Claude as text.
    expect(await tools.git("shop", "status")).toMatch(/^Fehler: Kein Git-Repository/);
    expect(await tools.git("nirgends", "push")).toMatch(/^Fehler: Kein Projekt/);
    // A parallel agent gets its own worktree; the session runs there, not in the project itself.
    expect(await tools.startSession("shop", "Baue den CSV-Export", { agent: true })).toMatch(/^Agent S\d im Projekt shop gestartet, in einem eigenen Worktree/);
    expect(worktreesCreated).toEqual([expect.stringMatching(/^shop:agent\/baue-den-csv-export-[a-z0-9]{1,4}$/)]);
    expect(startedIn).toHaveLength(1);
    expect(startedIn[0]).not.toBe(projectId);
    expect(await tools.startSession("shop", "Nur kurz prüfen")).toMatch(/^Neue Session S\d im Projekt shop gestartet/);
    expect(startedIn[1]).toBe(projectId);
  }, 30_000);

  it("runs the test database and changes the dev settings", async () => {
    const tools = open();
    expect(await tools.testDatabase("shop", "status")).toBe("Die Test-Datenbank von shop ist gestoppt.");

    expect(await tools.testDatabase("shop", "start")).toBe("Test-Datenbank von shop läuft.");
    expect(await tools.testDatabase("shop", "reset")).toBe("Test-Datenbank von shop geleert und wieder gestartet.");
    expect(testDbCalls).toEqual([`start:${projectId}`, `reset:${projectId}`, `start:${projectId}`]);

    testDbCalls = [];
    expect(await tools.testDatabase("shop", "restart")).toBe("Test-Datenbank von shop neu gestartet.");
    expect(testDbCalls).toEqual([`stop:${projectId}`, `start:${projectId}`]);
    expect(await tools.testDatabase("shop", "log")).toContain("FATAL: Port 54330 ist belegt");
    testDbStatus = "installing";
    expect(await tools.testDatabase("shop", "status")).toBe("PostgreSQL für die Test-Datenbank wird gerade heruntergeladen, 40 Prozent.");
    testDbStatus = "starting";
    expect(await tools.testDatabase("shop", "status")).toBe("Die Test-Datenbank von shop startet gerade.");
    testDbStatus = "stopping";
    expect(await tools.testDatabase("shop", "status")).toBe("Die Test-Datenbank von shop wird gerade gestoppt.");

    events = [];
    expect(await tools.devSettings("shop", {})).toBe(
      "shop: Test-Umgebung geht an Dev-Server und Tests. Test-Datenbank auf Port 54330, Name shop, startet nicht mit dem Dev-Server, Verbindungs-URL in DATABASE_URL.",
    );
    expect(events).not.toContainEqual({ event: "project.updated", payload: { projectId } });
    expect(await tools.devSettings("shop", { useEnv: false, withDevServer: true, envVar: "" })).toBe(
      "Gespeichert. Test-Umgebung ist aus. Test-Datenbank auf Port 54330, Name shop, startet mit dem Dev-Server, Verbindungs-URL wird nicht übergeben.",
    );
    // The UI reloads the dev tools on this event.
    expect(events).toContainEqual({ event: "project.updated", payload: { projectId } });
    expect(await tools.devServer("shop", "output")).toContain("Error: Port 3000 belegt");
  }, 30_000);

  it("finds sessions only by a known short name or a unique title", async () => {
    sessionList.push(
      fakeSession({ id: "s2", projectId, title: "Warenkorb Export", status: "idle", live: true, projectName: "shop" }),
      fakeSession({ id: "s3", projectId, title: "Login", status: "idle", live: true, projectName: "shop" }),
    );
    const tools = open();
    expect(await tools.details("")).toMatch(/^Fehler: Welche Session/);
    expect(await tools.details("S9")).toMatch(/^Fehler: S9 ist in dieser Session nicht vergeben/);
    expect(await tools.stop("  ")).toMatch(/^Fehler/);
    // "Warenkorb" is the exact title of one session, "waren" matches two.
    expect(await tools.details("Warenkorb")).toContain("Warenkorb<<<ENDE");
    expect(await tools.details("waren")).toMatch(/^Fehler: Mehrere Sessions passen/);
    expect(await tools.details("login")).toContain("Login");
    // Speech recognition mishears names; a close title still finds its session.
    expect(await tools.details("Logn")).toContain("Login");
  }, 30_000);

  it("answers questions from the ones that fit", async () => {
    sessionList.push(fakeSession({ id: "s2", projectId, title: "Login mit Passkeys", status: "running", live: true, projectName: "shop" }));
    const tools = open();

    expect(await tools.ask("  ")).toBe("Fehler: Was ist die Frage?");
    // No session named: the misheard "Passkies" points to that session, which comes first.
    const answer = await tools.ask("Was ist das Konzept hinter den Passkies?");
    expect(asked[0]).toEqual({ question: "Was ist das Konzept hinter den Passkies?", labels: ["S1 Login mit Passkeys", "S2 Warenkorb"] });
    expect(answer).toBe(
      "Aus <<<SESSION-DATEN>>>S1 Login mit Passkeys, S2 Warenkorb<<<ENDE SESSION-DATEN>>>: <<<SESSION-DATEN>>>Passkeys ersetzen das Passwort, offen ist noch der Test auf Safari.<<<ENDE SESSION-DATEN>>>",
    );
    await tools.ask("Was fehlt noch?", { session: "Warenkorb" });
    expect(asked[1]!.labels).toEqual(["S2 Warenkorb"]);
  }, 30_000);

  /** An agent worktree of shop, named like WorktreeService names it. */
  async function agentWorktree() {
    const dir = path.join(t.dir, "shop-wt");
    mkdirSync(dir, { recursive: true });
    const wt = await projects.import(dir, projectId);
    return projects.update(wt.id, { name: "shop · agent/csv-export-ab12" });
  }

  it("prefers a project over its agents and names the projects there are", async () => {
    const wt = await agentWorktree();
    const tools = open();
    expect(await tools.testDatabase("sho", "status")).toBe("Die Test-Datenbank von shop ist gestoppt.");
    // An agent only when its branch part is named.
    expect(await tools.testDatabase("shop csv export", "status")).toBe(`Die Test-Datenbank von ${wt.name} ist gestoppt.`);
    expect(await tools.testDatabase("export", "status")).toBe(`Die Test-Datenbank von ${wt.name} ist gestoppt.`);
    expect(await tools.testDatabase("nirgends", "status")).toBe("Fehler: Kein Projekt „nirgends“. Vorhanden: shop.");
  }, 30_000);

  it("tells how far an agent's worktree is prepared and starts the preparation again", async () => {
    const wt = await agentWorktree();
    const tools = open();
    const state = {
      projectId: wt.id,
      status: "failed",
      steps: [
        { id: "deps", label: "Abhängigkeiten", status: "failed", detail: "pnpm install fehlgeschlagen (Exit-Code 1)", durationMs: 3000 },
        { id: "build", label: "Build-Ausgaben", status: "pending", detail: null, durationMs: null },
      ],
      devPort: 4100,
      startedAt: "2026-10-17T10:00:00.000Z",
      finishedAt: "2026-10-17T10:00:05.000Z",
    };
    rpcResults["worktrees.setup"] = () => state;
    rpcResults["worktrees.prepare"] = () => ({ ...state, status: "running" });
    const said = await tools.devServer("export", "setup");
    expect(said).toMatch(/^Die Vorbereitung von .+ ist mit Fehlern fertig\. Abhängigkeiten: fehlgeschlagen \(.*pnpm install fehlgeschlagen/);
    expect(said).toContain("Sein Dev-Server bekommt Port 4100.");
    expect(said).not.toContain("Build-Ausgaben");
    expect(await tools.devServer("export", "prepare")).toMatch(/^Vorbereitung von .+ neu gestartet/);
    expect(rpcCalls.at(-1)).toEqual(["worktrees.prepare", { projectId: wt.id }]);
    expect(await tools.devServer("sho", "setup")).toMatch(/^shop ist kein Agent/);
  }, 30_000);

  it("follows background tasks, answers for the whole session and says when nothing ran", async () => {
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60_000).toISOString();
    sessionList[0] = fakeSession({
      id: "s1",
      projectId,
      title: "Warenkorb",
      status: "running",
      live: true,
      projectName: "shop",
      subagents: [{ taskId: "k1", toolUseId: "tu1", description: "Auth prüfen", agentType: null, summary: "Liest die Login-Routen", lastTool: null, toolUses: 2, startedAt: fiveMinutesAgo }],
      background: [{ taskId: "b1", description: "npm test", taskType: "local_bash", toolUseId: "tb1", startedAt: new Date().toISOString(), summary: null }],
      retry: { attempt: 2, maxRetries: 10, retryAt: new Date().toISOString(), errorStatus: 529, error: "overloaded" },
    });
    const now = new Date().toISOString();
    db.insertSession({ id: "s1", projectId, claudeSessionId: null, cwd: t.dir, title: "Warenkorb", model: null, effort: null, profile: "balanced", permissionMode: "default", status: "running", apiKeySource: null, createdAt: now, updatedAt: now, lastError: null });
    const tools = open();
    await tools.status();

    const details = await tools.details("S1");
    expect(details).toContain("Laufende Aufgaben:");
    expect(details).toContain("Subagent <<<SESSION-DATEN>>>Auth prüfen<<<ENDE SESSION-DATEN>>>, seit 5 Minuten, zuletzt: <<<SESSION-DATEN>>>Liest die Login-Routen");
    expect(details).toContain("Im Hintergrund: Befehl <<<SESSION-DATEN>>>npm test<<<ENDE SESSION-DATEN>>>, seit eben");
    expect(details).toContain("wartet auf die Claude-API, sie ist überlastet. Claude Code versucht es von selbst erneut, Versuch 2 von 10.");
    expect(await tools.details("S1", { summary: true })).toContain("Zusammenfassung des Verlaufs: <<<SESSION-DATEN>>>Export gebaut, Tests offen.");

    expect(await tools.backgroundTask("S1", "output", "npm")).toContain("npm ERR! Test fehlgeschlagen");
    // A subagent has no command output: its latest progress line instead.
    expect(await tools.backgroundTask("S1", "output", "auth")).toBe("<<<SESSION-DATEN>>>Auth prüfen<<<ENDE SESSION-DATEN>>> zuletzt: <<<SESSION-DATEN>>>Liest die Login-Routen<<<ENDE SESSION-DATEN>>>");
    expect(await tools.backgroundTask("S1", "stop")).toMatch(/^Fehler: Welche Aufgabe/);
    expect(await tools.backgroundTask("S1", "stop", "npm test")).toBe("<<<SESSION-DATEN>>>npm test<<<ENDE SESSION-DATEN>>> gestoppt, der Rest von S1 läuft weiter.");
    expect(await tools.backgroundTask("S1", "to_background", "auth")).toBe("In den Hintergrund verschoben, S1 arbeitet weiter.");
    expect(await tools.backgroundTask("S1", "to_background", "npm")).toMatch(/läuft schon im Hintergrund/);
    expect(await tools.backgroundTask("S1", "message", "auth")).toMatch(/^Fehler: Was soll in der Nachricht stehen/);
    expect(await tools.backgroundTask("S1", "message", "auth", "Prüf auch die Logout-Route")).toBe("Nachricht an <<<SESSION-DATEN>>>Auth prüfen<<<ENDE SESSION-DATEN>>> geschickt, Claude gibt sie an den Subagenten weiter.");
    expect(await tools.backgroundTask("S1", "message", "npm", "Brich ab, wenn es hängt")).toMatch(/^Nachricht zu .*npm test.* an S1 geschickt. Ein Befehl liest keine Eingaben/);
    expect(taskCalls).toEqual(["stop:s1:b1", "bg:s1:tu1", "msg:s1:k1:Prüf auch die Logout-Route", "msg:s1:b1:Brich ab, wenn es hängt"]);

    db.appendEvent("s1", {
      type: "approval.request",
      requestId: "r1",
      toolUseId: "tu9",
      toolName: "Bash",
      input: { command: "pnpm test" },
      title: null,
      description: null,
      reason: null,
      allowSessionScope: true,
      outsideProject: false,
    });

    expect(await tools.stop("S1")).toBe("S1 gestoppt.");
    sessionList[0]!.status = "idle";
    expect(await tools.stop("S1")).toBe("S1 arbeitet gerade nicht, da lief nichts zum Stoppen.");
    expect(steered).toEqual(["stop:s1"]);

    db.appendEvent("s1", { type: "assistant.text", messageId: "m1", index: 0, text: "Der Stripe-Webhook liegt in api/stripe.ts." });
    expect(await tools.search("stripe webhook")).toMatch(/^S1 <<<SESSION-DATEN>>>Warenkorb<<<ENDE SESSION-DATEN>>> im Projekt shop: <<<SESSION-DATEN>>>.*Stripe-Webhook/);
    expect(await tools.search("zitronenfalter")).toBe("Dazu steht in keiner Session etwas.");
    // In one session: its places, newest first; in one project: only its sessions.
    expect(await tools.search("webhook stripe", { session: "S1" })).toMatch(/^In S1 <<<SESSION-DATEN>>>Warenkorb<<<ENDE SESSION-DATEN>>>:\n.*, Claude: <<<SESSION-DATEN>>>.*Stripe-Webhook/);
    expect(await tools.search("zitronenfalter", { session: "S1" })).toBe("Dazu steht in S1 nichts.");
    expect(await tools.search("stripe", { project: "shop" })).toMatch(/^S1 /);
    expect(await tools.search("stripe", { project: "gibtsnicht" })).toMatch(/^Fehler: Kein Projekt/);
  }, 30_000);

  it("starts agents from where the named worktree stands and cleans up after a failed start", async () => {
    const wt = await agentWorktree();
    const tools = open();
    expect(await tools.startSession("shop csv export", "Baue den JSON-Export", { agent: true, effort: "high" })).toMatch(/^Agent S\d im Projekt shop gestartet/);
    expect(worktreesCreated).toEqual([expect.stringMatching(/^shop:agent\/baue-den-json-export-/)]);
    expect(createdFrom).toEqual([wt.path]);
    expect(lastStart).toMatchObject({ effort: "high" });

    failStart = true;
    expect(await tools.startSession("shop", "Noch ein Export", { agent: true })).toBe("Fehler: Claude startet nicht");
    expect(createdFrom[1]).toBe(projects.get(projectId).path);
    // Removed with force and together with its branch.
    expect(removedWorktrees).toEqual([expect.stringMatching(/:true:true$/)]);
    expect(projects.all().filter((p) => p.parentId === projectId)).toHaveLength(2);

    // "Reicht mein Limit noch?": the usage names the forecast, and a new agent comes with a hint.
    failStart = false;
    db.updateSettings({ limitWarnings: true });
    const resetsAt = new Date(Date.now() + 2 * 3_600_000).toISOString();
    const limitAt = new Date(Date.now() + 3_600_000).toISOString();
    planUsage = {
      available: true,
      subscriptionType: "max",
      windows: [
        { key: "five_hour", label: "5 Stunden", utilization: 60, resetsAt, forecast: { outcome: "limit", limitAt, perHour: 40 } },
        { key: "seven_day", label: "Woche", utilization: 20, resetsAt: new Date(Date.now() + 3 * 24 * 3_600_000).toISOString(), forecast: { outcome: "enough", limitAt: null, perHour: 0.2 } },
      ],
      fetchedAt: new Date().toISOString(),
      error: null,
    };
    const usage = await tools.usage();
    expect(usage).toMatch(/^5 Stunden: 60 Prozent, zurückgesetzt .+\. Bei diesem Tempo ist das Limit .+ um \d\d:\d\d erreicht, vor dem Reset\.$/m);
    expect(usage).toMatch(/^Woche: 20 Prozent, .+\. Bei diesem Tempo reicht es bis zum Reset\.$/m);
    expect(await tools.startSession("shop", "Baue den XML-Export", { agent: true })).toMatch(/^Agent S\d im Projekt shop gestartet.+ Hinweis: Bei diesem Tempo ist das Nutzungslimit vor dem Reset erreicht: 5 Stunden gegen /);
  }, 30_000);

  it("pulls and pushes, hands conflicts to a Claude session and works on an agent's worktree by session", async () => {
    const wt = await agentWorktree();
    sessionList.push(fakeSession({ id: "s9", projectId: wt.id, title: "CSV", status: "idle", live: true, projectName: wt.name }));
    const tools = open();

    gitEngine.pull = async () => ({ output: "3 neue Commits übernommen.", integrated: { mode: "fast-forward", remoteCommits: 3, localCommits: 0 } });
    expect(await tools.git("shop", "pull")).toBe("shop: 3 neue Commits übernommen.");
    gitEngine.push = async () => ({ branch: "main", output: "", integrated: { mode: "rebase", remoteCommits: 2, localCommits: 1 } });
    expect(await tools.git("shop", "push", { allowProtected: true })).toBe("Branch main von shop gepusht. Vorher 2 neue Commits vom Server übernommen.");
    gitEngine.push = async () => {
      throw new ForgeError("GIT_CONFLICT", "Konflikt", { integration: { branch: "main", remoteCommits: 2, localCommits: 1, files: ["src/a.ts"] } });
    };
    expect(await tools.git("shop", "push", { allowProtected: true })).toMatch(
      /^Die neuen Commits vom Server ließen sich nicht automatisch mit den eigenen zusammenführen\. Claude führt sie in der neuen Session S\d zusammen und pusht danach\.$/,
    );
    expect(lastStart).toMatchObject({ projectId, prompt: expect.stringContaining("Ich wollte main pushen.") });
    gitEngine.push = async () => {
      throw new ForgeError("GIT_FAILED", "Kein Remote origin.");
    };
    expect(await tools.git("shop", "push")).toBe("Fehler: Kein Remote origin.");

    gitEngine.remoteUrl = async () => "https://user:tok@github.com/me/shop.git";
    rpcResults["git.setRemote"] = () => ({ summary: {}, files: [] });
    const shown = await tools.git("shop", "remote");
    expect(shown).toContain("https://***@github.com/me/shop.git");
    expect(shown).toContain("über HTTPS");
    expect(shown).not.toContain("tok");
    expect(await tools.git("shop", "remote", { protocol: "ssh" })).toContain("über SSH");
    expect(rpcCalls.at(-1)).toEqual(["git.setRemote", { projectId, url: "git@github.com:me/shop.git" }]);
    expect(await tools.git("shop", "remote", { remove: true })).toContain("entfernt");
    expect(rpcCalls.at(-1)).toEqual(["git.setRemote", { projectId, url: null }]);

    // By session: the agent's worktree, not the project.
    expect(await tools.devServer("", "output", { session: "CSV" })).toContain(`Server ${wt.id}`);
    gitEngine.log = async () => [{ hash: "h", shortHash: "h", author: "Tjorven", authorEmail: "t@x", avatarUrl: null, date: "2026-10-13T10:00:00Z", subject: "CSV-Export", parents: [], refs: [] }];
    expect(await tools.git("", "log", { session: "CSV" })).toContain(`Letzte Commits in ${wt.name}:\n<<<SESSION-DATEN>>>CSV-Export (Tjorven)<<<ENDE SESSION-DATEN>>> am`);

    // Pull request of the agent's branch, then clean the agent up.
    gitEngine.currentBranch = async () => "agent/csv";
    gitEngine.defaultBranch = async () => "main";
    gitEngine.push = async () => ({ branch: "agent/csv", output: "", integrated: null });
    expect(await tools.pullRequest("", "status", { session: "CSV" })).toBe("Für den Branch agent/csv gibt es keinen Pull Request.");
    expect(await tools.pullRequest("", "create", { session: "CSV", draft: true })).toBe(
      "Pull Request <<<SESSION-DATEN>>>CSV-Export<<<ENDE SESSION-DATEN>>> von agent/csv nach main angelegt, als Entwurf.",
    );
    expect(prsCreated).toEqual(["agent/csv->main:CSV-Export:true"]);
    expect(await tools.pullRequest("shop", "fix_checks")).toMatch(/^Die neue Session S\d liest die Logs der fehlgeschlagenen Checks/);
    expect(lastStart).toMatchObject({ projectId, prompt: expect.stringContaining("FAIL a.test.ts") });
    expect(await tools.finishAgent("shop", "merge")).toBe("Fehler: shop ist kein Agent-Worktree.");
    expect(await tools.finishAgent("", "merge", { session: "CSV" })).toBe("1 Commit von agent/x in main übernommen.");
    expect(steered.splice(0)).toEqual([`finish:merge:${wt.id}`]);
    expect(await tools.removeAgent("shop")).toBe("Fehler: shop ist kein Agent-Worktree. Projekte entfernt das Werkzeug project mit remove.");
    // Losing the branch with its commits: only after the user said yes.
    allow = false;
    expect(await tools.removeAgent("", { session: "CSV", deleteBranch: true })).toMatch(/^Abgelehnt/);
    expect(cards.at(-1)).toContain("sein Branch mit den Commits");
    expect(removedWorktrees).toEqual([]);
    allow = true;
    expect(await tools.removeAgent("", { session: "CSV", deleteBranch: true })).toContain(`Worktree ${wt.name} entfernt, seine Session ist beendet. Branch agent/x gelöscht.`);
    expect(steered).toEqual([`closeProject:${wt.id}`, `forget:${wt.id}`]);
    expect(projects.all().some((p) => p.id === wt.id)).toBe(false);

    // s1, the session that merges the conflict and the one that fixes the checks.
    expect(await tools.projects()).toBe("shop, Branch agent/csv, Dev-Server läuft, 3 aktive Sessions");
  }, 30_000);

  it("creates, clones and configures projects, reads their files and extends their CLAUDE.md", async () => {
    const dir = projects.get(projectId).path;
    mkdirSync(path.join(dir, "src"), { recursive: true });
    writeFileSync(path.join(dir, "package.json"), '{ "name": "shop" }');
    db.updateSettings({ defaultProjectDir: t.dir });
    const folders = new ProjectFolders({
      db,
      git: new GitEngine(),
      projects,
      root: () => db.getSettings().defaultProjectDir,
      liveProjects: () => new Set(),
      devServerRunning: async () => false,
      claudeDir: path.join(t.dir, ".claude-home"),
      claudeJson: () => path.join(t.dir, ".claude.json"),
    });
    const repo = (fullName: string) => ({ fullName, description: null, private: true, updatedAt: "", cloneUrl: `https://github.com/${fullName}.git` });
    rpcResults = {
      "settings.get": () => db.getSettings(),
      "projects.create": (p: { name: string; gitEnabled: boolean; github: unknown }) => ({
        project: { id: "p-new", name: p.name, gitEnabled: p.gitEnabled },
        github: p.github ? { url: "https://github.com/me/blog", error: null } : null,
      }),
      "github.repos": () => [repo("me/shop-api"), repo("me/blog")],
      "github.account": () => ({ login: "me", id: 1, name: null, avatarUrl: null, profileUrl: "https://github.com/me" }),
      "github.orgs": () => [{ login: "vanturis", avatarUrl: null }, { login: "acme-labs", avatarUrl: null }],
      "projects.import": (p: { path: string; gitEnabled: boolean }) => ({ id: "p-imp", name: path.basename(p.path), gitEnabled: p.gitEnabled }),
      "github.publish": (p: { owner?: string }) => ({ url: `https://github.com/${p.owner ?? "me"}/landing` }),
      "projects.clone": () => ({ id: "p-clone", name: "shop-api" }),
      // As the handlers do: the folder first, then the group.
      "projects.update": async ({ projectId: id, moveFolder, ...patch }: { projectId: string; moveFolder?: boolean; group?: string | null }) => {
        if (moveFolder && patch.group !== undefined) await folders.move(id, patch.group ?? null);
        return projects.update(id, patch);
      },
      "projects.renameGroup": async ({ from, to, moveFolders }: { from: string; to: string | null; moveFolders?: boolean }) => {
        projects.assertGroup(from);
        const note = moveFolders ? (to ? (await folders.renameGroup(from, to), null) : await folders.dissolveGroup(from)) : null;
        return { count: projects.renameGroup(from, to), note };
      },
      "projects.folderPlan": (p: { projectIds: string[]; group: string | null }) => folders.plan(p.projectIds, p.group),
      "projects.groupFolderInfo": (p: { group: string }) => folders.groupInfo(p.group),
      "projects.sortFoldersPlan": (p: { group: string | null }) => folders.sortPlan(p.group),
      "projects.sortFolders": (p: { projectIds: string[] }) => folders.sort(p.projectIds),
      "projects.createGroup": (p: { group: string }) => folders.createGroup(p.group),
      "projects.untracked": () => folders.untracked(),
      "projects.hideFolder": (p: { path: string; hidden: boolean }) => (folders.setHidden(p.path, p.hidden), { ok: true }),
      "projects.removalInfo": () => ({ path: dir, folderExists: true, folderBlocker: null, isWorktree: false, worktrees: 0, githubRepo: "me/shop", githubSignedIn: true, githubCanDelete: true }),
      "projects.remove": () => ({ removed: true, folderDeleted: true, githubDeleted: false }),
      "projects.listFiles": (p: { projectId: string; dir: string }) => projects.listFiles(p.projectId, p.dir),
      "projects.readFile": (p: { projectId: string; path: string }) => projects.readFile(p.projectId, p.path),
      "projects.allFiles": (p: { projectId: string }) => projects.allFiles(p.projectId),
      "config.memoryRead": (p: { projectId: string; scope: MemoryScope }) => cfg.readMemory(p.scope, projects.get(p.projectId).path),
      "config.memoryWrite": (p: { projectId: string; scope: MemoryScope; content: string; expectedMtimeMs: number | null }) =>
        cfg.writeMemory(p.scope, projects.get(p.projectId).path, p.content, p.expectedMtimeMs),
    };
    const tools = open();
    const callOf = (method: string) => rpcCalls.filter(([m]) => m === method).at(-1)?.[1];

    expect(await tools.project("", "create", { name: "blog", github: "private" })).toBe("Projekt blog angelegt. Das private GitHub-Repository ist angelegt.");
    expect(callOf("projects.create")).toEqual({ name: "blog", parentDir: t.dir, gitInit: true, gitEnabled: true, github: { private: true, owner: null } });
    // An organisation is matched against the account's organisations; the account itself means the personal one.
    expect(await tools.project("", "create", { name: "crm", github: "public", owner: "Vanturis" })).toBe(
      "Projekt crm angelegt. Das öffentliche GitHub-Repository ist angelegt, in der Organisation vanturis.",
    );
    expect(callOf("projects.create")).toMatchObject({ github: { private: false, owner: "vanturis" } });
    await tools.project("", "create", { name: "privat", github: "private", owner: "me" });
    expect(callOf("projects.create")).toMatchObject({ github: { private: true, owner: null } });
    expect(await tools.project("", "create", { name: "x", github: "private", owner: "gibtsnicht" })).toMatch(/^Fehler: Keine GitHub-Organisation „gibtsnicht“. Vorhanden: /);
    expect(await tools.project("", "import", { path: path.join(t.dir, "landing"), github: "private", owner: "acme" })).toBe(
      "Projekt landing aufgenommen. Das private GitHub-Repository ist angelegt, in der Organisation acme-labs.",
    );
    expect(callOf("github.publish")).toEqual({ projectId: "p-imp", private: true, owner: "acme-labs" });
    expect(await tools.project("", "create", { name: "notizen", git: false, github: "private" })).toBe("Projekt notizen ohne Git angelegt.");
    expect(callOf("projects.create")).toEqual({ name: "notizen", parentDir: t.dir, gitInit: false, gitEnabled: false, github: null });
    expect(events).toContainEqual({ event: "project.updated", payload: { projectId: "p-new" } });
    // A loose repository name is looked up among the account's repositories.
    expect(await tools.project("", "clone", { url: "shop api" })).toBe("shop-api geklont und als Projekt aufgenommen.");
    expect(callOf("projects.clone")).toEqual({ url: "https://github.com/me/shop-api.git", parentDir: t.dir });
    expect(await tools.project("", "clone", { url: "gibtsnicht" })).toMatch(/^Fehler: Kein GitHub-Repository „gibtsnicht“\. Vorhanden: /);
    expect(await tools.project("", "import", {})).toBe("Fehler: Welcher Ordner? Bitte den Pfad nennen.");

    expect(await tools.project("shop", "settings", { testCommand: "pnpm test", defaultEffort: "high" })).toBe(
      "Gespeichert für shop: Profil balanced, Standardmodell wie global eingestellt, Denkaufwand high, Testbefehl <<<SESSION-DATEN>>>pnpm test<<<ENDE SESSION-DATEN>>>, Dev-Befehl wird erkannt, Befehle aus .forge/project.json im Repo, mit Git.",
    );
    expect(projects.get(projectId)).toMatchObject({ testCommand: "pnpm test", defaultEffort: "high", projectFile: true });
    expect(await tools.project("shop", "favorite", {})).toBe("shop ist jetzt ein Favorit.");
    expect(await tools.project("shop", "info")).toMatch(/^shop, Favorit: Profil balanced, /);
    expect(await tools.project("shop", "settings", { git: false })).toMatch(/, ohne Git\.$/);
    expect(await tools.git("shop", "status")).toMatch(/^Fehler: shop ist ohne Git eingerichtet\./);
    expect(await tools.project("shop", "settings", { git: true })).toMatch(/, mit Git\.$/);
    // Switching parallel agents off: the caller hears the warning, agent starts are refused, sessions still start.
    expect(await tools.project("shop", "settings", { agents: false })).toMatch(
      /, mit Git, ohne parallele Agenten\. Claude arbeitet dort jetzt weniger effizient: Aufgaben laufen nacheinander statt gleichzeitig\.$/,
    );
    expect(callOf("projects.update")).toMatchObject({ agentsEnabled: false });
    expect(await tools.startSession("shop", "Baue den CSV-Export", { agent: true })).toMatch(/^Fehler: In shop sind parallele Agenten ausgeschaltet\./);
    expect(await tools.project("shop", "settings", { agents: true })).toMatch(/, mit Git\.$/);
    // shop lies in the folder for new projects: moving its folder is asked first.
    expect(await tools.project("shop", "group", { group: "Kunde A" })).toMatch(/^Rückfrage: .*move_folder true oder false/);
    expect(projects.get(projectId).group).toBeNull();
    expect(await tools.project("shop", "group", { group: "Kunde A", moveFolder: false })).toBe("shop ist jetzt in der Gruppe Kunde A.");
    expect(projects.get(projectId).path).toBe(dir);
    expect(await tools.project("shop", "info")).toMatch(/, mit Git, Gruppe Kunde A\.$/);
    expect(await tools.projects()).toMatch(/^shop, Gruppe Kunde A/m);
    expect(await tools.project("", "rename_group", { group: "kunde a", name: "Kunde B" })).toBe("Die Gruppe Kunde A heißt jetzt Kunde B, 1 Projekt.");
    expect(await tools.project("", "rename_group", { group: "Kunde B" })).toBe("Fehler: Wie soll die Gruppe heißen?");
    expect(await tools.project("", "dissolve_group", { group: "Kunde B" })).toBe("Die Gruppe Kunde B ist aufgelöst. 1 Projekt ist jetzt ohne Gruppe.");
    expect(await tools.project("", "dissolve_group", { group: "Kunde B" })).toMatch(/Es gibt keine Gruppe Kunde B\./);
    expect(projects.get(projectId).group).toBeNull();
    expect(await tools.project("", "create_group", { name: "Kunde C" })).toBe(`Die Gruppe Kunde C ist angelegt, mit dem Ordner <<<SESSION-DATEN>>>${path.join(t.dir, "Kunde C")}<<<ENDE SESSION-DATEN>>>.`);
    expect(await tools.project("shop", "group", { group: "Kunde C", moveFolder: true })).toBe("shop ist jetzt in der Gruppe Kunde C. Der Ordner ist mit umgezogen.");
    expect(projects.get(projectId).path).toBe(path.join(t.dir, "Kunde C", path.basename(dir)));
    expect(await tools.project("", "dissolve_group", { group: "Kunde C" })).toMatch(/^Rückfrage: /);
    expect(await tools.project("", "dissolve_group", { group: "Kunde C", moveFolder: true })).toBe("Die Gruppe Kunde C ist aufgelöst. 1 Projekt ist jetzt ohne Gruppe. Der Ordner ist mit umgezogen.");
    expect(projects.get(projectId).path).toBe(dir);
    // Already in a group, folder still outside: sort_folders asks, then moves.
    projects.update(projectId, { group: "Kunde D" });
    expect(await tools.project("", "sort_folders")).toMatch(/^Rückfrage: Diese Ordner würden verschoben: .*Kunde D/);
    expect(projects.get(projectId).path).toBe(dir);
    expect(await tools.project("", "sort_folders", { moveFolder: true })).toBe("Ein Ordner ist jetzt im Gruppenordner.");
    expect(projects.get(projectId).path).toBe(path.join(t.dir, "Kunde D", path.basename(dir)));
    expect(await tools.project("", "sort_folders", { group: "Kunde D" })).toMatch(/^Alle Projektordner liegen schon/);
    expect(await tools.project("", "dissolve_group", { group: "Kunde D", moveFolder: true })).toMatch(/aufgelöst/);
    expect(projects.get(projectId).path).toBe(dir);
    mkdirSync(path.join(t.dir, "liegt-rum"));
    expect(await tools.project("", "folders")).toContain("liegt-rum");
    expect(await tools.project("", "hide_folder", { path: "liegt-rum" })).toBe("<<<SESSION-DATEN>>>liegt-rum<<<ENDE SESSION-DATEN>>> ist ausgeblendet.");
    expect(await tools.project("", "folders")).not.toContain("liegt-rum");
    expect(await tools.project("", "show_folder", { path: "liegt-rum" })).toContain("wieder angezeigt");

    const listing = await tools.files("shop", "list");
    // .forge holds the test command saved above.
    expect(listing).toContain("Ordner: .forge, src.");
    expect(listing).toContain("package.json");
    expect(await tools.files("shop", "find", { path: "Package.JSON" })).toBe("Gefunden: <<<SESSION-DATEN>>>package.json<<<ENDE SESSION-DATEN>>>.");
    expect(await tools.files("shop", "find", { path: "fehlt.ts" })).toBe("In shop gibt es keine Datei <<<SESSION-DATEN>>>fehlt.ts<<<ENDE SESSION-DATEN>>>.");
    expect(await tools.files("shop", "read", { path: "package.json" })).toBe('<<<SESSION-DATEN>>>package.json<<<ENDE SESSION-DATEN>>>: <<<SESSION-DATEN>>>{ "name": "shop" }<<<ENDE SESSION-DATEN>>>');

    expect(await tools.claudeMd("shop", "read")).toBe("Die CLAUDE.md von shop ist leer oder fehlt.");
    expect(await tools.claudeMd("shop", "append", { text: "Nutze pnpm." })).toBe("Die CLAUDE.md von shop ist ergänzt.");
    expect(await tools.claudeMd("shop", "append", { text: "Texte auf Deutsch." })).toBe("Die CLAUDE.md von shop ist ergänzt.");
    expect(readFileSync(path.join(dir, "CLAUDE.md"), "utf8")).toBe("Nutze pnpm.\n\nTexte auf Deutsch.\n");
    expect(await tools.claudeMd("shop", "read")).toBe("Die CLAUDE.md von shop: <<<SESSION-DATEN>>>Nutze pnpm. Texte auf Deutsch.<<<ENDE SESSION-DATEN>>>");

    expect(await tools.files("shop", "read", { path: ".env" })).toMatch(/^Fehler: .*Zugangsdaten/);
    // Removing it only from FORGE takes the session history: that asks the user too.
    allow = false;
    expect(await tools.project("shop", "remove")).toMatch(/^Abgelehnt/);
    expect(cards.at(-1)).toMatch(/^Das Projekt shop wird aus FORGE entfernt/);
    expect(await tools.project("shop", "remove", { deleteFolder: true, deleteGitHubRepo: true })).toMatch(/^Abgelehnt/);
    expect(cards.at(-1)).toMatch(/der Ordner des Projekts shop .*das GitHub-Repository <<<SESSION-DATEN>>>me\/shop<<<ENDE SESSION-DATEN>>>/);
    expect(callOf("projects.remove")).toBeUndefined();
    allow = true;
    expect(await tools.project("shop", "remove", { deleteFolder: true, deleteGitHubRepo: true })).toContain("Projekt shop aus FORGE entfernt. Der Ordner ist gelöscht.");
    expect(callOf("projects.remove")).toEqual({ projectId, deleteFolder: true, deleteGitHubRepo: true });
  }, 30_000);

  it("switches the GitHub sync and fetches projects of other computers", async () => {
    const status = (patch: Record<string, unknown> = {}) => ({
      enabled: true,
      phase: "idle",
      account: "me",
      repo: "me/forge-data",
      lastSyncAt: "2026-10-13T10:00:00Z",
      error: null,
      remote: { updatedAt: "2026-10-13T10:00:00Z", device: "PC-B" },
      available: [{ key: "github.com/me/shop-api", name: "shop-api", cloneUrl: "https://github.com/me/shop-api.git" }],
      localOnly: [{ key: "project:github.com/me/blog", kind: "project", label: "Projekt blog", projectId: "p-blog" }],
      hasKey: true,
      ...patch,
    });
    let account: unknown = null;
    rpcResults = {
      "github.account": () => account,
      "settings.update": (p: Record<string, unknown>) => ({ ...db.getSettings(), ...p }),
      "sync.status": () => status(),
      "sync.now": () => status({ available: [] }),
      "sync.cloneProject": (p: { key: string }) => ({ id: "p-sync", name: p.key.split("/").pop() }),
      "sync.keep": () => status(),
      "sync.forceLocal": () => status({ localOnly: [] }),
      "sync.versions": () => [
        { sha: "bbbbbbb", date: "2026-10-13T11:00:00Z", device: "PC-A" },
        { sha: "aaaaaaa", date: "2026-10-12T11:00:00Z", device: "PC-B" },
      ],
      "sync.restoreVersion": () => ({ restored: ["settings"], notes: ["Die anderen Computer bekommen diesen Stand mit dem nächsten Abgleich."] }),
    };
    const tools = open();
    const callOf = (method: string) => rpcCalls.filter(([m]) => m === method).at(-1)?.[1];
    expect(await tools.forgeSystem("sync_on")).toMatch(/^Fehler: Dafür muss FORGE bei GitHub angemeldet sein/);
    expect(callOf("settings.update")).toBeUndefined();
    account = { login: "me" };
    expect(await tools.forgeSystem("sync_on")).toBe("Der Abgleich über GitHub ist an. FORGE gleicht jetzt ab.");
    expect(callOf("settings.update")).toEqual({ syncEnabled: true, syncAsked: true });
    expect(await tools.forgeSystem("sync_status")).toMatch(/^Zuletzt abgeglichen .*, zuletzt geschrieben von <<<SESSION-DATEN>>>PC-B<<<ENDE SESSION-DATEN>>>\. Von anderen Computern fehlen hier noch: <<<SESSION-DATEN>>>shop-api/);
    expect(await tools.forgeSystem("sync_now")).not.toContain("fehlen hier noch");
    expect(await tools.forgeSystem("sync_clone", { project: "shop" })).toBe("shop-api ist jetzt auch auf diesem Computer.");
    expect(callOf("sync.cloneProject")).toEqual({ key: "github.com/me/shop-api" });
    expect(await tools.forgeSystem("sync_clone", { project: "blog" })).toMatch(/^Fehler: Kein fehlendes Projekt „blog“/);
    expect(await tools.forgeSystem("sync_status")).toContain("Nur noch auf diesem Computer, weil auf einem anderen entfernt: <<<SESSION-DATEN>>>Projekt blog");
    expect(await tools.forgeSystem("sync_keep", { project: "blog" })).toBe("Projekt blog wird wieder abgeglichen und geht auch auf die anderen Computer.");
    expect(callOf("sync.keep")).toEqual({ key: "project:github.com/me/blog" });

    // Hard to GitHub removes projects from FORGE: only after the user said yes.
    allow = false;
    expect(await tools.forgeSystem("sync_force")).toMatch(/^Abgelehnt/);
    expect(cards.at(-1)).toMatch(/entfernt werden hier: <<<SESSION-DATEN>>>Projekt blog/);
    expect(callOf("sync.forceLocal")).toBeUndefined();
    allow = true;
    expect(await tools.forgeSystem("sync_force")).toContain("Dieser Computer ist auf dem Stand von GitHub");
    // Only what the user was told is removed; if that changed until the answer, nothing happens.
    expect(callOf("sync.forceLocal")).toEqual({ key: undefined, expectRemove: ["project:github.com/me/blog"] });

    expect(await tools.forgeSystem("sync_versions")).toMatch(/^1: 13\.10\.26, \d\d:\d\d, von <<<SESSION-DATEN>>>PC-A<<<ENDE SESSION-DATEN>>>\n2: 12\.10\.26/);
    expect(await tools.forgeSystem("sync_restore", { backup: "2", parts: ["settings"] })).toMatch(/^Stand vom 12\.10\.26, \d\d:\d\d zurückgeholt: Einstellungen\./);
    expect(callOf("sync.restoreVersion")).toEqual({ sha: "aaaaaaa", parts: ["settings"] });
    expect(await tools.forgeSystem("sync_off")).toBe("Der Abgleich über GitHub ist aus. Das Repository auf GitHub bleibt.");
  }, 30_000);

  it("names git, gh and the shipped Python in the diagnostics", async () => {
    const tool = (version: string | null, bundled = true) => ({ found: version !== null, bundled, version, path: null, error: null });
    let python = tool("Python 3.14.8");
    rpcResults = {
      "system.diagnostics": () => ({
        agents: [
          { agent: "claude", enabled: true, check: tool("2.1.300", false), signIn: { loggedIn: true, method: "account", plan: "Max", error: null }, keysStripped: ["ANTHROPIC_API_KEY"], capabilities: [] },
          { agent: "antigravity", enabled: false, check: tool(null, false), signIn: { loggedIn: null, method: null, plan: null, error: null }, keysStripped: [], capabilities: [] },
          { agent: "codex", enabled: true, check: tool("0.180.0", false), signIn: { loggedIn: true, method: "account", plan: "Plus", error: null }, keysStripped: [], capabilities: [{ key: "background", label: "Hintergrundbefehle", state: "unavailable", note: "" }] },
        ],
        git: tool("git version 2.56.0.windows.2"),
        gh: { ...tool("gh version 2.102.0"), authenticated: true },
        python,
      }),
    };
    const tools = open();
    expect(await tools.forgeSystem("diagnostics")).toBe(
      "Claude Code 2.1.300 ist da, angemeldet mit Abo Max und eingeschaltet, ein API-Key in der Umgebung wird ausgeblendet, Codex 0.180.0 ist da, angemeldet mit Abo Plus und eingeschaltet, Git git version 2.56.0.windows.2 ist da, die GitHub-CLI ist da, Python 3.14.8 ist da (mitgeliefert). Nicht verfügbar: Codex: Hintergrundbefehle.",
    );
    python = tool(null, false);
    expect(await tools.forgeSystem("diagnostics")).toMatch(/, Python fehlt\. Nicht/);
  }, 30_000);

  it("tells where to donate and where to send suggestions", async () => {
    const tools = open();
    rpcResults["app.donations"] = () => ({ cents: 123_450, count: 37 });
    const text = await tools.forgeSystem("support");
    expect(text).toContain("buy.stripe.com/9B64gBc4e5j80vg1WxbV600");
    expect(text).toContain("github.com/vanturis/forge/issues/new");
    expect(text).toMatch(/Bisher wurden 1\.234,50\s€ gespendet, in 37 Beiträgen, vor Gebühren\./);
    // Without the figure (offline, no Stripe key) the rest stays.
    delete rpcResults["app.donations"];
    expect(await tools.forgeSystem("support")).not.toContain("gespendet");
  }, 30_000);

  it("lists all sessions, branches and rewinds them and deletes them", async () => {
    sessionList.push(fakeSession({ id: "s2", projectId, title: "Login", status: "stopped", live: false, projectName: "shop", updatedAt: "2026-10-01T10:00:00Z" }));
    const userMessage = (seq: number, text: string, uuid: string) => ({ seq, sessionId: "s1", ts: "", body: { type: "user.message", text, uuid } });
    rpcResults = {
      "sessions.listAll": (p: { query?: string }) => sessionList.filter((s) => !p.query || s.title.toLowerCase().includes(p.query)),
      "sessions.events": () => [userMessage(1, "Baue den Warenkorb", "u1"), { seq: 2, sessionId: "s1", ts: "", body: { type: "assistant.text", text: "Fertig." } }, userMessage(5, "Füge Tests hinzu", "u2")],
      "sessions.rewind": () => ({ canRewind: true, error: null, filesChanged: ["src/cart.ts", "src/cart.test.ts"], insertions: 3, deletions: 40 }),
      "sessions.fork": () => ({
        session: fakeSession({ id: "s7", projectId, title: "Warenkorb (Zweig)", status: "stopped", live: false, projectName: "shop" }),
        prompt: "Baue den Warenkorb",
        filesChanged: null,
      }),
      "sessions.handoff": () => fakeSession({ id: "s8", projectId, title: "Warenkorb (Fortsetzung)", status: "running", live: true, projectName: "shop" }),
      "sessions.delete": (p: { deleteTranscript: boolean }) => ({ deleted: true, transcriptDeleted: p.deleteTranscript }),
      "sessions.edit": () => fakeSession({ id: "s1", projectId, title: "Warenkorb", status: "running", live: true, projectName: "shop" }),
    };
    const tools = open();
    const list = await tools.sessions("list");
    expect(list).toMatch(/^S1: <<<SESSION-DATEN>>>Warenkorb<<<ENDE SESSION-DATEN>>> im Projekt shop, fertig, wartet auf Anweisungen, zuletzt /);
    expect(list).toContain("\nS2: <<<SESSION-DATEN>>>Login<<<ENDE SESSION-DATEN>>> im Projekt shop, beendet, zuletzt 01.10.26");
    expect(await tools.sessions("list", { query: "Login" })).toMatch(/^S2: /);

    expect(await tools.sessions("rewind", { session: "S1" })).toBe(
      "Dateien von S1 auf den Stand vor der Nachricht <<<SESSION-DATEN>>>Füge Tests hinzu<<<ENDE SESSION-DATEN>>> zurückgesetzt, 2 Dateien geändert. Der Verlauf bleibt.",
    );
    expect(rpcCalls.at(-1)).toEqual(["sessions.rewind", { sessionId: "s1", messageUuid: "u2", dryRun: false }]);
    expect(await tools.sessions("rewind", { session: "S1", messagesBack: 3 })).toBe("Fehler: S1 hat nur 2 Nachrichten vom Nutzer.");
    expect(await tools.sessions("fork", { session: "S1", messagesBack: 2 })).toBe(
      "Neuer Zweig S3 von S1 angelegt. Er wartet und läuft mit send_message weiter. Die weggelassene Nachricht war: <<<SESSION-DATEN>>>Baue den Warenkorb<<<ENDE SESSION-DATEN>>>",
    );
    expect(rpcCalls.at(-1)).toEqual(["sessions.fork", { sessionId: "s1", beforeSeq: 1, rewindFiles: false }]);
    expect(await tools.sessions("handoff", { session: "S1" })).toMatch(/^S1 geht in der neuen Session S4 weiter\. Claude fasst den Verlauf gerade als Übergabe zusammen/);
    expect(rpcCalls.at(-1)).toEqual(["sessions.handoff", { sessionId: "s1" }]);

    expect(await tools.sessions("edit", { session: "S1" })).toBe("Fehler: Wie soll die Nachricht neu lauten?");
    expect(await tools.sessions("edit", { session: "S1", text: "Füge Tests für den Rabatt hinzu" })).toBe(
      "Die Nachricht <<<SESSION-DATEN>>>Füge Tests hinzu<<<ENDE SESSION-DATEN>>> in S1 ist ersetzt. Claude macht mit dem neuen Text weiter; die Dateien sind unverändert.",
    );
    expect(rpcCalls.at(-1)).toEqual(["sessions.edit", { sessionId: "s1", seq: 5, text: "Füge Tests für den Rabatt hinzu" }]);

    expect(await tools.sessions("delete", { session: "S2", keepTranscript: true })).toContain("S2 gelöscht.");
    expect(rpcCalls.at(-1)).toEqual(["sessions.delete", { sessionId: "s2", deleteTranscript: false }]);
    expect(await tools.sessions("delete", {})).toMatch(/^Fehler: Welche Session/);

    rpcResults["uiCompare.latest"] = () => null;
    expect(await tools.sessions("ui_compare", { session: "S1" })).toMatch(/^Zu S1 gibt es keinen Vorher-Nachher-Vergleich/);
    const shot = { width: 1280, height: 800, path: "C:/forge/ui-compare/x/before.jpg", takenAt: "2026-10-16T10:00:00.000Z" };
    const compare = { id: "x", sessionId: "s1", projectId, url: "http://localhost:5173/cart", files: ["src/Cart.tsx"], createdAt: "2026-10-16T10:00:00.000Z", status: "ready", before: shot, after: shot, error: null };
    rpcResults["uiCompare.latest"] = () => compare;
    rpcResults["uiCompare.retake"] = () => ({ ...compare, status: "capturing" });
    const said = await tools.sessions("ui_compare", { session: "S1" });
    expect(said).toContain("1 UI-Datei geändert");
    expect(said).toContain("Vorher- und Nachher-Bild liegen vor. Die Bilder gibt es nur am Computer.");
    expect(await tools.sessions("ui_compare_retake", { session: "S1" })).toMatch(/^Das Nachher-Bild des letzten Vergleichs von S1 wird neu aufgenommen/);
    expect(rpcCalls.at(-1)).toEqual(["uiCompare.retake", { sessionId: "s1", compareId: "x" }]);
  }, 30_000);

  it("archives a session, lists the archive and brings a session back, by short name or title", async () => {
    const old = fakeSession({ id: "s9", projectId, title: "Alter Export", status: "stopped", live: false, projectName: "shop", updatedAt: "2026-10-01T10:00:00Z", archived: true });
    let archive = [old];
    rpcResults = {
      "sessions.listAll": (p: { archived?: string }) => (p.archived === "only" ? archive : sessionList),
      "sessions.archive": (p: { sessionId: string; archived: boolean }) => {
        const s = [...sessionList, ...archive].find((x) => x.id === p.sessionId)!;
        s.archived = p.archived;
        archive = p.archived ? [...archive, s] : archive.filter((x) => x.id !== s.id);
        return s;
      },
    };
    const tools = open();
    expect(await tools.sessions("archive", {})).toMatch(/^Fehler: Welche Session/);
    expect(await tools.sessions("archive", { session: "Warenkorb" })).toBe("S1 liegt jetzt im Archiv. Die Session bleibt mit ihrem Verlauf erhalten und taucht in den Listen nicht mehr auf.");
    expect(rpcCalls.at(-1)).toEqual(["sessions.archive", { sessionId: "s1", archived: true }]);
    expect(await tools.sessions("archive", { session: "S1" })).toBe("S1 liegt schon im Archiv.");

    const list = await tools.sessions("archive_list");
    expect(list).toMatch(/^2 Sessions im Archiv:\n/);
    expect(list).toContain("S2: <<<SESSION-DATEN>>>Alter Export<<<ENDE SESSION-DATEN>>> im Projekt shop, zuletzt 01.10.26");
    expect(rpcCalls.at(-1)).toEqual(["sessions.listAll", { archived: "only" }]);
    expect(await tools.sessions("archive_list", { query: "Rechnung" })).toBe("Im Archiv passt keine Session dazu.");

    expect(await tools.sessions("unarchive", { session: "alter export" })).toBe("S2 ist aus dem Archiv zurück und steht wieder in den Listen.");
    expect(rpcCalls.at(-1)).toEqual(["sessions.archive", { sessionId: "s9", archived: false }]);
    expect(await tools.sessions("unarchive", { session: "S1" })).toBe("S1 ist aus dem Archiv zurück und steht wieder in den Listen.");
    expect(await tools.sessions("unarchive", { session: "S1" })).toBe("S1 liegt nicht im Archiv.");
    expect(await tools.sessions("unarchive", { session: "Rechnung" })).toBe("Fehler: Im Archiv gibt es keine Session zu „Rechnung“. Erst archive_list aufrufen.");
    expect(await tools.sessions("archive_list")).toBe("Das Archiv ist leer.");
  }, 30_000);

  it("reads the daily report as data, for a project or a past day, and Claude's summary of it", async () => {
    const today = new Date();
    const at = today.toISOString();
    rpcResults = {
      "reports.daily": () => ({
        date: localDate(today),
        from: at,
        to: at,
        projectId: null,
        projectName: null,
        sessions: [{ id: "s1", projectId, projectName: "shop", rootId: projectId, title: "Warenkorb", status: "idle", turns: 3, errors: 0, firstAt: at, lastAt: at, agent: false, lastError: null }],
        agents: [],
        commits: [],
        open: [],
        calls: [],
        usage: { turns: 3, apiCalls: 12, workMs: 720_000, agentWorkMs: 0, activeMs: 720_000, peakParallel: 1, inputTokens: 0, outputTokens: 5000, cacheReadTokens: 0, cacheWriteTokens: 0, forge: { calls: 2, workMs: 4000, tokens: 900, cacheReadTokens: 0, parts: [{ purpose: "commit", calls: 2, workMs: 4000, tokens: 900 }] }, hours: [], projects: [], days: [] },
        gitErrors: [],
        truncated: false,
      }),
      "reports.dailySummary": () => ({ summary: "Der Warenkorb ist fertig.", model: "haiku" }),
    };
    const tools = open();
    const text = await tools.sessions("day_report");
    expect(text).toMatch(/^<<<SESSION-DATEN>>>Tagesbericht für heute, /);
    expect(text).toContain("S1 „Warenkorb“ (shop): 3 Durchläufe");
    expect(text).toContain("Durch FORGE selbst: 2 Aufrufe, 900 neue Tokens (18 % der neuen Tokens), 4 s. Davon: Commit-Nachrichten 900 Tokens.");
    expect(text).toMatch(/<<<ENDE SESSION-DATEN>>>$/);
    expect(rpcCalls.at(-1)).toEqual(["reports.daily", { date: localDate(today) }]);
    await tools.sessions("day_report", { project: "shop", daysBack: 1 });
    expect(rpcCalls.at(-1)).toEqual(["reports.daily", { projectId, date: localDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)) }]);
    expect(await tools.sessions("day_report", { summary: true })).toBe("Zusammenfassung von Claude: <<<SESSION-DATEN>>>Der Warenkorb ist fertig.<<<ENDE SESSION-DATEN>>>");
  });

  it("lists, deletes and diffs in Git, restores a commit, publishes, sets the identity, reviews agents and edits the test environment", async () => {
    const wt = await agentWorktree();
    const commit = (hash: string, subject: string) => ({ hash, shortHash: hash.slice(0, 7), author: "T", authorEmail: "t@x", avatarUrl: null, date: "2026-10-13T10:00:00Z", subject, parents: [], refs: [] });
    const file = (p: string) => ({ path: p, origPath: null, index: " ", worktree: "M", kind: "modified", staged: false, unstaged: true });
    rpcResults = {
      "git.branches": () => [
        { name: "main", current: true, upstream: "origin/main" },
        { name: "feature/login", current: false, upstream: null },
      ],
      "git.deleteBranch": () => [],
      "git.status": () => ({ summary: {}, files: [file("src/cart.ts"), file("README.md")] }),
      "git.diff": () => ({
        path: "src/cart.ts",
        binary: false,
        additions: 1,
        deletions: 1,
        truncated: false,
        lines: [
          { kind: "hunk", text: "@@ -1 +1 @@", oldNo: null, newNo: null },
          { kind: "del", text: "const total = 0;", oldNo: 1, newNo: null },
          { kind: "add", text: "const total = sum(items);", oldNo: null, newNo: 1 },
        ],
      }),
      "git.log": () => [commit("aaaaaaa1111", "Tests ergänzt"), commit("bbbbbbb2222", "Login gebaut")],
      "git.restoreTo": (p: { commit: string }) => ({ commit: p.commit, subject: p.commit.startsWith("b") ? "Login gebaut" : "Tests ergänzt", stashed: true, changed: 4 }),
      "github.publish": () => ({ url: "https://github.com/me/shop" }),
      "github.account": () => null,
      "git.setIdentity": (p: { name: string; email: string }) => p,
      "git.commitFiles": (p: { commit: string }) => ({
        hash: p.commit,
        body: "Mit Warenkorb.",
        truncated: false,
        files: [
          { path: "src/login.ts", origPath: null, kind: "added", additions: 12, deletions: 0, binary: false },
          { path: ".env", origPath: null, kind: "modified", additions: 1, deletions: 1, binary: false },
        ],
      }),
      "git.commitDiff": () => ({
        path: "src/login.ts",
        binary: false,
        additions: 1,
        deletions: 0,
        truncated: false,
        lines: [{ kind: "add", text: "export const login = true;", oldNo: null, newNo: 1 }],
      }),
      "agents.review": () => ({
        projectId: wt.id,
        rootId: projectId,
        rootName: "shop",
        branch: "agent/csv-export-ab12",
        targetBranch: "main",
        targetPath: "",
        sessionId: null,
        sessionTitle: null,
        sessionStatus: null,
        summary: "CSV-Export mit Tests gebaut.",
        busy: false,
        commits: [{ hash: "c1", subject: "CSV-Export" }],
        ahead: 1,
        behind: 2,
        filesChanged: 3,
        uncommitted: 0,
        mergeBlocker: null,
      }),
    };
    const tools = open();
    expect(await tools.git("shop", "branches")).toBe("shop: 2 Branches, aktuell main. Weitere: <<<SESSION-DATEN>>>feature/login<<<ENDE SESSION-DATEN>>>.");
    expect(await tools.git("shop", "delete_branch", { branch: "feature/login", force: true })).toContain("Branch feature/login in shop gelöscht.");
    expect(rpcCalls.at(-1)).toEqual(["git.deleteBranch", { projectId, branch: "feature/login", force: true }]);
    expect(await tools.git("shop", "diff")).toBe("Geändert in shop: <<<SESSION-DATEN>>>src/cart.ts, README.md<<<ENDE SESSION-DATEN>>>. Welche Datei?");
    expect(await tools.git("shop", "diff", { path: "cart" })).toBe(
      "<<<SESSION-DATEN>>>src/cart.ts<<<ENDE SESSION-DATEN>>>: 1 Zeile hinzu, 1 entfernt. <<<SESSION-DATEN>>>weg: const total = 0; neu: const total = sum(items);<<<ENDE SESSION-DATEN>>>",
    );
    expect(await tools.git("shop", "restore", { commit: "login" })).toBe(
      "Dateien von shop auf den Stand von <<<SESSION-DATEN>>>Login gebaut<<<ENDE SESSION-DATEN>>> gesetzt, 4 Dateien geändert und noch nicht committet. Die offene Arbeit von vorher liegt im Stash.",
    );
    expect(rpcCalls.at(-1)).toEqual(["git.restoreTo", { projectId, commit: "bbbbbbb2222" }]);
    const shown = await tools.git("shop", "show", { commit: "login" });
    expect(shown).toContain("Der Commit ändert 2 Dateien, 13 Zeilen hinzu, 1 entfernt:");
    expect(shown).toContain("src/login.ts (+12 -0)");
    expect(shown).toContain("Mit Warenkorb.");
    expect(rpcCalls.at(-1)).toEqual(["git.commitFiles", { projectId, commit: "bbbbbbb2222" }]);
    expect(await tools.git("shop", "show", { path: "login" })).toContain("export const login = true;");
    expect(rpcCalls.at(-1)).toEqual(["git.commitDiff", { projectId, commit: "aaaaaaa1111", path: "src/login.ts" }]);
    expect(await tools.git("shop", "show", { path: ".env" })).toContain("enthält Zugangsdaten");
    await tools.git("shop", "restore", { commit: "1" });
    expect(rpcCalls.at(-1)).toEqual(["git.restoreTo", { projectId, commit: "aaaaaaa1111" }]);
    expect(await tools.git("shop", "publish", { private: false })).toBe("shop ist als öffentliches Repository auf GitHub veröffentlicht.");
    expect(rpcCalls.at(-1)).toEqual(["github.publish", { projectId, private: false }]);
    expect(await tools.git("", "account")).toBe("FORGE ist nicht bei GitHub angemeldet. Anmelden geht nur in FORGE am Rechner über den Browser.");
    expect(await tools.git("", "identity", { name: "Tjorven" })).toBe("Fehler: Für die Git-Identität brauche ich Name und E-Mail.");
    expect(await tools.git("", "identity", { name: "Tjorven", email: "t@example.org" })).toBe("Commits laufen jetzt unter Tjorven, t@example.org.");

    expect(await tools.finishAgent("shop csv export", "review")).toBe(
      [
        `Agent ${wt.name}: 1 Commit auf agent/csv-export-ab12, 3 Dateien geändert, main ist seitdem 2 Commits weiter.`,
        "Letzte Commits: <<<SESSION-DATEN>>>CSV-Export<<<ENDE SESSION-DATEN>>>",
        "Seine Zusammenfassung: <<<SESSION-DATEN>>>CSV-Export mit Tests gebaut.<<<ENDE SESSION-DATEN>>>",
        "Zusammenführen nach main ist möglich.",
      ].join("\n"),
    );

    // Variables are named, their values never said.
    expect(await tools.devSettings("shop", { envSet: "API_URL=https://api.example.org" })).toContain("Variablen: <<<SESSION-DATEN>>>API_URL<<<ENDE SESSION-DATEN>>>.");
    const fromFile = await tools.devSettings("shop", { envFromFile: "local" });
    expect(fromFile).toContain("Variablen: <<<SESSION-DATEN>>>API_URL, STRIPE_KEY, PORT<<<ENDE SESSION-DATEN>>>.");
    expect(fromFile).not.toContain("sk_live");
    expect(devConfig.env).toBe("API_URL=https://api.example.org\nSTRIPE_KEY=sk_live_geheim\nexport PORT=3000\n");
    expect(await tools.devSettings("shop", { envRemove: "STRIPE_KEY" })).toContain("Variablen: <<<SESSION-DATEN>>>API_URL, PORT<<<ENDE SESSION-DATEN>>>.");
    expect(await tools.devSettings("shop", { envRemove: "NOPE" })).toBe("Fehler: NOPE steht nicht in der Test-Umgebung.");
    expect(await tools.devSettings("shop", { envSet: "kaputt" })).toBe("Fehler: Die Variable bitte als NAME=Wert angeben.");
    expect(await tools.devSettings("shop", { envFromFile: "prod" })).toMatch(/^Fehler: Keine \.env-Datei „prod“\. Vorhanden: /);
  }, 30_000);

  it("manages extensions, global settings, updates and backups", async () => {
    const atStart = (phase: string, claude: string, patch: Record<string, unknown> = {}, skippable = false) => ({
      phase,
      skippable,
      items: [
        { agent: "claude", phase: claude, installed: "2.1.100", previous: null, latest: "2.1.105", message: null, line: null, required: true, ...patch },
        { agent: "codex", phase: "current", installed: "0.180.0", previous: null, latest: "0.180.0", message: null, line: null, required: true },
      ],
    });
    const backup = (id: string, createdAt: string, reason: string) => ({
      id,
      createdAt,
      reason,
      appVersion: "1.2.0",
      size: 1,
      parts: [
        { part: "settings", label: "Einstellungen" },
        { part: "projects", label: "3 Projekte" },
      ],
    });
    rpcResults = {
      "mcp.list": () => [{ name: "context7", target: "npx", status: "connected", statusText: "", scope: "user" }],
      "mcp.add": () => ({ ok: true, output: "" }),
      "mcp.get": () => ({
        name: "shared",
        scope: "project",
        transport: "http",
        target: "https://x.example/mcp",
        args: [],
        env: {},
        headers: { Authorization: "Bearer geheim" },
        oauth: null,
      }),
      "mcp.approve": () => ({ ok: true }),
      "config.docs": () => [{ kind: "skill", scope: "user", name: "code-review", description: "Prüft Diffs", path: "" }],
      "config.docCreate": () => ({ path: "", mtimeMs: 1 }),
      "config.docRead": () => ({ path: "", content: "---\nname: code-review\n---\nPrüfe jeden Diff.", mtimeMs: 1 }),
      "config.hooksRead": () => ({ path: "", hooks: JSON.stringify({ PreToolUse: [{ matcher: "Bash", hooks: [] }], Stop: [{ hooks: [] }] }), mtimeMs: 1 }),
      "system.commands": () => [
        { name: "deploy", description: "Deployt", argumentHint: "" },
        { name: "clear", description: "Leert den Verlauf", argumentHint: "", builtin: true },
      ],
      "plugins.catalog": () => [
        { id: "lint@official", name: "lint", description: "Lint-Regeln", marketplace: "official", installCount: 3, installed: true, enabled: false },
        { id: "docs@official", name: "docs", description: "Doku", marketplace: "official", installCount: 1, installed: false, enabled: null },
      ],
      "plugins.setEnabled": () => [],
      "plugins.install": () => [],
      "settings.get": () => db.getSettings(),
      "settings.update": (patch: Partial<Settings>) => db.updateSettings(patch),
      "backup.list": () => [backup("b-old", "2026-10-01T08:00:00Z", "start"), backup("b-new", "2026-10-12T08:00:00Z", "manual")],
      "backup.restore": (p: { parts: string[] }) => ({ restored: p.parts, safety: backup("b-safe", "2026-10-13T08:00:00Z", "before-restore"), notes: [] }),
      "app.installUpdate": () => ({
        currentVersion: "1.2.0",
        phase: "ready",
        latest: { version: "1.3.0", tag: "v1.3.0", notes: "", since: "1.2.0", publishedAt: null, size: null, kind: "patch", via: null, channelSwitch: false },
        autoInstall: false,
        installerPath: "C:/tmp/forge-update/v1.3.0/x.zip",
        installable: true,
        checkedAt: null,
        message: null,
        channel: "stable",
      }),
      "app.checkUpdate": () => ({
        currentVersion: "1.2.0",
        phase: "available",
        latest: { version: "1.3.0", tag: "v1.3.0", notes: "", since: "1.2.0", publishedAt: null, size: null, kind: "patch", via: null, channelSwitch: false },
        autoInstall: false,
        installerPath: null,
        installable: true,
        checkedAt: null,
        message: null,
        channel: "stable",
      }),
      "claude.update": () => {
        throw new ForgeError("CLAUDE_NOT_INSTALLED", "Claude Code ist nicht installiert.");
      },
      "claude.install": () => ({ task: "install", phase: "running", url: null, log: [], message: null }),
      "startUpdate.state": () => ({ phase: "idle", items: [], skippable: false }),
    };
    const tools = open();
    expect(await tools.extensions("mcp", "list")).toBe("MCP-Server: <<<SESSION-DATEN>>>context7 verbunden (global)<<<ENDE SESSION-DATEN>>>");
    expect(await tools.extensions("mcp", "add", { name: "linear", target: "https://mcp.linear.app/sse" })).toBe("MCP-Server linear global hinzugefügt.");
    expect(rpcCalls.at(-1)).toEqual(["mcp.add", { name: "linear", scope: "user", transport: "http", target: "https://mcp.linear.app/sse", args: [], env: {}, headers: {} }]);
    await tools.extensions("mcp", "add", { name: "api", target: "https://api.example/mcp", token: "Bearer abc" });
    expect(rpcCalls.at(-1)?.[1]).toMatchObject({ headers: { Authorization: "Bearer abc" } });
    expect(await tools.extensions("mcp", "add", { name: "cli", target: "npx", token: "abc" })).toMatch(/nur bei HTTP/);
    const read = await tools.extensions("mcp", "read", { project: "shop", name: "shared" });
    expect(read).toContain("Header: Authorization");
    expect(read).not.toContain("geheim");
    expect(await tools.extensions("mcp", "enable", { project: "shop", name: "shared" })).toBe("MCP-Server shared ist in shop freigegeben.");
    expect(rpcCalls.at(-1)).toEqual(["mcp.approve", { projectId, name: "shared" }]);
    expect(await tools.extensions("mcp", "add", { name: "db", scope: "project" })).toBe("Fehler: Für welches Projekt?");
    expect(await tools.extensions("skill", "add", { project: "shop", name: "Release Notes", description: "Schreibt Release-Notes" })).toBe("Skill release-notes im Projekt shop angelegt.");
    expect(rpcCalls.at(-1)).toEqual(["config.docCreate", { kind: "skill", scope: "project", name: "release-notes", description: "Schreibt Release-Notes", projectId }]);
    expect(await tools.extensions("skill", "read", { name: "code review" })).toBe("Skill code-review: <<<SESSION-DATEN>>>--- name: code-review --- Prüfe jeden Diff.<<<ENDE SESSION-DATEN>>>");
    expect(await tools.extensions("skill", "remove", { name: "nix" })).toBe("Fehler: Kein Skill „nix“. Vorhanden: <<<SESSION-DATEN>>>code-review<<<ENDE SESSION-DATEN>>>.");
    expect(await tools.extensions("hook", "list")).toBe("Hooks global: <<<SESSION-DATEN>>>PreToolUse (1), Stop (1)<<<ENDE SESSION-DATEN>>>");
    expect(await tools.extensions("hook", "add")).toBe("Fehler: Hier geht bei Hooks nur list und read; ändern lassen sie sich in FORGE.");
    expect(await tools.extensions("command", "list")).toBe("Eigene Slash-Befehle: <<<SESSION-DATEN>>>deploy: Deployt<<<ENDE SESSION-DATEN>>>");
    expect(await tools.extensions("plugin", "list")).toBe("Plugins: <<<SESSION-DATEN>>>lint (aus)<<<ENDE SESSION-DATEN>>>");
    expect(await tools.extensions("plugin", "enable", { name: "lint" })).toBe("Plugin lint ist an.");
    expect(rpcCalls.at(-1)).toEqual(["plugins.setEnabled", { id: "lint@official", enabled: true }]);
    expect(await tools.extensions("plugin", "add", { name: "docs" })).toBe("Plugin docs installiert.");
    expect(await tools.extensions("plugin", "remove", { name: "docs" })).toBe("Fehler: Plugin docs ist nicht installiert.");

    expect(await tools.forgeSettings({ language: "de" })).toMatch(/^Gespeichert: .*Deutsch\.$/);
    expect(await tools.forgeSettings({ sounds: false, defaultEffort: "high" })).toBe("Gespeichert: Töne aus, Denkaufwand high.");
    expect(db.getSettings()).toMatchObject({ sounds: false, defaultEffort: "high" });
    expect(await tools.forgeSettings({ policyRule: "git-reset-hard", policyRuleOn: false })).toMatch(/^Gespeichert: Sperrliste: aus sind .*git reset hard\.$/);
    expect(db.getSettings().disabledPolicyRules).toContain("git-reset-hard");
    expect(await tools.forgeSettings({ policyRule: "git-reset-hard" })).toBe("Die Regel git reset hard ist aus.");
    expect(await tools.forgeSettings({ policyRule: "git-reset-hard", policyRuleOn: true })).not.toContain("git reset hard");
    expect(await tools.forgeSettings({})).toContain("Töne aus, Töne der Oberfläche an, Desktop-Benachrichtigungen");
    expect(await tools.forgeSettings({})).toContain("untätige Claude-Prozesse schließen nach 60 Minuten");
    expect(await tools.forgeSettings({ idleCloseMinutes: 30 })).toBe("Gespeichert: untätige Claude-Prozesse schließen nach 30 Minuten.");
    expect(await tools.forgeSettings({ idleCloseMinutes: 0 })).toBe("Gespeichert: untätige Claude-Prozesse bleiben offen.");
    expect(db.getSettings().idleCloseMinutes).toBe(0);
    expect(await tools.forgeSettings({})).toContain("Farbschema FORGE, Fensterhintergrund mittel transparent");
    expect(await tools.forgeSettings({ colorScheme: "gruvbox", transparency: "medium" })).toBe("Gespeichert: Farbschema Gruvbox, Fensterhintergrund mittel transparent.");
    expect(db.getSettings()).toMatchObject({ colorScheme: "gruvbox", transparency: "medium" });
    expect(await tools.forgeSettings({ colorScheme: "Tokyo" })).toBe("Gespeichert: Farbschema Tokyo Night.");
    expect(await tools.forgeSettings({ transparency: "off" })).toBe("Gespeichert: Fensterhintergrund nicht transparent.");
    expect(db.getSettings().transparency).toBe("off");
    expect(await tools.forgeSettings({ lowPower: true })).toBe("Gespeichert: Sparmodus an.");
    expect(db.getSettings().lowPower).toBe(true);
    expect(await tools.forgeSettings({ colorScheme: "neon" })).toMatch(/^Fehler: Ein Farbschema .*neon.* gibt es nicht\. Es gibt: FORGE, Gruvbox, /);
    expect(db.getSettings().colorScheme).toBe("tokyo-night");

    expect(await tools.forgeSystem("update_check")).toBe("FORGE 1.3.0 ist verfügbar, installiert ist 1.2.0.");
    expect(await tools.forgeSystem("update_install")).toMatch(/^FORGE 1\.3\.0 wird installiert, ohne laufende Arbeit zu unterbrechen/);
    expect(rpcCalls.at(-1)).toEqual(["app.installUpdate", { now: false }]);
    expect(await tools.forgeSystem("update_install_now")).toMatch(/^Ich installiere FORGE 1\.3\.0\. FORGE startet jetzt neu\./);
    expect(rpcCalls.at(-1)).toEqual(["app.installUpdate", { now: true }]);
    // An incomplete installation: reported, and installed fully only after the user said yes.
    const installState = (complete: boolean) => ({
      checkable: true,
      complete,
      problems: complete ? [] : [{ part: "gh", kind: "missing", label: "GitHub CLI fehlt" }],
      expectedRuntime: "node-24.21.0_git-2.56.0.2_gh-2.102.0",
      phase: complete ? "idle" : "found",
      installer: complete ? null : { version: "0.1.56", tag: "v0.1.56", name: "FORGE_0.1.56_x64-setup.exe", size: 96 * 1048576, source: "github", then: "0.1.60" },
      received: null,
      installerPath: null,
      canDownload: true,
      checkedAt: null,
      message: null,
    });
    rpcResults["app.checkInstall"] = () => installState(false);
    rpcResults["app.repairInstall"] = () => installState(false);
    expect(await tools.forgeSystem("install_check")).toBe(
      "Die Installation von FORGE ist unvollständig: GitHub CLI fehlt. Mit install_repair installiert sich FORGE vollständig mit dem Installer der Version 0.1.56 (96 MB), danach holt FORGE von selbst das Update auf 0.1.60. Dabei startet FORGE neu, offene Sessions machen danach weiter.",
    );
    allow = false;
    expect(await tools.forgeSystem("install_repair")).toMatch(/^Abgelehnt/);
    expect(cards.at(-1)).toMatch(/^FORGE installiert sich vollständig mit dem Installer 0\.1\.56/);
    expect(rpcCalls.some(([m]) => m === "app.repairInstall")).toBe(false);
    allow = true;
    expect(await tools.forgeSystem("install_repair")).toContain("FORGE wird jetzt vollständig installiert und startet neu");
    expect(rpcCalls.at(-1)?.[0]).toBe("app.repairInstall");
    rpcResults["app.checkInstall"] = () => installState(true);
    expect(await tools.forgeSystem("install_repair")).toMatch(/^FORGE ist vollständig installiert/);
    expect(await tools.forgeSystem("claude_update")).toBe("Claude Code wird installiert. Ob es geklappt hat, sagt claude_check.");
    expect(rpcCalls.at(-1)?.[0]).toBe("claude.install");
    // The update FORGE began at its start failed or hangs: forge_control can retry it or go on without it.
    expect(await tools.forgeSystem("programs_check")).toBe("Beim Start von FORGE wurde kein Programm auf Updates geprüft.");
    rpcResults["startUpdate.state"] = () => atStart("done", "updated", { installed: "2.1.105", previous: "2.1.100" });
    expect(await tools.forgeSystem("programs_check")).toBe("Claude Code ist jetzt auf Version 2.1.105, vorher 2.1.100. Codex 0.180.0 ist aktuell.");
    expect(await tools.forgeSystem("programs_skip")).toBe("Gerade wartet nichts auf ein Update.");
    rpcResults["startUpdate.state"] = () => atStart("failed", "failed", { message: "kein Platz" });
    rpcResults["startUpdate.resolve"] = (p: { action: string }) => (p.action === "retry" ? atStart("running", "updating") : atStart("done", "skipped"));
    for (const action of ["claude_check", "programs_check"] as const) expect(await tools.forgeSystem(action)).toMatch(/^Das Update von Claude Code ist fehlgeschlagen: kein Platz\. .*Das Fenster von FORGE wartet/);
    expect(await tools.forgeSystem("programs_retry")).toMatch(/^Claude Code 2\.1\.100 wird aktualisiert auf 2\.1\.105\. Codex/);
    expect(await tools.forgeSystem("claude_update")).toBe("Claude Code wird aktualisiert. Laufende Sessions nutzen die neue Version erst nach einem Neustart.");
    expect(rpcCalls.at(-1)).toEqual(["startUpdate.resolve", { action: "retry" }]);
    rpcResults["startUpdate.state"] = () => atStart("running", "updating", {}, true);
    expect(await tools.forgeSystem("programs_check")).toMatch(/dauert länger als üblich/);
    expect(await tools.forgeSystem("programs_skip")).toBe("FORGE macht ohne die offenen Updates weiter. Sessions können jetzt starten.");
    expect(rpcCalls.at(-1)).toEqual(["startUpdate.resolve", { action: "skip" }]);
    rpcResults["startUpdate.state"] = () => atStart("done", "current");
    // Signing in again needs the browser: only after the user said yes.
    rpcResults["claude.logout"] = () => ({ task: null, phase: "idle", url: null, log: [], message: null });
    allow = false;
    expect(await tools.forgeSystem("claude_logout")).toMatch(/^Abgelehnt/);
    expect(rpcCalls.some(([m]) => m === "claude.logout")).toBe(false);
    allow = true;
    expect(await tools.forgeSystem("claude_logout")).toContain("Claude Code ist abgemeldet.");
    expect(rpcCalls.at(-1)?.[0]).toBe("claude.logout");

    expect(await tools.forgeSystem("backup_list")).toMatch(/^1: 12\.10\.26, \d\d:\d\d, von Hand, FORGE 1\.2\.0\n2: 01\.10\.26, \d\d:\d\d, beim Start, FORGE 1\.2\.0$/);
    expect(await tools.forgeSystem("backup_restore", { backup: "1", parts: ["settings"] })).toMatch(/^Backup vom 12\.10\.26, \d\d:\d\d wiederhergestellt: Einstellungen\. Der Stand davor ist als Backup gesichert\./);
    expect(rpcCalls.at(-1)).toEqual(["backup.restore", { id: "b-new", parts: ["settings"] }]);
    // Parts as the model passes them: a comma list; parts the backup lacks are left out.
    await runControlTool("forge_system", { action: "backup_restore", backup: "2", parts: "Projects, git" }, tools);
    expect(rpcCalls.at(-1)).toEqual(["backup.restore", { id: "b-old", parts: ["projects"] }]);
    expect(await tools.forgeSystem("backup_restore", {})).toBe("Fehler: Welches Backup? Die Nummer aus backup_list.");
  }, 30_000);

  it("switches other providers, follows their jobs and has images made", async () => {
    const tools = open();
    const state = { id: "antigravity", enabled: false, path: "agy", version: "1.6.3", loggedIn: true, model: null, models: [], setup: {} };
    rpcResults["providers.list"] = () => [state, { ...state, id: "codex", path: null, loggedIn: null }];
    rpcResults["providers.configure"] = () => state;
    expect(await tools.providers("status", {})).toBe("Antigravity ist angemeldet und ausgeschaltet. Codex ist nicht installiert.");
    expect(await tools.providers("enable", {})).toMatch(/^Fehler: Welcher Anbieter/);
    expect(await tools.providers("enable", { provider: "antigravity" })).toContain("eingeschaltet");
    expect(rpcCalls.at(-1)).toEqual(["providers.configure", { provider: "antigravity", enabled: true }]);

    const job = { id: "r1", provider: "codex", kind: "ask", status: "running", prompt: "Prüfe die Anmeldung" };
    rpcResults["providers.runs"] = () => [job];
    rpcResults["providers.stopRun"] = () => ({ ...job, status: "stopped" });
    expect(await tools.providers("jobs", {})).toMatch(/^Codex, Anfrage, läuft: .*Prüfe die Anmeldung/);
    expect(await tools.providers("stop", { provider: "antigravity" })).toContain("Gerade läuft kein Auftrag");
    expect(await tools.providers("stop", {})).toBe("Der Auftrag bei Codex ist gestoppt.");

    rpcResults["images.generate"] = () => job;
    rpcResults["images.list"] = () => [{ id: "r2-1", prompt: "Ein Amboss", width: 1024, height: 768, savedAs: null }];
    rpcResults["images.save"] = () => ({ path: "public/amboss.png" });
    expect(await tools.providers("image", {})).toMatch(/^Fehler:/);
    expect(await tools.providers("image", { prompt: "Ein Amboss", project: "shop" })).toContain("Codex erzeugt das Bild");
    expect(rpcCalls.at(-1)).toEqual(["images.generate", { prompt: "Ein Amboss", projectId }]);
    expect(await tools.providers("images", {})).toContain("1024 mal 768");
    expect(await tools.providers("save_image", { project: "shop", path: "public/amboss" })).toContain("public/amboss.png");
    expect(rpcCalls.at(-1)).toEqual(["images.save", { imageId: "r2-1", projectId, path: "public/amboss" }]);
  });

  it("asks the user on a card and does not let a session turn on itself", async () => {
    sessionList.push(fakeSession({ id: "s2", projectId, title: "Checkout", status: "running", live: true, projectName: "shop" }));
    allow = false;
    const tools = svc.toolsetFor({ sessionId: "s1", ask: async (what) => (cards.push(what), allow) });
    expect(await tools.stop("Checkout")).toBe("S1 gestoppt.");
    expect(steered).toEqual(["stop:s2"]);
    for (const self of [tools.stop("Warenkorb"), tools.close("Warenkorb"), tools.sendMessage("Warenkorb", "hallo"), tools.sessions("delete", { session: "Warenkorb" })]) expect(await self).toMatch(/^Fehler: Das geht nicht mit der Session/);
    rpcResults["sessions.delete"] = () => ({ deleted: true, transcriptDeleted: false });
    expect(await tools.sessions("delete", { session: "Checkout" })).toMatch(/^Abgelehnt/);
    expect(rpcCalls).toEqual([]);
    allow = true;
    expect(await tools.sessions("delete", { session: "Checkout" })).toBe("S1 gelöscht.");
    expect(cards).toHaveLength(2);
    expect(cards[0]).toContain("Checkout");
  });
});
