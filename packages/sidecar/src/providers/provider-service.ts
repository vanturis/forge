import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import { ForgeError, PROVIDER_IDS, PROVIDER_NAMES, type AgentId, type ProviderId, type ProviderSettings, type ProviderSetup, type ProvidersSettings, type ProviderState, type ProviderUsage } from "@forge/protocol";
import { API_KEY_VARS, sessionEnv } from "../claude/environment.js";
import { stripAnsi } from "../claude/setup.js";
import { compareVersions, parseVersion } from "../claude/update.js";
import { forecastWindow, SAMPLE_MAX_AGE_MS, samplesOf, tuningOf, type UsageSample } from "../claude/usage-forecast.js";
import { GROUP_SPAWN, killTree, onFinished, run, which } from "../util/proc.js";
import { tr } from "../i18n/index.js";
import type { UpdateTarget } from "../agents/start-update.js";
import { ADAPTERS } from "./index.js";
import { claude } from "./claude.js";
import type { ProviderAdapter, RunAdapter } from "./types.js";

/**
 * Keys that would bill the vendor's API instead of the user's plan. The key for phone calls (phone settings)
 * never gets here either: other providers work with the sign-in of their own tool only.
 */
const API_KEYS: Record<AgentId, readonly string[]> = {
  claude: API_KEY_VARS,
  codex: ["OPENAI_API_KEY", "CODEX_API_KEY"],
  antigravity: ["GEMINI_API_KEY", "GOOGLE_API_KEY", "GOOGLE_GENAI_API_KEY", "GOOGLE_GENERATIVE_AI_API_KEY", "ANTIGRAVITY_API_KEY"],
};
const ASK_TIMEOUT_MS = 20_000;
/** How long version, sign-in and models are taken from memory. */
const STATE_MAX_AGE_MS = 60_000;
const MODELS_MAX_AGE_MS = 24 * 60 * 60_000;
/** The sign-in waits for the person in the browser. */
const LOGIN_TIMEOUT_MS = 10 * 60_000;
const INSTALL_TIMEOUT_MS = 15 * 60_000;
const IDLE: ProviderSetup = { task: null, phase: "idle", url: null, log: [], message: null };

/** The environment of the providers' tools: that of a session, without API keys. */
export function providerEnv(base: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const env = sessionEnv(base);
  for (const k of Object.values(API_KEYS).flat()) delete env[k];
  return env;
}

export interface ProviderServiceDeps {
  settings(): ProvidersSettings;
  /** saves the settings and tells every window */
  saveSettings(next: ProvidersSettings): void;
  emit(state: ProviderState): void;
  /** a provider was switched on, by hand or by signing in */
  switchedOn?(id: ProviderId): void;
  adapters?: Record<ProviderId, ProviderAdapter>;
  /** Claude Code, for jobs from sessions another provider leads; path null: not installed or switched off */
  claude?: () => { path: string | null; model: string | null; effort: string | null; models(): Promise<ProviderState["models"]> };
  home?: string;
  platform?: NodeJS.Platform;
  env?: () => Record<string, string>;
  /** the last model lists, so a restart does not start the tools for them */
  modelsFile?: string;
  /** the last usage readings, shown until new ones are there */
  usageFile?: string;
  /** readings of the usage over time, for the forecast */
  samples?: { add(samples: UsageSample[], now: number): void; list(since: number): UsageSample[] };
  now?: () => number;
}

const USAGE_MAX_AGE_MS = 60_000;
/** After a turn the usage is read again, but not more often than this: it starts the tool. */
const SAMPLE_EVERY_MS = 5 * 60_000;
/** Claude's windows lie in the same table. */
const sampleKey = (id: ProviderId, key: string) => `${id} ${key}`;
const UPDATE_TIMEOUT_MS = 5 * 60_000;

type StoredModels = Partial<Record<ProviderId, { at: number; models: ProviderState["models"] }>>;
type Facts = Pick<ProviderState, "version" | "loggedIn" | "models" | "apiKey">;
const UNKNOWN: Facts = { version: null, loggedIn: null, models: [] };

