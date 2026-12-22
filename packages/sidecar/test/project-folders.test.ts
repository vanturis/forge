import { existsSync, mkdirSync, readFileSync, renameSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ForgeError } from "@forge/protocol";
import { GitEngine } from "../src/git/git.js";
import { Db } from "../src/persistence/db.js";
import { ProjectManager } from "../src/projects/project-manager.js";
import { groupFolderName, ProjectFolders } from "../src/projects/project-folders.js";
import { git, initRepo, tempDir } from "./helpers.js";

let t: ReturnType<typeof tempDir>;
let db: Db;
let pm: ProjectManager;
let folders: ProjectFolders;
let root: string;
let claudeDir: string;
let claudeJson: string;
const live = new Set<string>();
const devRunning = new Set<string>();

beforeEach(() => {
  t = tempDir();
  root = path.join(t.dir, "Coding");
  claudeDir = path.join(t.dir, "claude-home");
  claudeJson = path.join(t.dir, "claude.json");
  mkdirSync(root, { recursive: true });
  mkdirSync(claudeDir, { recursive: true });
  live.clear();
  devRunning.clear();
  db = new Db(path.join(t.dir, "forge.db"));
  db.updateSettings({ defaultProjectDir: root });
  const gitEngine = new GitEngine();
  pm = new ProjectManager(db, gitEngine, () => "balanced", () => db.getSettings().defaultProjectDir);
  folders = new ProjectFolders({
    db,
    git: gitEngine,
    projects: pm,
    root: () => db.getSettings().defaultProjectDir,
    liveProjects: () => live,
    devServerRunning: async (id) => devRunning.has(id),
    claudeDir,
    claudeJson: () => claudeJson,
  });
});
afterEach(() => {
  db.close();
  t.cleanup();
});

async function project(name: string, parent = root) {
  const dir = path.join(parent, name);
  mkdirSync(dir, { recursive: true });
  return pm.import(dir, null, false);
}

function session(id: string, projectId: string, cwd: string) {
  const now = new Date().toISOString();
  db.insertSession({ id, projectId, claudeSessionId: null, cwd, title: null, model: null, effort: null, profile: "balanced", permissionMode: "default", status: "idle", apiKeySource: null, createdAt: now, updatedAt: now, lastError: null });
}

const transcriptDir = (cwd: string) => path.join(claudeDir, "projects", cwd.replace(/[^a-zA-Z0-9]/g, "-"));

describe("groupFolderName", () => {
  it("makes names Windows accepts", () => {
    expect(groupFolderName("Kunde A")).toBe("Kunde A");
    expect(groupFolderName('a<b>c:d"e/f\\g|h?i*j')).toBe("a-b-c-d-e-f-g-h-i-j");
    expect(groupFolderName("  Kunde.  ")).toBe("Kunde");
    expect(groupFolderName(".versteckt")).toBe("versteckt");
    expect(groupFolderName("CON")).toBe("CON_");
    expect(groupFolderName("lpt1")).toBe("lpt1_");
    expect(groupFolderName("nul.txt")).toBe("nul.txt_");
    expect(groupFolderName("???")).toBeNull();
    expect(groupFolderName("...")).toBeNull();
  });
});

