import { existsSync, realpathSync } from "node:fs";
import { mkdir, readdir, readFile, rename, rmdir, stat } from "node:fs/promises";
import path from "node:path";
import { ForgeError, TMP_CHAT_TAG, type FolderMove, type Project, type UntrackedFolder } from "@forge/protocol";
import type { Db } from "../persistence/db.js";
import type { GitEngine } from "../git/git.js";
import { writeAtomic } from "../config/claude-config.js";
import { canonicalize, isInside, pathKey } from "../util/paths.js";
import type { ProjectManager } from "./project-manager.js";
import { tr } from "../i18n/index.js";

/** Device names Windows refuses as a folder name, also with an extension ("con.txt"). */
const RESERVED = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])$/i;
/** Folders a drive root holds that are never a project. */
const SYSTEM_FOLDERS = new Set(["system volume information", "$recycle.bin", "recycler", "msocache"]);

/**
 * A group name as a folder name every system accepts: no <>:"/\|?* or control characters, no
 * leading dot (FORGE skips dot folders), no trailing dot or space, no device name. null: nothing left.
 */
export function groupFolderName(group: string): string | null {
  let n = group
    .normalize("NFC")
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/-{2,}/g, "-")
    .trim()
    .replace(/^[.\s]+/, "")
    .replace(/[.\s]+$/, "");
  if (!n || /^-+$/.test(n)) return null;
  if (RESERVED.test(n.split(".")[0]!)) n = `${n}_`;
  return n;
}

/** Claude Code's folder for the transcripts of a working directory: every character but a-z, 0-9 becomes "-". */
function claudeProjectDir(claudeDir: string, cwd: string): string {
  return path.join(claudeDir, "projects", cwd.replace(/[^a-zA-Z0-9]/g, "-"));
}

/** The path as projects store it (canonicalize): links and short names resolved. A path that is gone stays as it is. */
function real(p: string): string {
  try {
    return realpathSync.native(path.resolve(p));
  } catch {
    return path.resolve(p);
  }
}

/** `p` inside `from` moved to `to`: the same relative path below `to`. */
function remap(p: string, from: string, to: string): string {
  const rel = path.relative(from, p);
  return rel ? path.join(to, rel) : to;
}

export interface ProjectFolderDeps {
  db: Db;
  git: GitEngine;
  projects: ProjectManager;
  /** the folder for new projects (settings.defaultProjectDir) */
  root: () => string | null;
  /** projects with a running Claude process */
  liveProjects: () => Set<string>;
  devServerRunning: (projectId: string) => Promise<boolean>;
  /** ~/.claude (CLAUDE_CONFIG_DIR): Claude Code keeps the transcripts there per working directory */
  claudeDir: string;
  /** ~/.claude.json: Claude Code's settings per folder (local MCP servers, allowed tools) */
  claudeJson: () => string;
}

/**
 * Project folders on disk: group folders in the folder for new projects, moving projects between
 * them, folders there FORGE does not know yet, and setting the folder of a project that went
 * missing. Everything here happens on this computer only; sync carries the group, never a move.
 */
export class ProjectFolders {
  constructor(private readonly d: ProjectFolderDeps) {}

  /** The folder for new projects, when set and there. Resolved, else no project in a linked folder counts as inside. */
  root(): string | null {
    const r = this.d.root();
    return r && existsSync(r) ? real(r) : null;
  }

  private requireRoot(): string {
    const r = this.root();
    if (!r) throw new ForgeError("VALIDATION", tr().system.folders.noRoot);
    return r;
  }

  groupDir(group: string): string | null {
    const root = this.root();
    const name = groupFolderName(group);
    return root && name ? path.join(root, name) : null;
  }

  /** Groups of the projects plus the ones FORGE made a folder for, each spelling once. */
  private knownGroups(): string[] {
    const out = new Map<string, string>();
    for (const g of this.d.db.getLocalList("groupFolders")) out.set(g.toLowerCase(), g);
    for (const p of this.d.db.listProjects()) if (p.group && !out.has(p.group.toLowerCase())) out.set(p.group.toLowerCase(), p.group);
    return [...out.values()];
  }

  /** Folder names (lower case) of the known groups, to the group's name. */
  private groupFolderKeys(): Map<string, string> {
    const out = new Map<string, string>();
    for (const g of this.knownGroups()) {
      const n = groupFolderName(g);
      if (n && !out.has(n.toLowerCase())) out.set(n.toLowerCase(), g);
    }
    return out;
  }

