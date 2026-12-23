import path from "node:path";
import { ForgeError, type MarketplacePlugin, type McpServer, type McpServerConfig } from "@forge/protocol";
import { JsonRpc, type Json } from "../../agents/json-rpc.js";
import type { McpLogin } from "../../claude/runtime.js";
import { tr } from "../../i18n/index.js";
import { codexHome } from "../../providers/codex.js";
import { greetCodex } from "../../providers/codex-server.js";
import { obj, text } from "../../providers/types.js";
import { run } from "../../util/proc.js";
import { readHooksAt, validateHooks, writeHooksAt, type SettingsScope } from "../claude-config.js";
import type { McpAddInput } from "../mcp.js";
import type { ProviderConfig } from "./types.js";

const TIMEOUT_MS = 30_000;
const INSTALL_MS = 180_000;
const LOGIN_MS = 5 * 60_000;
/** Codex fetches each hit on its own: ten take 4 seconds, forty half a minute (0.180.0). */
const SEARCH_LIMIT = 10;
const HOOK_EVENTS = new Set(["SessionStart", "SessionEnd", "PreToolUse", "PermissionRequest", "PostToolUse", "PreCompact", "PostCompact", "UserPromptSubmit", "SubagentStart", "SubagentStop", "Stop", "Interrupt", "PreModelRequest", "PostModelRequest"]);

const list = (v: unknown): Json[] => (Array.isArray(v) ? v : []).map(obj);
const strings = (v: unknown): Record<string, string> => Object.fromEntries(Object.entries(obj(v)).filter((e): e is [string, string] => typeof e[1] === "string"));

/** A server of config.toml in the form of the edit dialog. */
export function codexServer(name: string, entry: Json): McpServerConfig {
  const remote = !!text(entry.url);
  return {
    name,
    scope: "user",
    transport: remote ? "http" : "stdio",
    target: remote ? text(entry.url) : text(entry.command),
    args: Array.isArray(entry.args) ? entry.args.filter((a): a is string => typeof a === "string") : [],
    env: strings(entry.env),
    headers: strings(entry.http_headers),
    oauth: null,
  };
}

const shown = (c: McpServerConfig): Pick<McpServer, "name" | "target" | "scope" | "transport" | "remote" | "headerNames" | "envNames"> => ({
  name: c.name,
  target: c.transport === "stdio" ? [c.target, ...c.args].join(" ") : `${c.target} (HTTP)`,
  scope: c.scope,
  transport: c.transport,
  remote: c.transport !== "stdio",
  headerNames: Object.keys(c.headers),
  envNames: Object.keys(c.env),
});

/** What the status of a server means for the page. */
export function codexServerStatus(s: Json): Pick<McpServer, "status" | "statusText"> {
  const error = text(s.toolsError);
  if (s.runtimeStatus === "disabled") return { status: "disabled", statusText: "" };
  if (s.authStatus === "notLoggedIn" || s.runtimeStatus === "authenticationRequired") return { status: "needs_auth", statusText: "" };
  // The message goes on with the page the address answered with.
  if (error || s.runtimeStatus === "failed") return { status: "failed", statusText: error.replace(/<[!a-z][\s\S]*$/i, "").trim().slice(0, 300) };
  return { status: "connected", statusText: "" };
}

export function codexPlugin(p: Json, marketplace: string): MarketplacePlugin {
  const ui = obj(p.interface);
  const id = text(p.id);
  return {
    id,
    name: text(ui.displayName) || text(p.name) || id,
    description: text(ui.shortDescription) || text(ui.longDescription).slice(0, 300),
    marketplace,
    installCount: null,
    installed: p.installed === true,
    enabled: p.installed === true ? p.enabled !== false : null,
  };
}

