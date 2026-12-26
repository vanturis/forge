import path from "node:path";
import type { WorktreeSetup } from "../automation/worktree-setup.js";
import { ForgeError, type DevServerState, type DevService } from "@forge/protocol";
import type { DevServerPrep, DevServerService } from "../devserver/dev-server.js";
import { parseDotenv } from "./dev-tools.js";
import type { DevToolsService, DevSettingsChange } from "./dev-tools.js";
import { startsDevServer } from "./own-server.js";
import type { TestDbService } from "./test-db.js";
import { tr } from "../i18n/index.js";

/** dev-server, database, all, or a further process by its id or name */
export type DevTarget = string;
export type DevAction = "start" | "stop" | "restart" | "reset";

/** Output lines Claude gets from the dev server. */
const CLAUDE_OUTPUT_LINES = 40;
/** So long a start is watched for the address; after that the server goes on by itself. */
const ADDRESS_WAIT_MS = 45_000;
const ADDRESS_POLL_MS = 250;
const SERVICE_WAIT_MS = 6000;
const SERVICE_OUTPUT_LINES = 12;

function lastLines(text: string, n: number): string {
  return text.trimEnd().split(/\r?\n/).slice(-n).join("\n");
}

/**
 * Brings the dev tools together: what the dev server and the test command get (test environment,
 * database URL), and what Claude can see and do through the FORGE tools.
 */
export class DevEnvironment {
  constructor(
    private readonly devTools: DevToolsService,
    private readonly testDb: TestDbService,
    private readonly devServers: () => DevServerService,
    /** preparation of agents' worktrees: their own dev server port and what is still being set up */
    private readonly setup: () => WorktreeSetup | null = () => null,
    private readonly addressWaitMs = ADDRESS_WAIT_MS,
  ) {}

  /** Before the dev server starts: test environment, the database if it starts along, its URL, an agent's own port. */
  async devServerPrep(projectId: string, command?: string, service?: DevService): Promise<DevServerPrep> {
    const cfg = this.devTools.get(projectId);
    const env = this.devTools.testVariables(projectId);
    const notes: string[] = [];
    const names = Object.keys(env);
    if (names.length) notes.push(tr().system.environment.testEnv(names.join(", ")));
    if (service) {
      const more = parseDotenv(service.env);
      Object.assign(env, more);
      if (Object.keys(more).length) notes.push(tr().system.environment.serviceEnv(Object.keys(more).join(", ")));
    }
    // The port of an agent's worktree belongs to its dev server alone.
    const own = command && !service ? await this.setup()?.devServerPort(projectId, command) : null;
    if (own) {
      Object.assign(env, own.env);
      notes.push(own.note);
    }
    if (cfg.database.withDevServer && !this.testDb.isRunning(projectId)) {
      try {
        await this.testDb.start(projectId);
      } catch (e) {
        notes.push(e instanceof Error ? e.message : String(e));
      }
    }
    const url = this.testDb.runningUrl(projectId);
    if (url && cfg.database.envVar) {
      env[cfg.database.envVar] = url;
      notes.push(tr().system.environment.dbVar(cfg.database.envVar, url.replace(/^.*@/, "")));
    }
    return { env, notes, command: own?.command };
  }

  /** Start context of a session in an agent's worktree: what FORGE prepares there. */
  setupContext(projectId: string): string {
    return this.setup()?.context(projectId) ?? "";
  }

  /** For the auto-test command: same variables, the database only when it already runs. */
  testCommandEnv(projectId: string): Record<string, string> {
    const env = this.devTools.testVariables(projectId);
    const envVar = this.devTools.get(projectId).database.envVar;
    const url = this.testDb.runningUrl(projectId);
    if (url && envVar) env[envVar] = url;
    return env;
  }

  /**
   * Current state for Claude (FORGE tool dev_environment). Values of the test environment stay out.
   * `waitMs`: in an agent's worktree, first wait that long for its preparation.
   */
  async describe(projectId: string, waitMs = 0): Promise<string> {
    const setup = this.setup();
    if (setup && waitMs > 0) await setup.wait(projectId, waitMs);
    const prepared = setup?.describe(projectId) ?? "";
    const cfg = this.devTools.get(projectId);
    const db = this.testDb.state(projectId);
    const dev = await this.devServers().state(projectId);
    const out = this.devServers().output(projectId);
    const testVars = Object.keys(this.devTools.testVariables(projectId));
    const t = tr().system.environment;
    const lines = [
      prepared,
      t.devServer,
      `  Status: ${dev.status}${dev.exitCode !== null ? t.exitCode(dev.exitCode) : ""}`,
      t.command(dev.command ?? dev.effectiveCommand ?? null),
      dev.url ? t.address(dev.url) : "",
      t.database(db.version),
      `  Status: ${db.status}${db.error ? t.dbError(db.error) : ""}`,
      t.connection(db.url),
      t.withDevServer(cfg.database.withDevServer, cfg.database.envVar || null),
      t.testEnvState(cfg.useEnv, testVars),
      ...(await this.servicesText(projectId)),
      out.trim() ? t.lastOutput(lastLines(out, CLAUDE_OUTPUT_LINES)) : "",
    ];
    return lines.filter(Boolean).join("\n");
  }