  private remember(group: string) {
    const list = this.d.db.getLocalList("groupFolders");
    if (!list.some((g) => g.toLowerCase() === group.toLowerCase())) this.d.db.setLocalList("groupFolders", [...list, group]);
  }

  private forget(group: string) {
    const list = this.d.db.getLocalList("groupFolders");
    this.d.db.setLocalList("groupFolders", list.filter((g) => g.toLowerCase() !== group.toLowerCase()));
  }

  /** Whether the project's folder lies directly in the folder for new projects or in one of its group folders. */
  private inRoot(p: Project): boolean {
    const root = this.root();
    if (!root) return false;
    const parent = path.dirname(p.path);
    if (pathKey(parent) === pathKey(root)) return true;
    return pathKey(path.dirname(parent)) === pathKey(root) && this.groupFolderKeys().has(path.basename(parent).toLowerCase());
  }

  /** Why the project's folder must not move right now, or null. */
  async busy(p: Project): Promise<string | null> {
    const m = tr().system.folders;
    const children = this.d.projects.all().filter((c) => c.parentId === p.id);
    const live = this.d.liveProjects();
    if ([p, ...children].some((x) => live.has(x.id))) return m.busySession(p.name);
    if (children.length) return m.busyAgent(p.name);
    // Projects in a subfolder (packages of a monorepo) move along.
    const inner = this.d.projects.all().filter((x) => x.id !== p.id && isInside(x.path, p.path));
    const working = inner.find((x) => live.has(x.id));
    if (working) return m.busySession(working.name);
    for (const x of [p, ...inner]) if (await this.d.devServerRunning(x.id)) return m.busyDevServer(x.name);
    return null;
  }

  /** Where the project's folder goes for `group` (null: back into the folder for new projects). */
  private targetOf(p: Project, group: string | null): string {
    const root = this.requireRoot();
    const parent = group ? this.groupDir(group) : root;
    if (!parent) throw new ForgeError("VALIDATION", tr().system.folders.invalidGroupName);
    return path.join(parent, path.basename(p.path));
  }

  /**
   * The moves that putting these projects into `group` brings. Projects outside the folder for new
   * projects, worktrees, the temporary chats and folders already in place are left out: for them only
   * the group changes. `blocker` says why one cannot move now.
   */
  async plan(projectIds: string[], group: string | null): Promise<{ root: string | null; moves: FolderMove[] }> {
    const root = this.root();
    if (!root) return { root: null, moves: [] };
    const moves: FolderMove[] = [];
    for (const id of projectIds) {
      const p = this.d.projects.get(id);
      if (!p.exists || p.parentId || p.tags.includes(TMP_CHAT_TAG) || !this.inRoot(p)) continue;
      let to: string;
      try {
        to = this.targetOf(p, group);
      } catch {
        continue;
      }
      if (pathKey(to) === pathKey(p.path)) continue;
      const blocker = (await this.busy(p)) ?? (existsSync(to) ? tr().system.folders.targetExists(to) : null);
      moves.push({ projectId: p.id, name: p.name, from: p.path, to, blocker });
    }
    return { root, moves };
  }

  /** Moves the project's folder for `group`; nothing happens when it is not in the folder for new projects or already there. */
  async move(projectId: string, group: string | null): Promise<Project> {
    const { moves } = await this.plan([projectId], group);
    const mv = moves[0];
    if (!mv) return this.d.projects.get(projectId);
    if (mv.blocker) throw new ForgeError("CONFLICT", mv.blocker);
    await mkdir(path.dirname(mv.to), { recursive: true });
    if (group) this.remember(group);
    await this.moveDir(mv.from, mv.to);
    await this.followMove(projectId, mv.from, mv.to);
    return this.d.projects.get(projectId);
  }

  /**
   * Projects already in a group whose folder still lies outside the group's folder (in the folder for
   * new projects or another group's folder). `group`: only that group; null: all groups.
   */
  async sortPlan(group: string | null): Promise<{ root: string | null; moves: FolderMove[] }> {
    const root = this.root();
    if (!root) return { root: null, moves: [] };
    const members = this.d.projects
      .all()
      .filter((p) => !p.parentId && p.group && (!group || p.group.toLowerCase() === group.toLowerCase()))
      .sort((a, b) => a.group!.localeCompare(b.group!) || a.name.localeCompare(b.name));
    const moves: FolderMove[] = [];
    for (const p of members) moves.push(...(await this.plan([p.id], p.group)).moves);
    return { root, moves };
  }

