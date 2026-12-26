import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { ForgeError, type DevServerState, type DevService } from "@forge/protocol";
import type { ProjectManager } from "../projects/project-manager.js";
import { detectDevCommand } from "../projects/dev-command.js";
import { GROUP_SPAWN, killTree, onFinished } from "../util/proc.js";
import { tr } from "../i18n/index.js";

/** Kept per project; older output is dropped. */
const MAX_LOG_CHARS = 200_000;
/** Output is batched so a chatty dev server does not flood the UI with events. */
const FLUSH_MS = 120;

export interface DevServerPrep {
  env: Record<string, string>;
  notes: string[];
  /** command to run instead, e.g. with the port of an agent's worktree */
  command?: string;
}

interface Running {
  child: ChildProcess | null;
  state: DevServerState;
  log: string;
  pending: string;
  flushTimer: ReturnType<typeof setTimeout> | null;
  stopping: boolean;
  /** waiting for prepare (test database, possibly its first download); no process yet */
  preparing: boolean;
  /** resolves once the process has exited and its output is read */
  finished: Promise<void>;
}

// eslint-disable-next-line no-control-regex -- ANSI escape sequences start with ESC
const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]|\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)|\u001b[()][A-Z0-9]/g;

export function stripAnsi(text: string): string {
  return text.replace(ANSI, "");
}

const URL_RE = /\bhttps?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\]|\d{1,3}(?:\.\d{1,3}){3}|[a-z0-9-]+(?:\.[a-z0-9-]+)*):\d{2,5}(?:\/[^\s"'<>`]*)?/gi;

/**
 * First local address in dev server output ("Local: http://localhost:5173/"). Addresses on this
 * machine win over network ones; wildcard hosts are shown as localhost.
 */
export function findLocalUrl(text: string): string | null {
  const found = [...stripAnsi(text).matchAll(URL_RE)].map((m) => m[0].replace(/[.,;:)\]]+$/, ""));
  if (!found.length) return null;
  const local = found.find((u) => /\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\])[:/]/i.test(u)) ?? found[0]!;
  return local.replace(/\/\/(0\.0\.0\.0|\[::1?\])(?=:)/, "//localhost");
}

/** The dev server is kept under its project, a further process under both. */
const keyOf = (projectId: string, service?: string) => (service ? `${projectId}#${service}` : projectId);

/**
 * Runs the dev server of a project and its further processes (e.g. "pnpm dev"). Like the test command this intentionally uses
 * a shell: the command comes from the user's project settings or the project's own package.json.
 * If the sidecar crashes, the desktop shell's job object ends the servers it left behind.
 */
export class DevServerService {
  private servers = new Map<string, Running>();
  private starting = new Map<string, Promise<DevServerState>>();

  constructor(
    private readonly projects: ProjectManager,
    private readonly env: () => Record<string, string>,
    private readonly emit: (e: { event: "devserver.updated"; payload: DevServerState } | { event: "devserver.output"; payload: { projectId: string; service?: string; text: string } }) => void,
    /** test environment, test database and port for the start; `notes` go into the output */
    private readonly prepare?: (projectId: string, command: string, service?: DevService) => Promise<DevServerPrep>,
    /** further processes of a project (dev tools) */
    private readonly services: (projectId: string) => DevService[] = () => [],
  ) {}

  private service(projectId: string, id: string): DevService {
    const found = this.services(projectId).find((s) => s.id === id);
    if (!found) throw new ForgeError("NOT_FOUND", tr().system.devServer.noService(id));
    return found;
  }

  private identity(projectId: string, service?: string) {
    return service ? { service, serviceName: this.services(projectId).find((s) => s.id === service)?.name ?? service } : {};
  }

  /** The further processes and how they stand. */
  servicesOf(projectId: string): Promise<DevServerState[]> {
    return Promise.all(this.services(projectId).map((s) => this.state(projectId, s.id)));
  }