/** Everything in config.toml about servers, plugins, skills and hooks; the rest changes while Codex works. */
export function extensionSections(toml: string): string {
  return toml
    .split(/^(?=\[)/m)
    .filter((s) => /^\[+(?:mcp_servers|plugins|marketplaces|skills|hooks)\b/.test(s))
    .join("");
}

export interface CodexConfigDeps {
  /** the program; null when it is not installed */
  program: () => string | null;
  env: () => Record<string, string>;
  home: string;
}

/** Codex' own configuration. It writes config.toml itself, through the interface its editor extensions use. */
export class CodexConfig implements ProviderConfig {
  constructor(private readonly d: CodexConfigDeps) {}

  private get dir() {
    return codexHome(this.d.home, this.d.env());
  }

  private program(): string {
    const p = this.d.program();
    if (!p) throw new ForgeError("NOT_FOUND", tr().core.providers.notInstalled("Codex"));
    return p;
  }

  private async server<T>(cwd: string, job: (rpc: JsonRpc) => Promise<T>, onNotify: (method: string, params: Json) => void = () => {}): Promise<T> {
    const rpc = new JsonRpc({ program: this.program(), args: ["app-server"], cwd, env: this.d.env(), onNotify, onRequest: () => Promise.reject(new Error("not supported")), onExit: () => {} });
    try {
      await greetCodex(rpc);
      return await job(rpc);
    } finally {
      rpc.kill();
    }
  }

  private write(cwd: string, edits: Array<{ keyPath: string; value: unknown }>) {
    return this.server(cwd, (rpc) => rpc.call("config/batchWrite", { edits: edits.map((e) => ({ ...e, mergeStrategy: "replace" })) }, TIMEOUT_MS));
  }

  // ---------- rules, skills

  memoryPath(scope: string, projectDir: string | null) {
    if (scope === "global") return path.join(this.dir, "AGENTS.md");
    return scope === "project" && projectDir ? path.join(projectDir, "AGENTS.md") : null;
  }

  docRoot(kind: string, scope: string, projectDir: string | null) {
    if (kind !== "skill") throw new ForgeError("VALIDATION", tr().system.providerConfig.noAgents);
    const base = scope === "user" ? this.d.home : projectDir;
    if (!base) throw new ForgeError("VALIDATION", tr().system.claudeConfig.needsProjectArea);
    return path.join(base, ".agents", "skills");
  }

  // ---------- hooks

  private hooksFile(scope: SettingsScope, projectDir: string | null) {
    if (scope === "user") return path.join(this.dir, "hooks.json");
    if (!projectDir) throw new ForgeError("VALIDATION", tr().system.claudeConfig.needsProjectArea);
    if (scope === "local") throw new ForgeError("VALIDATION", tr().system.providerConfig.noLocalHooks("Codex"));
    return path.join(projectDir, ".codex", "hooks.json");
  }

  private async untrusted(rpc: JsonRpc, cwd: string, file: string): Promise<Array<{ key: string; hash: string }>> {
    const r = await rpc.call("hooks/list", { cwds: [cwd] }, TIMEOUT_MS);
    const same = (a: string) => path.relative(a, file) === "";
    return list(r.data)
      .flatMap((d) => list(d.hooks))
      .filter((h) => same(text(h.sourcePath)) && h.trustStatus !== "trusted" && h.trustStatus !== "managed")
      .map((h) => ({ key: text(h.key), hash: text(h.currentHash) }));
  }

  async hooksRead(scope: SettingsScope, projectDir: string | null) {
    const file = this.hooksFile(scope, projectDir);
    const read = await readHooksAt(file);
    if (read.mtimeMs === null || read.hooks === "{}") return read;
    const cwd = projectDir ?? this.d.home;
    const untrusted = await this.server(cwd, (rpc) => this.untrusted(rpc, cwd, file)).catch(() => []);
    return { ...read, ...(untrusted.length ? { untrusted: untrusted.length } : {}) };
  }

  async hooksWrite(scope: SettingsScope, projectDir: string | null, hooks: string, expectedMtimeMs: number | null) {
    const written = await writeHooksAt(this.hooksFile(scope, projectDir), hooks, expectedMtimeMs, (h) => validateHooks(h, HOOK_EVENTS));
    // Codex runs a hook only once somebody agreed to exactly this version of it. Whoever writes it here does.
    await this.hooksTrust(scope, projectDir);
    return written;
  }

  async hooksTrust(scope: SettingsScope, projectDir: string | null) {
    const file = this.hooksFile(scope, projectDir);
    const cwd = projectDir ?? this.d.home;
    await this.server(cwd, async (rpc) => {
      const save = (edits: Array<{ keyPath: string; value: unknown }>) => rpc.call("config/batchWrite", { edits: edits.map((e) => ({ ...e, mergeStrategy: "replace" })) }, TIMEOUT_MS);
      if (scope === "project" && projectDir) {
        // In a folder Codex does not know it leaves the project's hooks out altogether.
        const layers = list((await rpc.call("config/read", { includeLayers: true, cwd }, TIMEOUT_MS)).layers);
        const own = layers.find((l) => obj(l.name).type === "project");
        if (own?.disabledReason) await save([{ keyPath: `projects.${JSON.stringify(process.platform === "win32" ? projectDir.toLowerCase() : projectDir)}.trust_level`, value: "trusted" }]);
      }
      const open = await this.untrusted(rpc, cwd, file);
      if (open.length) await save(open.map((h) => ({ keyPath: `hooks.state.${JSON.stringify(h.key)}.trusted_hash`, value: h.hash })));
    });
  }

  // ---------- MCP servers

  /** Servers of the user's config.toml and, only to look at, those of the project's. */
  private async configured(rpc: JsonRpc, cwd: string): Promise<Map<string, { entry: Json; own: boolean }>> {
    const layers = list((await rpc.call("config/read", { includeLayers: true, cwd }, TIMEOUT_MS)).layers);
    const found = new Map<string, { entry: Json; own: boolean }>();
    for (const type of ["user", "project"]) {
      for (const l of layers.filter((x) => obj(x.name).type === type && !x.disabledReason)) {
        for (const [name, entry] of Object.entries(obj(obj(l.config).mcp_servers))) found.set(name, { entry: obj(entry), own: type === "user" });
      }
    }
    return found;
  }

  private row(name: string, { entry, own }: { entry: Json; own: boolean }): McpServer {
    const off = entry.enabled === false;
    const { scope, ...rest } = shown(codexServer(name, entry));
    return { ...rest, ...(own ? { scope, enabled: !off } : { origin: "project" as const }), status: off ? "disabled" : "unknown", statusText: "" };
  }

  mcpKnown(cwd: string) {
    return this.server(cwd, async (rpc) => [...(await this.configured(rpc, cwd))].map(([n, c]) => this.row(n, c)));
  }

  mcpList(cwd: string): Promise<McpServer[]> {
    return this.server(cwd, async (rpc) => {
      const [configured, status] = await Promise.all([this.configured(rpc, cwd), rpc.call("mcpServerStatus/list", { detail: "toolsAndAuthOnly" }, 90_000)]);
      const live = list(status.data);
      const own = [...configured].map(([name, c]): McpServer => {
        const row = this.row(name, c);
        const s = live.find((x) => x.name === name);
        return row.status === "disabled" || !s ? row : { ...row, ...codexServerStatus(s) };
      });
      const brought = live
        .filter((s) => !configured.has(text(s.name)))
        .map((s): McpServer => ({ name: text(s.name), target: text(s.httpUrl), origin: text(s.pluginId) ? "plugin" : "builtin", remote: !!text(s.httpUrl), ...codexServerStatus(s) }));
      return [...brought, ...own];
    });
  }

  async mcpGet(cwd: string, name: string) {
    const found = await this.server(cwd, async (rpc) => (await this.configured(rpc, cwd)).get(name));
    if (!found?.own) throw new ForgeError("NOT_FOUND", tr().system.claudeConfig.mcpNotConfigured(name));
    return codexServer(name, found.entry);
  }

  async mcpAdd(cwd: string, i: McpAddInput) {
    if (i.transport === "sse") throw new ForgeError("VALIDATION", tr().system.providerConfig.noSse("Codex"));
    const old = i.replaces ? await this.server(cwd, async (rpc) => (await this.configured(rpc, cwd)).get(i.replaces!.name)) : undefined;
    // Settings FORGE does not show (timeouts, allowed tools) stay as they are.
    const { command: _c, args: _a, env: _e, url: _u, http_headers: _h, ...rest } = old?.own ? old.entry : {};
    const entry = i.transport === "stdio" ? { ...rest, command: i.target, args: i.args, ...(Object.keys(i.env).length ? { env: i.env } : {}) } : { ...rest, url: i.target, ...(Object.keys(i.headers ?? {}).length ? { http_headers: i.headers } : {}) };
    await this.write(cwd, [...(i.replaces && i.replaces.name !== i.name ? [{ keyPath: `mcp_servers.${i.replaces.name}`, value: null }] : []), { keyPath: `mcp_servers.${i.name}`, value: entry }]);
    return { ok: true, output: "" };
  }

  async mcpRemove(cwd: string, name: string) {
    await this.write(cwd, [{ keyPath: `mcp_servers.${name}`, value: null }]);
    return { ok: true, output: "" };
  }

  async mcpSetEnabled(cwd: string, name: string, enabled: boolean) {
    await this.write(cwd, [{ keyPath: `mcp_servers.${name}.enabled`, value: enabled }]);
  }

  /** The process receives the browser's callback, so it stays until the end. */
  async mcpLogin(cwd: string, name: string): Promise<McpLogin> {
    let finish: (ok: boolean) => void = () => {};
    const finished = new Promise<boolean>((r) => (finish = r));
    const rpc = new JsonRpc({
      program: this.program(),
      args: ["app-server"],
      cwd,
      env: this.d.env(),
      onNotify: (method, p) => {
        if (/oauthLogin\/completed$/i.test(method) && p.name === name) finish(p.success === true);
      },
      onRequest: () => Promise.reject(new Error("not supported")),
      onExit: () => finish(false),
    });
    const timer = setTimeout(() => finish(false), LOGIN_MS);
    void finished.then(() => {
      clearTimeout(timer);
      rpc.kill();
    });
    try {
      await greetCodex(rpc);
      const r = await rpc.call("mcpServer/oauth/login", { name, timeoutSecs: LOGIN_MS / 1000 }, TIMEOUT_MS);
      return { url: text(r.authorizationUrl) || null, finished, cancel: () => finish(false) };
    } catch (e) {
      finish(false);
      throw e;
    }
  }

  async mcpLogout(cwd: string, name: string) {
    const r = await run(this.program(), ["mcp", "logout", name], { cwd, env: this.d.env(), timeoutMs: TIMEOUT_MS });
    const output = (r.stdout + r.stderr).trim();
    if (r.code !== 0) throw new ForgeError("CLAUDE_RUNTIME", output || tr().system.claudeConfig.logoutFailed);
    return { ok: true, output };
  }

  // ---------- plugins

  private entries(r: Json): Array<{ marketplace: string; path: string; plugin: Json }> {
    return list(r.marketplaces).flatMap((m) => list(m.plugins).map((plugin) => ({ marketplace: text(m.name), path: text(m.path), plugin })));
  }

  /** The full list of the vendor's catalog takes minutes; without it the installed ones and added marketplaces are there at once. */
  private local(rpc: JsonRpc) {
    return Promise.all([rpc.call("plugin/installed", {}, TIMEOUT_MS), rpc.call("plugin/list", { marketplaceKinds: ["local"] }, TIMEOUT_MS)]).then((rs) => rs.flatMap((r) => this.entries(r)));
  }

  readonly plugins: ProviderConfig["plugins"] = {
    catalog: (refresh) =>
      this.server(this.d.home, async (rpc) => {
        if (refresh) await rpc.call("marketplace/upgrade", {}, INSTALL_MS).catch(() => {});
        const byId = new Map<string, MarketplacePlugin>();
        for (const e of await this.local(rpc)) if (!byId.has(text(e.plugin.id))) byId.set(text(e.plugin.id), codexPlugin(e.plugin, e.marketplace));
        return [...byId.values()].sort((a, b) => Number(b.installed) - Number(a.installed) || a.name.localeCompare(b.name));
      }),
    search: (query) =>
      this.server(this.d.home, async (rpc) => {
        const r = await rpc.call("plugin/search", { searchTerm: query, limit: SEARCH_LIMIT }, TIMEOUT_MS);
        return list(r.data).filter((x) => obj(x.plugin).availability === "AVAILABLE").map((x) => codexPlugin(obj(x.plugin), text(x.marketplaceName)));
      }),
    install: (id) =>
      this.server(this.d.home, async (rpc) => {
        const at = id.lastIndexOf("@");
        const marketplace = id.slice(at + 1);
        const file = (await this.local(rpc)).find((e) => e.marketplace === marketplace)?.path;
        const r = await rpc.call("plugin/install", { pluginName: id.slice(0, at), ...(file ? { marketplacePath: file } : { remoteMarketplaceName: marketplace }) }, INSTALL_MS);
        return { url: list(r.appsNeedingAuth).map((a) => text(a.installUrl)).find((u) => /^https:\/\//.test(u)) ?? null };
      }),
    uninstall: async (id) => {
      await this.server(this.d.home, (rpc) => rpc.call("plugin/uninstall", { pluginId: id }, INSTALL_MS));
    },
    setEnabled: async (id, enabled) => {
      await this.write(this.d.home, [{ keyPath: `plugins.${JSON.stringify(id)}.enabled`, value: enabled }]);
    },
    marketplaces: () =>
      this.server(this.d.home, async (rpc) =>
        list((await rpc.call("plugin/list", { marketplaceKinds: ["local"] }, TIMEOUT_MS)).marketplaces).map((m) => ({ name: text(m.name), source: "", location: text(m.path) })),
      ),
    addMarketplace: async (source) => {
      await this.server(this.d.home, (rpc) => rpc.call("marketplace/add", { source }, INSTALL_MS));
    },
    removeMarketplace: async (name) => {
      await this.server(this.d.home, (rpc) => rpc.call("marketplace/remove", { marketplaceName: name }, INSTALL_MS));
    },
  };

  watched(dirs: string[]) {
    return [
      { path: path.join(this.dir, "config.toml"), content: extensionSections },
      { path: path.join(this.dir, "hooks.json") },
      { path: path.join(this.d.home, ".agents", "skills") },
      ...dirs.flatMap((d) => [{ path: path.join(d, ".codex", "hooks.json") }, { path: path.join(d, ".codex", "config.toml"), content: extensionSections }, { path: path.join(d, ".agents", "skills") }]),
    ];
  }
}
