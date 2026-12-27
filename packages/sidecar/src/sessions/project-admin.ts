import { AGENT_NAMES, EffortLevel, isTmpChat, ProfileId, PROVIDER_IDS, type MethodName, type ParamsOf, type Project, type ResultOf, type ServerEvent } from "@forge/protocol";
import { z } from "zod";
import type { SessionTool } from "../claude/runtime.js";
import type { ProjectManager } from "../projects/project-manager.js";
import { byName } from "./project-refs.js";
import { modelNamed } from "../providers/types.js";
import { tr } from "../i18n/index.js";

/** The RPC handlers, called like the UI calls them: same checks, defaults and side effects. */
export type ProjectRpc = <M extends MethodName>(method: M, params: ParamsOf<M>) => Promise<ResultOf<M>>;

export interface ConfirmRequest {
  toolName: string;
  title: string;
  description: string;
  input: Record<string, unknown>;
}

export interface ProjectAdminDeps {
  rpc: ProjectRpc;
  /**
   * Asks the user in the chat, in every profile (also autonomous, where tool calls run unasked).
   * True only when the user allowed it.
   */
  confirm(sessionId: string, req: ConfirmRequest): Promise<boolean>;
}

export interface ProjectAdminHost {
  projects: Pick<ProjectManager, "all">;
  emit(e: ServerEvent): void;
}

export const MANAGE_ACTIONS = ["create", "import", "clone", "update", "create_group", "rename_group", "dissolve_group", "untracked", "relocate"] as const;
type ManageAction = (typeof MANAGE_ACTIONS)[number];

const str = (v: unknown): string | undefined => (typeof v === "string" ? v.trim() : undefined);
const bool = (v: unknown): boolean | undefined => (typeof v === "boolean" ? v : undefined);
/** An empty string resets the value. */
const clearable = (v: string | undefined) => (v === undefined ? undefined : v || null);

/** "owner/name" is a GitHub repository; everything else goes to git as given. */
export function cloneUrl(raw: string): string {
  return /^[\w.-]+\/[\w.-]+$/.test(raw) ? `https://github.com/${raw.replace(/\.git$/i, "")}.git` : raw;
}

/**
 * manage_projects and remove_project: Claude creates and manages the user's projects in FORGE.
 * Everything goes through the RPC handlers, so the UI, the sync and the folders behave as if the
 * user had clicked it. Removing always asks the user, whatever the profile.
 */