/** Length and scope of a window, from its key ("Gemini:300"). */
function windowOf(key: string): { minutes: number | null; scope: string | null } {
  const at = key.lastIndexOf(":");
  const minutes = Number(key.slice(at + 1));
  return { minutes: Number.isFinite(minutes) ? minutes : null, scope: key.slice(0, at) || null };
}

/** Finds, installs and signs in the providers' tools. The tools keep the credentials; FORGE only asks whether there are any. */
export class ProviderService {
  private readonly setups = new Map<ProviderId, ProviderSetup>();
  private readonly running = new Map<ProviderId, ChildProcess>();
  private models: StoredModels | null = null;
  private readonly facts = new Map<ProviderId, { at: number; path: string; facts: Promise<Facts> }>();

  /** while it returns a promise, the program is being replaced and must not start; set by app.ts */
  private hold: (id: ProviderId) => Promise<void> | null = () => null;
  private lastUsage: Partial<Record<ProviderId, ProviderUsage>> | null = null;
  private readonly usages = new Map<ProviderId, { at: number; expires: number; usage: Promise<ProviderUsage> }>();

  constructor(private readonly d: ProviderServiceDeps) {}

  adapter(id: ProviderId): ProviderAdapter {
    return (this.d.adapters ?? ADAPTERS)[id];
  }

  /** Whoever can take a job from the one that leads: the providers switched on, and Claude Code. */
  helpers(lead: AgentId): AgentId[] {
    const all: AgentId[] = [...(this.d.claude?.().path ? (["claude"] as const) : []), ...this.offered()];
    return all.filter((id) => id !== lead);
  }

  /** What a job needs to run: the program checked, its adapter, its environment and the settings that apply. */
  async helper(id: AgentId, model: string | null): Promise<{ program: string; adapter: RunAdapter; env: Record<string, string>; model: string | null; effort: string | null; subagentEffort: string | null }> {
    if (id !== "claude") {
      const program = await this.ready(id);
      const chosen = model ?? this.settings(id).model;
      return { program, adapter: this.adapter(id), env: this.env(), model: chosen, effort: this.effortFor(id, chosen), subagentEffort: this.settings(id).subagentEffort ?? null };
    }
    const c = this.d.claude?.();
    if (!c?.path) throw new ForgeError("CLAUDE_NOT_INSTALLED", tr().core.sessions.claudeNotFound);
    return { program: c.path, adapter: claude, env: sessionEnv(), model: model ?? c.model, effort: c.effort, subagentEffort: null };
  }

