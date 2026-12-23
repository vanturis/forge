import { existsSync } from "node:fs";
import { mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { ForgeError, type MarketplacePlugin, type McpServer, type McpServerConfig } from "@forge/protocol";
import { stripAnsi } from "../../claude/setup.js";
import { tr } from "../../i18n/index.js";
import { obj, text } from "../../providers/types.js";
import { run } from "../../util/proc.js";
import { parseHooks, readSettings, readText, writeAtomic, writeText, type SettingsScope } from "../claude-config.js";
import type { McpAddInput } from "../mcp.js";
import { probeMcp } from "../mcp-probe.js";
import type { ProviderConfig } from "./types.js";

type Json = Record<string, unknown>;
const GROUPED = new Set(["PreToolUse", "PostToolUse"]);
const FLAT = new Set(["SessionStart", "PreInvocation", "PostInvocation", "Stop"]);
const strings = (v: unknown): Record<string, string> => Object.fromEntries(Object.entries(obj(v)).filter((e): e is [string, string] => typeof e[1] === "string"));

/** hooks.json of Antigravity: { "<name>": { enabled?, PreToolUse: [{ matcher, hooks: [{ command }] }], Stop: [{ command }] } }. */
export function validateAntigravityHooks(value: unknown): string | null {
  const c = tr().system.claudeConfig;
  const own = tr().system.providerConfig;
  if (!value || typeof value !== "object" || Array.isArray(value)) return c.hooksObject;
  const command = (h: unknown) => typeof obj(h).command === "string";
  for (const [name, hook] of Object.entries(value)) {
    if (!hook || typeof hook !== "object" || Array.isArray(hook)) return own.hookNamed(name);
    for (const [event, entries] of Object.entries(hook)) {
      if (event === "enabled") {
        if (typeof entries !== "boolean") return own.hookEnabled(name);
        continue;
      }
      if (!GROUPED.has(event) && !FLAT.has(event)) return c.unknownHook(event);
      if (!Array.isArray(entries)) return c.hooksListExpected(event);
      for (const e of entries) {
        const handlers = GROUPED.has(event) ? obj(e).hooks : [e];
        if (!Array.isArray(handlers) || !handlers.length) return c.hooksList(event);
        if (!handlers.every(command)) return c.hookNeedsCommand(event);
      }
    }
  }
  return null;
}

export function antigravityServer(name: string, entry: Json): McpServerConfig {
  const url = text(entry.url) || text(entry.serverUrl);
  return {
    name,
    scope: "user",
    transport: url ? "http" : "stdio",
    target: url || text(entry.command),
    args: Array.isArray(entry.args) ? entry.args.filter((a): a is string => typeof a === "string") : [],
    env: strings(entry.env),
    headers: strings(entry.headers),
    oauth: null,
  };
}

/** `agy plugin list --json`. */
export function parseAntigravityPlugins(json: string): MarketplacePlugin[] {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new ForgeError("CLAUDE_RUNTIME", tr().system.claudeConfig.pluginsUnreadable);
  }
  return (Array.isArray(raw) ? raw : []).map(obj).flatMap((p) => {
    const name = text(p.name);
    const marketplace = text(p.marketplace);
    // Without a marketplace it came from a folder or an address; the program then knows it by its name alone.
    return name ? [{ id: `${name}@${marketplace || "local"}`, name: text(p.displayName) || name, description: text(p.description), marketplace: marketplace || "local", installCount: null, installed: true, enabled: p.enabled !== false && p.disabled !== true }] : [];
  });
}

export interface AntigravityConfigDeps {
  program: () => string | null;
  env: () => Record<string, string>;
  home: string;
}

/** Antigravity's customizations (https://antigravity.google): JSON and Markdown files in ~/.gemini/config and .agents. */
export class AntigravityConfig implements ProviderConfig {
  constructor(private readonly d: AntigravityConfigDeps) {}

  private get dir() {
    return path.join(this.d.home, ".gemini", "config");
  }

  private async cli(args: string[], timeoutMs = 180_000): Promise<string> {
    const program = this.d.program();
    if (!program) throw new ForgeError("NOT_FOUND", tr().core.providers.notInstalled("Antigravity"));
    const r = await run(program, args, { cwd: this.d.home, env: this.d.env(), timeoutMs });
    if (r.code !== 0) throw new ForgeError("CLAUDE_RUNTIME", stripAnsi(r.stderr || r.stdout).trim().replace(/^Error:\s*/, "") || `exit ${r.code ?? "?"}`);
    return stripAnsi(r.stdout).trim();
  }

  // ---------- rules, skills, hooks

  memoryPath(scope: string, projectDir: string | null) {
    if (scope === "project" && projectDir) return path.join(projectDir, "AGENTS.md");
    if (scope !== "global") return null;
    // It reads all of these; whoever already has one goes on with it.
    const places = [path.join(this.dir, "AGENTS.md"), path.join(this.d.home, ".gemini", "GEMINI.md"), path.join(this.dir, "GEMINI.md")];
    return places.find((p) => existsSync(p)) ?? places[0]!;
  }

  private root(scope: string, projectDir: string | null) {
    if (scope === "user") return this.dir;
    if (!projectDir) throw new ForgeError("VALIDATION", tr().system.claudeConfig.needsProjectArea);
    return path.join(projectDir, ".agents");
  }

  docRoot(kind: string, scope: string, projectDir: string | null) {
    if (kind !== "skill") throw new ForgeError("VALIDATION", tr().system.providerConfig.noAgents);
    return path.join(this.root(scope, projectDir), "skills");
  }

