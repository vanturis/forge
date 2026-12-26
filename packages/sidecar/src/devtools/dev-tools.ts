import { randomBytes } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { DevToolsConfig, ForgeError, TestDbConfig, type DevService, type Project } from "@forge/protocol";
import type { Db } from "../persistence/db.js";
import type { ProjectManager } from "../projects/project-manager.js";
import { envLine, envNames, mergeEnv, removeEnvLine, setEnvLine } from "./env-text.js";
import { tr } from "../i18n/index.js";

/** What a session changes about the dev tools of its project; every field may be missing. */
export interface DevSettingsChange {
  useEnv?: boolean;
  /** "NAME=value", taken literally */
  set?: string[];
  remove?: string[];
  /** a .env file in the project's root whose variables are taken over */
  fromFile?: string;
  withDevServer?: boolean;
  /** variable that carries the test database's address; "" passes none */
  dbEnvVar?: string;
  /** "" goes back to what FORGE finds by itself */
  devCommand?: string;
  testCommand?: string;
  /** adds further processes or changes those with the same name; what is left out stays as it is */
  services?: ServiceChange[];
  /** names or ids */
  removeServices?: string[];
  dbName?: string;
  dbPort?: number;
}

export interface ServiceChange {
  name: string;
  command?: string;
  cwd?: string;
  /** "NAME=value"; replaces the variables this process had */
  env?: string[];
  /** "" removes it */
  url?: string;
  withDevServer?: boolean;
}

/** "Web API" -> "web-api", unique among `taken`. */
function serviceId(name: string, taken: readonly string[]): string {
  const slug = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 34) || "prozess";
  for (let n = 1; ; n++) {
    const id = n === 1 ? slug : `${slug}-${n}`;
    if (!taken.includes(id) && !RESERVED.includes(id)) return id;
  }
}
/** Names dev_control uses for something else. */
const RESERVED = ["dev-server", "database", "all"];

/** Away from 5432, where an installed PostgreSQL usually listens. */
export const FIRST_DB_PORT = 54330;
const ENV_FILE_RE = /^\.env(\.[A-Za-z0-9_.-]+)?$/;
const MAX_ENV_FILE = 100_000;
const BOM = String.fromCharCode(0xfeff);

/** Editors on Windows like to start UTF-8 files with a byte order mark. */
export function stripBom(text: string): string {
  return text.startsWith(BOM) ? text.slice(1) : text;
}

/**
 * Reads .env text: KEY=VALUE per line, `export` prefix, comments, single and double quotes (double
 * quotes know \n), values over several lines inside quotes. Later keys win, like dotenv.
 */