  /** API keys of the vendor in the environment that its program does not get to see. */
  strippedKeys(id: AgentId): string[] {
    return API_KEYS[id].filter((k) => !!process.env[k]);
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

  /**
   * The models of a provider. Its tool starts only when nobody asked for a day: a message that names the
   * provider needs them, and until one does nothing of it runs.
   */
  async modelsOf(id: AgentId): Promise<ProviderState["models"]> {
    if (id === "claude") return (await this.d.claude?.().models()) ?? [];
    const stored = this.storedModels()[id];
    if (stored && this.now() - stored.at < MODELS_MAX_AGE_MS) return stored.models;
    const path = this.settings(id).enabled ? this.locate(id) : null;
    if (!path) return stored?.models ?? [];
    const { models } = await this.lookUp(id, path, false);
    return models.length ? models : (stored?.models ?? []);
  }

  /** The effort for a model: what is asked for, else the one set for the provider, when the model knows it. */
  effortFor(id: ProviderId, model: string | null, wanted: string | null = null): string | null {
    const effort = wanted ?? this.settings(id).effort ?? null;
    const known = this.storedModels()[id]?.models.find((m) => m.value === model);
    return effort && known && !known.efforts.includes(effort) ? null : effort;
  }

  /** Jobs, sessions and questions about usage wait for it before they start the program. */
  useStartHold(hold: (id: ProviderId) => Promise<void> | null) {
    this.hold = hold;
  }

  /** How FORGE brings a program up to date at its start (StartUpdateService). */
  updateTarget(id: ProviderId): UpdateTarget {
    const versionOf = async (path: string) => parseVersion((await this.ask(path, ["--version"])).stdout);
    return {
      agent: id,
      present: () => !!this.locate(id),
      required: () => this.settings(id).enabled,
      check: async () => {
        const path = this.locate(id)!;
        const { latest } = this.adapter(id);
        const [installed, newest] = await Promise.all([versionOf(path), latest ? this.ask(path, latest.args).then((r) => latest.parse(r.stdout)) : null]);
        return { installed, latest: newest, available: installed && newest ? compareVersions(newest, installed) > 0 : null };
      },
      update: async (onLine) => {
        const path = this.locate(id)!;
        await this.runUpdate(path, this.adapter(id).updateArgs, onLine);
        return { installed: await versionOf(this.locate(id) ?? path) };
      },
      updated: () => {
        this.forget(id);
        // A new version may bring new models.
        const stored = this.storedModels()[id];
        if (stored) this.models = { ...this.storedModels(), [id]: { ...stored, at: 0 } };
        void this.changed(id).catch(() => null);
      },
    };
  }

  private runUpdate(path: string, args: string[], onLine: (line: string) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      const child = spawn(path, args, { cwd: this.home, env: this.env(), shell: false, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], ...GROUP_SPAWN });
      let last = "";
      const onData = (d: Buffer) => {
        const line = stripAnsi(d.toString()).split(/[\r\n]+/).map((l) => l.trim()).filter(Boolean).at(-1);
        if (line) onLine((last = line));
      };
      const timer = setTimeout(() => killTree(child), UPDATE_TIMEOUT_MS);
      child.stdout.on("data", onData);
      child.stderr.on("data", onData);
      const end = (e: Error | null) => {
        clearTimeout(timer);
        if (e) reject(e);
        else resolve();
      };
      child.on("error", end);
      onFinished(child, (code) => end(code === 0 ? null : new Error(last.slice(0, 300) || tr().core.providers.updateExit(code))));
    });
  }

  private storedModels(): StoredModels {
    this.models ??= ((): StoredModels => {
      try {
        const stored = this.d.modelsFile ? (JSON.parse(readFileSync(this.d.modelsFile, "utf8")) as StoredModels) : {};
        // Lists from before the efforts were kept are asked for again.
        return Object.fromEntries(Object.entries(stored).filter(([, s]) => s.models.every((m) => Array.isArray(m.efforts))));
      } catch {
        return {};
      }
    })();
    return this.models;
  }

  private storeModels(id: ProviderId, models: ProviderState["models"]) {
    const next = { ...this.storedModels(), [id]: { at: this.now(), models } };
    this.models = next;
    try {
      if (this.d.modelsFile) writeFileSync(this.d.modelsFile, JSON.stringify(next));
    } catch {
      // Asked again next time.
    }
  }

  private now() {
    return (this.d.now ?? Date.now)();
  }

  private ask(path: string, args: string[]) {
    return run(path, args, { env: this.env(), timeoutMs: ASK_TIMEOUT_MS });
  }

  /** For showing: facts that are no longer fresh are good enough at once, a change comes as an event. */
  private shownFacts(id: ProviderId, path: string): Promise<Facts> {
    const hit = this.facts.get(id);
    if (!hit || hit.path !== path || this.now() - hit.at < STATE_MAX_AGE_MS) return this.lookUp(id, path, false);
    void Promise.all([hit.facts, this.lookUp(id, path, true)]).then(([old, now]) => {
      if (JSON.stringify(old) !== JSON.stringify(now)) return this.changed(id);
    }).catch(() => null);
    return hit.facts;
  }

  private lookUp(id: ProviderId, path: string, refresh: boolean): Promise<Facts> {
    const hit = this.facts.get(id);
    if (!refresh && hit && hit.path === path && this.now() - hit.at < STATE_MAX_AGE_MS) return hit.facts;
    const a = this.adapter(id);
    const facts = (async (): Promise<Facts> => {
      const [version, status] = await Promise.all([this.ask(path, ["--version"]), this.ask(path, a.statusArgs)]);
      const loggedIn = status.spawnError || status.timedOut ? null : status.code === 0;
      const models = loggedIn ? await this.ask(path, a.modelArgs) : null;
      const known = models?.code === 0 ? a.parseModels(models.stdout) : [];
      if (known.length) this.storeModels(id, known);
      return { version: /\d+\.\d+\.\d+\S*/.exec(version.stdout)?.[0] ?? null, loggedIn, models: known, ...(loggedIn && a.signedInByKey?.(`${status.stdout}\n${status.stderr}`) ? { apiKey: true } : {}) };
    })();
    this.facts.set(id, { at: this.now(), path, facts });
    return facts;
  }

  async state(id: ProviderId, refresh = false): Promise<ProviderState> {
    const path = this.locate(id);
    const facts = path ? await (refresh ? this.lookUp(id, path, true) : this.shownFacts(id, path)) : UNKNOWN;
    const { enabled, model, effort, subagentEffort } = this.settings(id);
    return { id, enabled, path, model, effort: effort ?? null, subagentEffort: subagentEffort ?? null, ...facts, setup: this.setups.get(id) ?? IDLE };
  }

  list(refresh = false): Promise<ProviderState[]> {
    return Promise.all(PROVIDER_IDS.map((id) => this.state(id, refresh)));
  }

  /** Plan and limits of the providers in use. Starts their tools, so only for a page that shows them. */
  async usage(refresh = false): Promise<ProviderUsage[]> {
    // A program must not be started while its update replaces it.
    await Promise.all(PROVIDER_IDS.map((id) => this.hold(id)));
    const ready = await Promise.all(this.offered().map(async (id) => ((await this.state(id)).loggedIn ? id : null)));
    return Promise.all(ready.filter((id): id is ProviderId => !!id).map((id) => this.usageOf(id, refresh)));
  }

  /** Plan and limits of one provider, e.g. of the one that leads a session. */
  async usageFor(id: ProviderId, refresh: boolean): Promise<ProviderUsage> {
    await this.hold(id);
    if (!this.locate(id)) return { provider: id, plan: null, account: null, windows: [], fetchedAt: new Date(this.now()).toISOString(), error: tr().core.providers.notInstalled(PROVIDER_NAMES[id]) };
    return this.usageOf(id, refresh);
  }

  /** The plan of the last reading; starts nothing. */
  knownPlan(id: ProviderId): string | null {
    return this.storedUsage()[id]?.plan ?? null;
  }

  /** The last reading of the providers in use, also one from before a restart. */
  knownUsage(): Promise<ProviderUsage[]> {
    const stored = this.storedUsage();
    return Promise.resolve(this.offered().flatMap((id) => (stored[id] ? this.shown(stored[id]) : [])));
  }

  /** A reading in the language of now (the windows were named when it was taken), with where its windows are heading. */
  private shown(u: ProviderUsage): ProviderUsage {
    const now = this.now();
    const samples = u.windows.length ? (this.d.samples?.list(now - SAMPLE_MAX_AGE_MS) ?? []) : [];
    return {
      ...u,
      windows: u.windows.map((w) => {
        const { minutes, scope } = windowOf(w.key);
        const forecast = forecastWindow({ ...w, key: sampleKey(u.provider, w.key) }, samples, now, tuningOf(minutes));
        return { ...w, label: tr().core.providers.windowLabel(minutes, scope), ...(forecast ? { forecast } : {}) };
      }),
    };
  }

  /** Work of the provider ended: a reading for the forecast, also while nobody looks at the usage. */
  noteWork(id: ProviderId) {
    const last = this.usages.get(id);
    // Let the next visible read pick up the turn without starting extra tools for background sampling.
    if (last && this.now() - last.at < SAMPLE_EVERY_MS) {
      last.expires = 0;
      return;
    }
    if (!this.d.samples || !this.locate(id)) return;
    void this.usageOf(id, true).catch(() => null);
  }

  private storedUsage(): Partial<Record<ProviderId, ProviderUsage>> {
    this.lastUsage ??= ((): Partial<Record<ProviderId, ProviderUsage>> => {
      try {
        return this.d.usageFile ? (JSON.parse(readFileSync(this.d.usageFile, "utf8")) as Partial<Record<ProviderId, ProviderUsage>>) : {};
      } catch {
        return {};
      }
    })();
    return this.lastUsage;
  }

  private keepUsage(id: ProviderId, u: ProviderUsage | null) {
    this.lastUsage = { ...this.storedUsage(), [id]: u ?? undefined };
    try {
      // The account's address need not lie around in a file; it comes with the next reading.
      if (this.d.usageFile) writeFileSync(this.d.usageFile, JSON.stringify(Object.fromEntries(Object.entries(this.lastUsage).flatMap(([k, v]) => (v ? [[k, { ...v, account: null }]] : [])))));
    } catch {
      // Only the first look after a restart is slower.
    }
  }

  private usageOf(id: ProviderId, refresh: boolean): Promise<ProviderUsage> {
    const hit = this.usages.get(id);
    const now = this.now();
    if (!refresh && hit && now < hit.expires) return hit.usage.then((u) => this.shown(u));
    const path = this.locate(id)!;
    const t = tr().core.providers;
    const usage = this.adapter(id)
      .account({ path, env: this.env(), home: this.home, ask: (args) => this.ask(path, args) })
      .then(
        (a) => ({ plan: a.plan, account: a.account, error: null, windows: a.windows.map((w, i) => ({ key: `${w.scope ?? ""}:${w.minutes ?? `#${i}`}`, label: t.windowLabel(w.minutes, w.scope), utilization: Math.max(0, Math.min(100, Math.round(w.utilization * 10) / 10)), resetsAt: w.resetsAt })) }),
        (e: unknown) => ({ plan: null, account: null, windows: [], error: e instanceof Error ? e.message : String(e) }),
      )
      .then((u): ProviderUsage => {
        const usage = { provider: id, fetchedAt: new Date(this.now()).toISOString(), ...u };
        if (!u.error) {
          this.keepUsage(id, usage);
          const at = this.now();
          this.d.samples?.add(samplesOf(usage, at).map((s) => ({ ...s, key: sampleKey(id, s.key) })), at);
        }
        return usage;
      });
    const entry = { at: now, expires: now + USAGE_MAX_AGE_MS, usage };
    this.usages.set(id, entry);
    return usage.then((u) => {
      for (const w of u.windows) {
        const reset = w.resetsAt ? Date.parse(w.resetsAt) : 0;
        if (reset > now) entry.expires = Math.min(entry.expires, reset);
      }
      return this.shown(u);
    });
  }

  /** The tool, checked right before a job: tells what is missing in words Claude can pass on. */
  async ready(id: ProviderId): Promise<string> {
    const m = tr().core.providers;
    const name = PROVIDER_NAMES[id];
    if (!this.settings(id).enabled) throw new ForgeError("CONFLICT", m.disabled(name));
    const path = this.locate(id);
    if (!path) throw new ForgeError("NOT_FOUND", m.notInstalled(name));
    await this.hold(id);
    if ((await this.lookUp(id, path, false)).loggedIn === false && (await this.lookUp(id, path, true)).loggedIn === false) throw new ForgeError("CONFLICT", m.notSignedIn(name));
    return path;
  }

  /** Someone signed out or in outside FORGE. */
  forget(id: ProviderId) {
    this.facts.delete(id);
    this.usages.delete(id);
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
    if (patch.effort !== undefined) next.effort = patch.effort || null;
    if (patch.subagentEffort !== undefined) next.subagentEffort = patch.subagentEffort || null;
    this.d.saveSettings({ ...all, [id]: next });
    if (patch.enabled && !all[id].enabled) this.d.switchedOn?.(id);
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
      const result = end(code);
      // Whoever signs in wants to use it.
      if (task === "login" && result.phase === "done" && !this.settings(id).enabled) void this.configure(id, { enabled: true }).catch(() => null);
      patch({ ...result, url: null });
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
    this.keepUsage(id, null);
    return this.changed(id);
  }

  shutdown() {
    // An update still running is left to finish: a program replaced halfway would not start any more.
    for (const child of this.running.values()) killTree(child, { sync: true });
    this.running.clear();
  }
}
