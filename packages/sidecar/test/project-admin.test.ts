import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Project, ServerEvent } from "@forge/protocol";
import { setLanguage } from "../src/i18n/index.js";
import { cloneUrl, projectAdminTools, type ConfirmRequest, type ProjectRpc } from "../src/sessions/project-admin.js";

const root = path.join("D:", "Coding");
const project = (id: string, name: string, over: Partial<Project> = {}): Project =>
  ({
    id,
    name,
    path: path.join(root, name),
    parentId: null,
    exists: true,
    tags: [],
    technologies: [],
    group: null,
    favorite: false,
    gitEnabled: true,
    agentsEnabled: true, knowledgeEnabled: true,
    profile: "balanced",
    defaultModel: null,
    defaultEffort: null,
    testCommand: null,
    devCommand: null,
    ...over,
  }) as Project;

function setup(list: Project[], answers: Record<string, (params: Record<string, unknown>) => unknown> = {}, confirmAnswer = true) {
  const calls: Array<[string, Record<string, unknown>]> = [];
  const emitted: ServerEvent[] = [];
  const asked: ConfirmRequest[] = [];
  const rpc = (async (method: string, params: Record<string, unknown>) => {
    calls.push([method, params]);
    const answer = answers[method];
    if (!answer) throw new Error(`unexpected ${method}`);
    return answer(params);
  }) as ProjectRpc;
  const [manage, remove] = projectAdminTools("s1", "self", { projects: { all: () => list }, emit: (e) => emitted.push(e) }, {
    rpc,
    confirm: async (_id, req) => {
      asked.push(req);
      return confirmAnswer;
    },
  });
  return { manage: manage!, remove: remove!, calls, emitted, asked };
}

const self = project("self", "tmp", { tags: [] });
const rspamd = project("rspamd", "rspamd-spamerkennung", { group: "LDI", path: path.join(root, "LDI", "rspamd-spamerkennung") });
const worktree = project("wt", "rspamd · agent/x", { parentId: "rspamd" });