export function parseDotenv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  const src = stripBom(text).replace(/\r\n?/g, "\n");
  const re = /^[^\S\n]*(?:export[^\S\n]+)?([A-Za-z_][A-Za-z0-9_.-]*)[^\S\n]*=[^\S\n]*('(?:\\'|[^'])*'|"(?:\\"|[^"])*"|`(?:\\`|[^`])*`|[^#\n]*)?[^\S\n]*(?:#.*)?$/gm;
  for (const m of src.matchAll(re)) {
    const key = m[1]!;
    let value = (m[2] ?? "").trim();
    const q = value[0];
    if ((q === '"' || q === "'" || q === "`") && value.endsWith(q) && value.length >= 2) {
      value = value.slice(1, -1);
      if (q === '"') value = value.replace(/\\n/g, "\n").replace(/\\r/g, "\r").replace(/\\"/g, '"');
    }
    out[key] = value;
  }
  return out;
}

/** A database name from the project name: "Mein Shop 2" -> "mein_shop_2". */
export function dbNameFor(projectName: string): string {
  const s = projectName
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 50);
  if (!s) return "app";
  return /^[0-9]/.test(s) ? `db_${s}` : s;
}

export function connectionUrl(db: TestDbConfig): string {
  return `postgresql://forge:${encodeURIComponent(db.password)}@127.0.0.1:${db.port}/${db.name}`;
}

function record(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function valid<T>(schema: { safeParse: (v: unknown) => { success: boolean; data?: T } }, value: unknown, fallback: () => T): T {
  const r = schema.safeParse(value);
  return r.success ? (r.data as T) : fallback();
}

/**
 * Test environment and test database settings per project. Worktrees (agents) use the settings of
 * their project; their test database runs separately (TestDbService), with its own port.
 */
export class DevToolsService {
  constructor(
    private readonly db: Db,
    private readonly projects: ProjectManager,
  ) {}

  owner(projectId: string): string {
    const p = this.projects.get(projectId);
    return p.parentId ?? p.id;
  }

  get(projectId: string): DevToolsConfig {
    const owner = this.owner(projectId);
    let raw: unknown = null;
    try {
      raw = this.db.getDevTools(owner);
    } catch {
      /* unreadable row: start over */
    }
    const stored = DevToolsConfig.safeParse(raw);
    if (stored.success) return stored.data;
    // First use, or a row with a broken field: valid fields stay (the password matches the existing
    // database, the test environment is the user's), only the rest is filled in.
    const old = record(raw);
    const oldDb = record(old.database);
    const db = TestDbConfig.shape;
    const config: DevToolsConfig = {
      env: valid(DevToolsConfig.shape.env, old.env, () => ""),
      useEnv: valid(DevToolsConfig.shape.useEnv, old.useEnv, () => true),
      database: {
        port: valid(db.port, oldDb.port, () => this.freePort(owner)),
        name: valid(db.name, oldDb.name, () => dbNameFor(this.projects.get(owner).name)),
        password: valid(db.password, oldDb.password, () => randomBytes(12).toString("hex")),
        withDevServer: valid(db.withDevServer, oldDb.withDevServer, () => false),
        envVar: "envVar" in oldDb ? valid(db.envVar, oldDb.envVar, () => "DATABASE_URL") : "DATABASE_URL",
      },
      services: valid(DevToolsConfig.shape.services, old.services, () => []),
    };
    this.db.setDevTools(owner, config);
    return config;
  }

  update(projectId: string, patch: { env?: string; useEnv?: boolean; database?: Partial<Omit<TestDbConfig, "password">>; services?: DevService[] }): DevToolsConfig {
    const owner = this.owner(projectId);
    const cur = this.get(owner);
    const next: DevToolsConfig = {
      env: patch.env ?? cur.env,
      useEnv: patch.useEnv ?? cur.useEnv,
      database: { ...cur.database, ...patch.database },
      services: patch.services ?? cur.services,
    };
    const outside = next.services.find((s) => path.isAbsolute(s.cwd) || path.normalize(s.cwd).split(path.sep)[0] === "..");
    if (outside) throw new ForgeError("VALIDATION", tr().system.devTools.serviceOutside(outside.name));
    if (next.database.port !== cur.database.port) {
      const taken = this.db.devToolsPorts(owner);
      if (taken.includes(next.database.port)) throw new ForgeError("VALIDATION", tr().system.devTools.portTaken(next.database.port));
    }
    this.db.setDevTools(owner, DevToolsConfig.parse(next));
    return next;
  }

  async change(projectId: string, c: DevSettingsChange): Promise<{ config: DevToolsConfig; changed: boolean; project: Project; removed: string[] }> {
    const m = tr().system.devTools;
    let env = this.get(projectId).env;
    const before = env;
    if (c.fromFile) env = mergeEnv(env, await this.readEnvFile(projectId, c.fromFile));
    for (const entry of c.set ?? []) {
      const [, name, value] = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=([\s\S]*)$/.exec(entry) ?? [];
      if (!name) throw new ForgeError("VALIDATION", m.envFormat(entry.split("=")[0]!.trim()));
      env = setEnvLine(env, name, envLine(name, value!.trim()));
    }
    for (const name of c.remove ?? []) {
      if (!envNames(env).includes(name)) throw new ForgeError("NOT_FOUND", m.envMissing(name));
      env = removeEnvLine(env, name);
    }
    const database = {
      ...(c.withDevServer !== undefined ? { withDevServer: c.withDevServer } : {}),
      ...(c.dbEnvVar !== undefined ? { envVar: c.dbEnvVar.trim() || null } : {}),
      ...(c.dbName ? { name: c.dbName.trim() } : {}),
      ...(c.dbPort !== undefined ? { port: c.dbPort } : {}),
    };
    const known = this.get(projectId).services;
    let services = known;
    const named = (ref: string) => services.find((s) => s.id === ref.trim().toLowerCase() || s.name.toLowerCase() === ref.trim().toLowerCase());
    for (const ref of c.removeServices ?? []) {
      const hit = named(ref);
      if (!hit) throw new ForgeError("NOT_FOUND", m.serviceMissing(ref, services.map((s) => s.name).join(", ")));
      services = services.filter((s) => s !== hit);
    }
    for (const s of c.services ?? []) {
      const old = named(s.name);
      if (!old && !s.command?.trim()) throw new ForgeError("VALIDATION", m.serviceNeedsCommand(s.name));
      const vars = s.env?.map((entry) => {
        const [, name, value] = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=([\s\S]*)$/.exec(entry) ?? [];
        if (!name) throw new ForgeError("VALIDATION", m.envFormat(entry.split("=")[0]!.trim()));
        return envLine(name, value!.trim());
      });
      const next: DevService = {
        id: old?.id ?? serviceId(s.name, services.map((x) => x.id)),
        name: old?.name ?? s.name.trim(),
        command: s.command?.trim() || old!.command,
        cwd: (s.cwd ?? old?.cwd ?? "").trim().replace(/^\.[\\/]?$/, ""),
        env: vars ? vars.join("\n") : (old?.env ?? ""),
        url: s.url === undefined ? (old?.url ?? null) : s.url.trim() || null,
        withDevServer: s.withDevServer ?? old?.withDevServer ?? false,
      };
      services = old ? services.map((x) => (x === old ? next : x)) : [...services, next];
    }
    const settings = env !== before || c.useEnv !== undefined || Object.keys(database).length > 0 || services !== known;
    const commands = {
      ...(c.devCommand !== undefined ? { devCommand: c.devCommand.trim() || null } : {}),
      ...(c.testCommand !== undefined ? { testCommand: c.testCommand.trim() || null } : {}),
    };
    const config = settings ? this.update(projectId, { env, useEnv: c.useEnv, database, services }) : this.get(projectId);
    const project = Object.keys(commands).length ? this.projects.update(projectId, commands) : this.projects.get(projectId);
    return { config, changed: settings || Object.keys(commands).length > 0, project, removed: known.filter((s) => !services.some((x) => x.id === s.id)).map((s) => s.id) };
  }

  /** Test database ports of all projects. */
  ports(): number[] {
    return this.db.devToolsPorts("");
  }

  private freePort(owner: string): number {
    const taken = new Set(this.db.devToolsPorts(owner));
    let port = FIRST_DB_PORT;
    while (taken.has(port)) port++;
    return port;
  }

  /** .env files in the project root that can be taken over into the test environment. */
  async envFiles(projectId: string): Promise<string[]> {
    const dir = this.projects.requireExisting(projectId).path;
    const names = (await readdir(dir).catch(() => [] as string[])).filter((n) => ENV_FILE_RE.test(n));
    const files: string[] = [];
    for (const n of names) {
      const s = await stat(path.join(dir, n)).catch(() => null);
      if (s?.isFile()) files.push(n);
    }
    // .env.example and friends first: they show which variables exist without real secrets.
    return files.sort((a, b) => Number(!/example|sample|template/i.test(a)) - Number(!/example|sample|template/i.test(b)) || a.localeCompare(b));
  }

  async readEnvFile(projectId: string, name: string): Promise<string> {
    if (!ENV_FILE_RE.test(name) || !(await this.envFiles(projectId)).includes(name)) throw new ForgeError("NOT_FOUND", tr().system.devTools.noEnvFile(name));
    const full = path.join(this.projects.requireExisting(projectId).path, name);
    const s = await stat(full);
    if (s.size > MAX_ENV_FILE) throw new ForgeError("VALIDATION", tr().system.devTools.envFileTooLarge(name));
    return readFile(full, "utf8");
  }

  /** Variables of the test environment, or none when it is switched off. */
  testVariables(projectId: string): Record<string, string> {
    const c = this.get(projectId);
    return c.useEnv ? parseDotenv(c.env) : {};
  }
}
