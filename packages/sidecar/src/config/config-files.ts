import { mkdir, readdir, readFile, rm, stat } from "node:fs/promises";
import path from "node:path";
import { writeAtomic } from "./claude-config.js";

export const MAX_FILE_BYTES = 512 * 1024;
export const TEXT_FILE = /\.(md|txt|json|ya?ml|toml|py|js|mjs|cjs|ts|sh|ps1|bat|cmd)$/i;

/** A folder with configuration the user wrote (not caches, transcripts or credentials); its files go into backups and the sync. */
export interface ConfigRoot {
  /** stands before the path in backups and items; "" for Claude Code, whose files were there first */
  prefix: string;
  dir: string;
  files: readonly string[];
  /** folders taken with everything in them that is text */
  dirs: readonly string[];
}

export const claudeRoot = (dir: string): ConfigRoot => ({ prefix: "", dir, files: ["CLAUDE.md", "settings.json"], dirs: ["agents", "commands", "skills", "rules", "output-styles"] });

/**
 * Claude Code fills skills/synced from the claude.ai account (one folder per account, renewed all the
 * time) and moves old versions to skills/.trash. Every computer gets them by itself.
 */
export const managedByClaude = (name: string) => /^skills\/(synced|\.trash)\//.test(name);

/** Codex writes much into config.toml that belongs to this computer; only its MCP servers travel, as a file of their own. */
const CODEX_SERVERS = "@codex/mcp_servers.toml";

export function providerRoots(home: string, codexHome: string): ConfigRoot[] {
  return [
    { prefix: "@codex/", dir: codexHome, files: ["AGENTS.md", "hooks.json"], dirs: [] },
    { prefix: "@agents/", dir: path.join(home, ".agents"), files: [], dirs: ["skills"] },
    { prefix: "@antigravity/", dir: path.join(home, ".gemini", "config"), files: ["AGENTS.md", "GEMINI.md", "hooks.json", "mcp_config.json"], dirs: ["skills"] },
    { prefix: "@gemini/", dir: path.join(home, ".gemini"), files: ["GEMINI.md"], dirs: [] },
  ];
}

export interface ConfigFile {
  /** with the prefix of its root, forward slashes */
  name: string;
  size: number;
  /** changes whenever the file does */
  stamp: string;
  read(): Promise<string>;
}

const isServers = (section: string) => /^\[+mcp_servers\b/.test(section);
const sections = (toml: string) => toml.split(/^(?=\[)/m);

/** The tables of the MCP servers in config.toml, nothing else of it. */
export const serverSections = (toml: string) => sections(toml).filter(isServers).join("").trim();

export function withServerSections(toml: string, servers: string): string {
  const rest = sections(toml).filter((s) => !isServers(s)).join("").trimEnd();
  // Only tables of servers get in, whatever else the text holds.
  const own = serverSections(servers);
  return `${[rest, own].filter(Boolean).join("\n\n")}\n`;
}

/** Backups, the sync and the watch over what they take: the same files, listed and written in one place. */
export class ConfigFiles {
  constructor(private readonly roots: readonly ConfigRoot[]) {}

  private get codex() {
    return this.roots.find((r) => r.prefix === "@codex/") ?? null;
  }

  async list(): Promise<ConfigFile[]> {
    const out: ConfigFile[] = [];
    for (const root of this.roots) {
      const rels = [...root.files];
      for (const dir of root.dirs) {
        const entries = await readdir(path.join(root.dir, dir), { recursive: true, withFileTypes: true }).catch(() => []);
        for (const e of entries) if (e.isFile() && TEXT_FILE.test(e.name)) rels.push(path.relative(root.dir, path.join(e.parentPath, e.name)));
      }
      const own = root.prefix ? rels : rels.filter((rel) => !managedByClaude(rel.split(path.sep).join("/")));
      // In small groups: a skill folder can hold thousands of files.
      for (let i = 0; i < own.length; i += 64) {
        const batch = own.slice(i, i + 64);
        const stats = await Promise.all(batch.map((rel) => stat(path.join(root.dir, rel)).catch(() => null)));
        for (const [j, rel] of batch.entries()) {
          const s = stats[j];
          // Antigravity creates some of its files empty; that is no configuration to spread.
          if (!s?.isFile() || (root.prefix && !s.size)) continue;
          out.push({ name: root.prefix + rel.split(path.sep).join("/"), size: s.size, stamp: `${s.size}:${s.mtimeMs}:${s.ctimeMs}`, read: () => readFile(path.join(root.dir, rel), "utf8") });
        }
      }
    }
    if (this.codex) {
      const toml = path.join(this.codex.dir, "config.toml");
      const s = await stat(toml).catch(() => null);
      const servers = s ? serverSections(await readFile(toml, "utf8").catch(() => "")) : "";
      if (s && servers) out.push({ name: CODEX_SERVERS, size: servers.length, stamp: `${s.size}:${s.mtimeMs}:${s.ctimeMs}`, read: () => Promise.resolve(`${servers}\n`) });
    }
    return out;
  }

  /** Where a file goes; null for anything `list` would not name, so no text from outside writes elsewhere. */
  private target(name: string): string | null {
    const root = this.roots.filter((r) => r.prefix).find((r) => name.startsWith(r.prefix)) ?? (name.startsWith("@") ? undefined : this.roots.find((r) => !r.prefix));
    if (!root) return null;
    const rel = name.slice(root.prefix.length);
    const parts = rel.split("/");
    const allowed = root.files.includes(rel) || (parts.length > 1 && root.dirs.includes(parts[0]!) && TEXT_FILE.test(rel));
    if (!allowed || managedByClaude(name) || parts.some((p) => p === ".." || p === "" || p.includes("\\") || p.includes(":"))) return null;
    const target = path.resolve(root.dir, ...parts);
    return path.relative(path.resolve(root.dir), target).startsWith("..") ? null : target;
  }

  /** false: not a file of the configuration */
  async write(name: string, content: string): Promise<boolean> {
    if (name === CODEX_SERVERS && this.codex) {
      const toml = path.join(this.codex.dir, "config.toml");
      const now = await readFile(toml, "utf8").catch((e: NodeJS.ErrnoException) => {
        // Unreadable is not empty: writing it back would lose the rest.
        if (e.code === "ENOENT") return "";
        throw e;
      });
      await mkdir(this.codex.dir, { recursive: true });
      await writeAtomic(toml, withServerSections(now, content));
      return true;
    }
    const target = this.target(name);
    if (!target) return false;
    await mkdir(path.dirname(target), { recursive: true });
    await writeAtomic(target, content);
    return true;
  }

  async remove(name: string): Promise<boolean> {
    if (name === CODEX_SERVERS) return this.write(name, "");
    const target = this.target(name);
    if (!target) return false;
    await rm(target, { force: true });
    return true;
  }
}
