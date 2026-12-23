import { useMemo } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Blocks, CheckCheck, FileText, Folder, FolderInput, FolderMinus, FolderPlus, Folders, GitBranch, GitCommitHorizontal, ListPlus, PackageSearch, Pencil, PenLine, Server, Sparkles } from "lucide-react";
import { AGENT_NAMES, type AgentId, type ProjectWithStatus } from "@forge/protocol";
import { AGENT_KEYWORDS, extensionKeys } from "@/components/extensions/sections";
import { leadingAgents, SessionMark } from "@/lib/agents";
import { call, keys, useArchivedSessions, useKnowledgeStale, useProjects, useSettings } from "@/lib/queries";
import { relativeTime } from "@/lib/utils";
import { knowledgeFixRequest, useUi } from "@/stores/ui";
import { useProjectGroupDialogs } from "@/stores/project-groups";
import { useProjectFolderDialogs } from "@/stores/project-folders";
import { sortGroupFolders, useUntracked } from "@/components/projects/ProjectFolderDialogs";
import { addUntracked, UNTRACKED_ID, UNTRACKED_KEY } from "@/components/projects/UntrackedFolders";
import { groupKey, groupProjects } from "@/lib/project-tree";
import { markKnowledgeChecked } from "@/components/knowledge/knowledge-actions";
import { refsMissingLabel, staleById } from "@/components/knowledge/knowledge-text";
import { ProjectIcon } from "@/components/projects/ProjectIcon";
import { checkoutBranch, LOG_LIMIT } from "@/components/git/GitCenter";
import type { PaletteEntry } from "./palette-actions";
import { t } from "@/i18n";

/** All files of a project, shared by the palette and file links in the chat. */
export const projectFilesQuery = (projectId: string) => ({
  queryKey: ["paletteFiles", projectId],
  queryFn: async () => (await call("projects.allFiles", { projectId })).files,
  staleTime: 60_000,
});

/**
 * Entries loaded from the sidecar: projects, sessions, and once something is typed, branches, commits,
 * knowledge and files of the open project as well as MCP servers and skills. `loading` is true while
 * one of the sources the query needs has no data yet.
 */