  private async effectiveCommand(projectId: string, service?: string): Promise<string | null> {
    if (service) return this.services(projectId).find((s) => s.id === service)?.command ?? null;
    const p = this.projects.get(projectId);
    return p.devCommand ?? (p.exists ? await detectDevCommand(p.path) : null);
  }

  async state(projectId: string, service?: string): Promise<DevServerState> {
    const r = this.servers.get(keyOf(projectId, service));
    const effectiveCommand = await this.effectiveCommand(projectId, service);
    if (r) return { ...r.state, effectiveCommand };
    return { projectId, ...this.identity(projectId, service), status: "stopped", command: null, url: null, startedAt: null, exitCode: null, error: null, effectiveCommand };
  }

  /** A server of the project is up or starting (cheap: no command detection). */
  isRunning(projectId: string, service?: string): boolean {
    const key = keyOf(projectId, service);
    return this.starting.has(key) || this.servers.get(key)?.state.status === "running";
  }

  output(projectId: string, service?: string): string {
    const r = this.servers.get(keyOf(projectId, service));
    return r ? r.log + r.pending : "";
  }

  /** Concurrent calls (a double click) share one start instead of launching two processes. */
  start(projectId: string, service?: string): Promise<DevServerState> {
    const key = keyOf(projectId, service);
    const pending = this.starting.get(key);
    if (pending) return pending;
    // What belongs to the dev server comes up beside it; one that fails says so itself and holds nobody up.
    if (!service) for (const s of this.services(projectId)) if (s.withDevServer) void this.start(projectId, s.id).catch(() => null);
    const p: Promise<DevServerState> = this.doStart(projectId, service).finally(() => {
      if (this.starting.get(key) === p) this.starting.delete(key);
    });
    this.starting.set(key, p);
    return p;
  }

  private async doStart(projectId: string, serviceId?: string): Promise<DevServerState> {
    const key = keyOf(projectId, serviceId);
    const project = this.projects.requireExisting(projectId);
    const service = serviceId ? this.service(projectId, serviceId) : undefined;
    const cwd = service?.cwd ? path.resolve(project.path, service.cwd) : project.path;
    if (!existsSync(cwd)) throw new ForgeError("VALIDATION", tr().system.devServer.noFolder(service!.cwd));
    const running = this.servers.get(key);
    if (running?.state.status === "running") return this.state(projectId, serviceId);
    const command = await this.effectiveCommand(projectId, serviceId);
    if (!command) {
      throw new ForgeError("VALIDATION", tr().system.devServer.noCommand);
    }
    let markFinished = () => {};
    const r: Running = {
      child: null,
      state: { projectId, ...this.identity(projectId, serviceId), status: "running", command, url: null, startedAt: new Date().toISOString(), exitCode: null, error: null, effectiveCommand: command },
      log: "",
      pending: "",
      flushTimer: null,
      stopping: false,
      preparing: false,
      finished: new Promise<void>((resolve) => (markFinished = resolve)),
    };
    this.servers.set(key, r);
    let prep: DevServerPrep = { env: {}, notes: [] };
    if (this.prepare) {
      // Shown as starting while the test database comes up (its first start downloads PostgreSQL).
      this.emitState(r);
      r.preparing = true;
      try {
        prep = await this.prepare(projectId, command, service);
      } catch (e) {
        prep = { env: {}, notes: [tr().system.devServer.envNotSet(e instanceof Error ? e.message : String(e))] };
      } finally {
        r.preparing = false;
      }
      // Stopped while waiting: the test database keeps starting on its own, the dev server does not.
      if (r.stopping || this.servers.get(key) !== r) {
        markFinished();
        return this.state(projectId, serviceId);
      }
    }
    for (const note of prep.notes) this.append(r, `[FORGE] ${note}\n`);
    const line = prep.command ?? command;
    if (line !== command) r.state = { ...r.state, command: line };
    this.append(r, `$ ${line}\n`);
    // BROWSER=none: dev servers like Create React App would otherwise open a browser on their own.
    const child = spawn(line, {
      cwd,
      env: { ...this.env(), ...prep.env, BROWSER: "none" },
      shell: true,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
      ...GROUP_SPAWN,
    });
    r.child = child;
    if (service?.url) r.state = { ...r.state, url: service.url };
    const onData = (d: string) => {
      this.append(r, stripAnsi(d));
      if (!r.state.url) {
        const url = findLocalUrl(r.log.slice(-4000) + r.pending);
        if (url) this.update(r, { url });
      }
    };
    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");
    child.stdout?.on("data", onData);
    child.stderr?.on("data", onData);
    child.on("error", (e) => {
      this.append(r, `\n${e.message}\n`);
      this.update(r, { status: "failed", error: e.message });
      markFinished();
    });
    onFinished(child, (code) => {
      markFinished();
      if (this.servers.get(key) !== r) return;
      this.flush(r);
      if (r.stopping) this.update(r, { status: "stopped", exitCode: code });
      else if (r.state.status !== "failed") {
        this.append(r, `\n[Prozess beendet, Exit-Code ${code ?? "?"}]\n`);
        this.update(r, { status: "exited", exitCode: code });
      }
    });
    this.emitState(r);
    return this.state(projectId, serviceId);
  }