describe("manage_projects", () => {
  afterEach(() => setLanguage("de"));

  it("creates a project in the folder of its group and puts it there", async () => {
    const ldi = path.join(root, "LDI");
    const created = project("new", "haproxy", { path: path.join(ldi, "haproxy") });
    const t = setup([self, rspamd], {
      "projects.createGroup": () => ({ path: ldi }),
      "projects.create": (p) => ({ project: { ...created, gitEnabled: p.gitEnabled }, github: null }),
      "projects.update": (p) => ({ ...created, group: p.group }),
    });
    const out = (await t.manage.run({ action: "create", name: "haproxy", group: "LDI" })) as string;
    expect(t.calls.map(([m]) => m)).toEqual(["projects.createGroup", "projects.create", "projects.update"]);
    expect(t.calls[1]![1]).toMatchObject({ name: "haproxy", parentDir: ldi, gitInit: true, gitEnabled: true, github: null });
    expect(out).toBe(`Projekt haproxy angelegt in Gruppe LDI.\nOrdner: ${created.path}\nProjekt-ID: new`);
    expect(t.emitted).toEqual([{ event: "project.updated", payload: { projectId: "new" } }]);
  });

  it("sets the model of another provider's sessions, by the name people use", async () => {
    const codex = { model: "gpt-6-luna", effort: "ultra" };
    const t = setup([project("p", "shop", { providerModels: { codex: { model: null, effort: "low" } } })], {
      "providers.models": () => [{ value: "gpt-6-luna", label: "GPT-6-Luna", efforts: ["low", "ultra"], defaultEffort: null }],
      "projects.update": (p) => project("p", "shop", p),
    });
    const out = await t.manage.run({ action: "update", project: "shop", provider: "codex", default_model: "Luna", default_effort: "ultra" });
    expect(t.calls.at(-1)).toEqual(["projects.update", { projectId: "p", providerModels: { codex } }]);
    expect(out).toContain("Codex: Modell gpt-6-luna, Aufwand ultra");
  });

  it("takes the folder for new projects without group and path, and refuses without one", async () => {
    const t = setup([self], {
      "settings.get": () => ({ defaultProjectDir: null }),
    });
    await expect(t.manage.run({ action: "create", name: "x" })).rejects.toThrow(/Kein Elternordner/);
    await expect(t.manage.run({ action: "create" })).rejects.toThrow(/name fehlt für create/);
  });

  it("creates without git and with a GitHub repository only when git is on", async () => {
    const created = project("n", "web");
    const t = setup([self], {
      "projects.create": (p) => ({ project: { ...created, gitEnabled: p.gitEnabled }, github: p.github ? { url: "https://github.com/me/web", error: null } : null }),
    });
    expect(await t.manage.run({ action: "create", name: "web", path: root, git: false, github: "private" })).toMatch(/^Projekt web angelegt, ohne Git\./);
    expect(t.calls[0]![1]).toMatchObject({ gitInit: false, gitEnabled: false, github: null });
    expect(await t.manage.run({ action: "create", name: "web", path: root, github: "public", github_owner: "vanturis" })).toContain("GitHub-Repository: https://github.com/me/web");
    expect(t.calls[1]![1]).toMatchObject({ github: { private: false, owner: "vanturis" } });
  });

  it("imports a folder and says when its git repository wins", async () => {
    const t = setup([self], { "projects.import": (p) => project("i", "alt", { path: String(p.path), group: (p.group as string) ?? null }) });
    const out = (await t.manage.run({ action: "import", path: path.join(root, "alt"), git: false, group: "Privat" })) as string;
    expect(t.calls[0]![1]).toEqual({ path: path.join(root, "alt"), gitEnabled: false, group: "Privat" });
    expect(out).toContain("Projekt alt importiert in Gruppe Privat.");
    expect(out).toContain("schon ein Git-Repository");
  });

  it("clones owner/name from GitHub", async () => {
    expect(cloneUrl("vanturis/forge")).toBe("https://github.com/vanturis/forge.git");
    expect(cloneUrl("git@github.com:a/b.git")).toBe("git@github.com:a/b.git");
    const t = setup([self], {
      "settings.get": () => ({ defaultProjectDir: root }),
      "projects.clone": (p) => project("c", "forge", { path: path.join(String(p.parentDir), "forge") }),
    });
    expect(await t.manage.run({ action: "clone", url: "vanturis/forge" })).toMatch(/^Repository geklont, Projekt forge\./);
    expect(t.calls[1]![1]).toEqual({ url: "https://github.com/vanturis/forge.git", parentDir: root, dirName: undefined });
  });

  it("changes only what differs and leaves the folder unless asked", async () => {
    const t = setup([self, rspamd, worktree], {
      "projects.folderPlan": () => ({ root, moves: [{ projectId: "rspamd", name: "rspamd-spamerkennung", from: rspamd.path, to: path.join(root, "Kunden", "rspamd-spamerkennung"), blocker: null }] }),
      "projects.update": (p) => ({ ...rspamd, ...p, group: p.group ?? rspamd.group }),
    });
    const out = (await t.manage.run({ action: "update", project: "rspamd", group: "Kunden", favorite: true, default_effort: "high", test_command: "" })) as string;
    expect(t.calls.at(-1)![1]).toEqual({ projectId: "rspamd", favorite: true, defaultEffort: "high", group: "Kunden", moveFolder: false });
    expect(out).toContain("geändert: Favorit, Aufwand high, Gruppe Kunden.");
    expect(out).toContain(`Der Ordner bleibt in ${rspamd.path}. Mit move_folder=true`);

    const none = (await t.manage.run({ action: "update", project: "rspamd-spamerkennung", group: "ldi" })) as string;
    expect(none).toMatch(/^Nichts geändert\. Einstellungen von rspamd-spamerkennung: Gruppe LDI, mit Git/);
  });

  it("refuses a folder move that is blocked", async () => {
    const t = setup([self, rspamd], {
      "projects.folderPlan": () => ({ root, moves: [{ projectId: "rspamd", name: "r", from: "a", to: "b", blocker: "Eine Session läuft." }] }),
    });
    await expect(t.manage.run({ action: "update", project: "rspamd", group: "Kunden", move_folder: true })).rejects.toThrow(/Eine Session läuft/);
    expect(t.calls.map(([m]) => m)).toEqual(["projects.folderPlan"]);
  });

  it("finds no worktrees and names the projects when nothing matches", async () => {
    const t = setup([self, rspamd, worktree]);
    await expect(t.manage.run({ action: "update", project: "agent/x", favorite: true })).rejects.toThrow(/Kein Projekt „agent\/x“ gefunden\. Vorhanden: tmp, rspamd-spamerkennung\./);
  });

  it("renames and dissolves groups, folders only when asked", async () => {
    const t = setup([self, rspamd], {
      "projects.groupFolderInfo": () => ({ path: path.join(root, "LDI"), exists: true, moves: [] }),
      "projects.renameGroup": () => ({ count: 1, note: null }),
    });
    const renamed = (await t.manage.run({ action: "rename_group", group: "ldi", name: "Landesamt" })) as string;
    expect(t.calls[1]![1]).toEqual({ from: "ldi", to: "Landesamt", moveFolders: false });
    expect(renamed).toBe(`Gruppe LDI heißt jetzt Landesamt (1 Projekt).\nDer Gruppenordner ${path.join(root, "LDI")} bleibt. Mit move_folder=true zieht er mit.`);
    expect(await t.manage.run({ action: "dissolve_group", group: "LDI", move_folder: true })).toBe("Gruppe LDI aufgelöst, 1 Projekt ist jetzt ohne Gruppe.");
    expect(t.emitted.map((e) => (e.event === "project.updated" ? e.payload.projectId : ""))).toEqual(["rspamd", "rspamd"]);
  });

  it("lists folders without a project and relocates to the one found", async () => {
    const gone = project("gone", "netpulse", { exists: false });
    const moved = path.join(root, "Privat", "netpulse");
    const t = setup([self, gone], {
      "projects.untracked": () => ({ root, folders: [{ name: "netpulse", path: moved, group: "Privat", hasGit: true, missingProject: { id: "gone", name: "netpulse" } }], hidden: [] }),
      "projects.relocate": (p) => ({ ...gone, path: String(p.path), exists: true }),
    });
    const list = (await t.manage.run({ action: "untracked" })) as string;
    expect(list).toContain(`- netpulse (Gruppe Privat): ${moved}, vermutlich der verschobene Ordner von netpulse`);
    expect(list).toContain("Projekte ohne Ordner: netpulse.");
    expect(await t.manage.run({ action: "relocate", project: "netpulse" })).toBe(`Projekt netpulse liegt jetzt in ${moved}.\nProjekt-ID: gone`);
  });

  it("answers in English", async () => {
    setLanguage("en");
    const t = setup([self], { "projects.createGroup": () => ({ path: path.join(root, "LDI") }) });
    expect(await t.manage.run({ action: "create_group", group: "LDI" })).toBe(`Group LDI created, folder ${path.join(root, "LDI")}.`);
  });
});