export function usePaletteSources(query: string, project: ProjectWithStatus | null) {
  const qc = useQueryClient();
  const typed = query.trim().length >= 2;
  const activeProjectId = useUi((s) => s.activeProjectId);
  const extProjectId = activeProjectId ?? undefined;
  const owner = project ? (project.parentId ?? project.id) : null;

  const projects = useProjects();
  const sessions = useQuery({ queryKey: keys.allSessions("", "all"), queryFn: () => call("sessions.listAll", {}), staleTime: 10_000 });
  // Archived sessions are in no list, so the search is the way to find one again.
  const archived = useArchivedSessions(typed);
  const branches = useQuery({
    queryKey: keys.branches(project?.id ?? ""),
    queryFn: () => call("git.branches", { projectId: project!.id }),
    enabled: typed && !!project?.git?.isRepo,
    retry: false,
  });
  // Same key and limit as the Git tab, so a commit found here is in its history.
  const commits = useQuery({
    queryKey: keys.log(project?.id ?? ""),
    queryFn: () => call("git.log", { projectId: project!.id, limit: LOG_LIMIT }),
    enabled: typed && !!project?.git?.isRepo,
    retry: false,
  });
  const knowledge = useQuery({
    queryKey: keys.knowledge(owner ?? ""),
    queryFn: () => call("knowledge.list", { projectId: owner! }),
    enabled: typed && !!owner,
    staleTime: 60_000,
  });
  const stale = useKnowledgeStale(owner ?? "", typed && !!knowledge.data?.length);
  const files = useQuery({ ...projectFilesQuery(project?.id ?? ""), enabled: typed && !!project?.exists });
  // Same keys as the Erweiterungen view, so both share what is loaded. Of the other providers only what is
  // configured: asking their servers starts their programs.
  const others = leadingAgents(useSettings().data);
  const mcp = useQueries({
    queries: others.map((agent) => {
      const known = agent !== "claude";
      const key = extensionKeys.mcp(agent, extProjectId);
      return { queryKey: known ? [...key, "known"] : [...key], queryFn: () => call("mcp.list", { projectId: extProjectId, agent, ...(known ? { known } : {}) }), enabled: typed, staleTime: 60_000 };
    }),
    combine: owned(others),
  });
  const skills = useQueries({ queries: others.map((agent) => ({ queryKey: extensionKeys.docs("skill", agent, extProjectId), queryFn: () => call("config.docs", { kind: "skill", projectId: extProjectId, agent }), enabled: typed })), combine: owned(others) });
  const plugins = useQueries({ queries: others.map((agent) => ({ queryKey: extensionKeys.plugins(agent), queryFn: () => call("plugins.catalog", { agent }), enabled: typed, staleTime: 10 * 60_000 })), combine: owned(others) });
  const untracked = useUntracked(typed);

  const entries = useMemo(() => {
    const ui = useUi.getState();
    const list: PaletteEntry[] = [];
    for (const p of projects.data ?? []) {
      list.push({
        id: `project-${p.id}`,
        group: "Projekte",
        label: p.name,
        keywords: `${p.path} ${p.group ?? ""} ${p.technologies.join(" ")} ${p.tags.join(" ")}`,
        hint: [p.group, p.git?.branch].filter(Boolean).join(" · ") || undefined,
        icon: <ProjectIcon id={p.parentId ?? p.id} name={p.name} size={18} />,
        run: () => ui.openProject(p.id, null),
      });
    }
    const groups = useProjectGroupDialogs.getState();
    const gm = t.projects.groups;
    for (const g of groupProjects((projects.data ?? []).filter((p) => !p.parentId))) {
      const name = g.name;
      if (!name) continue;
      const keywords = `gruppe kunde projektgruppe group client customer ${g.projects.map((p) => p.name).join(" ")}`;
      list.push({ id: `group-${g.key}`, group: "Projekte", label: gm.showNamed(name), keywords, hint: gm.count(g.projects.length), icon: <Folders className="h-4 w-4" />, run: () => ui.showProjectGroup(groupKey(name)) });
      list.push({ id: `group-add-${g.key}`, group: "Aktionen", label: gm.addTitle(name), keywords: `${keywords} hinzufügen verschieben einordnen add move`, icon: <ListPlus className="h-4 w-4" />, run: () => groups.openCreate(name) });
      list.push({ id: `group-sort-${g.key}`, group: "Aktionen", label: t.projects.folders.sortNamed(name), keywords: `${keywords} ordner verschieben einsortieren gruppenordner folder move sort`, icon: <FolderInput className="h-4 w-4" />, run: () => void sortGroupFolders(qc, name) });
      list.push({ id: `group-rename-${g.key}`, group: "Aktionen", label: gm.renameNamed(name), keywords: `${keywords} umbenennen rename`, icon: <Pencil className="h-4 w-4" />, run: () => groups.openRename(name) });
      list.push({ id: `group-dissolve-${g.key}`, group: "Aktionen", label: gm.dissolveNamed(name), keywords: `${keywords} auflösen löschen entfernen dissolve delete remove`, icon: <FolderMinus className="h-4 w-4" />, run: () => groups.openDissolve(name) });
    }
    const fm = t.projects.folders;
    for (const p of projects.data ?? []) {
      if (p.exists || p.parentId) continue;
      list.push({
        id: `relocate-${p.id}`,
        group: "Aktionen",
        label: fm.paletteMissing(p.name),
        keywords: `ordner fehlt pfad verschoben neu festlegen zuordnen missing folder path moved relocate ${p.path}`,
        icon: <FolderInput className="h-4 w-4" />,
        run: () => useProjectFolderDialogs.getState().openRelocate(p),
      });
    }
    if ((projects.data ?? []).some((p) => p.group)) {
      list.push({
        id: "sort-group-folders",
        group: "Aktionen",
        label: fm.sortAll,
        keywords: "ordner gruppenordner verschieben einsortieren alle gruppen projektordner folder group folders move sort all",
        icon: <FolderInput className="h-4 w-4" />,
        run: () => void sortGroupFolders(qc, null),
      });
    }
    list.push({
      id: "untracked-folders",
      group: "Projekte",
      label: fm.paletteUntracked,
      keywords: "nicht erfasst ordner projektordner unbekannt hinzufügen ausblenden untracked folders not added unknown",
      icon: <Folder className="h-4 w-4" />,
      run: () => {
        ui.showProjectGroup(null);
        ui.toggleProjectGroup(UNTRACKED_KEY, false);
        setTimeout(() => document.getElementById(UNTRACKED_ID)?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
      },
    });
    for (const f of untracked.data?.folders ?? []) {
      list.push({
        id: `untracked-${f.path}`,
        group: "Aktionen",
        label: fm.paletteAddFolder(f.name),
        keywords: `nicht erfasst ordner projekt hinzufügen aufnehmen importieren add import folder ${f.path} ${f.group ?? ""}`,
        hint: f.group ?? undefined,
        icon: <FolderPlus className="h-4 w-4" />,
        run: () => void addUntracked(qc, f),
      });
    }
    for (const s of sessions.data ?? []) {
      list.push({
        id: `session-${s.id}`,
        group: "Sessions",
        label: s.title ?? t.layout.sources.untitled,
        keywords: s.projectName,
        hint: `${s.projectName} · ${relativeTime(s.updatedAt)}`,
        icon: <SessionMark agent={s.agent} size={16} />,
        run: () => ui.openProject(s.projectId, s.id),
      });
    }
    for (const s of archived.data ?? []) {
      list.push({
        id: `session-${s.id}`,
        group: "Sessions",
        label: s.title ?? t.layout.sources.untitled,
        keywords: `${s.projectName} archiv archiviert archive archived`,
        hint: `${t.layout.sources.archived} · ${s.projectName} · ${relativeTime(s.updatedAt)}`,
        icon: <SessionMark agent={s.agent} size={16} />,
        run: () => ui.openProject(s.projectId, s.id),
      });
    }
    if (project) {
      const id = project.id;
      for (const b of branches.data ?? []) {
        if (b.current) continue;
        list.push({
          id: `branch-${b.name}`,
          group: "Aktionen",
          label: t.layout.sources.switchBranch(b.name),
          keywords: "branch wechseln git checkout switch",
          hint: b.upstream ?? undefined,
          icon: <GitBranch className="h-4 w-4" />,
          run: () => {
            checkoutBranch(id, b.name, false)
              .then(() => {
                void qc.invalidateQueries({ queryKey: keys.git(id) });
                void qc.invalidateQueries({ queryKey: keys.branches(id) });
                void qc.invalidateQueries({ queryKey: keys.log(id) });
                void qc.invalidateQueries({ queryKey: keys.projects });
              })
              .catch(() => {});
          },
        });
      }
      for (const c of commits.data ?? []) {
        list.push({
          id: `commit-${c.hash}`,
          group: "Commits",
          label: c.subject,
          keywords: `${c.shortHash} ${c.hash} ${c.author} ${c.refs.join(" ")} git commit`,
          hint: `${c.shortHash} · ${relativeTime(c.date)}`,
          icon: <GitCommitHorizontal className="h-4 w-4" />,
          run: () => ui.openCommit(id, c.hash),
        });
      }
      const missing = staleById(stale.data);
      for (const k of knowledge.data ?? []) {
        list.push({
          id: `knowledge-${k.id}`,
          group: "Wissen",
          label: k.title,
          keywords: `${k.summary} ${k.tags.join(" ")}`,
          hint: k.tags.slice(0, 3).join(", ") || undefined,
          icon: <BookOpen className="h-4 w-4" />,
          run: () => ui.openKnowledge(k.id),
        });
        const refs = missing.get(k.id);
        if (!refs || !owner) continue;
        list.push({
          id: `knowledge-fix-${k.id}`,
          group: "Wissen",
          label: t.layout.sources.checkWithClaude(k.title),
          keywords: `veraltet verweise korrigieren outdated references fix ${refs.map((r) => r.ref).join(" ")}`,
          hint: refsMissingLabel(refs.length),
          icon: <Sparkles className="h-4 w-4" />,
          run: () => ui.openKnowledge(knowledgeFixRequest(k.id)),
        });
        list.push({
          id: `knowledge-checked-${k.id}`,
          group: "Wissen",
          label: t.layout.sources.markChecked(k.title),
          keywords: "veraltet verweise fehlalarm geprüft outdated references false alarm checked",
          hint: refsMissingLabel(refs.length),
          icon: <CheckCheck className="h-4 w-4" />,
          run: () => void markKnowledgeChecked(qc, owner, k.id),
        });
      }
      for (const f of files.data ?? []) {
        const dir = f.path.slice(0, -f.name.length).replace(/\/$/, "");
        list.push({
          id: `file-${f.path}`,
          group: "Dateien",
          label: f.name,
          keywords: dir,
          hint: dir || undefined,
          icon: <FileText className="h-4 w-4" />,
          run: () => ui.openFile(id, f.path),
        });
      }
    }
    const of = (agent: AgentId, hint: string) => (agent === "claude" ? hint : `${AGENT_NAMES[agent]}: ${hint}`);
    for (const { agent, item: m } of mcp.data) {
      list.push({
        id: `mcp-${agent}-${m.name}`,
        group: "Erweiterungen",
        label: m.name,
        keywords: `mcp server ${m.target} ${AGENT_KEYWORDS[agent]}`,
        hint: of(agent, t.layout.sources.mcpServer(m.statusText)),
        icon: <Server className="h-4 w-4" />,
        run: () => ui.openExtensions("mcp", undefined, agent),
      });
    }
    for (const { agent, item: s } of skills.data) {
      list.push({
        id: `skill-${agent}-${s.scope}-${s.name}`,
        group: "Erweiterungen",
        label: s.name,
        keywords: `skill ${s.description ?? ""} ${AGENT_KEYWORDS[agent]}`,
        hint: of(agent, s.scope === "project" ? t.layout.sources.ownSkillProject : t.layout.sources.ownSkill),
        icon: <PenLine className="h-4 w-4" />,
        run: () => ui.openExtensions("skills", "own", agent),
      });
    }
    for (const { agent, item: p } of plugins.data) {
      list.push({
        id: `plugin-${agent}-${p.id}`,
        group: "Erweiterungen",
        label: p.name,
        keywords: `skill plugin marketplace ${p.marketplace} ${p.description} ${AGENT_KEYWORDS[agent]}`,
        hint: of(agent, p.installed ? t.layout.sources.installed : t.layout.sources.marketplace(p.marketplace)),
        icon: p.installed ? <Blocks className="h-4 w-4" /> : <PackageSearch className="h-4 w-4" />,
        run: () => ui.openExtensions("skills", "marketplace", agent),
      });
    }
    return list;
  }, [projects.data, sessions.data, archived.data, project, branches.data, commits.data, knowledge.data, stale.data, owner, files.data, mcp.data, skills.data, plugins.data, untracked.data, qc]);

  const pending = [archived, branches, commits, knowledge, files, mcp, skills, plugins].some((q) => q.isLoading);
  return { entries, loading: typed && pending };
}

/** The lists of all owners as one, each entry with whose it is. */
function owned(agents: AgentId[]) {
  return <T,>(results: Array<{ data: T[] | undefined; isLoading: boolean }>) => ({
    data: results.flatMap((r, i) => (r.data ?? []).map((item) => ({ agent: agents[i]!, item }))),
    isLoading: results.some((r) => r.isLoading),
  });
}