  async stop(projectId: string, service?: string): Promise<DevServerState> {
    const key = keyOf(projectId, service);
    if (!service) await Promise.all(this.services(projectId).filter((s) => s.withDevServer && this.isRunning(projectId, s.id)).map((s) => this.stop(projectId, s.id)));
    const preparing = this.servers.get(key);
    if (preparing?.preparing && !preparing.stopping) {
      // Not waiting for prepare: a first PostgreSQL download can take minutes.
      preparing.stopping = true;
      this.starting.delete(key);
      this.update(preparing, { status: "stopped" });
      return this.state(projectId, service);
    }
    await this.starting.get(key)?.catch(() => null);
    const r = this.servers.get(key);
    if (r?.child && r.state.status === "running") {
      r.stopping = true;
      killTree(r.child);
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([r.finished, new Promise<void>((resolve) => (timer = setTimeout(resolve, 5000)))]);
      clearTimeout(timer);
      if (r.state.status === "running") this.update(r, { status: "stopped" });
    }
    return this.state(projectId, service);
  }

  /** Forgets a project (removed from FORGE), or one process of it: stops what runs and drops the log. */
  async forget(projectId: string, service?: string) {
    const keys = service ? [keyOf(projectId, service)] : [...this.servers.keys()].filter((k) => k === projectId || k.startsWith(`${projectId}#`));
    await Promise.all(keys.map((k) => this.stop(projectId, k.split("#")[1])));
    for (const k of keys) this.servers.delete(k);
  }

  shutdown() {
    for (const r of this.servers.values()) {
      if (r.child && r.state.status === "running") {
        r.stopping = true;
        killTree(r.child, { sync: true });
      } else if (r.preparing) r.stopping = true;
    }
  }

  private update(r: Running, patch: Partial<DevServerState>) {
    r.state = { ...r.state, ...patch };
    this.emitState(r);
  }

  private emitState(r: Running) {
    this.emit({ event: "devserver.updated", payload: r.state });
  }

  private append(r: Running, text: string) {
    r.pending += text;
    r.flushTimer ??= setTimeout(() => this.flush(r), FLUSH_MS);
  }

  private flush(r: Running) {
    if (r.flushTimer) clearTimeout(r.flushTimer);
    r.flushTimer = null;
    if (!r.pending) return;
    const text = r.pending;
    r.pending = "";
    r.log = (r.log + text).slice(-MAX_LOG_CHARS);
    this.emit({ event: "devserver.output", payload: { projectId: r.state.projectId, ...(r.state.service ? { service: r.state.service } : {}), text } });
  }
}
