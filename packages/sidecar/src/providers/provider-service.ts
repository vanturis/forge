import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import os from "node:os";
import { ForgeError, PROVIDER_IDS, PROVIDER_NAMES, type ProviderId, type ProviderSettings, type ProviderSetup, type ProvidersSettings, type ProviderState } from "@forge/protocol";
import { sessionEnv } from "../claude/environment.js";
import { stripAnsi } from "../claude/setup.js";
import { GROUP_SPAWN, killTree, onFinished, run, which } from "../util/proc.js";
import { tr } from "../i18n/index.js";
import { ADAPTERS } from "./index.js";
import type { ProviderAdapter } from "./types.js";

/** Keys that would bill the vendor's API instead of the user's plan. */
const API_KEYS = ["OPENAI_API_KEY", "CODEX_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY"];
const ASK_TIMEOUT_MS = 20_000;
/** How long version, sign-in and models are taken from memory. */
const STATE_MAX_AGE_MS = 60_000;
/** The sign-in waits for the person in the browser. */
const LOGIN_TIMEOUT_MS = 10 * 60_000;
const INSTALL_TIMEOUT_MS = 15 * 60_000;
const IDLE: ProviderSetup = { task: null, phase: "idle", url: null, log: [], message: null };

/** The environment of the providers' tools: that of a session, without API keys. */
export function providerEnv(base: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const env = sessionEnv(true, base);
  for (const k of API_KEYS) delete env[k];
  return env;
}

export interface ProviderServiceDeps {
  settings(): ProvidersSettings;
  /** saves the settings and tells every window */
  saveSettings(next: ProvidersSettings): void;
  emit(state: ProviderState): void;
  adapters?: Record<ProviderId, ProviderAdapter>;
  home?: string;
  platform?: NodeJS.Platform;
  env?: () => Record<string, string>;
  now?: () => number;
}

type Facts = Pick<ProviderState, "version" | "loggedIn" | "models">;
const UNKNOWN: Facts = { version: null, loggedIn: null, models: [] };

/** Finds, installs and signs in the providers' tools. The tools keep the credentials; FORGE only asks whether there are any. */
export class ProviderService {
  private readonly setups = new Map<ProviderId, ProviderSetup>();
  private readonly running = new Map<ProviderId, ChildProcess>();
  private readonly facts = new Map<ProviderId, { at: number; path: string; facts: Promise<Facts> }>();

  constructor(private readonly d: ProviderServiceDeps) {}

  adapter(id: ProviderId): ProviderAdapter {
    return (this.d.adapters ?? ADAPTERS)[id];
  }

  get home() {
    return this.d.home ?? os.homedir();
  }

  get platform() {
    return this.d.platform ?? process.platform;
  }

  env() {
    return this.d.env?.() ?? providerEnv();
  }

  settings(id: ProviderId): ProviderSettings {
    return this.d.settings()[id];
  }

  /** The installed tool; a configured path wins. */
  locate(id: ProviderId): string | null {
    const configured = this.settings(id).path;
    if (configured) return existsSync(configured) ? configured : null;
    const a = this.adapter(id);
    const env = this.env();
    return a.candidates(this.home, this.platform, env).find((c) => existsSync(c)) ?? which(a.program, env.PATH ?? env.Path);
  }

  /** Switched on and installed; whether somebody is signed in shows when a job starts. */
  offered(): ProviderId[] {
    return PROVIDER_IDS.filter((id) => this.settings(id).enabled && this.locate(id));
  }

  private now() {
    return (this.d.now ?? Date.now)();
  }

  private ask(path: string, args: string[]) {
    return run(path, args, { env: this.env(), timeoutMs: ASK_TIMEOUT_MS });
  }

  private lookUp(id: ProviderId, path: string, refresh: boolean): Promise<Facts> {
    const hit = this.facts.get(id);
    if (!refresh && hit && hit.path === path && this.now() - hit.at < STATE_MAX_AGE_MS) return hit.facts;
    const a = this.adapter(id);
    const facts = (async (): Promise<Facts> => {
      const [version, status] = await Promise.all([this.ask(path, ["--version"]), this.ask(path, a.statusArgs)]);
      const loggedIn = status.spawnError || status.timedOut ? null : status.code === 0;
      const models = loggedIn ? await this.ask(path, a.modelArgs) : null;
      return { version: /\d+\.\d+\.\d+\S*/.exec(version.stdout)?.[0] ?? null, loggedIn, models: models?.code === 0 ? a.parseModels(models.stdout) : [] };
    })();
    this.facts.set(id, { at: this.now(), path, facts });
    return facts;
  }

  async state(id: ProviderId, refresh = false): Promise<ProviderState> {
    const path = this.locate(id);
    const facts = path ? await this.lookUp(id, path, refresh) : UNKNOWN;
    const { enabled, model } = this.settings(id);
    return { id, enabled, path, model, ...facts, setup: this.setups.get(id) ?? IDLE };
  }

  list(refresh = false): Promise<ProviderState[]> {
    return Promise.all(PROVIDER_IDS.map((id) => this.state(id, refresh)));
  }