  /** Moves each project's folder into its group's folder; one that fails does not stop the others. */
  async sort(projectIds: string[]): Promise<{ moved: number; failed: Array<{ projectId: string; name: string; error: string }> }> {
    let moved = 0;
    const failed: Array<{ projectId: string; name: string; error: string }> = [];
    for (const id of projectIds) {
      const p = this.d.projects.get(id);
      if (!p.group) continue;
      const before = p.path;
      try {
        if ((await this.move(id, p.group)).path !== before) moved++;
      } catch (e) {
        failed.push({ projectId: id, name: p.name, error: e instanceof Error ? e.message : String(e) });
      }
    }
    return { moved, failed };
  }

  private async moveDir(from: string, to: string) {
    try {
      await rename(from, to);
    } catch (e) {
      throw new ForgeError("PATH_NOT_ACCESSIBLE", tr().system.folders.moveFailed(from, e instanceof Error ? e.message : String(e)));
    }
  }

  /** Makes the group's folder (also for a group without projects yet) and remembers it. */
  async createGroup(group: string): Promise<{ path: string | null }> {
    const dir = this.groupDir(group);
    if (!dir) {
      if (!this.root()) return { path: null };
      throw new ForgeError("VALIDATION", tr().system.folders.invalidGroupName);
    }
    await mkdir(dir, { recursive: true });
    this.remember(group);
    return { path: dir };
  }

  /** A group without projects goes: its folder too, when empty. */
  async removeEmptyGroup(group: string): Promise<{ removed: boolean }> {
    this.forget(group);
    const dir = this.groupDir(group);
    if (!dir || !existsSync(dir)) return { removed: false };
    try {
      await rmdir(dir);
      return { removed: true };
    } catch {
      return { removed: false };
    }
  }

  /** Groups whose folder FORGE made and that is still there, for the empty groups of the projects page. */
  groupFolders(): { root: string | null; groups: string[] } {
    const root = this.root();
    if (!root) return { root: null, groups: [] };
    return { root, groups: this.d.db.getLocalList("groupFolders").filter((g) => { const dir = this.groupDir(g); return !!dir && existsSync(dir); }) };
  }

  /** The projects lying directly in the group's folder. */
  private membersOfDir(dir: string): Project[] {
    return this.d.projects.all().filter((p) => !p.parentId && pathKey(path.dirname(p.path)) === pathKey(dir));
  }

  /** What renaming or dissolving the group does to its folder. */
  async groupInfo(group: string): Promise<{ path: string | null; exists: boolean; moves: FolderMove[] }> {
    const dir = this.groupDir(group);
    const root = this.root();
    if (!dir || !root || !existsSync(dir)) return { path: dir, exists: false, moves: [] };
    const moves: FolderMove[] = [];
    for (const p of this.membersOfDir(dir)) {
      const to = path.join(root, path.basename(p.path));
      moves.push({ projectId: p.id, name: p.name, from: p.path, to, blocker: await this.busy(p) });
    }
    return { path: dir, exists: true, moves };
  }

  /**
   * The group's folder follows its new name; into an existing folder of the new name its projects
   * move one by one. Fails before changing anything when one of them is busy.
   */
  async renameGroup(from: string, to: string): Promise<void> {
    const oldDir = this.groupDir(from);
    const newDir = this.groupDir(to);
    const known = this.d.db.getLocalList("groupFolders").some((g) => g.toLowerCase() === from.toLowerCase());
    if (!oldDir || !existsSync(oldDir)) {
      if (known) {
        this.forget(from);
        this.remember(to);
      }
      return;
    }
    if (!newDir) throw new ForgeError("VALIDATION", tr().system.folders.invalidGroupName);
    const members = this.membersOfDir(oldDir);
    for (const p of members) {
      const why = await this.busy(p);
      if (why) throw new ForgeError("CONFLICT", why);
    }
    const sameFolder = pathKey(oldDir) === pathKey(newDir);
    if (sameFolder || !existsSync(newDir)) {
      if (oldDir !== newDir) await this.moveDir(oldDir, newDir);
      for (const p of members) await this.followMove(p.id, p.path, remap(p.path, oldDir, newDir));
    } else {
      for (const p of members) {
        const target = path.join(newDir, path.basename(p.path));
        if (existsSync(target)) throw new ForgeError("CONFLICT", tr().system.folders.targetExists(target));
      }
      for (const p of members) {
        const target = path.join(newDir, path.basename(p.path));
        await this.moveDir(p.path, target);
        await this.followMove(p.id, p.path, target);
      }
      await rmdir(oldDir).catch(() => {});
    }
    this.forget(from);
    this.remember(to);
  }