export function projectAdminTools(sessionId: string, ownProjectId: string, host: ProjectAdminHost, d: ProjectAdminDeps): SessionTool[] {
  const m = tr().core.forgeTools;
  const changed = (id: string) => host.emit({ event: "project.updated", payload: { projectId: id } });
  /** Main projects; worktrees belong to agents and temporary chats are not the user's projects. */
  const candidates = () => host.projects.all().filter((p) => !p.parentId && !isTmpChat(p));
  const find = (name: string): Project => {
    const all = candidates();
    const hits = byName(all, name);
    if (!hits.length) throw new Error(m.projectNotFound(name, all.map((p) => p.name).join(", ")));
    if (hits.length > 1) throw new Error(m.projectAmbiguous(name, hits.map((p) => m.projectLine(p.name, p.group, p.path, "")).join("\n")));
    return hits[0]!;
  };
  const need = (v: string | undefined, field: string, action: string): string => {
    if (!v) throw new Error(m.manageNeeds(field, action));
    return v;
  };
  const lines = (...xs: Array<string | false | null | undefined>) => xs.filter(Boolean).join("\n");
  const settingsOf = (p: Project) =>
    m.manageSettings({
      group: p.group,
      favorite: p.favorite,
      git: p.gitEnabled,
      agents: p.agentsEnabled,
      knowledge: p.knowledgeEnabled,
      profile: p.profile,
      model: p.defaultModel,
      effort: p.defaultEffort,
      providers: PROVIDER_IDS.flatMap((id) => {
        const own = p.providerModels?.[id];
        return own?.model || own?.effort ? [{ name: AGENT_NAMES[id], ...own }] : [];
      }),
      test: p.testCommand,
      dev: p.devCommand,
    });

  /** Where a new project goes: the given folder, the group's folder, or the folder for new projects. */
  const parentDir = async (given: string | undefined, group: string | undefined): Promise<string> => {
    if (given) return given;
    if (group) {
      const g = await d.rpc("projects.createGroup", { group });
      if (g.path) return g.path;
    }
    const dir = (await d.rpc("settings.get", {})).defaultProjectDir;
    if (!dir) throw new Error(m.manageNoDir);
    return dir;
  };
  const intoGroup = async (p: Project, group: string | undefined): Promise<Project> => (group ? d.rpc("projects.update", { projectId: p.id, group }) : p);

  const run = async (action: ManageAction, a: Record<string, unknown>): Promise<string> => {
    const group = str(a.group);
    const name = str(a.name);
    const dir = str(a.path);
    switch (action) {
      case "create": {
        const projectName = need(name, "name", action);
        const git = bool(a.git) !== false;
        const github = git && (a.github === "private" || a.github === "public") ? { private: a.github === "private", owner: str(a.github_owner) || null } : null;
        const r = await d.rpc("projects.create", { name: projectName, parentDir: await parentDir(dir, group || undefined), gitInit: git, gitEnabled: git, github });
        const p = await intoGroup(r.project, group || undefined);
        changed(p.id);
        const gh = !r.github ? null : r.github.url ? m.manageGitHubCreated(r.github.url) : m.manageGitHubFailed(r.github.error);
        return lines(m.manageCreated(p.name, p.group, p.gitEnabled), m.manageFolder(p.path), gh, m.manageProjectId(p.id));
      }
      case "import": {
        const folder = need(dir, "path", action);
        const git = bool(a.git) !== false;
        const p = await d.rpc("projects.import", { path: folder, gitEnabled: git, group: group || null });
        changed(p.id);
        return lines(m.manageImported(p.name, p.group, p.gitEnabled), !git && p.gitEnabled && m.manageForcedGit, m.manageFolder(p.path), m.manageProjectId(p.id));
      }
      case "clone": {
        const url = cloneUrl(need(str(a.url), "url", action));
        const cloned = await d.rpc("projects.clone", { url, parentDir: await parentDir(dir, group || undefined), dirName: name || undefined });
        const p = await intoGroup(cloned, group || undefined);
        changed(p.id);
        return lines(m.manageCloned(p.name, p.group), m.manageFolder(p.path), m.manageProjectId(p.id));
      }
      case "update": {
        const p = find(need(str(a.project), "project", action));
        const c = m.manageChange;
        const patch: ParamsOf<"projects.update"> = { projectId: p.id };
        const said: string[] = [];
        if (name && name !== p.name) {
          patch.name = name;
          said.push(c.name(name));
        }
        const fav = bool(a.favorite);
        if (fav !== undefined && fav !== p.favorite) {
          patch.favorite = fav;
          said.push(c.favorite(fav));
        }
        const git = bool(a.git);
        if (git !== undefined && git !== p.gitEnabled) {
          patch.gitEnabled = git;
          said.push(c.git(git));
        }
        const agents = bool(a.agents);
        if (agents !== undefined && agents !== p.agentsEnabled) {
          patch.agentsEnabled = agents;
          said.push(c.agents(agents));
        }
        const knowledge = bool(a.knowledge);
        if (knowledge !== undefined && knowledge !== p.knowledgeEnabled) {
          patch.knowledgeEnabled = knowledge;
          said.push(c.knowledge(knowledge));
        }
        const profile = ProfileId.options.find((x) => x === a.profile);
        if (profile && profile !== p.profile) {
          patch.profile = profile;
          said.push(c.profile(profile));
        }
        const provider = PROVIDER_IDS.find((x) => x === a.provider);
        const model = clearable(str(a.default_model));
        const effortIn = str(a.default_effort);
        if (provider && (model !== undefined || effortIn)) {
          const own = { model: null, effort: null, ...p.providerModels?.[provider] };
          if (model !== undefined) own.model = model && modelNamed(model, await d.rpc("providers.models", { provider }));
          if (effortIn) own.effort = effortIn === "default" ? null : effortIn;
          patch.providerModels = { [provider]: own };
          said.push(c.provider(AGENT_NAMES[provider], own.model, own.effort));
        }
        if (!provider && model !== undefined && model !== p.defaultModel) {
          patch.defaultModel = model;
          said.push(c.model(model));
        }
        const effort = provider ? undefined : effortIn === "default" ? null : EffortLevel.options.find((x) => x === effortIn);
        if (effort !== undefined && effort !== p.defaultEffort) {
          patch.defaultEffort = effort;
          said.push(c.effort(effort));
        }
        const test = clearable(str(a.test_command));
        if (test !== undefined && test !== p.testCommand) {
          patch.testCommand = test;
          said.push(c.test(test));
        }
        const dev = clearable(str(a.dev_command));
        if (dev !== undefined && dev !== p.devCommand) {
          patch.devCommand = dev;
          said.push(c.dev(dev));
        }
        let folderNote: string | null = null;
        if (group !== undefined && (group || null)?.toLowerCase() !== p.group?.toLowerCase()) {
          const next = group || null;
          const move = bool(a.move_folder) === true;
          const mv = (await d.rpc("projects.folderPlan", { projectIds: [p.id], group: next })).moves[0];
          if (move && mv?.blocker) throw new Error(m.manageFolderBlocked(mv.blocker));
          patch.group = next;
          patch.moveFolder = move;
          said.push(c.group(next));
          if (mv) folderNote = move ? m.manageFolderMoved(mv.to) : m.manageFolderStays(mv.from, mv.to);
        }
        if (!said.length) return lines(m.manageNothing(p.name, settingsOf(p)), m.manageProjectId(p.id));
        const next = await d.rpc("projects.update", patch);
        changed(next.id);
        return lines(m.manageUpdated(next.name, said.join(", ")), folderNote, m.manageProjectId(next.id));
      }
      case "create_group": {
        const g = need(group || name, "group", action);
        const r = await d.rpc("projects.createGroup", { group: g });
        return m.manageGroupCreated(g, r.path);
      }
      case "rename_group":
      case "dissolve_group": {
        const from = need(group, "group", action);
        const to = action === "rename_group" ? need(name, "name", action) : null;
        const members = candidates().filter((p) => p.group?.toLowerCase() === from.toLowerCase());
        const move = bool(a.move_folder) === true;
        const info = await d.rpc("projects.groupFolderInfo", { group: from });
        const blocked = move ? info.moves.find((x) => x.blocker) : undefined;
        if (blocked?.blocker) throw new Error(m.manageFolderBlocked(blocked.blocker));
        const { count, note } = await d.rpc("projects.renameGroup", { from, to, moveFolders: move });
        for (const p of members) changed(p.id);
        const shown = members[0]?.group ?? from;
        return lines(
          to ? m.manageGroupRenamed(shown, to, count) : m.manageGroupDissolved(shown, count),
          info.exists && info.path && !move && m.manageGroupFolder(info.path),
          note && m.manageGroupNote(note),
        );
      }
      case "untracked": {
        const r = await d.rpc("projects.untracked", {});
        const missing = candidates().filter((p) => !p.exists);
        return lines(
          r.folders.length ? m.manageUntracked(r.folders.map((f) => m.manageUntrackedLine(f.name, f.group, f.path, f.missingProject?.name ?? null)).join("\n")) : m.manageNoUntracked,
          missing.length > 0 && m.manageMissing(missing.map((p) => p.name).join(", ")),
        );
      }
      case "relocate": {
        const p = find(need(str(a.project), "project", action));
        let folder = dir;
        if (!folder) {
          const r = await d.rpc("projects.untracked", {});
          folder = [...r.folders, ...r.hidden].find((f) => f.missingProject?.id === p.id)?.path;
          if (!folder) throw new Error(m.manageNoSuggestion(p.name));
        }
        const next = await d.rpc("projects.relocate", { projectId: p.id, path: folder });
        changed(next.id);
        return lines(m.manageRelocated(next.name, next.path), m.manageProjectId(next.id));
      }
    }
  };

  const manage: SessionTool = {
    name: "manage_projects",
    description: m.manageProjectsDescription,
    shape: {
      action: z.enum(MANAGE_ACTIONS).describe(m.manageAction),
      project: z.string().max(120).optional().describe(m.manageProject),
      name: z.string().max(100).optional().describe(m.manageName),
      path: z.string().max(4096).optional().describe(m.managePath),
      url: z.string().max(2048).optional().describe(m.manageUrl),
      group: z.string().max(60).optional().describe(m.manageGroup),
      move_folder: z.boolean().optional().describe(m.manageMoveFolder),
      git: z.boolean().optional().describe(m.manageGit),
      github: z.enum(["private", "public"]).optional().describe(m.manageGitHub),
      github_owner: z.string().max(100).optional().describe(m.manageGitHubOwner),
      favorite: z.boolean().optional().describe(m.manageFavorite),
      agents: z.boolean().optional().describe(m.manageAgents),
      knowledge: z.boolean().optional().describe(m.manageKnowledge),
      profile: ProfileId.optional().describe(m.manageProfile),
      default_model: z.string().max(100).optional().describe(m.manageModel),
      default_effort: z.string().regex(/^[a-z]{1,30}$/).optional().describe(m.manageEffort),
      provider: z.enum(PROVIDER_IDS).optional().describe(m.manageProvider),
      test_command: z.string().max(500).optional().describe(m.manageTestCommand),
      dev_command: z.string().max(500).optional().describe(m.manageDevCommand),
    },
    // Creating and changing projects is the user's call: in Safe and Balanced FORGE asks as for any other tool.
    autoAllow: false,
    run: (a) => run(MANAGE_ACTIONS.find((x) => x === a.action) ?? "update", a),
  };

  const remove: SessionTool = {
    name: "remove_project",
    description: m.removeProjectDescription,
    shape: {
      project: z.string().min(1).max(120).describe(m.removeProject),
      delete_folder: z.boolean().optional().describe(m.removeDeleteFolder),
    },
    // Asked below in every profile; a second prompt from the CLI before that would ask twice.
    autoAllow: true,
    run: async (a) => {
      const p = find(String(a.project));
      // Removing closes the project's sessions, this one included, in the middle of its own tool call.
      if (p.id === ownProjectId) throw new Error(m.removeOwnProject);
      const deleteFolder = a.delete_folder === true;
      if (deleteFolder) {
        const info = await d.rpc("projects.removalInfo", { projectId: p.id });
        if (info.folderBlocker) throw new Error(info.folderBlocker);
      }
      const ok = await d.confirm(sessionId, {
        toolName: "mcp__forge__remove_project",
        title: m.removeConfirmTitle(p.name, deleteFolder),
        description: m.removeConfirmText(p.path, deleteFolder),
        input: { project: p.name, path: p.path, delete_folder: deleteFolder },
      });
      if (!ok) return m.removeDeclined(p.name);
      const r = await d.rpc("projects.remove", { projectId: p.id, deleteFolder, deleteGitHubRepo: false });
      changed(p.id);
      return m.removeDone(p.name, r.folderDeleted, p.path);
    },
  };

  return [manage, remove];
}