  /** The tool, checked right before a job: tells what is missing in words Claude can pass on. */
  async ready(id: ProviderId): Promise<string> {
    const m = tr().core.providers;
    const name = PROVIDER_NAMES[id];
    if (!this.settings(id).enabled) throw new ForgeError("CONFLICT", m.disabled(name));
    const path = this.locate(id);
    if (!path) throw new ForgeError("NOT_FOUND", m.notInstalled(name));
    if ((await this.lookUp(id, path, false)).loggedIn === false && (await this.lookUp(id, path, true)).loggedIn === false) throw new ForgeError("CONFLICT", m.notSignedIn(name));
    return path;
  }

  /** Someone signed out or in outside FORGE. */
  forget(id: ProviderId) {
    this.facts.delete(id);
  }

  private async changed(id: ProviderId): Promise<ProviderState> {
    const s = await this.state(id);
    this.d.emit(s);
    return s;
  }

  async configure(id: ProviderId, patch: Partial<ProviderSettings>): Promise<ProviderState> {
    if (patch.path && !existsSync(patch.path)) throw new ForgeError("PATH_INVALID", tr().core.providers.pathMissing(patch.path));
    const all = this.d.settings();
    const next = { ...all[id] };
    if (patch.enabled !== undefined) next.enabled = patch.enabled;
    if (patch.path !== undefined) next.path = patch.path || null;
    if (patch.model !== undefined) next.model = patch.model || null;
    this.d.saveSettings({ ...all, [id]: next });
    return this.changed(id);
  }

  install(id: ProviderId): Promise<ProviderState> {
    const { command, args, env } = this.adapter(id).install(this.platform);
    const m = tr().core.providers;
    return this.start(id, "install", command, args, env, INSTALL_TIMEOUT_MS, (code) => {
      const found = this.locate(id);
      return code === 0 && found ? { phase: "done", message: m.installed(found) } : { phase: "error", message: code === 0 ? m.installerNotFound : m.installerExit(code) };
    });
  }

  login(id: ProviderId): Promise<ProviderState> {
    const path = this.locate(id);
    const m = tr().core.providers;
    if (!path) throw new ForgeError("NOT_FOUND", m.notInstalled(PROVIDER_NAMES[id]));
    return this.start(id, "login", path, this.adapter(id).loginArgs, undefined, LOGIN_TIMEOUT_MS, (code) => (code === 0 ? { phase: "done", message: m.signedIn } : { phase: "error", message: m.signInExit(code) }));
  }

  private async start(id: ProviderId, task: "install" | "login", command: string, args: string[], env: Record<string, string> | undefined, limitMs: number, end: (code: number | null) => Pick<ProviderSetup, "phase" | "message">): Promise<ProviderState> {
    if (this.running.has(id)) throw new ForgeError("CONFLICT", tr().core.providers.setupBusy);
    const child = spawn(command, args, { cwd: this.home, env: { ...this.env(), ...env }, shell: false, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], ...GROUP_SPAWN });
    this.running.set(id, child);
    this.setups.set(id, { task, phase: "running", url: null, log: [], message: null });
    const current = () => this.running.get(id) === child;
    const patch = (p: Partial<ProviderSetup>) => {
      this.setups.set(id, { ...(this.setups.get(id) ?? IDLE), ...p });
      void this.changed(id).catch(() => null);
    };
    const onData = (d: Buffer) => {
      if (!current()) return;
      const lines = stripAnsi(d.toString()).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (!lines.length) return;
      const setup = this.setups.get(id) ?? IDLE;
      const url = task === "login" ? (lines.map((l) => /https:\/\/\S+/.exec(l)?.[0]).find(Boolean) ?? setup.url) : null;
      // The page carries a one-time secret of this sign-in; the button has it, the log does not need it.
      patch({ url, log: [...setup.log, ...lines.filter((l) => !/https:\/\/\S+/.test(l) || task === "install")].slice(-60) });
    };
    const timer = setTimeout(() => killTree(child), limitMs);
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.on("error", (e) => {
      clearTimeout(timer);
      if (!current()) return;
      this.running.delete(id);
      patch({ phase: "error", message: e.message });
    });
    onFinished(child, (code) => {
      clearTimeout(timer);
      if (!current()) return;
      this.running.delete(id);
      this.forget(id);
      patch({ ...end(code), url: null });
    });
    return this.changed(id);
  }

  cancelSetup(id: ProviderId): Promise<ProviderState> {
    const child = this.running.get(id);
    if (child) {
      this.running.delete(id);
      killTree(child);
      this.setups.set(id, { ...(this.setups.get(id) ?? IDLE), phase: "cancelled", url: null });
    }
    return this.changed(id);
  }

  async logout(id: ProviderId): Promise<ProviderState> {
    const path = this.locate(id);
    const m = tr().core.providers;
    if (!path) throw new ForgeError("NOT_FOUND", m.notInstalled(PROVIDER_NAMES[id]));
    const r = await this.ask(path, this.adapter(id).logoutArgs);
    this.forget(id);
    if (r.spawnError || r.code !== 0) throw new ForgeError("INTERNAL", m.signOutFailed(r.spawnError?.message ?? stripAnsi(r.stderr || r.stdout).trim().slice(0, 300)));
    this.setups.delete(id);
    return this.changed(id);
  }

  shutdown() {
    for (const child of this.running.values()) killTree(child, { sync: true });
    this.running.clear();
  }
}