  private hooksFile(scope: SettingsScope, projectDir: string | null) {
    if (scope === "local") throw new ForgeError("VALIDATION", tr().system.providerConfig.noLocalHooks("Antigravity"));
    return path.join(this.root(scope, projectDir), "hooks.json");
  }

  async hooksRead(scope: SettingsScope, projectDir: string | null) {
    const p = this.hooksFile(scope, projectDir);
    const { content, mtimeMs } = await readText(p);
    return { path: p, hooks: content.trim() || "{}", mtimeMs };
  }

  async hooksWrite(scope: SettingsScope, projectDir: string | null, hooks: string, expectedMtimeMs: number | null) {
    const p = this.hooksFile(scope, projectDir);
    return { path: p, mtimeMs: await writeText(p, `${JSON.stringify(parseHooks(hooks, validateAntigravityHooks), null, 2)}\n`, expectedMtimeMs) };
  }

  // ---------- MCP servers

  private get mcpFile() {
    return path.join(this.dir, "mcp_config.json");
  }

  private async servers(): Promise<{ data: Json; servers: Record<string, Json> }> {
    const { data } = await readSettings(this.mcpFile);
    return { data, servers: obj(data.mcpServers) as Record<string, Json> };
  }

  private async change(edit: (servers: Record<string, Json>) => void) {
    const { data, servers } = await this.servers();
    const next = { ...servers };
    edit(next);
    await mkdir(this.dir, { recursive: true });
    await writeAtomic(this.mcpFile, `${JSON.stringify({ ...data, mcpServers: next }, null, 2)}\n`);
  }

  private row(name: string, entry: Json): McpServer {
    const c = antigravityServer(name, entry);
    return {
      name,
      target: c.transport === "stdio" ? [c.target, ...c.args].join(" ") : `${c.target} (HTTP)`,
      scope: "user",
      transport: c.transport,
      remote: c.transport !== "stdio",
      headerNames: Object.keys(c.headers),
      envNames: Object.keys(c.env),
      enabled: entry.disabled !== true,
      status: entry.disabled === true ? "disabled" : "unknown",
      statusText: "",
    };
  }

  async mcpKnown() {
    return Object.entries((await this.servers()).servers).map(([n, e]) => this.row(n, obj(e)));
  }

  /** Antigravity only lists its servers; whether they answer FORGE asks them itself. */
  async mcpList(cwd: string) {
    const { servers } = await this.servers();
    return Promise.all(
      Object.entries(servers).map(async ([n, e]) => {
        const row = this.row(n, obj(e));
        return row.status === "disabled" ? row : { ...row, ...(await probeMcp(antigravityServer(n, obj(e)), cwd, this.d.env())) };
      }),
    );
  }

  async mcpGet(_cwd: string, name: string) {
    const entry = (await this.servers()).servers[name];
    if (!entry) throw new ForgeError("NOT_FOUND", tr().system.claudeConfig.mcpNotConfigured(name));
    return antigravityServer(name, obj(entry));
  }

  async mcpAdd(_cwd: string, i: McpAddInput) {
    if (i.transport === "sse") throw new ForgeError("VALIDATION", tr().system.providerConfig.noSse("Antigravity"));
    await this.change((all) => {
      const { command: _c, args: _a, env: _e, url: _u, serverUrl: _s, headers: _h, ...rest } = i.replaces ? obj(all[i.replaces.name]) : {};
      if (i.replaces) delete all[i.replaces.name];
      all[i.name] = i.transport === "stdio" ? { ...rest, command: i.target, args: i.args, ...(Object.keys(i.env).length ? { env: i.env } : {}) } : { ...rest, serverUrl: i.target, ...(Object.keys(i.headers ?? {}).length ? { headers: i.headers } : {}) };
    });
    return { ok: true, output: "" };
  }

  async mcpRemove(_cwd: string, name: string) {
    await this.change((all) => delete all[name]);
    return { ok: true, output: "" };
  }

  async mcpSetEnabled(_cwd: string, name: string, enabled: boolean) {
    await this.change((all) => {
      if (all[name]) all[name] = { ...obj(all[name]), disabled: !enabled };
    });
  }

  // ---------- plugins

  /** The name the program knows a plugin by. */
  private named(id: string) {
    return id.endsWith("@local") ? id.slice(0, -"@local".length) : id;
  }

  readonly plugins: ProviderConfig["plugins"] = {
    catalog: async () => parseAntigravityPlugins(await this.cli(["plugin", "list", "--json"], 30_000)),
    install: async (target) => {
      const local = path.isAbsolute(target) ? await stat(target).catch(() => null) : null;
      if (path.isAbsolute(target) && !local) throw new ForgeError("PATH_NOT_ACCESSIBLE", tr().core.providers.pathMissing(target));
      await this.cli(["plugin", "install", target]);
      return { url: null };
    },
    uninstall: async (id) => void (await this.cli(["plugin", "uninstall", this.named(id)])),
    setEnabled: async (id, enabled) => void (await this.cli(["plugin", enabled ? "enable" : "disable", this.named(id)])),
    importFromClaude: () => this.cli(["plugin", "import", "claude"]),
  };

  watched(dirs: string[]) {
    return [this.dir, ...dirs.map((d) => path.join(d, ".agents"))].flatMap((d) => ["mcp_config.json", "hooks.json", "skills", "plugins"].map((f) => ({ path: path.join(d, f) })));
  }
}