describe("remove_project", () => {
  it("asks first and removes only after a yes, the folder stays by default", async () => {
    const t = setup([self, rspamd], { "projects.remove": () => ({ removed: true, folderDeleted: false, githubDeleted: false }) });
    expect(await t.remove.run({ project: "rspamd" })).toBe(`Projekt rspamd-spamerkennung aus FORGE entfernt. Der Ordner ${rspamd.path} bleibt.`);
    expect(t.asked[0]).toMatchObject({ toolName: "mcp__forge__remove_project", title: "Projekt rspamd-spamerkennung aus FORGE entfernen?" });
    expect(t.calls).toEqual([["projects.remove", { projectId: "rspamd", deleteFolder: false, deleteGitHubRepo: false }]]);
  });

  it("does nothing when the user says no", async () => {
    const t = setup([self, rspamd], {}, false);
    expect(await t.remove.run({ project: "rspamd", delete_folder: false })).toMatch(/^Abgelehnt:/);
    expect(t.calls).toEqual([]);
  });

  it("checks the folder before asking to delete it", async () => {
    const t = setup([self, rspamd], { "projects.removalInfo": () => ({ folderBlocker: "Der Ordner enthält andere Projekte." }) });
    await expect(t.remove.run({ project: "rspamd", delete_folder: true })).rejects.toThrow(/andere Projekte/);
    expect(t.asked).toEqual([]);
  });

  it("refuses the session's own project", async () => {
    const t = setup([self, rspamd]);
    await expect(t.remove.run({ project: "tmp" })).rejects.toThrow(/Projekt dieser Session/);
    expect(t.asked).toEqual([]);
  });
});