  async control(projectId: string, target: DevTarget, action: DevAction): Promise<string> {
    const t = tr().system.environment;
    if (target === "all") {
      // The database first: the others may need it.
      const parts = [await this.control(projectId, "database", action), ...(action === "reset" ? [] : [await this.control(projectId, "dev-server", action)])];
      for (const s of action === "reset" ? [] : this.devTools.get(projectId).services) if (!s.withDevServer) parts.push(await this.control(projectId, s.id, action));
      return parts.join("\n");
    }
    if (target !== "database" && target !== "dev-server") return this.controlService(projectId, this.serviceNamed(projectId, target), action);
    if (target === "database") {
      if (action === "start") return t.dbRunning((await this.testDb.start(projectId)).url);
      if (action === "stop") return (await this.testDb.stop(projectId), t.dbStopped);
      if (action === "restart") {
        await this.testDb.stop(projectId);
        return t.dbRestarted((await this.testDb.start(projectId)).url);
      }
      const running = this.testDb.isRunning(projectId);
      await this.testDb.reset(projectId);
      if (running) await this.testDb.start(projectId);
      return running ? t.dbResetRunning : t.dbReset;
    }
    const dev = this.devServers();
    if (action === "reset") return t.resetOnlyDb;
    if (action === "stop") return (await dev.stop(projectId), t.devStopped);
    if (action === "restart") await dev.stop(projectId);
    const s = await dev.start(projectId);
    return this.started(projectId, t.devStarted(action === "restart", s.command ?? ""));
  }

  private serviceNamed(projectId: string, ref: string): DevService {
    const all = this.devTools.get(projectId).services;
    const q = ref.trim().toLowerCase();
    const hit = all.find((s) => s.id === q || s.name.toLowerCase() === q);
    if (!hit) throw new ForgeError("NOT_FOUND", tr().system.environment.noTarget(ref, ["dev-server", "database", "all", ...all.map((s) => s.name)].join(", ")));
    return hit;
  }

  private async controlService(projectId: string, s: DevService, action: DevAction): Promise<string> {
    const t = tr().system.environment;
    const dev = this.devServers();
    if (action === "reset") return t.resetOnlyDb;
    if (action !== "start") await dev.stop(projectId, s.id);
    if (action === "stop") return t.serviceStopped(s.name);
    await dev.start(projectId, s.id);
    return this.started(projectId, t.serviceStarted(s.name, action === "restart", s.command), s.id);
  }

  private async servicesText(projectId: string): Promise<string[]> {
    const t = tr().system.environment;
    const services = this.devTools.get(projectId).services;
    if (!services.length) return [];
    const states = await this.devServers().servicesOf(projectId);
    return [
      t.services,
      ...services.map((s, i) => {
        const st = states[i]!;
        const out = this.devServers().output(projectId, s.id).trim();
        const line = t.serviceLine(s.name, `${st.status}${st.exitCode !== null ? t.exitCode(st.exitCode) : ""}`, s.command, s.cwd || null, st.url, s.withDevServer);
        return out ? `${line}\n${lastLines(out, SERVICE_OUTPUT_LINES).replace(/^/gm, "      ")}` : line;
      }),
    ];
  }

  /** The start with its address, or why there is none: without it an agent would go and start a server of its own. */
  private async started(projectId: string, head: string, service?: string): Promise<string> {
    const t = tr().system.environment;
    const dev = this.devServers();
    // A worker or a watcher never prints an address: it only has to survive its first seconds.
    const until = Date.now() + (service ? Math.min(SERVICE_WAIT_MS, this.addressWaitMs) : this.addressWaitMs);
    let s: DevServerState = await dev.state(projectId, service);
    while (s.status === "running" && !s.url && Date.now() < until) {
      await new Promise((r) => setTimeout(r, ADDRESS_POLL_MS));
      s = await dev.state(projectId, service);
    }
    if (s.url) return `${head}\n${t.devAddress(s.url)}`;
    if (service && (s.status === "running" || s.exitCode === 0)) return s.status === "running" ? head : t.serviceDone(s.command ?? "");
    const out = dev.output(projectId, service).trim();
    const tail = out ? `\n${t.lastOutput(lastLines(out, CLAUDE_OUTPUT_LINES))}` : "";
    return s.status === "running" ? `${head}\n${t.devNoAddress}${tail}` : `${t.devFailed(s.error ?? (s.exitCode !== null ? t.exitCode(s.exitCode).trim() : ""))}${tail}`;
  }

  /** Test environment, test database and commands, changed by whoever works in a session. Values are never told, only names. */
  async configure(projectId: string, change: DevSettingsChange): Promise<string> {
    const t = tr().system.environment;
    const { config, changed, project, removed } = await this.devTools.change(projectId, change);
    for (const id of removed) await this.devServers().forget(projectId, id);
    const lines = [
      changed ? t.settingsSaved : t.settingsNow,
      t.testEnvState(config.useEnv, Object.keys(this.devTools.testVariables(projectId))),
      t.withDevServer(config.database.withDevServer, config.database.envVar || null),
      t.command(project.devCommand ?? (await this.devServers().state(projectId)).effectiveCommand ?? null),
      t.testCommand(project.testCommand),
      ...(await this.servicesText(projectId)),
      changed && this.devServers().isRunning(projectId) ? t.settingsRestart : "",
    ];
    return lines.filter(Boolean).join("\n");
  }

  /** What to say to a session about to start the project's dev server in its own shell; null when it does not. */
  async ownServerHint(projectId: string, command: string, dir: string): Promise<string | null> {
    const dev = await this.devServers().state(projectId);
    for (const s of this.devTools.get(projectId).services) {
      const own = startsDevServer(command, s.command, path.resolve(dir, s.cwd), dir, false);
      if (own) return tr().system.environment.ownService(own, s.name);
    }
    const line = dev.effectiveCommand && startsDevServer(command, dev.effectiveCommand, dir);
    return !line ? null : tr().system.environment.ownServer(line, dev.status === "running" ? dev.url : null);
  }
}