describe("group folders", () => {
  it("creates the group's folder and remembers it", async () => {
    expect(await folders.createGroup("Kunde: A")).toEqual({ path: path.join(root, "Kunde- A") });
    expect(existsSync(path.join(root, "Kunde- A"))).toBe(true);
    expect(folders.groupFolders().groups).toEqual(["Kunde: A"]);
    expect(await folders.removeEmptyGroup("Kunde: A")).toEqual({ removed: true });
    expect(existsSync(path.join(root, "Kunde- A"))).toBe(false);
    expect(folders.groupFolders().groups).toEqual([]);
  });

  it("does nothing without a folder for new projects", async () => {
    db.updateSettings({ defaultProjectDir: null });
    expect(await folders.createGroup("X")).toEqual({ path: null });
    expect((await folders.untracked()).root).toBeNull();
  });

  it("moves a project into the group folder and back, with sessions, transcripts and Claude's settings", async () => {
    const p = await project("shop");
    const from = p.path;
    session("s1", p.id, from);
    mkdirSync(transcriptDir(from), { recursive: true });
    writeFileSync(path.join(transcriptDir(from), "abc.jsonl"), "{}\n");
    writeFileSync(claudeJson, JSON.stringify({ projects: { [from]: { mcpServers: { a: {} } } } }));

    const plan = await folders.plan([p.id], "Kunde A");
    const to = path.join(root, "Kunde A", "shop");
    expect(plan.moves).toEqual([{ projectId: p.id, name: "shop", from, to, blocker: null }]);

    const moved = await folders.move(p.id, "Kunde A");
    expect(moved.path).toBe(to);
    expect(moved.exists).toBe(true);
    expect(existsSync(from)).toBe(false);
    expect(db.getSession("s1")?.cwd).toBe(to);
    expect(existsSync(path.join(transcriptDir(to), "abc.jsonl"))).toBe(true);
    expect(existsSync(transcriptDir(from))).toBe(false);
    expect(Object.keys((JSON.parse(readFileSync(claudeJson, "utf8")) as { projects: object }).projects)).toEqual([to]);

    // Out of the group: back into the folder for new projects.
    pm.update(p.id, { group: "Kunde A" });
    expect((await folders.move(p.id, null)).path).toBe(from);
  });

  it("moves and recognizes projects when the folder for new projects is a link", async () => {
    const link = path.join(t.dir, "Verknüpfung");
    symlinkSync(root, link, "junction");
    db.updateSettings({ defaultProjectDir: link });
    const p = await project("shop", link);
    expect(p.path).toBe(path.join(root, "shop"));
    mkdirSync(path.join(link, "weg"));
    folders.setHidden(path.join(link, "weg"), true);
    const r = await folders.untracked();
    expect(r.folders).toEqual([]);
    expect(r.hidden.map((f) => f.name)).toEqual(["weg"]);
    expect((await folders.move(p.id, "Kunde A")).path).toBe(path.join(root, "Kunde A", "shop"));
    pm.update(p.id, { group: "Kunde A" });
    expect(await folders.dissolveGroup("Kunde A")).toBeNull();
    expect(pm.get(p.id).path).toBe(path.join(root, "shop"));
  });

  it("takes projects in a subfolder along and does not move under their session", async () => {
    const mono = await project("mono");
    mkdirSync(path.join(mono.path, "packages", "web"), { recursive: true });
    const web = await pm.import(path.join(mono.path, "packages", "web"), null, false);
    live.add(web.id);
    expect(await folders.busy(mono)).toMatch(/web/);
    live.clear();
    const moved = path.join(root, "mono-neu");
    renameSync(mono.path, moved);
    await folders.relocate(mono.id, moved);
    expect(pm.get(web.id)).toMatchObject({ path: path.join(moved, "packages", "web"), exists: true });
  });

  it("leaves projects outside the folder for new projects, worktrees and folders in place out of the plan", async () => {
    const outside = await project("extern", path.join(t.dir, "Anderswo"));
    const nested = await project(path.join("monorepo", "packages", "x"));
    const inPlace = await project("fertig", path.join(root, "Kunde A"));
    pm.update(inPlace.id, { group: "Kunde A" });
    const plan = await folders.plan([outside.id, nested.id, inPlace.id], "Kunde A");
    expect(plan.moves).toEqual([]);
    // Unknown subfolders of the root are no group folders.
    expect((await folders.plan([nested.id], null)).moves).toEqual([]);
  });

  it("does not move while a session, an agent or a dev server is active, or the target is taken", async () => {
    const p = await project("shop");
    live.add(p.id);
    expect((await folders.plan([p.id], "G")).moves[0]?.blocker).toMatch(/Sitzung|session/i);
    await expect(folders.move(p.id, "G")).rejects.toThrow(ForgeError);
    live.clear();

    devRunning.add(p.id);
    expect((await folders.plan([p.id], "G")).moves[0]?.blocker).toMatch(/Dev-Server|dev server/i);
    devRunning.clear();

    const wtDir = path.join(root, ".forge-worktrees", "shop", "a");
    mkdirSync(wtDir, { recursive: true });
    await pm.import(wtDir, p.id, false);
    expect((await folders.plan([p.id], "G")).moves[0]?.blocker).toMatch(/Agent/);
    db.listProjects().filter((x) => x.parentId === p.id).forEach((x) => db.deleteProject(x.id));

    mkdirSync(path.join(root, "G", "shop"), { recursive: true });
    expect((await folders.plan([p.id], "G")).moves[0]?.blocker).toContain(path.join(root, "G", "shop"));
    expect(existsSync(p.path)).toBe(true);
  });

  it("renames the group folder, also only in case, and merges into an existing one", async () => {
    const a = await project("a", path.join(root, "Alt"));
    const b = await project("b", path.join(root, "Alt"));
    pm.update(a.id, { group: "Alt" });
    pm.update(b.id, { group: "Alt" });
    session("s1", a.id, a.path);

    await folders.renameGroup("Alt", "Neu");
    expect(pm.get(a.id).path).toBe(path.join(root, "Neu", "a"));
    expect(pm.get(b.id).exists).toBe(true);
    expect(db.getSession("s1")?.cwd).toBe(path.join(root, "Neu", "a"));
    pm.renameGroup("Alt", "Neu");

    await folders.renameGroup("Neu", "NEU");
    expect(pm.get(a.id).path).toBe(path.join(root, "NEU", "a"));
    pm.renameGroup("Neu", "NEU");

    const c = await project("c", path.join(root, "Ziel"));
    pm.update(c.id, { group: "Ziel" });
    await folders.renameGroup("NEU", "Ziel");
    expect(pm.get(a.id).path).toBe(path.join(root, "Ziel", "a"));
    expect(pm.get(c.id).path).toBe(path.join(root, "Ziel", "c"));
    expect(existsSync(path.join(root, "NEU"))).toBe(false);
  });

  it("fails a rename before anything moves when a project is busy", async () => {
    const a = await project("a", path.join(root, "Alt"));
    pm.update(a.id, { group: "Alt" });
    live.add(a.id);
    await expect(folders.renameGroup("Alt", "Neu")).rejects.toThrow(ForgeError);
    expect(pm.get(a.id).path).toBe(path.join(root, "Alt", "a"));
  });

  it("dissolves: projects go back, the empty folder goes, a folder with other content stays", async () => {
    const a = await project("a", path.join(root, "G"));
    pm.update(a.id, { group: "G" });
    expect(await folders.dissolveGroup("G")).toBeNull();
    expect(pm.get(a.id).path).toBe(path.join(root, "a"));
    expect(existsSync(path.join(root, "G"))).toBe(false);

    const b = await project("b", path.join(root, "H"));
    pm.update(b.id, { group: "H" });
    mkdirSync(path.join(root, "H", "notizen"));
    expect(await folders.dissolveGroup("H")).toContain(path.join(root, "H"));
    expect(pm.get(b.id).path).toBe(path.join(root, "b"));
  });

  it("sorts the folders of projects already in a group into their group folders", async () => {
    const a = await project("a");
    const b = await project("b");
    const c = await project("c");
    const d = await project("d", path.join(t.dir, "Anderswo"));
    pm.update(a.id, { group: "Kunde A" });
    pm.update(b.id, { group: "Kunde B" });
    pm.update(d.id, { group: "Kunde A" });
    live.add(b.id);

    const one = await folders.sortPlan("kunde a");
    expect(one.moves.map((mv) => [mv.name, mv.to])).toEqual([["a", path.join(root, "Kunde A", "a")]]);
    const all = await folders.sortPlan(null);
    expect(all.moves.map((mv) => [mv.name, mv.blocker !== null])).toEqual([
      ["a", false],
      ["b", true],
    ]);

    const r = await folders.sort([a.id, b.id, c.id]);
    expect(r.moved).toBe(1);
    expect(r.failed.map((f) => f.name)).toEqual(["b"]);
    expect(pm.get(a.id).path).toBe(path.join(root, "Kunde A", "a"));
    expect(pm.get(b.id).path).toBe(path.join(root, "b"));
    expect(pm.get(c.id).path).toBe(path.join(root, "c"));
    // Already in place: nothing left to sort for that group.
    expect((await folders.sortPlan("Kunde A")).moves).toEqual([]);
  });

  it("repairs git worktrees inside the moved folder", async () => {
    const dir = path.join(root, "repo");
    mkdirSync(dir);
    await initRepo(dir);
    writeFileSync(path.join(dir, "a.txt"), "a");
    await git(dir, "add", ".");
    await git(dir, "commit", "-m", "init");
    await git(dir, "worktree", "add", path.join(dir, ".claude", "worktrees", "x"), "-b", "x");
    const p = await pm.import(dir);
    await folders.move(p.id, "G");
    const moved = path.join(root, "G", "repo");
    const list = await git(moved, "worktree", "list", "--porcelain");
    expect(list.replace(/\\/g, "/")).toContain(path.join(moved, ".claude", "worktrees", "x").replace(/\\/g, "/"));
    expect(await git(path.join(moved, ".claude", "worktrees", "x"), "rev-parse", "--abbrev-ref", "HEAD")).toContain("x");
  });
});

