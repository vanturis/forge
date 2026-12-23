import type { ConfigDocKind, ConfigScope, MarketplacePlugin, McpScope, McpServer, McpServerConfig, MemoryScope, PluginMarketplaceSource } from "@forge/protocol";
import type { McpLogin } from "../../claude/runtime.js";
import type { SettingsScope } from "../claude-config.js";
import type { McpAddInput } from "../mcp.js";

/** Plugins of a provider, in the words of the marketplace page. */
export interface PluginSource {
  /** the installed ones, and what the added marketplaces offer */
  catalog(refresh: boolean): Promise<MarketplacePlugin[]>;
  /** asks the vendor's own catalog, which is too large to list */
  search?(query: string): Promise<MarketplacePlugin[]>;
  /** `url`: the plugin wants a sign-in there before it works */
  install(id: string): Promise<{ url: string | null }>;
  uninstall(id: string): Promise<void>;
  setEnabled(id: string, enabled: boolean): Promise<void>;
  marketplaces?(): Promise<PluginMarketplaceSource[]>;
  addMarketplace?(source: string): Promise<void>;
  removeMarketplace?(name: string): Promise<void>;
  /** takes over the plugins of Claude Code */
  importFromClaude?(): Promise<string>;
}

/**
 * The configuration of another provider's program: its rules, skills, hooks, MCP servers and plugins, in
 * its own files and through its own interface. What FORGE offers for Claude Code comes from here too.
 */
export interface ProviderConfig {
  /** null: the program knows no such file */
  memoryPath(scope: MemoryScope, projectDir: string | null): string | null;
  docRoot(kind: ConfigDocKind, scope: ConfigScope, projectDir: string | null): string;
  hooksRead(scope: SettingsScope, projectDir: string | null): Promise<{ path: string; hooks: string; mtimeMs: number | null; untrusted?: number }>;
  hooksWrite(scope: SettingsScope, projectDir: string | null, hooks: string, expectedMtimeMs: number | null): Promise<{ path: string; mtimeMs: number }>;
  /** the user agrees to hooks somebody else wrote or changed; only where the program asks for that */
  hooksTrust?(scope: SettingsScope, projectDir: string | null): Promise<void>;
  mcpKnown(cwd: string): Promise<McpServer[]>;
  mcpList(cwd: string): Promise<McpServer[]>;
  mcpGet(cwd: string, name: string): Promise<McpServerConfig>;
  mcpAdd(cwd: string, input: McpAddInput): Promise<{ ok: boolean; output: string }>;
  mcpRemove(cwd: string, name: string, scope?: McpScope): Promise<{ ok: boolean; output: string }>;
  mcpSetEnabled(cwd: string, name: string, enabled: boolean): Promise<void>;
  mcpLogin?(cwd: string, name: string): Promise<McpLogin>;
  mcpLogout?(cwd: string, name: string): Promise<{ ok: boolean; output: string }>;
  plugins: PluginSource;
  /** files whose change means the program offers something else; `content` picks the part that counts */
  watched(dirs: string[]): Array<{ path: string; content?: (text: string) => string }>;
}