  /**
   * The group's projects go back into the folder for new projects and its folder goes when empty.
   * Returns a note when the folder stays (other folders inside).
   */
  async dissolveGroup(group: string): Promise<string | null> {
    const info = await this.groupInfo(group);
    if (!info.exists || !info.path) {
      this.forget(group);
      return null;
    }
    for (const mv of info.moves) {
      if (mv.blocker) throw new ForgeError("CONFLICT", mv.blocker);
      if (existsSync(mv.to)) throw new ForgeError("CONFLICT", tr().system.folders.targetExists(mv.to));
    }
    this.forget(group);
    for (const mv of info.moves) {
      await this.moveDir(mv.from, mv.to);
      await this.followMove(mv.projectId, mv.from, mv.to);
    }
    try {
      await rmdir(info.path);
      return null;
    } catch {
      return tr().system.folders.notEmpty(info.path);
    }
  }

  /** Sets the folder of a project anew, after it was moved outside FORGE. */
  async relocate(projectId: string, rawPath: string): Promise<Project> {
    const p = this.d.projects.get(projectId);
    let canonical: string;
    try {
      canonical = await canonicalize(rawPath);
    } catch {
      throw new ForgeError("PATH_INVALID", tr().system.projects.folderNotFound(rawPath));
    }
    if (!(await stat(canonical)).isDirectory()) throw new ForgeError("PATH_INVALID", tr().system.projects.notAFolder(canonical));
    const dup = this.d.db.findProjectByKey(pathKey(canonical));
    if (dup && dup.id !== projectId) throw new ForgeError("DUPLICATE_PROJECT", tr().system.folders.alreadyProject(dup.name), { projectId: dup.id });
    if (pathKey(canonical) === pathKey(p.path) && canonical === p.path) return p;
    await this.followMove(projectId, p.path, canonical);
    return this.d.projects.get(projectId);
  }

  /**
   * Everything that knows the project by its folder follows it: FORGE's entry and its sessions,
   * Claude Code's transcripts and per-folder settings, and git's links to the worktrees.
   */
  private async followMove(projectId: string, from: string, to: string) {
    if (from === to) return;
    this.d.db.setProjectPath(projectId, to, pathKey(to));
    for (const x of this.d.db.listProjects()) {
      if (x.id === projectId || !isInside(x.path, from)) continue;
      const next = remap(x.path, from, to);
      // Still where it was, or its new place is a project of its own already: not moved along.
      if (pathKey(from) !== pathKey(to) && (existsSync(x.path) || this.d.db.findProjectByKey(pathKey(next)))) continue;
      this.d.db.setProjectPath(x.id, next, pathKey(next));
    }
    const cwds = new Map<string, string>([[from, to]]);
    for (const s of this.d.db.listSessionCwds()) {
      if (!isInside(s.cwd, from)) continue;
      const next = remap(s.cwd, from, to);
      this.d.db.setSessionCwd(s.id, next);
      cwds.set(s.cwd, next);
    }
    for (const [a, b] of cwds) await this.moveTranscripts(a, b).catch(() => {});
    await this.moveClaudeJson(from, to).catch(() => {});
    await this.repairWorktrees(from, to).catch(() => {});
  }

  /** Claude Code resumes a session only from the transcript folder of its working directory. */
  private async moveTranscripts(fromCwd: string, toCwd: string) {
    const src = claudeProjectDir(this.d.claudeDir, fromCwd);
    const dst = claudeProjectDir(this.d.claudeDir, toCwd);
    if (src === dst || !existsSync(src)) return;
    if (!existsSync(dst)) {
      await mkdir(path.dirname(dst), { recursive: true });
      await rename(src, dst);
      return;
    }
    for (const name of await readdir(src)) {
      if (!existsSync(path.join(dst, name))) await rename(path.join(src, name), path.join(dst, name)).catch(() => {});
    }
    await rmdir(src).catch(() => {});
  }

  /** Entries of ~/.claude.json for the old folder (and folders inside it) go to the new one, unless it has its own. */
  private async moveClaudeJson(from: string, to: string) {
    const file = this.d.claudeJson();
    if (!existsSync(file)) return;
    const j = JSON.parse((await readFile(file, "utf8")).replace(/^\uFEFF/, "")) as Record<string, unknown>;
    const projects = j.projects;
    if (!projects || typeof projects !== "object" || Array.isArray(projects)) return;
    const entries = projects as Record<string, unknown>;
    const taken = new Set(Object.keys(entries).map((k) => pathKey(k)));
    let changed = false;
    for (const key of Object.keys(entries)) {
      if (!isInside(key, from)) continue;
      // Claude Code writes both C:\x and C:/x; the new key keeps the separators of the old one.
      const slash = key.includes("/") && !key.includes("\\");
      const next = slash ? remap(key, from, to).replace(/\\/g, "/") : remap(key, from, to);
      if (taken.has(pathKey(next))) continue;
      entries[next] = entries[key];
      delete entries[key];
      taken.add(pathKey(next));
      changed = true;
    }
    if (changed) await writeAtomic(file, JSON.stringify(j, null, 2));
  }