describe("untracked folders", () => {
  it("lists folders that are no project, in the root and in group folders", async () => {
    const p = await project("bekannt");
    const g = await project("drin", path.join(root, "Kunde A"));
    pm.update(g.id, { group: "Kunde A" });
    mkdirSync(path.join(root, "neu"));
    mkdirSync(path.join(root, "Kunde A", "auch-neu", ".git"), { recursive: true });
    mkdirSync(path.join(root, ".forge-worktrees", "x"), { recursive: true });
    mkdirSync(path.join(root, ".forge-scratch"));
    await folders.createGroup("Leer");

    const r = await folders.untracked();
    expect(r.root).toBe(path.resolve(root));
    expect(r.folders.map((f) => [f.name, f.group, f.hasGit])).toEqual([
      ["neu", null, false],
      ["auch-neu", "Kunde A", true],
    ]);
    expect(r.folders.some((f) => f.path === p.path)).toBe(false);
  });

  it("leaves out worktrees of known projects", async () => {
    const dir = path.join(root, "repo");
    mkdirSync(dir);
    await initRepo(dir);
    writeFileSync(path.join(dir, "a.txt"), "a");
    await git(dir, "add", ".");
    await git(dir, "commit", "-m", "init");
    await pm.import(dir);
    await git(dir, "worktree", "add", path.join(root, "repo-feature"), "-b", "feature");
    expect((await folders.untracked()).folders).toEqual([]);
  });

  it("hides folders and shows them again", async () => {
    mkdirSync(path.join(root, "weg"));
    folders.setHidden(path.join(root, "weg"), true);
    let r = await folders.untracked();
    expect(r.folders).toEqual([]);
    expect(r.hidden.map((f) => f.name)).toEqual(["weg"]);
    folders.setHidden(path.join(root, "weg"), false);
    r = await folders.untracked();
    expect(r.folders.map((f) => f.name)).toEqual(["weg"]);
    expect(r.hidden).toEqual([]);
  });

  it("names the missing project a folder probably belongs to", async () => {
    const p = await project("shop", path.join(t.dir, "Alt"));
    // The user moved the folder outside FORGE.
    const { renameSync } = await import("node:fs");
    renameSync(p.path, path.join(root, "shop"));
    const r = await folders.untracked();
    expect(r.folders[0]?.missingProject).toEqual({ id: p.id, name: "shop" });
  });
});

describe("relocate", () => {
  it("sets the folder of a moved project with its sessions and transcripts", async () => {
    const p = await project("shop", path.join(t.dir, "Alt"));
    const old = p.path;
    session("s1", p.id, old);
    mkdirSync(transcriptDir(old), { recursive: true });
    writeFileSync(path.join(transcriptDir(old), "abc.jsonl"), "{}\n");
    const { renameSync } = await import("node:fs");
    const next = path.join(root, "shop");
    renameSync(old, next);
    expect(pm.get(p.id).exists).toBe(false);

    const r = await folders.relocate(p.id, next);
    expect(r.exists).toBe(true);
    expect(r.path).toBe(next);
    expect(db.getSession("s1")?.cwd).toBe(next);
    expect(existsSync(path.join(transcriptDir(next), "abc.jsonl"))).toBe(true);
  });

  it("refuses a folder that already is another project, and a missing folder", async () => {
    const a = await project("a");
    const b = await project("b");
    await expect(folders.relocate(a.id, b.path)).rejects.toThrow(ForgeError);
    await expect(folders.relocate(a.id, path.join(root, "gibt-es-nicht"))).rejects.toThrow(ForgeError);
  });
});