  /** Worktrees link to their main repository by absolute path, the repository to them as well. */
  private async repairWorktrees(from: string, to: string) {
    if (!existsSync(path.join(to, ".git"))) return;
    const list = await this.d.git.exec(to, ["worktree", "list", "--porcelain"]);
    if (list.code !== 0) return;
    const moved = list.stdout
      .split("\n")
      .filter((l) => l.startsWith("worktree "))
      .map((l) => path.resolve(l.slice("worktree ".length).trim()))
      .filter((w) => isInside(w, from) && pathKey(w) !== pathKey(from))
      .map((w) => remap(w, from, to))
      .filter((w) => existsSync(w));
    await this.d.git.exec(to, ["worktree", "repair", ...moved]);
  }

  /**
   * Folders in the folder for new projects and in its group folders that are no FORGE project. Not
   * listed: dot folders (.forge-worktrees, .forge-scratch), group folders, worktrees of known projects.
   */
  async untracked(): Promise<{ root: string | null; folders: UntrackedFolder[]; hidden: UntrackedFolder[] }> {
    const root = this.root();
    if (!root) return { root: null, folders: [], hidden: [] };
    const all = this.d.projects.all();
    const known = new Set(all.map((p) => pathKey(p.path)));
    const groupKeys = this.groupFolderKeys();
    const missing = new Map<string, Project[]>();
    for (const p of all) {
      if (p.exists || p.parentId || p.tags.includes(TMP_CHAT_TAG)) continue;
      const k = path.basename(p.path).toLowerCase();
      missing.set(k, [...(missing.get(k) ?? []), p]);
    }
    const hiddenKeys = new Set(this.d.db.getLocalList("hiddenFolders").map((h) => pathKey(real(h))));
    const folders: UntrackedFolder[] = [];
    const hidden: UntrackedFolder[] = [];

    const scan = async (dir: string, group: string | null) => {
      const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
      for (const e of entries) {
        if (!e.isDirectory() || e.name.startsWith(".") || e.name.startsWith("$") || SYSTEM_FOLDERS.has(e.name.toLowerCase())) continue;
        const full = path.join(dir, e.name);
        if (group === null && groupKeys.has(e.name.toLowerCase())) {
          await scan(full, groupKeys.get(e.name.toLowerCase())!);
          continue;
        }
        if (known.has(pathKey(full)) || (await this.worktreeOfKnown(full, known))) continue;
        const match = missing.get(e.name.toLowerCase());
        const f: UntrackedFolder = {
          name: e.name,
          path: full,
          group,
          hasGit: existsSync(path.join(full, ".git")),
          missingProject: match?.length === 1 ? { id: match[0]!.id, name: match[0]!.name } : null,
        };
        (hiddenKeys.has(pathKey(full)) ? hidden : folders).push(f);
      }
    };
    await scan(root, null);
    const order = (a: UntrackedFolder, b: UntrackedFolder) => (a.group ?? "").localeCompare(b.group ?? "") || a.name.localeCompare(b.name);
    return { root, folders: folders.sort(order), hidden: hidden.sort(order) };
  }

  /** A linked worktree (.git file pointing into <repo>/.git/worktrees/) whose repository is a FORGE project. */
  private async worktreeOfKnown(dir: string, known: Set<string>): Promise<boolean> {
    const dotGit = path.join(dir, ".git");
    try {
      if (!(await stat(dotGit)).isFile()) return false;
      const m = /^gitdir:\s*(.+)$/m.exec(await readFile(dotGit, "utf8"));
      if (!m) return false;
      const gitdir = path.resolve(dir, m[1]!.trim());
      const parts = gitdir.split(/[\\/]/);
      const i = parts.lastIndexOf("worktrees");
      if (i < 1 || parts[i - 1] !== ".git") return false;
      return known.has(pathKey(real(parts.slice(0, i - 1).join(path.sep))));
    } catch {
      return false;
    }
  }

  setHidden(folder: string, hidden: boolean) {
    const list = this.d.db.getLocalList("hiddenFolders").filter((h) => pathKey(real(h)) !== pathKey(real(folder)));
    this.d.db.setLocalList("hiddenFolders", hidden ? [...list, real(folder)] : list);
  }
}
